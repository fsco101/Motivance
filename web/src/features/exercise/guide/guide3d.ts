import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { body3d, type Body3D, type Segment } from './body3d'
import { guidePlacement, ON_DARK, ON_LIGHT, type Outfit } from './draw'
import type { GuideFigure } from './outline'
import { fallBackTo2d } from './renderer'
import { FLOOR, type GuideMotion } from './rig'

/**
 * The 3D guide (#191, #194): a realistic male or female model person, generated like Moti by `npm run model:guides` and
 * loaded from public/models. Each is one skinned body on a skeleton; every frame its bones are laid on the rig's joints, the
 * same points the flat drawing uses, so the skin bends at the joints and the demonstration and measured angle do not change.
 *
 * One WebGL renderer serves every guide on the page, which keeps to a single graphics context however many exercise cards are
 * showing: each guide poses the shared body, draws it, and copies the picture into its own canvas. It draws at a higher
 * resolution than the screen and scales down, so edges stay smooth. The camera looks straight at the rig's plane without
 * perspective, so every joint lands on screen exactly where the flat drawing puts it and the range arc drawn over it fits.
 */

const MODELS: Record<GuideFigure, string> = { male: '/models/guide-male.glb', female: '/models/guide-female.glb' }
/** Each bone's direction runs from it to this bone, in the rest pose. */
const POINTS_TO: Record<string, string> = {
  Neck: 'Head', Head: 'HeadTop',
  'UpperArm_L': 'Forearm_L', 'Forearm_L': 'Hand_L', 'Hand_L': 'HandTip_L', 'Thigh_L': 'Shank_L', 'Shank_L': 'Foot_L', 'Foot_L': 'Toe_L',
  'UpperArm_R': 'Forearm_R', 'Forearm_R': 'Hand_R', 'Hand_R': 'HandTip_R', 'Thigh_R': 'Shank_R', 'Shank_R': 'Foot_R', 'Foot_R': 'Toe_R',
}

type Person = {
  root: THREE.Object3D
  /** Parents before children. */
  bones: THREE.Bone[]
  /** Each bone's local transform in the rest pose, for the bones that are not posed (the tips). */
  restLocal: Map<THREE.Bone, THREE.Matrix4>
  /** Each posed bone's direction in the rest pose, in the model's space. */
  restDirection: Map<string, THREE.Vector3>
  materials: Map<string, THREE.MeshPhysicalMaterial[]>
}

/** Skin with a faint warm sheen where light grazes it, cloth with a soft fabric sheen, glossier hair and eyes. */
function materialFor(name: string) {
  switch (name) {
    case 'Skin': case 'Lips': return new THREE.MeshPhysicalMaterial({ roughness: 0.58, sheen: 0.18, sheenRoughness: 0.6, sheenColor: '#e8957a' })
    case 'Shirt': case 'Shorts': return new THREE.MeshPhysicalMaterial({ roughness: 0.86, sheen: 0.6, sheenRoughness: 0.85 })
    case 'Hair': case 'Brow': return new THREE.MeshPhysicalMaterial({ roughness: 0.55, sheen: 0.5, sheenRoughness: 0.45, sheenColor: '#5a4538' })
    case 'Shoe': case 'Sole': return new THREE.MeshPhysicalMaterial({ roughness: 0.5 })
    case 'EyeWhite': return new THREE.MeshPhysicalMaterial({ color: '#e6ded5', roughness: 0.35 })
    case 'Iris': return new THREE.MeshPhysicalMaterial({ color: '#3a271c', roughness: 0.3 })
    case 'Pupil': return new THREE.MeshPhysicalMaterial({ color: '#080505', roughness: 0.2 })
    default: return new THREE.MeshPhysicalMaterial({ roughness: 0.6 })
  }
}

const people = new Map<GuideFigure, Promise<Person>>()
const loaded = new Map<GuideFigure, Person>()

/** Fetches and prepares one model, once; a guide waits for it before drawing in 3D. */
export function loadFigure(figure: GuideFigure): Promise<void> {
  let person = people.get(figure)
  if (!person) {
    person = new GLTFLoader().loadAsync(MODELS[figure]).then((gltf) => preparePerson(gltf.scene), (error: unknown) => {
      people.delete(figure) // A later guide may try again.
      throw error
    })
    people.set(figure, person)
  }
  return person.then((ready) => { loaded.set(figure, ready) })
}

function preparePerson(root: THREE.Object3D): Person {
  root.updateMatrixWorld(true)
  const bones: THREE.Bone[] = []
  const byName = new Map<string, THREE.Bone>()
  const materials = new Map<string, THREE.MeshPhysicalMaterial[]>()
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone) { bones.push(node as THREE.Bone); byName.set(node.name, node as THREE.Bone) }
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    // A posed body leaves its rest-pose bounds, so it is never culled by them.
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    const swap = (old: THREE.Material) => {
      const made = materialFor(old.name)
      made.name = old.name
      materials.set(old.name, [...(materials.get(old.name) ?? []), made])
      old.dispose()
      return made
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material)
  })
  const restLocal = new Map(bones.map((bone) => [bone, bone.matrix.clone()]))
  const at = (bone: THREE.Bone) => new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld)
  const restDirection = new Map<string, THREE.Vector3>()
  for (const [name, next] of Object.entries(POINTS_TO)) {
    const from = byName.get(name), to = byName.get(next)
    if (!from || !to) throw new Error(`The guide model needs bones ${name} and ${next}.`)
    restDirection.set(name, at(to).sub(at(from)).normalize())
  }
  if (!byName.get('Hips')) throw new Error('The guide model needs a Hips bone.')
  return { root, bones, restLocal, restDirection, materials }
}

const vector = (v: readonly number[]) => new THREE.Vector3(v[0], v[1], v[2])
const direction = (s: Segment) => vector(s.to).sub(vector(s.from))
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const ONE = new THREE.Vector3(1, 1, 1)

/** Where each bone goes for one pose. A limb turns within the body's own frame, so it bends the way a joint bends. */
export function boneTargets(restDirection: Map<string, THREE.Vector3>, body: Body3D) {
  const yaw = new THREE.Quaternion().setFromAxisAngle(Y, body.yaw)
  const unyaw = yaw.clone().invert()
  const targets = new Map<string, { at: THREE.Vector3; turn: THREE.Quaternion }>()
  const limb = (name: string, at: THREE.Vector3, toward: THREE.Vector3) => {
    const local = toward.clone().applyQuaternion(unyaw).normalize()
    targets.set(name, { at, turn: yaw.clone().multiply(new THREE.Quaternion().setFromUnitVectors(restDirection.get(name)!, local)) })
  }
  targets.set('Hips', { at: vector(body.hips), turn: yaw })
  // The head leans in the picture's plane by the rig's tilt, from the neck at the shoulders, and sits on the rig's head point.
  const lean = new THREE.Quaternion().setFromAxisAngle(Z, body.head.tilt).multiply(yaw)
  targets.set('Neck', { at: vector(body.neck.from), turn: lean })
  targets.set('Head', { at: vector(body.head.at), turn: lean })
  for (const [which, side] of [['near', body.nearSide], ['far', body.nearSide === 'L' ? 'R' : 'L']] as const) {
    const s = body[which]
    limb(`UpperArm_${side}`, vector(s.upperArm.from), direction(s.upperArm))
    limb(`Forearm_${side}`, vector(s.forearm.from), direction(s.forearm))
    limb(`Hand_${side}`, vector(s.hand.from), direction(s.hand))
    limb(`Thigh_${side}`, vector(s.thigh.from), direction(s.thigh))
    limb(`Shank_${side}`, vector(s.shank.from), direction(s.shank))
    limb(`Foot_${side}`, vector(s.shank.to).add(new THREE.Vector3(0, body.lift[which], 0)), direction(s.foot))
  }
  return targets
}

/** Lays every bone on the rig's joints. Parents come first, so each bone's local transform is found from its parent's place. */
function pose(person: Person, body: Body3D) {
  const targets = boneTargets(person.restDirection, body)
  const world = new Map<THREE.Object3D, THREE.Matrix4>()
  for (const bone of person.bones) {
    const parentWorld = world.get(bone.parent!) ?? bone.parent!.matrixWorld
    const target = targets.get(bone.name)
    const matrix = target ? new THREE.Matrix4().compose(target.at, target.turn, ONE) : parentWorld.clone().multiply(person.restLocal.get(bone)!)
    world.set(bone, matrix)
    parentWorld.clone().invert().multiply(matrix).decompose(bone.position, bone.quaternion, bone.scale)
  }
}

function dress(person: Person, outfit: Outfit) {
  const lips = new THREE.Color(outfit.skin).lerp(new THREE.Color('#8c3f35'), 0.32)
  const colors: Record<string, THREE.ColorRepresentation> = { Skin: outfit.skin, Lips: lips, Shirt: outfit.top, Shorts: outfit.shorts, Shoe: outfit.shoe, Sole: outfit.sole, Hair: outfit.hair, Brow: outfit.hair }
  for (const [name, list] of person.materials) {
    const color = colors[name]
    if (color === undefined) continue
    for (const material of list) {
      material.color.set(color)
      if (name === 'Shirt' || name === 'Shorts') material.sheenColor.set(color).lerp(new THREE.Color('#ffffff'), 0.35)
    }
  }
}

type Stage = {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera
  chair: THREE.Group; chairLegs: THREE.Mesh[]; chairMaterial: THREE.MeshStandardMaterial; width: number; height: number
}
let shared: Stage | null = null

function stage(): Stage {
  if (shared) return shared
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.setClearColor(0x000000, 0)
  renderer.setScissorTest(true)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // If the graphics context is lost (the driver resets, or too many tabs), every guide goes back to the flat drawing.
  renderer.domElement.addEventListener('webglcontextlost', (event) => { event.preventDefault(); fallBackTo2d() })
  const scene = new THREE.Scene()
  const environment = new THREE.PMREMGenerator(renderer)
  scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.4
  environment.dispose()
  scene.add(new THREE.HemisphereLight('#ffffff', '#4f5d61', 0.75))
  // A soft key light from the front left casts the body's own shadows (an arm across the chest, the chin on the neck).
  const key = new THREE.DirectionalLight('#fff6ee', 2.3)
  key.position.set(-45, 30, 110)
  key.target.position.set(0, -50, 0)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.25
  key.shadow.radius = 3
  Object.assign(key.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 })
  const rim = new THREE.DirectionalLight('#cdeff0', 1.1)
  rim.position.set(80, 50, -70)
  scene.add(key, key.target, rim)

  // The chair, for seated exercises: a seat on four legs, under the hips.
  const chairMaterial = new THREE.MeshStandardMaterial({ roughness: 0.6 })
  const chair = new THREE.Group()
  const seat = new THREE.Mesh(new THREE.BoxGeometry(26, 2.8, 22), chairMaterial)
  seat.position.y = -1.4
  seat.castShadow = seat.receiveShadow = true
  chair.add(seat)
  const chairLegs = [[-10, -8], [10, -8], [-10, 8], [10, 8]].map(([x, z]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1, 12), chairMaterial)
    post.position.set(x!, 0, z!)
    chair.add(post)
    return post
  })
  scene.add(chair)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600)
  shared = { renderer, scene, camera, chair, chairLegs, chairMaterial, width: 0, height: 0 }
  return shared
}

/**
 * How finely the 3D picture is drawn. A standard screen (1x) shows stair-stepped edges, so there it is drawn at twice the
 * resolution and scaled down; a sharp phone or laptop screen (2x and up) is already fine enough at its own resolution, and
 * drawing finer there would multiply the work for little gain.
 */
const SMOOTH_RATIO = 2
const MAX_RATIO = 3
const drawRatio = (screen: number) => Math.min(Math.max(screen, SMOOTH_RATIO), MAX_RATIO)

/**
 * Draws the 3D guide at one angle into `canvas`, which is `width` × `height` CSS pixels. The picture lines up with the flat
 * drawing's placement, so the backdrop and range drawn around it in SVG fit. The figure must have been loaded.
 */
export function drawGuide3d(canvas: HTMLCanvasElement, motion: GuideMotion, angle: number, figure: GuideFigure, dark: boolean, width: number, height: number) {
  const person = loaded.get(figure)
  if (!person) return
  const s = stage()
  const { renderer, scene, camera } = s
  if (renderer.getContext().isContextLost()) return fallBackTo2d()
  const screen = Math.min(window.devicePixelRatio || 1, 3)
  const ratio = drawRatio(screen)
  if (renderer.getPixelRatio() !== ratio) { renderer.setPixelRatio(ratio); s.width = 0; s.height = 0 }
  // The shared drawing surface only grows, so guides of different sizes do not resize it every frame.
  if (width > s.width || height > s.height) {
    s.width = Math.max(s.width, width)
    s.height = Math.max(s.height, height)
    renderer.setSize(s.width, s.height, false)
  }
  const { frame, scale } = guidePlacement(motion, width, height)
  camera.left = -width / 2 / scale
  camera.right = width / 2 / scale
  camera.top = height / 2 / scale
  camera.bottom = -height / 2 / scale
  camera.position.set(frame.centerX, -frame.centerY, 300)
  camera.updateProjectionMatrix()

  const outfit = dark ? ON_DARK : ON_LIGHT
  const body = body3d(motion, angle)
  pose(person, body)
  dress(person, outfit)
  s.chair.visible = body.seat !== null
  if (body.seat) {
    s.chair.position.set(...body.seat)
    s.chairMaterial.color.set(outfit.prop)
    // The legs reach from under the seat down to the floor.
    const legs = body.seat[1] + FLOOR - 2.8
    for (const post of s.chairLegs) { post.scale.y = legs; post.position.y = -2.8 - legs / 2 }
  }
  scene.add(person.root)
  renderer.setViewport(0, 0, width, height)
  renderer.setScissor(0, 0, width, height)
  renderer.clear()
  renderer.render(scene, camera)
  scene.remove(person.root)

  const pixelsWide = Math.round(width * screen), pixelsHigh = Math.round(height * screen)
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) { canvas.width = pixelsWide; canvas.height = pixelsHigh }
  const context = canvas.getContext('2d')
  if (!context) return
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.clearRect(0, 0, pixelsWide, pixelsHigh)
  // WebGL counts rows from the bottom, so this guide's picture is the bottom-left corner of the shared surface.
  const sourceWide = Math.round(width * ratio), sourceHigh = Math.round(height * ratio)
  context.drawImage(renderer.domElement, 0, renderer.domElement.height - sourceHigh, sourceWide, sourceHigh, 0, 0, pixelsWide, pixelsHigh)
}

/** Builds the stage and loads the model once, so the first guide's first frame is not the one that pays for it. */
export async function prepareGuide3d(figure: GuideFigure) {
  stage()
  await loadFigure(figure)
}
