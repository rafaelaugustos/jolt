import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => window.core !== undefined)
})

test('plays portable motion like the full engine at every progress', async ({ page }) => {
  const rows = await page.evaluate(async () => {
    const { createWebRuntime, fullEngine, targets, read, frame } = window.core
    type Runtime = ReturnType<typeof createWebRuntime>
    const cases: Record<string, (runtime: Runtime, elements: HTMLElement[]) => unknown> =
      {
        'spring and stagger': (runtime, elements) =>
          runtime.animate(
            elements,
            { opacity: [0, 1], y: [12, 0] },
            {
              type: 'spring',
              duration: 400,
              bounce: 0.15,
              stagger: 40,
            },
          ),
        'named spring': (runtime, elements) =>
          runtime.animate(elements, { x: [0, 120], scale: [0.5, 1] }, 'bouncy'),
        'physics spring': (runtime, elements) =>
          runtime.animate(elements, { rotate: [0, 90] }, { stiffness: 180, damping: 9 }),
        'keyframes, times and eases': (runtime, elements) =>
          runtime.animate(
            elements,
            { x: [0, 80, 20, 60] },
            {
              duration: 600,
              times: [0, 0.2, 0.7, 1],
              ease: ['easeIn', 'linear', 'easeOut'],
            },
          ),
        defaults: (runtime, elements) =>
          runtime.animate(elements, { y: [30, 0], opacity: [0, 1], rotate: [0, 45] }),
        'per-property transition': (runtime, elements) =>
          runtime.animate(
            elements,
            { x: [0, 100], opacity: [0.2, 1] },
            {
              duration: 500,
              ease: 'linear',
              opacity: { duration: 200 },
            },
          ),
        'repeat and reverse': (runtime, elements) =>
          runtime.animate(
            elements,
            { x: [0, 50] },
            {
              duration: 200,
              repeat: 3,
              repeatType: 'reverse',
              ease: [0.3, 0.1, 0.2, 1],
            },
          ),
        'delay and stagger from center': (runtime, elements) =>
          runtime.animate(
            elements,
            { x: [0, 90] },
            {
              delay: 120,
              duration: 300,
              stagger: { each: 30, from: 'center' },
            },
          ),
        preset: (runtime, elements) => runtime.animate(elements, 'fadeInUp'),
        'relative preset': (runtime, elements) => {
          runtime.set(elements, { x: 10 })
          return runtime.animate(elements, 'shake')
        },
        'color and radius': (runtime, elements) =>
          runtime.animate(elements, {
            backgroundColor: ['rgb(0, 136, 255)', 'rgb(255, 0, 0)'],
            borderRadius: [0, 20],
          }),
      }
    // Computed colors come back as rgb(), color(srgb …) or oklab(…), depending on the source.
    const channels = (color: string) => {
      const numbers = (color.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number)
      if (color.startsWith('oklab')) {
        const [L, A, B] = numbers as [number, number, number]
        const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3,
          m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3,
          s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
        return [
          4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
          -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
          -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
        ].map((channel) => {
          const value = Math.max(0, Math.min(1, channel))
          return (
            (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055) *
            255
          )
        })
      }
      if (color.startsWith('color(srgb'))
        return numbers.slice(0, 3).map((value) => value * 255)
      return numbers.slice(0, 3)
    }
    const rows = []
    for (const [name, play] of Object.entries(cases)) {
      document.querySelector('#stage')!.replaceChildren()
      const core = createWebRuntime(document, { reducedMotion: 'never' })
      const engine = createWebRuntime(document, { reducedMotion: 'never' })
      fullEngine(engine)
      const coreTargets = targets(3),
        engineTargets = targets(3)
      const handles = [play(core, coreTargets), play(engine, engineTargets)] as {
        pause(): void
        progress: number
        duration: number
      }[]
      for (const handle of handles) handle.pause()
      let worst = 0
      for (const progress of [0, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1]) {
        for (const handle of handles) handle.progress = progress
        await frame()
        coreTargets.forEach((target, index) => {
          const a = read(target),
            b = read(engineTargets[index]!)
          const color = channels(a.background).map((value, channel) =>
            Math.abs(value - channels(b.background)[channel]!),
          )
          worst = Math.max(
            worst,
            Math.abs(a.x - b.x),
            Math.abs(a.y - b.y),
            Math.abs(a.scale - b.scale) * 100,
            Math.abs(a.rotate - b.rotate),
            Math.abs(a.opacity - b.opacity) * 100,
            Math.abs(a.radius - b.radius),
            ...color,
          )
        })
      }
      rows.push({ name, worst, durations: handles.map((handle) => handle.duration) })
      core.dispose()
      engine.dispose()
    }
    return rows
  })
  for (const row of rows) {
    expect(row.worst, row.name).toBeLessThan(1.5)
    expect(row.durations[0], row.name).toBeCloseTo(row.durations[1]!, -1)
  }
})

test('continues an interrupted spring from its velocity', async ({ page }) => {
  const samples = await page.evaluate(async () => {
    const { createWebRuntime, targets, read, frame } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [target] = targets()
    runtime.animate(
      target!,
      { x: [0, 200] },
      { type: 'spring', stiffness: 120, damping: 12 },
    )
    const before: number[] = []
    const start = performance.now()
    while (performance.now() - start < 140) {
      await frame()
      before.push(read(target!).x)
    }
    runtime.animate(target!, { x: 0 }, { type: 'spring', stiffness: 200, damping: 20 })
    const after = [read(target!).x]
    for (let i = 0; i < 6; i++) {
      await frame()
      after.push(read(target!).x)
    }
    return { before, after }
  })
  const last = samples.before.at(-1)!,
    previous = samples.before.at(-2)!
  expect(last).toBeGreaterThan(previous)
  expect(Math.abs(samples.after[0]! - last)).toBeLessThan(
    Math.abs(last - previous) * 2 + 1,
  )
  // The interrupted motion was moving away from the new target, so it keeps going briefly.
  expect(Math.max(...samples.after.slice(1, 3))).toBeGreaterThan(samples.after[0]!)
  expect(samples.after.at(-1)!).toBeLessThan(Math.max(...samples.after))
})

test('pauses, seeks, stops channels and settles its handle', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, targets, read, frame } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [target] = targets()
    const handle = runtime.animate(
      target!,
      { x: [0, 100], opacity: [0, 1] },
      {
        duration: 400,
        ease: 'linear',
      },
    )
    await frame()
    handle.pause()
    const held = read(target!).x
    await new Promise((resolve) => setTimeout(resolve, 120))
    const stillHeld = read(target!).x
    handle.progress = 0.5
    await frame()
    const seeked = { ...read(target!), paused: handle.paused, progress: handle.progress }
    handle.play()
    handle.stop(['opacity'])
    const opacityStopped = read(target!).opacity
    const completed = await handle
    const end = read(target!)
    const stopped = runtime.animate(target!, { y: 50 }, { duration: 400 })
    stopped.stop()
    return {
      held,
      stillHeld,
      seeked,
      opacityStopped,
      completed,
      end,
      stoppedFinished: await stopped.finished,
      duration: handle.duration,
    }
  })
  expect(out.stillHeld).toBe(out.held)
  expect(out.seeked.x).toBeCloseTo(50, 0)
  expect(out.seeked.opacity).toBeCloseTo(0.5, 1)
  expect(out.seeked.paused).toBe(true)
  expect(out.seeked.progress).toBeCloseTo(0.5, 2)
  expect(out.completed).toBe(false)
  expect(out.end.x).toBeCloseTo(100, 1)
  expect(out.end.opacity).toBeCloseTo(out.opacityStopped, 2)
  expect(out.stoppedFinished).toBe(false)
  expect(out.duration).toBe(400)
})

test('sequences steps by position, arrival and callbacks', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, sequence, targets, read, frame } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [a, b, c, d] = targets(4)
    const started: Record<string, number> = {}
    const origin = performance.now()
    const watch = async () => {
      while (Object.keys(started).length < 4 && performance.now() - origin < 3000) {
        await frame()
        for (const [name, target] of Object.entries({ a, b, c, d }))
          if (started[name] === undefined && read(target!).x > 0.5)
            started[name] = performance.now() - origin
      }
    }
    const steps = sequence(runtime, [
      [a!, { x: 40 }, { duration: 300 }],
      [b!, { x: 40 }, { duration: 300, at: '+100' }],
      [c!, { x: 40 }, { duration: 300, at: '<' }],
      () => runtime.animate(d!, { x: 40 }, { duration: 200 }),
    ])
    const [completed] = await Promise.all([steps.finished, watch()])
    return { completed, started }
  })
  expect(out.completed).toBe(true)
  const { a, b, c, d } = out.started as Record<string, number>
  expect(b! - a!).toBeGreaterThan(330)
  expect(Math.abs(c! - b!)).toBeLessThan(60)
  expect(d! - b!).toBeGreaterThan(250)
})

test('a scope owns what it creates', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, sequence, targets, frame } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [a, b] = targets(2)
    const scope = runtime.scope()
    const owned = scope.animate(a!, { x: 100 }, { duration: 1000 })
    const steps = sequence(scope, [[b!, { x: 100 }, { duration: 1000 }]])
    const free = runtime.animate(b!, { y: 20 }, { duration: 200 })
    await frame()
    scope.dispose()
    return {
      owned: await owned.finished,
      steps: await steps.finished,
      free: await free.finished,
      disposed: scope.disposed,
    }
  })
  expect(out).toEqual({ owned: false, steps: false, free: true, disposed: true })
})

test('reduced motion jumps transforms and keeps opacity playing', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, targets, read } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'always' })
    const [target] = targets()
    const handle = runtime.animate(
      target!,
      { x: [0, 80], opacity: [0, 1] },
      {
        duration: 400,
        ease: 'linear',
      },
    )
    await new Promise((resolve) => setTimeout(resolve, 200))
    const middle = read(target!)
    await handle
    return { middle, reduced: runtime.reducedMotion() }
  })
  expect(out.reduced).toBe(true)
  expect(out.middle.x).toBe(80)
  expect(out.middle.opacity).toBeGreaterThan(0.2)
  expect(out.middle.opacity).toBeLessThan(0.8)
})

test('timeScale stretches durations, delays and stagger', async ({ page }) => {
  const durations = await page.evaluate(() => {
    const { createWebRuntime, targets } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never', timeScale: 2 })
    const normal = runtime.animate(
      targets(2),
      { x: 10 },
      {
        duration: 400,
        delay: 100,
        stagger: 50,
      },
    ).duration
    runtime.configure({ timeScale: 0.5 })
    const slow = runtime.animate(
      targets(2),
      { x: 10 },
      {
        duration: 400,
        delay: 100,
        stagger: 50,
      },
    ).duration
    return { normal, slow }
  })
  expect(durations).toEqual({ normal: 275, slow: 1100 })
})

test('names the engine for options outside the core, which then play', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, fullEngine, targets, read } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [target] = targets()
    const errors = []
    for (const play of [
      () => runtime.animate(target!, { x: 10 }, { layer: 'hover' }),
      () => runtime.animate(target!, { path: 'M0 0 L10 10' }),
      () => runtime.animate(target!, { shadowOpacity: 0.5 }),
      () => runtime.animate(target!, { y: 10 }, { type: 'gravity' }),
    ])
      try {
        play()
      } catch (error) {
        errors.push(String(error))
      }
    fullEngine(runtime)
    await runtime.animate(target!, { x: 30 }, { layer: 'hover', duration: 50 })
    return { errors, x: read(target!).x }
  })
  expect(out.errors).toHaveLength(4)
  for (const error of out.errors) expect(error).toMatch(/fullEngine\(runtime\)/)
  expect(out.x).toBeCloseTo(30, 1)
})

test('hands moving elements to the engine when it attaches', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, fullEngine, targets, read, frame } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [target] = targets()
    const handle = runtime.animate(
      target!,
      { x: [0, 100], opacity: [0.2, 1] },
      {
        duration: 600,
        ease: 'linear',
      },
    )
    await new Promise((resolve) => setTimeout(resolve, 200))
    const before = read(target!).x
    const shown = document.timeline.currentTime as number
    fullEngine(runtime)
    const after = read(target!).x
    const elapsed = performance.now() - shown
    await frame()
    const moving = read(target!).x
    const completed = await handle
    return {
      before,
      after,
      elapsed,
      moving,
      completed,
      end: read(target!),
      animations: target!.getAnimations().length,
      inline: target!.style.transform,
    }
  })
  // The core continues from the current time; computed styles show the last frame's.
  expect(out.after).toBeGreaterThan(out.before - 1)
  expect(out.after).toBeLessThan(out.before + out.elapsed / 6 + 1)
  expect(out.moving).toBeGreaterThanOrEqual(out.after)
  expect(out.completed).toBe(true)
  expect(out.end.x).toBeCloseTo(100, 0)
  expect(out.end.opacity).toBeCloseTo(1, 2)
})

test('plays without a frame loop and writes styles only when it settles', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, targets } = window.core
    const [target] = targets()
    let frames = 0
    const request = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) => {
      frames++
      return request(callback)
    }
    let writes = 0
    const observer = new MutationObserver((records) => (writes += records.length))
    observer.observe(target!, { attributes: true, attributeFilter: ['style'] })
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    await runtime.animate(target!, { x: [0, 120], rotate: [0, 30] }, 'snappy')
    await new Promise((resolve) => setTimeout(resolve, 100))
    observer.disconnect()
    window.requestAnimationFrame = request
    return { frames, writes, inline: target!.style.transform }
  })
  expect(out.frames).toBe(0)
  expect(out.writes).toBeLessThanOrEqual(1)
  expect(out.inline).toMatch(/translate\(120px(, 0px)?\) rotate\(30deg\)/)
})

test('release restores inline styles and dispose stops everything', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, targets, frame } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [a, b] = targets(2, 'opacity: 0.5')
    await runtime.animate(a!, { x: 40, opacity: 1 }, { duration: 50 })
    runtime.release(a!)
    const released = { transform: a!.style.transform, opacity: a!.style.opacity }
    const running = runtime.animate(b!, { x: 40 }, { duration: 1000 })
    await frame()
    runtime.dispose()
    let afterDispose = ''
    try {
      runtime.animate(b!, { x: 0 })
    } catch (error) {
      afterDispose = String(error)
    }
    return {
      released,
      running: await running.finished,
      animations: b!.getAnimations().length,
      afterDispose,
    }
  })
  expect(out.released).toEqual({ transform: '', opacity: '0.5' })
  expect(out.running).toBe(false)
  expect(out.animations).toBe(0)
  expect(out.afterDispose).toMatch(/disposed/)
})

test('keeps the progress where motion stopped and rejects it on loops', async ({
  page,
}) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, targets } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [a, b] = targets(2)
    const finite = runtime.animate(a!, { x: [0, 100] }, { duration: 400, ease: 'linear' })
    await new Promise((resolve) => setTimeout(resolve, 150))
    finite.stop()
    const stopped = finite.progress
    await new Promise((resolve) => setTimeout(resolve, 100))
    const loop = runtime.animate(b!, { x: [0, 10] }, { duration: 200, repeat: Infinity })
    const errors = []
    try {
      void loop.progress
    } catch (error) {
      errors.push((error as Error).name)
    }
    try {
      loop.progress = 0.5
    } catch (error) {
      errors.push((error as Error).name)
    }
    loop.stop()
    return { stopped, later: finite.progress, errors, duration: loop.duration }
  })
  expect(out.stopped).toBeGreaterThan(0.2)
  expect(out.stopped).toBeLessThan(0.7)
  expect(out.later).toBe(out.stopped)
  expect(out.errors).toEqual(['RangeError', 'RangeError'])
  expect(out.duration).toBe(Infinity)
})

test('releases targets that leave the document', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, targets, frame } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const [a, b] = targets(2, 'opacity: 0.5')
    const moving = runtime.animate(a!, { x: 100, opacity: 1 }, { duration: 150 })
    await frame()
    a!.remove()
    const completed = await moving.finished
    runtime.animate(b!, { x: 10 }, { duration: 50 })
    return {
      completed,
      inline: { transform: a!.style.transform, opacity: a!.style.opacity },
      animations: a!.getAnimations().length,
    }
  })
  expect(out.completed).toBe(false)
  expect(out.inline).toEqual({ transform: '', opacity: '0.5' })
  expect(out.animations).toBe(0)
})

test('engine features accept a handle the core started', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { createWebRuntime, withTimelineCues, playbackProgress, targets } = window.core
    const runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const scope = runtime.scope()
    const [a, b] = targets(2)
    const first = scope.animate(a!, { x: [0, 60] }, { duration: 300, ease: 'linear' })
    const cued: number[] = []
    const start = performance.now()
    withTimelineCues(scope, first, [
      { name: 'half', at: 150, effect: () => void cued.push(performance.now() - start) },
    ])
    const second = scope.animate(b!, { x: [0, 60] }, { duration: 300, ease: 'linear' })
    const progress = playbackProgress(scope, second)
    await new Promise((resolve) => setTimeout(resolve, 150))
    const middle = progress.get()
    const completed = await Promise.all([first.finished, second.finished])
    return { cued, middle, end: progress.get(), completed }
  })
  expect(out.cued).toHaveLength(1)
  expect(out.cued[0]).toBeGreaterThan(100)
  expect(out.middle).toBeGreaterThan(0.2)
  expect(out.middle).toBeLessThan(0.8)
  expect(out.end).toBe(1)
  expect(out.completed).toEqual([true, true])
})

test('removed targets release paused, settled and bound channels without a later play', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { createWebRuntime, targets, contextOf, motionValue, bind, frame, gestures } =
      window.core
    const runtime = createWebRuntime(document)
    const core = contextOf(runtime).host.core!
    const [outer, inner, target, settled, bound] = targets(5) as [
      HTMLDivElement,
      HTMLDivElement,
      HTMLDivElement,
      HTMLDivElement,
      HTMLDivElement,
    ]
    const parent = outer.attachShadow({ mode: 'closed' })
    parent.append(inner)
    const nested = inner.attachShadow({ mode: 'open' })
    const source = motionValue(runtime, 5)
    const binding = bind(runtime, bound, { x: source })
    const input = gestures(runtime, target, { pan: true })
    const paused = runtime.animate(target, { y: 100 }, { duration: 5000 })
    paused.pause()
    await runtime.animate(settled, { opacity: 0.5 }, { duration: 0 }).finished
    nested.append(target, settled, bound)
    await frame()
    const moved = [core.player.surfaces.size, input.disposed, paused.paused]
    inner.remove()
    await frame()
    const state = [
      core.player.surfaces.size,
      core.handles.size,
      input.disposed,
      await paused.finished,
      settled.style.opacity,
      bound.style.transform,
    ]
    binding.dispose()
    runtime.dispose()
    return { moved, state }
  })
  expect(result).toEqual({ moved: [3, false, true], state: [0, 0, true, false, '', ''] })
})

test('inspection counts existing inputs and surfaces across handoff without activating features', async ({
  page,
}) => {
  const reports = await page.evaluate(async () => {
    const { inspect, createWebRuntime, targets, fullEngine, gestures, frame, contextOf } =
      window.core
    const runtime = createWebRuntime(document)
    const empty = inspect(runtime)
    const unchanged =
      !contextOf(runtime).host.core!.share && !contextOf(runtime).host.engine
    const [el] = targets()
    gestures(runtime, el!, { pan: true })
    runtime.set(el!, { x: 10 })
    await frame()
    const core = inspect(runtime)
    fullEngine(runtime)
    const engine = inspect(runtime)
    el!.remove()
    const removed = inspect(runtime)
    await frame()
    const cleaned = inspect(runtime)
    runtime.dispose()
    return {
      empty,
      unchanged,
      core,
      engine,
      removed,
      cleaned,
      disposed: inspect(runtime),
    }
  })
  expect(reports.unchanged).toBe(true)
  expect(reports.empty).toMatchObject({
    backend: 'core',
    surfaces: 0,
    values: 0,
    framePending: false,
  })
  expect(reports.core).toMatchObject({
    backend: 'core',
    registeredInputs: 1,
    activeInputs: 0,
    surfaces: 1,
  })
  expect(reports.engine).toMatchObject({
    backend: 'engine',
    registeredInputs: 1,
    surfaces: 1,
  })
  expect(reports.removed.detachedTargets).toBe(1)
  expect(reports.cleaned).toMatchObject({
    registeredInputs: 0,
    surfaces: 0,
    detachedTargets: 0,
  })
  expect(reports.disposed).toMatchObject({ disposed: true, frameTasks: 0, values: 0 })
})

test('geometry leases follow their surface and cannot reclaim a remounted element', async ({
  page,
}) => {
  const counts = await page.evaluate(async () => {
    const { createWebRuntime, targets, frame, fullEngine, contextOf } = window.core
    const runtime = createWebRuntime(document)
    const [element] = targets()
    const old = runtime.observeGeometry(element!)
    const core = contextOf(runtime).host.core!
    const before = core.player.surfaces.size
    element!.remove()
    await frame()
    const released = core.player.surfaces.size
    document.body.append(element!)
    const next = runtime.observeGeometry(element!)
    old.dispose()
    fullEngine(runtime)
    const engine = contextOf(runtime).host.engine!
    const transferred = engine.surfaces.get(element!)?.geometryObservers
    next.dispose()
    const after = engine.surfaces.get(element!)?.geometryObservers ?? 0
    runtime.dispose()
    return [before, released, transferred, after]
  })
  expect(counts).toEqual([1, 0, 1, 0])
})
