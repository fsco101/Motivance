import { FilmStripIcon, PlayIcon, TrashIcon, UploadSimpleIcon } from '@phosphor-icons/react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/Button'
import { ConfirmDialog, Dialog } from '@/components/Dialog'
import { Notice } from '@/components/Display'
import type { CatalogueExercise } from '@/data/catalogue'
import type { DemoVideo } from '@/data/demoVideos'
import { demoRefusalKey } from './plan'

export type DemoActions = {
  /** Prepares and uploads a chosen file, reporting progress from 0 to 1 for each step. */
  upload: (exercise: CatalogueExercise, file: File, progress: (step: 'preparing' | 'uploading', share: number) => void) => Promise<void>
  remove: (exercise: CatalogueExercise) => Promise<void>
  link: (video: DemoVideo) => Promise<string>
}

/** The therapist's own demonstration video for one exercise (#178): add one, or watch, replace or remove it. */
export function DemoVideoCell({ exercise, video, actions }: { exercise: CatalogueExercise; video: DemoVideo | undefined; actions: DemoActions }) {
  const { t } = useTranslation()
  const [uploading, setUploading] = useState(false)
  const [watching, setWatching] = useState(false)
  const [removing, setRemoving] = useState(false)
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {video ? (
        <>
          <Button variant="quiet" size="sm" leading={<PlayIcon aria-hidden />} onClick={() => setWatching(true)} aria-label={t('demo.watchNamed', { name: exercise.name })}>{t('demo.watch')}</Button>
          <Button variant="quiet" size="sm" leading={<UploadSimpleIcon aria-hidden />} onClick={() => setUploading(true)} aria-label={t('demo.replaceNamed', { name: exercise.name })}>{t('demo.replace')}</Button>
          <Button variant="quiet" size="sm" leading={<TrashIcon aria-hidden />} onClick={() => setRemoving(true)} aria-label={t('demo.removeNamed', { name: exercise.name })}>{t('demo.remove')}</Button>
        </>
      ) : (
        <Button variant="secondary" size="sm" leading={<FilmStripIcon aria-hidden />} onClick={() => setUploading(true)} aria-label={t('demo.addNamed', { name: exercise.name })}>{t('demo.add')}</Button>
      )}
      <UploadDialog exercise={exercise} open={uploading} onOpenChange={setUploading} replacing={Boolean(video)} upload={actions.upload} />
      {video && <WatchDialog exercise={exercise} video={video} open={watching} onOpenChange={setWatching} link={actions.link} />}
      <ConfirmDialog open={removing} onOpenChange={setRemoving} destructive title={t('demo.removeTitle', { name: exercise.name })} message={t('demo.removeDetail')}
        confirmLabel={t('demo.remove')} onConfirm={() => void actions.remove(exercise)} />
    </div>
  )
}

type Step = { kind: 'choose' } | { kind: 'working'; step: 'preparing' | 'uploading'; share: number } | { kind: 'failed'; key: string }

function UploadDialog({ exercise, open, onOpenChange, replacing, upload }: { exercise: CatalogueExercise; open: boolean; onOpenChange: (open: boolean) => void; replacing: boolean; upload: DemoActions['upload'] }) {
  const { t } = useTranslation()
  const input = useId()
  const [step, setStep] = useState<Step>({ kind: 'choose' })
  const [file, setFile] = useState<File | null>(null)
  const busy = step.kind === 'working'
  const send = async (chosen: File) => {
    setStep({ kind: 'working', step: 'preparing', share: 0 })
    try {
      await upload(exercise, chosen, (at, share) => setStep({ kind: 'working', step: at, share }))
      setFile(null); setStep({ kind: 'choose' }); onOpenChange(false)
    } catch (error) {
      setStep({ kind: 'failed', key: demoRefusalKey(error) })
    }
  }
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) { onOpenChange(next); if (!next) { setStep({ kind: 'choose' }); setFile(null) } } }}
      title={t(replacing ? 'demo.replaceTitle' : 'demo.addTitle', { name: exercise.name })} description={t('demo.limits')}>
      <div className="flex flex-col gap-4">
        {/* Who sees it, said before anything is sent. */}
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          {[1, 2, 3].map((n) => <li key={n}>{t(`demo.notice${n}`)}</li>)}
        </ul>
        <label htmlFor={input} className="font-semibold">{t('demo.choose')}</label>
        <input id={input} type="file" accept="video/*" disabled={busy} className="text-sm"
          onChange={(event) => { setFile(event.target.files?.[0] ?? null); if (step.kind === 'failed') setStep({ kind: 'choose' }) }} />
        {step.kind === 'working' && (
          <div className="flex flex-col gap-1.5">
            <p role="status" className="text-sm">{t(step.step === 'preparing' ? 'demo.preparing' : 'demo.uploading', { percent: Math.round(step.share * 100) })}</p>
            <div role="progressbar" aria-label={t(step.step === 'preparing' ? 'demo.preparingLabel' : 'demo.uploadingLabel')} aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={Math.round(step.share * 100)} className="h-1.5 w-full overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-lagoon" style={{ width: `${step.share * 100}%` }} />
            </div>
          </div>
        )}
        {step.kind === 'failed' && <Notice>{t(step.key)}</Notice>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" disabled={busy} onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button busy={busy} disabled={!file} onClick={() => { if (file) void send(file) }}>{t(step.kind === 'failed' ? 'demo.tryAgain' : 'demo.upload')}</Button>
        </div>
      </div>
    </Dialog>
  )
}

function WatchDialog({ exercise, video, open, onOpenChange, link }: { exercise: CatalogueExercise; video: DemoVideo; open: boolean; onOpenChange: (open: boolean) => void; link: DemoActions['link'] }) {
  const { t } = useTranslation()
  const [address, setAddress] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!open) return
    let current = true
    link(video).then((url) => { if (current) setAddress(url) }, () => { if (current) setFailed(true) })
    return () => { current = false }
  }, [open, video, link])
  return (
    <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) { setAddress(null); setFailed(false) } }} title={t('demo.watchTitle', { name: exercise.name })} wide>
      {failed ? <Notice>{t('demo.errorFailed')}</Notice>
        : address ? <video src={address} controls playsInline className="max-h-[70vh] w-full rounded-control bg-ink" aria-label={t('demo.watchTitle', { name: exercise.name })} />
          : <p role="status" className="text-sm text-slate">{t('common.loading')}</p>}
    </Dialog>
  )
}
