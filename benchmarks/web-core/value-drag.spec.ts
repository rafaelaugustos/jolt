import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!window.core)
})

for (const engine of ['core', 'before', 'during'] as const) {
  test(
    'one-axis input keeps its borrowed value and releases on ' + engine,
    async ({ page }) => {
      await page.evaluate((engine) => {
        const { createWebRuntime, motionValue, dragValue, bind, fullEngine, targets } =
          window.core
        const runtime = createWebRuntime(document)
        if (engine === 'before') fullEngine(runtime)
        const [target, bar] = targets(2)
        const value = motionValue(runtime, 0)
        bind(runtime, bar!, { x: value })
        const drag = dragValue(runtime, target!, {
          value,
          axis: 'x',
          bounds: { left: 0, right: 180 },
          snap: [0, 160],
          onMove: ({ x }) => {
            document.body.dataset.x = String(x)
          },
          onRelease: ({ target }) => {
            document.body.dataset.release = String(target.x)
          },
          onSettle: () => {
            document.body.dataset.end = String(value.get())
          },
        })
        if (engine === 'during')
          target!.addEventListener('pointermove', () => {
            if (drag.dragging) fullEngine(runtime)
          })
        document.addEventListener('end-test', () => {
          runtime.release(target!)
          document.body.dataset.released = String(drag.disposed)
          value.set(12)
          runtime.dispose()
        })
      }, engine)
      const handle = page.locator('.target').first()
      const box = (await handle.boundingBox())!
      await page.mouse.move(box.x + 22, box.y + 24)
      await page.mouse.down()
      await page.mouse.move(box.x + 162, box.y + 24, { steps: 12 })
      await expect
        .poll(() => page.evaluate(() => Number(document.body.dataset.x)))
        .toBeGreaterThan(100)
      await expect
        .poll(() =>
          page
            .locator('.target')
            .last()
            .evaluate((el) => window.core.read(el).x),
        )
        .toBeGreaterThan(100)
      await page.mouse.up()
      await expect(page.locator('body')).toHaveAttribute('data-release', '160')
      await expect
        .poll(() => page.evaluate(() => Number(document.body.dataset.end)))
        .toBeCloseTo(160)
      await page.evaluate(() => document.dispatchEvent(new Event('end-test')))
      await expect(page.locator('body')).toHaveAttribute('data-released', 'true')
      await expect(handle).toHaveCSS('touch-action', 'auto')
    },
  )
}

test('scopes, value ownership and disconnected targets release input', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { createWebRuntime, motionValue, dragValue, targets, frame } = window.core
    const runtime = createWebRuntime(document)
    const other = createWebRuntime(document)
    const [target] = targets()
    const value = motionValue(runtime, 0)
    const bad = (fn: () => unknown) => {
      try {
        fn()
        return false
      } catch {
        return true
      }
    }
    const config = { axis: 'x' as const, value }
    const invalid = [
      bad(() => dragValue(other, target!, config)),
      bad(() => dragValue(runtime, target!, { ...config, release: 'decay' as never })),
      bad(() => dragValue(runtime, target!, { ...config, axis: 'both' as never })),
    ]
    const scope = runtime.scope()
    const first = dragValue(scope, target!, config)
    invalid.push(bad(() => dragValue(runtime, target!, config)))
    scope.dispose()
    const next = dragValue(runtime, target!, config)
    target!.remove()
    await frame()
    const detached = next.disposed
    document.body.append(target!)
    const last = dragValue(runtime, target!, config)
    value.dispose()
    runtime.dispose()
    other.dispose()
    return { invalid, disposed: [first.disposed, detached, last.disposed] }
  })
  expect(result).toEqual({
    invalid: [true, true, true, true],
    disposed: [true, true, true],
  })
})
