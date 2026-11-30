'use client'

// ============================================================
// hooks/use-trainer-messages.ts
// Alumnos y mensajes del entrenador (migración 075). Leer, editar y borrar son funciones de la
// base; enviar pasa por la Edge Function send-trainer-message (manda el email al alumno).
// ============================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { callRpc, invokeFunction } from '@/lib/supabase-helpers'
import { useAuthStore } from '@/stores/auth-store'

const MESSAGES_KEY = ['trainer-messages'] as const

async function rpc<T>(fn: string, params?: Record<string, unknown>): Promise<T> {
    const { data, error } = await callRpc<T>(fn, params)
    if (error) throw new Error(error)
    return data as T
}

export interface TrainerStudent {
    studentId: string
    firstName: string
    lastName: string
    avatarUrl: string | null
    completedClasses: number
    /** Inicio de la última clase completada. */
    lastClassAt: string
    messagesSent: number
}

export interface SentMessage {
    id: string
    body: string
    createdAt: string
    editedAt: string | null
    /** null = el alumno todavía no lo vio. */
    seenAt: string | null
    /** Se envió con "Mensaje a todos". */
    isBatch: boolean
}

export interface MyMessage {
    id: string
    body: string
    createdAt: string
    editedAt: string | null
    seenAt: string | null
    trainerId: string
    trainerName: string
    trainerAvatarUrl: string | null
}

// ---------------------------------------------------------------
// Entrenador
// ---------------------------------------------------------------

export function useTrainerStudents(search: string) {
    const userId = useAuthStore((s) => s.user?.id)
    const isTrainer = useAuthStore((s) => s.user?.role === 'TRAINER')
    return useQuery({
        queryKey: [...MESSAGES_KEY, 'students', userId, search],
        enabled: !!userId && isTrainer,
        queryFn: () => rpc<TrainerStudent[]>('trainer_students', { p_search: search || null }),
    })
}

export function useStudentMessages(studentId: string | null) {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...MESSAGES_KEY, 'history', userId, studentId],
        enabled: !!userId && !!studentId,
        queryFn: () => rpc<SentMessage[]>('trainer_student_messages', { p_student: studentId }),
    })
}

/** Envía a un alumno (studentId) o a todos (studentId = null). Devuelve a cuántos llegó. */
export function useSendTrainerMessage() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (v: { studentId: string | null; body: string }) => {
            const { data, error } = await invokeFunction<{ sent: number }>('send-trainer-message', {
                body: v.body, ...(v.studentId ? { student_id: v.studentId } : {}),
            })
            if (error) throw new Error(error)
            return data!
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: MESSAGES_KEY }),
    })
}

export function useEditTrainerMessage() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (v: { id: string; body: string }) => rpc<void>('trainer_edit_message', { p_id: v.id, p_body: v.body }),
        onSettled: () => queryClient.invalidateQueries({ queryKey: MESSAGES_KEY }),
    })
}

export function useDeleteTrainerMessage() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (id: string) => rpc<void>('trainer_delete_message', { p_id: id }),
        onSettled: () => queryClient.invalidateQueries({ queryKey: MESSAGES_KEY }),
    })
}

// ---------------------------------------------------------------
// Alumno
// ---------------------------------------------------------------

export function useMyTrainerMessages() {
    const userId = useAuthStore((s) => s.user?.id)
    return useQuery({
        queryKey: [...MESSAGES_KEY, 'mine', userId],
        enabled: !!userId,
        // Sin caché entre visitas: al volver se ve lo nuevo y lo ya visto sin parpadeos de estado
        gcTime: 0,
        // Se pide la primera página: alcanza para leer lo reciente (máx. 100)
        queryFn: () => rpc<{ total: number; items: MyMessage[] }>('my_trainer_messages', { p_limit: 100, p_offset: 0 }),
    })
}

export function useMarkMessagesSeen() {
    return useMutation({
        mutationFn: () => rpc<number>('mark_trainer_messages_seen'),
    })
}
