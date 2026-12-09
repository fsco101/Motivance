import * as THREE from 'three'
import { body3d, type Body3D, type LimbName, type Segment, SHOE_RADIUS } from './body3d'
import { guidePlacement, ON_DARK, ON_LIGHT, type Outfit } from './draw'
import type { GuideFigure } from './outline'
import { fallBackTo2d } from './renderer'
import { FLOOR, type GuideMotion } from './rig'

/**
 * The 3D guide (#191): the same model person as the flat drawing, built from rounded shapes in the browser, so there is no model
 * file to download. One WebGL renderer serves every guide on the page, which keeps to a single graphics context however many
 * exercise cards are showing: each guide poses the shared body, draws it, and copies the picture into its own canvas.
 *
 * The camera looks straight at the rig's plane without perspective, so every joint lands on screen exactly where the flat
 * drawing puts it, and the range arc drawn over it still meets the moving limb. The depth is in the shapes and the light.
 */

type Look = { torso: [number, number][]; pelvis: [number, number][]; thigh: number; arm: number; bob: boolean }
/** Waist and hips differ, and the female model has shoulder-length hair; every joint is shared. */
const LOOKS: Record<GuideFigure, Look> = {
  male: {
    torso: [[8.7, 3.6], [8.5, 8], [8.3, 14], [8.9, 20], [9.6, 25], [9.7, 28], [8.6, 30.6], [5.8, 32.1], [2.8, 32.7], [0, 32.8]],
    pelvis: [[0, -4.6], [5.2, -5], [7.8, -3.4], [8.7, 0], [8.6, 5], [8.3, 7.4], [0, 7.4]],
    thigh: 1, arm: 1, bob: false,
  },
  female: {
    torso: [[8.3, 3.6], [7.7, 8], [7.1, 13], [7.8, 19], [8.8, 24], [9.2, 28], [8.2, 30.6], [5.5, 32.1], [2.7, 32.7], [0, 32.8]],
    pelvis: [[0, -4.6], [5.6, -5], [8.4, -3.4], [9.4, 0], [9.0, 5], [8.2, 7.4], [0, 7.4]],
    thigh: 1.05, arm: 0.92, bob: true,
  },
}
/** The trunk is flatter front to back than side to side. The shirt is a little deeper than the shorts, so it hangs over them. */
const TORSO_DEPTH = 0.68
const PELVIS_DEPTH = 0.64
const HEAD_RADIUS = 6.6
/** The sole's radius beside the shoe's, and how far below the shoe's middle it runs. */
const SOLE = 0.7
const SOLE_DROP = SHOE_RADIUS * (1 - SOLE) + 0.3

/** Each limb's radius where it starts and where it ends, before the figure's own scale. */
const LIMB: Record<LimbName, [number, number]> = {
  upperArm: [2.5, 2.1], forearm: [2.05, 1.6], hand: [1.6, 1.25], thigh: [3.7, 2.75], shank: [2.65, 1.85], foot: [SHOE_RADIUS * 0.95, SHOE_RADIUS],
}

const UP = new THREE.Vector3(0, 1, 0)
const vector = (v: readonly number[]) => new THREE.Vector3(v[0], v[1], v[2])

/** A rounded rod: an open tube with a ball at each end, laid along a segment every time the body is posed. */
class Rod {
  readonly group = new THREE.Group()
  private readonly tube: THREE.Mesh
  private readonly start: THREE.Mesh
  private readonly end: THREE.Mesh
  /** `share` is how much of the segment it covers from its start, for a sleeve or the leg of the shorts. */
  constructor(from: number, to: number, material: THREE.Material, private readonly share = 1) {
    this.tube = new THREE.Mesh(new THREE.CylinderGeometry(to, from, 1, 20, 1, true), material)
    this.start = new THREE.Mesh(new THREE.SphereGeometry(from, 20, 14), material)
    this.end = new THREE.Mesh(new THREE.SphereGeometry(to, 20, 14), material)
    this.group.add(this.tube, this.start, this.end)
  }
  place({ from, to }: Segment) {
    const a = vector(from)
    const b = a.clone().lerp(vector(to), this.share)
    const along = b.clone().sub(a)
    const length = along.length() || 0.001
    this.tube.position.copy(a).addScaledVector(along, 0.5)
    this.tube.quaternion.setFromUnitVectors(UP, along.divideScalar(length))
    this.tube.scale.set(1, length, 1)
    this.start.position.copy(a)
    this.end.position.copy(b)
  }
}

const standard = (color: string, roughness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 })

/** One model in one outfit: its parts, and how to pose them. */
function buildBody(figure: GuideFigure, outfit: Outfit) {
  const look = LOOKS[figure]
  const skin = standard(outfit.skin, 0.62)
  const ear = standard(outfit.skinFar, 0.62)
  const hair = standard(outfit.hair, 0.55)
  const top = standard(outfit.top, 0.78)
  const shorts = standard(outfit.shorts, 0.8)
  const shoe = standard(outfit.shoe, 0.5)
  const sole = standard(outfit.sole, 0.6)
  const prop = standard(outfit.prop, 0.7)
  const root = new THREE.Group()

  const scaled = (name: LimbName, by = 1) => LIMB[name].map((r) => r * by) as [number, number]
  const limbs = (by: number, arm: number) => {
    const [ua, fa, hd] = [scaled('upperArm', arm), scaled('forearm', arm), scaled('hand', arm)]
    const [th, sh, ft] = [scaled('thigh', by), scaled('shank'), scaled('foot')]
    const parts = {
      upperArm: new Rod(...ua, skin), forearm: new Rod(...fa, skin), hand: new Rod(...hd, skin),
      thigh: new Rod(...th, skin), shank: new Rod(...sh, skin), foot: new Rod(...ft, shoe),
      sleeve: new Rod(ua[0] + 0.55, ua[1] + 0.6, top, 0.42),
      shortsLeg: new Rod(th[0] + 0.45, th[1] + 0.85, shorts, 0.46),
      sole: new Rod(ft[0] * SOLE, ft[1] * SOLE, sole),
    }
    Object.values(parts).forEach((part) => root.add(part.group))
    return parts
  }
  const near = limbs(look.thigh, look.arm)
  const far = limbs(look.thigh, look.arm)

  // The trunk: a turned shirt over turned shorts, flattened front to back, standing on the hips.
  const trunk = new THREE.Group()
  const lathe = (points: [number, number][], material: THREE.Material, depth: number) => {
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 40), material)
    mesh.scale.z = depth
    return mesh
  }
  trunk.add(lathe(look.torso, top, TORSO_DEPTH), lathe(look.pelvis, shorts, PELVIS_DEPTH))
  root.add(trunk)
  const neck = new Rod(2.35, 2.2, skin)
  root.add(neck.group)

  // The head, facing +z inside its own turn, so it can lean and turn like the drawing's.
  const head = new THREE.Group()
  const face = new THREE.Group()
  head.add(face)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(HEAD_RADIUS, 32, 24), skin)
  skull.scale.set(0.9, 1, 0.95)
  face.add(skull)
  const dot = (radius: number, material: THREE.Material, [x, y, z]: Vec, scale: Vec = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10), material)
    mesh.position.set(x, y, z)
    mesh.scale.set(...scale)
    face.add(mesh)
  }
  for (const side of [-1, 1]) {
    dot(0.78, hair, [side * 2.35, 0.3, 5.55], [1, 1.2, 0.7])
    dot(1.3, ear, [side * 5.85, 0.1, 0.1], [0.55, 1.35, 0.9])
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.5, 4, 8), hair)
    brow.position.set(side * 2.4, 2.25, 5.55)
    brow.rotation.z = Math.PI / 2 + side * 0.18
    face.add(brow)
  }
  dot(0.85, skin, [0, -1.25, 6.05], [0.9, 1.1, 1])
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.22, 8, 20, Math.PI * 0.62), hair)
  mouth.position.set(0, -2.6, 5.3)
  mouth.rotation.z = Math.PI + Math.PI * 0.19
  face.add(mouth)
  // Hair: a cap on the top and back of the head, and for the female model a fuller fringe and shoulder-length hair behind.
  const cap = new THREE.Mesh(new THREE.SphereGeometry(HEAD_RADIUS * 1.07, 32, 16, 0, Math.PI * 2, 0, look.bob ? 1.5 : 1.32), hair)
  cap.scale.set(0.92, 1, 0.98)
  cap.rotation.x = look.bob ? -0.28 : -0.46
  face.add(cap)
  if (look.bob) {
    const back = new THREE.Mesh(new THREE.SphereGeometry(HEAD_RADIUS * 1.08, 32, 20), hair)
    back.scale.set(0.98, 1.24, 0.86)
    back.position.set(0, -2.6, -1.9)
    face.add(back)
  }
  root.add(head)

  // The chair, for seated exercises: a seat on four legs, under the hips.
  const chair = new THREE.Group()
  const seat = new THREE.Mesh(new THREE.BoxGeometry(26, 2.8, 22), prop)
  seat.position.y = -1.4
  chair.add(seat)
  const chairLegs = [[-10, -8], [10, -8], [-10, 8], [10, 8]].map(([x, z]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1, 10), prop)
    post.position.set(x!, 0, z!)
    chair.add(post)
    return post
  })
  root.add(chair)

  const limb = (parts: typeof near, segments: Body3D['near']) => {
    for (const name of ['upperArm', 'forearm', 'hand', 'thigh', 'shank', 'foot'] as const) parts[name].place(segments[name])
    parts.sleeve.place(segments.upperArm)
    parts.shortsLeg.place(segments.thigh)
    // The sole is a slimmer rod along the bottom of the shoe, so only a band of it shows under the white.
    const drop = (v: readonly number[]): [number, number, number] => [v[0]!, v[1]! - SOLE_DROP, v[2]!]
    parts.sole.place({ from: drop(segments.foot.from), to: drop(segments.foot.to) })
  }
  return {
    root,
    pose(body: Body3D) {
      limb(near, body.near)
      limb(far, body.far)
      trunk.position.set(...body.hips)
      trunk.rotation.y = body.yaw
      neck.place(body.neck)
      head.position.set(...body.head.at)
      head.rotation.z = body.head.tilt
      face.rotation.y = body.head.yaw
      chair.visible = body.seat !== null
      if (body.seat) {
        chair.position.set(...body.seat)
        // The legs reach from under the seat down to the floor.
        const height = body.seat[1] + FLOOR - 2.8
        for (const post of chairLegs) { post.scale.y = height; post.position.y = -2.8 - height / 2 }
      }
    },
  }
}
type Vec = [number, number, number]

type Stage = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera; bodies: Map<string, ReturnType<typeof buildBody>>; width: number; height: number }
let shared: Stage | null = null

function stage(): Stage {
  if (shared) return shared
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.setClearColor(0x000000, 0)
  renderer.setScissorTest(true)
  // If the graphics context is lost (the driver resets, or too many tabs), every guide goes back to the flat drawing.
  renderer.domElement.addEventListener('webglcontextlost', (event) => { event.preventDefault(); fallBackTo2d() })
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#ffffff', '#53656b', 1.7))
  const key = new THREE.DirectionalLight('#ffffff', 2.1)
  key.position.set(-40, 70, 100)
  const rim = new THREE.DirectionalLight('#bff3ee', 0.9)
  rim.position.set(70, 30, -60)
  scene.add(key, rim)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600)
  shared = { renderer, scene, camera, bodies: new Map(), width: 0, height: 0 }
  return shared
}

function bodyFor(s: Stage, figure: GuideFigure, dark: boolean) {
  const key = `${figure}/${dark ? 'dark' : 'light'}`
  let body = s.bodies.get(key)
  if (!body) { body = buildBody(figure, dark ? ON_DARK : ON_LIGHT); s.bodies.set(key, body) }
  return body
}

/**
 * Draws the 3D guide at one angle into `canvas`, which is `width` × `height` CSS pixels. The picture lines up with the flat
 * drawing's placement, so the backdrop and range drawn around it in SVG fit.
 */
export function drawGuide3d(canvas: HTMLCanvasElement, motion: GuideMotion, angle: number, figure: GuideFigure, dark: boolean, width: number, height: number) {
  const s = stage()
  const { renderer, scene, camera } = s
  if (renderer.getContext().isContextLost()) return fallBackTo2d()
  const ratio = renderer.getPixelRatio()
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

  const body = bodyFor(s, figure, dark)
  body.pose(body3d(motion, angle))
  scene.add(body.root)
  renderer.setViewport(0, 0, width, height)
  renderer.setScissor(0, 0, width, height)
  renderer.clear()
  renderer.render(scene, camera)
  scene.remove(body.root)

  const pixelsWide = Math.round(width * ratio), pixelsHigh = Math.round(height * ratio)
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) { canvas.width = pixelsWide; canvas.height = pixelsHigh }
  const context = canvas.getContext('2d')
  if (!context) return
  context.clearRect(0, 0, pixelsWide, pixelsHigh)
  // WebGL counts rows from the bottom, so this guide's picture is the bottom-left corner of the shared surface.
  const surfaceHigh = renderer.domElement.height
  context.drawImage(renderer.domElement, 0, surfaceHigh - pixelsHigh, pixelsWide, pixelsHigh, 0, 0, pixelsWide, pixelsHigh)
}

/** Builds the stage once, so the first guide's first frame is not the one that pays for it. Throws without WebGL. */
export function prepareGuide3d() {
  stage()
}
