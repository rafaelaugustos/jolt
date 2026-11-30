import { test, expect, type Page } from '@playwright/test'
import type { demo } from './fixture.js'
declare global {
  interface Window {
    board: ReturnType<typeof demo.layoutHandoff>
  }
}
async function setup(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => !!window.demo)
  await page.evaluate(() => {
    window.board = window.demo.layoutHandoff()
  })
}
const center = async (page: Page, id: string) => {
  const box = (await page.locator(id).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
for (const phase of ['rest', 'pending', 'moving', 'retargeted', 'rtl', 'reduced']) {
  test(`drag a card into a live drop target: ${phase}`, async ({ page }) => {
    await setup(page)
    if (phase === 'rtl')
      await page.locator('#columns').evaluate((el) => {
        el.style.direction = 'rtl'
      })
    if (phase === 'reduced')
      await page.evaluate(() =>
        window.demo.runtime.configure({ reducedMotion: 'always' }),
      )
    if (phase === 'pending') {
      // Capture the old and new positions inside the same trusted down event. The
      // pending FLIP read must leave the admitted source's current branch alone.
      await page.locator('#build').evaluate((el) =>
        el.addEventListener(
          'pointerdown',
          () => {
            window.board.arrange()
          },
          { capture: true, once: true },
        ),
      )
    } else if (phase !== 'rest') {
      await page.evaluate(() => {
        window.board.arrange()
      })
      if (phase !== 'reduced') {
        await page.waitForFunction(
          () =>
            Math.abs(
              new DOMMatrix(
                getComputedStyle(document.querySelector('#backlog')!).transform,
              ).f,
            ) > 5,
        )
        if (phase === 'retargeted') {
          await page.waitForTimeout(250)
          await page.evaluate(() => {
            window.board.arrange()
          })
          await page.waitForFunction(
            () =>
              new DOMMatrix(
                getComputedStyle(document.querySelector('#backlog')!).transform,
              ).f > 5,
          )
        }
      }
    }
    const from = await center(page, '#build')
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await expect.poll(() => page.evaluate(() => window.board.zones.dragging)).toBe(true)
    const held = await center(page, '#build')
    const sibling = await center(page, '#ready')
    await page.waitForTimeout(100)
    const stationary = await center(page, '#build')
    expect(Math.hypot(stationary.x - held.x, stationary.y - held.y)).toBeLessThan(1)
    if (phase === 'moving' || phase === 'retargeted' || phase === 'rtl') {
      expect(Math.abs((await center(page, '#ready')).y - sibling.y)).toBeGreaterThan(2)
    }
    const to = await center(page, '#ready')
    await page.mouse.move(to.x + from.x - held.x, to.y + from.y - held.y, { steps: 4 })
    // Release without a test-imposed frame between final move and pointerup.
    await page.mouse.up()
    await expect(page.locator('#ready #build')).toHaveCount(1)
    expect(await page.evaluate(() => window.board.commits)).toBe(1)
  })
}

for (const action of ['pause', 'dispose', 'remove', 'scroll'] as const)
  test(`a ${action} during layout handoff releases capture without committing`, async ({
    page,
  }) => {
    await setup(page)
    await page.evaluate(() => {
      document.body.style.minHeight = '1600px'
      window.board.arrange()
    })
    await page.waitForFunction(
      () =>
        Math.abs(
          new DOMMatrix(getComputedStyle(document.querySelector('#backlog')!).transform)
            .f,
        ) > 5,
    )
    const from = await center(page, '#build')
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await expect.poll(() => page.evaluate(() => window.board.zones.dragging)).toBe(true)
    await page.evaluate((action) => {
      if (action === 'scroll') window.scrollTo(0, 80)
      else if (action === 'remove') document.querySelector('#build')!.remove()
      else window.board.zones[action]()
    }, action)
    await expect.poll(() => page.evaluate(() => window.board.zones.dragging)).toBe(false)
    await page.mouse.up()
    expect(await page.evaluate(() => window.board.commits)).toBe(0)
  })

test('unrelated ancestor transforms remain invalid during a layout move', async ({
  page,
}) => {
  await setup(page)
  await page.evaluate(() => {
    window.board.zones.dispose()
    document.querySelector<HTMLElement>('#backlog')!.style.translate = '24px'
  })
  const error = await page.evaluate(() => {
    try {
      window.demo.runtime.drag(document.querySelector<HTMLElement>('#build')!)
      return null
    } catch (error) {
      return String(error)
    }
  })
  expect(error).toContain('transformed or zoomed ancestors')
})
