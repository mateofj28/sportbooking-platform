'use client'

// ============================================================
// hooks/use-schools.ts
// Escuelas de fútbol — Etapa 1 (migración 086, spec .kiro/specs/escuela-futbol).
// Todo pasa por funciones de la base. Las mutaciones del panel devuelven la ficha completa
// de la escuela y la dejan en la caché (como los entrenadores).
// ============================================================

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { callRpc } from '@/lib/supabase-helpers'
import { useAuthStore } from '@/stores/auth-store'

export const SCHOOLS_KEY = ['schools'] as const

export type SchoolStatus = 'DRAFT' | 'PUBLISHED' | 'SUSPENDED'
export type SchoolMemberKind = 'ADMIN' | 'TEACHER'
export type FirstFeeMode = 'FULL' | 'PRORATED'

export interface SchoolSchedule { id: string; dayOfWeek: number; startTime: string; endTime: string }
export interface SchoolDivision {
    id: string; name: string; ageFrom: number | null; ageTo: number | null
    venueId: string | null; location: string; monthlyFee: number; finalFee: number; capacity: number
    whatsappGroupUrl: string | null; isActive: boolean; schedules: SchoolSchedule[]; teacherIds: string[]
}
export interface SchoolTeacher {
    id: string; firstName: string; lastName: string; photoUrl: string | null; phone: string | null
    memberUserId: string | null; divisionIds: string[]
}
export interface SchoolMember { userId: string; firstName: string; lastName: string; email: string | null; kind: SchoolMemberKind; createdAt: string }
export interface SchoolInvitation { id: string; kind: SchoolMemberKind; dni: string; email: string | null; hasAccount: boolean; name: string | null; createdAt: string }
export interface SchoolQuestion { id: string; text: string; required: boolean; position: number }

export interface SchoolPanel {
    schoolId: string; name: string; description: string | null; logoUrl: string | null
    sportId: string; sportName: string; phone: string | null; whatsappGroupUrl: string | null
    status: SchoolStatus; publishedAt: string | null; suspendedAt: string | null; suspendedReason: string | null
    commissionPercent: number; firstFeeMode: FirstFeeMode; createdAt: string
    myKind: SchoolMemberKind | null; isPlatformAdmin: boolean; publishProblems: string[]
    divisions: SchoolDivision[]; teachers: SchoolTeacher[]; members: SchoolMember[]
    invitations: SchoolInvitation[]; questions: SchoolQuestion[]
}

export interface MySchool { schoolId: string; name: string; logoUrl: string | null; status: SchoolStatus; kind: SchoolMemberKind }
export interface MyInvitation { id: string; schoolId: string; schoolName: string; logoUrl: string | null; kind: SchoolMemberKind; invitedBy: string | null; createdAt: string }

async function rpc<T>(fn: string, params?: Record<string, unknown>): Promise<T> {
    const { data, error } = await callRpc<T>(fn, params)
    if (error) throw new Error(error)
    return data as T
}

// ---------------------------------------------------------------
// Pertenencia del usuario (contexto "Mi escuela") e invitaciones
// ---------------------------------------------------------------

export function useMySchools() {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'mine', userId],
        enabled: !!userId,
        staleTime: 60_000,
        queryFn: () => rpc<MySchool[]>('my_schools'),
    })
}

export function useMySchoolInvitations() {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'invitations', userId],
        enabled: !!userId,
        staleTime: 60_000,
        queryFn: () => rpc<MyInvitation[]>('my_school_invitations'),
    })
}

export function useAnswerSchoolInvitation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (v: { id: string; accept: boolean }) => rpc<MyInvitation[]>('school_answer_invitation', { p_id: v.id, p_accept: v.accept }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: SCHOOLS_KEY }),
    })
}

// ---------------------------------------------------------------
// Panel de una escuela (miembros y admin general)
// ---------------------------------------------------------------

export function useSchoolPanel(schoolId: string | null) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'panel', schoolId, userId],
        enabled: !!userId && !!schoolId,
        queryFn: () => rpc<SchoolPanel>('school_my_panel', { p_school: schoolId }),
    })
}

/** Mutación que devuelve la ficha completa: la deja en la caché e invalida listas. */
function useSchoolMutation<V>(fn: string, toParams: (v: V) => Record<string, unknown>) {
    const queryClient = useQueryClient()
    const userId = useAuthStore((s) => s.user?.id)
    return useMutation({
        mutationFn: (v: V) => rpc<SchoolPanel>(fn, toParams(v)),
        onSuccess: (panel) => {
            queryClient.setQueryData([...SCHOOLS_KEY, 'panel', panel.schoolId, userId], panel)
            queryClient.invalidateQueries({ queryKey: [...SCHOOLS_KEY, 'admin'] })
            queryClient.invalidateQueries({ queryKey: [...SCHOOLS_KEY, 'mine'] })
            queryClient.invalidateQueries({ queryKey: [...SCHOOLS_KEY, 'public'] })
        },
    })
}

export function useUpdateSchoolProfile() {
    return useSchoolMutation<{ schoolId: string; name: string; description: string; logoUrl: string; phone: string; whatsapp: string }>(
        'school_update_profile', (v) => ({
            p_school: v.schoolId, p_name: v.name, p_description: v.description, p_logo_url: v.logoUrl,
            p_phone: v.phone, p_whatsapp: v.whatsapp,
        }))
}

export function useSetSchoolPublished() {
    return useSchoolMutation<{ schoolId: string; publish: boolean }>('school_set_published',
        (v) => ({ p_school: v.schoolId, p_publish: v.publish }))
}

export interface DivisionInput {
    schoolId: string; id: string | null; name: string; ageFrom: number | null; ageTo: number | null
    venueId: string | null; location: string; monthlyFee: number; capacity: number
    whatsapp: string; isActive: boolean; teacherIds: string[]
}

export function useSaveDivision() {
    return useSchoolMutation<DivisionInput>('school_save_division', (v) => ({
        p_school: v.schoolId, p_id: v.id, p_name: v.name, p_age_from: v.ageFrom, p_age_to: v.ageTo,
        p_venue_id: v.venueId, p_location: v.location, p_monthly_fee: v.monthlyFee, p_capacity: v.capacity,
        p_whatsapp: v.whatsapp, p_is_active: v.isActive, p_teacher_ids: v.teacherIds,
    }))
}

export function useDeleteDivision() {
    return useSchoolMutation<string>('school_delete_division', (id) => ({ p_division: id }))
}

export function useSaveSchedule() {
    return useSchoolMutation<{ divisionId: string; id: string | null; dayOfWeek: number; startTime: string; endTime: string }>(
        'school_save_schedule', (v) => ({ p_division: v.divisionId, p_id: v.id, p_day: v.dayOfWeek, p_start: v.startTime, p_end: v.endTime }))
}

export function useDeleteSchedule() {
    return useSchoolMutation<string>('school_delete_schedule', (id) => ({ p_id: id }))
}

export interface TeacherInput {
    schoolId: string; id: string | null; firstName: string; lastName: string; photoUrl: string; phone: string
    memberUserId: string | null; divisionIds: string[]
}

export function useSaveTeacher() {
    return useSchoolMutation<TeacherInput>('school_save_teacher', (v) => ({
        p_school: v.schoolId, p_id: v.id, p_first_name: v.firstName, p_last_name: v.lastName, p_photo_url: v.photoUrl,
        p_phone: v.phone, p_member_user_id: v.memberUserId, p_division_ids: v.divisionIds,
    }))
}

export function useDeleteTeacher() {
    return useSchoolMutation<string>('school_delete_teacher', (id) => ({ p_id: id }))
}

export function useSaveQuestions() {
    return useSchoolMutation<{ schoolId: string; questions: { text: string; required: boolean }[] }>(
        'school_save_questions', (v) => ({ p_school: v.schoolId, p_questions: v.questions }))
}

export function useInviteMember() {
    return useSchoolMutation<{ schoolId: string; dni: string; email: string; kind: SchoolMemberKind }>(
        'school_invite_member', (v) => ({ p_school: v.schoolId, p_dni: v.dni, p_email: v.email || null, p_kind: v.kind }))
}

export function useCancelInvitation() {
    return useSchoolMutation<string>('school_cancel_invitation', (id) => ({ p_id: id }))
}

/** kind null = quitar de la escuela. */
export function useSetMember() {
    return useSchoolMutation<{ schoolId: string; userId: string; kind: SchoolMemberKind | null }>(
        'school_set_member', (v) => ({ p_school: v.schoolId, p_user: v.userId, p_kind: v.kind }))
}

// ---------------------------------------------------------------
// Admin general
// ---------------------------------------------------------------

export interface AdminSchoolRow {
    schoolId: string; name: string; logoUrl: string | null; status: SchoolStatus; createdAt: string
    commissionPercent: number; divisions: number; admins: string[]
}

export function useAdminSchools(search: string, status: string, page: number, size = 20) {
    const isAdmin = useAuthStore((s) => s.user?.role === 'ADMIN')
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'admin', 'list', search, status, page, size],
        enabled: isAdmin,
        placeholderData: keepPreviousData,
        queryFn: () => rpc<{ total: number; counts: Record<string, number>; items: AdminSchoolRow[] }>('admin_schools', {
            p_search: search || null, p_status: status, p_page: page, p_size: size,
        }),
    })
}

export function useCreateSchool() {
    return useSchoolMutation<{ name: string; description: string; sportId: string; phone: string; commission: number; firstFeeMode: FirstFeeMode }>(
        'admin_create_school', (v) => ({
            p_name: v.name, p_description: v.description, p_sport: v.sportId, p_phone: v.phone,
            p_commission: v.commission, p_first_fee_mode: v.firstFeeMode,
        }))
}

export function useSetSchoolMoney() {
    return useSchoolMutation<{ schoolId: string; commission: number; firstFeeMode: FirstFeeMode }>(
        'admin_set_school_money', (v) => ({ p_school: v.schoolId, p_commission: v.commission, p_first_fee_mode: v.firstFeeMode }))
}

export function useSetSchoolStatus() {
    return useSchoolMutation<{ schoolId: string; suspend: boolean; reason: string | null }>(
        'admin_set_school_status', (v) => ({ p_school: v.schoolId, p_suspend: v.suspend, p_reason: v.reason }))
}

// ---------------------------------------------------------------
// Vista de cliente
// ---------------------------------------------------------------

export interface PublicSchoolCard {
    schoolId: string; name: string; logoUrl: string | null; description: string | null; sportName: string
    divisions: number; minFee: number | null; locations: string[]; days: number[]
}

export interface PublicSchool {
    schoolId: string; name: string; description: string | null; logoUrl: string | null; phone: string | null
    sportName: string; status: SchoolStatus
    teachers: { id: string; firstName: string; lastName: string; photoUrl: string | null; divisions: string[] }[]
    divisions: {
        id: string; name: string; ageFrom: number | null; ageTo: number | null; venueId: string | null; location: string
        finalFee: number; capacity: number; schedules: Omit<SchoolSchedule, 'id'>[]; teachers: string[]
    }[]
}

export function useSearchSchools(search: string, page: number, size = 12) {
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'public', 'search', search, page, size],
        placeholderData: keepPreviousData,
        queryFn: () => rpc<{ total: number; items: PublicSchoolCard[] }>('search_schools', { p_search: search || null, p_page: page, p_size: size }),
    })
}

export function usePublicSchool(schoolId: string) {
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'public', 'profile', schoolId],
        enabled: !!schoolId,
        queryFn: () => rpc<PublicSchool>('school_public_profile', { p_school: schoolId }),
    })
}
