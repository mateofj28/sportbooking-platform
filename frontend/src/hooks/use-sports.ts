'use client'
import { toAppError } from '@/lib/error-messages'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { camelize } from '@/lib/supabase-helpers'
import type { SportRow } from '@/lib/supabase-helpers'
import type { Sport } from '@/types'

/** Lista todos los deportes activos (acceso público via RLS). */
export function useSports(activeOnly = true) {
  return useQuery({
    queryKey: ['sports', activeOnly],
    queryFn: async (): Promise<Sport[]> => {
      let query = supabase
        .from('sports')
        .select('id, name, description, max_players, billing_type, is_active, classes_enabled')
        .order('name')

      if (activeOnly) query = query.eq('is_active', true)

      const { data, error } = await query
      if (error) throw toAppError(error)
      return (data ?? []).map((s) => camelize(s as SportRow) as unknown as Sport)
    },
    staleTime: 30 * 60 * 1000,  // 30 minutos — los deportes cambian en semanas, no en minutos
    gcTime: 60 * 60 * 1000,     // 1 hora en memoria
  })
}

/** Categoría de un deporte (Pádel: 8ª a 1ª, migración 102). */
export interface SportCategory { id: string; sportId: string; name: string; position: number; isActive: boolean }

/** Categorías de todos los deportes (públicas). Con activeOnly = false trae también las desactivadas. */
export function useSportCategories(activeOnly = true) {
  return useQuery({
    queryKey: ['sports', 'categories', activeOnly],
    queryFn: async (): Promise<SportCategory[]> => {
      let query = (supabase.from as any)('sport_categories')
        .select('id, sport_id, name, position, is_active')
        .order('position')
      if (activeOnly) query = query.eq('is_active', true)
      const { data, error } = await query
      if (error) throw toAppError(error)
      return ((data ?? []) as { id: string; sport_id: string; name: string; position: number; is_active: boolean }[])
        .map((c) => ({ id: c.id, sportId: c.sport_id, name: c.name, position: c.position, isActive: c.is_active }))
    },
    staleTime: 5 * 60 * 1000,
  })
}

/** Admin general: la lista completa de categorías de un deporte, en orden. */
export function useSetSportCategories() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ sportId, names }: { sportId: string; names: string[] }) => {
      const { error } = await (supabase.rpc as any)('admin_set_sport_categories', { p_sport: sportId, p_names: names })
      if (error) throw toAppError(error)
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['sports', 'categories'] }) },
  })
}
