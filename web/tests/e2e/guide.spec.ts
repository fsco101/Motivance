import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Moti's guide, in the design gallery, which renders the real workspaces without a backend. */
const PHONE = { width: 390, height: 844 }
const COMPUTER = { width: 1280, height: 800 }
const button = (page: Page) => page.getByRole('button', { name: 'Ask Moti for help' })
const chat = (page: Page) => page.getByRole('dialog', { name: 'Moti' })

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

async function askMoti(page: Page, question: string) {
  await chat(page).getByRole('textbox', { name: 'Your question' }).fill(question)
  await page.keyboard.press('Enter')
}

for (const [size, viewport] of [['phone', PHONE], ['computer', COMPUTER]] as const) {
  test.describe(`on a ${size}`, () => {
    test.use({ viewport })

    test('every role but the administrator has it', async ({ page }) => {
      for (const role of ['patient', 'therapist', 'scheduler']) {
        await page.goto(`/design/${role}`)
        await expect(button(page)).toHaveCount(1)
      }
      await page.goto('/design/admin')
      await expect(page.locator('#main')).toBeVisible()
      await expect(button(page)).toHaveCount(0)
      await page.goto('/design/landing')
      await expect(button(page)).toHaveCount(0)
    })

    test('answers a question and opens the page, and nothing leaves the device', async ({ page }) => {
      await page.goto('/design/patient')
      await button(page).click()
      await expect(chat(page)).toBeVisible()
      await page.waitForLoadState('networkidle')
      const requests: string[] = []
      page.on('request', (request) => requests.push(request.url()))
      await askMoti(page, 'how do I cancel my booking')
      await expect(chat(page).getByText('Choose “Cancel booking” and confirm.', { exact: false })).toBeVisible()
      await askMoti(page, 'zebra crossing')
      await expect(chat(page).getByText("I don't have an answer for that.", { exact: false })).toBeVisible()
      expect(requests).toEqual([])
      expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain('zebra')
      await askMoti(page, 'how do I cancel my booking')
      await axe(page)
      await chat(page).getByRole('link', { name: 'Open Bookings' }).last().click()
      await expect(page).toHaveURL(/\/design\/patient\/bookings$/)
      // A phone's sheet makes way for the page. A computer has room for both.
      await expect(chat(page)).toHaveCount(size === 'phone' ? 0 : 1)
    })

    test('sends a health question to the therapist and emergency help, not to an app page', async ({ page }) => {
      await page.goto('/design/patient')
      await button(page).click()
      await askMoti(page, 'my chest hurts when I start the exercise')
      await expect(chat(page).getByText('call your local emergency number', { exact: false })).toBeVisible()
      await expect(chat(page).getByRole('link', { name: 'Open Messages' })).toBeVisible()
      await axe(page)
    })

    test('works by keyboard, and gives the focus back', async ({ page }) => {
      await page.goto('/design/therapist')
      await button(page).focus()
      await page.keyboard.press('Enter')
      await expect(chat(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(chat(page)).toHaveCount(0)
      await expect(button(page)).toBeFocused()
    })
  })
}

test('follows a change of language in the middle of a conversation', async ({ page }) => {
  await page.setViewportSize(COMPUTER)
  await page.goto('/design/patient')
  await button(page).click()
  await chat(page).getByRole('button', { name: 'How do I book a session?' }).click()
  await expect(chat(page).getByRole('link', { name: 'Open the booking page' })).toBeVisible()
  await page.getByRole('button', { name: 'Filipino' }).first().click()
  await expect(chat(page).getByText('Paano ako magbu-book ng session?')).toBeVisible()
  await expect(chat(page).getByRole('link', { name: 'Buksan ang pahina ng booking' })).toBeVisible()
})

test.describe('the phone button stays out of the way', () => {
  test.use({ viewport: PHONE })

  test('is absent where it would cover a form, a conversation or the camera', async ({ page }) => {
    for (const path of ['patient/book', 'patient/camera-check', 'therapist/patients/p1/assign']) {
      await page.goto(`/design/${path}`)
      await expect(page.locator('#main')).toBeVisible()
      await expect(button(page), path).toHaveCount(0)
    }
  })

  test('steps aside while reading on, and returns on the way back', async ({ page }) => {
    await page.goto('/design/patient/progress')
    await expect(button(page)).toBeInViewport()
    await page.mouse.move(200, 400)
    await page.mouse.wheel(0, 500)
    await expect(button(page)).toHaveAttribute('data-away', 'true')
    await page.mouse.wheel(0, -120)
    await expect(button(page)).not.toHaveAttribute('data-away', 'true')
  })

  for (const role of ['patient', 'therapist', 'scheduler']) {
    test(`clears the ${role}'s bottom bar and the end of the page`, async ({ page }) => {
      await page.goto(`/design/${role}`)
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      // Back up by a little, so the button is shown at the end of the page, its worst place.
      await page.waitForTimeout(300)
      await page.evaluate(() => window.scrollBy(0, -10))
      await page.waitForTimeout(400)
      const covered = await page.evaluate(() => {
        const moti = document.querySelector('button[aria-label="Ask Moti for help"]')!
        const a = moti.getBoundingClientRect()
        return [...document.querySelectorAll('a, button, input, select, textarea')].filter((element) => element !== moti).filter((element) => {
          const b = element.getBoundingClientRect()
          return b.width > 0 && b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top
        }).map((element) => element.textContent || element.getAttribute('aria-label'))
      })
      expect(covered).toEqual([])
    })
  }
})
