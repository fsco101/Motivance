import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Panel } from '@/components/Display'
import { cn } from '@/lib/cn'
import { createRules } from '@/features/exercise/assessment'
import { ExerciseGuide } from '@/features/exercise/guide/ExerciseGuide'
import type { GuideFigure } from '@/features/exercise/guide/outline'
import { guideMotionFor } from '@/features/exercise/guide/rig'
import { Loadable, SkeletonLines, type Load } from '@/features/shared'

const FIGURE_CHOICES: GuideFigure[] = ['male', 'female']

/** A still of one model at the target of an arm raise, which shows the whole person from the front, in 3D where the device allows. */
function FigurePreview({ figure }: { figure: GuideFigure }) {
  const motion = useMemo(() => guideMotionFor(createRules({ kind: 'SHOULDER_ABDUCTION' })), [])
  return (
    <div className="size-24 shrink-0 overflow-hidden rounded-control bg-tide">
      <ExerciseGuide motion={motion} name="" figure={figure} still range={false} decorative className="size-full" />
    </div>
  )
}

/**
 * The patient's choice of demonstration model (#179), the same on the phone. It is their default for every exercise; only the
 * model's look changes, never what it demonstrates. Until they choose, the original drawing, the male model, is shown.
 */
export function GuideFigurePanel({ load, onChange }: { load: Load<GuideFigure | null>; onChange: (figure: GuideFigure) => Promise<void> }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  // Shows the choice at once, then whatever the server holds once it answers.
  const [chosen, setChosen] = useState<GuideFigure | null>(null)
  const change = async (figure: GuideFigure) => { setChosen(figure); setBusy(true); try { await onChange(figure) } finally { setBusy(false); setChosen(null) } }
  return (
    <Panel title={t('guideFigure.title')} description={t('guideFigure.detail')}>
      <Loadable load={load} skeleton={<SkeletonLines rows={2} />}>
        {(stored) => { const current = chosen ?? stored ?? 'male'; return (
          <fieldset disabled={busy}>
            <legend className="sr-only">{t('guideFigure.title')}</legend>
            <div className="grid gap-3 tablet:grid-cols-2">
              {FIGURE_CHOICES.map((figure) => (
                <label key={figure} className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3 py-2',
                  current === figure ? 'border-lagoon bg-mist' : 'border-line')}>
                  <input type="radio" name="guide-figure" className="size-5 shrink-0 accent-lagoon" value={figure} checked={current === figure} onChange={() => void change(figure)} />
                  <FigurePreview figure={figure} />
                  <span className="font-semibold">{t(`guideFigure.${figure}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) }}
      </Loadable>
    </Panel>
  )
}
