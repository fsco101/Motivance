import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { publishPrescription } from '../../src/data/therapist'
import { loadCatalogue } from '../../src/data/workspace'
import { RECORDED_VOICE } from '../support/camera'
import { createUser, link, removeUsers, signedIn, sql, type TestUser } from '../support/stack'

/**
 * The voice-over language (#177) against the local backend: chosen in Profile and kept on the account, and the exercise's
 * instructions read aloud in it: by the recorded voice for a built-in exercise, and by the browser's for a therapist's own. The
 * browser's voices are stood in for, with or without a Tagalog one; the recorded clips are really fetched, decoded and played.
 */
test.describe.configure({ mode: 'serial' })

let therapist: TestUser
let patient: TestUser

/** Records `lang:text` for each phrase and finishes it after a moment, with the voices given. */
const voices = (list: { lang: string; name: string }[]) => `
  window.__spoken ??= []
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; this.onend = null; this.onerror = null } }
  const queue = []
  const next = () => { const u = queue[0]; if (!u) return; setTimeout(() => { if (queue[0] !== u) return; queue.shift(); window.__spoken.push(u.lang + ':' + u.text); u.onend && u.onend(); next() }, 1500) }
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: Object.assign(new EventTarget(), {
    getVoices: () => ${JSON.stringify(list.map((voice) => ({ ...voice, localService: true })))},
    speak(u) { window.__spoken.push('start ' + u.lang); queue.push(u); if (queue.length === 1) next() },
    cancel() { const dropped = queue.splice(0); dropped.forEach((u) => u.onerror && u.onerror()) },
  }) })
`
const BOTH = [{ lang: 'en-US', name: 'English' }, { lang: 'fil-PH', name: 'Filipino' }]
const stored = () => sql(`select coalesce(voice_language,'none') from public.profiles where id='${patient.id}'`).trim()
const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken)

async function signIn(browser: Browser, list: { lang: string; name: string }[]) {
  const page = await (await browser.newContext()).newPage()
  await page.addInitScript(RECORDED_VOICE)
  await page.addInitScript(voices(list))
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(patient.email)
  await page.getByLabel('Password', { exact: true }).fill(patient.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/patient$/)
  return page
}

async function openExercise(page: Page) {
  await page.goto('/patient/exercises')
  await page.getByRole('button', { name: 'Start exercise' }).first().click()
  await expect(page).toHaveURL(/\/patient\/exercises\/[0-9a-f-]+\/session$/)
}

test.beforeAll(async () => {
  test.setTimeout(90_000)
  therapist = await createUser(['therapist'])
  patient = await createUser(['patient'])
  await link(therapist, patient)
  const staff = await signedIn(therapist)
  const elbow = (await loadCatalogue(staff, therapist.id, 'en')).find((item) => item.algorithm === 'elbow-flexion-v1' && item.selectable)!
  await publishPrescription(staff, { assignmentId: randomUUID(), requestId: randomUUID(), patientId: patient.id, exerciseId: elbow.id, side: 'left', focus: null, low: 20, high: 90, repetitions: 2, minimumCycleMs: 600, maximumCycleMs: 30000, peakHoldMs: 100, maxTrunkLean: 20, confidence: 0.7 })
})

test.afterAll(() => removeUsers([therapist, patient]))

test('until chosen the voice follows the app; Listen reads the instructions in English and Stop ends it', async ({ browser }) => {
  const page = await signIn(browser, BOTH)
  expect(stored()).toBe('none')
  await page.goto('/patient/profile')
  await expect(page.getByRole('group', { name: 'Voice-over language' }).getByRole('radio', { name: 'English' })).toBeChecked()
  await openExercise(page)
  await page.getByRole('button', { name: 'Listen' }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await spoken(page))[0]).toMatch(/^Place the camera side-on on a stable support\. .*assigned targets\.$/)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Listen' })).toHaveAttribute('aria-pressed', 'false')
  await page.context().close()
})

test('choosing Tagalog keeps it on the account, and the English page reads the instructions in Tagalog', async ({ browser }) => {
  const page = await signIn(browser, BOTH)
  await page.goto('/patient/profile')
  const choice = page.getByRole('group', { name: 'Voice-over language' })
  await choice.getByRole('radio', { name: 'Tagalog' }).check()
  await expect(page.getByText('Voice-over language saved.')).toBeVisible()
  await expect.poll(stored).toBe('fil')
  await expect(page.getByText(/This browser has no Tagalog voice/)).toHaveCount(0)
  const results = await new AxeBuilder({ page }).include('fieldset').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await openExercise(page)
  await page.getByRole('button', { name: 'Listen' }).click()
  // The catalogue's Tagalog instructions, from the recordings, and the button returns once they finish.
  await expect.poll(async () => (await spoken(page))[0]).toMatch(/^Ilagay ang camera sa gilid sa isang matatag na patungan\. .*itinakdang target\.$/)
  await expect(page.getByRole('button', { name: 'Listen' })).toBeVisible({ timeout: 45_000 })
  expect(await spoken(page)).toHaveLength(1)
  await page.context().close()
})

test('with Tagalog chosen and no Tagalog voice, built-in exercises are still read in Tagalog, and settings say what is not', async ({ browser }) => {
  const page = await signIn(browser, [{ lang: 'en-US', name: 'English' }])
  await page.goto('/patient/profile')
  await expect(page.getByRole('group', { name: 'Voice-over language' }).getByRole('radio', { name: 'Tagalog' })).toBeChecked()
  await expect(page.getByText(/This browser has no Tagalog voice\. App phrases and built-in exercises are still spoken in Tagalog/)).toBeVisible()
  await openExercise(page)
  await page.getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await spoken(page))[0]).toMatch(/^Ilagay ang camera/)
  await page.context().close()
})

test('when the recordings cannot be loaded, the browser reads the instructions, in English without a Tagalog voice', async ({ browser }) => {
  const page = await signIn(browser, [{ lang: 'en-US', name: 'English' }])
  await page.route('**/voice/*.mp3', (route) => route.abort())
  await openExercise(page)
  await page.getByRole('button', { name: 'Listen' }).click()
  await expect.poll(() => spoken(page)).toContain('start en-US')
  await page.context().close()
})

test('in Filipino, and back to English', async ({ browser }) => {
  const page = await signIn(browser, BOTH)
  await page.evaluate(() => localStorage.setItem('motivance.language', 'fil'))
  await page.goto('/patient/profile')
  const choice = page.getByRole('group', { name: 'Wika ng boses' })
  await expect(choice.getByRole('radio', { name: 'Tagalog' })).toBeChecked()
  await choice.getByRole('radio', { name: 'English' }).check()
  await expect(page.getByText('Na-save ang wika ng boses.')).toBeVisible()
  await expect.poll(stored).toBe('en')
  await page.evaluate(() => localStorage.setItem('motivance.language', 'en'))
  await page.context().close()
})
