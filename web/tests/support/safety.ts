import type { Page } from '@playwright/test'

/** Ticks all three "Before you start" items and continues to the camera (#181), in English or Filipino. */
export async function confirmSafety(page: Page) {
  const checklist = page.getByRole('group', { name: /^(Before you start|Bago ka magsimula)$/ })
  for (const box of await checklist.getByRole('checkbox').all()) await box.check()
  await page.getByRole('button', { name: /^(Continue|Magpatuloy)$/ }).click()
}
