import { expect, test } from '@playwright/test'

test('Kanban keeps the moving card under its grip as the board widens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 })
  await page.goto('/playground/#/preview/kanban?lang=en')
  const grip = page.locator('[data-kanban-handle="web"]')
  const source = page.locator('[data-kanban-column="making"]')
  const destination = page.locator('[data-kanban-column="done"]')
  await expect(grip).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  async function waitForLayout(direction: string) {
    await expect
      .poll(() =>
        source.evaluate((node) => getComputedStyle(node.parentElement!).flexDirection),
      )
      .toBe(direction)
    await expect
      .poll(() =>
        source.evaluate(
          (node) => node.parentElement!.getAnimations({ subtree: true }).length,
        ),
      )
      .toBe(0)
  }
  await waitForLayout('row')
  const target = (await destination.boundingBox())!
  await page.setViewportSize({ width: 680, height: 1100 })
  await waitForLayout('column')
  await page.setViewportSize({ width: 1440, height: 1100 })
  // Tap a real moving grip. Capture the actual down point relative to it before
  // the board's pointerdown capture listener can change any layout geometry.
  const from = await grip.evaluate(async (handle) => {
    const column = handle.closest('[data-kanban-column]') as HTMLElement
    const deadline = performance.now() + 3000
    while (performance.now() < deadline) {
      await new Promise(requestAnimationFrame)
      const rect = handle.getBoundingClientRect()
      const m = new DOMMatrixReadOnly(getComputedStyle(column).transform)
      if (
        getComputedStyle(column.parentElement!).flexDirection !== 'row' ||
        Math.abs(m.f) < 15 ||
        Math.abs(m.f) > 80
      )
        continue
      document.addEventListener(
        'pointerdown',
        (event) => {
          if (!event.composedPath().includes(handle)) return
          const captured = handle.getBoundingClientRect()
          handle.dataset.grab = JSON.stringify({
            dx: event.clientX - (captured.left + captured.width / 2),
            dy: event.clientY - (captured.top + captured.height / 2),
            travel: Math.abs(new DOMMatrixReadOnly(getComputedStyle(column).transform).f),
          })
        },
        { capture: true, once: true },
      )
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 - 6 }
    }
    throw new Error('The responsive column did not present an in-flight translation.')
  })
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  const captured = await grip.getAttribute('data-grab')
  expect(captured).toBeTruthy()
  const { dx, dy, travel } = JSON.parse(captured!)
  expect(travel).toBeGreaterThan(1)
  const x = target.x + target.width / 2,
    y = target.y + target.height / 2
  await page.mouse.move(x, y, { steps: 16 })
  await expect
    .poll(async () => {
      const rect = (await grip.boundingBox())!
      return Math.hypot(
        rect.x + rect.width / 2 + dx - x,
        rect.y + rect.height / 2 + dy - y,
      )
    })
    .toBeLessThan(8)
  await page.mouse.up()
  await expect(page.locator('#kanban-result')).toHaveText('web:done')
  await expect(page.locator('#kanban-order')).toContainText('web:done')
  await expect(page.locator('[data-kanban-gap]')).toHaveCount(0)
})
