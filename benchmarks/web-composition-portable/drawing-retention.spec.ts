import { expect, test, type Page } from '@playwright/test'
import type {} from './fixture.js'
import type {} from '../web-shared/features.js'
import { drawingOptions } from './drawing-retention.js'
const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  errors.set(page, [])
  page.on('pageerror', (e) => errors.get(page)!.push(e.message))
  await page.goto('/?scene=drawing')
  await page.waitForFunction(() => !!window.composition?.batch.drawing)
})
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([])
})

test('drawBatch keeps the same SVG nodes through actual Vue KeepAlive and disposes on cached unmount', async ({
  page,
}) => {
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Cache / restore chart', exact: true }).click()
    await expect(page.locator('#batch-status')).toContainText('Cached')
    await page.evaluate(() => new Promise(requestAnimationFrame))
    expect(
      await page.evaluate(() => ({
        disposed: window.composition.batch.drawing.disposed,
        attached: window.composition.batch.drawing.snapshot().attached,
      })),
    ).toEqual({ disposed: false, attached: false })
    await page.getByRole('button', { name: 'Cache / restore chart', exact: true }).click()
    await expect(page.locator('#batch-host path')).toHaveCount(3)
    expect(
      await page.evaluate(() => {
        const batch = window.composition.batch
        return [...batch.target.querySelectorAll('path')].every(
          (node, i) => node === batch.originals[i],
        )
      }),
    ).toBe(true)
  }
  await page.getByRole('button', { name: 'Cache / restore chart', exact: true }).click()
  await page.getByRole('button', { name: 'Unmount chart', exact: true }).click()
  expect(
    await page.evaluate(() => {
      const batch = window.composition.batch
      batch.drawing.dispose()
      batch.drawing.resume()
      return {
        ...batch.counts(),
        ended: batch.drawing.disposed,
        items: batch.drawing.snapshot().items,
        layers: batch.target.childElementCount,
        position: batch.target.style.position,
      }
    }),
  ).toEqual({ created: 1, disposed: 1, ended: true, items: 0, layers: 0, position: '' })
})

test('cached set and update coalesce without DOM writes and paint on reactivation', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const batch = window.composition.batch,
      before = batch.target.innerHTML
    await batch.toggle()
    await new Promise(requestAnimationFrame)
    const records: MutationRecord[] = []
    const observer = new MutationObserver((next) => records.push(...next))
    observer.observe(batch.target, { subtree: true, attributes: true, childList: true })
    batch.update()
    let invalid = false
    try {
      batch.drawing.update([
        { id: 'bar-0', style: 'missing', kind: 'circle', cx: 0, cy: 0, radius: 2 },
      ])
    } catch {
      invalid = true
    }
    await Promise.resolve()
    const cached = {
      unchanged: before === batch.target.innerHTML,
      mutations: records.length,
      items: batch.drawing.snapshot().items,
      suspended: batch.drawing.suspended,
      invalid,
    }
    observer.disconnect()
    await batch.toggle()
    await new Promise(requestAnimationFrame)
    return {
      cached,
      changed: before !== batch.target.innerHTML,
      d: batch.target.querySelector('path')!.getAttribute('d'),
      counts: batch.counts(),
      attached: batch.drawing.snapshot().attached,
    }
  })
  expect(result.cached).toEqual({
    unchanged: true,
    mutations: 0,
    items: 3,
    suspended: true,
    invalid: true,
  })
  expect(result.changed).toBe(true)
  expect(result.d).toMatch(/^M35 40/)
  expect(result.counts).toEqual({ created: 1, disposed: 0 })
  expect(result.attached).toBe(true)
})

for (const unload of [undefined, 'stop'] as const) {
  test(`default disposal remains unchanged with unload=${String(unload)}`, async ({
    page,
  }) => {
    const result = await page.evaluate(
      async (options) => {
        const runtime = window.composition.runtime,
          target = document.createElement('div')
        document.body.append(target)
        const drawing = jolt.drawBatch(runtime, target, options)
        drawing.suspend()
        target.remove()
        await new Promise(requestAnimationFrame)
        document.body.append(target)
        drawing.resume()
        return {
          disposed: drawing.disposed,
          nodes: target.childElementCount,
          items: drawing.snapshot().items,
        }
      },
      { ...drawingOptions(), unload },
    )
    expect(result).toEqual({ disposed: true, nodes: 0, items: 0 })
  })
}

test('retention survives runtime surface release and defers writes until manual and visibility holds end', async ({
  page,
}) => {
  const result = await page.evaluate(async (options) => {
    const runtime = window.composition.runtime,
      target = document.createElement('div')
    document.body.append(target)
    const drawing = jolt.drawBatch(runtime, target, options),
      before = target.innerHTML
    runtime.set(target, { opacity: 0.8 })
    drawing.suspend()
    target.remove()
    // Commands before the MutationObserver delivers must also respect detachment.
    drawing.set({ items: options.items.slice(0, 1) })
    await new Promise(requestAnimationFrame)
    const retained = !drawing.disposed && target.innerHTML === before
    document.body.append(target)
    await new Promise(requestAnimationFrame)
    const stillHeld = target.innerHTML === before
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    target.remove()
    drawing.resume()
    document.body.append(target)
    await new Promise(requestAnimationFrame)
    const stillHidden = target.innerHTML === before
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
    const count = target.querySelectorAll('path').length
    runtime.release(target)
    drawing.dispose()
    return {
      retained,
      stillHeld,
      stillHidden,
      count,
      disposed: drawing.disposed,
      nodes: target.childElementCount,
    }
  }, drawingOptions())
  expect(result).toEqual({
    retained: true,
    stillHeld: true,
    stillHidden: true,
    count: 1,
    disposed: true,
    nodes: 0,
  })
})

test('retention crosses shadow-root caching and runtime disposal releases a detached owner', async ({
  page,
}) => {
  const result = await page.evaluate(async (options) => {
    const runtime = window.composition.helpers.createWebRuntime(document)
    const container = document.createElement('div'),
      target = document.createElement('div')
    document.body.append(container)
    const shadow = container.attachShadow({ mode: 'closed' })
    shadow.append(target)
    const drawing = jolt.drawBatch(runtime, target, options),
      svg = target.querySelector('svg')
    container.remove()
    await new Promise(requestAnimationFrame)
    drawing.update([
      {
        id: options.items[0]!.id,
        style: 'bars',
        kind: 'circle',
        cx: 80,
        cy: 80,
        radius: 20,
      },
    ])
    document.body.append(container)
    await new Promise(requestAnimationFrame)
    const restored =
      !drawing.disposed &&
      drawing.snapshot().attached &&
      target.querySelector('svg') === svg
    container.remove()
    await new Promise(requestAnimationFrame)
    runtime.dispose()
    runtime.dispose()
    return {
      restored,
      disposed: drawing.disposed,
      children: target.childElementCount,
      position: target.style.position,
    }
  }, drawingOptions())
  expect(result).toEqual({ restored: true, disposed: true, children: 0, position: '' })
})

for (const damage of ['layer', 'svg', 'document'] as const) {
  test(`retention does not keep a corrupted ${damage} owner alive`, async ({ page }) => {
    const result = await page.evaluate(
      async ({ options, damage }) => {
        const runtime = window.composition.runtime,
          target = document.createElement('div')
        document.body.append(target)
        const drawing = jolt.drawBatch(runtime, target, options)
        target.remove()
        await new Promise(requestAnimationFrame)
        if (damage === 'layer') target.firstElementChild!.remove()
        else if (damage === 'svg') target.querySelector('svg')!.remove()
        else document.implementation.createHTMLDocument().adoptNode(target)
        await new Promise(requestAnimationFrame)
        let rejected = false
        try {
          drawing.set({ items: [] })
        } catch {
          rejected = true
        }
        return {
          disposed: drawing.disposed,
          rejected,
          children: target.childElementCount,
        }
      },
      { options: drawingOptions(), damage },
    )
    expect(result).toEqual({ disposed: true, rejected: true, children: 0 })
  })
}

test('invalid unload policies reject before acquiring a surface', async ({ page }) => {
  const result = await page.evaluate((options) => {
    const target = document.createElement('div'),
      runtime = window.composition.runtime
    document.body.append(target)
    let rejected = false
    try {
      jolt.drawBatch(runtime, target, { ...options, unload: 'retain' as 'pause' })
    } catch {
      rejected = true
    }
    const clean = target.childElementCount === 0 && target.style.position === ''
    const drawing = jolt.drawBatch(runtime, target, options)
    drawing.dispose()
    return { rejected, clean }
  }, drawingOptions())
  expect(result).toEqual({ rejected: true, clean: true })
})
