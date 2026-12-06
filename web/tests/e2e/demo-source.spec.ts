import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { removeDemoVideo, uploadDemoVideo } from '../../src/data/demoVideos'
import { publishPrescription } from '../../src/data/therapist'
import { loadCatalogue } from '../../src/data/workspace'
import { createUser, link, removeUsers, signedIn, sql, type TestUser } from '../support/stack'

/**
 * Following the therapist's video or the animated guide (#180) against the local backend. The therapist's video is a one-second MP4
 * made in the browser and uploaded through the real steps.
 */
test.describe.configure({ mode: 'serial' })

let therapist: TestUser
let patient: TestUser
let page: Page
let exerciseId = ''

const choice = () => sql(`select coalesce((select source from public.exercise_demo_choices where patient_id='${patient.id}'),'none')`).trim()
const follow = () => page.getByRole('radiogroup', { name: 'Follow' })

async function openExercise() {
  await page.goto('/patient/exercises')
  await page.getByRole('button', { name: 'Start exercise' }).first().click()
  await expect(page).toHaveURL(/\/patient\/exercises\/[0-9a-f-]+\/session$/)
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(90_000)
  therapist = await createUser(['therapist'])
  patient = await createUser(['patient'])
  await link(therapist, patient)
  const staff = await signedIn(therapist)
  const elbow = (await loadCatalogue(staff, therapist.id, 'en')).find((item) => item.algorithm === 'elbow-flexion-v1' && item.selectable)!
  exerciseId = elbow.exerciseId
  await publishPrescription(staff, { assignmentId: randomUUID(), requestId: randomUUID(), patientId: patient.id, exerciseId: elbow.id, side: 'left', focus: null, low: 20, high: 90, repetitions: 2, minimumCycleMs: 600, maximumCycleMs: 30000, peakHoldMs: 100, maxTrunkLean: 20, confidence: 0.7 })
  page = await (await browser.newContext()).newPage()
  // A real, tiny MP4, made with the browser's own encoder, so the page can play it.
  await page.goto('/sign-in')
  const bytes = await page.evaluate(async () => {
    const mb = await import('/node_modules/.vite/deps/mediabunny.js' as string)
    const canvas = new OffscreenCanvas(320, 240); const context = canvas.getContext('2d')!
    const target = new mb.BufferTarget(); const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target })
    const source = new mb.CanvasSource(canvas, { codec: 'avc', bitrate: 300_000 }); output.addVideoTrack(source)
    await output.start()
    for (let i = 0; i < 30; i++) { context.fillStyle = `hsl(${i * 12},60%,50%)`; context.fillRect(0, 0, 320, 240); await source.add(i / 30, 1 / 30) }
    await output.finalize()
    return Array.from(new Uint8Array(target.buffer as ArrayBuffer))
  })
  await uploadDemoVideo(staff, exerciseId, { file: new Blob([new Uint8Array(bytes)], { type: 'video/mp4' }), preview: new Blob([new Uint8Array(512)], { type: 'image/jpeg' }), width: 320, height: 240, durationMs: 1_000 })
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(patient.email)
  await page.getByLabel('Password', { exact: true }).fill(patient.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/patient$/)
})

test.afterAll(() => removeUsers([therapist, patient]))

test('with a therapist video the exercise starts on it, and offers the animated guide', async () => {
  await openExercise()
  await expect(follow().getByRole('radio', { name: "Therapist's video" })).toHaveAttribute('aria-checked', 'true')
  const video = page.getByLabel("Your therapist's demonstration of Elbow flexion")
  await expect(video).toHaveAttribute('src', /\/storage\/v1\/object\/sign\/exercise-demo-videos\//)
  // Muted at first, so it never talks over the voice-over.
  expect(await video.evaluate((element) => (element as HTMLVideoElement).muted)).toBe(true)
  // It really plays, from the private bucket.
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2)
  const results = await new AxeBuilder({ page }).include('[role="radiogroup"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
})

test('choosing the animated guide is remembered for this exercise', async () => {
  await follow().getByRole('radio', { name: 'Animated guide' }).click()
  await expect(page.getByRole('img', { name: /Animated guide: Elbow flexion/ }).first()).toBeVisible()
  await expect(page.getByLabel("Your therapist's demonstration of Elbow flexion")).toHaveCount(0)
  await expect.poll(choice).toBe('animation')
  await page.reload()
  await expect(follow().getByRole('radio', { name: 'Animated guide' })).toHaveAttribute('aria-checked', 'true')
  await follow().getByRole('radio', { name: "Therapist's video" }).click()
  await expect.poll(choice).toBe('video')
})

test('when the video cannot be reached the animated guide shows, says why, and the exercise can still start', async () => {
  await page.route('**/storage/v1/object/sign/exercise-demo-videos/**', (route) => route.abort())
  await openExercise()
  await expect(page.getByText("Your therapist's video cannot play right now, so the animated guide is shown.")).toBeVisible()
  await expect(page.getByRole('img', { name: /Animated guide: Elbow flexion/ }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open camera' })).toBeEnabled()
  await page.unroute('**/storage/v1/object/sign/exercise-demo-videos/**')
})

test('a video that fails while loading gives way to the animated guide, without trying again and again', async () => {
  let fetched = 0
  // The link is issued, but the file itself does not arrive.
  await page.route(/\/storage\/v1\/object\/sign\/exercise-demo-videos\/.*token=/, (route) => { fetched++; return route.abort() })
  await openExercise()
  await expect(page.getByText("Your therapist's video cannot play right now, so the animated guide is shown.")).toBeVisible()
  await page.waitForTimeout(1500)
  expect(fetched).toBeLessThanOrEqual(2)
  await page.unrouteAll()
})

test('in Filipino', async () => {
  await page.evaluate(() => localStorage.setItem('motivance.language', 'fil'))
  await page.goto('/patient/exercises')
  await page.getByRole('button', { name: /^Simulan/ }).first().click()
  await expect(page.getByRole('radiogroup', { name: 'Sundan' }).getByRole('radio', { name: 'Video ng therapist' })).toBeVisible()
  await page.evaluate(() => localStorage.setItem('motivance.language', 'en'))
})

test('once the therapist removes it, only the animated guide shows, with nothing to choose', async () => {
  await removeDemoVideo(await signedIn(therapist), exerciseId)
  await page.reload()
  await openExercise()
  await expect(page.getByRole('img', { name: /Animated guide: Elbow flexion/ }).first()).toBeVisible()
  await expect(follow()).toHaveCount(0)
})
