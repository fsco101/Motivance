import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Notice, Panel } from '@/components/Display'
import { cn } from '@/lib/cn'
import { hasTagalogVoice } from '@/features/exercise/coach/cues'
import { useBrowserVoices } from '@/features/exercise/coach/useVoiceLanguage'
import { Loadable, SkeletonLines, type Load } from '@/features/shared'

const LANGUAGES = ['en', 'fil'] as const

/**
 * The language the voice-over speaks (#177): repetition results, instructions and positioning guidance. It can differ from the
 * language the app is shown in, and is the same on the phone. Until the patient chooses, it follows the app's language.
 */
export function VoiceLanguagePanel({ load, appLanguage, onChange }: { load: Load<'en' | 'fil' | null>; appLanguage: 'en' | 'fil'; onChange: (language: 'en' | 'fil') => Promise<void> }) {
  const { t } = useTranslation()
  const voices = useBrowserVoices()
  const [busy, setBusy] = useState(false)
  // Shows the choice at once, then whatever the server holds once it answers.
  const [chosen, setChosen] = useState<'en' | 'fil' | null>(null)
  const change = async (language: 'en' | 'fil') => { setChosen(language); setBusy(true); try { await onChange(language) } finally { setBusy(false); setChosen(null) } }
  return (
    <Panel title={t('voiceLanguage.title')} description={t('voiceLanguage.detail')}>
      <Loadable load={load} skeleton={<SkeletonLines rows={2} />}>
        {(stored) => { const current = chosen ?? stored ?? appLanguage; return (
          <div className="flex flex-col gap-3">
            <fieldset disabled={busy}>
              <legend className="sr-only">{t('voiceLanguage.title')}</legend>
              <div className="grid gap-3 tablet:grid-cols-2">
                {LANGUAGES.map((language) => (
                  <label key={language} className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3 py-2',
                    current === language ? 'border-lagoon bg-mist' : 'border-line')}>
                    <input type="radio" name="voice-language" className="size-5 shrink-0 accent-lagoon" value={language} checked={current === language} onChange={() => void change(language)} />
                    <span className="font-semibold">{t(`voiceLanguage.${language}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {/* Only once the browser has said which voices it has, so a slow list does not flash a warning. */}
            {current === 'fil' && voices.length > 0 && !hasTagalogVoice(voices) && <Notice tone="caution">{t('voiceLanguage.noTagalog')}</Notice>}
          </div>
        ) }}
      </Loadable>
    </Panel>
  )
}
