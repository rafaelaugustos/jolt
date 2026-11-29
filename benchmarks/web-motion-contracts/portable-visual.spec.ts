import { test, expect, type Page } from '@playwright/test'
import type {} from './release-regressions.spec.js'
import type { portableStory } from './portable-fixture.js'
declare global {
  interface Window {
    story: ReturnType<typeof portableStory>
  }
}
async function setup(page: Page, mode: Parameters<typeof portableStory>[1]) {
  await page.goto('/')
  await page.waitForFunction(() => !!window.demo)
  await page.evaluate(async (mode) => {
    await window.demo.setup('regression')
    window.story = window.demo.portable(mode)
  }, mode)
  await page.waitForTimeout(600)
}
async function swipe(page: Page, selector: string, distance: number) {
  const box = (await page.locator(selector).boundingBox())!,
    x = box.x + 65,
    y = box.y + 50
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(x + (distance * step) / 12, y)
    await page.waitForTimeout(45)
  }
  await page.waitForTimeout(350)
}
test('portable recording layout', async ({ page }) => {
  await setup(page, 'layout')
  await page.locator('#resize').click()
  await page.waitForTimeout(900)
  await expect(page.locator('#status')).toContainText('stayed fixed')
  await page.locator('#resize').click()
  await page.waitForTimeout(900)
})
test('portable recording blocked drags', async ({ page }) => {
  await setup(page, 'block')
  await swipe(page, '#child', 110)
  expect(await page.evaluate(() => window.story.outer!.position.x)).toBe(0)
  expect(await page.evaluate(() => window.story.inner!.position.x)).toBeGreaterThan(100)
  await page.mouse.up()
  await page.waitForTimeout(1000)
  await page.locator('#reverse').click()
  await swipe(page, '#child', 110)
  expect(await page.evaluate(() => window.story.inner!.position.x)).toBe(0)
  expect(await page.evaluate(() => window.story.outer!.position.x)).toBeGreaterThan(100)
  await page.mouse.up()
  await page.waitForTimeout(1000)
})
test('portable recording pressable carousel', async ({ page }) => {
  await setup(page, 'press')
  await page.locator('#press-card').click()
  await page.waitForTimeout(600)
  await swipe(page, '#press-card', 120)
  expect(await page.evaluate(() => window.story.press!.pressed)).toBe(false)
  await page.mouse.up()
  await page.waitForTimeout(1000)
  expect(await page.evaluate(() => window.story.clicks)).toBe(1)
  await page.locator('#press-card').focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => window.story.clicks)).toBe(2)
  await page.locator('#editor').fill('Editing still works')
  await page.waitForTimeout(600)
})
test('portable recording sensor controls', async ({ page }) => {
  await setup(page, 'replay')
  await page.locator('#advance').click()
  await page.waitForTimeout(600)
  await page.locator('#pause').click()
  await page.waitForTimeout(600)
  await page.locator('#advance').click()
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.story.replay!.time)).toBe(600)
  await page.locator('#pause').click()
  await page.waitForTimeout(400)
  await page.locator('#advance').click()
  await page.waitForTimeout(600)
  await page.locator('#advance').click()
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => window.story.replay!.finished)).toBe(true)
  expect(await page.evaluate(() => window.story.source!.snapshot().sampleSource)).toBe(
    'replay',
  )
})
