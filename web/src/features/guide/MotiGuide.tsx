import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { MotiHead } from '@/components/MotiHead'
import { cn } from '@/lib/cn'
import { useTabletWindow } from '@/lib/useMedia'
import type { Turn } from './GuidePanel'
import type { GuideRole } from './match'

// The answers and the chat load when someone first asks, so nobody else downloads them.
const GuidePanel = lazy(async () => ({ default: (await import('./GuidePanel')).GuidePanel }))

/** On a phone the button would cover what these pages are for: a conversation's Send, a form's last step, the camera. */
const COVERED = /^(messages\/.+|book|bookings\/.+|patients\/.+\/assign|exercises\/.+|camera-check)$/
export const coversPage = (path: string) => COVERED.test(path)

/** True after scrolling down, until scrolling up again: the button steps aside while someone reads on. */
function useScrolledAway(path: string) {
  // Kept with the page it happened on, so every new page starts with the button in place.
  const [awayOn, setAwayOn] = useState<string | null>(null)
  useEffect(() => {
    let last = window.scrollY
    const scrolled = () => {
      const now = Math.max(0, window.scrollY)
      if (Math.abs(now - last) < 8) return
      setAwayOn(now > last && now > 24 ? path : null)
      last = now
    }
    window.addEventListener('scroll', scrolled, { passive: true })
    return () => window.removeEventListener('scroll', scrolled)
  }, [path])
  return awayOn === path
}

/**
 * Moti's guide: one button and the chat it opens. From tablet width the button sits in the header with the other icons. On a
 * phone, where the header is full, it floats above the bottom bar. What was asked lives here in memory, for this workspace and
 * this visit only. `away` is exercise mode, when the whole frame steps aside.
 */
export function MotiGuide({ role, base, away }: { role: GuideRole; base: string; away: boolean }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const path = pathname.slice(base.length).replace(/^\/|\/$/g, '')
  const tablet = useTabletWindow()
  const scrolledAway = useScrolledAway(pathname)
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [turns, setTurns] = useState<Turn[]>([])
  const button = useRef<HTMLButtonElement>(null)
  if (away && open) setOpen(false)
  const toggle = () => { setLoaded(true); setOpen(!open) }
  const returnFocus = useCallback(() => button.current?.focus(), [])
  const named = { ref: button, type: 'button', onClick: toggle, 'aria-label': t('moti.ask'), 'aria-haspopup': 'dialog', 'aria-expanded': open } as const
  return (
    <>
      {tablet && (
        <button {...named} title={t('moti.ask')} className={cn('grid size-11 shrink-0 place-items-center rounded-control transition-colors transition-quick hover:bg-mist', open && 'bg-tide')}>
          <MotiHead className="size-7.5" />
        </button>
      )}
      {!tablet && !away && !coversPage(path) && createPortal(
        <button {...named} data-away={scrolledAway || undefined} className={cn(
          'fixed right-4 z-30 grid size-13 place-items-center rounded-full border border-line-strong bg-tide shadow-lift transition-[translate,opacity] transition-quick motion-reduce:transition-none',
          role === 'patient' ? 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))]' : 'bottom-4',
          // Still reachable by keyboard, which brings it back.
          scrolledAway && 'pointer-events-none translate-y-24 opacity-0 focus-visible:pointer-events-auto focus-visible:translate-y-0 focus-visible:opacity-100')}>
          <MotiHead className="size-9" />
        </button>, document.body)}
      {loaded && <Suspense><GuidePanel role={role} base={base} path={path} phone={!tablet} open={open} onOpenChange={setOpen} turns={turns} onTurns={setTurns} onReturnFocus={returnFocus} /></Suspense>}
    </>
  )
}
