import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect } from 'react'

gsap.registerPlugin(useGSAP, ScrollTrigger)

export { gsap, ScrollTrigger, useGSAP }

/** The two questions every landing animation asks: may it move, and is there room for a pinned scene. */
export const MEDIA = { motion: '(prefers-reduced-motion: no-preference)', desk: '(min-width: 64rem)' } as const

/**
 * Smooth wheel scrolling for the landing page only, driven by GSAP's clock so pinned scenes and the scroll never disagree.
 * Touch keeps the phone's own scrolling, section links glide to their place, and reduced motion keeps the browser's scroll.
 */
export function useSmoothScroll() {
  useEffect(() => {
    if (!window.matchMedia(MEDIA.motion).matches) return
    const lenis = new Lenis({ anchors: { offset: -24 }, autoRaf: false })
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (seconds: number) => lenis.raf(seconds * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    // Fonts change line lengths, and every pinned scene measures from them.
    void document.fonts?.ready.then(() => ScrollTrigger.refresh())
    return () => {
      gsap.ticker.remove(tick)
      gsap.ticker.lagSmoothing(500, 33)
      lenis.destroy()
    }
  }, [])
}
