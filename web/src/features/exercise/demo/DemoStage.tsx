import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSignedIn } from '@/auth/AuthProvider'
import { supabase } from '@/data/client'
import { demoVideoLink, loadMyExerciseDemos, setDemoChoice, type ExerciseDemo } from '@/data/demoVideos'
import { toast } from '@/components/Toast'
import { cn } from '@/lib/cn'
import { GuideStage } from '../guide/ExerciseGuide'
import type { GuideFigure } from '../guide/outline'
import type { GuideMotion } from '../guide/rig'
import { demoSource, type DemoChoice } from './source'

const demosKey = (userId: string) => ['exercise-demos', userId] as const

/** The therapist's video for this prescription and the patient's choice, if the therapist made one (#180). */
export function useExerciseDemo(versionId: string) {
  const { t } = useTranslation()
  const { userId } = useSignedIn()
  const client = useQueryClient()
  const demos = useQuery({ queryKey: demosKey(userId), queryFn: () => loadMyExerciseDemos(supabase()), staleTime: 60_000 })
  const demo = demos.data?.get(versionId)
  const choose = useMutation({
    mutationFn: (source: DemoChoice) => setDemoChoice(supabase(), demo!.exerciseId, source),
    // Shown at once; the account catches up.
    onMutate: (source) => client.setQueryData(demosKey(userId), (old: Map<string, ExerciseDemo> | undefined) => {
      if (!old || !demo) return old
      const next = new Map(old); next.set(versionId, { ...demo, choice: source }); return next
    }),
    onError: () => { toast.show(t('demoSource.saveFailed'), 'error'); void client.invalidateQueries({ queryKey: demosKey(userId) }) },
  })
  return { demo, choose: (source: DemoChoice) => choose.mutate(source) }
}

/**
 * The exercise's demonstration (#180): the therapist's video or the animated guide, as the patient chose for this exercise, with the
 * choice beside it when there is a video. The video is muted at first, so it never talks over the voice-over, and loops like the
 * animation. If it cannot play, the animation takes its place with a line saying why, and the patient can still start.
 */
export function DemoStage({ demo, choose, motion, name, figure, dark = false, offer = true, className }: {
  demo: ExerciseDemo | undefined; choose: (source: DemoChoice) => void; motion: GuideMotion; name: string; figure: GuideFigure; dark?: boolean; offer?: boolean; className?: string
}) {
  const { t } = useTranslation()
  const link = useQuery({ queryKey: ['demo-link', demo?.video.id], enabled: Boolean(demo), queryFn: () => demoVideoLink(supabase(), demo!.video.mediaPath), staleTime: 240_000, retry: false })
  // A video that fails to play is not tried again on this page; the animation takes its place.
  const [broken, setBroken] = useState<string | null>(null)
  const playable = Boolean(demo) && !link.isError && broken !== demo?.video.id && (typeof navigator === 'undefined' || navigator.onLine)
  const source = demoSource({ hasVideo: Boolean(demo), choice: demo?.choice ?? null, playable })
  return (
    <div className="flex flex-col gap-2">
      {source.offer && offer && (
        <div role="radiogroup" aria-label={t('demoSource.label')} className="inline-flex w-fit rounded-control border border-line p-0.5">
          {(['video', 'animation'] as const).map((option) => {
            const on = (demo?.choice ?? 'video') === option
            return (
              <button key={option} type="button" role="radio" aria-checked={on} onClick={() => { if (!on) choose(option) }}
                className={cn('min-h-10 rounded-[8px] px-3 text-sm font-semibold', on ? 'bg-lagoon text-paper' : 'text-ink hover:bg-mist')}>
                {t(option === 'video' ? 'demoSource.video' : 'demoSource.animation')}
              </button>
            )
          })}
        </div>
      )}
      {source.shown === 'video' && link.data
        ? <video src={link.data} muted loop playsInline controls autoPlay aria-label={t('demoSource.videoLabel', { name })} onError={() => setBroken(demo?.video.id ?? null)}
            className={cn('w-full rounded-[16px] bg-ink object-contain', className)} />
        : <GuideStage motion={motion} name={name} figure={figure} dark={dark} className={className} />}
      {source.unavailable && <p role="status" className="text-sm text-slate">{t('demoSource.unavailable')}</p>}
    </div>
  )
}
