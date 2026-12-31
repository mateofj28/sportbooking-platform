'use client'

// ============================================================
// hooks/use-invitations.ts
// Invitaciones a reservas (migración 114): lista del titular, invitar por email o link,
// bandeja del invitado, aceptar / rechazar / salir y aviso de novedades.
// Todo pasa por funciones de la base; la base garantiza las reglas.
// ============================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { callRpc } from '@/lib/supabase-helpers'
import { toAppError } from '@/lib/error-messages'
import { useAuthStore } from '@/stores/auth-store'
import {
    INVITATION_FALLBACK,
    isPlausibleToken,
    type InvitationDetail,
    type MyInvitationsData,
    type OwnerInvitationsData,
    type TokenInfo,
} from '@/lib/invitations'

const INVITATIONS_KEY = ['invitations'] as const
const UNSEEN_KEY = [...INVITATIONS_KEY, 'unseen'] as const

async function rpc<T>(fn: string, params?: Record<string, unknown>): Promise<T> {
    const { data, error } = await callRpc<T>(fn, params)
    if (error) throw toAppError(error, INVITATION_FALLBACK)
    return data as T
}

/** Mutación genérica: invalida ['invitations'] y, si se pide, también ['bookings']. */
function useInvitationMutation<V, R = unknown>(
    fn: string,
    params: (v: V) => Record<string, unknown>,
    alsoBookings = false,
) {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: (v: V) => rpc<R>(fn, params(v)),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: INVITATIONS_KEY })
            if (alsoBookings) void qc.invalidateQueries({ queryKey: ['bookings'] })
        },
    })
}

// ---------------------------------------------------------------
// Titular
// ---------------------------------------------------------------

export function useBookingInvitations(bookingId: string | null | undefined) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...INVITATIONS_KEY, 'owner', bookingId],
        enabled: !!userId && !!bookingId,
        staleTime: 0,
        refetchOnWindowFocus: true,
        queryFn: () => rpc<OwnerInvitationsData>('booking_invitations_owner', { p_booking: bookingId }),
    })
}

export function useInviteByEmail() {
    return useInvitationMutation<{ bookingId: string; email: string }, { id: string }>(
        'invite_booking_by_email',
        (v) => ({ p_booking: v.bookingId, p_email: v.email }),
    )
}

export function useRevokeInvitation() {
    return useInvitationMutation<string>('revoke_booking_invitation', (id) => ({ p_invitation: id }))
}

/** Devuelve el token del link (lo crea si falta). */
export function useGetInviteLink() {
    return useInvitationMutation<string, string>('get_booking_invite_link', (bookingId) => ({ p_booking: bookingId }))
}

/** Devuelve el token nuevo; el anterior deja de funcionar. */
export function useRegenerateInviteLink() {
    return useInvitationMutation<string, string>('regenerate_booking_invite_link', (bookingId) => ({ p_booking: bookingId }))
}

// ---------------------------------------------------------------
// Invitado
// ---------------------------------------------------------------

export function useMyInvitations() {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...INVITATIONS_KEY, 'mine', userId],
        enabled: !!userId,
        queryFn: () => rpc<MyInvitationsData>('my_booking_invitations'),
    })
}

export function useInvitationDetail(invitationId: string | null | undefined) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...INVITATIONS_KEY, 'detail', userId, invitationId],
        enabled: !!userId && !!invitationId,
        queryFn: () => rpc<InvitationDetail>('booking_invitation_detail', { p_invitation: invitationId }),
    })
}

export function useAcceptInvitation() {
    return useInvitationMutation<string>('accept_booking_invitation', (id) => ({ p_invitation: id }), true)
}

export function useDeclineInvitation() {
    return useInvitationMutation<string>('decline_booking_invitation', (id) => ({ p_invitation: id }))
}

export function useLeaveInvitation() {
    return useInvitationMutation<string>('leave_booking_invitation', (id) => ({ p_invitation: id }), true)
}

// ---------------------------------------------------------------
// Link (el rol anon no tiene RPC: solo con sesión)
// ---------------------------------------------------------------

export function useInvitationByToken(token: string | null | undefined, enabled = true) {
    const userId = useAuthStore((s) => s.user?.id)
    const valid = !!token && isPlausibleToken(token)
    return useQuery({
        queryKey: [...INVITATIONS_KEY, 'token', userId, token],
        enabled: enabled && !!userId && valid,
        queryFn: () => rpc<TokenInfo>('booking_invitation_by_token', { p_token: token }),
    })
}

export function useAcceptByToken() {
    return useInvitationMutation<string>('accept_invitation_by_token', (token) => ({ p_token: token }), true)
}

export function useDeclineByToken() {
    return useInvitationMutation<string>('decline_invitation_by_token', (token) => ({ p_token: token }))
}

// ---------------------------------------------------------------
// Punto azul
// ---------------------------------------------------------------

/** Hay invitaciones nuevas sin ver. */
export function useInvitationsUnseen() {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...UNSEEN_KEY, userId],
        enabled: !!userId,
        staleTime: 60_000,
        queryFn: () => rpc<boolean>('my_booking_invitations_unseen'),
    })
}

/** Recibe `fetchedAt` de la lista (o null = ahora). Invalida solo el aviso. */
export function useMarkInvitationsSeen() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: (upTo: string | null = null) => rpc<null>('mark_booking_invitations_seen', { p_up_to: upTo }),
        onSuccess: () => { void qc.invalidateQueries({ queryKey: UNSEEN_KEY }) },
    })
}

// ---------------------------------------------------------------
// Panel de administración
// ---------------------------------------------------------------

/** Jugadores confirmados de una reserva (solo nombres). */
export function useAdminBookingGuests(bookingId: string | null | undefined) {
    const role = useAuthStore((s) => s.user?.role)
    return useQuery({
        queryKey: [...INVITATIONS_KEY, 'admin-guests', bookingId],
        enabled: !!bookingId && (role === 'ADMIN' || role === 'VENUE_ADMIN'),
        queryFn: () => rpc<{ name: string | null }[]>('admin_booking_guests', { p_booking: bookingId }),
    })
}
