import { describe, expect, it } from 'vitest'
import en from '@/locales/exercise.en.json'
import fil from '@/locales/exercise.fil.json'
import { canSay, ClipSpeaker, joinClips, type ClipIndex, type ClipOutput } from './clips'
import { CuePlayer, finishLine, type CueUtterance, type CueVoice, type Speaker } from './cues'
import { cueWords } from './words'

/** The recorded voice (#177), the same cases as Android's VoiceClipsTest. */
const KNOWN: ClipIndex = {
  en: { 'Great!': 'great', 'Try again, a little slower.': 'slower', 'Good effort today:': 'effort', 8: 'n8', 'of 10.': 'of10', 'of 1': 'trap', 'That was today’s last exercise.': 'last',
    'Left side done.': 'left', 'Next: Right side, Elbow flexion.': 'next', 'Bend your elbow.': 'bend', 'Stop if it hurts.': 'stop' },
  fil: { 'Subukan ulit, mas mabagal nang kaunti.': 'mabagal', 'Ibaluktot ang siko.': 'siko', 'Tapos na ang Kaliwang bahagi.': 'kaliwa' },
}
class FakeOutput implements ClipOutput {
  played: string[][] = []
  prepared: string[] = []
  unlocked = 0
  broken = false
  private ended: (() => void) | null = null
  unlock() { this.unlocked++ }
  prepare(files: readonly string[]) { this.prepared.push(...files) }
  play(files: readonly string[], ended: () => void, failed: () => void) { if (this.broken) { failed(); return } this.played.push([...files]); this.ended = ended }
  stop() { this.ended = null }
  end() { const ended = this.ended; this.ended = null; ended?.() }
}
class FakeDevice implements Speaker {
  queue: CueUtterance[] = []
  constructor(private readonly voices: CueVoice[]) {}
  getVoices() { return this.voices }
  speak(utterance: CueUtterance) { this.queue.push(utterance) }
  cancel() { const dropped = this.queue; this.queue = []; dropped.forEach((u) => u.onerror?.()) }
  end() { this.queue.shift()?.onend?.() }
}
const make = (text: string): CueUtterance => ({ text, lang: '', voice: null, onend: null, onerror: null })
const US: CueVoice = { lang: 'en-US', name: 'English', localService: true }
const TAGALOG: CueVoice = { lang: 'fil-PH', name: 'Filipino', localService: true }
const words = (language: 'en' | 'fil') => cueWords(language === 'fil' ? fil : en)
const setup = (language: 'en' | 'fil', voices: CueVoice[] = [US]) => {
  const output = new FakeOutput()
  const device = new FakeDevice(voices)
  const player = new CuePlayer(new ClipSpeaker(output, device, make, KNOWN), make, language, words)
  player.unlock()
  return { output, device, player }
}
const SLOWER = { type: 'missed', reason: 'TOO_FAST' } as const
const LEFT_DONE = { type: 'sideDone', done: 'LEFT', next: 'RIGHT' } as const

describe('joining recorded pieces', () => {
  it('covers a line exactly or not at all', () => {
    expect(joinClips('Great!', KNOWN.en)).toEqual(['great'])
    expect(joinClips(finishLine(words('en'), 8, 10, true), KNOWN.en)).toEqual(['effort', 'n8', 'of10', 'last'])
    expect(joinClips('Good effort today: 8 of 12.', KNOWN.en)).toBeNull()
    expect(joinClips('Left side done. Next: Right side, My own exercise.', KNOWN.en)).toBeNull()
    expect(joinClips('Great! great', KNOWN.en)).toBeNull()
    expect(joinClips('constructor', KNOWN.en)).toBeNull()
  })
  it('reads across the line breaks a therapist or administrator may type', () => {
    expect(joinClips(' Bend your elbow.\nStop if it hurts.  ', KNOWN.en)).toEqual(['bend', 'stop'])
  })
})

describe('the recorded voice', () => {
  it('says a recorded line without the browser, in Tagalog even where the browser has no Tagalog voice', () => {
    const { output, device, player } = setup('fil')
    expect(player.play(SLOWER)).toBe('Subukan ulit, mas mabagal nang kaunti.')
    expect(output.played).toEqual([['mabagal']])
    expect(device.queue).toEqual([])
    expect(player.heard).toBe(true)
  })

  it('leaves a line with a therapist’s own exercise to the browser, after what is playing, and says when it is over', () => {
    const { output, device, player } = setup('en')
    let announced = 0
    player.play(SLOWER)
    player.announce(LEFT_DONE, 'My own exercise', () => announced++)
    expect(device.queue).toEqual([])
    output.end()
    expect(device.queue.map((u) => [u.text, u.lang])).toEqual([['Left side done. Next: Right side, My own exercise.', 'en-US']])
    expect(announced).toBe(0)
    device.end()
    expect(announced).toBe(1)
  })

  it('says it in English when the browser has no Tagalog voice, and hands back the words when it has none at all', () => {
    const { device, player } = setup('fil')
    player.announce(LEFT_DONE, 'Sarili ko')
    expect(device.queue[0]).toMatchObject({ text: 'Left side done. Next: Right side, Sarili ko.', lang: 'en-US', voice: US })
    const silent = setup('fil', [])
    let announced = 0
    silent.player.announce(LEFT_DONE, 'Sarili ko', () => announced++)
    expect(silent.player.heard).toBe(false)
    expect(announced).toBe(1)
    const both = setup('fil', [US, TAGALOG])
    both.player.announce(LEFT_DONE, 'Sarili ko')
    expect(both.device.queue[0]).toMatchObject({ lang: 'fil-PH', voice: TAGALOG })
  })

  it('falls back to the browser when a clip cannot be loaded', () => {
    const { output, device, player } = setup('en')
    output.broken = true
    player.play(SLOWER)
    expect(device.queue.map((u) => u.text)).toEqual(['Try again, a little slower.'])
  })

  it('cuts off a clip or the browser for the next result, and counts a cut-off announcement as said', () => {
    const { output, device, player } = setup('en')
    let announced = 0
    player.announce(LEFT_DONE, 'Elbow flexion', () => announced++)
    player.play(SLOWER)
    expect(announced).toBe(1)
    expect(output.played.at(-1)).toEqual(['slower'])
    player.announce(LEFT_DONE, 'My own exercise', () => announced++)
    output.end()
    player.play(SLOWER)
    expect(device.queue).toEqual([])
    expect(announced).toBe(2)
    // The one cut off does not end the one playing.
    output.end()
    player.play(SLOWER)
    expect(output.played.at(-1)).toEqual(['slower'])
  })

  it('reads recorded instructions, English ones in English when there is no Tagalog text, and changed ones with the browser', () => {
    const { output, device, player } = setup('fil', [US, TAGALOG])
    player.narrate({ en: 'Bend your elbow.', fil: 'Ibaluktot ang siko.' })
    player.narrate({ en: 'Bend your elbow. Stop if it hurts.', fil: '' })
    expect(output.played).toEqual([['siko'], ['bend', 'stop']])
    player.narrate({ en: 'Bend your elbow twice.', fil: '' })
    expect(device.queue[0]).toMatchObject({ text: 'Bend your elbow twice.', lang: 'en-US' })
  })

  it('stays silent until a press, and then lets the clips make sound', () => {
    const output = new FakeOutput()
    const player = new CuePlayer(new ClipSpeaker(output, null, make, KNOWN), make, 'en', words)
    player.play(SLOWER)
    expect(output.played).toEqual([])
    player.unlock()
    expect(output.unlocked).toBe(1)
    player.prepare('Elbow flexion')
    expect(output.prepared).toEqual(expect.arrayContaining(['slower', 'left', 'next']))
  })

  it('offers Listen only when something can be heard', () => {
    expect(canSay('Bend your elbow.', undefined, 'en', [], KNOWN)).toBe(true)
    expect(canSay('My own words.', 'My own words.', 'en', [], KNOWN)).toBe(false)
    expect(canSay('Sarili ko.', 'My own words.', 'fil', [US], KNOWN)).toBe(true)
    expect(canSay(' ', undefined, 'en', [US], KNOWN)).toBe(false)
  })
})
