import { FLOOR, SEAT_HEIGHT, posed, type GuideLimb, type GuideMotion, type GuidePoint } from './rig'

/**
 * Where each part of the 3D guide goes (#191). Every joint comes straight from the rig, the same points the flat drawing uses, so
 * the 3D model demonstrates and measures exactly what the drawing does. The rig is a flat picture; this only adds depth: the near
 * arm and leg come toward the camera and the far ones go back. Units are the rig's (1% of standing height), in a 3D space with y
 * up and the camera looking down -z, so a point's x and -y are where it shows on screen.
 */
export type Vec3 = readonly [number, number, number]
export interface Segment { from: Vec3; to: Vec3 }
export type LimbName = 'upperArm' | 'forearm' | 'hand' | 'thigh' | 'shank' | 'foot'
export interface Body3D {
  /** How far the body is turned about the vertical, in radians: 0 faces the camera, +π/2 faces right. */
  yaw: number
  /** Which of the person's sides is the near (working) one: L for their left. */
  nearSide: 'L' | 'R'
  /** How far each shoe is lifted out of the floor when the foot rocks on its heel, which the ankle follows. */
  lift: { near: number; far: number }
  /** The middle of the hips, which the trunk stands on. */
  hips: Vec3
  near: Record<LimbName, Segment>
  far: Record<LimbName, Segment>
  neck: Segment
  head: { at: Vec3; yaw: number; /** Lean about the camera's axis, in radians: positive turns the top to the left of the screen. */ tilt: number }
  /** The top middle of the chair's seat, when seated. */
  seat: Vec3 | null
}

/** How far the arms and legs sit from the middle of the body, toward or away from the camera, when the body is side on. */
export const ARM_DEPTH = 9.5
export const LEG_DEPTH = 5.5
/** The shoe's radius, which keeps it standing on the floor. */
export const SHOE_RADIUS = 2
/** How far the heel reaches behind the ankle. */
const HEEL = 2.2
/** The front-view foot points at the camera this far. */
const FRONT_FOOT = 9
/** How far the front-view toes turn out to the side. */
const TURN_OUT = 3

const DEGREES = Math.PI / 180
const to3 = (p: GuidePoint, z = 0): Vec3 => [p.x, -p.y, z]
const lerp = (a: GuidePoint, b: GuidePoint, t: number): GuidePoint => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

function arm(limb: GuideLimb, z: number): Pick<Record<LimbName, Segment>, 'upperArm' | 'forearm' | 'hand'> {
  return {
    upperArm: { from: to3(limb.root, z), to: to3(limb.middle, z) },
    forearm: { from: to3(limb.middle, z), to: to3(limb.end, z) },
    hand: { from: to3(limb.end, z), to: to3(limb.tip, z) },
  }
}

/** Side on, the shoe runs heel to toe along the rig's foot, lifted back out of the floor when the foot rocks on its heel. */
function sideFoot(limb: GuideLimb, z: number): Segment & { sunk: number } {
  const length = Math.hypot(limb.tip.x - limb.end.x, limb.tip.y - limb.end.y) || 1
  const heel = { x: limb.end.x - ((limb.tip.x - limb.end.x) / length) * HEEL, y: limb.end.y - ((limb.tip.y - limb.end.y) / length) * HEEL }
  const sunk = Math.max(Math.max(heel.y, limb.tip.y) + SHOE_RADIUS - FLOOR, 0)
  return { from: to3({ x: heel.x, y: heel.y - sunk }, z), to: to3({ x: limb.tip.x, y: limb.tip.y - sunk }, z), sunk }
}

/** Facing the camera, the shoe sits flat under the ankle and points at the viewer, turned out a little so its length shows. */
function frontFoot(limb: GuideLimb): Segment & { sunk: number } {
  const y = -(FLOOR - SHOE_RADIUS)
  const out = Math.sign(limb.end.x) * TURN_OUT
  return { from: [limb.end.x, y, -HEEL], to: [limb.end.x + out, y, FRONT_FOOT], sunk: 0 }
}

function leg(limb: GuideLimb, z: number, front: boolean) {
  const { sunk, ...foot } = front ? frontFoot(limb) : sideFoot(limb, z)
  return {
    thigh: { from: to3(limb.root, z), to: to3(limb.middle, z) },
    shank: { from: to3(limb.middle, z), to: to3(limb.end, z) },
    foot: foot as Segment,
    sunk,
  }
}

/** The 3D guide at one angle of one exercise. */
export function body3d(motion: GuideMotion, angle: number): Body3D {
  const pose = posed(motion, angle)
  const front = pose.view === 'FRONT'
  const yaw = front ? 0 : (pose.facing * Math.PI) / 2
  const armZ = front ? 0 : ARM_DEPTH, legZ = front ? 0 : LEG_DEPTH
  const { sunk: nearSunk, ...nearLeg } = leg(pose.nearLeg, legZ, front)
  const { sunk: farSunk, ...farLeg } = leg(pose.farLeg, -legZ, front)
  return {
    yaw,
    nearSide: motion.side === 'LEFT' ? 'L' : 'R',
    lift: { near: nearSunk, far: farSunk },
    hips: to3(pose.hips),
    near: { ...arm(pose.nearArm, armZ), ...nearLeg },
    far: { ...arm(pose.farArm, -armZ), ...farLeg },
    neck: { from: to3(pose.shoulders), to: to3(lerp(pose.shoulders, pose.head, 0.62)) },
    // The flat drawing turns the head's top toward +x on screen for a positive tilt; with y up that is a negative turn about z.
    head: { at: to3(pose.head), yaw, tilt: -pose.headTilt * DEGREES },
    seat: pose.view === 'SIDE' && pose.posture === 'SEATED' ? [pose.hips.x - 3 * pose.facing, -SEAT_HEIGHT, 0] : null,
  }
}
