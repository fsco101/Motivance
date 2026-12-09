/**
 * Whether the guide is drawn in 3D or as the flat drawing (#191). 3D is the default; the flat drawing stands in where 3D would
 * be slow or cannot run, so the demonstration never stutters. Both show exactly the same pose.
 */
export type GuideRenderer = '3d' | '2d'

export interface GuideDevice {
  /** WebGL can be created at all. */
  webgl: boolean
  /** The graphics card's name, when the browser tells it. */
  gpu?: string
  /** Processor cores (navigator.hardwareConcurrency). */
  cores?: number
  /** Memory in GB, rounded down by the browser (navigator.deviceMemory, Chromium only). */
  memory?: number
  /** The person asked to save data. */
  saveData?: boolean
}

/** Drawing in software, without a graphics card: WebGL works but every frame costs the processor. */
const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i
const MIN_CORES = 4
const MIN_MEMORY_GB = 4

/** The choice for a device: the flat drawing on weak or software-only graphics, few cores, little memory or saved data. */
export function chooseGuideRenderer(device: GuideDevice): GuideRenderer {
  if (!device.webgl) return '2d'
  if (device.gpu && SOFTWARE_GPU.test(device.gpu)) return '2d'
  if (device.cores !== undefined && device.cores < MIN_CORES) return '2d'
  if (device.memory !== undefined && device.memory < MIN_MEMORY_GB) return '2d'
  if (device.saveData) return '2d'
  return '3d'
}

/** Set to `3d` or `2d` in localStorage to force one, for testing on a given device. */
export const RENDERER_OVERRIDE_KEY = 'motivance.guideRenderer'

function readDevice(): GuideDevice {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  let webgl = false
  let gpu: string | undefined
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null
    if (gl) {
      webgl = true
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  } catch {
    webgl = false
  }
  return { webgl, gpu, cores: nav.hardwareConcurrency || undefined, memory: nav.deviceMemory, saveData: nav.connection?.saveData }
}

let decided: GuideRenderer | null = null

/** This browser's choice, worked out once. Falling behind while drawing (see `fallBackTo2d`) turns 3D off for the visit. */
export function guideRenderer(): GuideRenderer {
  if (decided) return decided
  let forced: string | null = null
  try { forced = localStorage.getItem(RENDERER_OVERRIDE_KEY) } catch { /* storage blocked */ }
  decided = forced === '3d' || forced === '2d' ? forced : typeof document === 'undefined' ? '2d' : chooseGuideRenderer(readDevice())
  return decided
}

const listeners = new Set<() => void>()
/** Every guide on the page switches to the flat drawing, for the rest of the visit. */
export function fallBackTo2d() {
  if (decided === '2d') return
  decided = '2d'
  listeners.forEach((listener) => listener())
}
export function onFallBack(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Frames slower than this, on average, mean the device cannot keep up (about 22 frames a second). */
export const SLOW_FRAME_MS = 45
/** Time let pass before judging, which covers loading and the first frames, and the time each judgement covers. */
const WARM_UP_MS = 1500
const SAMPLE_MS = 2000
/** A gap longer than this between two frames means drawing was interrupted. */
const INTERRUPTED_MS = 400

/** Watches the time between frames while the 3D guide moves, and says when it has fallen too far behind. */
export function frameWatch() {
  let last: number | null = null
  let warm = 0
  let counted = 0
  let total = 0
  let interrupted = false
  const restart = () => { warm = 0; counted = 0; total = 0 }
  return {
    /** Call once a frame while moving; true when the frames over a full sample were too slow on average. */
    tick(now: number) {
      let gap = last === null ? null : now - last
      last = now
      if (gap === null) return false
      if (gap > INTERRUPTED_MS) {
        // One long gap is the tab coming back or the guide scrolling into view, not a slow frame. Long gaps in a row are a
        // device that cannot keep up, and count, at the longest a frame is taken to be.
        if (!interrupted) { interrupted = true; restart(); return false }
        gap = INTERRUPTED_MS
      } else {
        interrupted = false
      }
      if (warm < WARM_UP_MS) { warm += gap; return false }
      total += gap
      counted += 1
      if (total < SAMPLE_MS) return false
      const slow = total / counted > SLOW_FRAME_MS
      counted = 0
      total = 0
      return slow
    },
    /** A pause or a hidden tab is not slowness: start counting again. */
    reset() { last = null; interrupted = false; restart() },
  }
}
