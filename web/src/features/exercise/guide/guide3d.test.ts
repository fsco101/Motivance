import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BODY_JOINTS } from '../assessment'
import { body3d } from './body3d'
import { boneTargets } from './guide3d'
import { guideMotion, motionAngleAt } from './rig'

const MODELS = resolve(__dirname, '../../../../public/models')
const BONES = ['Hips', 'Neck', 'Head', 'HeadTop', ...['L', 'R'].flatMap((s) => ['UpperArm', 'Forearm', 'Hand', 'HandTip', 'Thigh', 'Shank', 'Foot', 'Toe'].map((b) => `${b}_${s}`))]

/** The JSON half of a .glb: its scene, nodes, skins and materials. */
function gltfJson(file: string) {
  const data = readFileSync(file)
  const length = data.readUInt32LE(12)
  return JSON.parse(data.subarray(20, 20 + length).toString('utf8')) as { nodes: { name?: string }[]; skins?: { joints: number[] }[]; materials: { name: string }[] }
}

describe('the 3D guide models (#194)', () => {
  for (const figure of ['male', 'female']) {
    it(`ships a ${figure} model with the skeleton and materials the page poses and dresses, within the size budget`, () => {
      const file = resolve(MODELS, `guide-${figure}.glb`)
      expect(statSync(file).size).toBeLessThan(6 * 1024 * 1024)
      const json = gltfJson(file)
      const names = json.nodes.map((node) => node.name)
      for (const bone of BONES) expect(names, bone).toContain(bone)
      expect(json.skins?.[0]?.joints.length).toBe(BONES.length)
      const materials = json.materials.map((material) => material.name)
      for (const name of ['Skin', 'Shirt', 'Shorts', 'Shoe', 'Sole', 'Hair', 'EyeWhite', 'Iris']) expect(materials, name).toContain(name)
    })
  }
})

describe('posing the 3D guide', () => {
  // A rest pose like the models': arms hanging a little out, legs straight, feet forward, neck and head upright.
  const out = (10 * Math.PI) / 180
  const rest = new Map<string, THREE.Vector3>([['Neck', new THREE.Vector3(0, 1, 0)], ['Head', new THREE.Vector3(0, 1, 0)]])
  for (const [side, s] of [['L', 1], ['R', -1]] as const) {
    for (const bone of ['UpperArm', 'Forearm', 'Hand']) rest.set(`${bone}_${side}`, new THREE.Vector3(s * Math.sin(out), -Math.cos(out), 0))
    for (const bone of ['Thigh', 'Shank']) rest.set(`${bone}_${side}`, new THREE.Vector3(0, -1, 0))
    rest.set(`Foot_${side}`, new THREE.Vector3(0, 0, 1))
  }
  const motions = BODY_JOINTS.flatMap((joint) => (['LEFT', 'RIGHT'] as const).flatMap((side) =>
    [null, 'Seated lift', 'Standing lift'].flatMap((name) => [guideMotion(joint, side, name), guideMotion(joint, side, name, null, null, 'FRONT')])))
  const v = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])

  it('lays every limb bone on its joint and turns it to point along the rig, on the working side', () => {
    for (const motion of motions) {
      for (const time of [0, 0.3, 0.5]) {
        const body = body3d(motion, motionAngleAt(motion, time))
        const targets = boneTargets(rest, body)
        const near = motion.side === 'LEFT' ? 'L' : 'R'
        for (const [which, side] of [['near', near], ['far', near === 'L' ? 'R' : 'L']] as const) {
          const segments = body[which]
          for (const [bone, segment] of [['UpperArm', segments.upperArm], ['Forearm', segments.forearm], ['Hand', segments.hand], ['Thigh', segments.thigh], ['Shank', segments.shank]] as const) {
            const target = targets.get(`${bone}_${side}`)!
            const label = `${motion.joint} ${motion.side} ${motion.view} ${bone}_${side} at ${time}`
            expect(target.at.distanceTo(v(segment.from)), label).toBeLessThan(1e-9)
            const pointed = rest.get(`${bone}_${side}`)!.clone().applyQuaternion(target.turn)
            expect(pointed.distanceTo(v(segment.to).sub(v(segment.from)).normalize()), label).toBeLessThan(1e-6)
          }
        }
        expect(targets.get('Head')!.at.distanceTo(v(body.head.at))).toBeLessThan(1e-9)
        expect(targets.get('Hips')!.at.distanceTo(v(body.hips))).toBeLessThan(1e-9)
      }
    }
  })

  it('turns a side-on body so its own front faces the way the rig faces', () => {
    const motion = guideMotion('ELBOW', 'LEFT')
    const hips = boneTargets(rest, body3d(motion, motion.low)).get('Hips')!
    const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(hips.turn)
    expect(facing.x).toBeCloseTo(-1) // A left-side exercise faces left, with the left side toward the camera.
  })
})
