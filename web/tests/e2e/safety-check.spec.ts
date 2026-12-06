import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { setChatConsent } from '../../src/data/chat'
import { publishPrescription } from '../../src/data/therapist'
import { loadCatalogue } from '../../src/data/workspace'
import { createUser, link, removeUsers, signedIn, type TestUser } from '../support/stack'

/**
 * "Before you start" (#181) against the local backend: the three items between an exercise's setup and the camera, the warning
 * when one is left unchecked, and its three ways on. Nothing leaves the local stack.
 */
test.describe.configure({ mode: 'serial' })

let therapist: TestUser
let patient: TestUser
let page: Page

const language = (value: 'en' | 'fil') => page.evaluate((next) => localStorage.setItem('motivance.language', next), value)
const items = ['I got enough sleep last night.', 'I have someone nearby to assist me if needed.', 'My blood pressure is within a safe range.'] as const

async function openChecklist() {
  await page.goto('/patient/exercises')
  await page.getByRole('button', { name: /^(Start exercise|Simulan)/ }).first().click()
  await expect(page).toHaveURL(/\/patient\/exercises\/[0-9a-f-]+\/session$/)
  await page.getByRole('button', { name: /^(Open camera|Buksan ang camera)$/ }).click()
}

async function noViolations() {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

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

test('the three items come after the setup, as checkboxes, and with all checked the camera opens', async () => {
  await openChecklist()
  const checklist = page.getByRole('group', { name: 'Before you start' })
  await expect(checklist.getByRole('checkbox')).toHaveCount(3)
  for (const item of items) await expect(checklist.getByRole('checkbox', { name: item })).not.toBeChecked()
  await noViolations()
  for (const item of items) await checklist.getByRole('checkbox', { name: item }).check()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Before you start' })).toHaveCount(0)
  await expect(page.getByRole('alert').filter({ hasText: 'Take care before you continue' })).toHaveCount(0)
})

test('an unchecked item warns and names it, and Rest for now goes home without starting', async () => {
  await openChecklist()
  await page.getByRole('checkbox', { name: items[0] }).check()
  await page.getByRole('checkbox', { name: items[1] }).check()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  const warning = page.getByRole('alert').filter({ hasText: 'Take care before you continue' })
  await expect(warning).toContainText('We recommend resting for now, or contacting your therapist')
  await expect(warning.getByRole('listitem')).toHaveText([items[2]])
  // Without the messages agreement there is no conversation to open.
  await expect(warning.getByRole('link', { name: 'Message my therapist' })).toHaveCount(0)
  await noViolations()
  await warning.getByRole('button', { name: 'Rest for now' }).click()
  await expect(page).toHaveURL(/\/patient$/)
})

test('checking the rest after the warning clears it', async () => {
  await openChecklist()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Take care before you continue' }).getByRole('listitem')).toHaveText(items)
  for (const item of items) await page.getByRole('checkbox', { name: item }).check()
  await expect(page.getByRole('alert').filter({ hasText: 'Take care before you continue' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible()
})

test('with messages turned on, Message my therapist opens the conversation, and Continue anyway still opens the camera', async () => {
  await setChatConsent(await signedIn(patient), true)
  await openChecklist()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('link', { name: 'Message my therapist' }).click()
  await expect(page).toHaveURL(/\/patient\/messages\/[0-9a-f-]+$/)
  await openChecklist()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'Continue anyway' }).click()
  await expect(page.getByRole('group', { name: 'Before you start' })).toHaveCount(0)
})

test('in Filipino', async () => {
  await language('fil')
  await openChecklist()
  await expect(page.getByRole('group', { name: 'Bago ka magsimula' }).getByRole('checkbox')).toHaveCount(3)
  await page.getByRole('button', { name: 'Magpatuloy', exact: true }).click()
  const warning = page.getByRole('alert').filter({ hasText: 'Mag-ingat bago magpatuloy' })
  await expect(warning.getByRole('listitem')).toHaveText(['Sapat ang tulog ko kagabi.', 'May tao sa malapit na makakatulong sa akin kung kailangan.', 'Nasa ligtas na antas ang presyon ng dugo ko.'])
  await expect(warning.getByRole('button', { name: 'Magpahinga muna' })).toBeVisible()
  await expect(warning.getByRole('link', { name: 'Mag-message sa aking therapist' })).toBeVisible()
  await expect(warning.getByRole('button', { name: 'Magpatuloy pa rin' })).toBeVisible()
  await noViolations()
  await language('en')
})
