'use client'

// ============================================================
// hooks/use-trainer-students.ts
// Alumnos del entrenador (migración 076): quienes completaron una clase con él, con su teléfono
// para escribirles por WhatsApp (lib/whatsapp.ts).
// ============================================================

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { callRpc } from '@/lib/supabase-helpers'
import { useAuthStore } from '@/stores/auth-store'

export interface TrainerStudent {
    studentId: string
    firstName: string
    lastName: string
    avatarUrl: string | null
    /** "+<código> <número>"; null si el alumno no cargó teléfono. */
    phone: string | null
    completedClasses: number
    /** Inicio de la última clase completada. */
    lastClassAt: string
    /** Categorías por deporte, sacadas de las clases que tomó (migración 103). */
    categories: { sport: string; names: string[] }[]
    /** Cantidad de observaciones que dejó el entrenador. */
    notes: number
    /** Cantidad de actividades que dejó el entrenador (migración 107). */
    activities: number
}

export function useTrainerStudents(search: string) {
    const userId = useAuthStore((s) => s.user?.id)
    const isTrainer = useAuthStore((s) => s.user?.role === 'TRAINER')
    return useQuery({
        queryKey: ['trainer-students', userId, search],
        enabled: !!userId && isTrainer,
        queryFn: async () => {
            const { data, error } = await callRpc<TrainerStudent[]>('trainer_students', { p_search: search || null })
            if (error) throw new Error(error)
            return data as TrainerStudent[]
        },
    })
}

// ---------------------------------------------------------------
// Admin general: alumnos de un entrenador (migración 083)
// ---------------------------------------------------------------

export interface AdminTrainerStudent {
    studentId: string
    firstName: string
    lastName: string
    avatarUrl: string | null
    email: string | null
    phone: string | null
    completedClasses: number
    firstClassAt: string
    lastClassAt: string
    /** Lo que pagó por esas clases (tarifa + comisión), en créditos. */
    paid: number
}

export function useAdminTrainerStudents(trainerId: string, search: string, page: number, size = 20) {
    const isAdmin = useAuthStore((s) => s.user?.role === 'ADMIN')
    return useQuery({
        queryKey: ['admin-trainer-students', trainerId, search, page, size],
        enabled: !!trainerId && isAdmin,
        placeholderData: keepPreviousData,
        queryFn: async () => {
            const { data, error } = await callRpc<{ total: number; items: AdminTrainerStudent[] }>('admin_trainer_students', {
                p_trainer: trainerId, p_search: search || null, p_page: page, p_size: size,
            })
            if (error) throw new Error(error)
            return data as { total: number; items: AdminTrainerStudent[] }
        },
    })
}

// ---------------------------------------------------------------
// Observaciones sobre un alumno (migración 103): las ven el entrenador y el alumno
// ---------------------------------------------------------------

/** NOTE = observación; ACTIVITY = actividad (migración 107). */
export type NoteKind = 'NOTE' | 'ACTIVITY'

export interface StudentNote {
    id: string
    body: string
    createdAt: string
    editedAt: string | null
}

export function useStudentNotes(studentId: string | null, kind: NoteKind = 'NOTE') {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: ['trainer-student-notes', userId, studentId, kind],
        enabled: !!userId && !!studentId,
        queryFn: async () => {
            const { data, error } = await callRpc<StudentNote[]>('trainer_list_student_notes', { p_student: studentId, p_kind: kind })
            if (error) throw new Error(error)
            return data as StudentNote[]
        },
    })
}

function useNoteMutation<V>(fn: string, params: (v: V) => Record<string, unknown>) {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (v: V) => {
            const { error } = await callRpc(fn, params(v))
            if (error) throw new Error(error)
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['trainer-student-notes'] })
            qc.invalidateQueries({ queryKey: ['trainer-students'] })
        },
    })
}

export function useSaveStudentNote() {
    return useNoteMutation<{ studentId: string; id: string | null; body: string; kind: NoteKind }>('trainer_save_student_note',
        (v) => ({ p_student: v.studentId, p_id: v.id, p_body: v.body, p_kind: v.kind }))
}

export function useDeleteStudentNote() {
    return useNoteMutation<string>('trainer_delete_student_note', (id) => ({ p_id: id }))
}

