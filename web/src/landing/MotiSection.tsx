import { CheckIcon } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { arcPath } from '@/motion/geometry'
import type { ArmOnScreen } from './motiStage'
import { Moti3D, type MotiHandle } from './Moti3D'
import { PEAK_BEND, REP_TIMELINE, REST_BEND, motiStage, type MotiStage } from './motiPose'
import { DEMO } from './movement'
import { MEDIA, gsap, useGSAP } from './scroll'

const STEPS = [['motiRest', 'motiRestDetail'], ['motiReach', 'motiReachDetail'], ['motiReturn', 'motiReturnDetail']] as const
const STILL: MotiStage = { step: 2, counted: true }
/** Screen angle of a bend about the shoulder: the arm hangs at 90 degrees and turns outward and up as it rises. */
const screen = (bend: number) => 90 + bend
const motionAllowed = () => typeof window.matchMedia !== 'function' || window.matchMedia(MEDIA.motion).matches

/**
 * Moti walks through one repetition as the page scrolls: rest, reach the target, return, counted. On a large screen the scene
 * holds still while the scroll plays it; on a phone it plays as it passes. Under reduced motion it is one still picture, all
 * three steps at once. The counting rule is the app's own, on the landing demo's sample target.
 */
export function MotiSection() {
  const { t } = useTranslation()
  const root = useRef<HTMLElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const figure = useRef<HTMLDivElement>(null)
  const moti = useRef<MotiHandle>(null)
  const band = useRef<SVGPathElement>(null)
  const track = useRef<SVGPathElement>(null)
  const reading = useRef<HTMLParagraphElement>(null)
  const [stage, setStage] = useState<MotiStage>(() => (motionAllowed() ? { step: 0, counted: false } : STILL))
  const [moving, setMoving] = useState(motionAllowed)
  const shown = useRef(stage)

  /** The target band and the arc the arm has swept, laid over wherever the arm is drawn. */
  const measure = ({ shoulder, hand }: ArmOnScreen, bend: number) => {
    const radius = Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y) * 0.56
    band.current?.setAttribute('d', arcPath(shoulder.x, shoulder.y, radius, screen(DEMO.low), screen(DEMO.high)))
    track.current?.setAttribute('d', arcPath(shoulder.x, shoulder.y, radius, screen(0), screen(Math.max(bend, 0.01))))
  }

  useGSAP(() => {
    const media = gsap.matchMedia()
    media.add(MEDIA, (context) => {
      const { motion, desk } = context.conditions as Record<keyof typeof MEDIA, boolean>
      setMoving(motion)
      if (!motion) {
        moti.current?.setBend(DEMO.high)
        if (reading.current) reading.current.textContent = `${DEMO.high}°`
        shown.current = STILL
        setStage(STILL)
        return
      }
      const arm = { bend: REST_BEND }
      moti.current?.setBend(REST_BEND)
      if (reading.current) reading.current.textContent = `${REST_BEND}°`
      const { rest, rise, hold, lower, settle } = REP_TIMELINE
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: desk
          ? { trigger: scene.current, pin: true, start: 'top top', end: '+=180%', scrub: 0.6, anticipatePin: 1 }
          : { trigger: figure.current, start: 'top 80%', end: 'bottom 20%', scrub: 0.6 },
        onUpdate() {
          moti.current?.setBend(arm.bend)
          if (reading.current) reading.current.textContent = `${Math.round(arm.bend)}°`
          const next = motiStage(timeline.time(), arm.bend)
          if (next.step !== shown.current.step || next.counted !== shown.current.counted) {
            shown.current = next
            setStage(next)
          }
        },
      })
      timeline
        .to(arm, { bend: REST_BEND, duration: rest })
        .to(arm, { bend: PEAK_BEND, duration: rise, ease: 'sine.inOut' })
        .to(arm, { bend: PEAK_BEND, duration: hold })
        .to(arm, { bend: REST_BEND, duration: lower, ease: 'sine.inOut' })
        .to(arm, { bend: REST_BEND, duration: settle })

    })
  }, { scope: root })

  const count = stage.counted ? 1 : 0
  return (
    <section ref={root} id="moti" aria-labelledby="moti-title" className="scroll-mt-6 border-b border-line bg-mist">
      <div ref={scene} className="mx-auto grid max-w-[90rem] items-center gap-x-16 gap-y-8 px-5 py-16 tablet:px-10 desk:min-h-svh desk:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] desk:py-12">
        <div className="max-w-[34rem]">
          <h2 id="moti-title" className="text-4xl font-bold tablet:text-5xl">{t('landing.motiTitle')}</h2>
          <p className="mt-4 text-lg">{t('landing.motiDetail')}</p>
          <p className="mt-3 text-lg text-slate">{t('landing.motiRule')}</p>
          <ol className="mt-8 grid gap-1">
            {STEPS.map(([title, detail], index) => {
              const done = index < stage.step || (index === 2 && stage.counted)
              const current = index === stage.step && !done
              return (
                <li key={title} aria-current={current ? 'step' : undefined}
                  className={cn('grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 rounded-card px-3 py-3 transition-colors duration-300', current && 'bg-paper shadow-rest')}>
                  <span aria-hidden className={cn('numeric grid size-10 place-items-center rounded-full border-2 text-lg font-bold transition-colors duration-300',
                    done ? 'border-sprout bg-sprout text-paper' : current ? 'border-lagoon bg-lagoon text-paper' : 'border-line-strong text-slate')}>
                    {done ? <CheckIcon weight="bold" /> : index + 1}
                  </span>
                  <div>
                    <h3 className={cn('text-xl font-bold transition-colors duration-300', !current && !done && 'text-slate')}>{t(`landing.${title}`, { degrees: index === 1 ? DEMO.high : DEMO.low })}</h3>
                    <p className="mt-0.5 text-slate">{t(`landing.${detail}`, { low: DEMO.low, high: DEMO.high })}</p>
                  </div>
                </li>
              )
            })}
          </ol>
          {moving && <p className="mt-6 hidden font-semibold text-lagoon-deep desk:block">{t('landing.motiScroll')}</p>}
        </div>

        <figure className="min-w-0">
          <div ref={figure}>
            <Moti3D ref={moti} bend={moving ? REST_BEND : DEMO.high} alive={moving} label={t('landing.motiLabel')} onArm={measure} className="mx-auto w-full max-w-[30rem]">
              <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <path ref={band} fill="none" strokeWidth={14} className="stroke-lagoon" opacity={0.16} />
                <path ref={track} fill="none" strokeWidth={6} strokeLinecap="round" className="stroke-lagoon" />
              </svg>
            </Moti3D>
          </div>
          <figcaption aria-hidden className="mx-auto flex max-w-[30rem] items-end justify-between gap-6 border-t border-line pt-4">
            <div>
              {/* GSAP writes the angle here on every frame, so React leaves this text alone. */}
              <p ref={reading} className="numeric text-6xl font-bold text-lagoon-deep" />
              <p className="text-sm text-slate">{t('landing.motiTarget', { low: DEMO.low, high: DEMO.high })}</p>
            </div>
            <div className="text-right">
              <p className={cn('numeric text-4xl font-bold transition-colors duration-300', stage.counted && 'text-sprout')}>{count}</p>
              <p className="text-sm text-slate">{t('landing.demoCountLabel')}</p>
            </div>
          </figcaption>
        </figure>
      </div>
    </section>
  )
}
