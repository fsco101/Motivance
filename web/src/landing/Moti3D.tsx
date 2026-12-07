import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { cn } from '@/lib/cn'
import { Moti, poseMoti } from './Moti'
import type { ArmOnScreen, MotiStage } from './motiStage'
import { SHOULDER, motiHand } from './motiPose'

export type MotiHandle = {
  /** Raise the exercising arm: 0 hangs down, 90 points out to Moti's side. */
  setBend: (bend: number) => void
}

/** The 2D Moti's drawing box, so its arm can be found on screen while the 3D model loads or if it cannot. */
const FLAT = { left: -44, width: 420 }

/**
 * Moti as a 3D model, wherever it appears on the public page. The parent moves the arm through the handle, at whatever rate
 * it likes; this draws it. Until three.js and the model arrive, and in a browser without WebGL, the 2D Moti stands in, moved
 * the same way. `onArm` reports where the arm is on screen after every drawing, so the parent can measure it with an overlay,
 * which goes in `children` and shares this box.
 */
export function Moti3D({ ref, bend, alive, label, onArm, className, children }: {
  ref?: Ref<MotiHandle>
  /** Where the arm starts, before the parent moves it. */
  bend: number
  /** Float and blink; off for reduced motion. */
  alive: boolean
  /** Leave out when the picture sits inside something that already names it. */
  label?: string
  onArm?: (arm: ArmOnScreen, bend: number) => void
  className?: string
  children?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const flat = useRef<SVGSVGElement>(null)
  const stage = useRef<MotiStage | null>(null)
  const current = useRef(bend)
  const report = useRef(onArm)
  const [solid, setSolid] = useState(false)
  useLayoutEffect(() => { report.current = onArm })

  const flatArm = (at: number): ArmOnScreen | null => {
    const width = box.current?.clientWidth
    if (!width) return null
    const scale = width / FLAT.width
    const place = (point: { x: number; y: number }) => ({ x: (point.x - FLAT.left) * scale, y: point.y * scale })
    return { shoulder: place(SHOULDER), hand: place(motiHand(at)) }
  }
  const draw = (at: number) => {
    current.current = at
    if (stage.current) return stage.current.setBend(at)
    poseMoti(flat.current, at)
    const arm = flatArm(at)
    if (arm) report.current?.(arm, at)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- draw only reads refs.
  useImperativeHandle(ref, () => ({ setBend: draw }), [])

  useEffect(() => {
    draw(current.current)
    let cancelled = false
    let mounted: MotiStage | null = null
    const redraw = () => { if (!stage.current) draw(current.current) }
    window.addEventListener('resize', redraw)
    const watcher = new IntersectionObserver(([entry]) => mounted?.setVisible(entry!.isIntersecting))
    void (async () => {
      const { canDraw3d, mountMoti } = await import('./motiStage')
      if (cancelled || !canvas.current || !canDraw3d()) return
      mounted = await mountMoti(canvas.current, (arm) => report.current?.(arm, current.current))
      if (cancelled) return mounted.dispose()
      stage.current = mounted
      mounted.setBend(current.current)
      watcher.observe(box.current!)
      setSolid(true)
    })().catch(() => undefined) // Without WebGL or the model, the 2D Moti simply stays.
    return () => {
      cancelled = true
      window.removeEventListener('resize', redraw)
      watcher.disconnect()
      stage.current = null
      mounted?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mounts once; the bend arrives through the handle.
  }, [])
  useEffect(() => { stage.current?.setAlive(alive) }, [alive, solid])

  return (
    <div ref={box} role={label ? 'img' : undefined} aria-label={label} className={cn('relative aspect-[420/470]', className)}>
      {!solid && <Moti ref={flat} bend={bend} className="absolute inset-0 size-full" />}
      <canvas ref={canvas} aria-hidden className={cn('absolute inset-0 size-full transition-opacity duration-500 motion-reduce:transition-none', solid ? 'opacity-100' : 'opacity-0')} />
      {children}
    </div>
  )
}
