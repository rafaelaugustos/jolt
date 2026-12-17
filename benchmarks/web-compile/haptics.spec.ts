import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!window.compile)
})

test('a compiled click starts motion and requests a cue in the same event', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => {
    const button = document.createElement('button')
    button.className = 'field'
    button.textContent = 'Try'
    document.body.append(button)
    Object.defineProperty(navigator, 'userActivation', {
      configurable: true,
      value: { hasBeenActive: true },
    })
    Object.defineProperty(navigator, 'vibrate', {
      value(ms: number) {
        button.dataset.cue = String(ms)
        button.dataset.running = String(button.getAnimations().length)
        return true
      },
    })
    document.addEventListener('click', () => {
      button.dataset.beforeReturn = button.dataset.cue
    })
  })
  await page.addScriptTag({ type: 'module', url: '/haptic.js' })
  const field = page.locator('.field')
  await field.click()
  expect(await field.getAttribute('data-before-return')).toBe('10')
  expect(Number(await field.getAttribute('data-running'))).toBeGreaterThan(0)
  await field.evaluate((node) => node.removeAttribute('data-cue'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await field.click()
  expect(await field.getAttribute('data-cue')).toBeNull()
})

test('compiled and core requests keep identical browser and accessibility guards', async ({
  page,
}) => {
  const statuses = await page.evaluate(() => {
    const { compiledRuntime, compiledHaptic, createWebRuntime, haptic } = window.compile
    const values: number[] = []
    const set = (target: object, key: string, value: unknown) =>
      Object.defineProperty(target, key, { configurable: true, value })
    const check = (
      style: 'light' | 'medium' | 'heavy',
      reducedMotion: 'always' | 'never' = 'never',
    ) => {
      const runtime = createWebRuntime(document, { reducedMotion })
      const compiled = compiledRuntime(document, { reducedMotion })
      const pair = [haptic(runtime, style), compiledHaptic(compiled, style)]
      runtime.dispose()
      return pair
    }
    set(navigator, 'vibrate', undefined)
    const missing = check('light')
    const active = { hasBeenActive: false }
    set(navigator, 'userActivation', active)
    set(navigator, 'vibrate', (ms: number) => {
      values.push(ms)
      return true
    })
    const inactive = check('light')
    active.hasBeenActive = true
    const reduced = check('medium', 'always')
    set(document, 'hidden', true)
    const hidden = check('heavy')
    set(document, 'hidden', false)
    const accepted = [check('light'), check('medium'), check('heavy')]
    set(navigator, 'vibrate', () => false)
    const declined = check('heavy')
    set(navigator, 'vibrate', () => {
      throw new Error('Not allowed')
    })
    const blocked = check('light')
    return {
      pairs: [missing, inactive, reduced, hidden, ...accepted, declined, blocked],
      values,
    }
  })
  for (const [core, compiled] of statuses.pairs) expect(compiled).toEqual(core)
  expect(statuses.pairs.map(([core]) => core!.status)).toEqual([
    'unavailable',
    'blocked',
    'disabled',
    'blocked',
    'requested',
    'requested',
    'requested',
    'blocked',
    'blocked',
  ])
  expect(statuses.values).toEqual([10, 10, 20, 20, 30, 30])
})
