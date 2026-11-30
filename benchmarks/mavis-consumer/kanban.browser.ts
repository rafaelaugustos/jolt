import { expect, test } from '@playwright/test'

test('Kanban keeps the moving card under its grip as the board widens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 })
  // Run before the catalog installs any capture listeners. The second observer
  // below runs after the layout owner in the same physical pointerdown.
  await page.addInitScript(() => {
    window.addEventListener(
      'pointerdown',
      (event) => {
        const grip = (event.target as Element).closest<HTMLElement>(
          '[data-kanban-handle="web"]',
        )
        const column = grip?.closest('[data-kanban-column]')
        if (!grip || !column) return
        const matrix = new DOMMatrixReadOnly(getComputedStyle(column).transform)
        const rect = grip.getBoundingClientRect()
        grip.dataset.grab = JSON.stringify({
          dx: event.clientX - (rect.left + rect.width / 2),
          dy: event.clientY - (rect.top + rect.height / 2),
          x: matrix.e,
          y: matrix.f,
        })
      },
      true,
    )
  })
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
  const settledGrip = (await grip.boundingBox())!
  const contact = {
    x: Math.round(settledGrip.x + settledGrip.width / 2),
    y: Math.round(settledGrip.y + settledGrip.height / 2 + 15),
  }
  await page.setViewportSize({ width: 680, height: 1100 })
  await waitForLayout('column')
  await page.setViewportSize({ width: 1440, height: 1100 })
  // Tap a real moving grip. Capture the actual down point relative to it before
  // the board's pointerdown capture listener can change any layout geometry.
  // Preposition the pointer before the grip passes underneath. Moving it after
  // sampling the frame can miss the moving button on a busy WebKit runner.
  await page.mouse.move(contact.x, contact.y)
  await grip.evaluate(async (handle, point) => {
    const column = handle.closest('[data-kanban-column]') as HTMLElement
    const deadline = performance.now() + 3000
    while (performance.now() < deadline) {
      await new Promise(requestAnimationFrame)
      const rect = handle.getBoundingClientRect()
      const m = new DOMMatrixReadOnly(getComputedStyle(column).transform)
      if (
        getComputedStyle(column.parentElement!).flexDirection !== 'row' ||
        Math.abs(m.f) < 10 ||
        Math.abs(m.f) > 30 ||
        Math.abs(point.y - (rect.top + rect.height / 2)) > 5 ||
        !handle.contains(document.elementFromPoint(point.x, point.y))
      )
        continue
      window.addEventListener(
        'pointerdown',
        (event) => {
          if (!event.composedPath().includes(handle)) return
          const layout = new DOMMatrixReadOnly(getComputedStyle(column).transform)
          handle.dataset.captureEnd = JSON.stringify({ x: layout.e, y: layout.f })
        },
        { capture: true, once: true },
      )
      return
    }
    throw new Error('The responsive column did not present an in-flight translation.')
  }, contact)
  await page.mouse.down()
  const captured = await grip.getAttribute('data-grab')
  expect(captured).toBeTruthy()
  const { dx, dy, ...first } = JSON.parse(captured!)
  const last = JSON.parse((await grip.getAttribute('data-capture-end'))!)
  expect(Math.abs(first.y)).toBeGreaterThan(1)
  // The card deliberately leans under drag. Measure the column independently
  // so that decoration cannot conceal a jump when the layout changes owner.
  const [held, next] = await source.evaluate(async (node) => {
    const position = () => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform)
      return { x: matrix.e, y: matrix.f }
    }
    const held = position()
    await new Promise(requestAnimationFrame)
    return [held, position()] as const
  })
  // WebKit can advance its compositor between consecutive capture listeners.
  // Check the distance to the measured capture interval, then require the
  // adopted translation to stay still until the pointer moves.
  const vx = last.x - first.x,
    vy = last.y - first.y
  const lengthSquared = vx * vx + vy * vy
  const projection = lengthSquared
    ? ((held.x - first.x) * vx + (held.y - first.y) * vy) / lengthSquared
    : 0
  const t = Math.max(0, Math.min(1, projection))
  expect(Math.hypot(held.x - first.x - t * vx, held.y - first.y - t * vy)).toBeLessThan(
    0.25,
  )
  expect(Math.hypot(next.x - held.x, next.y - held.y)).toBeLessThan(0.25)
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
