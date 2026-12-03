'use client'

// ============================================================
// hooks/use-trainer-students.ts
// Alumnos del entrenador (migración 076): quienes completaron una clase con él, con su teléfono
// para escribirles por WhatsApp (lib/whatsapp.ts).
// ============================================================

import { keepPreviousData, useQuery } from '@tanstack/react-query'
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
