// ============================================================
// cron-school-invitations/index.ts
// Scheduled Edge Function — corre cada 5 minutos (pg_cron, migración 086).
//
// Manda el email de las invitaciones a escuelas (administrador o profesor) que todavía no se avisaron.
// Idempotente: claim_school_invitation_emails marca email_sent_at ANTES de devolver las filas,
// así una invitación se avisa una sola vez aunque el cron corra dos veces. Best-effort.
// ============================================================

import { createAdminClient } from '../_shared/db.ts'
import { requireCron } from '../_shared/cron-auth.ts'
import { sendSchoolInvitation } from '../_shared/email.ts'

Deno.serve(async (req) => {
  // Solo pg_cron (Authorization: Bearer CRON_SECRET, migración 060)
  const denied = requireCron(req)
  if (denied) return denied

  try {
    const supabase = createAdminClient()
    const { data, error } = await (supabase.rpc as any)('claim_school_invitation_emails', { p_limit: 50 })
    if (error) throw error
    const rows = (data ?? []) as {
      email: string | null; first_name: string | null; school_name: string; kind: 'ADMIN' | 'TEACHER'
      invited_by: string | null; has_account: boolean
    }[]

    const sent = rows.filter((r) => !!r.email)
    await Promise.allSettled(sent.map((r) => sendSchoolInvitation({
      email: r.email!, firstName: r.first_name, schoolName: r.school_name, kind: r.kind,
      invitedBy: r.invited_by, hasAccount: r.has_account,
    })))

    console.log(`cron-school-invitations: ${rows.length} invitaciones, ${sent.length} emails`)
    return new Response(JSON.stringify({ claimed: rows.length, emails: sent.length }), { status: 200 })
  } catch (e) {
    console.error('cron-school-invitations error:', e)
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 })
  }
})
