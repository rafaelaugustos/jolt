import { expect, test, type Page } from '@playwright/test'
import type { WebRuntime } from '../../src/web/public.js'
import type { WebPress } from '../../src/web/press.js'
import type {} from './fixture.js'
import type {} from '../web-shared/features.js'

// The same contract as press.spec.ts, on a runtime that never brought in the engine.
declare global {
  var core: {
    motion: WebRuntime
    button: HTMLButtonElement
    press: WebPress
    clicks: number
    submits: number
    pointerId: number
  }
}
const scale = (page: Page) =>
  page.evaluate(() => new DOMMatrix(getComputedStyle(core.button).transform).a)
const near = (page: Page, value: number) =>
  expect.poll(() => scale(page)).toBeCloseTo(value, 3)
const down = async (page: Page) => {
  const box = (await page.locator('#subject').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
}
const onCore = (page: Page) =>
  page.evaluate(() => {
    try {
      core.motion.animate(core.button, { x: 0 }, { layer: 'probe' })
      return false
    } catch (error) {
      return /fullEngine/.test(String(error))
    }
  })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const form = document.createElement('form')
    const button = document.createElement('button')
    button.id = 'subject'
    button.textContent = 'Subject'
    button.style.cssText =
      'position:fixed;left:300px;top:180px;width:240px;height:100px;z-index:100'
    form.append(button)
    document.body.append(form)
    const motion = pressLab.createPublicRuntime(document)
    motion.set(button, { scale: 1.1 })
    const press = jolt.press(motion, button)
    globalThis.core = { motion, button, press, clicks: 0, submits: 0, pointerId: -1 }
    button.addEventListener('click', () => core.clicks++)
    button.addEventListener('pointerdown', (e) => {
      core.pointerId = e.pointerId
    })
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      core.submits++
    })
  })
})

test('runs on the core and composes application retargeting', async ({ page }) => {
  await down(page)
  await near(page, 1.056)
  await page.evaluate(() => {
    core.motion.animate(core.button, { scale: 1.2 }, 'snappy')
  })
  await near(page, 1.152)
  await page.mouse.up()
  await page.evaluate(() => {
    core.motion.animate(core.button, { scale: 1.3 }, 'snappy')
  })
  await near(page, 1.3)
  expect(
    await page.evaluate(() => ({
      pressed: core.press.pressed,
      clicks: core.clicks,
      submits: core.submits,
    })),
  ).toEqual({ pressed: false, clicks: 1, submits: 1 })
  expect(await onCore(page)).toBe(true)
})

test('release outside keeps native hit-testing and ignores secondary buttons', async ({
  page,
}) => {
  await down(page)
  await near(page, 1.056)
  await page.mouse.move(40, 40)
  await page.mouse.up()
  await near(page, 1.1)
  expect(await page.evaluate(() => core.clicks)).toBe(0)
  await page.locator('#subject').click({ button: 'right' })
  expect(await page.evaluate(() => core.press.pressed)).toBe(false)
  await near(page, 1.1)
})

test('Space, Enter, repeat, focus and form activation match an unbound button', async ({
  page,
}) => {
  const exercise = async () => {
    await page.locator('#subject').focus()
    await page.keyboard.down('Space')
    await page.keyboard.down('Space')
    await page.keyboard.up('Space')
    await page.keyboard.down('Enter')
    await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
    return page.evaluate(() => ({
      clicks: core.clicks,
      submits: core.submits,
      focused: document.activeElement === core.button,
    }))
  }
  const enhanced = await exercise()
  await page.evaluate(() => {
    core.press.dispose()
    core.clicks = 0
    core.submits = 0
  })
  expect(await exercise()).toEqual(enhanced)
  expect(enhanced.clicks).toBeGreaterThanOrEqual(2)
  expect(enhanced.submits).toBe(enhanced.clicks)
  expect(enhanced.focused).toBe(true)
})

test('keyboard hold animates; losing focus cancels without extra activation', async ({
  page,
}) => {
  await page.locator('#subject').focus()
  await page.keyboard.down('Space')
  await near(page, 1.056)
  await page.locator('#reset').focus()
  await page.keyboard.up('Space')
  await near(page, 1.1)
  expect(await page.evaluate(() => core.clicks)).toBe(0)
})

for (const event of ['pointercancel', 'lostpointercapture', 'blur']) {
  test(`${event} releases only the feedback contribution`, async ({ page }) => {
    await down(page)
    await near(page, 1.056)
    await page.evaluate((name) => {
      if (name === 'blur') window.dispatchEvent(new Event('blur'))
      else
        core.button.dispatchEvent(
          new PointerEvent(name, { pointerId: core.pointerId, bubbles: true }),
        )
    }, event)
    await near(page, 1.1)
    expect(await page.evaluate(() => core.press.pressed)).toBe(false)
    await page.mouse.up()
  })
}

for (const cause of [
  'disabled state',
  'loading state',
  'disabled attribute',
  'fieldset',
  'aria-disabled',
  'aria-busy',
  'inert',
]) {
  test(`${cause} cancels a held press and blocks new feedback`, async ({ page }) => {
    await down(page)
    await near(page, 1.056)
    await page.evaluate((kind) => {
      const { button, press } = core
      if (kind === 'disabled state') press.update({ disabled: true })
      else if (kind === 'loading state') press.update({ loading: true })
      else if (kind === 'disabled attribute') button.disabled = true
      else if (kind === 'fieldset') {
        const fieldset = document.createElement('fieldset')
        button.parentElement!.append(fieldset)
        fieldset.append(button)
        fieldset.disabled = true
      } else button.setAttribute(kind, kind === 'inert' ? '' : 'true')
    }, cause)
    await near(page, 1.1)
    await page.mouse.up()
    await down(page)
    expect(await page.evaluate(() => core.press.pressed)).toBe(false)
    await page.mouse.up()
  })
}

test('state reenabling permits the next press and does not rearm a held input', async ({
  page,
}) => {
  await down(page)
  await page.evaluate(() => {
    core.press.update({ loading: true })
    core.press.update({ loading: false })
  })
  expect(await page.evaluate(() => core.press.pressed)).toBe(false)
  await page.mouse.up()
  await down(page)
  await near(page, 1.056)
  await page.mouse.up()
})

test('interruption continues from the current scale and settles each result once', async ({
  page,
}) => {
  await down(page)
  await page.waitForTimeout(70)
  const result = await page.evaluate(async () => {
    const { button, press } = core
    const read = () => new DOMMatrix(getComputedStyle(button).transform).a
    const first = press.animation!
    const counts = [0, 0]
    void first.finished.then(() => counts[0]!++)
    await new Promise(requestAnimationFrame)
    const before = read()
    button.dispatchEvent(
      new PointerEvent('pointercancel', { pointerId: core.pointerId, bubbles: true }),
    )
    const second = press.animation!
    void second.finished.then(() => counts[1]!++)
    const after = read()
    await new Promise(requestAnimationFrame)
    const next = read()
    first.stop()
    first.progress = 0
    first.play()
    const results = await Promise.all([first.finished, second.finished])
    return { before, after, next, results, counts }
  })
  // The release springs back from where the press was, not from 1.1 or 1.056.
  expect(Math.abs(result.after - result.before)).toBeLessThan(0.02)
  expect(Math.abs(result.next - result.after)).toBeLessThan(0.02)
  expect(result.results).toEqual([false, true])
  expect(result.counts).toEqual([1, 1])
  await near(page, 1.1)
  await page.mouse.up()
})

test('rapid input and disposal cancel feedback while other motion completes', async ({
  page,
}) => {
  for (let i = 0; i < 4; i++) {
    await down(page)
    await page.mouse.up()
  }
  await down(page)
  const result = await page.evaluate(async () => {
    const { motion, button, press } = core
    const feedback = press.animation!
    const base = motion.animate(button, { scale: 1.2, x: 40 }, { duration: 180 })
    press.dispose()
    press.dispose()
    feedback.stop()
    feedback.progress = 0
    press.update({ disabled: false })
    const values = await Promise.all([feedback.finished, base.finished])
    const matrix = new DOMMatrix(getComputedStyle(button).transform)
    return { values, pressed: press.pressed, pose: [matrix.a, matrix.d, matrix.e] }
  })
  expect(result.values).toEqual([false, true])
  expect(result.pressed).toBe(false)
  expect(result.pose[0]).toBeCloseTo(1.2, 3)
  expect(result.pose[1]).toBeCloseTo(1.2, 3)
  expect(result.pose[2]).toBeCloseTo(40, 1)
  await page.mouse.up()
  await down(page)
  await near(page, 1.2)
  await page.mouse.up()
})

test('settled feedback disposal preserves the application base', async ({ page }) => {
  await down(page)
  await near(page, 1.056)
  await page.evaluate(async () => {
    await core.press.animation!.finished
    core.press.dispose()
  })
  await near(page, 1.1)
  await page.mouse.up()
})

test('unmount, replacement, explicit release and context disposal detach input', async ({
  page,
}) => {
  await down(page)
  const result = await page.evaluate(async () => {
    const { motion, button, press } = core
    const animation = press.animation!
    button.remove()
    await Promise.resolve()
    press.dispose()
    document.body.append(button)
    button.dispatchEvent(
      new PointerEvent('pointerdown', { isPrimary: true, button: 0, pointerId: 99 }),
    )
    const oldPressed = press.pressed
    const replacement = jolt.press(motion, button)
    motion.release(button)
    const third = jolt.press(motion, button)
    motion.dispose()
    motion.dispose()
    button.dispatchEvent(
      new PointerEvent('pointerdown', { isPrimary: true, button: 0, pointerId: 100 }),
    )
    return {
      finished: await animation,
      oldPressed,
      replacement: replacement.pressed,
      third: third.pressed,
      animations: button.getAnimations().length,
      transform: button.style.transform,
    }
  })
  expect(result).toEqual({
    finished: false,
    oldPressed: false,
    replacement: false,
    third: false,
    animations: 0,
    transform: '',
  })
  await page.mouse.up()
})

test('reduced motion jumps the feedback and keeps working when it ends', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await down(page)
  expect(await scale(page)).toBeCloseTo(1.056, 3)
  await page.mouse.up()
  expect(await scale(page)).toBeCloseTo(1.1, 3)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await down(page)
  await near(page, 1.056)
  expect(
    await page.evaluate(() => core.button.getAnimations().length),
  ).toBeLessThanOrEqual(1)
  await page.mouse.up()
  await near(page, 1.1)
})

test('non-buttons get pointer feedback only and nested controls keep ownership', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const card = document.createElement('div')
    card.style.display = 'block'
    card.tabIndex = 0
    const child = document.createElement('button')
    card.append(child)
    document.body.append(card)
    const before = { role: card.getAttribute('role'), tabIndex: card.tabIndex }
    const press = jolt.press(
      core.motion,
      card,
      { opacity: 0.5 },
      { transition: { duration: 0 } },
    )
    child.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        isPrimary: true,
        button: 0,
        pointerId: 1,
      }),
    )
    const nested = press.pressed
    card.focus()
    card.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    const keyboard = press.pressed
    card.dispatchEvent(
      new PointerEvent('pointerdown', { isPrimary: true, button: 0, pointerId: 2 }),
    )
    const own = press.pressed
    const pressedOpacity = getComputedStyle(card).opacity
    press.dispose()
    return {
      before,
      after: { role: card.getAttribute('role'), tabIndex: card.tabIndex },
      nested,
      keyboard,
      own,
      pressedOpacity,
      opacity: getComputedStyle(card).opacity,
    }
  })
  expect(result).toEqual({
    before: { role: null, tabIndex: 0 },
    after: { role: null, tabIndex: 0 },
    nested: false,
    keyboard: false,
    own: true,
    pressedOpacity: '0.5',
    opacity: '1',
  })
})

test('invalid setup and duplicate binding preserve existing feedback', async ({
  page,
}) => {
  await down(page)
  await near(page, 1.056)
  const result = await page.evaluate(() => {
    const { motion, button, press } = core
    let duplicate = false,
      invalid = false,
      shadow = false
    try {
      jolt.press(motion, button)
    } catch {
      duplicate = true
    }
    const pressed = press.pressed
    press.dispose()
    try {
      jolt.press(motion, button, { scale: NaN })
    } catch {
      invalid = true
    }
    try {
      jolt.press(motion, button, { shadowOpacity: 0.4 })
    } catch (error) {
      shadow = /fullEngine/.test(String(error))
    }
    const valid = jolt.press(motion, button)
    valid.dispose()
    return { duplicate, pressed, invalid, shadow }
  })
  expect(result).toEqual({ duplicate: true, pressed: true, invalid: true, shadow: true })
  await near(page, 1.1)
  await page.mouse.up()
})

test('settled input has no effects or frame loop', async ({ page }) => {
  await down(page)
  await near(page, 1.056)
  await page.evaluate(() => core.press.animation!.finished)
  const frames = await page.evaluate(async () => {
    let count = 0
    const original = window.requestAnimationFrame
    window.requestAnimationFrame = (callback) => {
      count++
      return original.call(window, callback)
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
    window.requestAnimationFrame = original
    return { count, animations: core.button.getAnimations().length }
  })
  expect(frames).toEqual({ count: 0, animations: 0 })
  await page.mouse.up()
  await page.evaluate(() => core.press.animation!.finished)
  expect(await page.evaluate(() => core.button.getAnimations().length)).toBe(0)
  await near(page, 1.1)
})

test('synchronous unmount disposal and shadow-root cancellation leave no input listeners', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { motion, button, press } = core
    button.remove()
    press.dispose()
    const host = document.createElement('div')
    document.body.append(host)
    const shadow = host.attachShadow({ mode: 'open' })
    const scroller = document.createElement('div')
    shadow.append(scroller)
    scroller.append(button)
    const prototype = EventTarget.prototype
    const original = prototype.addEventListener
    let installed = 0,
      aborted = 0
    prototype.addEventListener = function (type, listener, options) {
      if (options && typeof options === 'object' && options.signal) {
        installed++
        original.call(options.signal, 'abort', () => aborted++, { once: true })
      }
      return original.call(this, type, listener, options)
    }
    let next: WebPress
    try {
      next = jolt.press(motion, button, { scale: 0.96 }, { transition: { duration: 0 } })
    } finally {
      prototype.addEventListener = original
    }
    button.dispatchEvent(
      new PointerEvent('pointerdown', { isPrimary: true, button: 0, pointerId: 1 }),
    )
    const held = next.pressed
    scroller.dispatchEvent(new Event('scroll'))
    const cancelled = next.pressed
    button.dispatchEvent(
      new PointerEvent('pointerdown', { isPrimary: true, button: 0, pointerId: 2 }),
    )
    host.setAttribute('aria-disabled', 'true')
    await Promise.resolve()
    const disabled = next.pressed
    motion.dispose()
    return { held, cancelled, disabled, installed, aborted }
  })
  expect(result.held).toBe(true)
  expect(result.cancelled).toBe(false)
  expect(result.disabled).toBe(false)
  expect(result.installed).toBeGreaterThan(10)
  expect(result.aborted).toBe(result.installed)
})

test('a held press moves onto the engine when a feature brings it in', async ({
  page,
}) => {
  await down(page)
  await page.waitForTimeout(60)
  const result = await page.evaluate(async () => {
    const { motion, button, press } = core
    const read = () => new DOMMatrix(getComputedStyle(button).transform).a
    await new Promise(requestAnimationFrame)
    const before = read()
    const handle = press.animation!
    jolt.fullEngine(motion)
    const after = read()
    const engine = pressLab.engineFor(motion)
    const tracks = engine.inspect(button).tracks!.filter((t) => t.layer)
    const completed = await handle.finished
    let duplicate = false
    try {
      jolt.press(motion, button)
    } catch {
      duplicate = true
    }
    return {
      before,
      after,
      layered: tracks.length > 0,
      completed,
      held: read(),
      moved: engine.presses.has(button),
      duplicate,
    }
  })
  expect(Math.abs(result.after - result.before)).toBeLessThan(0.02)
  expect(result.layered).toBe(true)
  expect(result.completed).toBe(true)
  expect(result.held).toBeCloseTo(1.056, 3)
  expect(result.moved).toBe(true)
  expect(result.duplicate).toBe(true)
  await page.mouse.up()
  await near(page, 1.1)
  await page.evaluate(() => {
    core.motion.animate(core.button, { scale: 1.2 }, 'snappy')
  })
  await near(page, 1.2)
  await down(page)
  await near(page, 1.152)
  await page.mouse.up()
  await near(page, 1.2)
})
