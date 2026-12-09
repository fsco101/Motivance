import { PauseIcon, PlayIcon } from '@phosphor-icons/react'
import { useAnimationFrame } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useStill } from '@/motion/useStill'
import { backdropShapes, guideRangeShapes, guideShapes, ON_DARK, ON_LIGHT, type GuideShape } from './draw'
import type { GuideFigure } from './outline'
import { fallBackTo2d, frameWatch, guideRenderer, onFallBack, type GuideRenderer } from './renderer'
import { motionAngleAt, type GuideMotion } from './rig'

/** One full repetition, slow enough to follow (REPETITION_MS on Android). */
const REPETITION_MS = 4200
/** Where a still guide rests: the target, so the patient sees where to go. */
const STILL_AT = 0.5

type Guide3d = typeof import('./guide3d')
/** three.js loads once, the first time a guide asks for it, and not at all where 3D is off. */
let loading: Promise<Guide3d> | null = null
const load3d = () => (loading ??= import('./guide3d'))

function useSize() {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 240, height: 240 })
  useEffect(() => {
    const element = box.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { box, ...size }
}

/** Whether the guide is on screen, so a guide scrolled out of view stops drawing. */
function useOnScreen(box: RefObject<HTMLDivElement | null>) {
  const visible = useRef(true)
  useEffect(() => {
    const element = box.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => { visible.current = entry!.isIntersecting })
    observer.observe(element)
    return () => observer.disconnect()
  }, [box])
  return visible
}

/**
 * 3D where the device can draw it smoothly, once the chosen model has arrived; the flat drawing while it loads, where 3D cannot
 * run, or once it falls behind. A model that cannot be fetched also leaves the flat drawing.
 */
function useRenderer(figure: GuideFigure) {
  const [renderer, setRenderer] = useState<GuideRenderer>(guideRenderer)
  const [ready, setReady] = useState<{ module: Guide3d; figure: GuideFigure } | null>(null)
  useEffect(() => onFallBack(() => setRenderer('2d')), [])
  useEffect(() => {
    if (renderer !== '3d') return
    let cancelled = false
    load3d().then(async (module) => { await module.prepareGuide3d(figure); if (!cancelled) setReady({ module, figure }) }).catch(() => fallBackTo2d())
    return () => { cancelled = true }
  }, [renderer, figure])
  return renderer === '3d' && ready?.figure === figure ? ready.module : null
}

function Shape({ shape }: { shape: GuideShape }) {
  if (shape.kind === 'ellipse') return <ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} style={{ fill: shape.fill }} />
  return (
    <path d={shape.d} style={{ fill: shape.fill ?? 'none', stroke: shape.stroke ?? 'none' }} strokeWidth={shape.width}
      strokeDasharray={shape.dash} strokeLinecap={shape.cap} strokeLinejoin="round" />
  )
}
function Layer({ shapes, width, height }: { shapes: GuideShape[]; width: number; height: number }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 size-full">
      {shapes.map((shape, index) => <Shape key={index} shape={shape} />)}
    </svg>
  )
}

/**
 * The model person demonstrating one exercise on repeat, through its prescribed range (ExerciseGuide on Android). It is drawn in
 * 3D where the device can keep up, and otherwise as the flat drawing; both put every joint in the same place (#191). The pause
 * button stops it, because moving content must be possible to stop. When the patient prefers reduced motion, or for a `still`
 * preview, it holds the target position and has no button. A `decorative` guide sits inside something that already names it.
 */
export function ExerciseGuide({ motion, name, figure = 'male', dark = false, className = '', still = false, range = true, decorative = false }: {
  motion: GuideMotion; name: string; figure?: GuideFigure; dark?: boolean; className?: string; still?: boolean; range?: boolean; decorative?: boolean
}) {
  const { t } = useTranslation()
  const reduced = useStill() || still
  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState(STILL_AT)
  const origin = useRef<number | null>(null)
  const moving = playing && !reduced
  const { box, width, height } = useSize()
  const onScreen = useOnScreen(box)
  const three = useRenderer(figure)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [watch] = useState(frameWatch)
  useAnimationFrame((now) => {
    if (!moving || !onScreen.current) { origin.current = null; watch.reset(); return }
    // Resuming carries on from where it was held.
    origin.current ??= now - time * REPETITION_MS
    setTime(((now - origin.current) / REPETITION_MS) % 1)
    if (three && watch.tick(now)) fallBackTo2d()
  })
  const shown = reduced ? STILL_AT : time
  const angle = motionAngleAt(motion, shown)
  const outfit = dark ? ON_DARK : ON_LIGHT
  const shapes = useMemo(() => three ? null : guideShapes(motion, angle, outfit, width, height, range, figure), [three, motion, angle, outfit, width, height, range, figure])
  const backdrop = useMemo(() => three ? backdropShapes(motion, angle, outfit, width, height) : [], [three, motion, angle, outfit, width, height])
  const sweep = useMemo(() => three && range ? guideRangeShapes(motion, angle, outfit, width, height) : [], [three, range, motion, angle, outfit, width, height])
  // Drawn before the browser paints, so the 3D body and the range arc over it move together.
  useLayoutEffect(() => {
    if (three && canvas.current) three.drawGuide3d(canvas.current, motion, angle, figure, dark, width, height)
  }, [three, motion, angle, figure, dark, width, height])
  const description = t('guide.description', { name, low: Math.trunc(motion.low), high: Math.trunc(motion.high) })
  return (
    <div ref={box} className={`relative ${className}`}>
      <div role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : description} aria-hidden={decorative || undefined}
        data-figure={figure} data-renderer={three ? '3d' : '2d'} className="absolute inset-0">
        {three ? (
          <>
            <Layer shapes={backdrop} width={width} height={height} />
            <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
            <Layer shapes={sweep} width={width} height={height} />
          </>
        ) : <Layer shapes={shapes!} width={width} height={height} />}
      </div>
      {!reduced && (
        <button type="button" onClick={() => setPlaying((on) => !on)} aria-label={t(playing ? 'guide.pause' : 'guide.play')}
          className={`absolute right-2 bottom-2 grid size-11 place-items-center rounded-full ${dark ? 'bg-night-panel/85 text-paper' : 'bg-paper/85 text-ink'}`}>
          {playing ? <PauseIcon aria-hidden weight="fill" className="size-4" /> : <PlayIcon aria-hidden weight="fill" className="size-4" />}
        </button>
      )}
    </div>
  )
}

/** The guide on its own stage, for a card or a page (GuideStage on Android). */
export function GuideStage({ motion, name, figure, dark = false, className = 'h-56' }: { motion: GuideMotion; name: string; figure?: GuideFigure; dark?: boolean; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-[16px] ${dark ? 'bg-night-panel' : 'bg-tide'} ${className}`}>
      <ExerciseGuide motion={motion} name={name} figure={figure} dark={dark} className="size-full" />
    </div>
  )
}
