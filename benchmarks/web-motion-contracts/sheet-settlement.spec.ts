import { expect, test, type Page } from '@playwright/test'
import type { demo } from './fixture.js'
import type {
  GestureRelations,
  WebBottomSheet,
  WebZoomable,
} from '../../src/web/public.js'
import type {} from '../web-shared/features.js'

declare global {
  interface Window {
    demo: typeof demo
    sheetTest: {
      sheet: WebBottomSheet
      photo: WebZoomable
      relation?: GestureRelations
      changes: unknown[]
      causes: unknown[]
      dismissals: number
      dismissed: unknown[]
    }
  }
}

const height = (page: Page) => page.evaluate(() => window.sheetTest.sheet.visibleHeight)

async function setup(page: Page, relation?: 'waitFor' | 'block', shade = false) {
  await page.goto('/')
  const options = { relation, shade }
  await page.evaluate(async ({ relation, shade }) => {
    await window.demo.setup('regression')
    const host = document.getElementById('stage')!
    host.innerHTML =
      (shade ? '<div id="shade"></div>' : '') +
      '<div id="panel"><div id="content"><div id="grip">Drag</div><h2>Details</h2><div id="photo-space"><img id="photo" alt="Example"></div></div></div>'
    const panel = document.getElementById('panel')!
    const content = document.getElementById('content')!
    const handle = document.getElementById('grip')!
    const viewport = document.getElementById('photo-space')!
    const image = document.getElementById('photo') as HTMLImageElement
    panel.style.padding = '0'
    content.style.height = '330px'
    viewport.style.cssText = 'position:absolute;top:0;right:0;width:50%;height:330px'
    image.src =
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="330"><rect width="400" height="330" fill="teal"/></svg>',
      )
    await image.decode()
    const changes: unknown[] = [],
      causes: unknown[] = [],
      dismissed: unknown[] = []
    const backdrop = document.getElementById('shade') ?? undefined
    if (backdrop) backdrop.style.cssText = 'position:absolute;inset:0'
    const sheet = jolt.bottomSheet(window.demo.runtime, panel, {
      host,
      backdrop,
      content,
      handle,
      scrollView: content,
      snap: [150, 'content'],
      spring: { duration: 800, bounce: 0 },
      execution: 'gestures',
      onChange: (point, cause) => {
        changes.push(point)
        causes.push([point, cause])
      },
      onDismiss: (cause) => {
        window.sheetTest.dismissals++
        dismissed.push(cause)
      },
    })
    const photo = jolt.zoomable(window.demo.runtime, image, { viewport, dismiss: false })
    window.sheetTest = { sheet, photo, changes, causes, dismissals: 0, dismissed }
    if (relation)
      window.sheetTest.relation = window.demo.gestureRelations([
        relation === 'waitFor'
          ? { gesture: sheet, other: photo, otherKind: 'tap', relation }
          : { gesture: photo, kind: 'tap', other: sheet, relation },
      ])
    sheet.open('content')
  }, options)
  await expect.poll(() => height(page)).toBe(330)
}

// Release a real pan at low velocity, then catch the spring while away from its target.
// Coordinates remain on the panel throughout the return (left: plain panel, right: photo).
async function catchReturn(page: Page, overPhoto = false) {
  const box = (await page.locator('#stage').boundingBox())!
  const x = box.x + 80
  const y = box.y + box.height - 240
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 64, { steps: 4 })
  await expect.poll(() => height(page)).toBeCloseTo(266, 0)
  // A release after the velocity sampling window selects the original stop.
  await page.waitForTimeout(110)
  await page.mouse.up()
  await page.waitForFunction(() => {
    const h = window.sheetTest.sheet.visibleHeight
    return h > 267 && h < 315
  })
  await page.mouse.move(
    box.x + (overPhoto ? box.width * 0.75 : 80),
    box.y + box.height - 110,
  )
  await page.mouse.down()
  const caught = await height(page)
  expect(caught).toBeGreaterThan(266)
  expect(caught).toBeLessThan(329)
  return caught
}

for (const long of [false, true]) {
  test(`sheet resumes its snap after a ${long ? 'long stationary contact' : 'tap'} catches the spring`, async ({
    page,
  }) => {
    await setup(page)
    const caught = await catchReturn(page)
    if (long) {
      await page.waitForTimeout(450)
      expect(await height(page)).toBe(caught)
    }
    await page.mouse.up()
    await expect.poll(() => height(page)).toBe(330)
    expect(await page.evaluate(() => window.sheetTest.changes)).toEqual(['content'])
  })
}

for (const relation of ['waitFor', 'block'] as const) {
  test(`double tap zooms the child and the sheet finishes its caught return (${relation})`, async ({
    page,
  }) => {
    await setup(page, relation)
    await catchReturn(page, true)
    await page.mouse.up()
    await page.mouse.down()
    await page.mouse.up()
    await expect
      .poll(() => page.evaluate(() => window.sheetTest.photo.state.scale))
      .toBe(2.5)
    await expect.poll(() => height(page)).toBe(330)
  })
}

test('a caught return that becomes a drag follows the contact and commits its new snap', async ({
  page,
}) => {
  await setup(page)
  const caught = await catchReturn(page)
  const box = (await page.locator('#stage').boundingBox())!
  await page.mouse.move(box.x + 80, box.y + box.height - 15, { steps: 4 })
  await expect.poll(() => height(page)).toBeCloseTo(caught - 95, 0)
  await page.waitForTimeout(110)
  await page.mouse.up()
  await expect.poll(() => height(page)).toBe(150)
  expect(await page.evaluate(() => window.sheetTest.changes)).toEqual(['content', 150])
})

test('owner pause during a catch holds the panel until play', async ({ page }) => {
  await setup(page)
  const caught = await catchReturn(page)
  await page.evaluate(() => window.sheetTest.sheet.pause())
  await page.mouse.up()
  await page.waitForTimeout(180)
  expect(await height(page)).toBeCloseTo(caught, 3)
  await page.evaluate(() => window.sheetTest.sheet.play())
  await expect.poll(() => height(page)).toBe(330)
})

test('newer snap, cancellation and dismissal own their settlement once', async ({
  page,
}) => {
  await setup(page)
  await catchReturn(page)
  await page.evaluate(() => {
    const { sheet } = window.sheetTest
    sheet.cancel()
    sheet.snapTo(150)
  })
  await page.mouse.up()
  await expect.poll(() => height(page)).toBe(150)
  await page.evaluate(() => window.sheetTest.sheet.dismiss())
  const box = (await page.locator('#stage').boundingBox())!
  await page.waitForFunction(() => window.sheetTest.sheet.visibleHeight < 145)
  await page.mouse.click(box.x + 80, box.y + box.height - 8)
  await expect.poll(() => page.evaluate(() => window.sheetTest.dismissals)).toBe(1)
  expect(await height(page)).toBe(0)
  expect(await page.evaluate(() => window.sheetTest.changes)).toEqual([
    'content',
    150,
    null,
  ])
})

test('remeasurement and relation teardown use current geometry, disposal retires the catch', async ({
  page,
}) => {
  await setup(page, 'waitFor')
  await catchReturn(page, true)
  await page.evaluate(() => {
    document.getElementById('content')!.style.height = '355px'
    window.sheetTest.sheet.remeasure()
    window.sheetTest.relation!.dispose()
  })
  await page.mouse.up()
  await expect.poll(() => height(page)).toBe(355)
  await page.evaluate(() => window.sheetTest.sheet.snapTo(150))
  await page.waitForFunction(() => window.sheetTest.sheet.visibleHeight < 345)
  const box = (await page.locator('#stage').boundingBox())!
  await page.mouse.move(box.x + 80, box.y + box.height - 50)
  await page.mouse.down()
  await page.evaluate(() => {
    window.sheetTest.sheet.dispose()
    document.getElementById('panel')!.style.transform = 'translateY(17px)'
  })
  await page.mouse.up()
  await page.evaluate(() => window.demo.frame())
  expect(
    await page
      .locator('#panel')
      .evaluate((panel) => new DOMMatrix(getComputedStyle(panel).transform).m42),
  ).toBe(17)
  expect(await page.evaluate(() => window.sheetTest.dismissals)).toBe(0)
})

test('enabling reduced motion during the catch makes release reach the current target immediately', async ({
  page,
}) => {
  await setup(page)
  await catchReturn(page)
  await page.evaluate(() => window.demo.runtime.configure({ reducedMotion: 'always' }))
  await page.mouse.up()
  expect(await height(page)).toBe(330)
  expect(await page.evaluate(() => window.sheetTest.changes)).toEqual(['content'])
})

test('callbacks report Escape as back, handle keys, a drag, the backdrop and calls', async ({
  page,
}) => {
  await setup(page, undefined, true)
  const dismissals = () => page.evaluate(() => window.sheetTest.dismissals)
  const reopen = async () => {
    await page.evaluate(() => window.sheetTest.sheet.open('content'))
    await expect.poll(() => height(page)).toBe(330)
  }
  await page.locator('#grip').focus()
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => height(page)).toBe(150)
  await page.keyboard.press('Escape')
  await expect.poll(dismissals).toBe(1)
  await reopen()
  const box = (await page.locator('#stage').boundingBox())!
  await page.mouse.move(box.x + 80, box.y + box.height - 300)
  await page.mouse.down()
  await page.mouse.move(box.x + 80, box.y + box.height - 4, { steps: 6 })
  await page.mouse.up()
  await expect.poll(dismissals).toBe(2)
  await reopen()
  await page.mouse.click(box.x + 80, box.y + 20)
  await expect.poll(dismissals).toBe(3)
  expect(await page.evaluate(() => window.sheetTest.causes)).toEqual([
    ['content', 'program'],
    [150, 'accessibility'],
    [null, 'back'],
    ['content', 'program'],
    [null, 'drag'],
    ['content', 'program'],
    [null, 'backdrop'],
  ])
  expect(await page.evaluate(() => window.sheetTest.dismissed)).toEqual([
    'back',
    'drag',
    'backdrop',
  ])
})
