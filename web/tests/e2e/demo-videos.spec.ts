import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { loadDemoVideos } from '../../src/data/demoVideos'
import { publishPrescription } from '../../src/data/therapist'
import { loadCatalogue } from '../../src/data/workspace'
import { createUser, link, removeUsers, signedIn, sql, type TestUser } from '../support/stack'

/**
 * A therapist's own demonstration video (#178) against the local backend: add, watch, replace and remove it from Exercises, and
 * only their patients with that exercise can see it. Making a real video smaller needs the browser's video encoder, so that one
 * step is stood in for with small files; the upload, storage rules and publishing are the real ones.
 */
test.describe.configure({ mode: 'serial' })

let therapist: TestUser
let patient: TestUser
let stranger: TestUser
let page: Page

const PREPARED = `
export async function prepareDemoVideo(file, onProgress) {
  if (window.__demoFail) throw new Error(window.__demoFail)
  onProgress(0.5); onProgress(1)
  return { file: new Blob([new Uint8Array(4096)], { type: 'video/mp4' }), preview: new Blob([new Uint8Array(512)], { type: 'image/jpeg' }), width: 1280, height: 720, durationMs: 45000 }
}
`
const live = () => sql(`select count(*) from public.exercise_demo_videos where therapist_id='${therapist.id}' and published_at is not null and removed_at is null`).trim()
const all = () => sql(`select count(*) from public.exercise_demo_videos where therapist_id='${therapist.id}'`).trim()
const elbowRow = () => page.getByRole('row').filter({ hasText: 'Elbow flexion' }).first()

async function chooseAndUpload() {
  await page.getByLabel('Choose a video').setInputFiles({ name: 'elbow.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(2048) })
  await page.getByRole('button', { name: 'Upload', exact: true }).click()
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(90_000)
  therapist = await createUser(['therapist'])
  patient = await createUser(['patient'])
  stranger = await createUser(['patient'])
  await link(therapist, patient)
  const staff = await signedIn(therapist)
  const elbow = (await loadCatalogue(staff, therapist.id, 'en')).find((item) => item.algorithm === 'elbow-flexion-v1' && item.selectable)!
  await publishPrescription(staff, { assignmentId: randomUUID(), requestId: randomUUID(), patientId: patient.id, exerciseId: elbow.id, side: 'left', focus: null, low: 20, high: 90, repetitions: 2, minimumCycleMs: 600, maximumCycleMs: 30000, peakHoldMs: 100, maxTrunkLean: 20, confidence: 0.7 })
  page = await (await browser.newContext()).newPage()
  await page.route('**/src/features/therapist/demo/prepare.ts*', (route) => route.fulfill({ contentType: 'text/javascript', body: PREPARED }))
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(therapist.email)
  await page.getByLabel('Password', { exact: true }).fill(therapist.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/therapist$/)
})

test.afterAll(() => removeUsers([therapist, patient, stranger]))

test('a therapist adds a video for an exercise, after being told who sees it', async () => {
  await page.goto('/therapist/exercises')
  await elbowRow().getByRole('button', { name: 'Add a demonstration video for Elbow flexion' }).click()
  const dialog = page.getByRole('dialog', { name: 'Demonstration video for Elbow flexion' })
  await expect(dialog).toContainText('Your patients who have this exercise from you can watch it')
  await expect(dialog).toContainText('Never show another patient.')
  await expect(dialog.getByRole('button', { name: 'Upload', exact: true })).toBeDisabled()
  const results = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await chooseAndUpload()
  await expect(page.getByText('Demonstration video saved. Your patients with this exercise can watch it.')).toBeVisible()
  await expect(dialog).toBeHidden()
  expect(live()).toBe('1')
  await expect(elbowRow().getByRole('button', { name: 'Watch your demonstration of Elbow flexion' })).toBeVisible()
})

test('only the therapist and their patient with that exercise can see it', async () => {
  expect((await loadDemoVideos(await signedIn(therapist))).length).toBe(1)
  const mine = await loadDemoVideos(await signedIn(patient))
  expect(mine.map((video) => video.therapistId)).toEqual([therapist.id])
  expect(await loadDemoVideos(await signedIn(stranger))).toEqual([])
})

test('watching plays it from a short-lived private link', async () => {
  await elbowRow().getByRole('button', { name: 'Watch your demonstration of Elbow flexion' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your demonstration of Elbow flexion' })
  await expect(dialog.locator('video')).toHaveAttribute('src', /\/storage\/v1\/object\/sign\/exercise-demo-videos\/.+token=/)
  await page.keyboard.press('Escape')
})

test('a refused file says why and can be tried again', async () => {
  await page.evaluate(() => { (window as unknown as { __demoFail: string }).__demoFail = 'demo_video_too_large' })
  await elbowRow().getByRole('button', { name: 'Replace your demonstration of Elbow flexion' }).click()
  await chooseAndUpload()
  const dialog = page.getByRole('dialog', { name: 'Replace the video for Elbow flexion' })
  await expect(dialog.getByRole('alert')).toContainText('This video is too large or too long.')
  await page.evaluate(() => { delete (window as unknown as { __demoFail?: string }).__demoFail })
  await dialog.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Demonstration video saved.', { exact: false })).toBeVisible()
  // The new video replaced the old: still one shown, both kept on record.
  expect(live()).toBe('1')
  expect(all()).toBe('2')
})

test('removing it leaves the animated demonstration only', async () => {
  await elbowRow().getByRole('button', { name: 'Remove your demonstration of Elbow flexion' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText('Demonstration video removed.')).toBeVisible()
  expect(live()).toBe('0')
  expect(await loadDemoVideos(await signedIn(patient))).toEqual([])
  await expect(elbowRow().getByRole('button', { name: 'Add a demonstration video for Elbow flexion' })).toBeVisible()
})

test('in Filipino', async () => {
  await page.evaluate(() => localStorage.setItem('motivance.language', 'fil'))
  await page.goto('/therapist/exercises')
  await elbowRow().getByRole('button', { name: 'Magdagdag ng video ng pagpapakita para sa Elbow flexion' }).click()
  await expect(page.getByRole('dialog')).toContainText('Huwag kailanman magpakita ng ibang pasyente.')
  await page.keyboard.press('Escape')
  await page.evaluate(() => localStorage.setItem('motivance.language', 'en'))
})
