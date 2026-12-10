// ============================================================
// _shared/email.ts
// Wrapper Resend para emails transaccionales.
// Best-effort: NUNCA lanza. Si falla, loguea y sigue.
// ============================================================

import { arDateLabel, arTime } from './ar-time.ts'

const RESEND_API_URL = 'https://api.resend.com/emails'

interface BookingEmailData {
  email: string
  firstName: string
  venueName: string
  facilityName: string
  dateLabel: string
  timeLabel: string
  priceLabel?: string
  paymentPending?: boolean
  reason?: string
}

/** Arma los datos del email a partir de un booking con sus relaciones */
export function bookingToEmailData(booking: {
  user: { email: string; first_name: string }
  facility: { name: string; venue: { name: string } }
  start_datetime: string
  end_datetime: string
  total_price?: number
  currency?: string
  payment_status?: string
}): BookingEmailData | null {
  if (!booking.user?.email) return null
  return {
    email: booking.user.email,
    firstName: booking.user.first_name || '',
    venueName: booking.facility?.venue?.name || '',
    facilityName: booking.facility?.name || '',
    dateLabel: arDateLabel(booking.start_datetime),
    timeLabel: `${arTime(booking.start_datetime)} - ${arTime(booking.end_datetime)}`,
    // Billetera de créditos (043): 1 crédito = 1 ARS
    priceLabel: booking.total_price != null
      ? `${Math.round(booking.total_price).toLocaleString('en-US')} créditos`
      : undefined,
    paymentPending: booking.payment_status === 'PENDING',
  }
}

async function send(
  to: string,
  subject: string,
  heading: string,
  bodyHtml: string,
  accent = '#3B82F6',
): Promise<void> {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'SportBooking <onboarding@resend.dev>'

  if (!apiKey) {
    console.warn(`⚠️  RESEND_API_KEY no configurada. Email "${subject}" no enviado a ${to}`)
    return
  }

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:sans-serif;background:#f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:40px 20px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.05);">
        <tr><td style="background:linear-gradient(135deg,${accent},#8B5CF6);padding:28px;text-align:center;">
          <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700;">🏆 SportBooking</h1>
        </td></tr>
        <tr><td style="padding:32px;">
          <h2 style="margin:0 0 16px;font-size:19px;color:#1a1d23;">${heading}</h2>
          ${bodyHtml}
        </td></tr>
        <tr><td style="padding:20px 32px;background:#f9fafb;text-align:center;">
          <p style="margin:0;font-size:11px;color:#9ca3af;">© ${new Date().getFullYear()} SportBooking</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`

  try {
    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: fromEmail, to, subject, html }),
    })
    if (!res.ok) {
      const text = await res.text()
      console.error(`Error Resend (${res.status}): ${text}`)
    }
  } catch (e) {
    console.error(`Error enviando email "${subject}" a ${to}:`, e)
  }
}

function summaryRows(data: BookingEmailData): string {
  const rows = [
    ['Complejo', data.venueName],
    ['Cancha', data.facilityName],
    ['Fecha', data.dateLabel],
    ['Horario', data.timeLabel],
  ]
  if (data.priceLabel) rows.push(['Total', data.priceLabel])
  return rows.map(([k, v]) => `
    <tr>
      <td style="padding:6px 0;font-size:13px;color:#9ca3af;">${k}</td>
      <td style="padding:6px 0;font-size:13px;color:#1a1d23;text-align:right;font-weight:600;">${v}</td>
    </tr>`).join('')
}

export async function sendBookingConfirmation(data: BookingEmailData): Promise<void> {
  const body = `
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola ${data.firstName}, tu reserva quedó confirmada:
    </p>
    <table width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;margin-bottom:20px;">
      ${summaryRows(data)}
    </table>
    ${data.paymentPending
    ? `<p style="margin:0;font-size:13px;color:#b45309;background:#fef3c7;padding:12px;border-radius:8px;">⚠️ Pendiente de pago. Pagala con tus créditos desde "Mis reservas" (botón Pagar) hasta 24 h antes del turno; si no, se cancela sola.</p>`
    : `<p style="margin:0;font-size:13px;color:#047857;background:#d1fae5;padding:12px;border-radius:8px;">✅ Pagada con tus créditos.</p>`
    }`
  await send(data.email, 'Reserva confirmada - SportBooking', '¡Reserva confirmada!', body, '#10B981')
}

export async function sendBookingCancellation(
  data: BookingEmailData & { reason?: string; refundedPoints?: number },
): Promise<void> {
  const refund = data.refundedPoints && data.refundedPoints > 0
    ? `<p style="margin:0 0 12px;font-size:13px;color:#047857;background:#d1fae5;padding:12px;border-radius:8px;">✅ Te devolvimos ${Math.round(data.refundedPoints).toLocaleString('en-US')} créditos a tu billetera.</p>`
    : ''
  const body = `
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola ${data.firstName}, tu reserva fue cancelada:
    </p>
    <table width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;margin-bottom:20px;">
      ${summaryRows(data)}
    </table>
    ${refund}
    ${data.reason ? `<p style="margin:0;font-size:13px;color:#6b7280;">Motivo: ${data.reason}</p>` : ''}`
  await send(data.email, 'Reserva cancelada - SportBooking', 'Reserva cancelada', body, '#EF4444')
}

export async function sendBookingReminder(data: BookingEmailData): Promise<void> {
  const body = `
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola ${data.firstName}, te recordamos que tenés un turno próximo:
    </p>
    <table width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;">
      ${summaryRows(data)}
    </table>`
  await send(data.email, 'Recordatorio de tu turno - SportBooking', '⏰ Tu turno es pronto', body, '#3B82F6')
}

// ------------------------------------------------------------
// Cambio de precio de fechas pendientes de un turno fijo (migración 029)
// ------------------------------------------------------------

export interface PriceChangeLine {
  venueName: string
  facilityName: string
  dateLabel: string
  timeLabel: string
  oldPrice: string
  newPrice: string
  /** ISO, solo para ordenar. */
  startsAt: string
}

/** Escapa texto que viene de la base antes de meterlo en el HTML del email. */
function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

export async function sendPriceChangeNotice(data: { email: string; firstName: string; lines: PriceChangeLine[] }): Promise<void> {
  if (data.lines.length === 0) return
  const rows = data.lines.map((l) => `
    <tr>
      <td style="padding:8px 0;font-size:13px;color:#1a1d23;border-bottom:1px solid #f3f4f6;">
        <strong>${esc(l.dateLabel)}</strong><br>
        <span style="color:#9ca3af;">${esc(l.timeLabel)} · ${esc(l.facilityName)} · ${esc(l.venueName)}</span>
      </td>
      <td style="padding:8px 0;font-size:13px;text-align:right;white-space:nowrap;border-bottom:1px solid #f3f4f6;">
        <span style="color:#9ca3af;text-decoration:line-through;">${esc(l.oldPrice)}</span><br>
        <strong style="color:#1a1d23;">${esc(l.newPrice)}</strong>
      </td>
    </tr>`).join('')

  const plural = data.lines.length > 1
  const body = `
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola ${esc(data.firstName)}, el complejo actualizó su tarifa y cambió el precio de
      ${plural ? 'estas fechas' : 'esta fecha'} de tu turno fijo, que todavía no pagaste:
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
      ${rows}
    </table>
    <p style="margin:0;font-size:13px;color:#6b7280;background:#f3f4f6;padding:12px;border-radius:8px;">
      Las fechas que ya pagaste no cambian. Podés pagar con el nuevo precio o, si preferís,
      cancelar la fecha (hasta 24 horas antes del turno) desde <strong>Mis Reservas</strong>.
    </p>`
  await send(
    data.email,
    'Cambió el precio de tu turno fijo - SportBooking',
    'Cambió el precio de tu turno fijo',
    body,
    '#F59E0B',
  )
}

// ------------------------------------------------------------
// Clases con entrenadores (migración 066)
// ------------------------------------------------------------

export interface ClassEmailData {
  email: string
  firstName: string
  sportName: string
  trainerName: string
  location: string
  start: string
  end: string
  isGroup: boolean
  /** Total que pagó el cliente (créditos). */
  total?: number
}

function classRows(d: ClassEmailData): string {
  const rows: [string, string][] = [
    ['Clase', `${d.sportName} (${d.isGroup ? 'grupal' : 'individual'})`],
    ['Entrenador', d.trainerName],
    ['Lugar', d.location],
    ['Fecha', arDateLabel(d.start)],
    ['Horario', `${arTime(d.start)} - ${arTime(d.end)}`],
  ]
  if (d.total != null) rows.push(['Total', `${Math.round(d.total).toLocaleString('en-US')} créditos`])
  return rows.map(([k, v]) => `
    <tr>
      <td style="padding:6px 0;font-size:13px;color:#9ca3af;">${k}</td>
      <td style="padding:6px 0;font-size:13px;color:#1a1d23;text-align:right;font-weight:600;">${esc(v)}</td>
    </tr>`).join('')
}

/** Al cliente: clase reservada y pagada. */
export async function sendClassConfirmation(d: ClassEmailData): Promise<void> {
  const body = `
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">Hola ${esc(d.firstName)}, tu clase quedó confirmada:</p>
    <table width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;margin-bottom:20px;">${classRows(d)}</table>
    <p style="margin:0;font-size:13px;color:#047857;background:#d1fae5;padding:12px;border-radius:8px;">✅ Pagada con tus créditos. Podés cancelarla hasta 24 horas antes desde "Mis reservas".</p>`
  await send(d.email, 'Clase confirmada - SportBooking', '¡Clase confirmada!', body, '#10B981')
}

/** Al entrenador: un cliente reservó (o se sumó a) una clase. */
export async function sendClassBookedToTrainer(d: ClassEmailData & { studentName: string; taken: number; capacity: number }): Promise<void> {
  const body = `
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola ${esc(d.firstName)}, ${esc(d.studentName)} reservó una clase con vos${d.isGroup ? ` (${d.taken} de ${d.capacity} lugares ocupados)` : ''}:
    </p>
    <table width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;">${classRows({ ...d, total: undefined })}</table>`
  await send(d.email, 'Nueva clase reservada - SportBooking', 'Te reservaron una clase', body, '#3B82F6')
}

/** Cancelación: al cliente (con devolución) o al entrenador (cuando cancela un cliente). */
export async function sendClassCancellation(
  d: ClassEmailData & { reason?: string | null; refunded?: number; byLabel: string; toTrainer?: boolean; studentName?: string },
): Promise<void> {
  const refund = !d.toTrainer && d.refunded && d.refunded > 0
    ? `<p style="margin:0 0 12px;font-size:13px;color:#047857;background:#d1fae5;padding:12px;border-radius:8px;">✅ Te devolvimos ${Math.round(d.refunded).toLocaleString('en-US')} créditos a tu billetera.</p>`
    : ''
  const intro = d.toTrainer
    ? `${esc(d.studentName ?? 'Un alumno')} canceló su lugar en esta clase:`
    : `tu clase fue cancelada (${esc(d.byLabel)}):`
  const body = `
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">Hola ${esc(d.firstName)}, ${intro}</p>
    <table width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;margin-bottom:20px;">${classRows({ ...d, total: undefined })}</table>
    ${refund}
    ${d.reason ? `<p style="margin:0;font-size:13px;color:#6b7280;">Motivo: ${esc(d.reason)}</p>` : ''}`
  await send(d.email, 'Clase cancelada - SportBooking', 'Clase cancelada', body, '#EF4444')
}

// ------------------------------------------------------------
// Clases fijas (migración 067)
// ------------------------------------------------------------

/** Al cliente: clase fija creada (fechas creadas, pagadas y pendientes). */
export async function sendClassSeriesConfirmation(
  d: ClassEmailData & { createdCount: number; paidCount: number; skipped: string[] },
): Promise<void> {
  const pending = d.createdCount - d.paidCount
  const skipped = d.skipped.length
    ? `<p style="margin:0 0 12px;font-size:13px;color:#6b7280;">Fechas que no se pudieron reservar: ${esc(d.skipped.join(', '))}.</p>`
    : ''
  const payNote = pending > 0
    ? `<p style="margin:0;font-size:13px;color:#b45309;background:#fef3c7;padding:12px;border-radius:8px;">⚠️ ${pending} fecha${pending === 1 ? '' : 's'} pendiente${pending === 1 ? '' : 's'} de pago. Pagalas con tus créditos desde "Mis reservas" → Clases hasta 24 h antes; si no, se cancelan solas.</p>`
    : `<p style="margin:0;font-size:13px;color:#047857;background:#d1fae5;padding:12px;border-radius:8px;">✅ Todas las fechas están pagadas.</p>`
  const body = `
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola ${esc(d.firstName)}, creamos tu clase fija: ${d.createdCount} fecha${d.createdCount === 1 ? '' : 's'}, todas las semanas a la misma hora. La primera:
    </p>
    <table width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;margin-bottom:20px;">${classRows({ ...d, total: undefined })}</table>
    ${skipped}${payNote}`
  await send(d.email, 'Clase fija creada - SportBooking', '¡Clase fija creada!', body, '#10B981')
}

export interface ClassChangeLine {
  sportName: string
  trainerName: string
  oldLabel: string
  newLabel: string
  cancelled: boolean
  startsAt: string
}

/** Cambios del entrenador sobre fechas sin pagar de clases fijas (E23), agrupados por cliente. */
export async function sendClassChangeNotice(data: { email: string; firstName: string; lines: ClassChangeLine[] }): Promise<void> {
  if (data.lines.length === 0) return
  const rows = data.lines.map((l) => `
    <tr>
      <td style="padding:8px 0;font-size:13px;color:#1a1d23;border-bottom:1px solid #f3f4f6;">
        <strong>${esc(l.sportName)} con ${esc(l.trainerName)}</strong><br>
        <span style="color:#9ca3af;text-decoration:line-through;">${esc(l.oldLabel)}</span><br>
        ${l.cancelled
      ? '<strong style="color:#b91c1c;">Cancelada: ya no entra en el horario del entrenador</strong>'
      : `<strong>${esc(l.newLabel)}</strong>`}
      </td>
    </tr>`).join('')
  const body = `
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola ${esc(data.firstName)}, el entrenador cambió su horario o su tarifa, y eso cambió estas fechas de tu clase fija que todavía no pagaste:
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">${rows}</table>
    <p style="margin:0;font-size:13px;color:#6b7280;background:#f3f4f6;padding:12px;border-radius:8px;">
      Las fechas que ya pagaste no cambian. Podés pagar con lo nuevo o cancelar la fecha (hasta 24 horas antes) desde <strong>Mis reservas</strong> → Clases.
    </p>`
  await send(data.email, 'Cambió tu clase fija - SportBooking', 'Cambió tu clase fija', body, '#F59E0B')
}

/** Recordatorio ~2 h antes de una clase: al alumno o al entrenador (migración 069). */
export async function sendClassReminder(d: ClassEmailData, toTrainer: boolean): Promise<void> {
  const body = `
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola ${esc(d.firstName)}, ${toTrainer ? 'tenés una clase para dar pronto' : 'te recordamos que tenés una clase pronto'}:
    </p>
    <table width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;">${classRows({ ...d, total: undefined })}</table>`
  await send(d.email, 'Recordatorio de tu clase - SportBooking', '⏰ Tu clase es pronto', body, '#3B82F6')
}

/** Invitación a ser administrador o profesor de una escuela de fútbol (migración 086). */
export async function sendSchoolInvitation(d: {
  email: string; firstName: string | null; schoolName: string; kind: 'ADMIN' | 'TEACHER'; invitedBy: string | null; hasAccount: boolean
}): Promise<void> {
  const appUrl = Deno.env.get('APP_URL') || 'https://sportbooking-platform-6gnu.vercel.app'
  const role = d.kind === 'ADMIN' ? 'administrador' : 'profesor'
  const link = d.hasAccount ? `${appUrl}/mis-escuelas` : `${appUrl}/register`
  const steps = d.hasAccount
    ? 'Entrá a SportBooking, abrí <strong>Escuela de fútbol → Escuelas donde trabajo</strong> y aceptá la invitación.'
    : 'Todavía no tenés cuenta: registrate con tu DNI y después aceptá la invitación en <strong>Escuela de fútbol → Escuelas donde trabajo</strong>.'
  const body = `
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#6b7280;">
      Hola${d.firstName ? ` ${esc(d.firstName)}` : ''}, ${d.invitedBy ? `<strong>${esc(d.invitedBy)}</strong>` : 'la escuela'}
      te invitó a ser <strong>${role}</strong> de <strong>${esc(d.schoolName)}</strong>.
    </p>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6b7280;">${steps}</p>
    <p style="margin:0;"><a href="${link}" style="display:inline-block;background:#2F54D6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-size:14px;font-weight:600;">
      ${d.hasAccount ? 'Ver la invitación' : 'Crear mi cuenta'}</a></p>`
  await send(d.email, `Te invitaron a ${d.schoolName} - SportBooking`, '⚽ Invitación a una escuela', body, '#2F54D6')
}

/** Emails de postulaciones a escuelas (migración 088, cola school_email_queue). */
export async function sendSchoolEmail(kind: string, d: { email: string; firstName: string | null; data: Record<string, any> }): Promise<void> {
  const appUrl = Deno.env.get('APP_URL') || 'https://sportbooking-platform-6gnu.vercel.app'
  const hi = `Hola${d.firstName ? ` ${esc(d.firstName)}` : ''},`
  const x = d.data ?? {}
  const n = (v: unknown) => Math.round(Number(v ?? 0)).toLocaleString('en-US')
  const p = (s: string) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#6b7280;">${s}</p>`
  const btn = (href: string, label: string) => `<p style="margin:8px 0 0;"><a href="${href}" style="display:inline-block;background:#2F54D6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-size:14px;font-weight:600;">${label}</a></p>`
  const student = esc(String(x.student ?? ''))
  const school = esc(String(x.school ?? ''))

  if (kind === 'APPLICATION_NEW') {
    const body = p(`${hi} hay una postulación nueva en <strong>${school}</strong>: ${student}.`)
      + p(x.waitlist ? 'La división está llena: quedó en lista de espera.' : 'Revisala y aprobala o rechazala desde el panel.')
      + btn(`${appUrl}/dashboard/school/${x.schoolId ?? ''}`, 'Ver postulaciones')
    return send(d.email, `Postulación nueva en ${x.school} - SportBooking`, '⚽ Postulación nueva', body, '#2F54D6')
  }
  if (kind === 'APPLICATION_APPROVED') {
    const body = p(`${hi} <strong>${school}</strong> aprobó la inscripción de ${student}${x.division ? ` en <strong>${esc(String(x.division))}</strong>` : ''}.`)
      + p(`Se cobró la primera cuota: <strong>${n(x.charged)} créditos</strong>${Number(x.refunded) > 0 ? ` y te devolvimos ${n(x.refunded)} créditos de lo retenido` : ''}. No tiene devolución.`)
      + btn(`${appUrl}/mis-alumnos`, 'Ver mis hijos')
    return send(d.email, `Inscripción aprobada en ${x.school} - SportBooking`, '✅ Inscripción aprobada', body, '#10B981')
  }
  if (kind === 'APPLICATION_REJECTED') {
    const body = p(`${hi} <strong>${school}</strong> no aprobó la postulación de ${student}.`)
      + (x.reason ? p(`Motivo: ${esc(String(x.reason))}`) : '')
      + p(`Te devolvimos los <strong>${n(x.refunded)} créditos</strong> retenidos.`)
      + btn(`${appUrl}/mis-alumnos`, 'Ver mis hijos')
    return send(d.email, `Postulación no aprobada en ${x.school} - SportBooking`, 'Postulación no aprobada', body, '#6B7280')
  }
  if (kind === 'APPROVAL_NEEDS_CREDITS') {
    const body = p(`${hi} <strong>${school}</strong> quiere inscribir a ${student} en <strong>${esc(String(x.division ?? ''))}</strong>, que tiene una cuota mayor.`)
      + p(`Para completar la inscripción te faltan <strong>${n(x.missing)} créditos</strong>. Cargá créditos y avisale a la escuela.`)
      + btn(`${appUrl}/wallet`, 'Cargar créditos')
    return send(d.email, `Te faltan créditos para ${x.school} - SportBooking`, '💳 Faltan créditos', body, '#F59E0B')
  }
  // Cuotas mensuales (migración 089)
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  const [py, pm] = String(x.period ?? '').split('-').map(Number)
  const period = py && pm ? `${months[pm - 1]} ${py}` : ''
  const [dy, dm, dd] = String(x.dueDate ?? '').split('-').map(Number)
  const due = dy && dm && dd ? `${dd} de ${months[dm - 1]}` : 'el 10'
  const payBtn = btn(`${appUrl}/mis-alumnos`, 'Ver y pagar')
  if (kind === 'FEE_GENERATED') {
    const body = p(`${hi} ya está la cuota de <strong>${period}</strong> de ${student} en <strong>${school}</strong>: <strong>${n(x.total)} créditos</strong>.`)
      + p(x.autoPay ? 'Tenés el cobro automático activado: la descontamos de tu saldo hasta el 10 (cargá créditos si te faltan).' : `Pagala hasta el ${due}.`)
      + payBtn
    return send(d.email, `Cuota de ${period} - ${x.school}`, '⚽ Nueva cuota', body, '#2F54D6')
  }
  if (kind === 'FEE_DUE_SOON') {
    const body = p(`${hi} la cuota de <strong>${period}</strong> de ${student} en <strong>${school}</strong> vence el <strong>${due}</strong>: ${n(x.total)} créditos.`)
      + p(x.autoPay ? 'Tenés el cobro automático, pero tu saldo no alcanza: cargá créditos para que se descuente.' : 'Pagala antes de que venza.')
      + payBtn
    return send(d.email, `Tu cuota de ${x.school} vence pronto - SportBooking`, '⏰ Cuota por vencer', body, '#F59E0B')
  }
  if (kind === 'FEE_OVERDUE') {
    const body = p(`${hi} la cuota de <strong>${period}</strong> de ${student} en <strong>${school}</strong> está <strong>vencida</strong> (${n(x.total)} créditos).`)
      + p('Tu hijo sigue en la escuela, pero figura como "No está al día". Podés pagarla igual desde la app.')
      + payBtn
    return send(d.email, `Cuota vencida en ${x.school} - SportBooking`, '⚠️ Cuota vencida', body, '#EF4444')
  }
  if (kind === 'FEE_PAID') {
    const body = p(`${hi} descontamos de tu saldo la cuota de <strong>${period}</strong> de ${student} en <strong>${school}</strong>: <strong>${n(x.total)} créditos</strong>.`)
      + p('Es el cobro automático que elegiste. No tiene devolución.')
      + btn(`${appUrl}/wallet`, 'Ver mi billetera')
    return send(d.email, `Pagamos tu cuota de ${x.school} - SportBooking`, '✅ Cuota pagada', body, '#10B981')
  }
  // Seguimiento (migración 090)
  const [cy, cm, cd] = String(x.date ?? '').split('-').map(Number)
  const classDay = cy && cm && cd ? `${cd} de ${months[cm - 1]}` : ''
  const feedBtn = btn(`${appUrl}/mis-alumnos`, 'Ver el seguimiento')
  if (kind === 'OBSERVATION_SHARED') {
    const body = p(`${hi} ${x.author ? `<strong>${esc(String(x.author))}</strong>` : 'la escuela'} dejó una observación sobre ${student} en <strong>${school}</strong>:`)
      + `<div style="margin:0 0 16px;padding:14px;background:#f3f4f6;border-radius:8px;font-size:14px;line-height:1.6;color:#1a1d23;">${esc(String(x.text ?? '')).replace(/\r?\n/g, '<br>')}</div>`
      + feedBtn
    return send(d.email, `Novedad de ${x.school} sobre ${x.student} - SportBooking`, '📝 Nueva observación', body, '#2F54D6')
  }
  if (kind === 'ACTIVITY_SHARED') {
    const body = p(`${hi} esto trabajaron en <strong>${esc(String(x.division ?? ''))}</strong> (${school}) el ${classDay}:`)
      + `<div style="margin:0 0 16px;padding:14px;background:#f3f4f6;border-radius:8px;font-size:14px;line-height:1.6;color:#1a1d23;">${esc(String(x.text ?? '')).replace(/\r?\n/g, '<br>')}</div>`
      + feedBtn
    return send(d.email, `Actividad del ${classDay} - ${x.school}`, '⚽ Actividad del día', body, '#2F54D6')
  }
  if (kind === 'CLASS_SUSPENDED') {
    const body = p(`${hi} <strong>${school}</strong> suspendió la clase de <strong>${esc(String(x.division ?? ''))}</strong> del <strong>${classDay}</strong>${x.start ? ` a las ${esc(String(x.start))}` : ''}.`)
      + (x.reason ? p(`Motivo: ${esc(String(x.reason))}`) : '')
      + feedBtn
    return send(d.email, `Clase suspendida el ${classDay} - ${x.school}`, '⛔ Clase suspendida', body, '#F59E0B')
  }
  // Pagos a la escuela (migración 092): a sus administradores
  const walletBtn = btn(`${appUrl}/dashboard/school/${x.schoolId ?? ''}`, 'Ver la billetera de la escuela')
  if (kind === 'SCHOOL_PAYOUT_PAID') {
    const body = p(`${hi} SportBooking le pagó a <strong>${school}</strong> <strong>$${n(x.amount)} ARS</strong>${x.transferRef ? ` (transferencia ${esc(String(x.transferRef))})` : ''}.`)
      + p(x.hasReceipt ? 'El comprobante está en la billetera de la escuela.' : 'El detalle está en la billetera de la escuela.')
      + walletBtn
    return send(d.email, `Pago recibido: ${x.school} - SportBooking`, '✅ Pago recibido', body, '#10B981')
  }
  if (kind === 'SCHOOL_PAYOUT_REJECTED') {
    const body = p(`${hi} la solicitud de pago de <strong>${n(x.amount)} créditos</strong> de <strong>${school}</strong> fue rechazada.`)
      + (x.reason ? p(`Motivo: ${esc(String(x.reason))}`) : '')
      + p('El monto volvió al disponible: pueden pedirlo de nuevo.')
      + walletBtn
    return send(d.email, `Solicitud de pago rechazada: ${x.school} - SportBooking`, 'Solicitud rechazada', body, '#EF4444')
  }
  console.warn(`sendSchoolEmail: tipo desconocido ${kind}`)
}
