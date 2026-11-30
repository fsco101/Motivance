import { ChatCircleIcon, WarningIcon } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, ButtonLink } from '@/components/Button'
import { Panel } from '@/components/Display'
import { loadChatConsent, loadConversations } from '@/data/chat'
import { supabase } from '@/data/client'
import { proceed, SAFETY_ITEMS, type SafetyItem } from './safety'

/** The conversation with the patient's therapist, when the patient has turned messages on; otherwise null and the option is not shown. */
function useTherapistConversation() {
  const consent = useQuery({ queryKey: ['chat', 'consent'], queryFn: () => loadChatConsent(supabase()) })
  const conversations = useQuery({ queryKey: ['chat', 'conversations'], queryFn: () => loadConversations(supabase()) })
  if (!consent.data?.granted) return null
  return conversations.data?.find((conversation) => conversation.side === 'patient' && conversation.open) ?? null
}

/**
 * "Before you start" (#181), between the exercise's setup and the camera (BeforeYouStart on Android). Continue with everything
 * checked starts; with anything unchecked it warns, recommending rest or contacting the therapist, and the patient may still
 * continue (the owner's starting point).
 */
export function BeforeYouStart({ base, onReady, onBack }: { base: string; onReady: () => void; onBack: () => void }) {
  const { t } = useTranslation()
  const [checked, setChecked] = useState<ReadonlySet<SafetyItem>>(new Set())
  const [warned, setWarned] = useState(false)
  const conversation = useTherapistConversation()
  const result = proceed(checked)
  const toggle = (item: SafetyItem, on: boolean) => setChecked((current) => {
    const next = new Set(current)
    if (on) next.add(item); else next.delete(item)
    return next
  })
  return (
    <div className="mx-auto grid w-full max-w-[40rem] gap-4">
      <Panel title={t('safety.title')} description={t('safety.subtitle')}>
        <fieldset>
          <legend className="sr-only">{t('safety.title')}</legend>
          <div className="grid gap-1">
            {SAFETY_ITEMS.map((item) => (
              <label key={item} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-2 hover:bg-mist">
                <input type="checkbox" className="size-5 shrink-0 accent-lagoon" checked={checked.has(item)} onChange={(event) => toggle(item, event.target.checked)} />
                <span>{t(`safety.items.${item}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </Panel>
      {warned && result.step === 'warn' ? (
        <section role="alert" aria-labelledby="safety-warning" className="grid gap-3 rounded-card border border-alarm/40 bg-alarm-soft p-5 text-ink">
          <h2 id="safety-warning" className="flex items-center gap-2 text-base font-bold"><WarningIcon weight="fill" aria-hidden className="text-xl text-alarm" />{t('safety.warningTitle')}</h2>
          <p>{t('safety.warningDetail')}</p>
          <div>
            <p className="text-sm font-semibold">{t('safety.unchecked')}</p>
            <ul className="list-disc ps-5 text-sm">{result.unchecked.map((item) => <li key={item}>{t(`safety.items.${item}`)}</li>)}</ul>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" onClick={onBack}>{t('safety.rest')}</Button>
            {conversation && <ButtonLink to={`${base}/messages/${conversation.id}`} variant="secondary" size="lg" leading={<ChatCircleIcon aria-hidden />}>{t('safety.message')}</ButtonLink>}
            <Button variant="quiet" onClick={onReady}>{t('safety.continueAnyway')}</Button>
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={() => { if (result.step === 'start') onReady(); else setWarned(true) }}>{t('safety.continue')}</Button>
        </div>
      )}
    </div>
  )
}
