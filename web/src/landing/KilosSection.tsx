import { CheckIcon } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { Kilos, poseKilos } from './Kilos'
import { PEAK_BEND, REP_TIMELINE, REST_BEND, kilosStage, type KilosStage } from './kilosPose'
import { DEMO } from './movement'
import { MEDIA, ScrollTrigger, gsap, useGSAP } from './scroll'

const STEPS = [['kilosRest', 'kilosRestDetail'], ['kilosReach', 'kilosReachDetail'], ['kilosReturn', 'kilosReturnDetail']] as const
const STILL: KilosStage = { step: 2, counted: true }
const motionAllowed = () => typeof window.matchMedia !== 'function' || window.matchMedia(MEDIA.motion).matches

/**
 * Kilos walks through one repetition as the page scrolls: rest, reach the target, return, counted. On a large screen the scene
 * holds still while the scroll plays it; on a phone it plays as it passes. Under reduced motion it is one still picture, all
 * three steps at once. The counting rule is the app's own, on the landing demo's sample target.
 */
export function KilosSection() {
  const { t } = useTranslation()
  const root = useRef<HTMLElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const figure = useRef<SVGSVGElement>(null)
  const reading = useRef<HTMLParagraphElement>(null)
  const [stage, setStage] = useState<KilosStage>(() => (motionAllowed() ? { step: 0, counted: false } : STILL))
  const [moving, setMoving] = useState(motionAllowed)
  const shown = useRef(stage)

  useGSAP(() => {
    const media = gsap.matchMedia()
    media.add(MEDIA, (context) => {
      const { motion, desk } = context.conditions as Record<keyof typeof MEDIA, boolean>
      setMoving(motion)
      if (!motion) {
        poseKilos(figure.current, DEMO.high)
        if (reading.current) reading.current.textContent = `${DEMO.high}°`
        shown.current = STILL
        setStage(STILL)
        return
      }
      const arm = { bend: REST_BEND }
      poseKilos(figure.current, REST_BEND)
      if (reading.current) reading.current.textContent = `${REST_BEND}°`
      const { rest, rise, hold, lower, settle } = REP_TIMELINE
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: desk
          ? { trigger: scene.current, pin: true, start: 'top top', end: '+=180%', scrub: 0.6, anticipatePin: 1 }
          : { trigger: figure.current, start: 'top 80%', end: 'bottom 20%', scrub: 0.6 },
        onUpdate() {
          poseKilos(figure.current, arm.bend)
          if (reading.current) reading.current.textContent = `${Math.round(arm.bend)}°`
          const next = kilosStage(timeline.time(), arm.bend)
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

      // A blink now and then, only while Kilos is on screen.
      const blink = gsap.timeline({ repeat: -1, repeatDelay: 3.6, paused: true })
        .to(root.current!.querySelectorAll('[data-kilos="lid"]'), { attr: { height: 84 }, duration: 0.09, ease: 'power1.in' })
        .to(root.current!.querySelectorAll('[data-kilos="lid"]'), { attr: { height: 0 }, duration: 0.12, ease: 'power1.out' })
      ScrollTrigger.create({ trigger: root.current, start: 'top bottom', end: 'bottom top', onToggle: (self) => (self.isActive ? blink.play() : blink.pause()) })
      return () => blink.kill()
    })
  }, { scope: root })

  const count = stage.counted ? 1 : 0
  return (
    <section ref={root} id="kilos" aria-labelledby="kilos-title" className="scroll-mt-6 bg-paper">
      <div ref={scene} className="mx-auto grid max-w-[90rem] items-center gap-x-16 gap-y-8 px-5 py-16 tablet:px-10 desk:min-h-svh desk:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] desk:py-12">
        <div className="max-w-[34rem]">
          <h2 id="kilos-title" className="text-4xl font-bold tablet:text-5xl">{t('landing.kilosTitle')}</h2>
          <p className="mt-4 text-lg">{t('landing.kilosDetail')}</p>
          <p className="mt-3 text-lg text-slate">{t('landing.kilosRule')}</p>
          <ol className="mt-8 grid gap-1">
            {STEPS.map(([title, detail], index) => {
              const done = index < stage.step || (index === 2 && stage.counted)
              const current = index === stage.step && !done
              return (
                <li key={title} aria-current={current ? 'step' : undefined}
                  className={cn('grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 rounded-card px-3 py-3 transition-colors duration-300', current && 'bg-tide')}>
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
          {moving && <p className="mt-6 hidden font-semibold text-lagoon-deep desk:block">{t('landing.kilosScroll')}</p>}
        </div>

        <figure className="min-w-0">
          <Kilos ref={figure} arc bend={moving ? REST_BEND : DEMO.high} label={t('landing.kilosLabel')} className="mx-auto w-full max-w-[30rem]" />
          <figcaption aria-hidden className="mx-auto flex max-w-[30rem] items-end justify-between gap-6 border-t border-line pt-4">
            <div>
              {/* GSAP writes the angle here on every frame, so React leaves this text alone. */}
              <p ref={reading} className="numeric text-6xl font-bold text-lagoon-deep" />
              <p className="text-sm text-slate">{t('landing.kilosTarget', { low: DEMO.low, high: DEMO.high })}</p>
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
