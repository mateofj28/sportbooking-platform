// ============================================================
// send-trainer-message/index.ts
// El entrenador le deja un mensaje a un alumno o a todos sus alumnos (migración 075).
// POST body: { body: string, student_id?: uuid } — sin student_id se envía a todos.
// Las reglas (es alumno, 1 a 500 caracteres, no suspendido) están en la base; acá se
// autentica, se llama a la función SQL y se manda el email (best-effort, nunca falla el envío).
// ============================================================

import { createAdminClient, ok, err, corsHeaders } from '../_shared/db.ts'
import { authUser, fullName } from '../_shared/classes.ts'
import { sendTrainerMessage } from '../_shared/email.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STATUS_BY_CODE: Record<string, number> = { TR001: 403, TR002: 400, TR003: 404, TR004: 403 }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const user = await authUser(req)
    if (!user) return err('No autorizado', 401)

    const { body, student_id } = await req.json()
    if (typeof body !== 'string') return err('Escribí el mensaje')
    if (student_id != null && (typeof student_id !== 'string' || !UUID.test(student_id))) return err('Alumno inválido')

    const supabase = createAdminClient()
    const { data, error } = student_id
      ? await (supabase.rpc as any)('send_trainer_message', { p_trainer: user.id, p_student: student_id, p_body: body })
      : await (supabase.rpc as any)('send_trainer_message_all', { p_trainer: user.id, p_body: body })
    if (error) {
      const code = String(error.code ?? '')
      if (code in STATUS_BY_CODE) return err(error.message, STATUS_BY_CODE[code])
      console.error('send-trainer-message rpc error:', error)
      return err('No se pudo enviar el mensaje', 500)
    }

    const ids: string[] = (data?.recipients ?? []).map((r: { studentId: string }) => r.studentId)

    // Emails (best-effort): de a 5 para no pasarse del límite del proveedor
    try {
      const { data: trainer } = await supabase.from('profiles').select('first_name, last_name').eq('id', user.id).maybeSingle()
      const { data: students } = await supabase.from('profiles').select('id, first_name, email').in('id', ids)
      const trainerName = fullName(trainer as never) || 'Tu entrenador'
      const list = (students ?? []).filter((s) => s.email)
      for (let i = 0; i < list.length; i += 5) {
        await Promise.allSettled(list.slice(i, i + 5).map((s) =>
          sendTrainerMessage({ email: s.email!, firstName: s.first_name ?? '', trainerName, body: body.trim() })))
      }
    } catch (e) {
      console.error('send-trainer-message email error:', e)
    }

    return ok({ sent: ids.length }, 201)
  } catch (e) {
    console.error('send-trainer-message error:', e)
    return err(`Error interno: ${String(e)}`, 500)
  }
})
