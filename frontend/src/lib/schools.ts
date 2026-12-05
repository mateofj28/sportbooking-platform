// ============================================================
// lib/schools.ts
// Constantes y textos de las escuelas de fútbol (migración 086). Los límites replican los
// CHECK y las validaciones de la base: la base es la que garantiza.
// ============================================================
import { formatClock } from '@/lib/datetime'
import { WEEKDAYS } from '@/lib/trainers'
import type { FirstFeeMode, SchoolMemberKind, SchoolSchedule, SchoolStatus } from '@/hooks/use-schools'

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
