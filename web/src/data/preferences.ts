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

/** The patient's voice-over language (#177): 'en' or 'fil', kept on the account like the model. Null until chosen. */
export async function loadVoiceLanguage(db: Db, account: string): Promise<'en' | 'fil' | null> {
  const { data, error } = await db.from('profiles').select('voice_language').eq('id', account).maybeSingle()
  if (error) throw error
  const value = data?.voice_language
  return value === 'en' || value === 'fil' ? value : null
}

export async function saveVoiceLanguage(db: Db, account: string, language: 'en' | 'fil') {
  must(await db.from('profiles').update({ voice_language: language }).eq('id', account))
}
