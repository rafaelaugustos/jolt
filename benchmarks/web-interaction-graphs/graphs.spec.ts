import { test, expect, type Page } from '@playwright/test'
import type { Demo } from './fixture.js'
declare global {
  interface Window {
    demo: Demo
  }
}

const center = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))

async function drag(
  page: Page,
  selector: string,
  dx: number,
  dy: number,
  steps = 10,
  hold = 0,
  at = 0.5,
) {
  await center(page, selector)
  const box = (await page.locator(selector).boundingBox())!
  const x = box.x + box.width * at,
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

const pagerValue = (page: Page) => page.evaluate(() => window.demo.value('pager', 'x'))
const pagerLog = (page: Page) =>
  page.evaluate(() => window.demo.log.filter((line) => line.startsWith('pager')))

test('buttons move the controlled pager with its own spring and settle once', async ({
  page,
}) => {
  const width = await page.evaluate(() => window.demo.pagerWidth)
  await page.click('#next')
  await settled(page, 'pager', 'x', -width)
  await expect.poll(() => pagerLog(page)).toEqual(['pager settle 1'])
  await page.click('#next')
  await page.click('#next')
  await settled(page, 'pager', 'x', -3 * width)
  await expect.poll(() => pagerLog(page)).toEqual(['pager settle 1', 'pager settle 3'])
  await expect(page.locator('#indicator')).toHaveAttribute('aria-valuenow', '4')
  await expect(page.locator('#indicator')).toHaveAttribute('aria-valuetext', 'August')
  const offset = await page
    .locator('#indicator')
    .evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).m41)
  expect(offset).toBeCloseTo((3 * width) / 4, 0)
  expect(await page.evaluate(() => window.demo.events('pager'))).toBe(2)
  expect(await page.evaluate(() => window.demo.frames('pager'))).toBeGreaterThan(20)
})

test('a retarget keeps the velocity of the moving spring', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const width = window.demo.pagerWidth
    window.demo.to('pager', 'x', -3 * width)
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
    const before = window.demo.velocity('pager', 'x'),
      at = window.demo.value('pager', 'x')
    window.demo.to('pager', 'x', 0)
    return {
      before,
      after: window.demo.velocity('pager', 'x'),
      at,
      still: window.demo.value('pager', 'x'),
    }
  })
  expect(result.before).toBeLessThan(-200)
  expect(result.after).toBe(result.before)
  expect(result.still).toBe(result.at)
  await settled(page, 'pager', 'x', 0)
  await expect.poll(() => pagerLog(page)).toEqual(['pager settle 0'])
})

test('a drag reports the chosen month at release and springs back when rejected', async ({
  page,
}) => {
  const width = await page.evaluate(() => window.demo.pagerWidth)
  await drag(page, '#pager', -width * 0.7, 40, 10, 120, 0.85)
  await settled(page, 'pager', 'x', -width)
  await expect.poll(() => pagerLog(page)).toEqual(['pager change 1', 'pager settle 1'])
  await expect(page.locator('#pager-status')).toHaveText('June')
  await page.check('#lock')
  await drag(page, '#pager', -width * 0.7, 0, 10, 120, 0.85)
  await settled(page, 'pager', 'x', -width)
  await expect
    .poll(() => pagerLog(page))
    .toEqual(['pager change 1', 'pager settle 1', 'pager change 2', 'pager settle 1'])
  await expect(page.locator('#pager-status')).toHaveText('Kept June')
  expect(await page.evaluate(() => window.demo.index())).toBe(1)
})

test('a pan may start on a button inside the pager, and then that button does not click', async ({
  page,
}) => {
  const width = await page.evaluate(() => window.demo.pagerWidth)
  await page.click('button[data-month="May"]')
  expect(await page.evaluate(() => window.demo.clicks)).toEqual(['May'])
  await drag(page, 'button[data-month="May"]', -width * 0.55, 0, 10, 120)
  await settled(page, 'pager', 'x', -width)
  await page.waitForTimeout(100)
  expect(await page.evaluate(() => window.demo.clicks)).toEqual(['May'])
  await page.evaluate(() => window.demo.repager({ panFromPress: false }))
  expect(await pagerValue(page)).toBe(-width)
  await drag(page, 'button[data-month="June"]', width * 0.4, 0, 10, 120)
  await page.waitForTimeout(400)
  expect(await pagerValue(page)).toBe(-width)
  expect(await page.evaluate(() => window.demo.clicks)).toEqual(['May'])
})

test('the pager waits for the vertical chip drag it relates to', async ({ page }) => {
  await drag(page, '#chip', 0, 60, 10)
  await expect.poll(() => page.evaluate(() => window.demo.chipY())).toBeGreaterThan(40)
  expect(await pagerValue(page)).toBe(0)
  expect(await pagerLog(page)).toEqual([])
  const width = await page.evaluate(() => window.demo.pagerWidth)
  await drag(page, '#chip', -width * 0.7, 0, 10, 120)
  await settled(page, 'pager', 'x', -width)
  expect(await pagerLog(page)).toContain('pager change 1')
})

test('keyboard steps the tab indicator as an adjustable control', async ({ page }) => {
  const width = await page.evaluate(() => window.demo.pagerWidth)
  const pager = page.locator('#indicator')
  await expect(page.locator('#pager')).not.toHaveAttribute('role')
  await expect(page.getByRole('button', { name: 'Details' }).first()).toBeVisible()
  await expect(pager).toHaveAttribute('role', 'slider')
  await expect(pager).toHaveAttribute('aria-label', 'Month')
  await expect(pager).toHaveAttribute('aria-valuetext', 'May')
  await pager.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#pager-status')).toHaveText('June')
  await expect.poll(() => pagerLog(page)).toContain('pager settle 1')
  expect(await pagerValue(page)).toBe(-width)
  await page.keyboard.press('End')
  await expect.poll(() => pagerLog(page)).toContain('pager settle 3')
  await expect(pager).toHaveAttribute('aria-valuetext', 'August')
  await page.keyboard.press('Home')
  await expect.poll(() => pagerLog(page)).toContain('pager settle 0')
  expect(await pagerValue(page)).toBe(0)
  await expect
    .poll(() => pagerLog(page))
    .toEqual([
      'pager change 1',
      'pager settle 1',
      'pager change 3',
      'pager settle 3',
      'pager change 0',
      'pager settle 0',
    ])
})

test('a short pan measures release velocity from the contact on both axes', async ({
  page,
}) => {
  const velocity = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('#frame')!
    el.setPointerCapture = () => {}
    el.hasPointerCapture = () => false
    const start = performance.now()
    const emit = (type: string, x: number, y: number, ms: number) => {
      const event = new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        pointerType: 'touch',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX: x,
        clientY: y,
      })
      Object.defineProperty(event, 'timeStamp', { value: start + ms })
      el.dispatchEvent(event)
    }
    emit('pointerdown', 250, 180, 0)
    emit('pointermove', 230, 170, 20)
    emit('pointermove', 210, 160, 40)
    emit('pointerup', 210, 160, 42)
    return ['x', 'y'].map((axis) => window.demo.velocity('cropper', axis))
  })
  expect(velocity).toEqual([-1000, -500])
})

test('two contacts pinch and rotate the cropper inside its rules', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const el = document.querySelector<HTMLElement>('#frame')!,
      box = el.getBoundingClientRect()
    el.setPointerCapture = () => {}
    el.hasPointerCapture = () => false
    const emit = (type: string, id: number, x: number, y: number) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: id,
          pointerType: 'touch',
          isPrimary: id === 1,
          button: 0,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: box.left + x,
          clientY: box.top + y,
        }),
      )
    const frame = () => new Promise(requestAnimationFrame)
    emit('pointerdown', 1, 150, 110)
    emit('pointerdown', 2, 250, 110)
    for (let i = 1; i <= 10; i++) {
      const angle = (i * 9 * Math.PI) / 180,
        radius = 50 + i * 5
      emit(
        'pointermove',
        1,
        200 - Math.cos(angle) * radius,
        110 - Math.sin(angle) * radius,
      )
      emit(
        'pointermove',
        2,
        200 + Math.cos(angle) * radius,
        110 + Math.sin(angle) * radius,
      )
      await frame()
    }
    await new Promise((resolve) => setTimeout(resolve, 120))
    const held = {
      scale: window.demo.value('cropper', 'scale'),
      angle: window.demo.value('cropper', 'angle'),
    }
    emit('pointerup', 2, 300, 210)
    emit('pointerup', 1, 100, 10)
    return held
  })
  expect(result.scale).toBeCloseTo(2, 1)
  expect(result.angle).toBeCloseTo(90, 0)
  await settled(page, 'cropper', 'angle', 90)
  await expect
    .poll(() =>
      page.evaluate(() => window.demo.log.filter((line) => line.startsWith('cropper'))),
    )
    .toEqual(['cropper turned 90', 'cropper zoomed 2.00'])
  const matrix = await page
    .locator('#photo')
    .evaluate((node) => new DOMMatrix(getComputedStyle(node).transform))
  expect(Math.hypot(matrix.a, matrix.b)).toBeCloseTo(2, 1)
  expect(Math.atan2(matrix.b, matrix.a) * (180 / Math.PI)).toBeCloseTo(90, 0)
})

test('real Chromium two-finger touch pinches the cropper', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Playwright injects trusted multi-touch through Chromium CDP only; the other engines run the synthetic two-contact test.',
  )
  await center(page, '#frame')
  const session = await page.context().newCDPSession(page),
    box = (await page.locator('#frame').boundingBox())!
  const point = (id: number, x: number, y: number) => ({
    id,
    x: box.x + x,
    y: box.y + y,
    radiusX: 4,
    radiusY: 4,
    force: 1,
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [point(1, 150, 110), point(2, 250, 110)],
  })
  for (let i = 1; i <= 8; i++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [point(1, 150 - i * 6, 110), point(2, 250 + i * 6, 110)],
    })
    await page.waitForTimeout(20)
  }
  const scale = await page.evaluate(() => window.demo.value('cropper', 'scale'))
  expect(scale).toBeGreaterThan(1.8)
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await session.detach()
  await expect
    .poll(() =>
      page.evaluate(() => window.demo.log.filter((line) => line.startsWith('cropper'))),
    )
    .toEqual([expect.stringMatching(/^cropper zoomed /)])
})

test('a divider starts at the pointer, follows it and reports where it rests', async ({
  page,
}) => {
  await center(page, '#compare')
  const box = (await page.locator('#compare').boundingBox())!
  await page.mouse.click(box.x + 60, box.y + 30)
  await expect
    .poll(() => page.evaluate(() => window.demo.log))
    .toEqual(['divider change 60', 'divider settle 60'])
  await page.mouse.move(box.x + 200, box.y + 30)
  await page.mouse.down()
  await page.mouse.move(box.x + 260, box.y + 30, { steps: 6 })
  expect(await page.evaluate(() => window.demo.value('compare', 'split'))).toBeCloseTo(
    260,
    0,
  )
  await page.waitForTimeout(120)
  await page.mouse.up()
  await expect
    .poll(() => page.evaluate(() => window.demo.log))
    .toEqual([
      'divider change 60',
      'divider settle 60',
      'divider change 260',
      'divider settle 260',
    ])
  expect(await page.evaluate(() => window.demo.value('compare', 'split'))).toBe(260)
  const offset = await page
    .locator('#divider')
    .evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).m41)
  expect(offset).toBeCloseTo(260, 0)
})
