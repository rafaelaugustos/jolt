import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => window.core !== undefined)
})

test('binds values on the core and writes only when they change', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, motionValue, bind, targets, read, frame } = window.core
    const runtime = createWebRuntime(document)
    const [a] = targets(1)
    const x = motionValue(runtime, 0)
    const binding = bind(runtime, a!, { x, opacity: x.to([0, 100], [0.5, 1]) })
    await frame()
    const start = read(a!)
    x.set(40)
    await frame()
    await frame()
    const moved = read(a!)
    let frames = 0
    const original = window.requestAnimationFrame
    window.requestAnimationFrame = (callback) => {
      frames++
      return original.call(window, callback)
    }
    await new Promise((resolve) => setTimeout(resolve, 120))
    window.requestAnimationFrame = original
    const animating = runtime.animate(x, 10, { duration: 1000 })
    runtime.set(x, 25)
    await frame()
    await frame()
    const set = read(a!).x
    binding.dispose()
    x.set(90)
    await frame()
    await frame()
    return {
      start: [start.x, start.opacity],
      moved: [moved.x, moved.opacity],
      frames,
      animating: await animating.finished,
      set,
      held: read(a!).x,
      effects: a!.getAnimations().length,
    }
  })
  expect(out.start).toEqual([0, 0.5])
  expect(out.moved[0]).toBeCloseTo(40, 3)
  expect(out.moved[1]).toBeCloseTo(0.7, 3)
  expect(out.frames).toBe(0)
  expect(out.animating).toBe(false)
  expect(out.set).toBeCloseTo(25, 3)
  expect(out.held).toBeCloseTo(25, 3)
  expect(out.effects).toBe(0)
})

test('a follower composes with finite motion, which takes its channel from the current value', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, motionValue, springValue, bind, targets, read, frame } =
      window.core
    const runtime = createWebRuntime(document)
    const [a] = targets(1)
    const input = motionValue(runtime, 0)
    const follow = springValue(runtime, input, { stiffness: 120, damping: 14 })
    bind(runtime, a!, { x: follow })
    const fade = runtime.animate(a!, { opacity: [0.2, 1] }, { duration: 400 })
    input.set(200)
    await new Promise((resolve) => setTimeout(resolve, 120))
    await frame()
    const middle = read(a!)
    const effects = a!.getAnimations().length
    const before = read(a!).x
    const takeover = runtime.animate(a!, { x: 0 }, { duration: 300, ease: 'linear' })
    const after = read(a!).x
    input.set(50)
    await frame()
    await frame()
    const ignored = read(a!).x
    const results = await Promise.all([takeover.finished, fade.finished])
    await frame()
    return {
      middle: middle.x,
      opacity: middle.opacity,
      effects,
      jump: Math.abs(after - before),
      ignored,
      after,
      results,
      end: read(a!),
    }
  })
  expect(out.middle).toBeGreaterThan(5)
  expect(out.middle).toBeLessThan(200)
  expect(out.opacity).toBeGreaterThan(0.2)
  expect(out.opacity).toBeLessThan(1)
  expect(out.effects).toBe(1)
  expect(out.jump).toBeLessThan(8)
  expect(out.ignored).toBeLessThanOrEqual(out.after + 1e-6)
  expect(out.results).toEqual([true, true])
  expect(out.end.x).toBeCloseTo(0, 3)
  expect(out.end.opacity).toBeCloseTo(1, 3)
})

test('stop, release, detachment and disposal end core bindings', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, motionValue, bind, targets, read, frame } = window.core
    const runtime = createWebRuntime(document)
    const [a, b, c] = targets(3)
    a!.style.transform = 'translateX(3px)'
    const x = motionValue(runtime, 10)
    bind(runtime, a!, { x })
    bind(runtime, b!, { x })
    bind(runtime, c!, { x })
    await frame()
    runtime.stop(a!)
    x.set(30)
    await frame()
    await frame()
    const stopped = read(a!).x
    const bound = read(b!).x
    runtime.release(b!)
    const released = b!.style.transform
    c!.remove()
    x.set(60)
    await frame()
    await frame()
    document.querySelector('#stage')!.append(c!)
    const reattached = c!.style.transform
    x.set(70)
    await frame()
    const later = c!.style.transform
    runtime.dispose()
    return {
      stopped,
      bound,
      released,
      reattached,
      later,
      inline: a!.style.transform,
      disposed: x.disposed,
    }
  })
  expect(out.stopped).toBeCloseTo(13, 3)
  expect(out.bound).toBeCloseTo(30, 3)
  expect(out.released).toBe('')
  expect(out.reattached).toBe('')
  expect(out.later).toBe('')
  expect(out.inline).toBe('translateX(3px)')
  expect(out.disposed).toBe(true)
})

test('scroll-linked motion runs on the core, on a scroll timeline where supported', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, scrollLinked, targets, read, frame } = window.core
    const runtime = createWebRuntime(document)
    const scroller = document.createElement('div')
    scroller.style.cssText = 'height:200px;overflow:auto'
    const content = document.createElement('div')
    content.style.height = '1200px'
    scroller.append(content)
    document.querySelector('#stage')!.append(scroller)
    const [bar, scale] = targets(2)
    const link = scrollLinked(
      runtime,
      scroller,
      bar!,
      { x: [0, 100], opacity: [0.5, 1] },
      { range: [0, 400] },
    )
    const singular = scrollLinked(
      runtime,
      scroller,
      scale!,
      { scaleX: [0, 1] },
      { range: [0, 400] },
    )
    const supported =
      'ScrollTimeline' in window && CSS.supports('animation-range-start', '1px')
    const execution = [link.execution, singular.execution]
    scroller.scrollTop = 200
    await frame()
    await frame()
    await frame()
    const middle = read(bar!)
    const half = new DOMMatrix(getComputedStyle(scale!).transform).a
    runtime.animate(bar!, { x: 10 }, { duration: 0 })
    const partial = link.execution
    runtime.animate(bar!, { opacity: 1 }, { duration: 0 })
    const taken = link.execution
    singular.dispose()
    return {
      supported,
      execution,
      middle: [middle.x, middle.opacity],
      half,
      partial,
      taken,
      disposed: singular.execution,
      effects: scale!.getAnimations().length,
    }
  })
  expect(out.execution).toEqual([
    out.supported ? 'scroll-timeline' : 'scheduler',
    'scheduler',
  ])
  expect(out.middle[0]).toBeCloseTo(50, 0)
  expect(out.middle[1]).toBeCloseTo(0.75, 2)
  expect(out.half).toBeCloseTo(0.5, 2)
  expect(out.partial).not.toBe('released')
  expect(out.taken).toBe('released')
  expect(out.disposed).toBe('released')
  expect(out.effects).toBe(0)
})

test('bindings and scroll links continue on the engine once it attaches', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const {
      createWebRuntime,
      fullEngine,
      engineFor,
      motionValue,
      bind,
      scrollLinked,
      targets,
      read,
      frame,
    } = window.core
    const runtime = createWebRuntime(document)
    const scroller = document.createElement('div')
    scroller.style.cssText = 'height:200px;overflow:auto'
    const content = document.createElement('div')
    content.style.height = '1200px'
    scroller.append(content)
    document.querySelector('#stage')!.append(scroller)
    const [a, bar] = targets(2)
    const scope = runtime.scope()
    const x = motionValue(scope, 0)
    const binding = bind(scope, a!, { x })
    const link = scrollLinked(scope, scroller, bar!, { x: [0, 100] }, { range: [0, 400] })
    x.set(30)
    await frame()
    const before = [read(a!).x, link.execution]
    fullEngine(runtime)
    const engine = engineFor(runtime)
    x.set(60)
    await frame()
    await frame()
    scroller.scrollTop = 200
    await frame()
    await frame()
    await frame()
    const after = [read(a!).x, link.execution, read(bar!).x]
    const bindings = engine.inspect(a!).bindings
    const animation = runtime.animate(x, 0, { duration: 100 })
    await animation.finished
    await frame()
    const animated = read(a!).x
    binding.dispose()
    x.set(40)
    await frame()
    await frame()
    scope.dispose()
    return {
      before,
      after,
      bindings,
      animated,
      unbound: [read(a!).x, engine.inspect(a!).bindings],
      released: link.execution,
      values: engine.inspect(a!).values,
    }
  })
  expect(out.before[0]).toBeCloseTo(30, 3)
  expect(out.after[0]).toBeCloseTo(60, 3)
  expect(out.after[1]).toBe(out.before[1])
  expect(out.after[2]).toBeCloseTo(50, 0)
  expect(out.bindings).toBe(1)
  expect(out.animated).toBeCloseTo(0, 3)
  expect(out.unbound).toEqual([0, 0])
  expect(out.released).toBe('released')
  expect(out.values).toBe(0)
})

test('press, values and scroll links leave engine-only options to fullEngine', async ({
  page,
}) => {
  const out = await page.evaluate(() => {
    const { createWebRuntime, motionValue, bind, scrollLinked, press, targets } =
      window.core
    const runtime = createWebRuntime(document)
    const [a, b] = targets(2)
    const button = document.createElement('button')
    document.querySelector('#stage')!.append(button)
    press(runtime, button)
    bind(runtime, a!, { x: motionValue(runtime, 0) })
    scrollLinked(runtime, document, b!, { opacity: [0, 1] }, { range: [0, 100] })
    try {
      runtime.animate(a!, { y: 10 }, { layer: 'nudge', duration: 100 })
      return 'played'
    } catch (error) {
      return String(error)
    }
  })
  expect(out).toMatch(/fullEngine/)
})

test('animates motion values on the core, with layers, stop and set', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, motionValue } = window.core
    const runtime = createWebRuntime(document)
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
    const x = motionValue(runtime, 0)
    const tween = runtime.animate(x, 100, { duration: 200, ease: 'linear' })
    await wait(100)
    const middle = x.get()
    const completed = await tween.finished
    const end = x.get()
    await runtime.animate(x, 10, { duration: 50, layer: 'nudge' }).finished
    const layered = x.get()
    runtime.stop(x, { layer: 'nudge' })
    const unlayered = x.get()
    const long = runtime.animate(x, 200, { duration: 1000 })
    await wait(100)
    runtime.stop(x)
    const held = x.get()
    await wait(100)
    const stopped = { held, after: x.get(), completed: await long.finished }
    const reset = runtime.animate(x, 300, { duration: 1000 })
    runtime.set(x, 5)
    await wait(60)
    const set = { value: x.get(), completed: await reset.finished }
    const errors: string[] = []
    for (const options of [{ type: 'gravity' }, { repeat: 1, repeatDelay: 50 }])
      try {
        runtime.animate(x, 1, options as never)
      } catch (error) {
        errors.push(String(error))
      }
    try {
      runtime.animate(x, 1, { layer: 'jolt:press' })
    } catch (error) {
      errors.push(String(error))
    }
    const scope = runtime.scope()
    const owned = scope.animate(x, 50, { duration: 1000 })
    await wait(50)
    scope.dispose()
    return {
      middle,
      completed,
      end,
      layered,
      unlayered,
      stopped,
      set,
      errors,
      owned: await owned.finished,
    }
  })
  expect(out.middle).toBeGreaterThan(25)
  expect(out.middle).toBeLessThan(75)
  expect(out).toMatchObject({ completed: true, end: 100, layered: 110, unlayered: 100 })
  expect(out.stopped.held).toBeGreaterThan(100)
  expect(out.stopped.held).toBeLessThan(200)
  expect(out.stopped).toMatchObject({ after: out.stopped.held, completed: false })
  expect(out.set).toEqual({ value: 5, completed: false })
  expect(out.errors[0]).toMatch(/fullEngine/)
  expect(out.errors[1]).toMatch(/fullEngine/)
  expect(out.errors[2]).toMatch(/nonreserved/)
  expect(out.owned).toBe(false)
})

test('core value tracks follow the engine trajectories', async ({ page }) => {
  const out = await page.evaluate(() => {
    const { createWebRuntime, motionValue, fullEngine } = window.core
    const cases: [number | number[], Record<string, unknown>][] = [
      [100, { duration: 400, ease: 'linear' }],
      [100, { duration: 400 }],
      [[0, 80, 20], { duration: 600, times: [0, 0.3, 1] }],
      [100, {}],
      [1, { type: 'spring', stiffness: 300, damping: 12 }],
      [100, 'bouncy' as never],
      [50, { duration: 300, repeat: 2, repeatType: 'reverse' }],
    ]
    const run = (engine: boolean) => {
      const runtime = createWebRuntime(document)
      if (engine) fullEngine(runtime)
      return cases.map(([frames, options]) => {
        const x = motionValue(runtime, 0)
        const handle = runtime.animate(x, frames as never, options as never)
        handle.pause()
        const samples = [0.1, 0.25, 0.5, 0.75, 0.9].map((progress) => {
          handle.progress = progress
          return x.get()
        })
        const duration = handle.duration
        handle.stop()
        return { duration, samples }
      })
    }
    return { core: run(false), engine: run(true) }
  })
  for (const [index, core] of out.core.entries()) {
    const engine = out.engine[index]!
    expect(core.duration).toBeCloseTo(engine.duration, -1)
    const span = Math.max(1, ...engine.samples.map(Math.abs))
    for (const [at, value] of core.samples.entries())
      expect(Math.abs(value - engine.samples[at]!) / span).toBeLessThan(0.02)
  }
})

test('values playing on the core move to the engine with their velocity', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, motionValue, fullEngine, engineFor } = window.core
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
    const runtime = createWebRuntime(document)
    const x = motionValue(runtime, 0)
    await runtime.animate(x, 10, { duration: 20, layer: 'offset' }).finished
    const spring = runtime.animate(x, 100, {
      type: 'spring',
      stiffness: 120,
      damping: 14,
    })
    await wait(120)
    // Compare both players at the same instant. At spring speed even a few
    // milliseconds spent attaching the engine can move the value by two units.
    const clock = performance.now
    const instant = performance.now()
    const sample = () => ({ value: x.get(), velocity: x.getVelocity() })
    const [before, after] = (() => {
      performance.now = () => instant
      try {
        const current = sample()
        fullEngine(runtime)
        return [current, sample()] as const
      } finally {
        performance.now = clock
      }
    })()
    const completed = await spring.finished
    const end = x.get()
    runtime.stop(x, { layer: 'offset' })
    const base = x.get()

    const other = createWebRuntime(document)
    const y = motionValue(other, 0)
    engineFor(other)
    const onEngine = other.animate(y, 40, { duration: 60 })
    let rejected = ''
    try {
      other.animate(y, 1, { repeat: 1, repeatDelay: 20, duration: 20 })
    } catch (error) {
      rejected = String(error)
    }
    const kept = await onEngine.finished
    fullEngine(other)
    const delayed = await other.animate(y, 0, {
      repeat: 1,
      repeatDelay: 20,
      duration: 20,
    }).finished
    return { before, after, completed, end, base, kept, y: y.get(), rejected, delayed }
  })
  expect(Math.abs(out.after.value - out.before.value)).toBeLessThan(2)
  expect(out.before.velocity).toBeGreaterThan(50)
  expect(
    Math.abs(out.after.velocity - out.before.velocity) / out.before.velocity,
  ).toBeLessThan(0.2)
  expect(out).toMatchObject({
    completed: true,
    end: 110,
    base: 100,
    kept: true,
    delayed: true,
  })
  expect(out.rejected).toMatch(/fullEngine/)
})

test('value handles from the core are playback handles of the engine', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, motionValue, playbackProgress, engineFor } = window.core
    const runtime = createWebRuntime(document)
    const x = motionValue(runtime, 0)
    const early = runtime.animate(x, 100, { duration: 160, ease: 'linear' })
    const progress = playbackProgress(runtime, early)
    const samples: number[] = []
    const off = progress.subscribe((value) => samples.push(value))
    const late = runtime.animate(x, 0, { duration: 80, ease: 'linear', layer: 'late' })
    const lateProgress = playbackProgress(runtime, late)
    await Promise.all([early.finished, late.finished])
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
    off()
    const result = {
      early: progress.get(),
      late: lateProgress.get(),
      intermediate: samples.some((value) => value > 0 && value < 1),
      engine: engineFor(runtime) !== undefined,
    }
    progress.dispose()
    lateProgress.dispose()
    runtime.dispose()
    return result
  })
  expect(out).toEqual({ early: 1, late: 1, intermediate: true, engine: true })
})

test('replacing the same value transfers ownership between scopes across engine attachment', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, motionValue, bind, targets, read, frame, fullEngine } =
      window.core
    const result = []
    for (const when of ['core', 'before', 'during', 'after']) {
      const runtime = createWebRuntime(document)
      const [panel] = targets(1)
      const a = runtime.scope()
      const b = runtime.scope()
      const y = motionValue(runtime, 10)
      if (when === 'before') fullEngine(runtime)
      bind(a, panel!, { y })
      bind(b, panel!, { y })
      if (when === 'during') fullEngine(runtime)
      a.dispose()
      if (when === 'after') fullEngine(runtime)
      y.set(20)
      await frame()
      await frame()
      result.push(read(panel!).y)
      b.dispose()
      y.set(30)
      await frame()
      result.push(read(panel!).y)
      runtime.dispose()
    }
    return result
  })
  expect(out).toEqual(Array(8).fill(20))
})
