'use client'

// ============================================================
// hooks/use-trainer-students.ts
// Alumnos del entrenador (migración 076): quienes completaron una clase con él, con su teléfono
// para escribirles por WhatsApp (lib/whatsapp.ts).
// ============================================================

import { useQuery } from '@tanstack/react-query'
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
