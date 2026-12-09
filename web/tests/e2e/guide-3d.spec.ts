import { expect, test, type Page } from '@playwright/test'

/**
 * The 3D demonstration models (#191, #194) on the guide review page, which shows every joint's guide in both models. 3D is forced on
 * with the testing switch where the test browser's software graphics would otherwise choose the flat drawing.
 */
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } })

const force = (page: Page, renderer: '3d' | '2d') => page.addInitScript((value) => localStorage.setItem('motivance.guideRenderer', value), renderer)
const guides = (page: Page) => page.locator('[data-renderer]')
/** How many of a canvas's pixels are painted. */
const painted = (page: Page, index: number) => page.locator('[data-renderer] canvas').nth(index).evaluate((canvas: HTMLCanvasElement) => {
  const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
  let count = 0
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) count++
  return count
})

const picture = (page: Page, index: number) => page.locator('[data-renderer] canvas').nth(index).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())

test('on software graphics the guide is the flat drawing, still named and carrying its model', async ({ page }) => {
  await page.goto('/design/guides')
  await expect(guides(page)).toHaveCount(16)
  await expect(guides(page).first()).toHaveAttribute('data-renderer', '2d')
  await expect(page.locator('[data-renderer="3d"]')).toHaveCount(0)
  await expect(page.getByRole('img', { name: /Animated guide: SHOULDER male/ })).toHaveAttribute('data-figure', 'male')
})

test('in 3D every guide draws the model person, with the range arc over it, and pauses', async ({ page }) => {
  await force(page, '3d')
  await page.goto('/design/guides')
  await expect(page.locator('[data-renderer="3d"]')).toHaveCount(16)
  const shoulder = page.getByRole('img', { name: /Animated guide: SHOULDER female/ })
  await expect(shoulder).toHaveAttribute('data-figure', 'female')
  await expect(shoulder).toHaveAttribute('data-renderer', '3d')
  await expect.poll(() => painted(page, 0)).toBeGreaterThan(2000)
  // The range arc is drawn over the 3D body.
  await expect(shoulder.locator('svg').last().locator('path')).not.toHaveCount(0)

  await page.getByRole('button', { name: 'Pause the guide' }).first().click()
  await expect(page.getByRole('button', { name: 'Play the guide' })).toHaveCount(1)
  // Paused, the picture holds.
  const held = await picture(page, 0)
  await page.waitForTimeout(300)
  expect(await picture(page, 0)).toBe(held)
})

test('without WebGL the guide stays the flat drawing, even when 3D is asked for', async ({ page }) => {
  await force(page, '3d')
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      if (kind.startsWith('webgl')) return null
      return (original as (...args: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof original
  })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto('/design/guides')
  await expect(guides(page)).toHaveCount(16)
  await expect.poll(() => page.locator('[data-renderer="2d"]').count()).toBe(16)
  await expect(page.locator('[data-renderer] svg path').first()).toBeAttached()
  expect(errors).toEqual([])
})

test('when a model cannot be fetched, the guide stays the flat drawing', async ({ page }) => {
  await force(page, '3d')
  await page.route('**/models/guide-*.glb', (route) => route.abort())
  await page.goto('/design/guides')
  await expect.poll(() => page.locator('[data-renderer="2d"]').count()).toBe(16)
  await expect(page.locator('[data-renderer="3d"]')).toHaveCount(0)
})

test('when the patient prefers reduced motion the 3D guide holds the target and has no pause button', async ({ page }) => {
  await force(page, '3d')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/design/guides')
  await expect(page.locator('[data-renderer="3d"]')).toHaveCount(16)
  await expect(page.getByRole('button', { name: 'Pause the guide' })).toHaveCount(0)
  await expect.poll(() => painted(page, 0)).toBeGreaterThan(2000)
  // Both held at the same point, the two models differ only in look; their joints match (body3d.test.ts).
  expect(await picture(page, 0)).not.toBe(await picture(page, 1))
})

test('a device that falls behind switches every guide to the flat drawing for the visit', async ({ page }) => {
  await force(page, '3d')
  await page.goto('/design/guides')
  await expect(page.locator('[data-renderer="3d"]')).toHaveCount(16)
  // Hold up the main thread every frame, as a struggling device would.
  await page.evaluate(() => {
    const stall = () => { const until = performance.now() + 90; while (performance.now() < until) { /* busy */ } requestAnimationFrame(stall) }
    requestAnimationFrame(stall)
  })
  await expect.poll(() => page.locator('[data-renderer="2d"]').count(), { timeout: 30_000 }).toBe(16)
})
