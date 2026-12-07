import { m as motion, useAnimationFrame, useInView, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { arcPath } from '@/motion/geometry'
import type { ArmOnScreen } from './motiStage'
import { Moti3D, type MotiHandle } from './Moti3D'
import { DEMO, START, bendAt, nextRep, type RepPhase } from './movement'

const PERIOD_S = 3.8
const REST = 10
const PEAK = 128

/** Screen angle of a bend: the arm hangs at 90 degrees and turns outward and up, to the viewer's left, as it rises. */
const screen = (bend: number) => 90 + bend

/**
 * What Motivance does, in one picture: Moti raises an arm, and the app's measuring overlay follows it with the angle, the
 * prescribed band and a repetition count. It plays by itself until someone takes the hand, then it is theirs. Moti is a 3D model
 * when the browser can draw one, and the same character in 2D when it cannot. Sample data only.
 */
export function MotiDemo() {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const moti = useRef<MotiHandle>(null)
  const band = useRef<SVGPathElement>(null)
  const track = useRef<SVGPathElement>(null)
  const handle = useRef<SVGGElement>(null)
  const armAt = useRef<ArmOnScreen | null>(null)
  const rep = useRef(START)
  const dragging = useRef(false)
  const inView = useInView(box)
  const angle = useMotionValue(reduced ? 90 : REST)
  const reading = useTransform(angle, (value) => `${Math.round(value)}°`)
  const [count, setCount] = useState(0)
  const [phase, setPhase] = useState<RepPhase>('seeking')
  const [taken, setTaken] = useState(false)
  const [now, setNow] = useState(90)

  /** Lays the measuring arc and the grab handle over wherever the arm is drawn. */
  const overlay = (arm: ArmOnScreen, bend: number) => {
    armAt.current = arm
    const { shoulder, hand } = arm
    const radius = Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y) * 0.5
    band.current?.setAttribute('d', arcPath(shoulder.x, shoulder.y, radius, screen(DEMO.low), screen(DEMO.high)))
    track.current?.setAttribute('d', arcPath(shoulder.x, shoulder.y, radius, screen(0), screen(Math.max(bend, 0.01))))
    handle.current?.setAttribute('transform', `translate(${hand.x.toFixed(1)} ${hand.y.toFixed(1)})`)
  }
  useMotionValueEvent(angle, 'change', (value) => {
    moti.current?.setBend(value)
    const next = nextRep(rep.current, value)
    if (next.count !== rep.current.count) setCount(next.count)
    if (next.phase !== rep.current.phase) setPhase(next.phase)
    rep.current = next
  })

  useAnimationFrame((time) => {
    if (taken || reduced || !inView) return
    const wave = (1 - Math.cos(((time / 1000) * 2 * Math.PI) / PERIOD_S)) / 2
    angle.set(REST + wave * (PEAK - REST))
  })

  const take = (bend: number) => {
    setTaken(true)
    angle.set(bend)
    setNow(Math.round(bend))
  }
  const pointer = (event: PointerEvent) => {
    const arm = armAt.current
    if (!arm) return
    const rect = box.current!.getBoundingClientRect()
    take(bendAt(-(event.clientX - rect.left - arm.shoulder.x), event.clientY - rect.top - arm.shoulder.y))
  }
  const keys = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 5 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -5 : 0
    if (!step) return
    event.preventDefault()
    take(Math.min(150, Math.max(0, Math.round(angle.get()) + step)))
  }

  const guidance = phase === 'target' ? t('landing.demoReturn', { degrees: DEMO.low }) : phase === 'seeking' ? t('landing.demoStart', { degrees: DEMO.low }) : t('landing.demoReach', { degrees: DEMO.high })
  return (
    <figure className="min-w-0">
      <div ref={box} role="group" aria-label={t('landing.demoLabel')} className="relative mx-auto aspect-[420/470] w-full max-w-[28rem] touch-pan-y select-none"
        onPointerDown={(event) => { dragging.current = true; event.currentTarget.setPointerCapture(event.pointerId); if (event.pointerType === 'mouse') pointer(event) }}
        onPointerMove={(event) => { if (dragging.current) pointer(event) }} onPointerUp={(event) => { if (dragging.current) pointer(event); dragging.current = false }} onPointerCancel={() => { dragging.current = false }}>
        <Moti3D ref={moti} bend={reduced ? 90 : REST} alive={!reduced} onArm={overlay} className="w-full">
          <svg className="pointer-events-none absolute inset-0 size-full overflow-visible">
            <path ref={band} fill="none" strokeWidth={14} className="stroke-night-ink" opacity={0.28} />
            <path ref={track} fill="none" strokeWidth={6} strokeLinecap="round" className="stroke-sprout-bright" />
            <g ref={handle} role="slider" tabIndex={0} aria-label={t('landing.demoSlider')} aria-valuemin={0} aria-valuemax={150} aria-valuenow={now} aria-valuetext={`${now}°`} onKeyDown={keys}
              className="pointer-events-auto cursor-grab outline-none [&:focus-visible>circle:first-child]:opacity-100 [&:focus-visible>circle:first-child]:stroke-sprout-bright">
              <circle r={22} strokeWidth={3} className="fill-paper stroke-transparent" opacity={0.16} />
              <circle r={8} className="fill-sprout-bright" />
            </g>
          </svg>
        </Moti3D>
      </div>
      <figcaption className="mx-auto flex max-w-[28rem] flex-wrap items-end justify-between gap-x-8 gap-y-3 border-t border-night-line pt-4">
        <div>
          <motion.p aria-hidden className="numeric text-5xl font-bold">{reading}</motion.p>
          <p className="text-night-ink" aria-live="polite">{guidance}</p>
        </div>
        <div className="text-right">
          <p className="numeric text-3xl font-bold">{t('landing.demoCount', { count, target: DEMO.repetitions })}</p>
          <p className="text-sm text-night-ink">{t('landing.demoCountLabel')}</p>
        </div>
        <p className="w-full text-sm text-night-ink">{t(taken ? 'landing.demoSample' : 'landing.demoHint')}</p>
      </figcaption>
    </figure>
  )
}
