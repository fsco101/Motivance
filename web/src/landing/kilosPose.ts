import { DEMO } from './movement'

/** Kilos, the landing page's tarsier. The shoulder its right arm turns about, and how far the finger pads reach. */
export const SHOULDER = { x: 234, y: 278 } as const
export const REACH = 126
export const EYES = [{ x: 144, y: 158 }, { x: 224, y: 158 }] as const
const GAZE = 9

/** Where the hand is at a bend: 0 hangs straight down, 90 points out to the side, and it keeps rising past that. */
export function kilosHand(bend: number) {
  const radians = (bend * Math.PI) / 180
  return { x: SHOULDER.x + REACH * Math.sin(radians), y: SHOULDER.y + REACH * Math.cos(radians) }
}

/** Where each pupil sits so that Kilos watches its own hand. */
export function kilosGaze(bend: number) {
  const hand = kilosHand(bend)
  return EYES.map((eye) => {
    const dx = hand.x - eye.x
    const dy = hand.y - eye.y
    const distance = Math.hypot(dx, dy) || 1
    return { x: eye.x + (dx / distance) * GAZE, y: eye.y + (dy / distance) * GAZE }
  })
}

/** One repetition, as the scroll plays it: a rest, the rise, a hold at the target, the return and a moment counted. */
export const REP_TIMELINE = { rest: 0.15, rise: 1, hold: 0.25, lower: 0.8, settle: 0.3 } as const
export const REST_BEND = 8
export const PEAK_BEND = DEMO.high + 6

export type KilosStage = { step: 0 | 1 | 2; counted: boolean }

/**
 * Which of the three steps the scroll has reached, from the timeline's time and the arm's bend. It depends only on where the
 * scroll is, so scrolling back up walks the steps back too. A repetition counts on the way back once the arm is at the low end.
 */
export function kilosStage(time: number, bend: number): KilosStage {
  const { rest, rise, hold } = REP_TIMELINE
  if (time < rest) return { step: 0, counted: false }
  if (time < rest + rise + hold) return { step: 1, counted: false }
  return { step: 2, counted: bend <= DEMO.low }
}
