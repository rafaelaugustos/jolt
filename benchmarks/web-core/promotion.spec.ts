import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!window.core)
})

for (const removed of [0, 1])
  test(`promotion waits for a suspended sibling when target ${removed} detaches`, async ({
    page,
  }) => {
    const result = await page.evaluate(async (index) => {
      const { createWebRuntime, targets, fullEngine, frame, read } = window.core
      const runtime = createWebRuntime(document, { reducedMotion: 'never' })
      const scope = runtime.scope()
      const pair = targets(2)
      const animation = scope.animate(pair, { x: [0, 100] }, { duration: 160 })
      scope.suspend()
      let settled = false
      void animation.finished.then(() => (settled = true))
      // Install the engine before the mutation observer delivers the removal.
      pair[index]!.remove()
      fullEngine(runtime)
      await frame()
      const suspended = { settled, paused: animation.paused, owned: scope.size }
      scope.resume()
      const completed = await animation.finished
      const end = read(pair[1 - index]!).x
      const remaining = scope.size
      runtime.dispose()
      return { suspended, completed, end, remaining }
    }, removed)
    expect(result.suspended).toEqual({ settled: false, paused: true, owned: 1 })
    expect(result.completed).toBe(false)
    expect(result.end).toBeCloseTo(100, 1)
    expect(result.remaining).toBe(0)
  })

test('a partial stop or takeover stays interrupted when the remaining tracks finish on the engine', async ({
  page,
}) => {
  const results = await page.evaluate(async () => {
    const { createWebRuntime, targets, fullEngine, read } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const scope = runtime.scope()
    const [first, second] = targets(2)
    const start = (element: HTMLElement) =>
      scope.animate(
        element,
        { x: [0, 100], y: [0, 80] },
        { duration: 160, ease: 'linear' },
      )
    const stopped = start(first!)
    const replaced = start(second!)
    scope.suspend()
    stopped.progress = 0.25
    stopped.stop(['x'])
    runtime.set(second!, { x: 45 })
    fullEngine(runtime)
    scope.resume()
    const completed = await Promise.all([stopped.finished, replaced.finished])
    const positions = [read(first!), read(second!)].map(({ x, y }) => [x, y])
    runtime.dispose()
    return { completed, positions }
  })
  expect(results.completed).toEqual([false, false])
  expect(results.positions).toEqual([
    [25, 80],
    [45, 80],
  ])
})
