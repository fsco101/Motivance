import { DEMO } from './movement'

/** Moti, the landing page's care robot. The shoulder its raised arm turns about, and how far its fingertips reach. */
export const SHOULDER = { x: 118, y: 296 } as const
export const REACH = 132
export const EYES = [{ x: 152, y: 150 }, { x: 228, y: 150 }] as const
const GAZE = 5

/** Where the hand is at a bend: 0 hangs straight down, 90 points out to Moti's side, and it keeps rising past that. */
export function motiHand(bend: number) {
  const radians = (bend * Math.PI) / 180
  return { x: SHOULDER.x - REACH * Math.sin(radians), y: SHOULDER.y + REACH * Math.cos(radians) }
}

/** Where each pupil sits so that Moti watches its own hand. */
export function motiGaze(bend: number) {
  const hand = motiHand(bend)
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

export type MotiStage = { step: 0 | 1 | 2; counted: boolean }

/**
 * Which of the three steps the scroll has reached, from the timeline's time and the arm's bend. It depends only on where the
 * scroll is, so scrolling back up walks the steps back too. A repetition counts on the way back once the arm is at the low end.
 */
export function motiStage(time: number, bend: number): MotiStage {
  const { rest, rise, hold } = REP_TIMELINE
  if (time < rest) return { step: 0, counted: false }
  if (time < rest + rise + hold) return { step: 1, counted: false }
  return { step: 2, counted: bend <= DEMO.low }
}
