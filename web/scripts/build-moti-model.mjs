/**
 * Builds Moti, the landing page's care robot, as a 3D model and writes it to public/models/moti.glb.
 * Run with `npm run model:moti` after changing the shape. The page only reads the .glb, so a model made in Blender, Spline or an
 * image-to-3D tool can replace it, provided it keeps the node names the page moves: Moti, Head, ArmRight and HandRight.
 */
import { Buffer } from 'node:buffer'
import process from 'node:process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../public/models/moti.glb')

// The exporter packs its binary through FileReader, which Node does not have.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { void blob.arrayBuffer().then((buffer) => { this.result = buffer; this.onloadend?.() }) }
  readAsDataURL(blob) { void blob.arrayBuffer().then((buffer) => { this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`; this.onloadend?.() }) }
}

// The same colours as the 2D Moti in web/src/styles/tokens.css
const COLOR = { shell: '#f7fbfb', teal: '#3fbfb6', tealDeep: '#137a78', glow: '#74eee2', visor: '#0b2b33', joint: '#1d4a55', rim: '#d5e4e6' }
const shell = new THREE.MeshPhysicalMaterial({ name: 'Shell', color: COLOR.shell, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.18 })
const teal = new THREE.MeshPhysicalMaterial({ name: 'Teal', color: COLOR.teal, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2 })
const tealDeep = new THREE.MeshStandardMaterial({ name: 'TealDeep', color: COLOR.tealDeep, roughness: 0.45 })
const visor = new THREE.MeshPhysicalMaterial({ name: 'Visor', color: COLOR.visor, roughness: 0.12, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 })
const joint = new THREE.MeshStandardMaterial({ name: 'Joint', color: COLOR.joint, roughness: 0.5, metalness: 0.2 })
const rim = new THREE.MeshStandardMaterial({ name: 'Rim', color: COLOR.rim, roughness: 0.4 })
const glow = new THREE.MeshStandardMaterial({ name: 'Glow', color: COLOR.glow, emissive: COLOR.glow, emissiveIntensity: 1.6, roughness: 0.4 })
const iris = new THREE.MeshStandardMaterial({ name: 'Iris', color: COLOR.tealDeep, emissive: COLOR.tealDeep, emissiveIntensity: 0.6, roughness: 0.3 })
const light = new THREE.MeshStandardMaterial({ name: 'Light', color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.2 })
const halo = new THREE.MeshStandardMaterial({ name: 'Halo', color: COLOR.glow, emissive: COLOR.glow, emissiveIntensity: 1, transparent: true, opacity: 0.35 })

/** Only positions and normals: there are no textures, so UVs would only add weight. */
function clean(geometry) {
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('normal')
  const merged = mergeVertices(geometry)
  merged.computeVertexNormals()
  return merged
}

/**
 * A sphere pushed toward a rounded box: each direction's x and y are raised to `square`, so 1 stays round and lower values
 * flatten the sides. `taper` narrows the lower half, for an egg. Theta limits cut a band of it, so two bands of different
 * colours meet without a seam.
 */
function shape(options) {
  return once(`shape${JSON.stringify(options)}`, () => buildShape(options))
}

function buildShape({ square = 1, taper = 0, thetaStart = 0, thetaLength = Math.PI, segments = [48, 32] }) {
  const geometry = new THREE.SphereGeometry(1, segments[0], segments[1], 0, Math.PI * 2, thetaStart, thetaLength)
  const position = geometry.attributes.position
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index)
    const y = position.getY(index)
    const z = position.getZ(index)
    const bend = (value) => Math.sign(value) * Math.abs(value) ** square
    const narrow = y < 0 ? 1 + taper * y : 1
    position.setXYZ(index, bend(x) * narrow, bend(y), z * narrow)
  }
  return clean(geometry)
}

function mesh(name, geometry, material, { position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const part = new THREE.Mesh(geometry, material)
  part.name = name
  part.position.set(...position)
  part.rotation.set(...rotation)
  part.scale.set(...scale)
  return part
}

/** Identical parts share one geometry, so the file stores each shape once. */
const made = new Map()
const once = (key, build) => made.get(key) ?? made.set(key, build()).get(key)
const disc = (radius, depth, segments = 36) => once(`disc${radius}/${depth}`, () => clean(new THREE.CylinderGeometry(radius, radius, depth, segments)))
const ring = (radius, tube, arc = Math.PI * 2) => once(`ring${radius}/${tube}/${arc}`, () => clean(new THREE.TorusGeometry(radius, tube, 10, 32, arc)))
const capsule = (radius, length) => once(`capsule${radius}/${length}`, () => clean(new THREE.CapsuleGeometry(radius, length, 6, 20)))
const ball = (segments = [24, 16]) => once(`ball${segments}`, () => clean(new THREE.SphereGeometry(1, ...segments)))

/** A jointed arm hanging from its shoulder at 0 0 0, with an empty node at the fingertips for the page to measure from. */
function arm(name, hand) {
  const group = new THREE.Group()
  group.name = name
  group.add(mesh(`${name}Shoulder`, ball(), teal, { scale: [0.125, 0.125, 0.125] }))
  group.add(mesh(`${name}Upper`, capsule(0.088, 0.18), shell, { position: [0, -0.21, 0] }))
  group.add(mesh(`${name}Elbow`, disc(0.08, 0.06), joint, { position: [0, -0.36, 0] }))
  group.add(mesh(`${name}Fore`, capsule(0.094, 0.16), shell, { position: [0, -0.5, 0] }))
  group.add(mesh(`${name}Wrist`, disc(0.072, 0.05), joint, { position: [0, -0.63, 0] }))
  group.add(mesh(`${name}Palm`, ball(), shell, { position: [0, -0.72, 0], scale: [0.1, 0.085, 0.072] }))
  for (const x of [-0.052, 0, 0.052]) {
    group.add(mesh(`${name}Finger`, capsule(0.024, 0.06), shell, { position: [x, -0.82, 0.01] }))
    group.add(mesh(`${name}Knuckle`, ball([12, 8]), teal, { position: [x, -0.79, 0.012], scale: [0.027, 0.027, 0.027] }))
  }
  const tip = new THREE.Object3D()
  tip.name = hand
  tip.position.set(0, -0.86, 0)
  group.add(tip)
  return group
}

function face() {
  const group = new THREE.Group()
  group.name = 'Face'
  for (const side of [-1, 1]) {
    const eye = new THREE.Group()
    eye.name = side < 0 ? 'EyeRight' : 'EyeLeft'
    eye.position.set(side * 0.155, 0.03, 0.222)
    eye.rotation.y = side * 0.22
    eye.add(mesh('EyeRing', ring(0.074, 0.017), glow))
    eye.add(mesh('EyeIris', disc(0.064, 0.012), iris, { rotation: [Math.PI / 2, 0, 0] }))
    eye.add(mesh('EyePupil', ball([20, 12]), visor, { position: [0, 0, 0.008], scale: [0.036, 0.036, 0.01] }))
    eye.add(mesh('EyeShine', ball([12, 8]), light, { position: [-0.022, 0.026, 0.02], scale: [0.016, 0.016, 0.016] }))
    eye.add(mesh('Brow', ring(0.07, 0.012, Math.PI * 0.55), glow, { position: [0, 0.07, 0], rotation: [0, 0, Math.PI * 0.225] }))
    group.add(eye)
  }
  group.add(mesh('Smile', ring(0.06, 0.012, Math.PI * 0.62), glow, { position: [0, -0.075, 0.226], rotation: [0, 0, Math.PI + Math.PI * 0.19] }))
  return group
}

function moti() {
  const root = new THREE.Group()
  root.name = 'Moti'

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 1.22, 0)
  head.add(mesh('Helmet', shape({ square: 0.78 }), shell, { scale: [0.64, 0.58, 0.54] }))
  head.add(mesh('Crown', shape({ square: 0.78, thetaLength: 0.62, segments: [48, 8] }), teal, { rotation: [0.32, 0, 0], scale: [0.648, 0.588, 0.548] }))
  head.add(mesh('VisorRim', shape({ square: 0.42 }), rim, { position: [0, -0.01, 0.375], scale: [0.5, 0.375, 0.2] }))
  const plate = new THREE.Group()
  plate.name = 'Visor'
  plate.position.set(0, -0.01, 0.4)
  plate.add(mesh('VisorGlass', shape({ square: 0.42 }), visor, { scale: [0.465, 0.34, 0.2] }))
  plate.add(face())
  head.add(plate)
  for (const side of [-1, 1]) {
    head.add(mesh('EarPod', disc(0.165, 0.13), teal, { position: [side * 0.62, 0, 0], rotation: [0, 0, Math.PI / 2] }))
    head.add(mesh('EarCore', disc(0.095, 0.14), tealDeep, { position: [side * 0.625, 0, 0], rotation: [0, 0, Math.PI / 2] }))
  }
  root.add(head)

  root.add(mesh('Neck', clean(new THREE.CylinderGeometry(0.13, 0.155, 0.18, 28)), joint, { position: [0, 0.66, 0] }))

  const body = new THREE.Group()
  body.name = 'Body'
  body.position.set(0, 0.18, 0)
  const split = 1.9
  body.add(mesh('Torso', shape({ taper: 0.16, thetaLength: split }), shell, { scale: [0.48, 0.6, 0.42] }))
  body.add(mesh('Base', shape({ taper: 0.16, thetaStart: split, thetaLength: Math.PI - split }), teal, { scale: [0.48, 0.6, 0.42] }))
  body.add(mesh('ChestHalo', disc(0.115, 0.01), halo, { position: [0, 0.22, 0.392], rotation: [Math.PI / 2 - 0.36, 0, 0] }))
  body.add(mesh('ChestLight', disc(0.078, 0.03), glow, { position: [0, 0.22, 0.392], rotation: [Math.PI / 2 - 0.36, 0, 0] }))
  const cross = new THREE.Group()
  cross.name = 'MedicalCross'
  cross.position.set(0, 0.22, 0.41)
  cross.rotation.x = -0.36
  cross.add(mesh('CrossBar', once('bar', () => clean(new THREE.BoxGeometry(0.096, 0.028, 0.012))), light))
  cross.add(mesh('CrossPost', once('bar', () => clean(new THREE.BoxGeometry(0.096, 0.028, 0.012))), light, { rotation: [0, 0, Math.PI / 2] }))
  body.add(cross)
  root.add(body)

  // Facing the viewer, Moti's right arm is on the screen's left: the one that exercises on the page.
  const right = arm('ArmRight', 'HandRight')
  right.position.set(-0.47, 0.5, 0)
  root.add(right)
  const left = arm('ArmLeft', 'HandLeft')
  left.position.set(0.47, 0.5, 0)
  left.rotation.z = 0.14
  root.add(left)
  return root
}

const scene = new THREE.Scene()
scene.add(moti())
const glb = await new GLTFExporter().parseAsync(scene, { binary: true })
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, Buffer.from(glb))
process.stdout.write(`Wrote ${OUT} (${(glb.byteLength / 1024).toFixed(0)} KB).\n`)
