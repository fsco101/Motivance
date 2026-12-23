import { CheckCircleIcon, InfoIcon, StarIcon } from '@phosphor-icons/react'
import { AnimatePresence, m as motion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/Button'
import { cn } from '@/lib/cn'
import { useStill } from '@/motion/useStill'
import { repetitionGuide } from '../assessment'
import { useDuration } from '../camera/CameraStage'
import type { SessionController, SessionState } from '../session/controller'
import { ChimePlayer } from './chime'
import { ClipSpeaker, WebClipOutput } from './clips'
import { chooseVoice, CuePlayer, GuidanceGate, readSound, SOUND_KEYS, writeSound, type CueUtterance, type Speaker } from './cues'
import { useBrowserVoices, useVoiceLanguage } from './useVoiceLanguage'
import { wordsIn } from './words'

/** How long a counted or missed result, or a cue shown as text, stays on screen. */
const RESULT_SHOWN_MS = 2500
/** Before the finish line is said, a moment for the saved session to reach today's list (Android waits as long). */
const FINISH_PAUSE_MS = 600
/** How long the celebration stays after the line, before the results. */
const FINISH_SHOWN_MS = 2900
/** The finish never waits longer than this for a slow save before going on. */
const SAVE_WAIT_MS = 6000

/** One for the whole app: browsers limit how many a page may open, and a clip heard once is ready for next time. */
let output: WebClipOutput | null = null

/** The recorded voice, with the browser's own behind it for text that has no recording; or the browser's alone without Web Audio. */
export function voiceSpeaker(): { speaker: Speaker | null; make: (text: string) => CueUtterance } {
  const device = browserSpeaker()
  if (!WebClipOutput.supported) return device
  output ??= new WebClipOutput()
  return { speaker: new ClipSpeaker(output, device.speaker, device.make), make: (text) => ({ text, lang: '', voice: null, onend: null, onerror: null }) }
}

function browserSpeaker(): { speaker: Speaker | null; make: (text: string) => CueUtterance } {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null
  return {
    speaker: synth as unknown as Speaker | null,
    make: (text) => new SpeechSynthesisUtterance(text) as unknown as CueUtterance,
  }
}

/**
 * The session's voice and sounds: the patient's two switches, the spoken cues and the finish tune. Results and set cues
 * come from the controller. With the voice off, or no voice in the browser, nothing is waited for between sides.
 */
export function useCoach(controller: SessionController, state: SessionState, exerciseName: string) {
  // The patient's voice-over language, which can differ from the page's (#177).
  const language = useVoiceLanguage()
  const [voice, setVoiceState] = useState(() => readSound(SOUND_KEYS.voice))
  const [finishSound, setFinishState] = useState(() => readSound(SOUND_KEYS.finish))
  // Browsers load their voices after the page, and can add or remove some later; a new language makes a new player.
  const voices = useBrowserVoices()
  const player = useMemo(() => { const { speaker, make } = voiceSpeaker(); return new CuePlayer(speaker, make, language, wordsIn) }, [language])
  const [chime] = useState(() => new ChimePlayer())
  const speaks = useMemo(() => WebClipOutput.supported || (voices.length > 0 && chooseVoice(language, voices) !== null), [language, voices])
  const [caption, setCaption] = useState<{ text: string; key: number } | null>(null)
  const settings = useRef({ voice, finishSound, exerciseName })
  useLayoutEffect(() => { settings.current = { voice, finishSound, exerciseName } })

  useEffect(() => { player.refresh() }, [player, voices])
  useEffect(() => { if (voice) player.prepare(exerciseName) }, [player, voice, exerciseName])
  useEffect(() => () => player.stop(), [player])
  useEffect(() => () => chime.release(), [chime])

  const show = useCallback((text: string) => { if (!player.heard) setCaption({ text, key: Date.now() }) }, [player])
  useEffect(() => {
    if (!caption) return
    const id = window.setTimeout(() => setCaption(null), RESULT_SHOWN_MS)
    return () => window.clearTimeout(id)
  }, [caption])

  const sequence = state.result?.sequence
  const seen = useRef(sequence)
  useEffect(() => {
    if (sequence === undefined || sequence === seen.current) return
    seen.current = sequence
    if (settings.current.voice && state.result) show(player.play(state.result.outcome))
  }, [sequence, state.result, player, show])

  useEffect(() => controller.onCue((cue) => {
    const { voice, finishSound, exerciseName } = settings.current
    const announced = cue.type === 'sideDone' ? () => controller.announced() : undefined
    // With the finish sound on, the celebration says the set is over instead.
    if (!voice || (cue.type === 'complete' && finishSound)) { announced?.(); return }
    const line = player.announce(cue, exerciseName, announced)
    if (cue.type !== 'count') show(line)
  }), [controller, player, show])

  // Positioning guidance is spoken once a problem has lasted a moment (#177); the screen already shows it in words.
  const [gate] = useState(() => new GuidanceGate())
  const quality = state.snapshot.quality
  useEffect(() => {
    const check = () => { const problem = gate.update(quality, performance.now()); if (problem && settings.current.voice) player.guide(problem) }
    check()
    const id = window.setTimeout(check, 1600)
    return () => window.clearTimeout(id)
  }, [quality, gate, player])

  /** Call from every press, so sound is allowed once the patient has pressed something. */
  const unlock = useCallback(() => { player.unlock(); chime.unlock() }, [player, chime])
  const setVoice = (on: boolean) => { unlock(); setVoiceState(on); writeSound(SOUND_KEYS.voice, on); if (!on) setCaption(null) }
  const setFinishSound = (on: boolean) => { unlock(); setFinishState(on); writeSound(SOUND_KEYS.finish, on) }
  return { voice, setVoice, finishSound, setFinishSound, speaks, caption: voice ? caption : null, unlock, player, chime }
}
export type Coach = ReturnType<typeof useCoach>

/**
 * The step the engine is waiting for and the last result, in plain words beside the camera image (RepCoach on Android).
 * Everything comes from the shared repetition guide and the engine's results, so it only describes what the counter does.
 */
export function RepCoach({ state, paused, caption, large = false }: { state: SessionState; paused: boolean; caption: { text: string; key: number } | null; large?: boolean }) {
  const { t } = useTranslation()
  const duration = useDuration()
  const { rules, snapshot: s } = state
  const guide = repetitionGuide(rules, s)
  // A result already there when the coach appears is not shown again.
  const announced = useRef(state.result?.sequence ?? 0)
  const [showing, setShowing] = useState<SessionState['result']>(null)
  const latest = state.result
  useEffect(() => {
    if (!latest || latest.sequence === announced.current) return
    announced.current = latest.sequence
    setShowing(latest)
  }, [latest])
  useEffect(() => {
    if (!showing) return
    const id = window.setTimeout(() => setShowing(null), RESULT_SHOWN_MS)
    return () => window.clearTimeout(id)
  }, [showing])
  const started = state.sessionId !== null
  const step = s.running && !paused && s.quality === 'READY' ? guide.step : null
  const prompt = paused || (!s.running && started) ? t('coach.paused')
    : !s.running ? t('coach.notRecording')
      : step === null ? t('coach.tracking')
        : step === 'START' ? t('coach.start', { degrees: Math.trunc(rules.lowDegrees) })
          : step === 'REACH' ? t('coach.reach', { degrees: Math.trunc(rules.highDegrees) })
            : step === 'HOLD' ? t('coach.hold', { time: duration(rules.peakHoldMs) })
              : t('coach.return', { degrees: Math.trunc(rules.lowDegrees) })
  const stepNumber = step === null ? null : ['START', 'REACH', 'HOLD', 'RETURN'].indexOf(step) + 1
  return (
    // Large in exercise mode, where it is read from across the room.
    <div className={large ? 'flex flex-col gap-2 rounded-[24px] bg-night-panel p-5' : 'mt-2 flex flex-col gap-1.5 rounded-[16px] bg-night-panel p-3.5'}>
      <AnimatePresence initial={false}>
        {showing && (
          <motion.div key={showing.sequence} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <ResultLine outcome={showing.outcome} target={rules.targetRepetitions} large={large} />
          </motion.div>
        )}
      </AnimatePresence>
      {stepNumber !== null && <p className={large ? 'text-lg font-semibold text-night-ink' : 'text-sm font-medium text-night-ink'}>{t('coach.step', { n: stepNumber })}</p>}
      {/* The step to do now is the biggest thing on the screen; a note about not counting yet need not be. */}
      <p aria-live="polite" className={large ? cn('font-display font-bold text-paper', step === null ? 'text-2xl leading-snug' : 'text-[clamp(2.25rem,4vw,3.5rem)] leading-tight') : 'text-xl font-semibold text-paper'}>{prompt}</p>
      {step === 'HOLD' && rules.peakHoldMs > 0 && (
        <div role="progressbar" aria-label={t('coach.holdProgress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(guide.holdProgress * 100)}
          className="h-1.5 w-full overflow-hidden rounded-full bg-night-ink/25">
          <div className="h-full rounded-full bg-sprout-bright" style={{ width: `${guide.holdProgress * 100}%` }} />
        </div>
      )}
      {caption && <p key={caption.key} aria-live="polite" className={large ? 'text-2xl font-semibold text-sprout-bright' : 'text-base font-medium text-sprout-bright'}>{caption.text}</p>}
    </div>
  )
}

function ResultLine({ outcome, target, large = false }: { outcome: NonNullable<SessionState['result']>['outcome']; target: number; large?: boolean }) {
  const { t } = useTranslation()
  const counted = outcome.type === 'counted'
  const words = outcome.type === 'counted' ? t('coach.counted', { count: outcome.count, target })
    : t(outcome.reason === 'TOO_FAST' ? 'coach.missedFast' : outcome.reason === 'TIMED_OUT' ? 'coach.missedSlow' : 'coach.missedRange')
  return (
    <p role="status" className={`flex items-center gap-2 font-bold ${large ? 'text-[clamp(1.5rem,2.5vw,2.25rem)] leading-tight' : 'text-lg'} ${counted ? 'text-sprout-bright' : 'text-night-caution'}`}>
      {counted ? <CheckCircleIcon aria-hidden weight="fill" className={large ? 'size-10 shrink-0' : 'size-6 shrink-0'} /> : <InfoIcon aria-hidden weight="fill" className={large ? 'size-10 shrink-0' : 'size-6 shrink-0'} />}
      {words}
    </p>
  )
}

/**
 * The finish, before the results: what was done, for a few seconds (FinishCelebration on Android). The tune plays at once;
 * the line waits until the sessions are saved, so it can say whether that was the last exercise of the day. Its button
 * goes straight on. Fewer repetitions than the target is still a finish, said kindly.
 */
export function FinishCelebration({ completed, target, romDegrees, saving, allSaved, coach, lastOfDay, onDone }: {
  completed: number; target: number; romDegrees: number | null; saving: boolean; allSaved: boolean; coach: Coach
  lastOfDay: () => Promise<boolean>; onDone: () => void
}) {
  const { t } = useTranslation()
  const reduced = useStill()
  const reached = completed >= target
  const [dayDone, setDayDone] = useState(false)
  const [said, setSaid] = useState(false)
  const [waitedEnough, setWaitedEnough] = useState(false)
  const done = useRef(onDone)
  useLayoutEffect(() => { done.current = onDone })
  const leave = useRef(false)
  const go = useCallback(() => { if (!leave.current) { leave.current = true; done.current() } }, [])
  const sound = useRef(coach.finishSound)

  useEffect(() => {
    if (sound.current) coach.chime.play()
    const id = window.setTimeout(() => setWaitedEnough(true), SAVE_WAIT_MS)
    return () => window.clearTimeout(id)
  }, [coach.chime])
  useEffect(() => {
    if (said || (saving && !waitedEnough)) return
    let cancelled = false
    const id = window.setTimeout(() => {
      const check = allSaved ? lastOfDay().catch(() => false) : Promise.resolve(false)
      void check.then((last) => {
        if (cancelled) return
        setDayDone(last)
        setSaid(true)
        if (sound.current) coach.player.finish(completed, target, last)
      })
    }, FINISH_PAUSE_MS)
    return () => { cancelled = true; window.clearTimeout(id) }
  }, [said, saving, waitedEnough, allSaved, lastOfDay, coach.player, completed, target])
  useEffect(() => {
    if (!said) return
    const id = window.setTimeout(go, FINISH_SHOWN_MS)
    return () => window.clearTimeout(id)
  }, [said, go])

  const Icon = reached ? StarIcon : CheckCircleIcon
  return (
    <section className="flex min-h-[420px] w-full flex-col items-center justify-center gap-3.5 rounded-[24px] bg-night p-6 text-center text-paper">
      <motion.span aria-hidden initial={reduced ? false : { scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.5, duration: 0.8 }}>
        <Icon weight="fill" className="size-28 text-sprout-bright" />
      </motion.span>
      <h2 aria-live="polite" className="text-3xl font-bold">{t(reached ? 'finish.titleTarget' : 'finish.titleShort')}</h2>
      <p className="text-xl">{t('finish.reps', { done: completed, target })}</p>
      {romDegrees !== null && <p className="text-lg text-night-ink">{t('finish.range', { degrees: romDegrees.toFixed(0) })}</p>}
      {dayDone && <p className="text-lg text-sprout-bright">{t('finish.dayDone')}</p>}
      <Button size="lg" variant="bright" className="mt-2" onClick={go}>{t('finish.tap')}</Button>
    </section>
  )
}
