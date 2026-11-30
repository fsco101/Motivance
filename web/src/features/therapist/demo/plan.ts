import { fitWithin } from '@/features/chat/media'

/**
 * Therapist demonstration videos (#178), the same limits as Android's DemoVideoLimits and the server's demo_video_* functions:
 * 720p, the first two minutes, about 2.5 Mbps, at most 50 MB, a preview of at most 200 KB.
 */
export const DEMO_VIDEO = { bytes: 52_428_800, previewBytes: 204_800, ms: 120_000, bits: 2_500_000, longSide: 1280, shortSide: 720 } as const

/** What a chosen video becomes: 720p and its first two minutes (demoVideoPlan on Android). */
export function demoPlan(width: number, height: number, durationMs: number) {
  if (!(width > 0 && height > 0 && durationMs > 0)) throw new Error('demo_video_invalid')
  const size = fitWithin(width, height, DEMO_VIDEO.longSide, DEMO_VIDEO.shortSide)
  return { ...size, durationMs: Math.min(durationMs, DEMO_VIDEO.ms), trimmed: durationMs > DEMO_VIDEO.ms + 250 }
}

/** A video made ready to upload: a standard MP4 and a still from its start. */
export interface DemoDraft { file: Blob; preview: Blob; width: number; height: number; durationMs: number }

/** The refusals the server and the device name, in the therapist's words (demoVideoRefusal on Android). */
export function demoRefusalKey(error: unknown) {
  const message = (error as { message?: string } | null)?.message ?? ''
  if (message.includes('demo_video_too_large')) return 'demo.errorTooLarge'
  if (message.includes('demo_video_rate_limited')) return 'demo.errorRate'
  if (message.includes('demo_video_unreadable')) return 'demo.errorUnreadable'
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'demo.errorOffline'
  return 'demo.errorFailed'
}
