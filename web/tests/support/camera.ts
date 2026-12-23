import voice from '../../src/features/exercise/coach/voice.json' with { type: 'json' }
import type { Page } from '@playwright/test'

/**
 * Chrome's fake camera shows a test pattern, not a person, so the MediaPipe host module is replaced with one that reports a
 * left elbow bending from 10° to 100° and back every three seconds, after a second and a half at rest. Everything else is the
 * real app: the camera, the frame loop, the shared engine, the drawing, the controller and the save.
 */
export const SCRIPTED_HOST = `
let first = null
const host = {
  thread: 'worker', delegate: 'GPU',
  async init() { return 'GPU' },
  async detect(source, timestampMs) {
    const image = await createImageBitmap(source)
    first ??= timestampMs
    const t = (timestampMs - first) / 1000
    const angle = t < 1.5 ? 10 : 55 - 45 * Math.cos((2 * Math.PI * (t - 1.5)) / 3)
    const r = (angle * Math.PI) / 180
    const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }))
    points[11] = { x: 0.5, y: 0.3, visibility: 1 }; points[23] = { x: 0.5, y: 0.8, visibility: 1 }
    points[13] = { x: 0.5, y: 0.5, visibility: 1 }; points[15] = { x: 0.5 + Math.sin(r) * 0.15, y: 0.5 + Math.cos(r) * 0.15, visibility: 1 }
    return { people: [points], image, width: image.width, height: image.height, timestampMs }
  },
  close() {},
}
export async function preparePoseTracking() { return host }
export async function releasePoseTracking() { return [] }
`

const pieces = Object.fromEntries(Object.values(voice).flatMap((texts) => Object.entries(texts).map(([text, file]) => [file, text])))

/**
 * Writes down each line the recorded voice plays, in `__spoken`, as its real clips start. The clips are fetched, decoded and
 * played as they are for a patient. A clip is known again by its bytes, since decoding hides where it came from.
 */
export const RECORDED_VOICE = `(() => {
  const pieces = ${JSON.stringify(pieces)}
  const files = new Map(), texts = new WeakMap()
  const mark = (data) => { let sum = data.byteLength; for (const byte of new Uint8Array(data)) sum = (sum * 31 + byte) >>> 0; return sum }
  window.__spoken ??= []
  const fetched = window.fetch.bind(window)
  window.fetch = async (...args) => {
    const answer = await fetched(...args)
    const file = String(args[0]).match(/\\/voice\\/([^/]+\\.mp3)$/)?.[1]
    if (file) files.set(mark(await answer.clone().arrayBuffer()), file)
    return answer
  }
  const decode = AudioContext.prototype.decodeAudioData
  AudioContext.prototype.decodeAudioData = async function (data) {
    const file = files.get(mark(data))
    const buffer = await decode.call(this, data)
    if (file) texts.set(buffer, pieces[file])
    return buffer
  }
  let line = null
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    const text = texts.get(this.buffer)
    if (text) {
      // The pieces of one line are started together.
      if (!line) { line = []; queueMicrotask(() => { window.__spoken.push(line.join(' ')); line = null }) }
      line.push(text)
    }
    return start.apply(this, args)
  }
})()`

/** A browser voice, for the lines that have no recording, that writes down what it is asked to say and finishes it after a moment. */
export const FAKE_VOICE = `
  window.__spoken ??= []
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; this.onend = null; this.onerror = null } }
  const queue = []
  const next = () => { const u = queue[0]; if (!u) return; setTimeout(() => { if (queue[0] !== u) return; queue.shift(); window.__spoken.push(u.text); u.onend && u.onend(); next() }, 300) }
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: Object.assign(new EventTarget(), {
    getVoices: () => [{ lang: 'en-US', name: 'Test voice', localService: true, default: true }],
    speak(u) { queue.push(u); if (queue.length === 1) next() },
    cancel() { const dropped = queue.splice(0); dropped.forEach((u) => u.onerror && u.onerror()) },
  }) })
`

/** Serves the scripted body in place of MediaPipe and installs the fake voice, before the app loads. */
export async function fakeBodyAndVoice(page: Page) {
  await page.route('**/src/features/exercise/pose/hosts.ts*', (route) => route.fulfill({ contentType: 'text/javascript', body: SCRIPTED_HOST }))
  await page.addInitScript(RECORDED_VOICE)
  await page.addInitScript(FAKE_VOICE)
}
