/**
 * Builds the two demonstration models, male and female, as realistic 3D people and writes them to
 * public/models/guide-male.glb and guide-female.glb (#194). Run with `npm run model:guides` after changing a shape.
 *
 * Like Moti (build-moti-model.mjs), the models are made here in code, not downloaded. Each body is sculpted as one smooth
 * surface: anatomical shapes (skull, jaw, chest, pelvis, limbs, hands, shoes) are blended into each other with a smooth union
 * of signed distance fields, then turned into triangles (surface nets), and simplified. Clothing is painted onto that surface
 * by region, with the sleeve and shorts a little fuller than the limb beneath. The skin is bound to a skeleton whose joints are
 * the guide rig's own (rig.ts), so the page can lay every bone on the rig and the skin bends at each joint.
 *
 * The page reads only the .glb files, so a model made in another tool can replace one, provided it keeps the bone names
 * (Hips, Neck, Head, HeadTop, UpperArm_L, Forearm_L, Hand_L, HandTip_L, Thigh_L, Shank_L, Foot_L, Toe_L and the _R
 * counterparts), the rest pose described below, and the material names.
 */
import { Buffer } from 'node:buffer'
import process from 'node:process'
import { performance } from 'node:perf_hooks'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { MeshoptSimplifier } from 'meshoptimizer'
import { guideMotion, posed } from '../src/features/exercise/guide/rig.ts'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../public/models')

// The exporter packs its binary through FileReader, which Node does not have.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { void blob.arrayBuffer().then((buffer) => { this.result = buffer; this.onloadend?.() }) }
  readAsDataURL(blob) { void blob.arrayBuffer().then((buffer) => { this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`; this.onloadend?.() }) }
}

// ---------------------------------------------------------------------------------------------------------------------
// The rest pose. Units are the rig's (1% of standing height) with y up, the floor at y = -100 and the person facing +z,
// their left side toward +x. The arms hang a little away from the body, palms facing back, so that bending in the body's
// side plane is wrist flexion; the legs stand straight. Lengths are read from the rig, so the bones match it.

const sample = posed(guideMotion('ELBOW', 'LEFT', 'Standing', 0, 0, 'SIDE'), 0)
const length = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const L = {
  upperArm: length(sample.nearArm.root, sample.nearArm.middle), forearm: length(sample.nearArm.middle, sample.nearArm.end), hand: length(sample.nearArm.end, sample.nearArm.tip),
  thigh: length(sample.nearLeg.root, sample.nearLeg.middle), shank: length(sample.nearLeg.middle, sample.nearLeg.end), foot: length(sample.nearLeg.end, sample.nearLeg.tip),
}
const front = posed(guideMotion('SHOULDER', 'LEFT', null, 0, 0, 'FRONT'), 0)
/** A rig point (y down) in the model's space (y up). */
const up = (x, yRig, z = 0) => new THREE.Vector3(x, -yRig, z)
const HIPS = up(0, front.hips.y)
const SHOULDERS = up(0, front.shoulders.y)
const HEAD = up(0, front.head.y)
const SHOULDER_X = Math.abs(front.nearArm.root.x)
const SHOULDER_Y = front.nearArm.root.y
const HIP_X = Math.abs(front.nearLeg.root.x)
const HIP_Y = front.nearLeg.root.y
const ARM_OUT = 10 * Math.PI / 180

function restJoints(side) {
  const s = side === 'L' ? 1 : -1
  const along = new THREE.Vector3(s * Math.sin(ARM_OUT), -Math.cos(ARM_OUT), 0)
  const shoulder = up(s * SHOULDER_X, SHOULDER_Y)
  const elbow = shoulder.clone().addScaledVector(along, L.upperArm)
  const wrist = elbow.clone().addScaledVector(along, L.forearm)
  const fingertip = wrist.clone().addScaledVector(along, L.hand)
  const hip = up(s * HIP_X, HIP_Y)
  const knee = hip.clone().add(new THREE.Vector3(0, -L.thigh, 0))
  const ankle = knee.clone().add(new THREE.Vector3(0, -L.shank, 0))
  const toe = ankle.clone().add(new THREE.Vector3(0, 0, L.foot))
  return { s, along, shoulder, elbow, wrist, fingertip, hip, knee, ankle, toe }
}
const J = { L: restJoints('L'), R: restJoints('R') }
const FLOOR_Y = -100

// ---------------------------------------------------------------------------------------------------------------------
// Signed distance shapes (Inigo Quilez's formulas). Each belongs to a bone, which is how the skin is weighted.

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const tmp = new THREE.Vector3()
function ellipsoid(c, r) {
  return (p) => {
    const x = (p.x - c.x) / r[0], y = (p.y - c.y) / r[1], z = (p.z - c.z) / r[2]
    const k0 = Math.hypot(x, y, z)
    const k1 = Math.hypot(x / r[0], y / r[1], z / r[2])
    return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
  }
}
/** A cone with rounded ends: radius r1 at a, r2 at b. */
function roundCone(a, b, r1, r2) {
  const ba = b.clone().sub(a)
  const l2 = ba.lengthSq(), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2
  return (p) => {
    const pa = tmp.copy(p).sub(a)
    const y = pa.dot(ba), z = y - l2
    const xv = pa.multiplyScalar(l2).addScaledVector(ba, -y)
    const x2 = xv.lengthSq(), y2 = y * y * l2, z2 = z * z * l2
    const k = Math.sign(rr) * rr * rr * x2
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1
  }
}
const sphere = (c, r) => (p) => p.distanceTo(c) - r
const lerp3 = (a, b, t) => a.clone().lerp(b, t)

/** Smooth union, so shapes melt into each other like flesh rather than meeting at a crease. */
function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
function smax(a, b, k) { return -smin(-a, -b, k) }

// ---------------------------------------------------------------------------------------------------------------------
// The body. Proportions follow an adult of average build; the two models share every joint and differ in shape only.

const BONES = ['Hips', 'Neck', 'Head', 'UpperArm_L', 'Forearm_L', 'Hand_L', 'Thigh_L', 'Shank_L', 'Foot_L', 'UpperArm_R', 'Forearm_R', 'Hand_R', 'Thigh_R', 'Shank_R', 'Foot_R']

function bodyShapes(female) {
  const f = (male, woman) => (female ? woman : male)
  const shapes = []
  /** `k` is how softly it blends into what came before; `side` keeps a limb from pulling on the other side's skin. */
  const add = (bone, sdf, k = 1.4, side = null) => shapes.push({ bone, sdf, k, side })
  const C = HEAD
  const h = (x, y, z) => v(C.x + x, C.y + y, C.z + z)
  const t = (yRig, x = 0, z = 0) => up(x, yRig, z)

  // Trunk: chest, ribs, belly, pelvis and buttocks, then the trapezius sloping to the shoulders.
  add('Hips', ellipsoid(t(27.5, 0, 0.1), f([8.9, 7.6, 5.5], [8.0, 7.2, 5.0])))
  add('Hips', ellipsoid(t(36.5, 0, -0.1), f([7.7, 6.6, 4.9], [6.5, 6.2, 4.4])), 3)
  add('Hips', ellipsoid(t(42, 0, 0.5), f([7.4, 5.2, 4.8], [6.9, 5, 4.5])), 3)
  add('Hips', ellipsoid(t(48.2, 0, -0.1), f([8.3, 6, 5.3], [9.3, 6.4, 5.6])), 3)
  for (const s of [-1, 1]) {
    add('Hips', ellipsoid(t(51, s * 3.7, -2.5), f([4.3, 4.6, 3.5], [4.9, 5.1, 4.1])), 2)
    add('Hips', roundCone(t(17.6, 0, -0.9), t(20.4, s * (SHOULDER_X - 1.2), -0.5), 3.1, f(3.1, 2.7)), 2.4)
    if (female) add('Hips', ellipsoid(t(28.6, s * 3.6, 3.1), [3.3, 3.1, 2.8]), 2.4)
    else add('Hips', ellipsoid(t(25.8, s * 4.3, 3.0), [4.5, 3.3, 2.4]), 2.4)
  }
  // Neck.
  add('Neck', roundCone(t(front.shoulders.y + 0.6, 0, -0.6), t(front.head.y + 4.8, 0, 0.1), f(3.0, 2.6), f(2.6, 2.25)), 1.6)

  // Head: skull, jaw and chin, brow, cheekbones, nose, lips and ears.
  add('Head', ellipsoid(h(0, 0.7, -0.6), f([5.7, 6.3, 6.3], [5.5, 6.2, 6.1])), 1)
  add('Head', ellipsoid(h(0, -2.0, 1.1), f([4.7, 5.0, 4.2], [4.35, 4.8, 4.05])), 2)
  add('Head', sphere(h(0, -5.35, 3.55), f(1.85, 1.5)), 2)
  add('Head', roundCone(h(-2.4, 1.0, 4.85), h(2.4, 1.0, 4.85), f(0.95, 0.75), f(0.95, 0.75)), 1.6)
  for (const s of [-1, 1]) {
    add('Head', sphere(h(s * 3.0, -1.0, 4.0), 1.5), 1.6)
    add('Head', ellipsoid(h(s * 5.55, -0.5, -0.5), [0.85, 1.9, 1.35]), 0.6)
  }
  add('Head', roundCone(h(0, -0.1, 5.5), h(0, -2.5, 6.5), 0.55, f(0.95, 0.8)), 0.8)
  add('Head', ellipsoid(h(0, -3.8, 4.95), [1.4, 0.36, 0.45]), 0.7)
  add('Head', ellipsoid(h(0, -4.4, 4.85), [1.25, 0.4, 0.44]), 0.7)
  for (const s of [-1, 1]) add('Head', sphere(h(s * 0.72, -2.35, 5.85), 0.52), 0.5)

  for (const side of ['L', 'R']) {
    const j = J[side], s = j.s
    // Arm: deltoid, upper arm, a fuller sleeve over its top, forearm, palm, fingers and thumb.
    add(`UpperArm_${side}`, ellipsoid(j.shoulder.clone().add(v(s * 0.45, -0.9, 0)), f([3.0, 3.7, 3.2], [2.65, 3.3, 2.85])), 2.2, side)
    add(`UpperArm_${side}`, roundCone(j.shoulder, lerp3(j.shoulder, j.elbow, 0.5), f(2.9, 2.55), f(2.75, 2.35)), 1.2, side)
    add(`UpperArm_${side}`, roundCone(lerp3(j.shoulder, j.elbow, 0.5), j.elbow, f(2.75, 2.35), f(2.05, 1.85)), 1.2, side)
    add(`UpperArm_${side}`, roundCone(j.shoulder, lerp3(j.shoulder, j.elbow, 0.4), f(3.25, 2.9), f(3.1, 2.75)), 0.25, side)
    add(`Forearm_${side}`, roundCone(j.elbow, lerp3(j.elbow, j.wrist, 0.32), f(2.1, 1.9), f(2.25, 1.95)), 1, side)
    add(`Forearm_${side}`, roundCone(lerp3(j.elbow, j.wrist, 0.32), j.wrist, f(2.25, 1.95), f(1.45, 1.3)), 1, side)
    const hand = (d, x, z) => j.wrist.clone().addScaledVector(j.along, d).add(v(s * x, 0, z))
    const g = f(1, 0.9)
    add(`Hand_${side}`, ellipsoid(hand(2.1 * g, 0, -0.1), [1.95 * g, 2.3 * g, 0.85 * g]), 0.9, side)
    for (const [x, tip] of [[-1.25, 5.6], [-0.42, 6.3], [0.42, 6.15], [1.2, 5.5]]) {
      add(`Hand_${side}`, roundCone(hand(3.7 * g, x * g, -0.05), hand(tip * g, x * g * 1.05, 0.15), 0.46 * g, 0.36 * g), 0.35, side)
    }
    add(`Hand_${side}`, roundCone(hand(1.1 * g, -1.75 * g, 0.2), hand(3.9 * g, -2.35 * g, 0.75), 0.6 * g, 0.42 * g), 0.5, side)
    // Leg: thigh, a fuller leg of the shorts over its top, kneecap, calf and shin, ankle bones.
    add(`Thigh_${side}`, roundCone(j.hip, lerp3(j.hip, j.knee, 0.55), f(4.6, 4.95), f(3.9, 3.9)), 2, side)
    add(`Thigh_${side}`, roundCone(lerp3(j.hip, j.knee, 0.55), j.knee, f(3.9, 3.9), f(2.95, 2.85)), 1.4, side)
    add(`Thigh_${side}`, roundCone(j.hip, lerp3(j.hip, j.knee, 0.47), f(5.0, 5.35), f(4.45, 4.5)), 0.25, side)
    add(`Shank_${side}`, sphere(j.knee.clone().add(v(0, -0.6, 1.3)), 1.8), 1.2, side)
    add(`Shank_${side}`, roundCone(j.knee, j.ankle, f(2.9, 2.75), f(1.65, 1.5)), 1.2, side)
    add(`Shank_${side}`, roundCone(j.knee.clone().add(v(0, -2.2, -1.2)), j.knee.clone().add(v(0, -10.5, -0.9)), f(2.85, 2.65), f(2.0, 1.85)), 2, side)
    // Shoe: heel to toe, with an upper around the ankle and a flat sole on the floor.
    const a = j.ankle
    const shoe = (shapeSdf) => (p) => smax(shapeSdf(p), FLOOR_Y - p.y, 0.3)
    add(`Foot_${side}`, shoe(roundCone(a.clone().add(v(0, -1.4, -2.0)), a.clone().add(v(s * 0.3, -2.0, L.foot - 1.6)), 2.1, 1.65)), 0.8, side)
    add(`Foot_${side}`, roundCone(a.clone().add(v(0, 0.4, -0.3)), a.clone().add(v(0, -1.2, 4.6)), 2.05, 1.95), 1, side)
  }
  return shapes
}

/** Eye sockets, carved before the eyes go in, so the lids sit around them. */
const EYE = (s) => v(HEAD.x + s * 2.2, HEAD.y + 0.35, HEAD.z + 4.2)
const EYE_RADIUS = 1.1
function bodyField(shapes) {
  const sockets = [-1, 1].map((s) => ellipsoid(EYE(s).add(v(0, -0.05, 0.75)), [1.2, 0.72, 1.0]))
  return (p) => {
    let d = Infinity
    for (const shape of shapes) d = smin(d, shape.sdf(p), shape.k)
    for (const socket of sockets) d = smax(d, -socket(p), 0.5)
    return d
  }
}

// Hair: a short cut for the male model, shoulder-length with a side fringe for the female model.
function hairField(female) {
  const C = HEAD
  const local = new THREE.Vector3()
  const skull = ellipsoid(v(C.x, C.y + 0.95, C.z - 0.75), female ? [6.25, 6.85, 6.85] : [6.0, 6.75, 6.7])
  const back = roundCone(v(C.x, C.y + 1.5, C.z - 1.8), v(C.x, C.y - 9.5, C.z - 2.6), 6.6, 5.4)
  return (p) => {
    local.copy(p).sub(C)
    if (!female) {
      // Above a hairline that rises over the forehead and drops behind the ears.
      return smax(skull(p), (0.6 * local.z + 0.9) - local.y, 0.6)
    }
    const cap = smax(skull(p), (0.42 * local.z - 0.2 - 0.25 * Math.max(local.x, 0)) - local.y, 0.6)
    // Hair falling behind and beside the face, never across it.
    const fall = smax(back(p), local.z - 2.4 + 0.12 * Math.abs(local.x), 0.8)
    return smin(cap, fall, 1.2)
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Meshing: naive surface nets on a grid, each vertex then settled onto the surface, with the field's gradient as its normal.

function gradient(field, p, out = new THREE.Vector3()) {
  const e = 0.03
  const q = p.clone()
  const at = (dx, dy, dz) => field(q.set(p.x + dx, p.y + dy, p.z + dz))
  return out.set(at(e, 0, 0) - at(-e, 0, 0), at(0, e, 0) - at(0, -e, 0), at(0, 0, e) - at(0, 0, -e)).normalize()
}

function surfaceNets(field, min, max, step) {
  const nx = Math.ceil((max.x - min.x) / step) + 1, ny = Math.ceil((max.y - min.y) / step) + 1, nz = Math.ceil((max.z - min.z) / step) + 1
  const values = new Float32Array(nx * ny * nz)
  const p = new THREE.Vector3()
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    values[i + nx * (j + ny * k)] = field(p.set(min.x + i * step, min.y + j * step, min.z + k * step))
  }
  const at = (i, j, k) => values[i + nx * (j + ny * k)]
  const cells = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
  const cell = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k)
  const positions = []
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = corners.map(([a, b, d]) => at(i + a, j + b, k + d))
    if (c.every((x) => x > 0) || c.every((x) => x <= 0)) continue
    let sx = 0, sy = 0, sz = 0, n = 0
    for (const [a, b] of edges) {
      if ((c[a] > 0) === (c[b] > 0)) continue
      const t = c[a] / (c[a] - c[b])
      sx += corners[a][0] + t * (corners[b][0] - corners[a][0]); sy += corners[a][1] + t * (corners[b][1] - corners[a][1]); sz += corners[a][2] + t * (corners[b][2] - corners[a][2]); n++
    }
    cells[cell(i, j, k)] = positions.length / 3
    positions.push(min.x + (i + sx / n) * step, min.y + (j + sy / n) * step, min.z + (k + sz / n) * step)
  }
  const indices = []
  const quad = (a, b, c, d, flip) => { if (flip) indices.push(a, c, b, a, d, c); else indices.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const inside = at(i, j, k) <= 0
    if (inside !== (at(i + 1, j, k) <= 0)) quad(cells[cell(i, j - 1, k - 1)], cells[cell(i, j, k - 1)], cells[cell(i, j, k)], cells[cell(i, j - 1, k)], !inside)
    if (inside !== (at(i, j + 1, k) <= 0)) quad(cells[cell(i - 1, j, k - 1)], cells[cell(i - 1, j, k)], cells[cell(i, j, k)], cells[cell(i, j, k - 1)], !inside)
    if (inside !== (at(i, j, k + 1) <= 0)) quad(cells[cell(i - 1, j - 1, k)], cells[cell(i, j - 1, k)], cells[cell(i, j, k)], cells[cell(i - 1, j, k)], !inside)
  }
  // Settle each vertex onto the surface and take the field's gradient as its normal, which is smoother than the facets'.
  const normals = new Float32Array(positions.length)
  const g = new THREE.Vector3()
  for (let index = 0; index < positions.length; index += 3) {
    p.fromArray(positions, index)
    for (let step = 0; step < 3; step++) { const d = field(p); gradient(field, p, g); p.addScaledVector(g, -d) }
    p.toArray(positions, index)
    gradient(field, p, g).toArray(normals, index)
  }
  // Every triangle faces outward: check it against the field's normal and turn it if not.
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
  for (let t = 0; t < indices.length; t += 3) {
    a.fromArray(positions, indices[t] * 3); b.fromArray(positions, indices[t + 1] * 3); c.fromArray(positions, indices[t + 2] * 3)
    n.subVectors(b, a).cross(c.clone().sub(a))
    g.fromArray(normals, indices[t] * 3)
    if (n.dot(g) < 0) { const swap = indices[t + 1]; indices[t + 1] = indices[t + 2]; indices[t + 2] = swap }
  }
  return { positions: new Float32Array(positions), normals, indices: new Uint32Array(indices) }
}

// ---------------------------------------------------------------------------------------------------------------------
// Skin weights and clothing.

const REGIONS = ['Skin', 'Shirt', 'Shorts', 'Shoe', 'Sole', 'Lips']
const TAU = 0.45

function weigh(p, shapes) {
  const side = p.x > 1.2 ? 'L' : p.x < -1.2 ? 'R' : null
  const distances = shapes.map((shape) => (shape.side && side && shape.side !== side ? Infinity : shape.sdf(p)))
  const nearest = Math.min(...distances)
  const score = new Map()
  distances.forEach((d, i) => { if (d < Infinity) score.set(shapes[i].bone, (score.get(shapes[i].bone) ?? 0) + Math.exp(-(d - nearest) / TAU)) })
  const ranked = [...score.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4)
  const total = ranked.reduce((sum, [, s]) => sum + s, 0)
  const kept = ranked.map(([bone, s]) => [bone, s / total]).filter(([, w]) => w >= 0.04)
  const sum = kept.reduce((x, [, w]) => x + w, 0)
  return kept.map(([bone, w]) => [BONES.indexOf(bone), w / sum])
}

/** A plane across a bone, `share` of the way from its joint: negative before it, positive after. */
function across(a, b, share) {
  const axis = b.clone().sub(a).normalize()
  const at = lerp3(a, b, share)
  return (p) => tmp.copy(p).sub(at).dot(axis)
}
/** Each clothing edge as a field that is zero along it, so the mesh can be cut exactly there and the hem is a clean line. */
const EDGES = {
  sole: (p) => p.y - (FLOOR_Y + 0.75),
  shoe: (p) => p.y - (J.L.ankle.y + 1.6),
  waist: (p) => p.y - (-front.hips.y + 4.2),
  collar: (p) => Math.hypot(p.x, (p.z + 0.3) * 1.1) - 3.7,
  collarBottom: (p) => p.y - (SHOULDERS.y - 0.6),
  lips: (p) => (p.x / 1.6) ** 2 + ((p.y - (HEAD.y - 4.1)) / 0.8) ** 2 - 1,
  sleeveL: across(J.L.shoulder, J.L.elbow, 0.4), sleeveR: across(J.R.shoulder, J.R.elbow, 0.4),
  shortsL: across(J.L.hip, J.L.knee, 0.47), shortsR: across(J.R.hip, J.R.knee, 0.47),
}

function regionOf(p, bone) {
  const name = BONES[bone]
  const side = name.endsWith('_L') ? 'L' : 'R'
  const limb = (prefix) => name.startsWith(prefix)
  if (EDGES.sole(p) < 0 && (limb('Foot') || limb('Shank'))) return 'Sole'
  if (EDGES.shoe(p) < 0 && (limb('Foot') || limb('Shank'))) return 'Shoe'
  if (name === 'Head') return EDGES.lips(p) < 0 && p.z > HEAD.z + 4.4 ? 'Lips' : 'Skin'
  if (name === 'Neck' || name === 'Hips') {
    if (EDGES.collar(p) < 0 && p.y > SHOULDERS.y - 0.6) return 'Skin'
    if (name === 'Neck') return 'Shirt'
    return EDGES.waist(p) < 0 ? 'Shorts' : 'Shirt'
  }
  if (limb('Thigh')) return EDGES[`shorts${side}`](p) < 0 ? 'Shorts' : 'Skin'
  if (limb('UpperArm')) return EDGES[`sleeve${side}`](p) < 0 ? 'Shirt' : 'Skin'
  return 'Skin'
}

/**
 * Cuts every triangle that a field's zero line crosses into three, with the new corners on that line and shared between
 * neighbours, so the surface stays closed. The new corners are settled back onto the body.
 */
function slice(mesh, edges, body) {
  let positions = Array.from(mesh.positions), normals = Array.from(mesh.normals), indices = Array.from(mesh.indices)
  const p = new THREE.Vector3(), g = new THREE.Vector3()
  for (const edge of edges) {
    const value = []
    for (let i = 0; i < positions.length / 3; i++) value.push(edge(p.fromArray(positions, i * 3)))
    const made = new Map()
    const cut = (a, b) => {
      const key = a < b ? `${a}/${b}` : `${b}/${a}`
      if (made.has(key)) return made.get(key)
      const t = value[a] / (value[a] - value[b])
      p.fromArray(positions, a * 3).lerp(tmp.fromArray(positions, b * 3), t)
      gradient(body, p, g)
      p.addScaledVector(g, -body(p))
      const n = new THREE.Vector3().fromArray(normals, a * 3).lerp(new THREE.Vector3().fromArray(normals, b * 3), t).normalize()
      const index = positions.length / 3
      positions.push(p.x, p.y, p.z)
      normals.push(n.x, n.y, n.z)
      value.push(0)
      made.set(key, index)
      return index
    }
    const out = []
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]]
      const [sa, sb, sc] = [value[a] >= 0, value[b] >= 0, value[c] >= 0]
      if (sa === sb && sb === sc) { out.push(a, b, c); continue }
      // The corner alone on its side comes first, keeping the winding.
      const [l, u, w] = sa !== sb && sa !== sc ? [a, b, c] : sb !== sa && sb !== sc ? [b, c, a] : [c, a, b]
      const x = cut(l, u), y = cut(l, w)
      out.push(l, x, y, x, u, w, x, w, y)
    }
    indices = out
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) }
}

/** Sorts triangles by region and simplifies each part with its border held, so the parts still meet exactly. */
function simplifyByRegion(mesh, regionOfTriangle, keep) {
  const byRegion = REGIONS.map(() => [])
  for (let t = 0; t < mesh.indices.length; t += 3) byRegion[regionOfTriangle[t / 3]].push(mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2])
  return byRegion.map((list) => {
    if (!list.length) return new Uint32Array()
    const source = new Uint32Array(list)
    const [simplified] = MeshoptSimplifier.simplify(source, mesh.positions, 3, Math.max(3, Math.floor((source.length * keep) / 3) * 3), 0.004, ['LockBorder'])
    return simplified
  })
}

/** Keeps only the vertices still used, and makes the attribute arrays for them. */
function compact(mesh, groups, extra = {}) {
  const remap = new Map()
  const order = []
  const indexGroups = groups.map((group) => Uint32Array.from(group, (old) => {
    if (!remap.has(old)) { remap.set(old, order.length); order.push(old) }
    return remap.get(old)
  }))
  const pick = (array, size) => { const out = new array.constructor(order.length * size); order.forEach((old, i) => { for (let c = 0; c < size; c++) out[i * size + c] = array[old * size + c] }); return out }
  const attributes = { position: pick(mesh.positions, 3), normal: pick(mesh.normals, 3) }
  for (const [name, [array, size]] of Object.entries(extra)) attributes[name] = pick(array, size)
  return { attributes, indexGroups }
}

function geometryFrom({ attributes, indexGroups }, sizes) {
  const geometry = new THREE.BufferGeometry()
  for (const [name, array] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(array, sizes[name] ?? 3))
  const all = []
  indexGroups.forEach((group, material) => { if (group.length) { geometry.addGroup(all.length, group.length, material); all.push(...group) } })
  geometry.setIndex(all)
  return geometry
}

// ---------------------------------------------------------------------------------------------------------------------

/** Placeholder colours; the page sets each material's colour from its light or dark outfit by name. */
const material = (name, color) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.7 })

async function build(figure) {
  const female = figure === 'female'
  const started = performance.now()
  const shapes = bodyShapes(female)
  const field = bodyField(shapes)
  const body = slice(surfaceNets(field, v(-21, FLOOR_Y - 0.6, -9.5), v(21, HEAD.y + 8.5, 13.5), 0.26), Object.values(EDGES), field)

  const vertexCount = body.positions.length / 3
  const skinIndex = new Uint16Array(vertexCount * 4)
  const skinWeight = new Float32Array(vertexCount * 4)
  const strongest = new Uint8Array(vertexCount)
  const p = new THREE.Vector3()
  for (let i = 0; i < vertexCount; i++) {
    p.fromArray(body.positions, i * 3)
    const weights = weigh(p, shapes)
    weights.forEach(([bone, w], slot) => { skinIndex[i * 4 + slot] = bone; skinWeight[i * 4 + slot] = w })
    strongest[i] = weights[0][0]
  }
  // Each triangle is dressed by where its middle is, so a hem runs along the cut rather than zigzagging through triangles.
  const regions = new Uint8Array(body.indices.length / 3)
  for (let t = 0; t < body.indices.length; t += 3) {
    const corners = [0, 1, 2].map((k) => body.indices[t + k])
    p.set(0, 0, 0)
    for (const corner of corners) p.add(tmp.fromArray(body.positions, corner * 3))
    p.divideScalar(3)
    const bones = corners.map((corner) => strongest[corner])
    const bone = bones[1] === bones[2] ? bones[1] : bones[0]
    regions[t / 3] = REGIONS.indexOf(regionOf(p, bone))
  }
  const groups = simplifyByRegion(body, regions, 0.12)
  const geometry = geometryFrom(compact(body, groups, { skinIndex: [skinIndex, 4], skinWeight: [skinWeight, 4] }), { skinIndex: 4, skinWeight: 4 })

  // The skeleton, on the rig's joints in the rest pose.
  const bone = (name, at, parent) => {
    const b = new THREE.Bone()
    b.name = name
    b.position.copy(at).sub(parent ? parent.userData.at : new THREE.Vector3())
    b.userData.at = at.clone()
    parent?.add(b)
    return b
  }
  const hips = bone('Hips', HIPS)
  const neck = bone('Neck', SHOULDERS, hips)
  const head = bone('Head', HEAD, neck)
  bone('HeadTop', HEAD.clone().add(v(0, 6.6, 0)), head)
  const named = { Hips: hips, Neck: neck, Head: head }
  for (const side of ['L', 'R']) {
    const j = J[side]
    const upper = bone(`UpperArm_${side}`, j.shoulder, hips)
    const fore = bone(`Forearm_${side}`, j.elbow, upper)
    const hand = bone(`Hand_${side}`, j.wrist, fore)
    bone(`HandTip_${side}`, j.fingertip, hand)
    const thigh = bone(`Thigh_${side}`, j.hip, hips)
    const shank = bone(`Shank_${side}`, j.knee, thigh)
    const foot = bone(`Foot_${side}`, j.ankle, shank)
    bone(`Toe_${side}`, j.toe, foot)
    Object.assign(named, { [`UpperArm_${side}`]: upper, [`Forearm_${side}`]: fore, [`Hand_${side}`]: hand, [`Thigh_${side}`]: thigh, [`Shank_${side}`]: shank, [`Foot_${side}`]: foot })
  }
  const skeletonBones = []
  hips.traverse((b) => skeletonBones.push(b))
  // Skin indices count in BONES order; the skeleton lists every bone, tips included, so translate.
  const translate = BONES.map((name) => skeletonBones.indexOf(named[name]))
  const index = geometry.getAttribute('skinIndex')
  for (let i = 0; i < index.array.length; i++) index.array[i] = translate[index.array[i]]

  const root = new THREE.Group()
  root.name = 'Guide'
  const materials = [material('Skin', '#c98e66'), material('Shirt', '#0e7c86'), material('Shorts', '#0d2b36'), material('Shoe', '#ffffff'), material('Sole', '#e8a33d'), material('Lips', '#a8604c')]
  const mesh = new THREE.SkinnedMesh(geometry, materials)
  mesh.name = 'Body'
  root.add(hips, mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(skeletonBones))

  // Hair, eyes and brows ride on the head bone.
  const hairField_ = hairField(female)
  const hair = surfaceNets(hairField_, v(HEAD.x - 8, HEAD.y - (female ? 13 : 5), HEAD.z - 9.5), v(HEAD.x + 8, HEAD.y + 9, HEAD.z + 8), 0.2)
  const [hairIndices] = MeshoptSimplifier.simplify(hair.indices, hair.positions, 3, Math.floor((hair.indices.length * 0.14) / 3) * 3, 0.004, [])
  const hairGeometry = geometryFrom(compact(hair, [hairIndices]), {})
  hairGeometry.translate(-HEAD.x, -HEAD.y, -HEAD.z)
  const hairMesh = new THREE.Mesh(hairGeometry, material('Hair', '#2b211c'))
  hairMesh.name = 'Hair'
  head.add(hairMesh)
  for (const s of [-1, 1]) {
    const eye = new THREE.Group()
    eye.name = 'Eye'
    eye.position.copy(EYE(s)).sub(HEAD)
    const white = new THREE.Mesh(new THREE.SphereGeometry(EYE_RADIUS, 24, 16), material('EyeWhite', '#f1ece6'))
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 16), material('Iris', '#3b2a20'))
    iris.position.z = EYE_RADIUS - 0.36
    iris.scale.z = 0.6
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), material('Pupil', '#0c0806'))
    pupil.position.z = EYE_RADIUS - 0.05
    pupil.scale.z = 0.35
    eye.add(white, iris, pupil)
    head.add(eye)
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(female ? 0.2 : 0.27, 1.9, 4, 10), material('Brow', '#2b211c'))
    brow.name = 'Brow'
    brow.position.copy(EYE(s)).sub(HEAD).add(v(s * 0.05, 1.65, 1.05))
    brow.rotation.z = Math.PI / 2 - s * 0.12
    head.add(brow)
  }

  const scene = new THREE.Scene()
  scene.add(root)
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true })
  const file = resolve(OUT, `guide-${figure}.glb`)
  mkdirSync(OUT, { recursive: true })
  writeFileSync(file, Buffer.from(glb))
  const triangles = geometry.getIndex().count / 3 + hairGeometry.getIndex().count / 3
  process.stdout.write(`Wrote ${file} (${(glb.byteLength / 1024).toFixed(0)} KB, ${triangles} triangles, ${((performance.now() - started) / 1000).toFixed(1)} s).\n`)
}

await MeshoptSimplifier.ready
for (const figure of process.argv.slice(2).length ? process.argv.slice(2) : ['male', 'female']) await build(figure)
