// ============================================================
// lib/trainers.ts
// Textos y helpers de Entrenadores (Etapa 1). Las reglas de verdad están en la base
// (migración 065); esto es solo presentación.
// ============================================================

import type { TrainerSlot, TrainerSport, TrainerStatus } from '@/hooks/use-trainer'
import { formatClock } from '@/lib/datetime'

/** 0 = lunes … 6 = domingo (igual que la base). */
export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const

/** ¿Para quién es la clase? (migración 102). Informativo: no impide reservar a nadie. */
export type SlotAudience = 'MALE' | 'FEMALE' | 'MIXED'
export const AUDIENCE_OPTIONS: { key: SlotAudience; label: string }[] = [
    { key: 'MALE', label: 'Masculino' },
    { key: 'FEMALE', label: 'Femenino' },
    { key: 'MIXED', label: 'Mixto' },
]
export function audienceLabel(a: SlotAudience | null | undefined): string {
    return AUDIENCE_OPTIONS.find((o) => o.key === a)?.label ?? 'Mixto'
}

/** "8ª, 7ª" (categorías de una franja, en el orden del deporte). */
export function categoriesLabel(cats: { name: string }[] | null | undefined): string {
    return (cats ?? []).map((c) => c.name).join(', ')
}

/** Las franjas van en horas en punto: 00:00 … 23:00. */
export const HALF_HOURS: string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

/** Duraciones posibles de una clase, en minutos: 30 min a 6 h, de a media hora. */
export const DURATION_OPTIONS: number[] = Array.from({ length: 12 }, (_, i) => (i + 1) * 30)

/** 30 → "30 min", 60 → "1 h", 90 → "1 h y media", 150 → "2 h y media". */
export function durationLabel(min: number): string {
    if (min < 60) return `${min} min`
    const h = Math.floor(min / 60)
    return min % 60 === 0 ? `${h} h` : `${h} h y media`
}

export const TRAINER_STATUS_META: Record<TrainerStatus, { label: string; color: 'success' | 'warning' | 'danger' }> = {
    DRAFT: { label: 'Borrador', color: 'warning' },
    PUBLISHED: { label: 'Publicado', color: 'success' },
    SUSPENDED: { label: 'Suspendido', color: 'danger' },
}

/** Límites de la base (CHECK de 065). */
export const TRAINER_LIMITS = {
    bio: 300,
    experience: 1000,
    location: 200,
    blockReason: 200,
    suspendReasonMin: 3,
    suspendReasonMax: 300,
    rateMax: 10_000_000,
} as const

/** "8:00 pm a 9:00 pm" y avisa si cruza la medianoche. */
export function slotRangeLabel(slot: Pick<TrainerSlot, 'startTime' | 'endTime'>): string {
    const crosses = slot.endTime <= slot.startTime
    return `${formatClock(slot.startTime)} a ${formatClock(slot.endTime)}${crosses ? ' (día siguiente)' : ''}`
}

/** Minutos que dura la franja (cruce de medianoche incluido). */
export function slotMinutes(slot: Pick<TrainerSlot, 'startTime' | 'endTime'>): number {
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
    const s = toMin(slot.startTime)
    const e = toMin(slot.endTime)
    return e > s ? e - s : e + 1440 - s
}

/** ¿Algún deporte da clases grupales? (cupo de alumnos mayor a 1) */
export function hasGroupSports(sports: Pick<TrainerSport, 'maxStudents'>[]): boolean {
    return sports.some((s) => (s.maxStudents ?? 1) > 1)
}

/** "1 h" / "30 min o 1 h" a partir de las duraciones (en minutos). */
export function durationsLabel(durations?: number[]): string {
    if (!durations?.length) return '—'
    const d = [...durations].sort((a, b) => a - b)
    return d.length === 1 ? durationLabel(d[0]) : `${d.slice(0, -1).map(durationLabel).join(', ')} o ${durationLabel(d[d.length - 1])}`
}

/** Precio final por hora: tarifa + comisión (mismo redondeo que la base). */
export function finalRate(rate: number, percent: number): number {
    return rate + Math.round((rate * percent) / 100)
}

/** Orden semanal: lunes primero, luego por hora de inicio. */
export function sortSlots<T extends Pick<TrainerSlot, 'dayOfWeek' | 'startTime'>>(slots: T[]): T[] {
    return [...slots].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
}

// ---------------------------------------------------------------
// Clases (Etapa 2)
// ---------------------------------------------------------------

/** Quién canceló, en palabras. */
export const CANCELLED_BY_LABEL: Record<string, string> = {
    CLIENT: 'el alumno',
    TRAINER: 'el entrenador',
    ADMIN: 'la administración',
    SYSTEM: 'el sistema',
}

/**
 * Estado de negocio de una reserva de clase (negocio.md): Realizada (pagada, la clase no terminó),
 * Completada (la clase terminó) o Cancelada.
 */
export function classBookingChip(
    b: { status: string; paymentStatus?: string; class: { start: string; end: string } }, nowMs: number,
): { label: string; color: 'primary' | 'success' | 'danger' | 'warning' | 'default' } {
    if (b.status === 'CANCELLED') return { label: 'Cancelada', color: 'danger' }
    // Fecha de clase fija sin pagar: todavía no es una reserva realizada (el cron la cancela si no se paga)
    if (b.paymentStatus === 'PENDING') {
        return new Date(b.class.start).getTime() <= nowMs ? { label: 'No se pagó', color: 'default' } : { label: 'Pendiente de pago', color: 'warning' }
    }
    if (b.status === 'COMPLETED' || new Date(b.class.end).getTime() <= nowMs) return { label: 'Completada', color: 'success' }
    return { label: 'Realizada', color: 'primary' }
}

/** Estado de una clase para el entrenador y el admin. */
export function classChip(
    c: { status: string; end: string; start: string }, nowMs: number,
): { label: string; color: 'primary' | 'success' | 'danger' | 'warning' } {
    if (c.status === 'CANCELLED') return { label: 'Cancelada', color: 'danger' }
    if (c.status === 'COMPLETED' || new Date(c.end).getTime() <= nowMs) return { label: 'Completada', color: 'success' }
    if (new Date(c.start).getTime() <= nowMs) return { label: 'En curso', color: 'warning' }
    return { label: 'Próxima', color: 'primary' }
}

/** Días AR: "lun, mié y vie" a partir de 0..6. */
export function daysLabel(days: number[]): string {
    const short = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']
    const d = [...new Set(days)].sort((a, b) => a - b).map((i) => short[i])
    return d.length <= 1 ? (d[0] ?? '—') : `${d.slice(0, -1).join(', ')} y ${d[d.length - 1]}`
}

const STUDENTS_COUNT = new Intl.NumberFormat('en-US')

/** Alumnos que tuvo un entrenador: 0 → "Sin alumnos todavía", 1 → "1 alumno", 1200 → "1,200 alumnos". */
export function studentsLabel(n: number): string {
    if (n <= 0) return 'Sin alumnos todavía'
    return `${STUDENTS_COUNT.format(n)} ${n === 1 ? 'alumno' : 'alumnos'}`
}
