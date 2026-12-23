import type { BodySide, RepOutcome, TrackingQuality } from '../assessment'
import type { SetCue } from '../session/controller'

/** The phrases in one language (cue_* and cue_finish_* on Android). `sideDone` and `finishShort` are filled in here. */
export interface CueWords {
  counted: readonly string[]
  missed: Record<'INCOMPLETE_RANGE' | 'TOO_FAST' | 'TIMED_OUT', string>
  targetReached: string
  /** Takes {{done}}, {{next}} and {{name}}. */
  sideDone: string
  go: string
  complete: string
  sides: Record<BodySide, string>
  finishTarget: string
  /** Takes {{done}} and {{target}}. */
  finishShort: string
  dayDone: string
  /** The positioning messages shown on screen, spoken as guidance (#177). */
  quality: Record<TrackingQuality, string>
}

const fill = (text: string, values: Record<string, string | number>) => text.replace(/{{\s*(\w+)\s*}}/g, (_, key: string) => String(values[key] ?? ''))

/** The words for one repetition result (RepCueScript on Android). Praise rotates, and the line just spoken is never picked again next. */
export class RepCueScript {
  private last: string | null = null
  constructor(private readonly words: CueWords, private readonly random: () => number = Math.random) {}
  lineFor(outcome: RepOutcome) {
    let line: string
    if (outcome.type === 'counted') {
      const fresh = this.words.counted.filter((word) => word !== this.last)
      const pool = fresh.length > 0 ? fresh : this.words.counted
      line = pool[Math.min(Math.floor(this.random() * pool.length), pool.length - 1)]!
    } else line = this.words.missed[outcome.reason as keyof CueWords['missed']] ?? this.words.missed.INCOMPLETE_RANGE
    this.last = line
    return line
  }
}

/** What the voice says about the set, apart from each repetition (SetCueLines on Android). */
export function setCueLine(words: CueWords, cue: SetCue, exerciseName: string) {
  switch (cue.type) {
    case 'targetReached': return words.targetReached
    case 'sideDone': return fill(words.sideDone, { done: words.sides[cue.done], next: words.sides[cue.next], name: exerciseName })
    case 'count': return String(cue.n)
    case 'go': return words.go
    case 'complete': return words.complete
  }
}

/** What the voice says at the finish (FinishLines on Android). */
export function finishLine(words: CueWords, completed: number, target: number, lastOfDay: boolean) {
  const line = completed >= target ? words.finishTarget : fill(words.finishShort, { done: completed, target })
  return lastOfDay ? `${line} ${words.dayDone}` : line
}

/** The parts of the browser's voices this uses, so a test can stand in for them. */
export interface CueVoice { lang: string; name: string; default?: boolean; localService?: boolean }
export interface CueUtterance {
  text: string; lang: string; voice: CueVoice | null; onend: (() => void) | null; onerror: (() => void) | null
  /** The same line in English, for a device that can only speak English. */
  english?: string
}
export interface Speaker {
  speak(utterance: CueUtterance): void
  cancel(): void
  getVoices(): readonly CueVoice[]
  /** The recorded voice only (clips.ts): whether it can be heard saying this, being allowed to make sound, and loading ahead. */
  canSay?(utterance: CueUtterance): boolean
  unlock?(): void
  prepare?(lines: readonly string[], language: 'en' | 'fil'): void
}

const tag = (lang: string) => lang.replace('_', '-').toLowerCase()
const isTagalog = (lang: string) => { const t = tag(lang); return t === 'fil-ph' || t === 'tl-ph' || t === 'fil' || t === 'tl' }

/** The voice-over language (#177): the patient's choice, or until they choose, the app's language as before. */
export const voiceLanguage = (chosen: 'en' | 'fil' | null | undefined, appLanguage: string): 'en' | 'fil' => chosen ?? (appLanguage === 'fil' ? 'fil' : 'en')

/** Whether this browser can speak Tagalog; settings say so when it cannot. */
export const hasTagalogVoice = (voices: readonly CueVoice[]) => voices.some((voice) => isTagalog(voice.lang))

/**
 * The voice to use: the voice-over language when the browser can speak it, else English, as on Android (CueVoice). `text`
 * is the language of the phrases. Null when the browser has no voice for either, and the cues are shown as text.
 */
export function chooseVoice(language: string, voices: readonly CueVoice[]): { voice: CueVoice; text: 'en' | 'fil' } | null {
  const pick = (match: (lang: string) => boolean) => {
    const found = voices.filter((voice) => match(tag(voice.lang)))
    // A voice on the device speaks at once and offline; a network voice is the fallback.
    return found.find((voice) => voice.localService) ?? found[0] ?? null
  }
  if (language === 'fil') {
    const filipino = pick(isTagalog)
    if (filipino) return { voice: filipino, text: 'fil' }
  }
  const english = pick((lang) => lang === 'en-us') ?? pick((lang) => lang.startsWith('en'))
  return english ? { voice: english, text: 'en' } : null
}

/**
 * Speaks the cues with the browser's voice (RepCuePlayer on Android). A repetition result cuts off whatever is still being
 * said, so quick repetitions never pile up; a set announcement waits its turn so it never cuts off the last result. Nothing
 * is said until the patient has pressed something, as browsers require. With no voice for the language, each call returns
 * its line so the page can show it instead.
 */
export class CuePlayer {
  private choice: ReturnType<typeof chooseVoice> = null
  private script: RepCueScript | null = null
  private unlocked = false
  /** Whether the last line could be heard; when not, the page shows it. */
  heard = true

  constructor(
    private readonly speaker: Speaker | null,
    private readonly make: (text: string) => CueUtterance,
    /** The voice-over language, 'en' or 'fil'. */
    private language: string,
    private readonly wordsIn: (language: 'en' | 'fil') => CueWords,
    private readonly random: () => number = Math.random,
  ) { this.refresh() }

  /** Picks the voice again; browsers load their voices after the page. */
  refresh() {
    this.choice = this.speaker ? chooseVoice(this.language, this.speaker.getVoices()) : null
    this.script = new RepCueScript(this.words, this.random)
  }

  /** A new voice-over language, from the patient's choice once it has loaded. */
  setLanguage(language: string) { if (language !== this.language) { this.language = language; this.refresh() } }

  /** True when the browser can say the cues. */
  get speaks() { return this.choice !== null }
  /** The phrases in the language being spoken, or the voice-over language when shown as text. */
  get words() { return this.wordsIn(this.choice?.text ?? (this.language === 'fil' ? 'fil' : 'en')) }

  /** Called from a press, so later speech is allowed. */
  unlock() { this.unlocked = true; this.speaker?.unlock?.() }

  /** Loads the recordings a session can need, so each starts at once. */
  prepare(exerciseName: string) {
    const { words } = this
    const sides = (['LEFT', 'RIGHT'] as const).map((done) => setCueLine(words, { type: 'sideDone', done, next: done === 'LEFT' ? 'RIGHT' : 'LEFT' }, exerciseName))
    this.speaker?.prepare?.([...words.counted, ...Object.values(words.missed), words.targetReached, words.go, words.complete, words.finishTarget, words.dayDone,
      ...sides, ...[...SPOKEN_GUIDANCE].map((quality) => words.quality[quality]), '5', '4', '3', '2', '1'], this.choice?.text ?? 'en')
  }

  private say(text: string, interrupt: boolean, done?: () => void, english?: string, choice = this.choice) {
    if (!this.speaker || !choice) { this.heard = false; done?.(); return }
    const utterance = this.make(text)
    utterance.lang = choice.voice.lang
    utterance.voice = choice.voice
    if (english !== undefined) utterance.english = english
    this.heard = this.speaker.canSay?.(utterance) ?? true
    if (!this.unlocked) { done?.(); return }
    if (interrupt) this.speaker.cancel()
    if (done) {
      let called = false
      const once = () => { if (!called) { called = true; done() } }
      utterance.onend = once
      utterance.onerror = once
    }
    this.speaker.speak(utterance)
  }

  /** Says one repetition's result over anything still playing. Returns the words. */
  play(outcome: RepOutcome) {
    const line = this.script!.lineFor(outcome)
    const { words } = this
    const english = this.wordsIn('en')
    const praise = words.counted.indexOf(line)
    const reason = (Object.keys(words.missed) as (keyof CueWords['missed'])[]).find((key) => words.missed[key] === line)
    this.say(line, true, undefined, reason ? english.missed[reason] : english.counted[praise])
    return line
  }

  /** Says a set announcement after whatever is playing. `finished` runs once it has been said, or straight away without a voice. */
  announce(cue: SetCue, exerciseName: string, finished?: () => void) {
    const line = setCueLine(this.words, cue, exerciseName)
    this.say(line, false, finished, setCueLine(this.wordsIn('en'), cue, exerciseName))
    return line
  }

  /** Says the finish line over anything still playing. */
  finish(completed: number, target: number, lastOfDay: boolean) {
    const line = finishLine(this.words, completed, target, lastOfDay)
    this.say(line, true, undefined, finishLine(this.wordsIn('en'), completed, target, lastOfDay))
    return line
  }

  /**
   * Reads an exercise's instructions aloud (#177), over anything playing: in Tagalog when that is what is spoken and the exercise
   * has Tagalog text, else in English. Returns what was read, or '' when there is nothing to read.
   */
  narrate(instructions: { en: string; fil: string }, done?: () => void) {
    const tagalog = this.choice?.text === 'fil' || (!this.choice && this.language === 'fil')
    const line = (tagalog && instructions.fil.trim() ? instructions.fil : instructions.en).trim() || instructions.fil.trim()
    // An exercise with English text only is read by the English voice, also when Tagalog is chosen.
    const english = line === instructions.en.trim() && this.speaker ? chooseVoice('en', this.speaker.getVoices()) : null
    if (line) this.say(line, true, done, instructions.en.trim() || undefined, english ?? this.choice); else done?.()
    return line
  }

  /** Says a positioning problem as it is shown on screen (#177), after whatever is playing. */
  guide(quality: TrackingQuality) {
    const line = this.words.quality[quality]
    this.say(line, false, undefined, this.wordsIn('en').quality[quality])
    return line
  }

  /** Stops anything being said, as the page closes. The player can still speak again if it is shown again. */
  stop() { this.speaker?.cancel() }
}

/** Problems a patient can fix by moving. Brief states while tracking settles, and ready or paused, are not spoken. */
const SPOKEN_GUIDANCE: ReadonlySet<TrackingQuality> = new Set(['NO_PERSON', 'MULTIPLE_PEOPLE', 'LOW_CONFIDENCE', 'OUT_OF_FRAME', 'DEGENERATE', 'TRUNK_LEAN'])

/**
 * When to speak positioning guidance (#177; GuidanceGate on Android): once a problem has lasted `settleMs`, once each time it
 * happens, and never the same problem again within `repeatMs`, so flickering tracking does not chatter.
 */
export class GuidanceGate {
  private current: TrackingQuality | null = null
  private since = 0
  private said = false
  private readonly last = new Map<TrackingQuality, number>()
  constructor(private readonly settleMs = 1500, private readonly repeatMs = 10_000) {}

  /** The problem to speak now, if any. */
  update(quality: TrackingQuality, now: number): TrackingQuality | null {
    if (!SPOKEN_GUIDANCE.has(quality)) { this.current = null; return null }
    if (quality !== this.current) { this.current = quality; this.since = now; this.said = false; return null }
    if (this.said || now - this.since < this.settleMs) return null
    const before = this.last.get(quality)
    if (before !== undefined && now - before < this.repeatMs) return null
    this.said = true
    this.last.set(quality, now)
    return quality
  }
}

/** The patient's two sound choices, kept in this browser like Android keeps them on the phone. Both start on. */
export const SOUND_KEYS = { voice: 'motivance.session.voice', finish: 'motivance.session.finishSound' } as const
export function readSound(key: string, store: Pick<Storage, 'getItem'> | null = safeStorage()) {
  try { return store?.getItem(key) !== 'off' } catch { return true }
}
export function writeSound(key: string, on: boolean, store: Pick<Storage, 'setItem'> | null = safeStorage()) {
  try { store?.setItem(key, on ? 'on' : 'off') } catch { /* A private window may refuse; the choice then lasts for this page only. */ }
}
function safeStorage() {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}

