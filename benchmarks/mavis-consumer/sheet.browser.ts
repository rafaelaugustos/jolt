import { expect, test } from '@playwright/test'

for (const childWins of [false, true]) {
  test(`caught sheet resumes after ${childWins ? 'child double-tap' : 'heading tap'}`, async ({
    page,
  }) => {
    await page.goto('/playground/#/checks/gesture-relations?lang=en')
    await page.locator('#relation-open-photo').click()
    const panel = page.locator('.m-sheet-panel')
    const photo = page.locator('#relation-photo')
    await expect(page.locator('#relation-photo-link')).toHaveText('photo connected')
    const offset = () =>
      panel.evaluate((e) => new DOMMatrixReadOnly(getComputedStyle(e).transform).m42)
    // Establish rest independently of the contact we will interrupt.
    await expect
      .poll(async () => {
        const previous = await offset()
        await page.waitForTimeout(100)
        return previous === (await offset())
      })
      .toBe(true)
    const rest = await offset()
    const box = (await panel.getByRole('slider').boundingBox())!
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 64, { steps: 8 })
    await expect.poll(offset).toBeGreaterThan(rest + 40)
    // Release from a displaced, stationary pointer. This avoids dismissal velocity.
    await page.waitForTimeout(120)
    await page.mouse.up()
    const hit = childWins
      ? photo
      : panel.getByRole('heading', { name: 'Above the clouds' })
    const target = (await hit.boundingBox())!
    const px = target.x + target.width / 2,
      py = target.y + target.height / 2
    await page.mouse.move(px, py)
    await page.mouse.down()
    expect(
      Math.abs((await offset()) - rest),
      'the contact caught an in-flight return',
    ).toBeGreaterThan(1)
    await page.mouse.up()
    if (childWins) {
      await page.mouse.down({ clickCount: 2 })
      await page.mouse.up({ clickCount: 2 })
      await expect
        .poll(() =>
          photo
            .locator('img')
            .evaluate((e) => new DOMMatrixReadOnly(getComputedStyle(e).transform).a),
        )
        .toBeGreaterThan(2)
    }
    await expect.poll(offset).toBeCloseTo(rest, 0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.locator('#relation-photo-link')).toHaveText('photo waiting')
  })
}
