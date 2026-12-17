import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!window.core)
})

test('a fresh runtime can refuse visually and request an immediate optional cue', async ({
  page,
}) => {
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  const result = await page.evaluate(async () => {
    const { createWebRuntime, haptic, contextOf, targets, fullEngine } = window.core
    const motion = createWebRuntime(document, { reducedMotion: 'never' })
    const scope = motion.scope()
    const [target] = targets()
    const calls: number[] = []
    const backend = (value: unknown) =>
      Object.defineProperty(navigator, 'vibrate', { configurable: true, value })
    Object.defineProperty(navigator, 'userActivation', {
      configurable: true,
      value: { hasBeenActive: true },
    })
    backend((ms: number) => {
      calls.push(ms)
      return true
    })
    const visual = scope.animate(target!, { x: [0, -4, 4, 0] }, { duration: 180 })
    const first = haptic(scope, 'light')
    const coreOnly = !contextOf(motion).host.engine
    const finished = await visual.finished
    const rejects = (fn: () => unknown) => {
      try {
        fn()
        return false
      } catch {
        return true
      }
    }
    const invalid = rejects(() => haptic(scope, 'invalid' as never))
    const timing = rejects(() => haptic(scope, { style: 'light', times: [0.3] } as never))
    const timed = rejects(() =>
      scope.animate(target!, { x: 40 }, { haptic: { style: 'medium', times: [0.5] } }),
    )
    motion.configure({ reducedMotion: 'always' })
    const reduced = haptic(scope, 'light').status
    motion.configure({ reducedMotion: 'never' })
    backend(undefined)
    const absent = haptic(scope, 'light').status
    backend(() => false)
    const declined = haptic(scope, 'light').status
    backend(() => {
      throw new Error('declined')
    })
    const blocked = haptic(scope, 'light').status
    backend((ms: number) => {
      calls.push(ms)
      return true
    })
    const pending = scope.animate(target!, { x: 100 }, { duration: 600 })
    fullEngine(motion)
    scope.suspend()
    const paused = rejects(() => haptic(scope, 'heavy'))
    scope.dispose()
    const stale = rejects(() => haptic(scope, 'heavy'))
    const cancelled = !(await pending.finished)
    const size = scope.size
    motion.dispose()
    return {
      first,
      coreOnly,
      finished,
      invalid,
      timing,
      timed,
      reduced,
      absent,
      declined,
      blocked,
      paused,
      stale,
      cancelled,
      calls,
      size,
    }
  })
  expect(result).toEqual({
    first: { backend: 'vibration', status: 'requested' },
    coreOnly: true,
    finished: true,
    invalid: true,
    timing: true,
    timed: true,
    reduced: 'disabled',
    absent: 'unavailable',
    declined: 'blocked',
    blocked: 'blocked',
    paused: true,
    stale: true,
    cancelled: true,
    calls: [10],
    size: 0,
  })
})

test('an inactive document does not queue a cue for later activation', async ({
  page,
}) => {
  expect(
    await page.evaluate(() => {
      const { createWebRuntime, haptic, fullEngine } = window.core
      const motion = createWebRuntime(document, { reducedMotion: 'never' })
      let calls = 0
      Object.defineProperty(navigator, 'userActivation', {
        configurable: true,
        value: { hasBeenActive: false },
      })
      Object.defineProperty(navigator, 'vibrate', {
        value: () => {
          calls++
          return true
        },
      })
      const result = haptic(motion, 'light')
      Object.defineProperty(navigator, 'userActivation', {
        value: { hasBeenActive: true },
      })
      fullEngine(motion)
      motion.dispose()
      return [result.status, calls]
    }),
  ).toEqual(['blocked', 0])
})

test('wheel zoom follows the focal point and consumes only eligible input', async ({
  page,
}) => {
  const state = await page.evaluate(async () => {
    const { targets, gestures, createWebRuntime, frame, contextOf } = window.core
    const motion = createWebRuntime(document, { reducedMotion: 'always' })
    const target = targets(1, 'width:240px;height:180px')[0]!
    const log: string[] = []
    const control = gestures(motion, target, {
      pinch: { min: 1, max: 2 },
      pan: {
        bounds: ({ scale }) => ({ left: -100 * (scale - 1), right: 100 * (scale - 1) }),
      },
      wheel: 'ctrl',
      onStart: () => log.push('start'),
      onMove: () => log.push('move'),
      onEnd: () => log.push('end'),
      onSettled: () => log.push('settled'),
      onCancel: () => log.push('cancel'),
    })
    const box = target.getBoundingClientRect()
    function wheel(ctrlKey: boolean, deltaY: number, element: HTMLElement = target) {
      return !element.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey,
          deltaY,
          clientX: box.left + 160,
          clientY: box.top + 90,
        }),
      )
    }
    const normal = wheel(false, -500),
      outside = wheel(true, -500, document.body)
    const accepted = wheel(true, -500),
      position = control.position,
      edge = wheel(true, -500)
    await new Promise((done) => setTimeout(done, 200))
    control.settleTo({ scale: 1, x: 0 })
    wheel(true, -400)
    target.setAttribute('aria-disabled', 'true')
    await frame()
    const disabled = wheel(true, 400)
    target.removeAttribute('aria-disabled')
    control.pause()
    const paused = wheel(true, 400)
    control.play()
    wheel(true, 400)
    dispatchEvent(new Event('resize'))
    const active = control.active
    motion.release(target)
    const removed = wheel(true, -500)
    const coreOnly = !contextOf(motion).host.engine
    motion.dispose()
    return {
      normal,
      outside,
      accepted,
      position,
      edge,
      disabled,
      paused,
      active,
      removed,
      coreOnly,
      log,
    }
  })
  expect(state).toEqual({
    normal: false,
    outside: false,
    accepted: true,
    position: { x: -40, y: 0, rotate: 0, scale: 2 },
    edge: false,
    disabled: false,
    paused: false,
    active: false,
    removed: false,
    coreOnly: true,
    log: [
      'start',
      'move',
      'end',
      'settled',
      'start',
      'move',
      'cancel',
      'start',
      'move',
      'cancel',
    ],
  })
})

test('many idle surfaces share lifecycle observers and release every owner', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const {
      targets,
      gestures,
      createWebRuntime,
      frame,
      motionValue,
      dragValue,
      fullEngine,
      drag,
    } = window.core
    const motion = createWebRuntime(document)
    const count: Record<string, number> = {}
    const add = EventTarget.prototype.addEventListener
    EventTarget.prototype.addEventListener = function (...args) {
      if (this === window || this === document) count[args[0]] = (count[args[0]] ?? 0) + 1
      return add.apply(this, args)
    }
    const list = targets(100)
    const group = list.map((el) => gestures(motion, el, { pan: true, pinch: true }))
    EventTarget.prototype.addEventListener = add
    const target = list[0]!,
      value = motionValue(motion, 0)
    function conflict(cb: () => unknown) {
      try {
        cb()
        return false
      } catch {
        return true
      }
    }
    const blocked = conflict(() => dragValue(motion, target, { value, axis: 'x' }))
    group[0]!.dispose()
    const owner = dragValue(motion, target, { value, axis: 'x' })
    const other = conflict(() => gestures(motion, target, { pan: true }))
    owner.dispose()
    list[1]!.remove()
    await frame()
    fullEngine(motion)
    const transferred = conflict(() => drag(motion, list[2]!, { axis: 'x' }))
    motion.release(list[2]!)
    const released = group.slice(0, 3).every((g) => g.disposed)
    motion.dispose()
    return {
      blocked,
      other,
      transferred,
      released,
      removed: group.every((g) => g.disposed),
      count,
    }
  })
  expect(result).toMatchObject({
    blocked: true,
    other: true,
    transferred: true,
    released: true,
    removed: true,
  })
  expect(result.count.pointermove ?? 0).toBe(0)
  expect(result.count.resize).toBeLessThanOrEqual(2)
  expect(result.count.blur).toBe(1)
  expect(result.count.visibilitychange).toBeLessThanOrEqual(3)
})

test('pan resistance, release velocity and spring interruption survive engine handoff', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { createWebRuntime, gestures, targets, fullEngine } = window.core
    const motion = createWebRuntime(document, { reducedMotion: 'never' })
    const target = targets(1, 'width:250px;height:160px')[0]!
    let velocity = 0,
      settled = 0
    const handle = gestures(motion, target, {
      pan: { axis: 'x', threshold: 1, resistance: 0.5, bounds: { left: 0, right: 90 } },
      spring: { duration: 850 },
      onEnd: (e) => {
        velocity = e.velocityX
      },
      onSettled: () => settled++,
    })
    Object.assign(window, {
      probe: () => ({
        velocity,
        settled,
        x: handle.position.x,
        contacts: handle.contacts,
      }),
      upgrade: () => fullEngine(motion),
      disposeProbe: () => motion.dispose(),
    })
  })
  const probe = () => page.evaluate(() => (window as any).probe())
  const box = (await page.locator('.target').boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 65, box.y + 20, { steps: 6 })
  await page.evaluate(() => {
    ;(window as any).upgrade()
  })
  expect((await probe()).contacts).toBe(1)
  // WebKit can dispatch an entire steps sequence in less than one sample.
  for (const x of [95, 125, 155]) {
    await page.mouse.move(box.x + x, box.y + 20)
    await page.evaluate(() => window.core.frame())
  }
  await page.mouse.move(box.x + 180, box.y + 20)
  await page.mouse.up()
  const release = await probe()
  expect(release.velocity).toBeGreaterThan(0)
  expect(release.x).toBeGreaterThan(90)
  expect(release.x).toBeLessThan(160)
  await page.mouse.down()
  await page.waitForTimeout(900)
  expect((await probe()).settled).toBe(0)
  await page.mouse.move(box.x + 220, box.y + 20, { steps: 4 })
  await page.mouse.up()
  await expect.poll(probe).toMatchObject({ x: 90, settled: 1 })
  await page.evaluate(() => (window as any).disposeProbe())
})

test('a two-contact crop stays inside a sheet across a live engine handoff', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Trusted multi-touch via CDP')
  await page.evaluate(() => {
    const { createWebRuntime, gestures, gestureRelations, bottomSheet, contextOf } =
      window.core
    const motion = createWebRuntime(document, { reducedMotion: 'always' })
    const host = document.getElementById('stage')!
    host.style.cssText = 'position:relative;width:480px;height:600px;overflow:hidden'
    host.innerHTML =
      '<div id="panel"><div id="content"><div id="grip">Drag</div><div id="crop"></div></div></div>'
    const panel = document.getElementById('panel')!
    const content = document.getElementById('content')!
    const handle = document.getElementById('grip')!
    const crop = document.getElementById('crop')!
    content.style.height = '330px'
    crop.style.cssText = 'width:400px;height:260px;background:teal'
    let focal = 0,
      moved = 0
    const control = gestures(motion, crop, {
      pan: {
        resistance: 0.5,
        bounds: ({ scale }) => ({
          left: -200 * (scale - 1),
          right: 200 * (scale - 1),
          top: -130 * (scale - 1),
          bottom: 130 * (scale - 1),
        }),
      },
      pinch: { min: 1, max: 4 },
      onMove: (e) => {
        if (e.contacts === 2) {
          focal = e.clientX
          moved++
        }
      },
    })
    const coreOnly = !contextOf(motion).host.engine
    const sheet = bottomSheet(motion, panel, {
      host,
      content,
      handle,
      scrollView: content,
      snap: [150, 'content'],
      execution: 'gestures',
    })
    const relation = gestureRelations([
      { gesture: control, kind: 'pinch', other: sheet, relation: 'block' },
      { gesture: control, kind: 'pan', other: sheet, relation: 'block' },
    ])
    sheet.open('content')
    Object.assign(window, {
      upgradeSheet: () => {
        window.core.fullEngine(motion)
      },
      readSheet: () => ({
        coreOnly,
        upgraded: !!contextOf(motion).host.engine,
        height: sheet.visibleHeight,
        contacts: control.contacts,
        scale: control.position.scale,
        focal,
        moved,
        disposed: control.disposed,
      }),
      closeSheet: () => {
        relation.dispose()
        motion.dispose()
      },
    })
  })
  const read = () => page.evaluate(() => (window as any).readSheet())
  await expect.poll(read).toMatchObject({ height: 330, coreOnly: true, upgraded: false })
  const rect = (await page.locator('#crop').boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', d: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchEnd'
          ? []
          : [-1, 1].map((n, id) => ({
              id: id + 1,
              x: rect.x + 180 + d * n,
              y: rect.y + 90 + y,
            })),
    })
  await send('touchStart', 45, 0)
  await expect.poll(read).toMatchObject({ contacts: 2 })
  await page.evaluate(() => (window as any).upgradeSheet())
  await expect.poll(read).toMatchObject({ height: 330, upgraded: true, contacts: 2 })
  for (let i = 1; i <= 10; i++) await send('touchMove', 45 + i * 5, i * 5)
  await expect.poll(read).toMatchObject({ height: 330, contacts: 2 })
  await expect.poll(async () => (await read()).scale).toBeGreaterThan(2)
  await send('touchEnd', 0, 0)
  await expect.poll(read).toMatchObject({ height: 330, contacts: 0 })
  expect((await read()).focal).toBeCloseTo(rect.x + 180, 0)
  await page.evaluate(() => (window as any).closeSheet())
  expect((await read()).disposed).toBe(true)
})

test('cancellation clears overshoot and default wheel input keeps scrolling the page', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { targets, gestures, createWebRuntime } = window.core
    const motion = createWebRuntime(document)
    const target = targets(1, 'width:300px;height:200px')[0]!
    document.body.style.height = '2000px'
    const handle = gestures(motion, target, {
      pan: { resistance: 0.5, bounds: { left: 0, right: 20 } },
      pinch: true,
    })
    Object.assign(window, {
      probe: () => handle.position,
      disposeProbe: () => motion.dispose(),
    })
  })
  const probe = () => page.evaluate(() => (window as any).probe())
  await page.mouse.move(70, 70)
  await page.mouse.down()
  await page.mouse.move(210, 70, { steps: 5 })
  await expect.poll(async () => (await probe()).x).toBeGreaterThan(20)
  await page.evaluate(() => window.dispatchEvent(new Event('resize')))
  await page.mouse.up()
  expect(await probe()).toMatchObject({ x: 20, scale: 1 })
  await page.mouse.wheel(0, 100)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
  await page.evaluate(() => (window as any).disposeProbe())
})

test('reduced first visual and a missing backend never depend on an engine', async ({
  page,
}) => {
  const state = await page.evaluate(async () => {
    const { createWebRuntime, targets, contextOf, haptic, gestures } = window.core
    const motion = createWebRuntime(document, { reducedMotion: 'always' })
    const target = targets()[0]!
    Object.defineProperty(navigator, 'vibrate', { value: undefined })
    const visual = motion.animate(target, { x: [0, -4, 4, 0] }, { duration: 180 })
    const status = haptic(motion, 'medium').status
    const finished = await visual.finished
    const scope = motion.scope()
    let ended = 0
    const control = gestures(scope, target, {
      pinch: true,
      wheel: true,
      onEnd: () => ended++,
    })
    target.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }))
    const scaled = control.position.scale
    scope.dispose()
    await new Promise((resolve) => setTimeout(resolve, 200))
    const coreOnly = !contextOf(motion).host.engine
    motion.dispose()
    return { status, finished, coreOnly, scaled, ended, disposed: control.disposed }
  })
  expect(state).toMatchObject({
    status: 'unavailable',
    finished: true,
    coreOnly: true,
    ended: 0,
    disposed: true,
  })
  expect(state.scaled).toBeGreaterThan(1)
})

test('a composed child blocks its parent drag after the drag loads the engine', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { createWebRuntime, gestures, gestureRelations, drag, targets } = window.core
    const motion = createWebRuntime(document, { reducedMotion: 'always' })
    const parent = targets(1, 'width:420px;height:200px')[0]!
    const child = document.createElement('div')
    child.id = 'handle'
    child.style.cssText = 'width:170px;height:120px'
    parent.append(child)
    let releases = 0
    const control = gestures(motion, child, {
      pan: { axis: 'x', threshold: 2 },
      pinch: true,
    })
    const owner = drag(motion, parent, { axis: 'x', onRelease: () => releases++ })
    const edge = gestureRelations([
      { gesture: control, kind: 'pan', other: owner, relation: 'block' },
    ])
    Object.assign(window, {
      readDrag: () => ({ releases, x: control.position.x, parent: owner.position.x }),
      disposeProbe: () => {
        edge.dispose()
        motion.dispose()
      },
    })
  })
  const box = (await page.locator('#handle').boundingBox())!
  const dragFrom = async (x: number) => {
    await page.mouse.move(box.x + x, box.y + 50)
    await page.mouse.down()
    await page.mouse.move(box.x + x + 80, box.y + 50, { steps: 8 })
    await page.mouse.up()
  }
  const state = () => page.evaluate(() => (window as any).readDrag())
  await dragFrom(20)
  // A block may start its loser, then cancel it as soon as the child wins.
  expect(await state()).toMatchObject({ releases: 0, x: 80, parent: 0 })
  await dragFrom(220)
  expect((await state()).releases).toBe(1)

  // Keep the real down and shared capture. Deliver the first displacement
  // and release in one event, with no intervening move frame.
  await page.mouse.move(box.x + 20, box.y + 50)
  await page.evaluate(() => {
    document.getElementById('handle')!.addEventListener(
      'pointerdown',
      (e) => {
        Object.assign(window, { contact: e.pointerId })
      },
      { once: true },
    )
  })
  await page.mouse.down()
  await page.evaluate(({ x, y }) => {
    document.documentElement.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        pointerId: (window as any).contact,
        pointerType: 'mouse',
        isPrimary: true,
        clientX: x + 100,
        clientY: y + 50,
      }),
    )
  }, box)
  await page.mouse.up()
  expect(await state()).toMatchObject({ releases: 1, x: 160, parent: 0 })
  await page.evaluate(() => (window as any).disposeProbe())
})

test('invalid options leave the surface free and a core release survives a late engine', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { createWebRuntime, gestures, targets, fullEngine, frame } = window.core
    const motion = createWebRuntime(document, { reducedMotion: 'never' })
    const target = targets()[0]!
    const bad = [
      { wheel: true },
      { pinch: true, wheel: 'alt' },
      { pan: { resistance: -1 } },
      { pan: { resistance: 1.1 } },
    ]
    const rejected = bad.filter((o) => {
      try {
        gestures(motion, target, o as never)
        return false
      } catch {
        return true
      }
    }).length
    let count = 0
    const handle = gestures(motion, target, {
      pan: true,
      spring: { duration: 400 },
      onSettled: () => count++,
    })
    handle.settleTo({ x: 60 })
    await frame()
    fullEngine(motion)
    await new Promise((resolve) => setTimeout(resolve, 650))
    const position = handle.position.x
    motion.dispose()
    return { count, position, rejected }
  })
  expect(result).toEqual({ count: 1, position: 60, rejected: 4 })
})
