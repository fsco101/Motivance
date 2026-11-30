import type { SupabaseClient } from '@supabase/supabase-js'
import type { GuideFigure } from '@/features/exercise/guide/outline'
import type { Database } from './database.types'
import { must } from './workspace'

type Db = SupabaseClient<Database>

/** The patient's choice of demonstration model (#179), kept on the account so the phone shows the same. Null until chosen. */
export async function loadGuideFigure(db: Db, account: string): Promise<GuideFigure | null> {
  const { data, error } = await db.from('profiles').select('guide_figure').eq('id', account).maybeSingle()
  if (error) throw error
  const value = data?.guide_figure
  return value === 'male' || value === 'female' ? value : null
}

export async function saveGuideFigure(db: Db, account: string, figure: GuideFigure) {
  must(await db.from('profiles').update({ guide_figure: figure }).eq('id', account))
}
