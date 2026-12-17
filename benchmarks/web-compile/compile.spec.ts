import { expect, test, type Page } from '@playwright/test'

declare global {
  interface Window {
    hydrated?: number
  }
}

const simplifiedStops = 0.1
const simplifiedPixels = 0.1

interface Case {
  name: string
  count: number
  animation: unknown
  options?: unknown
  className: string
  plan: unknown
}
interface Chunk {
  fileName: string
  isEntry: boolean
  isDynamicEntry: boolean
  bytes: number
  modules: string[]
}
interface Build {
  warnings: string[]
  reports: { css: number; dynamic: unknown[] }[]
  chunks: Chunk[]
  css: { fileName: string; bytes: number }[]
}

async function open(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => window.compile !== undefined)
  const response = await page.request.get('/cases.json')
  return (await response.json()) as Case[]
}

type Worst = Record<'translate' | 'matrix' | 'opacity' | 'color' | 'radius', number>
interface Row {
  name: string
  effects: number
  where: string
  /** Compiled CSS against the core's own effects. */
  live: Worst
  /** Compiled CSS against the curves the core evaluates while paused. */
  compiledExact?: Worst
  /** The core's own effects against the same curves. */
  coreExact?: Worst
}

/**
 * Plays each case on compiled CSS and on the Web core, then reads both at the same run
 * times. With `exact`, a third set holds each time through the core's paused handle,
 * which evaluates the curves instead of their CSS easings.
 */
function compare(
  page: Page,
  cases: Case[],
  options: { exact?: boolean; reduced?: boolean; calls?: boolean },
) {
  return page.evaluate(
    ({ cases, exact, reduced, calls }) => {
      const { createWebRuntime, compiledRuntime, play, targets, read, stage } =
        window.compile
      const channels = (color: string) =>
        (color.match(/-?[\d.]+(e-?\d+)?/g) ?? []).slice(0, 3).map(Number)
      const empty = () => ({ translate: 0, matrix: 0, opacity: 0, color: 0, radius: 0 })
      const difference = (a: ReturnType<typeof read>, b: ReturnType<typeof read>) => ({
        translate: Math.max(
          ...[12, 13, 14].map((i) => Math.abs(a.matrix[i]! - b.matrix[i]!)),
        ),
        matrix: a.own.some((value) => value !== 'none')
          ? Infinity
          : Math.max(
              ...a.matrix.map((value, i) =>
                [12, 13, 14].includes(i) ? 0 : Math.abs(value - b.matrix[i]!) * 100,
              ),
            ),
        opacity: Math.abs(a.opacity - b.opacity) * 100,
        color: Math.max(
          ...channels(a.background).map((v, i) =>
            Math.abs(v - channels(b.background)[i]!),
          ),
        ),
        radius: Math.abs(a.radius - b.radius),
      })
      const merge = (worst: ReturnType<typeof empty>, next: ReturnType<typeof empty>) => {
        for (const key of Object.keys(worst) as (keyof typeof worst)[])
          worst[key] = Math.max(worst[key], next[key])
      }
      // The core reads its clock while it builds a run; holding it still starts every
      // effect at the run's origin, as the build-time capture does.
      const clock = performance.now.bind(performance)
      const rows = []
      for (const entry of cases) {
        stage.replaceChildren()
        const still = clock()
        performance.now = () => still
        const motion = createWebRuntime(document, {
          reducedMotion: reduced ? 'always' : 'never',
        })
        const compiled = targets(entry.count, calls ? '' : entry.className)
        if (calls)
          play(
            compiledRuntime(document, { reducedMotion: reduced ? 'always' : 'never' }),
            compiled,
            entry.plan as never,
          )
        const runtime = targets(entry.count)
        const held = exact ? targets(entry.count) : []
        const handle = motion.animate(
          runtime,
          entry.animation as never,
          entry.options as never,
        )
        const hold = exact
          ? motion.animate(held, entry.animation as never, entry.options as never)
          : undefined
        hold?.pause()
        const animations = compiled.flatMap((element) => element.getAnimations())
        for (const animation of animations) animation.pause()
        const length = Number.isFinite(handle.duration) ? handle.duration : 1600
        const played = runtime.flatMap((element) => element.getAnimations())
        for (const animation of played) animation.pause()
        const times = [
          0, 8, 16, 33, 50, 80, 120, 160, 220, 300, 400, 520, 650, 800, 1000, 1300,
        ]
          .filter((time) => time < length)
          .concat([length, length + 50])
        const live = empty(),
          compiledExact = empty(),
          coreExact = empty()
        let where = '',
          worstTranslate = 0
        for (const time of times) {
          for (const animation of animations) animation.currentTime = time
          for (const animation of played) animation.currentTime = time
          if (hold) hold.progress = Math.min(1, time / length)
          compiled.forEach((element, index) => {
            const a = read(element),
              b = read(runtime[index]!)
            const next = difference(a, b)
            if (next.translate > worstTranslate) {
              worstTranslate = next.translate
              where = `${time}ms #${index}`
            }
            merge(live, next)
            if (!hold) return
            const c = read(held[index]!)
            merge(compiledExact, difference(a, c))
            merge(coreExact, difference(b, c))
          })
        }
        rows.push({
          name: entry.name,
          effects: animations.length,
          where,
          live,
          ...(exact && { compiledExact, coreExact }),
        })
        motion.dispose()
        performance.now = clock
      }
      return rows as Row[]
    },
    { cases, exact: !!options.exact, reduced: !!options.reduced, calls: !!options.calls },
  )
}

test('compiled CSS plays the effects the core creates', async ({ page }, info) => {
  const rows = await compare(page, await open(page), {})
  info.annotations.push({ type: 'parity', description: JSON.stringify(rows) })
  for (const row of rows) {
    expect(row.effects, row.name).toBeGreaterThan(0)
    expect(row.live.translate, `${row.name} at ${row.where}`).toBeLessThan(
      simplifiedPixels,
    )
    expect(row.live.matrix, row.name).toBeLessThan(simplifiedStops)
    expect(row.live.opacity, row.name).toBeLessThan(simplifiedStops)
    expect(row.live.color, row.name).toBeLessThan(0.5)
    expect(row.live.radius, row.name).toBeLessThan(0.01)
  }
})

test('compiled CSS is as close to the exact curves as the core', async ({
  page,
}, info) => {
  const rows = await compare(page, await open(page), { exact: true })
  info.annotations.push({ type: 'exact', description: JSON.stringify(rows) })
  for (const row of rows)
    for (const key of Object.keys(row.live) as (keyof Worst)[])
      expect(row.compiledExact![key], `${row.name} ${key}`).toBeLessThanOrEqual(
        row.coreExact![key] + 0.05,
      )
})

test('reduced motion matches the core', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const rows = await compare(page, await open(page), { reduced: true })
  for (const row of rows) {
    expect(row.live.translate, `${row.name} at ${row.where}`).toBeLessThan(
      simplifiedPixels,
    )
    expect(row.live.matrix, row.name).toBeLessThan(simplifiedStops)
    expect(row.live.opacity, row.name).toBeLessThan(simplifiedStops)
  }
})

test('compiled calls play the effects the core creates', async ({ page }) => {
  const cases = await open(page)
  for (const reduced of [false, true]) {
    const rows = await compare(page, cases, { calls: true, reduced })
    for (const row of rows) {
      expect(row.effects, row.name).toBeGreaterThan(0)
      expect(row.live.translate, `${row.name} at ${row.where}`).toBeLessThan(
        simplifiedPixels,
      )
      expect(row.live.matrix, row.name).toBeLessThan(simplifiedStops)
      expect(row.live.opacity, row.name).toBeLessThan(simplifiedStops)
      expect(row.live.color, row.name).toBeLessThan(0.5)
      expect(row.live.radius, row.name).toBeLessThan(0.01)
    }
  }
})

test('compiled calls finish, interrupt and stop like the core', async ({ page }) => {
  const cases = await open(page)
  const out = await page.evaluate(async (cases) => {
    const { createWebRuntime, compiledRuntime, play, targets, read, stage } =
      window.compile
    const plan = (name: string) => cases.find((entry) => entry.name === name)!
    const runtime = compiledRuntime(document, { reducedMotion: 'never' })
    const core = createWebRuntime(document, { reducedMotion: 'never' })
    const both = (name: string, a: HTMLElement, b: HTMLElement) => {
      const entry = plan(name)
      return [
        play(runtime, a, entry.plan as never),
        core.animate(b, entry.animation as never, entry.options as never),
      ]
    }
    const snapshot = (element: HTMLElement) => ({
      ...read(element),
      inline: [element.style.transform, element.style.opacity],
      running: element.getAnimations().length,
    })
    stage.replaceChildren()
    const [a, b] = targets(2)
    const done = await Promise.all(both('fadeInUp preset', a!, b!).map((h) => h.finished))
    const completed = { done, a: snapshot(a!), b: snapshot(b!) }

    stage.replaceChildren()
    const [c, d] = targets(2)
    const first = both('per-property transition', c!, d!)
    const second = both('keyframes, times and eases', c!, d!)
    const firstDone = await Promise.all(first.map((h) => h.finished))
    const steps = []
    for (const time of [0, 100, 250, 400, 599]) {
      for (const element of [c!, d!])
        for (const animation of element.getAnimations()) {
          animation.pause()
          animation.currentTime = time
        }
      steps.push([
        read(c!).matrix[12],
        read(d!).matrix[12],
        read(c!).opacity,
        read(d!).opacity,
      ])
    }
    for (const element of [c!, d!])
      for (const animation of element.getAnimations()) animation.play()
    const secondDone = await Promise.all(second.map((h) => h.finished))
    const interrupted = {
      firstDone,
      secondDone,
      steps,
      c: snapshot(c!),
      d: snapshot(d!),
    }

    stage.replaceChildren()
    const [e, f] = targets(2)
    const stopped = both('named spring', e!, f!)
    for (const handle of stopped) handle.stop()
    const stopDone = await Promise.all(stopped.map((h) => h.finished))
    core.dispose()
    return {
      completed,
      interrupted,
      stop: { stopDone, e: snapshot(e!).running, f: snapshot(f!).running },
    }
  }, cases)
  expect(out.completed.done).toEqual([true, true])
  expect(out.completed.a.running).toBe(0)
  expect(out.completed.b.running).toBe(0)
  expect(out.completed.a.opacity).toBe(out.completed.b.opacity)
  expect(out.completed.a.matrix).toEqual(out.completed.b.matrix)
  expect(out.interrupted.firstDone).toEqual([false, false])
  expect(out.interrupted.secondDone).toEqual([true, true])
  for (const [x1, x2, o1, o2] of out.interrupted.steps) {
    expect(Math.abs(x1! - x2!)).toBeLessThan(0.01)
    expect(Math.abs(o1! - o2!)).toBeLessThan(0.001)
  }
  expect(out.interrupted.c.matrix).toEqual(out.interrupted.d.matrix)
  expect(out.interrupted.c.opacity).toBe(out.interrupted.d.opacity)
  expect(out.stop).toEqual({ stopDone: [false, false], e: 0, f: 0 })
})

async function builds(page: Page) {
  const response = await page.request.get('/build.json')
  return (await response.json()) as { landing: Build; still: Build }
}

const jolt = (module: string) => /\/src\/(web|core)\//.test(module)

test('the landing page ships no animation JavaScript', async ({ page }, info) => {
  const { landing, still } = await builds(page)
  for (const build of [landing, still]) {
    expect(build.warnings).toEqual([])
    // The client and SSR each compile the same 12 bindings once.
    expect(build.reports).toMatchObject([
      { css: 12, dynamic: [] },
      { css: 12, dynamic: [] },
    ])
    const initial = build.chunks.filter((chunk) => !chunk.isDynamicEntry)
    expect(initial.flatMap((chunk) => chunk.modules).filter(jolt)).toEqual([])
  }
  expect(still.chunks.filter((chunk) => chunk.isDynamicEntry)).toEqual([])
  const fallback = landing.chunks.filter((chunk) => chunk.isDynamicEntry)
  expect(fallback.flatMap((chunk) => chunk.modules).some(jolt)).toBe(true)
  const entryBytes = (build: Build) =>
    build.chunks.filter((chunk) => chunk.isEntry).reduce((sum, c) => sum + c.bytes, 0)
  info.annotations.push({
    type: 'bytes',
    description: JSON.stringify({
      entryWithFallback: entryBytes(landing),
      entryWithoutFallback: entryBytes(still),
      fallbackChunk: fallback.reduce((sum, chunk) => sum + chunk.bytes, 0),
      css: landing.css.reduce((sum, file) => sum + file.bytes, 0),
    }),
  })

  for (const path of ['/landing/', '/landing-still/']) {
    await page.goto(path)
    await page.waitForFunction(() => window.hydrated !== undefined)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(500)
    const { scripts, views } = await page.evaluate(() => ({
      scripts: performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((name) => name.endsWith('.js')),
      views: CSS.supports('animation-timeline: view()'),
    }))
    const loaded = scripts.filter((name) => /\/compiled-[^/]*\.js$/.test(name))
    expect(loaded, path).toHaveLength(views || path === '/landing-still/' ? 0 : 1)
  }
})

test('the first entrance frame shows before hydration', async ({
  page,
  browserName,
}, info) => {
  await page
    .context()
    .addCookies([{ name: 'delay', value: '2500', url: 'http://127.0.0.1:4319' }])
  if (browserName === 'chromium') {
    const session = await page.context().newCDPSession(page)
    await session.send('Network.enable')
    await session.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    })
  }
  await page.addInitScript(() => {
    const frames: { time: number; opacity: number; y: number }[] = []
    ;(window as unknown as { frames: typeof frames }).frames = frames
    const sample = () => {
      const heading = document.querySelector('h1')
      if (heading) {
        const style = getComputedStyle(heading)
        frames.push({
          time: performance.now(),
          opacity: Number(style.opacity),
          y: new DOMMatrix(style.transform === 'none' ? undefined : style.transform).m42,
        })
      }
      if (frames.length < 600) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.goto('/landing/')
  await page.waitForFunction(() => window.hydrated !== undefined, undefined, {
    timeout: 20000,
  })
  const { frames, hydrated } = await page.evaluate(() => ({
    frames: (
      window as unknown as { frames: { time: number; opacity: number; y: number }[] }
    ).frames,
    hydrated: window.hydrated!,
  }))
  // Like the adapter tests, check the order of real paints. A busy WebKit
  // worker can sample just one intermediate frame of the entrance.
  const moving = frames.find((frame) => frame.opacity > 0 && frame.opacity < 1)
  const settled = frames.find(
    (frame) =>
      moving &&
      frame.time > moving.time &&
      frame.opacity === 1 &&
      Math.abs(frame.y) < 0.01,
  )
  info.annotations.push({
    type: 'timing',
    description: JSON.stringify({
      firstFrame: frames[0]?.time,
      firstMoving: moving?.time,
      settled: settled?.time,
      hydrated,
    }),
  })
  expect(moving?.time).toBeLessThan(hydrated)
  expect(settled?.time).toBeLessThan(hydrated)
  expect(hydrated).toBeGreaterThan(2500)
})

test('hover and press follow the pointer without listeners', async ({ page }) => {
  await page.goto('/landing-still/')
  const button = page.locator('button.primary')
  await page.waitForTimeout(900)
  const read = () =>
    button.evaluate((element) => {
      const style = getComputedStyle(element)
      return { scale: style.scale, translate: style.translate }
    })
  await button.hover()
  await page.waitForTimeout(700)
  expect(await read()).toEqual({ scale: '1.05', translate: '0px -2px' })
  await page.mouse.down()
  await page.waitForTimeout(700)
  expect((await read()).scale).toBe('0.94')
  await page.mouse.up()
  await page.waitForTimeout(700)
  expect((await read()).scale).toBe('1.05')
  await page.mouse.move(0, 0)
  await page.waitForTimeout(700)
  expect(await read()).toEqual({ scale: 'none', translate: 'none' })
})

test('in-view motion follows the element into the viewport', async ({ page }) => {
  await page.goto('/landing/')
  await page.waitForFunction(() => window.hydrated !== undefined)
  const views = await page.evaluate(() => CSS.supports('animation-timeline: view()'))
  const card = page.locator('.plan').first()
  const opacity = () =>
    card.evaluate((element) => Number(getComputedStyle(element).opacity))
  const scrollTo = (fraction: number) =>
    card.evaluate((element: HTMLElement, fraction) => {
      const top = element.getBoundingClientRect().top + scrollY
      window.scrollTo(0, top - innerHeight + element.offsetHeight * fraction)
    }, fraction)
  await scrollTo(-0.5)
  await page.waitForTimeout(300)
  if (views) {
    expect(await opacity()).toBe(0)
    await scrollTo(0.6)
    await page.waitForTimeout(300)
    const partial = await opacity()
    expect(partial).toBeGreaterThan(0)
    await scrollTo(3)
    await page.waitForTimeout(300)
    expect(await opacity()).toBe(1)
    expect(await opacity()).toBeGreaterThan(partial)
  } else {
    await page.waitForTimeout(500)
    expect(await opacity()).toBe(0)
    await scrollTo(2)
    await page.waitForTimeout(1200)
    expect(await opacity()).toBe(1)
  }
})
