import { describe, expect, it } from 'vitest'
import { BODY_JOINTS, createRules } from '../assessment'
import { body3d, LEG_DEPTH, SHOE_RADIUS, type Segment } from './body3d'
import { FLOOR, guideMotion, guideMotionFor, motionAngleAt, posed, type GuideLimb, type GuidePoint } from './rig'

/** The library's own exercises, and a therapist's own exercise on any joint, side and posture, as the drawing test uses. */
const library = [
  guideMotionFor(createRules({ kind: 'ELBOW_FLEXION' })),
  guideMotionFor(createRules({ kind: 'SHOULDER_ABDUCTION', side: 'RIGHT' })),
  ...BODY_JOINTS.flatMap((joint) => (['LEFT', 'RIGHT'] as const).flatMap((side) =>
    [null, 'Seated lift', 'Standing lift'].flatMap((name) => [guideMotion(joint, side, name), guideMotion(joint, side, name, null, null, 'FRONT')]))),
]
const TIMES = [0, 0.2, 0.35, 0.5, 0.75]

/** Where a 3D point shows on screen, in the rig's flat units. */
const onScreen = (v: readonly number[]): GuidePoint => ({ x: v[0]!, y: -v[1]! })
const expectAt = (actual: readonly number[], expected: GuidePoint, label: string) => {
  const shown = onScreen(actual)
  expect(shown.x, label).toBeCloseTo(expected.x, 9)
  expect(shown.y, label).toBeCloseTo(expected.y, 9)
}
const expectLimb = (upper: Segment, lower: Segment, tip: Segment | null, limb: GuideLimb, label: string) => {
  expectAt(upper.from, limb.root, `${label} root`)
  expectAt(upper.to, limb.middle, `${label} middle`)
  expectAt(lower.from, limb.middle, `${label} middle`)
  expectAt(lower.to, limb.end, `${label} end`)
  if (tip) { expectAt(tip.from, limb.end, `${label} end`); expectAt(tip.to, limb.tip, `${label} tip`) }
}

describe('the 3D guide', () => {
  it('puts every joint exactly where the flat drawing does, for every exercise through its range', () => {
    for (const motion of library) {
      for (const time of TIMES) {
        const angle = motionAngleAt(motion, time)
        const pose = posed(motion, angle)
        const body = body3d(motion, angle)
        const label = `${motion.joint} ${motion.side} ${motion.view} ${motion.posture} at ${time}`
        expectLimb(body.near.upperArm, body.near.forearm, body.near.hand, pose.nearArm, `${label} near arm`)
        expectLimb(body.far.upperArm, body.far.forearm, body.far.hand, pose.farArm, `${label} far arm`)
        expectLimb(body.near.thigh, body.near.shank, null, pose.nearLeg, `${label} near leg`)
        expectLimb(body.far.thigh, body.far.shank, null, pose.farLeg, `${label} far leg`)
        expectAt(body.hips, pose.hips, `${label} hips`)
        expectAt(body.head.at, pose.head, `${label} head`)
        expectAt(body.neck.from, pose.shoulders, `${label} neck`)
        expect(body.head.tilt, label).toBeCloseTo((-pose.headTilt * Math.PI) / 180, 9)
      }
    }
  })

  it('turns side on with the working side toward the camera, and faces the camera for the front view', () => {
    for (const motion of library) {
      const body = body3d(motion, motionAngleAt(motion, 0.5))
      if (motion.view === 'FRONT') {
        expect(body.yaw).toBe(0)
        expect(body.near.thigh.from[2]).toBe(0)
      } else {
        expect(body.yaw).toBeCloseTo((posed(motion, motion.low).facing * Math.PI) / 2)
        expect(body.near.thigh.from[2]).toBe(LEG_DEPTH)
        expect(body.far.thigh.from[2]).toBe(-LEG_DEPTH)
        expect(body.near.upperArm.from[2]).toBeGreaterThan(body.far.upperArm.from[2])
      }
    }
  })

  it('keeps the shoes on or above the floor, and shows the chair only when seated side on', () => {
    for (const motion of library) {
      for (const time of TIMES) {
        const body = body3d(motion, motionAngleAt(motion, time))
        for (const foot of [body.near.foot, body.far.foot]) {
          for (const end of [foot.from, foot.to]) expect(onScreen(end).y + SHOE_RADIUS).toBeLessThanOrEqual(FLOOR + 1e-9)
        }
        expect(body.seat !== null).toBe(motion.view === 'SIDE' && motion.posture === 'SEATED')
      }
    }
  })

  it('is finite everywhere', () => {
    for (const motion of library) {
      for (const time of TIMES) {
        const numbers: unknown[] = []
        JSON.stringify(body3d(motion, motionAngleAt(motion, time)), (_, value: unknown) => { if (typeof value === 'number') numbers.push(value); return value })
        // JSON turns NaN and Infinity into null, so they are caught by type, before that.
        expect(numbers.length).toBeGreaterThan(40)
        expect(numbers.every((value) => Number.isFinite(value))).toBe(true)
      }
    }
  })
})
