import { PaperPlaneRightIcon, XIcon } from '@phosphor-icons/react'
import { AnimatePresence, m as motion } from 'motion/react'
import { Dialog } from 'radix-ui'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ButtonLink, IconButton } from '@/components/Button'
import { MotiHead } from '@/components/MotiHead'
import { cn } from '@/lib/cn'
import { duration, ease, spring } from '@/motion/tokens'
import { ask, placeAt, placeOf, relatedTo, suggestions, type GuideRole, type Reply, type Topic } from './match'

/** One question and its answer. A tapped question keeps its topic, so it follows a change of language. */
export type Turn = { id: number; asked: string | Topic; reply: Reply }

type Props = {
  role: GuideRole; base: string; /** The page under the workspace, which decides what is suggested first. */ path: string; phone: boolean
  open: boolean; onOpenChange: (open: boolean) => void; turns: Turn[]; onTurns: (turns: Turn[]) => void; onReturnFocus: () => void
}

function Questions({ title, topics, onAsk }: { title: string; topics: Topic[]; onAsk: (topic: Topic) => void }) {
  const { i18n } = useTranslation()
  const language = i18n.language === 'fil' ? 'fil' : 'en'
  if (topics.length === 0) return null
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-slate">{title}</p>
      <ul className="flex flex-col items-start gap-1.5">
        {topics.map((topic) => (
          <li key={topic.id}>
            <button type="button" onClick={() => onAsk(topic)} className="min-h-9 rounded-control border border-line-strong bg-paper px-3 py-1.5 text-left text-sm font-semibold text-lagoon-deep transition-colors transition-quick hover:border-lagoon hover:bg-mist max-tablet:min-h-11">
              {topic.title[language]}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Answer({ role, base, reply, onOpenPage }: { role: GuideRole; base: string; reply: Reply; onOpenPage: () => void }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language === 'fil' ? 'fil' : 'en'
  const steps = reply.kind === 'topic' ? reply.topic.steps[language]
    : [t(reply.kind === 'health' ? (role === 'patient' ? 'moti.healthPatient' : 'moti.healthStaff') : reply.kind === 'greeting' ? 'moti.greeting' : reply.kind === 'thanks' ? 'moti.thanks' : 'moti.none')]
  const place = placeOf(role, reply.kind === 'topic' ? reply.topic.place : reply.kind === 'health' && role === 'patient' ? 'messages' : null)
  return (
    <div className={cn('max-w-[92%] rounded-card rounded-tl-sm px-3.5 py-3 text-sm', reply.kind === 'health' ? 'bg-amber-soft text-amber-ink' : 'bg-tide')}>
      {steps.length === 1 ? <p>{steps[0]}</p> : (
        <ol className="flex list-decimal flex-col gap-1.5 pl-4.5 marker:font-bold marker:text-lagoon-deep">{steps.map((step) => <li key={step}>{step}</li>)}</ol>
      )}
      {place?.web != null && (
        <div className="mt-3" onClick={onOpenPage}>
          <ButtonLink to={place.web ? `${base}/${place.web}` : base} size="sm" className="max-tablet:min-h-11">{t('moti.open', { place: place[language] })}</ButtonLink>
        </div>
      )}
    </div>
  )
}

/**
 * The chat with Moti. On a computer it is a panel in the lower right that leaves the page in use, with its title and main action
 * clear. On a phone it is a sheet. Everything here happens on this device: nothing typed is kept or sent.
 */
export function GuidePanel({ role, base, path, phone, open, onOpenChange, turns, onTurns, onReturnFocus }: Props) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const latest = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const leaving = useRef(false)

  const answer = (asked: string | Topic, reply: Reply) => onTurns([...turns, { id: turns.length, asked, reply }])
  const askTopic = (topic: Topic) => answer(topic, { kind: 'topic', topic, related: relatedTo(role, topic) })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const question = draft.trim()
    if (!question) return
    setDraft('')
    answer(question, ask(role, question))
  }
  // The newest question goes to the top of the chat, so a long answer is read from its beginning.
  useEffect(() => {
    if (open && latest.current && log.current) log.current.scrollTop = latest.current.offsetTop - 12
  }, [turns.length, open])

  const onOpenPage = () => { if (phone) { leaving.current = true; onOpenChange(false) } }
  const last = turns[turns.length - 1]
  const shown = suggestions(role, placeAt(role, path)?.id ?? null)

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal={phone}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            {phone && <Dialog.Overlay asChild forceMount><motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.standard, ease: ease.out }} className="fixed inset-0 z-40 bg-night/55" /></Dialog.Overlay>}
            <Dialog.Content asChild forceMount aria-describedby={undefined}
              onInteractOutside={(event) => { if (!phone) event.preventDefault() }}
              // A phone's keyboard would hide the suggestions, so there the heading takes the focus.
              onOpenAutoFocus={(event) => { event.preventDefault(); (phone ? heading : input).current?.focus() }}
              onCloseAutoFocus={(event) => {
                event.preventDefault()
                if (leaving.current) document.getElementById('main')?.focus()
                else onReturnFocus()
                leaving.current = false
              }}>
              <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={spring.layout}
                className={cn('fixed flex flex-col overflow-hidden border border-line bg-paper shadow-float',
                  phone ? 'inset-x-0 bottom-0 z-50 h-[min(85dvh,44rem)] rounded-t-stage pb-[env(safe-area-inset-bottom)]' : 'bottom-4 right-4 z-35 h-[min(34rem,calc(100dvh-9rem))] w-96 rounded-stage')}>
                <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-2.5">
                  <MotiHead className="size-10 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <Dialog.Title ref={heading} tabIndex={-1} className="text-lg font-bold outline-none">Moti</Dialog.Title>
                    <p className="text-xs text-slate">{t('moti.about')}</p>
                  </div>
                  <Dialog.Close asChild><IconButton label={t('common.close')} className="max-tablet:size-11"><XIcon aria-hidden /></IconButton></Dialog.Close>
                </div>
                <div ref={log} role="log" aria-label={t('moti.conversation')} tabIndex={0} className="relative flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 -outline-offset-2">
                  <p className="max-w-[92%] shrink-0 self-start rounded-card rounded-tl-sm bg-tide px-3.5 py-3 text-sm">{t('moti.hello')}</p>
                  {!last && <Questions title={t('moti.suggested')} topics={shown} onAsk={askTopic} />}
                  {turns.map((turn) => (
                    <div key={turn.id} ref={turn === last ? latest : undefined} className={cn('flex shrink-0 flex-col gap-3', turn === last && 'min-h-full')}>
                      <Asked asked={turn.asked} />
                      <Answer role={role} base={base} reply={turn.reply} onOpenPage={onOpenPage} />
                      {turn === last && <Questions title={t('moti.suggested')} topics={'related' in turn.reply ? turn.reply.related : turn.reply.kind === 'health' ? [] : shown} onAsk={askTopic} />}
                    </div>
                  ))}
                </div>
                <form onSubmit={submit} className="shrink-0 border-t border-line px-4 pb-2.5 pt-3">
                  <div className="flex items-center gap-2">
                    <input ref={input} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={200} aria-label={t('moti.question')} placeholder={t('moti.placeholder')} autoComplete="off" enterKeyHint="send"
                      className="min-h-11 min-w-0 flex-1 rounded-control border border-line-strong bg-paper px-3 text-base placeholder:text-slate tablet:text-sm" />
                    <IconButton type="submit" label={t('moti.send')} className="size-11 shrink-0 bg-lagoon text-paper hover:bg-lagoon-deep"><PaperPlaneRightIcon weight="fill" aria-hidden /></IconButton>
                  </div>
                  <p className="mt-2 text-xs text-slate">{t(role === 'patient' ? 'moti.notePatient' : 'moti.note')}</p>
                </form>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}

function Asked({ asked }: { asked: string | Topic }) {
  const { t, i18n } = useTranslation()
  return (
    <p className="max-w-[85%] self-end rounded-card rounded-tr-sm bg-lagoon-deep px-3.5 py-2 text-sm text-paper [overflow-wrap:anywhere]">
      <span className="sr-only">{t('moti.youAsked')} </span>{typeof asked === 'string' ? asked : asked.title[i18n.language === 'fil' ? 'fil' : 'en']}
    </p>
  )
}
