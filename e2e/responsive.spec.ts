import { expect, test, type Page } from '@playwright/test'

// The landing pages fit every screen: nothing scrolls the page sideways, before or after the
// sections have animated in.
const WIDTHS = [320, 375, 768, 1024, 1440, 1920]

async function noSideScroll(page: Page, w: number) {
  await page.setViewportSize({ width: w, height: w < 768 ? 760 : 900 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(await overflow(), 'before the sections reveal').toBeLessThanOrEqual(0)
  const height = await page.evaluate(() => document.body.scrollHeight)
  for (let y = 0; y < height; y += 500) await page.evaluate((top) => window.scrollTo(0, top), y)
  await page.waitForTimeout(1200)
  expect(await overflow(), 'after the sections reveal').toBeLessThanOrEqual(0)
}

for (const w of WIDTHS) {
  test(`the church home page fits a ${w}px screen`, async ({ page }) => noSideScroll(page, w))
  test(`mkanisa.com fits a ${w}px screen`, async ({ page }) => {
    await page.route('**/api/branding/', async (route) => {
      const res = await route.fetch()
      await route.fulfill({ response: res, json: { ...(await res.json()), name: 'mKanisa', platform: true } })
    })
    await noSideScroll(page, w)
  })
}
