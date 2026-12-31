'use client'
import { toAppError } from '@/lib/error-messages'

// ============================================================
// hooks/use-auth.ts
// Hook de autenticación basado en Supabase Auth.
//
// Expone login, register, logout y el estado del usuario.
// Las mutaciones usan useMutation de TanStack Query para
// mantener el patrón existente (isPending, error, onSuccess).
// La navegación post-login se hace en el componente, no aquí,
// para mantener el hook sin acoplamiento al router.
// ============================================================

import { useMutation } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth-store'
import { safeNextPath } from '@/lib/redirect'
import type { LoginCredentials, RegisterData } from '@/types'

export function useAuth() {
    // Selectores granulares para evitar re-renders innecesarios del componente consumidor
    const user = useAuthStore((s) => s.user)
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
    const storeLogout = useAuthStore((s) => s.logout)

    // ---- LOGIN ----
    const login = useMutation({
        mutationFn: async (credentials: LoginCredentials) => {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: credentials.email,
                password: credentials.password,
            })
            if (error) throw toAppError(error)
            if (!data.session) throw new Error('No se pudo iniciar sesión')
            return data
        },
      // El store se actualiza automáticamente via onAuthStateChange en AuthHydration.
      // No necesitamos hacer nada aquí — el componente maneja la navegación.
  })

    // ---- REGISTER ----
    const register = useMutation({
        mutationFn: async (data: RegisterData & { next?: string }) => {
            // Solo se conserva `next` si es una ruta interna válida
            const safeNext = safeNextPath(data.next)
            const { data: result, error } = await supabase.auth.signUp({
                email: data.email,
                password: data.password,
                options: {
                    // Después de confirmar el email, Supabase redirige aquí
                    emailRedirectTo: safeNext
                        ? `${window.location.origin}/login?next=${encodeURIComponent(safeNext)}`
                        : `${window.location.origin}/login`,
                    data: {
                        first_name: data.firstName,
                        last_name: data.lastName,
                        phone: data.phone,
                        dni: data.dni || null,
                        // Sin provincia: la publicidad usa la ubicación actual, no el perfil
                    },
                },
            })
            if (error) throw toAppError(error)
            if (!result.user) throw new Error('No se pudo crear el usuario')
            return result
        },
    })

    // ---- LOGOUT ----
    const logout = async () => {
        // 1. Cerrar sesión en Supabase (invalida el token)
        await supabase.auth.signOut()
        // 2. Limpiar el store local (onAuthStateChange también lo hace,
        //    pero esto garantiza inmediatez en la UI)
        storeLogout()
    }

    return {
        user,
        isAuthenticated,
      login,
      register,
      logout,
  }
}
