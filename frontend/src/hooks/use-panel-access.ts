'use client'

// ============================================================
// hooks/use-panel-access.ts
// Quién entra al panel (/dashboard) y con qué menú. Una sola fuente para el layout, la barra
// lateral, el navbar y el drawer.
//   - Por rol: ADMIN, VENUE_ADMIN, TRAINER.
//   - Por pertenencia (spec escuela-futbol, F2): administrador o profesor de alguna escuela.
//     No es un rol: se agrega el "rol de panel" SCHOOL a los que ya tiene el usuario.
// La autorización real está en la base; esto solo decide qué se muestra.
// ============================================================

import { useAuthStore } from '@/stores/auth-store'
import { useMySchools } from '@/hooks/use-schools'

// SCHOOL = miembro de alguna escuela; SCHOOL_ADMIN = además la administra (ve sus notificaciones, migración 095)
export type PanelRole = 'ADMIN' | 'VENUE_ADMIN' | 'TRAINER' | 'SCHOOL' | 'SCHOOL_ADMIN'
const ROLE_PANEL: PanelRole[] = ['ADMIN', 'VENUE_ADMIN', 'TRAINER']

export function usePanelAccess() {
    const role = useAuthStore((s) => s.user?.role)
    const { data: schools, isLoading } = useMySchools()
    const isSchoolMember = (schools?.length ?? 0) > 0
    const isSchoolAdmin = (schools ?? []).some((s) => s.kind === 'ADMIN')
    const pendingApplications = (schools ?? []).reduce((n, s) => n + (s.pendingApplications ?? 0), 0)
    const roles: PanelRole[] = [
        ...(ROLE_PANEL.includes(role as PanelRole) ? [role as PanelRole] : []),
        ...(isSchoolMember ? ['SCHOOL' as const] : []),
        ...(isSchoolAdmin ? ['SCHOOL_ADMIN' as const] : []),
    ]
    const byRole = ROLE_PANEL.includes(role as PanelRole)
    return {
        roles,
        hasPanel: roles.length > 0,
        isSchoolMember,
        isSchoolAdmin,
        /** Postulaciones por resolver en las escuelas que administra (contador de "Mi escuela"). */
        pendingApplications,
        schools: schools ?? [],
        /** Solo hace falta esperar la pertenencia si el rol no da panel. */
        loading: !byRole && isLoading,
        panelLabel: byRole ? (role === 'TRAINER' ? 'Mi panel' : 'Panel de administración') : 'Mi escuela',
    }
}
