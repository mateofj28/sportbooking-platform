// ============================================================
// lib/schools.ts
// Constantes y textos de las escuelas de fútbol (migración 086). Los límites replican los
// CHECK y las validaciones de la base: la base es la que garantiza.
// ============================================================
import { formatClock } from '@/lib/datetime'
import { WEEKDAYS } from '@/lib/trainers'
import type { EnrollmentStatus, FeeStatus, FirstFeeMode, SchoolMemberKind, SchoolSchedule, SchoolStatus } from '@/hooks/use-schools'

/** Edad máxima de un alumno (hijo), igual que la base (migración 093). */
export const MAX_STUDENT_AGE = 18

export const SCHOOL_LIMITS = {
    nameMin: 2, nameMax: 80, description: 600, phone: 30,
    divisionNameMin: 2, divisionNameMax: 60, location: 200,
    feeMax: 10_000_000, capacityMax: 200, ageMax: 99,
    teacherName: 60, questions: 10, question: 200,
    suspendReasonMin: 3, suspendReasonMax: 300,
} as const

/** Link de invitación a un grupo de WhatsApp (igual que la base). */
export const WHATSAPP_GROUP_RE = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}$/

export const SCHOOL_STATUS_META: Record<SchoolStatus, { label: string; color: 'success' | 'warning' | 'danger' }> = {
    DRAFT: { label: 'Borrador', color: 'warning' },
    PUBLISHED: { label: 'Publicada', color: 'success' },
    SUSPENDED: { label: 'Suspendida', color: 'danger' },
}

export const MEMBER_KIND_LABEL: Record<SchoolMemberKind, string> = { ADMIN: 'Administrador', TEACHER: 'Profesor' }

export const FIRST_FEE_MODE_LABEL: Record<FirstFeeMode, string> = {
    FULL: 'Mes completo',
    PRORATED: 'Proporcional a los días que faltan',
}

/** "Lun 9:00 am a 10:30 am" */
export function scheduleLabel(s: Pick<SchoolSchedule, 'dayOfWeek' | 'startTime' | 'endTime'>): string {
    return `${WEEKDAYS[s.dayOfWeek].slice(0, 3)} ${formatClock(s.startTime)} a ${formatClock(s.endTime)}`
}

/** 8, 10 -> "8 a 10 años"; 8, null -> "Desde 8 años"; null, null -> "" */
export function agesLabel(from: number | null, to: number | null): string {
    if (from != null && to != null) return from === to ? `${from} años` : `${from} a ${to} años`
    if (from != null) return `Desde ${from} años`
    if (to != null) return `Hasta ${to} años`
    return ''
}


export const ENROLLMENT_STATUS_META: Record<EnrollmentStatus, { label: string; color: 'success' | 'warning' | 'danger' | 'default' | 'primary' }> = {
    PENDING: { label: 'Esperando aprobación', color: 'warning' },
    WAITLIST: { label: 'En lista de espera', color: 'primary' },
    ACTIVE: { label: 'Inscripto', color: 'success' },
    REJECTED: { label: 'No aprobada', color: 'danger' },
    WITHDRAWN: { label: 'Retirada', color: 'default' },
    DROPPED: { label: 'Dado de baja', color: 'default' },
}

export const FEE_STATUS_META: Record<FeeStatus, { label: string; color: 'success' | 'warning' | 'danger' | 'default' }> = {
    PENDING: { label: 'Por pagar', color: 'warning' },
    PAID: { label: 'Pagada', color: 'success' },
    OVERDUE: { label: 'Vencida', color: 'danger' },
    VOID: { label: 'Anulada', color: 'default' },
}

/** Estados que cuentan como "ya está en la escuela" (postulado, en espera o inscripto). */
export const OPEN_ENROLLMENT: EnrollmentStatus[] = ['PENDING', 'WAITLIST', 'ACTIVE']

/** Hijos que todavía no están en esa escuela (sin postulación vigente ni inscripción): se pueden postular. */
export function childrenMissingIn<T extends { enrollments: { schoolId: string; status: EnrollmentStatus }[] }>(
    students: T[] | undefined, schoolId: string,
): T[] {
    return (students ?? []).filter((s) => !s.enrollments.some((e) => e.schoolId === schoolId && OPEN_ENROLLMENT.includes(e.status)))
}

/** "2026-12-01" -> "Diciembre 2026" (período de una cuota). */
export function feePeriodLabel(period: string): string {
    const [y, m] = period.split('-').map(Number)
    const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
    return `${months[(m || 1) - 1]} ${y}`
}

export const ATTENDANCE_META: Record<'PRESENT' | 'ABSENT' | 'EXCUSED', { label: string; short: string; color: 'success' | 'danger' | 'warning' }> = {
    PRESENT: { label: 'Presente', short: 'P', color: 'success' },
    ABSENT: { label: 'Ausente', short: 'A', color: 'danger' },
    EXCUSED: { label: 'Justificado', short: 'J', color: 'warning' },
}

/** "2026-12-05" + 3 -> "2026-12-08" (fechas de calendario, sin zona horaria). */
export function addDays(ymd: string, n: number): string {
    const [y, m, d] = ymd.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Lunes de la semana de una fecha de calendario. */
export function mondayOf(ymd: string): string {
    const [y, m, d] = ymd.split('-').map(Number)
    const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7   // 0 = lunes
    return addDays(ymd, -dow)
}
