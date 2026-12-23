import { chooseVoice, type CueUtterance, type CueVoice, type Speaker } from './cues'
import index from './voice.json'

export type VoiceText = 'en' | 'fil'
/** The recorded pieces of the voice-over: the exact text in the app, and the file that says it (scripts/generate_voice.py). */
export type ClipIndex = Readonly<Record<VoiceText, Readonly<Record<string, string>>>>
export const CLIPS: ClipIndex = index

/**
 * The recorded pieces that make up exactly this text, longest first, or null (VoiceClips.join on Android). "Good effort today: 8 of
 * 10." is three pieces. Text that is not covered to the last letter, such as a therapist's own exercise, is never partly spoken.
 */
export function joinClips(text: string, known: Readonly<Record<string, string>>): string[] | null {
  const rest = text.trim().replace(/\s+/g, ' ')
  if (!rest) return []
  for (let end = rest.length; end > 0; end = rest.lastIndexOf(' ', end - 1)) {
    const file = Object.hasOwn(known, rest.slice(0, end)) ? known[rest.slice(0, end)] : undefined
    if (file === undefined) continue
    const after = joinClips(rest.slice(end), known)
    if (after) return [file, ...after]
  }
  return null
}

/** Plays recorded clips one after another. */
export interface ClipOutput {
  /** Call from a press, since browsers only allow sound after one. */
  unlock(): void
  /** Loads clips ahead, so they start at once when needed. */
  prepare(files: readonly string[]): void
  /** Plays the files in order, then calls `ended`; `failed` instead when one cannot be loaded, before anything is heard. */
  play(files: readonly string[], ended: () => void, failed: () => void): void
  /** Stops at once. Neither callback is called. */
  stop(): void
}

/** A clip that has not arrived by now is given up on, and the device's own voice says the line. */
const LOAD_LIMIT_MS = 2500

/** The clips through the Web Audio API, which starts them without a delay and keeps working after one press. */
export class WebClipOutput implements ClipOutput {
  private context: AudioContext | null = null
  private readonly loaded = new Map<string, Promise<ArrayBuffer>>()
  private readonly decoded = new Map<string, AudioBuffer>()
  private sources: AudioBufferSourceNode[] = []
  /** Which `play` is current; an older one that finishes loading late stays silent. */
  private turn = 0

  constructor(private readonly base = `${import.meta.env.BASE_URL}voice/`) {}

  static get supported() { return typeof window !== 'undefined' && typeof window.AudioContext === 'function' }

  unlock() {
    try {
      this.context ??= new window.AudioContext()
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined)
    } catch { this.context = null }
  }

  private load(file: string) {
    const known = this.loaded.get(file)
    if (known) return known
    const loading = fetch(this.base + file).then((answer) => {
      // A missing file is answered with the app's own page, not an error.
      if (!answer.ok || !answer.headers.get('content-type')?.startsWith('audio/')) throw new Error(`No voice clip ${file}`)
      return answer.arrayBuffer()
    })
    this.loaded.set(file, loading)
    // Tried again next time, in case the connection is back.
    loading.catch(() => this.loaded.delete(file))
    return loading
  }

  private async decode(context: AudioContext, file: string) {
    const known = this.decoded.get(file)
    if (known) return known
    // Decoding empties the buffer it is given, so it gets a copy.
    const buffer = await context.decodeAudioData((await this.load(file)).slice(0))
    this.decoded.set(file, buffer)
    return buffer
  }

  prepare(files: readonly string[]) { for (const file of files) this.load(file).catch(() => undefined) }

  play(files: readonly string[], ended: () => void, failed: () => void) {
    this.stop()
    const turn = this.turn
    const context = this.context
    if (!context) { failed(); return }
    let settled = false
    const giveUp = () => { if (!settled && turn === this.turn) { settled = true; failed() } }
    const limit = window.setTimeout(giveUp, LOAD_LIMIT_MS)
    // Sound can be paused by the browser after a call or another tab; it has to be running to be heard.
    const running = context.state === 'running' ? undefined : context.resume()
    void Promise.all(files.map((file) => this.decode(context, file))).then(async (buffers) => { await running; return buffers }).then((buffers) => {
      window.clearTimeout(limit)
      if (settled || turn !== this.turn) return
      settled = true
      let at = context.currentTime
      buffers.forEach((buffer, i) => {
        const source = context.createBufferSource()
        source.buffer = buffer
        source.connect(context.destination)
        source.start(at)
        // The pause after a sentence is part of its clip.
        at += buffer.duration
        if (i === buffers.length - 1) source.onended = () => { if (turn === this.turn) { this.sources = []; ended() } }
        this.sources.push(source)
      })
    }).catch(() => { window.clearTimeout(limit); giveUp() })
  }

  stop() {
    this.turn += 1
    const playing = this.sources
    this.sources = []
    for (const source of playing) { source.onended = null; try { source.stop() } catch { /* It had not started. */ } }
  }

}

const RECORDED: readonly CueVoice[] = [{ lang: 'en-US', name: 'Recorded', localService: true }, { lang: 'fil-PH', name: 'Recorded', localService: true }]
const textOf = (lang: string): VoiceText => (lang.startsWith('fil') ? 'fil' : 'en')

/** How the device's own voice would say a line: in its language, else its English words, else not at all. */
function byDevice(text: string, english: string | undefined, language: VoiceText, voices: readonly CueVoice[]) {
  const found = chooseVoice(language, voices)
  if (!found) return null
  if (found.text === language) return { text, voice: found.voice }
  return english?.trim() ? { text: english, voice: found.voice } : null
}

/** Whether a line can be heard at all: from recorded clips, or from one of the device's voices. */
export const canSay = (text: string, english: string | undefined, language: VoiceText, voices: readonly CueVoice[], clips: ClipIndex | null) =>
  Boolean(text.trim()) && ((clips !== null && joinClips(text, clips[language]) !== null) || byDevice(text, english, language, voices) !== null)

/**
 * The voice-over's recorded voice (VoiceOver on Android), standing in for the browser's: a line the clips cover is played from
 * them, and any other, or one that cannot be loaded, is said by the browser. Lines wait for each other whichever says them.
 */
export class ClipSpeaker implements Speaker {
  private queue: CueUtterance[] = []
  private playing: CueUtterance | null = null

  constructor(
    private readonly output: ClipOutput,
    private readonly device: Speaker | null,
    private readonly make: (text: string) => CueUtterance,
    private readonly clips: ClipIndex = CLIPS,
  ) {}

  getVoices() { return RECORDED }
  unlock() { this.output.unlock() }
  canSay(utterance: CueUtterance) { return canSay(utterance.text, utterance.english, textOf(utterance.lang), this.device?.getVoices() ?? [], this.clips) }

  /** Loads what these lines need, ahead of time. */
  prepare(lines: readonly string[], language: VoiceText) {
    this.output.prepare([...new Set(lines.flatMap((line) => joinClips(line, this.clips[language]) ?? []))])
  }

  speak(utterance: CueUtterance) { this.queue.push(utterance); this.next() }

  cancel() {
    const dropped = this.playing ? [this.playing, ...this.queue] : this.queue
    this.queue = []
    this.playing = null
    this.output.stop()
    this.device?.cancel()
    dropped.forEach((utterance) => utterance.onerror?.())
  }

  private next() {
    if (this.playing) return
    const utterance = this.queue.shift()
    if (!utterance) return
    this.playing = utterance
    const over = (heard: boolean) => {
      if (this.playing !== utterance) return
      this.playing = null
      if (heard) utterance.onend?.(); else utterance.onerror?.()
      this.next()
    }
    const language = textOf(utterance.lang)
    const files = joinClips(utterance.text, this.clips[language])
    const byBrowser = () => {
      if (this.playing !== utterance) return
      const line = this.device && byDevice(utterance.text, utterance.english, language, this.device.getVoices())
      if (!this.device || !line) { over(false); return }
      const spoken = this.make(line.text)
      spoken.lang = line.voice.lang
      spoken.voice = line.voice
      spoken.onend = () => over(true)
      spoken.onerror = () => over(false)
      this.device.speak(spoken)
    }
    if (files) this.output.play(files, () => over(true), byBrowser); else byBrowser()
  }
}
