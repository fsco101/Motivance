import { expect, test } from '@playwright/test'

/** Runs against the design gallery. A built-in exercise fills in its suggested starting values, as on Android. */
test('choosing a built-in exercise fills in its suggested starting values and says so', async ({ page }) => {
  await page.goto('/design/therapist/patients/p1/assign')
  const preset = page.getByRole('radio', { name: /Seated chin to chest/ })
  await expect(preset.getByText('The camera may read this exercise less reliably.')).toBeVisible()
  await expect(page.getByText('Suggested starting values filled in. Change them for this patient.')).toHaveCount(0)
  await preset.click()
  await expect(page.getByText('Suggested starting values filled in. Change them for this patient.')).toBeVisible()
  await expect(page.getByRole('spinbutton', { name: 'Start angle' })).toHaveValue('15')
  await expect(page.getByRole('spinbutton', { name: 'Target angle' })).toHaveValue('30')
  await page.getByRole('button', { name: 'Adjust timing' }).click()
  await expect(page.getByRole('textbox', { name: /Hold at the target/ })).toHaveValue('2')
  await expect(page.getByRole('spinbutton', { name: /Upper body lean limit/ })).toHaveValue('15')
  await expect(page.getByRole('complementary').getByText('The camera may read this exercise less reliably.')).toBeVisible()
  // An exercise without a suggestion leaves the therapist's values and clears the note.
  await page.getByRole('radio', { name: /Elbow flexion/ }).click()
  await expect(page.getByText('Suggested starting values filled in. Change them for this patient.')).toHaveCount(0)
  await expect(page.getByRole('spinbutton', { name: 'Target angle' })).toHaveValue('30')
})

test('the standard exercise list warns which exercises the camera reads less reliably', async ({ page }) => {
  await page.goto('/design/therapist/exercises')
  const standard = page.getByRole('table', { name: 'Standard exercises' })
  await expect(standard.getByRole('row', { name: /Seated chin to chest/ }).getByText('The camera may read this exercise less reliably.')).toBeVisible()
  await expect(standard.getByRole('row', { name: /Elbow flexion/ }).getByText('The camera may read this exercise less reliably.')).toHaveCount(0)
})
