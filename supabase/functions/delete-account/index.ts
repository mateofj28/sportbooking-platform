// delete-account/index.ts
// El usuario elimina su propia cuenta. No se borran filas (hay reservas, créditos y cuotas que son registros de
// dinero): se anonimizan los datos personales (anonymize_account, migración 109) y se bloquea el acceso en Auth.
//
// Pasos: 1) identificar al usuario por su token, 2) verificar la contraseña y la confirmación escrita,
// 3) anonimizar en la base (falla si hay reservas próximas, escuelas o cuotas), 4) liberar el email, cambiar la
// contraseña, bloquear el acceso y cerrar las sesiones. Si el paso 4 falla, reintentar es seguro (idempotente).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { createAdminClient, ok, err, corsHeaders } from '../_shared/db.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const header = req.headers.get('Authorization') ?? ''
    const token = header.replace(/^Bearer\s+/i, '').trim()
    if (!token) return err('No autorizado', 401)

    const admin = createAdminClient()
    const { data: auth, error: authError } = await admin.auth.getUser(token)
    if (authError || !auth.user) return err('No autorizado', 401)
    const user = auth.user

    const body = await req.json().catch(() => ({}))
    const password = typeof body?.password === 'string' ? body.password : ''
    if (body?.confirm !== 'ELIMINAR') return err('Escribí ELIMINAR para confirmar')
    if (!password) return err('Ingresá tu contraseña para confirmar')
    if (!user.email) return err('No se pudo verificar tu cuenta', 400)

    // Contraseña: se prueba con un cliente aparte para no tocar la sesión de quien llama
    const url = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const verifier = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } })
    const { error: pwError } = await verifier.auth.signInWithPassword({ email: user.email, password })
    if (pwError) return err('La contraseña no es correcta', 400)

    // Base: anonimiza (rechaza si hay algo pendiente: el mensaje ya está en español)
    const { error: dbError } = await admin.rpc('anonymize_account', { p_user: user.id })
    if (dbError) return err(dbError.message, dbError.code === 'P0001' ? 409 : 400)

    // Auth: libera el email, invalida la contraseña y bloquea el acceso
    const fake = `eliminada-${user.id.replace(/-/g, '').slice(0, 12)}@deleted.invalid`
    const { error: updError } = await admin.auth.admin.updateUserById(user.id, {
      email: fake,
      email_confirm: true,
      password: crypto.randomUUID() + crypto.randomUUID(),
      ban_duration: '876000h',
      user_metadata: {},
    })
    if (updError) return err('Tu cuenta se anonimizó pero no pudimos cerrar el acceso. Volvé a intentar.', 500)

    await admin.auth.admin.signOut(token, 'global').catch(() => undefined)

    return ok({ deleted: true })
  } catch (e) {
    return err(`Error interno: ${String(e)}`, 500)
  }
})
