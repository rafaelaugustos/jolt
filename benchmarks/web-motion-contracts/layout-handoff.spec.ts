import { test, expect, type Page } from '@playwright/test'
import type { demo } from './fixture.js'
declare global {
  interface Window {
    board: ReturnType<typeof demo.layoutHandoff>
    grab: { x: number; y: number }
    layoutEnded: boolean
  }
}
async function setup(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => !!window.demo)
  await page.evaluate(() => {
    window.board = window.demo.layoutHandoff()
    document.addEventListener(
      'pointerdown',
      (event) => {
        const rect = document.querySelector('#build')!.getBoundingClientRect()
        window.grab = {
          x: event.clientX - rect.x - rect.width / 2,
          y: event.clientY - rect.y - rect.height / 2,
        }
      },
      { capture: true, once: true },
    )
  })
}
const center = async (page: Page, id: string) => {
  const box = (await page.locator(id).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
for (const phase of [
  'rest',
  'pending',
  'moving',
  'retargeted',
  'held retarget',
  'rtl',
  'reduced',
]) {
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
      // pending FLIP must keep the pose that received the event.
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
        if (phase === 'held retarget')
          await page.waitForFunction(() => {
            const y = new DOMMatrix(
              getComputedStyle(document.querySelector('#backlog')!).transform,
            ).f
            return y > -75 && y < -25
          })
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
    const grab = await page.evaluate(() => window.grab)
    const held = await center(page, '#build')
    expect(
      Math.hypot(
        held.x + grab.x - Math.floor(from.x),
        held.y + grab.y - Math.floor(from.y),
      ),
    ).toBeLessThan(2)
    if (phase === 'held retarget') {
      await page.locator('#columns').evaluate(
        (el) =>
          new Promise<void>((done) => {
            const observer = new ResizeObserver(([entry]) => {
              if (entry!.contentRect.width !== 600) return
              observer.disconnect()
              window.board.arrange()
              done()
            })
            observer.observe(el)
            el.style.width = '600px'
          }),
      )
    }
    const sibling = await center(page, '#ready')
    await page.waitForTimeout(100)
    const stationary = await center(page, '#build')
    expect(Math.hypot(stationary.x - held.x, stationary.y - held.y)).toBeLessThan(1)
    if (
      phase === 'moving' ||
      phase === 'retargeted' ||
      phase === 'held retarget' ||
      phase === 'rtl'
    ) {
      expect(Math.abs((await center(page, '#ready')).y - sibling.y)).toBeGreaterThan(2)
    }
    const to = await center(page, '#ready')
    await page.mouse.move(to.x + grab.x, to.y + grab.y, { steps: 4 })
    // Release without a test-imposed frame between final move and pointerup.
    await page.mouse.up()
    await expect(page.locator('#ready #build')).toHaveCount(1)
    expect(await page.evaluate(() => window.board.commits)).toBe(1)
  })
}

for (const action of ['pause', 'dispose', 'remove', 'scroll', 'viewport resize'] as const)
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
    if (action === 'viewport resize')
      await page.setViewportSize({ width: 918, height: 740 })
    else
      await page.evaluate((action) => {
        if (action === 'scroll') window.scrollTo(0, 80)
        else if (action === 'remove') document.querySelector('#build')!.remove()
        else window.board.zones[action]()
      }, action)
    await expect.poll(() => page.evaluate(() => window.board.zones.dragging)).toBe(false)
    await page.mouse.up()
    expect(await page.evaluate(() => window.board.commits)).toBe(0)
  })

test('a drop reparenting the held layout child releases its previous layout', async ({
  page,
}) => {
  await setup(page)
  await page.locator('#backlog strong').evaluate((label) => {
    label.style.display = 'block'
  })
  const from = await center(page, '#build')
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('#build')!
    const layout = window.demo.runtime.animateLayout(
      card.parentElement!,
      () => {
        card.style.marginTop = '60px'
      },
      { size: false },
    )
    void layout.finished.then(() => {
      window.layoutEnded = true
    })
  })
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  )
  const target = await center(page, '#ready')
  await page.mouse.move(target.x, target.y, { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('#ready #build')).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => window.layoutEnded)).toBe(true)
})

test('unrelated ancestor transforms remain invalid during a layout move', async ({
  page,
}) => {
  await setup(page)
  await page.evaluate(() => {
    window.board.zones.dispose()
    window.demo.runtime.set(document.querySelector<HTMLElement>('#backlog')!, { x: 24 })
    window.board.arrange()
  })
  await page.waitForFunction(
    () =>
      Math.abs(
        new DOMMatrix(getComputedStyle(document.querySelector('#backlog')!).transform).f,
      ) > 5,
  )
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
