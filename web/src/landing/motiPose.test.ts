import { describe, expect, it } from 'vitest'
import { DEMO } from './movement'
import { EYES, PEAK_BEND, REACH, REP_TIMELINE, REST_BEND, SHOULDER, motiGaze, motiHand, motiStage } from './motiPose'

const { rest, rise, hold, lower, settle } = REP_TIMELINE

describe('Moti', () => {
  it('hangs its hand below the shoulder, holds it out to its side at 90 degrees and raises it past that', () => {
    expect(motiHand(0)).toEqual({ x: SHOULDER.x, y: SHOULDER.y + REACH })
    const side = motiHand(90)
    expect(side.x).toBeCloseTo(SHOULDER.x - REACH)
    expect(side.y).toBeCloseTo(SHOULDER.y)
    expect(motiHand(150).y).toBeLessThan(SHOULDER.y)
  })

  it('watches its own hand without its pupils leaving the eyes', () => {
    for (const bend of [0, 60, 120, 165]) {
      const hand = motiHand(bend)
      motiGaze(bend).forEach((pupil, index) => {
        const eye = EYES[index]!
        expect(Math.hypot(pupil.x - eye.x, pupil.y - eye.y)).toBeCloseTo(5)
        expect(Math.sign(pupil.x - eye.x)).toBe(Math.sign(hand.x - eye.x))
      })
    }
  })

  it('walks the three steps in order, and counts only once the arm is back at the low end', () => {
    expect(motiStage(0, REST_BEND)).toEqual({ step: 0, counted: false })
    expect(motiStage(rest + rise / 2, 70)).toEqual({ step: 1, counted: false })
    expect(motiStage(rest + rise + hold / 2, PEAK_BEND)).toEqual({ step: 1, counted: false })
    expect(motiStage(rest + rise + hold + lower / 2, 60)).toEqual({ step: 2, counted: false })
    expect(motiStage(rest + rise + hold + lower + settle, REST_BEND)).toEqual({ step: 2, counted: true })
  })

  it('rests below the sample target and rises beyond it, so the scroll always passes both ends', () => {
    expect(REST_BEND).toBeLessThanOrEqual(DEMO.low)
    expect(PEAK_BEND).toBeGreaterThanOrEqual(DEMO.high)
  })
})
