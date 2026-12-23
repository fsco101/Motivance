import { SpeakerHighIcon, StopIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/Button'
import { canSay, CLIPS, WebClipOutput } from './clips'
import { voiceSpeaker } from './Coach'
import { CuePlayer } from './cues'
import { useBrowserVoices, useVoiceLanguage } from './useVoiceLanguage'
import { wordsIn } from './words'

/**
 * Reads the exercise's instructions aloud in the voice-over language (#177), and stops on a second press. Hidden where the
 * neither a recording nor the browser can say them, since the instructions are on screen beside it.
 */
export function ListenButton({ instructions }: { instructions: { en: string; fil: string } }) {
  const { t } = useTranslation()
  const language = useVoiceLanguage()
  const voices = useBrowserVoices()
  const [player] = useState(() => { const { speaker, make } = voiceSpeaker(); return new CuePlayer(speaker, make, language, wordsIn) })
  const [reading, setReading] = useState(false)
  const clips = WebClipOutput.supported ? CLIPS : null
  const { en, fil } = instructions
  const speaks = language === 'fil' && fil.trim() ? canSay(fil, en, 'fil', voices, clips) : canSay(en.trim() || fil, en, 'en', voices, clips)
  // The voices and the language both arrive after the page; the player picks its voice again whenever either changes.
  useEffect(() => { player.setLanguage(language); player.refresh() }, [player, language, voices])
  useEffect(() => () => player.stop(), [player])
  if (!speaks) return null
  const press = () => {
    if (reading) { player.stop(); setReading(false); return }
    player.unlock()
    setReading(true)
    player.narrate(instructions, () => setReading(false))
  }
  return (
    <Button variant="secondary" size="sm" aria-pressed={reading} onClick={press}
      leading={reading ? <StopIcon aria-hidden weight="fill" /> : <SpeakerHighIcon aria-hidden />}>
      {t(reading ? 'listen.stop' : 'listen.play')}
    </Button>
  )
}
