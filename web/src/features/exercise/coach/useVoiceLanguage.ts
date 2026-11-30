import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSignedIn } from '@/auth/AuthProvider'
import { supabase } from '@/data/client'
import { loadVoiceLanguage } from '@/data/preferences'
import { voiceLanguage, type CueVoice } from './cues'

export const voiceLanguageKey = (userId: string) => ['preferences', 'voice-language', userId] as const

/** The language the voice-over speaks (#177): the patient's choice, or until they choose (or while it loads), the app's language. */
export function useVoiceLanguage(): 'en' | 'fil' {
  const { i18n } = useTranslation()
  const { userId } = useSignedIn()
  const chosen = useQuery({ queryKey: voiceLanguageKey(userId), queryFn: () => loadVoiceLanguage(supabase(), userId), staleTime: Infinity })
  return voiceLanguage(chosen.data, i18n.language)
}

/** The browser's voices, which load after the page and can change later. Empty where the browser cannot speak. */
export function useBrowserVoices(): readonly CueVoice[] {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
  const [voices, setVoices] = useState<readonly CueVoice[]>(() => synth?.getVoices() ?? [])
  useEffect(() => {
    if (!synth) return
    const refresh = () => setVoices(synth.getVoices())
    refresh()
    synth.addEventListener('voiceschanged', refresh)
    return () => synth.removeEventListener('voiceschanged', refresh)
  }, [synth])
  return voices
}
