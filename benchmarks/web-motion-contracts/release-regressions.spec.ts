import { test, expect, type Page } from '@playwright/test'
import type { demo } from './fixture.js'
import type { WebDrag, WebPress } from '../../src/web/public.js'
import type {} from '../web-shared/features.js'
declare global {
  interface Window {
    demo: typeof demo
    regression: {
      outer?: WebDrag
      inner?: WebDrag
      press?: WebPress
      clicks: number
      cancellations: number
    }
  }
}
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!window.demo)
  await page.evaluate(() => window.demo.setup('regression'))
})

for (const direction of ['ltr', 'rtl'] as const) {
  test(`size false keeps top and inline start on every resize frame (${direction})`, async ({
    page,
  }) => {
    const result = await page.evaluate(async (direction) => {
      const stage = document.querySelector<HTMLElement>('#stage')!
      stage.innerHTML =
        '<div id="layout-host"><div id="growing">Growing row</div><div>Next row</div></div>'
      const host = document.querySelector<HTMLElement>('#layout-host')!,
        child = document.querySelector<HTMLElement>('#growing')!
      host.style.cssText = `width:600px;direction:${direction};padding:0;margin:20px`
      child.style.cssText = 'width:180px;height:50px;background:#b9a7ff;margin:0'
      const before = child.getBoundingClientRect(),
        frames: number[][] = []
      const animation = jolt.animateLayout(
        window.demo.runtime,
        host,
        () => {
          child.style.width = '240px'
          child.style.height = '90px'
        },
        { size: false, type: 'tween', duration: 240, ease: 'linear' },
      )
      let done = false
      void animation.finished.then(() => {
        done = true
      })
      do {
        await new Promise(requestAnimationFrame)
        const box = child.getBoundingClientRect()
        frames.push([
          box.top - before.top,
          direction === 'rtl' ? box.right - before.right : box.left - before.left,
        ])
      } while (!done && frames.length < 100)
      return { frames, done }
    }, direction)
    expect(result.done).toBe(true)
    expect(result.frames.length).toBeGreaterThan(3)
    expect(Math.max(...result.frames.flat().map(Math.abs))).toBeLessThanOrEqual(1)
  })
}

for (const winner of ['outer', 'inner'] as const) {
  test(`block restores the losing drag during contact (${winner} wins)`, async ({
    page,
  }) => {
    await page.evaluate((winner) => {
      const runtime = window.demo.runtime,
        state = (window.regression = {
          clicks: 0,
          cancellations: 0,
        } as Window['regression'])
      state.outer = jolt.drag(runtime, document.querySelector<HTMLElement>('#outer')!, {
        axis: 'x',
        snap: [0],
        onCancel: () => state.cancellations++,
      })
      state.inner = jolt.drag(runtime, document.querySelector<HTMLElement>('#inner')!, {
        axis: 'x',
        snap: [0],
        onCancel: () => state.cancellations++,
      })
      window.demo.gestureRelations([
        {
          gesture: state[winner]!,
          other: state[winner === 'outer' ? 'inner' : 'outer']!,
          relation: 'block',
        },
      ])
    }, winner)
    const b = (await page.locator('#inner').boundingBox())!,
      x = b.x + 30,
      y = b.y + 30
    await page.mouse.move(x, y)
    await page.mouse.down()
    const offsets = []
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(x + i * 8, y)
      await page.evaluate(() => window.demo.frame())
      offsets.push(
        await page.evaluate(() => ({
          outer: window.regression.outer!.position.x,
          inner: window.regression.inner!.position.x,
        })),
      )
    }
    const loser = winner === 'outer' ? 'inner' : 'outer'
    expect(offsets.at(-1)![winner]).toBeGreaterThan(40)
    expect(offsets.slice(1).every((p) => Math.abs(p[loser]) < 0.5)).toBe(true)
    expect(await page.evaluate(() => window.regression.cancellations)).toBe(1)
    await page.mouse.up()
  })
}

test('manual drag cancel keeps its public freeze semantics', async ({ page }) => {
  await page.evaluate(() => {
    window.regression = {
      clicks: 0,
      cancellations: 0,
      outer: jolt.drag(
        window.demo.runtime,
        document.querySelector<HTMLElement>('#outer')!,
        {
          axis: 'x',
        },
      ),
    }
  })
  const b = (await page.locator('#outer').boundingBox())!,
    x = b.x + 20,
    y = b.y + 20
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 40, y)
  await page.evaluate(() => window.demo.frame())
  const positions = await page.evaluate(() => {
    const d = window.regression.outer!,
      before = d.position.x
    d.cancel()
    return [before, d.position.x]
  })
  expect(positions[0]).toBeGreaterThan(30)
  expect(positions[1]).toBe(positions[0])
  await page.mouse.up()
})

async function pressFixture(page: Page, enabled = true, relations = false) {
  await page.evaluate(
    ({ enabled, relations }) => {
      const stage = document.querySelector<HTMLElement>('#stage')!
      stage.innerHTML =
        '<div id="swipe" style="width:650px;height:320px;background:#315c91;padding:30px"><button id="card" style="width:500px;height:140px">A pressable card</button><input id="editor" value="Editable text"><div id="editable" contenteditable>Editable content</div></div>'
      const state = (window.regression = {
          clicks: 0,
          cancellations: 0,
        } as Window['regression']),
        card = document.querySelector<HTMLElement>('#card')!
      card.onclick = () => state.clicks++
      state.press = jolt.press(window.demo.runtime, card, { scale: 0.95 })
      state.outer = jolt.drag(
        window.demo.runtime,
        document.querySelector<HTMLElement>('#swipe')!,
        { axis: 'x', snap: [0], ...(enabled ? { dragFromPress: true } : {}) },
      )
      if (relations)
        window.demo.gestureRelations([
          { gesture: state.outer, other: state.press, relation: 'block' },
        ])
    },
    { enabled, relations },
  )
}

for (const relations of [false, true]) {
  test(`press descendants retain taps, lose clicks after drag and reset feedback (relations=${relations})`, async ({
    page,
  }) => {
    await pressFixture(page, true, relations)
    await page.locator('#card').click()
    expect(await page.evaluate(() => window.regression.clicks)).toBe(1)
    const b = (await page.locator('#card').boundingBox())!,
      x = b.x + 60,
      y = b.y + 60
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 4, y)
    await page.evaluate(() => window.demo.frame())
    expect(await page.evaluate(() => window.regression.outer!.position.x)).toBe(0)
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(x + i * 16, y)
      await page.evaluate(() => window.demo.frame())
    }
    expect(
      await page.evaluate(() => window.regression.outer!.position.x),
    ).toBeGreaterThan(140)
    expect(await page.evaluate(() => window.regression.press!.pressed)).toBe(false)
    await page.mouse.up()
    expect(await page.evaluate(() => window.regression.clicks)).toBe(1)
  })
}

for (const selector of ['#editor', '#editable']) {
  test(`press opt-in still refuses editable descendant ${selector}`, async ({ page }) => {
    await pressFixture(page)
    const b = (await page.locator(selector).boundingBox())!,
      x = b.x + 10,
      y = b.y + b.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 120, y, { steps: 10 })
    await page.evaluate(() => window.demo.frame())
    expect(await page.evaluate(() => window.regression.outer!.position.x)).toBe(0)
    await page.mouse.up()
  })
}

test('press descendant drag remains opt-in', async ({ page }) => {
  await pressFixture(page, false)
  const b = (await page.locator('#card').boundingBox())!,
    x = b.x + 50,
    y = b.y + 50
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 120, y, { steps: 10 })
  await page.evaluate(() => window.demo.frame())
  expect(await page.evaluate(() => window.regression.outer!.position.x)).toBe(0)
  await page.mouse.up()
  expect(await page.evaluate(() => window.regression.clicks)).toBe(1)
})

test('a jittered tap and keyboard activation keep the button action', async ({
  page,
}) => {
  await pressFixture(page, true, true)
  const b = (await page.locator('#card').boundingBox())!,
    x = b.x + 60,
    y = b.y + 60
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 4, y)
  await page.evaluate(() => window.demo.frame())
  await page.mouse.up()
  expect(await page.evaluate(() => window.regression.clicks)).toBe(1)
  await page.locator('#card').focus()
  await page.keyboard.press('Enter')
  expect(await page.evaluate(() => window.regression.clicks)).toBe(2)
})

test('real touch transfers implicit capture from a press descendant after slop', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'CDP supplies actual browser touch input on Chromium; mouse paths run in all three engines.',
  )
  await pressFixture(page)
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const b = (await page.locator('#card').boundingBox())!,
    x = b.x + 60,
    y = b.y + 60
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 1 }],
  })
  for (let i = 1; i <= 10; i++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + i * 16, y, id: 1 }],
    })
    await page.evaluate(() => window.demo.frame())
  }
  expect(await page.evaluate(() => window.regression.outer!.position.x)).toBeGreaterThan(
    140,
  )
  expect(await page.evaluate(() => window.regression.press!.pressed)).toBe(false)
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  expect(await page.evaluate(() => window.regression.clicks)).toBe(0)
  await session.detach()
})

for (const direction of ['ltr', 'rtl'] as const) {
  test(`size false still animates a move-only child (${direction})`, async ({ page }) => {
    const result = await page.evaluate(async (direction) => {
      const host = document.querySelector<HTMLElement>('#stage')!
      host.style.direction = direction
      host.innerHTML =
        '<div id="moving" style="width:160px;height:60px;background:#a7a4ff">Moving row</div>'
      const child = host.firstElementChild as HTMLElement
      const before = child.getBoundingClientRect(),
        positions: number[] = []
      const animation = jolt.animateLayout(
        window.demo.runtime,
        host,
        () => {
          child.style.marginTop = '80px'
        },
        { size: false, type: 'tween', duration: 300, ease: 'linear' },
      )
      let done = false
      void animation.finished.then(() => {
        done = true
      })
      do {
        await new Promise(requestAnimationFrame)
        positions.push(child.getBoundingClientRect().top - before.top)
      } while (!done && positions.length < 100)
      return { done, positions }
    }, direction)
    expect(result.done).toBe(true)
    expect(result.positions.some((y) => y > 5 && y < 75)).toBe(true)
    expect(result.positions.at(-1)).toBeCloseTo(80, 0)
  })
}
