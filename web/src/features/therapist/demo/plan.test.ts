import { describe, expect, it } from 'vitest'
import { DEMO_VIDEO, demoPlan, demoRefusalKey } from './plan'

/** #178: what a therapist's video becomes, the same cases as Android's DemoVideoTest. */
describe('a demonstration video', () => {
  it('is made 720p at most, keeping its shape, upright or sideways', () => {
    expect(demoPlan(1920, 1080, 60_000)).toEqual({ width: 1280, height: 720, durationMs: 60_000, trimmed: false })
    expect(demoPlan(1080, 1920, 60_000)).toEqual({ width: 720, height: 1280, durationMs: 60_000, trimmed: false })
    expect(demoPlan(640, 480, 10_000)).toMatchObject({ width: 640, height: 480 })
  })

  it('keeps its first two minutes', () => {
    expect(demoPlan(1280, 720, 300_000)).toMatchObject({ durationMs: DEMO_VIDEO.ms, trimmed: true })
    expect(demoPlan(1280, 720, 120_100)).toMatchObject({ durationMs: DEMO_VIDEO.ms, trimmed: false })
  })

  it('refuses a file it cannot read', () => {
    expect(() => demoPlan(0, 720, 1000)).toThrow('demo_video_invalid')
    expect(() => demoPlan(1280, 720, 0)).toThrow('demo_video_invalid')
  })

  it('says why an upload failed', () => {
    expect(demoRefusalKey(new Error('demo_video_too_large'))).toBe('demo.errorTooLarge')
    expect(demoRefusalKey({ message: 'demo_video_rate_limited' })).toBe('demo.errorRate')
    expect(demoRefusalKey(new Error('demo_video_unreadable'))).toBe('demo.errorUnreadable')
    expect(demoRefusalKey(new Error('boom'))).toBe('demo.errorFailed')
  })
})
