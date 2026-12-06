import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { publishPrescription } from '../../src/data/therapist'
import { loadCatalogue } from '../../src/data/workspace'
import { createUser, link, removeUsers, signedIn, sql, type TestUser } from '../support/stack'

/**
 * The demonstration model (#179) against the local backend: the patient chooses male or female in Profile, it is kept on the
 * account, and every exercise's model follows it.
 */
test.describe.configure({ mode: 'serial' })

let therapist: TestUser
let patient: TestUser
let page: Page

const stored = () => sql(`select coalesce(guide_figure,'none') from public.profiles where id='${patient.id}'`).trim()
const language = (value: 'en' | 'fil') => page.evaluate((next) => localStorage.setItem('motivance.language', next), value)

test.beforeAll(async ({ browser }) => {
  test.setTimeout(90_000)
  therapist = await createUser(['therapist'])
  patient = await createUser(['patient'])
  await link(therapist, patient)
  const staff = await signedIn(therapist)
  const elbow = (await loadCatalogue(staff, therapist.id, 'en')).find((item) => item.algorithm === 'elbow-flexion-v1' && item.selectable)!
  await publishPrescription(staff, { assignmentId: randomUUID(), requestId: randomUUID(), patientId: patient.id, exerciseId: elbow.id, side: 'left', focus: null, low: 20, high: 90, repetitions: 2, minimumCycleMs: 600, maximumCycleMs: 30000, peakHoldMs: 100, maxTrunkLean: 20, confidence: 0.7 })
  page = await (await browser.newContext()).newPage()
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(patient.email)
  await page.getByLabel('Password', { exact: true }).fill(patient.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/patient$/)
})

test.afterAll(() => removeUsers([therapist, patient]))

test('until the patient chooses, the exercises show the original drawing, the male model', async () => {
  expect(stored()).toBe('none')
  await page.goto('/patient/exercises')
  await expect(page.getByRole('img', { name: /Animated guide: Elbow flexion/ }).first()).toHaveAttribute('data-figure', 'male')
  await page.goto('/patient/profile')
  const choice = page.getByRole('group', { name: 'Demonstration model' })
  await expect(choice.getByRole('radio', { name: 'Male', exact: true })).toBeChecked()
  await expect(choice.getByRole('radio', { name: 'Female' })).not.toBeChecked()
})

test('choosing Female keeps it on the account, and every exercise follows it', async () => {
  await page.goto('/patient/profile')
  await page.getByRole('group', { name: 'Demonstration model' }).getByRole('radio', { name: 'Female' }).check()
  await expect(page.getByText('Demonstration model saved.')).toBeVisible()
  await expect.poll(stored).toBe('female')
  const results = await new AxeBuilder({ page }).include('fieldset').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await page.reload()
  await expect(page.getByRole('group', { name: 'Demonstration model' }).getByRole('radio', { name: 'Female' })).toBeChecked()
  // The exercise list and the exercise's own page.
  await page.goto('/patient/exercises')
  await expect(page.getByRole('img', { name: /Animated guide: Elbow flexion/ }).first()).toHaveAttribute('data-figure', 'female')
  await page.getByRole('button', { name: 'Start exercise' }).first().click()
  await expect(page).toHaveURL(/\/patient\/exercises\/[0-9a-f-]+\/session$/)
  await expect(page.getByRole('img', { name: /Animated guide: Elbow flexion/ }).first()).toHaveAttribute('data-figure', 'female')
})

test('switching back to Male, in Filipino', async () => {
  await language('fil')
  await page.goto('/patient/profile')
  const choice = page.getByRole('group', { name: 'Modelo sa pagpapakita' })
  await expect(choice.getByRole('radio', { name: 'Babae' })).toBeChecked()
  await choice.getByRole('radio', { name: 'Lalaki' }).check()
  await expect(page.getByText('Na-save ang modelo sa pagpapakita.')).toBeVisible()
  await expect.poll(stored).toBe('male')
  await language('en')
})
