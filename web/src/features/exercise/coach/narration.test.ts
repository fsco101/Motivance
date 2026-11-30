import { describe, expect, it } from 'vitest'
import en from '@/locales/exercise.en.json'
import fil from '@/locales/exercise.fil.json'
import { CuePlayer, GuidanceGate, hasTagalogVoice, voiceLanguage, type CueUtterance, type CueVoice, type Speaker } from './cues'
import { cueWords } from './words'

/** #177: the voice-over language, narrated instructions and spoken guidance, the same cases as Android's NarrationTest. */
class FakeSpeaker implements Speaker {
  queue: CueUtterance[] = []
  cancelled = 0
  constructor(private readonly voices: CueVoice[]) {}
  getVoices() { return this.voices }
  speak(utterance: CueUtterance) { this.queue.push(utterance) }
  cancel() { this.cancelled++; this.queue = [] }
}
const make = (text: string): CueUtterance => ({ text, lang: '', voice: null, onend: null, onerror: null })
const US: CueVoice = { lang: 'en-US', name: 'English', localService: true }
const TAGALOG: CueVoice = { lang: 'fil-PH', name: 'Filipino', localService: true }
const words = (language: 'en' | 'fil') => cueWords(language === 'fil' ? fil : en)
const player = (voices: CueVoice[], language: 'en' | 'fil') => {
  const speaker = new FakeSpeaker(voices)
  const cues = new CuePlayer(speaker, make, language, words)
  cues.unlock()
  return { speaker, cues }
}

describe('the voice-over language', () => {
  it('follows the app until the patient chooses, then keeps the choice whatever the app shows', () => {
    expect(voiceLanguage(null, 'fil')).toBe('fil')
    expect(voiceLanguage(null, 'en')).toBe('en')
    expect(voiceLanguage('fil', 'en')).toBe('fil')
    expect(voiceLanguage('en', 'fil')).toBe('en')
  })

  it('speaks Tagalog when chosen and the device has a Tagalog voice, while the app is shown in English', () => {
    const { speaker, cues } = player([US, TAGALOG], voiceLanguage('fil', 'en'))
    cues.play({ type: 'missed', reason: 'TOO_FAST' })
    expect(speaker.queue[0]).toMatchObject({ text: 'Subukan ulit, mas mabagal nang kaunti.', lang: 'fil-PH' })
  })

  it('speaks English when English is chosen, while the app is shown in Filipino', () => {
    const { speaker, cues } = player([US, TAGALOG], voiceLanguage('en', 'fil'))
    cues.play({ type: 'missed', reason: 'TOO_FAST' })
    expect(speaker.queue[0]).toMatchObject({ text: 'Try again, a little slower.', lang: 'en-US' })
  })

  it('with Tagalog chosen and no Tagalog voice, speaks English rather than going silent, and says so in settings', () => {
    expect(hasTagalogVoice([US])).toBe(false)
    expect(hasTagalogVoice([US, { lang: 'tl_PH', name: 'Tagalog' }])).toBe(true)
    const { speaker, cues } = player([US], 'fil')
    expect(cues.speaks).toBe(true)
    cues.play({ type: 'missed', reason: 'TOO_FAST' })
    expect(speaker.queue[0]).toMatchObject({ text: 'Try again, a little slower.', lang: 'en-US' })
  })
})

describe('narrated instructions', () => {
  it('reads the instructions in the voice-over language, over anything playing, and can be stopped', () => {
    const { speaker, cues } = player([US, TAGALOG], 'fil')
    cues.play({ type: 'counted', count: 1 })
    cues.narrate({ en: 'Bend your elbow.', fil: 'Ibaluktot ang siko.' })
    expect(speaker.queue.map((u) => u.text)).toEqual(['Ibaluktot ang siko.'])
    expect(speaker.queue[0]?.lang).toBe('fil-PH')
    cues.stop()
    expect(speaker.queue).toEqual([])
  })

  it('reads the English when there is no Tagalog voice or no Tagalog text, and nothing when there is no text', () => {
    expect(player([US], 'fil').cues.narrate({ en: 'Bend your elbow.', fil: 'Ibaluktot ang siko.' })).toBe('Bend your elbow.')
    expect(player([US, TAGALOG], 'fil').cues.narrate({ en: 'Bend your elbow.', fil: '' })).toBe('Bend your elbow.')
    const { speaker, cues } = player([US], 'en')
    expect(cues.narrate({ en: ' ', fil: '' })).toBe('')
    expect(speaker.queue).toEqual([])
  })
})

describe('spoken guidance', () => {
  it('speaks a positioning problem once it has lasted a moment, once for each time it happens', () => {
    const gate = new GuidanceGate()
    expect(gate.update('NO_PERSON', 0)).toBeNull()
    expect(gate.update('NO_PERSON', 1000)).toBeNull()
    expect(gate.update('NO_PERSON', 1500)).toBe('NO_PERSON')
    expect(gate.update('NO_PERSON', 9000)).toBeNull()
    expect(gate.update('READY', 9500)).toBeNull()
    // Another problem is said in its turn.
    gate.update('TRUNK_LEAN', 10_000)
    expect(gate.update('TRUNK_LEAN', 11_600)).toBe('TRUNK_LEAN')
  })

  it('does not repeat the same problem within ten seconds when tracking flickers', () => {
    const gate = new GuidanceGate()
    gate.update('OUT_OF_FRAME', 0)
    expect(gate.update('OUT_OF_FRAME', 1500)).toBe('OUT_OF_FRAME')
    gate.update('READY', 2000)
    gate.update('OUT_OF_FRAME', 3000)
    expect(gate.update('OUT_OF_FRAME', 5000)).toBeNull()
    gate.update('READY', 6000)
    gate.update('OUT_OF_FRAME', 12_000)
    expect(gate.update('OUT_OF_FRAME', 13_600)).toBe('OUT_OF_FRAME')
  })

  it('never speaks ready, paused, or the brief states while tracking settles', () => {
    const gate = new GuidanceGate()
    for (const quality of ['READY', 'PAUSED', 'POSITIONING', 'OUTLIER'] as const) {
      gate.update(quality, 0)
      expect(gate.update(quality, 5000)).toBeNull()
    }
  })

  it('says the same words as the screen, in the voice-over language, after anything playing', () => {
    const { speaker, cues } = player([US, TAGALOG], 'fil')
    cues.play({ type: 'counted', count: 1 })
    expect(cues.guide('NO_PERSON')).toBe(fil.quality.NO_PERSON)
    expect(speaker.queue.map((u) => u.text)).toEqual([speaker.queue[0]!.text, fil.quality.NO_PERSON])
    expect(speaker.cancelled).toBe(1)
    expect(player([US], 'en').cues.guide('TRUNK_LEAN')).toBe(en.quality.TRUNK_LEAN)
  })
})
