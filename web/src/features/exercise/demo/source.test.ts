import { describe, expect, it } from 'vitest'
import { demoSource } from './source'

/** #180: which demonstration an exercise shows, the same cases as Android's DemoSourceTest. */
describe('the demonstration an exercise shows', () => {
  it('shows the animation with nothing to choose when the therapist has no video', () => {
    expect(demoSource({ hasVideo: false, choice: null, playable: true })).toEqual({ shown: 'animation', offer: false, unavailable: false })
    expect(demoSource({ hasVideo: false, choice: 'video', playable: true })).toEqual({ shown: 'animation', offer: false, unavailable: false })
  })

  it('starts on the therapist video once there is one, and offers the choice', () => {
    expect(demoSource({ hasVideo: true, choice: null, playable: true })).toEqual({ shown: 'video', offer: true, unavailable: false })
  })

  it('keeps the patient choice for the exercise', () => {
    expect(demoSource({ hasVideo: true, choice: 'animation', playable: true })).toEqual({ shown: 'animation', offer: true, unavailable: false })
    expect(demoSource({ hasVideo: true, choice: 'video', playable: true })).toEqual({ shown: 'video', offer: true, unavailable: false })
  })

  it('shows the animation, and says why, when the video cannot play', () => {
    expect(demoSource({ hasVideo: true, choice: 'video', playable: false })).toEqual({ shown: 'animation', offer: true, unavailable: true })
    // Nothing to explain when the patient chose the animation anyway.
    expect(demoSource({ hasVideo: true, choice: 'animation', playable: false })).toEqual({ shown: 'animation', offer: true, unavailable: false })
  })
})
