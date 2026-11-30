import { expect, test } from '@playwright/test'

test('a synthetic sensor replay stops, is replaced, and releases its cached scene', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/playground/#/checks/field?lang=en')
  const manual = page.locator('#sensor-manual')
  const outcome = page.locator('#sensor-outcome')
  await manual.click()
  await page.locator('#sensor-advance-100').click()
  await page.locator('#sensor-stop').click()
  await expect(outcome).toHaveText('stopped')
  await manual.click()
  await page.locator('#sensor-advance-300').click()
  await expect(outcome).toHaveText('finished')
  await manual.click()
  await manual.click()
  await expect(outcome).toHaveText('stopped')
  await page.locator('#sensor-advance-300').click()
  await expect(outcome).toHaveText('finished')
  await expect(page.locator('#sensor-error')).toBeEmpty()

  const replay = page.locator('#field-replay')
  const toggle = page.locator('#field-check-toggle')
  await replay.click()
  await toggle.click()
  await expect(replay).toHaveCount(0)
  await toggle.click()
  await replay.click()
  await expect(page.locator('#field-source')).toHaveText(
    'Source: sample, not this device',
  )
  await replay.click()
  await page.locator('#field-check-leave').click()
  await expect(page).toHaveURL(/#\/showcase$/)
  await expect(replay).toHaveCount(0)
  expect(errors).toEqual([])
})

test('carousel keyboard and nested editor keep their own activation and selection', async ({
  page,
  browserName,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/playground/#/checks/gesture-relations?lang=en')
  const card = page.locator('#relation-slide-harbor')
  const state = page.locator('#relation-carousel-state')
  const action = card.getByRole('button', { name: 'Open Harbor walk' })
  await action.focus()
  await page.keyboard.press('Enter')
  await expect(state).toHaveText('harbor · opened harbor')
  await page.keyboard.press('Space')
  await expect(state).toHaveText('harbor · opened harbor,harbor')

  // Model a consumer's slotted native HTML editor in the actual MCard/MCarousel.
  // The field is a sibling of the card action, so it remains independently focusable.
  await card.evaluate((card) => {
    const content = card.querySelector('.m-card-content')!
    const input = document.createElement('input')
    input.setAttribute('aria-label', 'Trip notes')
    input.style.cssText =
      'position:absolute;top:12px;left:12px;z-index:2;width:75%;font:18px monospace;user-select:text'
    input.value = 'Keep the harbor itinerary'
    content.append(input)
  })
  const editor = card.getByRole('textbox', { name: 'Trip notes' })
  await editor.scrollIntoViewIfNeeded()
  const field = (await editor.boundingBox())!
  const y = field.y + field.height / 2
  await page.mouse.move(field.x + 8, y)
  await page.mouse.down()
  await page.mouse.move(field.x + field.width * 0.75, y, { steps: 8 })
  await page.mouse.up()
  await expect(editor).toBeFocused()
  expect(
    await editor.evaluate(
      (field: HTMLInputElement) =>
        (field.selectionEnd ?? 0) - (field.selectionStart ?? 0),
    ),
  ).toBeGreaterThan(0)
  await page.keyboard.type('Edited')
  await expect(editor).toHaveValue(/Edited/)
  await expect(state).toHaveText('harbor · opened harbor,harbor')

  if (browserName === 'chromium') {
    // CDP supplies a trusted touch stream, including the implicit capture transfer.
    const session = await page.context().newCDPSession(page)
    try {
      const box = (await card.boundingBox())!
      const x = Math.round(box.x + box.width * 0.8)
      const y = Math.round(box.y + box.height * 0.8)
      const start = () =>
        session.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x, y, id: 1 }],
        })
      const end = () =>
        session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await start()
      await end()
      await expect(state).toHaveText('harbor · opened harbor,harbor,harbor')
      await start()
      for (let step = 1; step <= 10; step++) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x - step * 17, y, id: 1 }],
        })
      }
      await end()
      await expect(state).toHaveText('ridge · opened harbor,harbor,harbor')
    } finally {
      await session.detach()
    }
  }
  expect(errors).toEqual([])
})

test('cached drawing edits update the original SVG and final route disposal removes its layer', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/playground/#/showcase/glyph?lang=en')
  await page.getByRole('tab', { name: 'Constellation' }).click()
  const sky = page.locator('#glyph-sky')
  const status = page.locator('#glyph-sky-status')
  await expect(status).toHaveText('105 · 1')
  const saved = await sky.evaluateHandle((host) => {
    const svg = host.querySelector('svg')!
    const paths = [...svg.querySelectorAll('path')]
    return {
      host,
      svg,
      paths,
      before: paths.map((p) => p.getAttribute('d')),
      shuffle: document.querySelector<HTMLElement>('#glyph-shuffle')!,
    }
  })
  await page.getByRole('tab', { name: 'Shape' }).click()
  expect(await saved.evaluate(({ host }) => host.isConnected)).toBe(false)
  // Invoke the catalog's existing edit action while Vue has parked its view. This
  // represents a model change while cached, not a user interacting with hidden UI.
  await saved.evaluate(({ shuffle }) => shuffle.click())
  expect(
    await saved.evaluate(({ paths, before }) =>
      paths.every((p, i) => p.getAttribute('d') === before[i]),
    ),
  ).toBe(true)
  await page.getByRole('tab', { name: 'Constellation' }).click()
  await expect(status).toHaveText('105 · 1')
  await expect
    .poll(() =>
      saved.evaluate(
        ({ host, svg, paths, before }) =>
          host.isConnected &&
          host.querySelector('svg') === svg &&
          svg.querySelectorAll('path').length === paths.length &&
          [...svg.querySelectorAll('path')].some(
            (p, i) => p.getAttribute('d') !== before[i],
          ),
      ),
    )
    .toBe(true)
  await page.getByRole('tab', { name: 'Shape' }).click()
  await page.getByRole('button', { name: '← Showcase' }).click()
  await expect
    .poll(() =>
      saved.evaluate(
        ({ host, svg }) => !host.isConnected && !host.contains(svg) && !svg.isConnected,
      ),
    )
    .toBe(true)
  await saved.dispose()
  expect(errors).toEqual([])
})
