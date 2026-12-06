import { describe, expect, it } from 'vitest'
import { BODY_JOINTS, createRules } from '../assessment'
import { guideShapes, ON_DARK, ON_LIGHT } from './draw'
import { guideMotion, guideMotionFor, motionAngleAt } from './rig'

const numbers = (shapes: ReturnType<typeof guideShapes>) => shapes.flatMap((shape) =>
  shape.kind === 'ellipse' ? [shape.cx, shape.cy, shape.rx, shape.ry] : (shape.d.match(/-?\d+(\.\d+)?|NaN|Infinity/g) ?? []).map(Number))

describe('the guide drawing', () => {
  // The library's own exercises, and a therapist's own exercise on any joint, side and posture.
  const library = [
    guideMotionFor(createRules({ kind: 'ELBOW_FLEXION' })),
    guideMotionFor(createRules({ kind: 'SHOULDER_ABDUCTION', side: 'RIGHT' })),
    ...BODY_JOINTS.flatMap((joint) => (['LEFT', 'RIGHT'] as const).flatMap((side) =>
      [null, 'Seated lift', 'Standing lift'].map((name) => guideMotion(joint, side, name)))),
  ]

  it('draws every exercise in the library through its whole range, in the picture', () => {
    for (const motion of library) {
      for (const time of [0, 0.25, 0.5, 0.75]) {
        for (const outfit of [ON_LIGHT, ON_DARK]) {
          const shapes = guideShapes(motion, motionAngleAt(motion, time), outfit, 320, 220, true)
          const values = numbers(shapes)
          expect(values.every(Number.isFinite), `${motion.joint} ${motion.side} ${motion.posture} at ${time}`).toBe(true)
          // The person and the range stay inside the stage, with a little room for a stroke.
          const ellipses = shapes.filter((shape) => shape.kind === 'ellipse')
          ellipses.forEach((shape) => { expect(shape.cx).toBeGreaterThan(-20); expect(shape.cx).toBeLessThan(340) })
        }
      }
    }
  })

  // #179: the patient's choice changes the model's look, never what it demonstrates.
  it('draws the male and female models from the same joints, through the same range', () => {
    for (const motion of library) {
      for (const time of [0, 0.25, 0.5, 0.75]) {
        const angle = motionAngleAt(motion, time)
        const male = guideShapes(motion, angle, ON_LIGHT, 320, 220, true, 'male')
        const female = guideShapes(motion, angle, ON_LIGHT, 320, 220, true, 'female')
        const where = `${motion.joint} ${motion.side} ${motion.posture} at ${time}`
        // Floor and shadow, then the sweep, the filled arc and the joint it turns around.
        expect(female.slice(0, 2), where).toEqual(male.slice(0, 2))
        expect(female.slice(-3), where).toEqual(male.slice(-3))
        expect(numbers(female).every(Number.isFinite), where).toBe(true)
        expect(female, where).not.toEqual(male)
      }
    }
  })

  it('draws the arms and legs of both models alike', () => {
    const limbs = (shapes: ReturnType<typeof guideShapes>) => shapes.filter((shape) => shape.kind === 'path' && (shape.fill === ON_LIGHT.skin || shape.fill === ON_LIGHT.skinFar || shape.fill === ON_LIGHT.shoe || shape.fill === ON_LIGHT.sole))
    for (const motion of [guideMotionFor(createRules({ kind: 'ELBOW_FLEXION' })), guideMotionFor(createRules({ kind: 'SHOULDER_ABDUCTION', side: 'RIGHT' }))]) {
      const angle = motionAngleAt(motion, 0.5)
      // Without the head, whose face is skin too and sits under each model's own hair.
      const body = (figure: 'male' | 'female') => limbs(guideShapes(motion, angle, ON_LIGHT, 320, 220, false, figure)).filter((shape) => shape.kind === 'path' && !shape.d.includes('NaN'))
      expect(body('female').length).toBe(body('male').length)
      expect(body('female')).toEqual(body('male'))
    }
  })

  it('keeps the original drawing as the male model, and as the default', () => {
    const motion = guideMotionFor(createRules({ kind: 'ELBOW_FLEXION' }))
    expect(guideShapes(motion, 60, ON_LIGHT, 300, 300, true)).toEqual(guideShapes(motion, 60, ON_LIGHT, 300, 300, true, 'male'))
  })

  it('turns the head with the neck instead of sliding it upright', () => {
    // The face is the first skin shape drawn after the shirt; its outline points turn about their middle with the head.
    const face = (angle: number) => {
      const shapes = guideShapes(guideMotion('NECK', 'LEFT', 'Seated neck side tilt', 35, 50, 'FRONT'), angle, ON_LIGHT, 300, 300, false)
      const shirt = shapes.findIndex((shape) => shape.kind === 'path' && shape.fill === ON_LIGHT.top)
      const found = shapes.slice(shirt + 1).find((shape) => shape.kind === 'path' && shape.fill === ON_LIGHT.skin)
      const values = found?.kind === 'path' ? (found.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number) : []
      const points = values.filter((_, i) => i < 2 || (i - 2) % 6 >= 4).reduce<number[][]>((list, v, i) => (i % 2 ? list[list.length - 1]!.push(v) : list.push([v]), list), [])
      const cx = points.reduce((s, p) => s + p[0]!, 0) / points.length, cy = points.reduce((s, p) => s + p[1]!, 0) / points.length
      return Math.atan2(points[0]![1]! - cy, points[0]![0]! - cx) * 180 / Math.PI
    }
    // Upright at the 30° resting reading; 50° tilts 20°, the top of the head away from the measured (left, picture-right) side.
    expect(face(50) - face(30)).toBeCloseTo(-20, 0)
  })

  it('shows the prescribed range as a sweep, filled to where the person is', () => {
    const motion = guideMotion('ELBOW', 'LEFT', null, 20, 120)
    const at = (time: number) => guideShapes(motion, motionAngleAt(motion, time), ON_LIGHT, 300, 300, true)
    const [, back, filled, pivot] = at(0).slice(-4)
    expect(back).toMatchObject({ kind: 'path', dash: expect.any(String) })
    expect(pivot).toMatchObject({ kind: 'ellipse', fill: ON_LIGHT.range })
    // At the start the filled arc has no length; at the target it is the whole sweep.
    const length = (shape: typeof filled) => (shape?.kind === 'path' ? shape.d.split('L').length : 0)
    const target = at(0.5).slice(-2)[0]
    expect(length(target)).toBeGreaterThan(length(filled))
    expect(guideShapes(motion, 60, ON_LIGHT, 300, 300, false).some((shape) => shape.kind === 'path' && shape.dash)).toBe(false)
  })
})
