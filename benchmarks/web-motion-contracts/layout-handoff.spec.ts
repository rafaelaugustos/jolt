import { test, expect, type Page } from '@playwright/test'
import type { demo } from './fixture.js'
import type {} from '../web-shared/features.js'
declare global {
  interface Window {
    board: ReturnType<typeof demo.layoutHandoff>
    grab: { x: number; y: number }
    layoutEnded: boolean
    presented: number[]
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

test('a fast FLIP holds the presented column at the original pointer contact', async ({
  page,
}) => {
  await setup(page)
  const contact = await page.locator('#build').evaluate((card) => {
    const rect = card.getBoundingClientRect()
    card.parentElement!.style.top = '160px'
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 + 12 }
  })
  await page.mouse.move(contact.x, contact.y)
  await page.evaluate(async (contact) => {
    const column = document.querySelector<HTMLElement>('#backlog')!
    const read = () => new DOMMatrixReadOnly(getComputedStyle(column).transform).f
    const sample = () => window.presented.push(read())
    window.presented = []
    // Bracket the runtime's capture listener. WebKit can advance its compositor
    // even between consecutive listeners in the same trusted pointerdown.
    window.addEventListener('pointerdown', sample, { capture: true, once: true })
    jolt.animateLayout(
      window.demo.runtime,
      column.parentElement!,
      () => {
        column.style.top = '16px'
      },
      { size: false, type: 'spring', duration: 270, bounce: 0.1 },
    )
    window.addEventListener('pointerdown', () => sample(), { capture: true, once: true })
    window.addEventListener('pointerdown', sample, { once: true })
    const deadline = performance.now() + 2000
    while (performance.now() < deadline) {
      await new Promise(requestAnimationFrame)
      const y = read()
      if (
        y > 9 &&
        y < 36 &&
        document.elementFromPoint(contact.x, contact.y)?.closest('#build')
      )
        return
    }
    throw new Error('The moving grip did not cross the stationary pointer.')
  }, contact)
  await page.mouse.down()
  expect(await page.evaluate(() => window.board.zones.dragging)).toBe(true)
  const [before, after, held, next] = await page.evaluate(async () => {
    await window.demo.frame()
    const column = document.querySelector('#backlog')!
    return [
      ...window.presented,
      new DOMMatrixReadOnly(getComputedStyle(column).transform).f,
    ]
  })
  expect(before).toBeGreaterThan(2)
  expect(held!).toBeGreaterThanOrEqual(Math.min(before!, after!) - 0.25)
  expect(held!).toBeLessThanOrEqual(Math.max(before!, after!) + 0.25)
  expect(Math.abs(next! - held!)).toBeLessThan(0.25)
  await page.mouse.up()
})

test('a press awaiting movement slop lets the column continue until admission', async ({
  page,
}) => {
  await setup(page)
  await page.evaluate(() => {
    window.board.zones.dispose()
    const card = document.querySelector<HTMLElement>('#build')!
    const button = document.createElement('button')
    button.textContent = 'Hold to drag'
    card.replaceChildren(button)
    const drag = jolt.drag(window.demo.runtime, card, { dragFromPress: true })
    button.addEventListener('pointerdown', () => {
      card.dataset.pressed = String(drag.dragging)
    })
    window.board.arrange()
  })
  const offset = () =>
    page
      .locator('#backlog')
      .evaluate((col) => new DOMMatrixReadOnly(getComputedStyle(col).transform).f)
  await expect.poll(offset).toBeLessThan(-10)
  const point = await center(page, '#build button')
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  await expect(page.locator('#build')).toHaveAttribute('data-pressed', 'false')
  const pressed = await offset()
  await expect.poll(offset).toBeGreaterThan(pressed + 8)
  await page.mouse.move(point.x + 20, point.y)
  await page.evaluate(() => window.demo.frame())
  const held = await offset()
  expect(held).toBeGreaterThan(pressed + 8)
  await page.evaluate(() => window.demo.frame())
  expect(Math.abs((await offset()) - held)).toBeLessThan(0.25)
  await page.mouse.up()
})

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
    const layout = jolt.animateLayout(
      window.demo.runtime,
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
      jolt.drag(window.demo.runtime, document.querySelector<HTMLElement>('#build')!)
      return null
    } catch (error) {
      return String(error)
    }
  })
  expect(error).toContain('transformed or zoomed ancestors')
})
