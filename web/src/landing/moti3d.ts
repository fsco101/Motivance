import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/** Where the moving arm's shoulder and fingertips are on screen, in CSS pixels from the canvas's top left. */
export type ArmOnScreen = { shoulder: { x: number; y: number }; hand: { x: number; y: number } }

export type MotiStage = {
  /** Raise the exercising arm: 0 hangs down, 90 points out to Moti's side. */
  setBend: (bend: number) => void
  /** Float and look about; without it the model holds still, for reduced motion. */
  setAlive: (alive: boolean) => void
  /** Draw only while someone can see it. */
  setVisible: (visible: boolean) => void
  dispose: () => void
}

export const MODEL_URL = '/models/moti.glb'
const DEGREES = Math.PI / 180

/** True when this browser can draw WebGL at all, checked before three.js is fetched. */
export function canDraw3d() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/**
 * Loads Moti's model into a canvas and keeps it drawn. The page owns the bend; this owns the picture. After every frame it
 * reports where the arm is on screen, so the page can draw the measuring arc and the grab handle over the 3D arm.
 */
export async function mountMoti(canvas: HTMLCanvasElement, onFrame: (arm: ArmOnScreen) => void): Promise<MotiStage> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.05

  const scene = new THREE.Scene()
  const environment = new THREE.PMREMGenerator(renderer)
  scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture
  environment.dispose()
  const key = new THREE.DirectionalLight('#ffffff', 1.4)
  key.position.set(-2, 3, 4)
  scene.add(key)
  const fill = new THREE.DirectionalLight('#6fe08f', 0.5)
  fill.position.set(3, 1, -2)
  scene.add(fill)

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50)
  camera.position.set(0, 0.92, 6.6)
  camera.lookAt(0, 0.86, 0)

  const gltf = await new GLTFLoader().loadAsync(MODEL_URL)
  const moti = gltf.scene.getObjectByName('Moti') ?? gltf.scene
  const head = moti.getObjectByName('Head')
  const arm = moti.getObjectByName('ArmRight')
  const hand = moti.getObjectByName('HandRight')
  if (!arm || !hand) throw new Error('The Moti model needs ArmRight and HandRight nodes.')
  const stage = new THREE.Group()
  stage.position.x = 0.36
  stage.add(gltf.scene)
  scene.add(stage)

  // A hover glow instead of a shadow: Moti floats.
  const glowTexture = (() => {
    const paint = document.createElement('canvas')
    paint.width = paint.height = 128
    const context = paint.getContext('2d')!
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, 'rgba(116, 238, 226, 0.55)')
    gradient.addColorStop(1, 'rgba(116, 238, 226, 0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, 128, 128)
    return new THREE.CanvasTexture(paint)
  })()
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, depthWrite: false }))
  glow.rotation.x = -Math.PI / 2
  glow.position.y = -0.62
  stage.add(glow)

  let bend = 0
  let alive = true
  let visible = true
  let frame = 0
  const start = performance.now()
  const point = new THREE.Vector3()
  const toScreen = (object: THREE.Object3D) => {
    object.getWorldPosition(point).project(camera)
    return { x: ((point.x + 1) / 2) * canvas.clientWidth, y: ((1 - point.y) / 2) * canvas.clientHeight }
  }

  const resize = () => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const draw = () => {
    const time = (performance.now() - start) / 1000
    const float = alive ? Math.sin(time * 1.6) : 0
    moti.position.y = float * 0.035
    moti.rotation.z = alive ? Math.sin(time * 0.8) * 0.015 : 0
    glow.scale.setScalar(1 - float * 0.06)
    arm.rotation.z = -bend * DEGREES
    // Moti watches its own hand: the head turns toward it and lifts as it rises.
    if (head) {
      head.rotation.y = -Math.sin(bend * DEGREES) * 0.16
      head.rotation.x = -(bend / 150) * 0.12 + (alive ? Math.sin(time * 1.1) * 0.015 : 0)
    }
    renderer.render(scene, camera)
    onFrame({ shoulder: toScreen(arm), hand: toScreen(hand) })
  }
  const loop = () => {
    frame = 0
    draw()
    if (alive && visible) frame = requestAnimationFrame(loop)
  }
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(loop)
  }
  const observer = new ResizeObserver(() => { resize(); wake() })
  observer.observe(canvas)
  resize()
  wake()

  return {
    setBend(next) { bend = next; wake() },
    setAlive(next) { alive = next; wake() },
    setVisible(next) { visible = next; if (next) wake() },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      glowTexture.dispose()
      scene.environment?.dispose()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          for (const material of [object.material].flat()) material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
