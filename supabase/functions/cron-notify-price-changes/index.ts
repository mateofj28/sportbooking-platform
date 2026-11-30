// ============================================================
// cron-notify-price-changes/index.ts
// Scheduled Edge Function — corre cada 5 minutos (pg_cron, migración 029).
//
// Avisa por email a los clientes cuyas fechas de turno fijo cambiaron de precio
// porque se modificó la tarifa (reprice_pending_recurring).
//
// - Solo avisa cambios que llevan al menos 5 minutos sin tocarse: si el admin
//   corrige un error enseguida, el cliente recibe UN aviso con el resultado final.
// - Un email por cliente con todas sus fechas afectadas.
// - Idempotente: marca notified_at ANTES de enviar (como cron-send-reminders).
// - Si la fecha ya no está pendiente (se pagó, se canceló o ya pasó), se marca como
//   avisada sin enviar nada.
// ============================================================

import { createAdminClient } from '../_shared/db.ts'
import { requireCron } from '../_shared/cron-auth.ts'
import { sendClassChangeNotice, sendPriceChangeNotice, type ClassChangeLine, type PriceChangeLine } from '../_shared/email.ts'
import { arDateLabel, arTime } from '../_shared/ar-time.ts'

const QUIET_MINUTES = 5

const money = (n: number, currency: string) => `$${Math.round(n).toLocaleString('es-AR')} ${currency}`

Deno.serve(async (req) => {
  // Solo pg_cron (Authorization: Bearer CRON_SECRET, migración 060)
  const denied = requireCron(req)
  if (denied) return denied

  try {
    const supabase = createAdminClient()
    const now = new Date()
    const quietSince = new Date(now.getTime() - QUIET_MINUTES * 60 * 1000)
    const classEmails = await notifyClassChanges(supabase, now, quietSince)

    // 1. Cambios sin avisar y "quietos" hace al menos 5 minutos
    const { data: changes, error: fetchError } = await supabase
      .from('booking_price_changes')
      .select(`
        booking_id, user_id, old_total, new_total, currency, changed_at,
        booking:bookings!booking_id(
          id, start_datetime, end_datetime, status, payment_status,
          facility:facilities!facility_id(name, venue:venues!venue_id(name))
        ),
        user:profiles!user_id(email, first_name)
      `)
      .is('notified_at', null)
      .lte('changed_at', quietSince.toISOString())

    if (fetchError) throw fetchError
    if (!changes || changes.length === 0) {
      return new Response(JSON.stringify({ notified: 0, classEmails }), { status: 200 })
    }

    // 2. Marcar como avisados ANTES de enviar (idempotencia). Solo los que siguen
    //    "quietos": si alguno cambió en el medio, queda para la próxima vuelta.
    const ids = changes.map((c) => c.booking_id)
    const { data: marked, error: markError } = await supabase
      .from('booking_price_changes')
      .update({ notified_at: now.toISOString() })
      .in('booking_id', ids)
      .is('notified_at', null)
      .lte('changed_at', quietSince.toISOString())
      .select('booking_id')
    if (markError) throw markError
    const markedIds = new Set((marked ?? []).map((m) => m.booking_id))

    // 3. Agrupar por cliente, solo fechas que siguen pendientes de pago y futuras
    const byUser = new Map<string, { email: string; firstName: string; lines: PriceChangeLine[] }>()
    for (const c of changes as any[]) {
      if (!markedIds.has(c.booking_id)) continue
      const b = c.booking
      const stillPending = b && b.status === 'CONFIRMED' && b.payment_status === 'PENDING'
        && new Date(b.start_datetime).getTime() > now.getTime()
      if (!stillPending || !c.user?.email) continue

      const entry = byUser.get(c.user_id) ?? { email: c.user.email, firstName: c.user.first_name ?? '', lines: [] }
      entry.lines.push({
        venueName: b.facility?.venue?.name ?? '',
        facilityName: b.facility?.name ?? '',
        dateLabel: arDateLabel(b.start_datetime),
        timeLabel: `${arTime(b.start_datetime)} - ${arTime(b.end_datetime)}`,
        oldPrice: money(Number(c.old_total), c.currency ?? 'ARS'),
        newPrice: money(Number(c.new_total), c.currency ?? 'ARS'),
        startsAt: b.start_datetime,
      })
      byUser.set(c.user_id, entry)
    }

    // 4. Enviar (best-effort: un fallo no frena al resto)
    await Promise.allSettled(
      [...byUser.values()].map((u) => {
        u.lines.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        return sendPriceChangeNotice({ email: u.email, firstName: u.firstName, lines: u.lines })
      }),
    )

    console.log(`cron-notify-price-changes: ${markedIds.size} cambios, ${byUser.size} emails`)
    return new Response(JSON.stringify({ notified: markedIds.size, emails: byUser.size, classEmails }), { status: 200 })
  } catch (e) {
    console.error('cron-notify-price-changes error:', e)
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 })
  }
})

// Clases fijas (067): cambios del entrenador sobre fechas sin pagar (class_booking_changes).
// Mismo criterio: quietos 5 minutos, se marcan antes de enviar, un email por cliente.
// deno-lint-ignore no-explicit-any
async function notifyClassChanges(supabase: any, now: Date, quietSince: Date): Promise<number> {
  const { data: changes, error } = await supabase
    .from('class_booking_changes')
    .select(`class_booking_id, user_id, old_total, new_total, old_start, new_start, old_location, new_location, cancelled,
      booking:class_bookings!class_booking_id(class:trainer_classes!class_id(minutes,
        sport:sports!sport_id(name), trainer:trainers!trainer_id(profile:profiles!user_id(first_name, last_name)))),
      user:profiles!user_id(email, first_name)`)
    .is('notified_at', null)
    .lte('changed_at', quietSince.toISOString())
  if (error) {
    console.error('class_booking_changes:', error)
    return 0
  }
  if (!changes?.length) return 0

  const { data: marked } = await supabase
    .from('class_booking_changes')
    .update({ notified_at: now.toISOString() })
    .in('class_booking_id', changes.map((c: any) => c.class_booking_id))
    .is('notified_at', null)
    .lte('changed_at', quietSince.toISOString())
    .select('class_booking_id')
  const markedIds = new Set((marked ?? []).map((m: any) => m.class_booking_id))

  const credits = (n: number) => `${Math.round(n).toLocaleString('en-US')} créditos`
  const label = (start: string, loc: string, total: number, minutes: number) => {
    const end = new Date(new Date(start).getTime() + minutes * 60_000).toISOString()
    return `${arDateLabel(start)} · ${arTime(start)} - ${arTime(end)} · ${loc} · ${credits(total)}`
  }
  const byUser = new Map<string, { email: string; firstName: string; lines: ClassChangeLine[] }>()
  for (const c of changes as any[]) {
    if (!markedIds.has(c.class_booking_id) || !c.user?.email) continue
    const cls = c.booking?.class
    const minutes = Number(cls?.minutes ?? 60)
    const p = cls?.trainer?.profile
    const entry = byUser.get(c.user_id) ?? { email: c.user.email, firstName: c.user.first_name ?? '', lines: [] }
    entry.lines.push({
      sportName: cls?.sport?.name ?? 'Clase',
      trainerName: `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim(),
      oldLabel: label(c.old_start, c.old_location, Number(c.old_total), minutes),
      newLabel: label(c.new_start, c.new_location, Number(c.new_total), minutes),
      cancelled: !!c.cancelled,
      startsAt: c.new_start,
    })
    byUser.set(c.user_id, entry)
  }
  await Promise.allSettled([...byUser.values()].map((u) => {
    u.lines.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    return sendClassChangeNotice(u)
  }))
  return byUser.size
}