import { test, expect, type Page } from '@playwright/test'
import type { Demo } from './fixture.js'
declare global {
  interface Window {
    demo: Demo
  }
}

async function drag(
  page: Page,
  selector: string,
  dx: number,
  dy: number,
  steps = 10,
  hold = 0,
) {
  const box = (await page.locator(selector).boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps)
    await page.waitForTimeout(16)
  }
  if (hold) await page.waitForTimeout(hold)
  await page.mouse.up()
}
const settled = (page: Page, graph: string, name: string, value: number) =>
  expect
    .poll(() => page.evaluate(([g, n]) => window.demo.value(g!, n!), [graph, name]), {
      timeout: 4000,
    })
    .toBeCloseTo(value, 1)

test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto('/')
  await page.waitForFunction(() => !!window.demo)
  test.info().annotations.push({ type: 'errors', description: errors.join('\n') })
})

test('drag snaps to the stop its release projects to, with no callback per frame', async ({
  page,
}) => {
  const width = await page.evaluate(
    () => document.querySelector('.track')!.clientWidth - 76,
  )
  await drag(page, '#card', width * 0.4, 0, 10, 150)
  await settled(page, 'card', 'x', width / 2)
  await drag(page, '#card', width * 0.4, 0, 10, 150)
  await settled(page, 'card', 'x', width)
  const offset = await page
    .locator('#card')
    .evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).m41)
  expect(offset).toBeCloseTo(width, 0)
  expect(await page.evaluate(() => window.demo.frames('card'))).toBeGreaterThan(20)
  expect(await page.evaluate(() => window.demo.events('card'))).toBe(0)
})

test('press springs in and out without events', async ({ page }) => {
  const box = (await page.locator('#button').boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 20)
  await page.mouse.down()
  await settled(page, 'button', 'pressed', 1)
  const scale = await page
    .locator('#button')
    .evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).a)
  expect(scale).toBeCloseTo(0.96, 2)
  await page.mouse.up()
  await settled(page, 'button', 'pressed', 0)
  expect(await page.evaluate(() => window.demo.events('button'))).toBe(0)
})

test('swipe dismisses past the threshold and calls only the dismiss event', async ({
  page,
}) => {
  await drag(page, '#row', 60, 0, 10, 150)
  await settled(page, 'row', 'x', 0)
  expect(await page.evaluate(() => window.demo.log)).toEqual([])
  await drag(page, '#row', 200, 0, 8, 150)
  await expect
    .poll(() => page.evaluate(() => window.demo.log))
    .toEqual([expect.stringMatching(/^row dismiss \d+$/)])
  await expect(page.locator('#removed')).toHaveText('Removed')
})

test('sheet expands, fades the backdrop and dismisses through declared events', async ({
  page,
}) => {
  const height = await page.evaluate(() => document.getElementById('stage')!.clientHeight)
  await settled(page, 'sheet', 'y', height * 0.6)
  expect(
    Number(
      await page.locator('#backdrop').evaluate((node) => getComputedStyle(node).opacity),
    ),
  ).toBeCloseTo(0.16, 2)
  await drag(page, '#handle', 0, -height * 0.5, 10, 150)
  await settled(page, 'sheet', 'y', 0)
  await expect
    .poll(() => page.evaluate(() => window.demo.log))
    .toEqual(['sheet expanded'])
  await drag(page, '#handle', 0, height * 0.9, 10, 150)
  await expect
    .poll(() => page.evaluate(() => window.demo.log))
    .toEqual(['sheet expanded', `sheet dismiss ${height}`])
  await settled(page, 'sheet', 'y', height)
})

test('pausing cancels a held drag back to its stop and ignores input', async ({
  page,
}) => {
  const box = (await page.locator('#card').boundingBox())!
  await page.mouse.move(box.x + 30, box.y + 30)
  await page.mouse.down()
  await page.mouse.move(box.x + 90, box.y + 30, { steps: 6 })
  await page.evaluate(() => window.demo.pause('card'))
  await page.mouse.up()
  await settled(page, 'card', 'x', 0)
  await drag(page, '#card', 200, 0)
  await settled(page, 'card', 'x', 0)
  await page.evaluate(() => window.demo.play('card'))
  await drag(page, '#card', 120, 0)
  expect(await page.evaluate(() => window.demo.value('card', 'x'))).toBeGreaterThan(0)
})
