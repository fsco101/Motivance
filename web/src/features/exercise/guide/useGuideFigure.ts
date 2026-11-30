import { useQuery } from '@tanstack/react-query'
import { useSignedIn } from '@/auth/AuthProvider'
import { supabase } from '@/data/client'
import { loadGuideFigure } from '@/data/preferences'
import type { GuideFigure } from './outline'

export const guideFigureKey = (userId: string) => ['preferences', 'guide-figure', userId] as const

/** The demonstration model this patient chose (#179). Until they choose, or while it loads, the original drawing: the male model. */
export function useGuideFigure(): GuideFigure {
  const { userId } = useSignedIn()
  const chosen = useQuery({ queryKey: guideFigureKey(userId), queryFn: () => loadGuideFigure(supabase(), userId), staleTime: Infinity })
  return chosen.data ?? 'male'
}
