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

export interface MySchool {
    schoolId: string; name: string; logoUrl: string | null; status: SchoolStatus; kind: SchoolMemberKind
    /** Postulaciones por resolver (esperando aprobación o en lista de espera). Solo si la administra (migración 095). */
    pendingApplications?: number
    /** Miembros que se sumaron desde la última vez que abrió "Miembros" (migración 097). */
    newMembers?: number
}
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
        staleTime: 30_000,
        // El contador de postulaciones del menú se actualiza solo (como la campana)
        refetchInterval: 30_000,
        refetchOnWindowFocus: true,
        queryFn: () => rpc<MySchool[]>('my_schools'),
    })
}

/** Al abrir "Postulaciones": las que había dejan de ser nuevas (contador y avisos, migración 096). */
export function useMarkApplicationsSeen() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (schoolId: string) => rpc<null>('mark_school_applications_seen', { p_school: schoolId }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: [...SCHOOLS_KEY, 'mine'] })
            void queryClient.invalidateQueries({ queryKey: ['notifications'] })
        },
    })
}

/** Al abrir "Miembros": los que se sumaron dejan de ser nuevos (migración 097). */
export function useMarkMembersSeen() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (schoolId: string) => rpc<null>('mark_school_members_seen', { p_school: schoolId }),
        onSuccess: () => { void queryClient.invalidateQueries({ queryKey: [...SCHOOLS_KEY, 'mine'] }) },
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
    /** Preguntas propias para postular (migración 088). */
    questions: { id: string; text: string; required: boolean }[]
    teachers: { id: string; firstName: string; lastName: string; photoUrl: string | null; divisions: string[] }[]
    divisions: {
        id: string; name: string; ageFrom: number | null; ageTo: number | null; venueId: string | null; location: string
        finalFee: number; capacity: number; spotsLeft: number; schedules: Omit<SchoolSchedule, 'id'>[]; teachers: string[]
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

// ---------------------------------------------------------------
// Etapa 2: alumnos, postulaciones e inscripciones (migración 088)
// ---------------------------------------------------------------

export type EnrollmentStatus = 'PENDING' | 'WAITLIST' | 'ACTIVE' | 'REJECTED' | 'WITHDRAWN' | 'DROPPED'
export type FeeStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'VOID'

export interface StudentPerson {
    firstName: string; lastName: string; birthDate: string; age: number; dni: string; emergencyName: string; emergencyPhone: string
}
export interface MyEnrollment {
    enrollmentId: string; schoolId: string; schoolName: string; schoolLogoUrl: string | null; status: EnrollmentStatus
    divisionName: string | null; requestedDivisionName: string | null; holdAmount: number
    /** Cobro automático de la cuota (migración 089). */
    autoPay: boolean
    /** Novedades del seguimiento sin ver (observaciones, actividades, suspensiones): punto azul (migración 106). */
    news: number
    requestedAt: string; decidedAt: string | null; rejectReason: string | null; endedAt: string | null
    waitlistPosition: number | null; whatsappSchool: string | null; whatsappDivision: string | null
    fees: { feeId: string; period: string; total: number; status: FeeStatus; dueDate: string; paidAt: string | null }[]
}
export interface MyStudent extends StudentPerson { studentId: string; enrollments: MyEnrollment[] }

export interface SchoolApplication {
    enrollmentId: string; status: 'PENDING' | 'WAITLIST'; requestedAt: string; holdAmount: number
    requestedDivisionId: string | null; requestedDivisionName: string | null
    student: StudentPerson; guardian: { name: string | null; email: string | null; phone: string | null }
    answers: { question: string; answer: string }[]
}
export interface SchoolStudentRow {
    enrollmentId: string; status: 'ACTIVE' | 'DROPPED'; divisionId: string | null; divisionName: string | null
    since: string | null; endedAt: string | null; student: StudentPerson
    guardian: { name: string | null; email: string | null; phone: string | null }; overdueFees: number; upToDate: boolean
}

export function useMyStudents() {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'students', 'mine', userId],
        enabled: !!userId,
        queryFn: () => rpc<MyStudent[]>('my_students'),
    })
}

/** Mutación del padre o de la escuela: refresca alumnos, postulaciones, perfil público y billetera. */
function useEnrollmentMutation<V, R = unknown>(fn: string, toParams: (v: V) => Record<string, unknown>) {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (v: V) => rpc<R>(fn, toParams(v)),
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: SCHOOLS_KEY })
            queryClient.invalidateQueries({ queryKey: ['wallet'] })
        },
    })
}

export interface StudentInput {
    id: string | null; firstName: string; lastName: string; birthDate: string; dni: string; emergencyName: string; emergencyPhone: string
}
export function useSaveStudent() {
    return useEnrollmentMutation<StudentInput, string>('guardian_save_student', (v) => ({
        p_id: v.id, p_first_name: v.firstName, p_last_name: v.lastName, p_birth_date: v.birthDate, p_dni: v.dni,
        p_emergency_name: v.emergencyName, p_emergency_phone: v.emergencyPhone,
    }))
}
export function useDeleteStudent() {
    return useEnrollmentMutation<string>('guardian_delete_student', (id) => ({ p_id: id }))
}

export function useApplyToSchool() {
    return useEnrollmentMutation<{ studentId: string; divisionId: string; answers: Record<string, string>; expected: number },
        { enrollmentId: string; status: 'PENDING' | 'WAITLIST'; held: number }>(
            'school_apply', (v) => ({ p_student: v.studentId, p_division: v.divisionId, p_answers: v.answers, p_expected: v.expected }))
}
export function useWithdrawApplication() {
    return useEnrollmentMutation<string, { refunded: number }>('school_withdraw', (id) => ({ p_enrollment: id }))
}
export function useDropEnrollment() {
    return useEnrollmentMutation<string>('school_drop', (id) => ({ p_enrollment: id }))
}

export function useSchoolApplications(schoolId: string | null) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'applications', schoolId, userId],
        enabled: !!userId && !!schoolId,
        queryFn: () => rpc<SchoolApplication[]>('school_applications', { p_school: schoolId }),
    })
}

export interface DecideResult { approved: boolean; rejected?: boolean; needsCredits?: boolean; missing?: number; charged?: number; refunded?: number; extra?: number }
export function useDecideApplication() {
    return useEnrollmentMutation<{ enrollmentId: string; approve: boolean; divisionId: string | null; reason: string | null }, DecideResult>(
        'school_decide', (v) => ({ p_enrollment: v.enrollmentId, p_approve: v.approve, p_division: v.divisionId, p_reason: v.reason }))
}

export function useSchoolStudents(schoolId: string | null, divisionId: string | null, status: 'ACTIVE' | 'DROPPED', search: string) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'school-students', schoolId, divisionId, status, search, userId],
        enabled: !!userId && !!schoolId,
        placeholderData: keepPreviousData,
        queryFn: () => rpc<SchoolStudentRow[]>('school_students', {
            p_school: schoolId, p_division: divisionId, p_status: status, p_search: search || null,
        }),
    })
}
export function useMoveStudent() {
    return useEnrollmentMutation<{ enrollmentId: string; divisionId: string }>('school_move_student',
        (v) => ({ p_enrollment: v.enrollmentId, p_division: v.divisionId }))
}

// ---------------------------------------------------------------
// Etapa 3: cuotas mensuales (migración 089)
// ---------------------------------------------------------------

/** Cuotas por pagar y vencidas del padre (cartel y punto azul). */
export function useMySchoolAlerts() {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'alerts', userId],
        enabled: !!userId,
        staleTime: 60_000,
        // news = actividades, observaciones o suspensiones compartidas sin ver (migración 090)
        queryFn: () => rpc<{ due: number; overdue: number; total: number; news: number }>('my_school_alerts'),
    })
}

export function usePaySchoolFee() {
    return useEnrollmentMutation<{ feeId: string; expected: number }, { paid: boolean; total: number }>(
        'school_pay_fee', (v) => ({ p_fee: v.feeId, p_expected: v.expected }))
}

export function useSetSchoolAutoPay() {
    return useEnrollmentMutation<{ enrollmentId: string; autoPay: boolean }>(
        'school_set_auto_pay', (v) => ({ p_enrollment: v.enrollmentId, p_auto: v.autoPay }))
}

// ---------------------------------------------------------------
// Etapa 4: clases, asistencia, actividad y observaciones (migración 090)
// ---------------------------------------------------------------

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED'

export interface CalendarClass {
    divisionId: string; divisionName: string; date: string; startTime: string; endTime: string
    classId: string | null; status: 'NORMAL' | 'SUSPENDED'; suspendReason: string | null
    hasActivity: boolean; activityShared: boolean; marked: number; present: number; roster: number
}
export interface ClassDetail {
    divisionId: string; divisionName: string; date: string; startTime: string; endTime: string | null
    classId: string | null; status: 'NORMAL' | 'SUSPENDED'; suspendReason: string | null
    activity: string | null; activityShared: boolean; activityBy: string | null; activityAt: string | null; isFuture: boolean
    roster: { enrollmentId: string; firstName: string; lastName: string; age: number; status: AttendanceStatus | null; markedBy: string | null }[]
}
export interface AttendanceSummary { present: number; absent: number; excused: number; items: { date: string; startTime: string; status: AttendanceStatus }[] }
export interface StudentTracking {
    observations: { id: string; body: string; shared: boolean; author: string | null; mine: boolean; createdAt: string; editedAt: string | null }[]
    attendance: AttendanceSummary
}
export interface SchoolFeed {
    attendance: AttendanceSummary
    activities: { date: string; startTime: string; text: string; by: string | null }[]
    observations: { body: string; author: string | null; createdAt: string }[]
    suspended: { date: string; startTime: string; reason: string }[]
}

export function useSchoolCalendar(schoolId: string, from: string, days: number, divisionId: string | null) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'calendar', schoolId, from, days, divisionId, userId],
        enabled: !!userId && !!schoolId,
        placeholderData: keepPreviousData,
        queryFn: () => rpc<CalendarClass[]>('school_calendar', { p_school: schoolId, p_from: from, p_days: days, p_division: divisionId }),
    })
}

export function useClassDetail(key: { divisionId: string; date: string; startTime: string } | null) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'class', key?.divisionId, key?.date, key?.startTime, userId],
        enabled: !!userId && !!key,
        queryFn: () => rpc<ClassDetail>('school_class_detail', { p_division: key!.divisionId, p_date: key!.date, p_start: key!.startTime }),
    })
}

type ClassKey = { divisionId: string; date: string; startTime: string }
export function useMarkAttendance() {
    return useEnrollmentMutation<ClassKey & { items: { enrollmentId: string; status: AttendanceStatus }[] }>('school_mark_attendance',
        (v) => ({ p_division: v.divisionId, p_date: v.date, p_start: v.startTime, p_items: v.items }))
}
export function useSaveActivity() {
    return useEnrollmentMutation<ClassKey & { text: string; shared: boolean }>('school_save_activity',
        (v) => ({ p_division: v.divisionId, p_date: v.date, p_start: v.startTime, p_text: v.text, p_shared: v.shared }))
}
export function useSuspendClass() {
    return useEnrollmentMutation<ClassKey & { suspend: boolean; reason: string | null }>('school_suspend_class',
        (v) => ({ p_division: v.divisionId, p_date: v.date, p_start: v.startTime, p_suspend: v.suspend, p_reason: v.reason }))
}

export function useStudentTracking(enrollmentId: string | null) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'tracking', enrollmentId, userId],
        enabled: !!userId && !!enrollmentId,
        queryFn: () => rpc<StudentTracking>('school_student_tracking', { p_enrollment: enrollmentId }),
    })
}
export function useSaveObservation() {
    return useEnrollmentMutation<{ enrollmentId: string; id: string | null; body: string; shared: boolean }>('school_save_observation',
        (v) => ({ p_enrollment: v.enrollmentId, p_id: v.id, p_body: v.body, p_shared: v.shared }))
}
export function useDeleteObservation() {
    return useEnrollmentMutation<string>('school_delete_observation', (id) => ({ p_id: id }))
}

export function useMySchoolFeed(enrollmentId: string | null) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...SCHOOLS_KEY, 'feed', enrollmentId, userId],
        enabled: !!userId && !!enrollmentId,
        queryFn: () => rpc<SchoolFeed>('my_school_feed', { p_enrollment: enrollmentId }),
    })
}
export function useMarkSchoolFeedSeen() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (enrollmentId: string) => rpc<void>('mark_school_feed_seen', { p_enrollment: enrollmentId }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: [...SCHOOLS_KEY, 'alerts'] })
            void queryClient.invalidateQueries({ queryKey: [...SCHOOLS_KEY, 'students', 'mine'] })
        },
    })
}
