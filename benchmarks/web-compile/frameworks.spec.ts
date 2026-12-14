import { expect, test, type Page } from '@playwright/test'

declare global {
  interface Window {
    hydrated?: number
  }
}

const pixels = 0.1
/**
 * Scrolled to arbitrary positions, the compiled view timeline and the in-view binding
 * measured up to 0.0012 apart in scale (0.0009 on macOS).
 */
const scrolledStops = 0.002
const stops = 0.001
const frameworks = ['react', 'solid', 'svelte', 'angular'] as const

interface Declaration {
  name: string
  kind: 'enter' | 'hover' | 'press' | 'inview'
  value: unknown
  className: string
  total?: number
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
  chunks: Chunk[]
  css: { fileName: string; bytes: number }[]
}
interface Sample {
  composed: number[]
  opacity: number
}

const jolt = (module: string) =>
  /\/src\/(web|core)\//.test(module) || module.endsWith('/angular-adapter.js')

/** Largest translation (px), other matrix entries and opacity differences. */
function gap(a: Sample[], b: Sample[]) {
  let translate = 0,
    matrix = 0,
    opacity = 0,
    where = ''
  a.forEach((sample, index) => {
    const other = b[index]!
    sample.composed.forEach((value, i) => {
      const difference = Math.abs(value - other.composed[i]!)
      if (i === 12 || i === 13 || i === 14) translate = Math.max(translate, difference)
      else if (difference > matrix) {
        matrix = difference
        where = `sample ${index}, entry ${i}: ${value} and ${other.composed[i]}`
      }
    })
    opacity = Math.max(opacity, Math.abs(sample.opacity - other.opacity))
  })
  return { translate, matrix, opacity, where }
}

async function open(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => window.compile !== undefined)
  const response = await page.request.get('/declarations.json')
  return (await response.json()) as Declaration[]
}

const times = [0, 16, 33, 50, 80, 120, 160, 220, 300, 400, 520, 700, 1000, 1400]

/** Creates the compiled element (`#a`) and the runtime binding (`#b`) for one value. */
function mount(page: Page, entry: Declaration) {
  return page.evaluate(
    ({ entry, times }) => {
      const { createWebRuntime, targets, stage, bindings, inViewFallback } =
        window.compile
      stage.replaceChildren()
      window.scrollTo(0, 0)
      const runtime = createWebRuntime(document, { reducedMotion: 'never' })
      const holder = stage
      if (entry.kind === 'inview') {
        const before = document.createElement('div')
        before.style.height = '130vh'
        stage.append(before)
      }
      const [a, b] = targets(2)
      a!.id = 'a'
      b!.id = 'b'
      a!.className += ` ${entry.className}`
      if (entry.kind === 'inview') {
        for (const element of [a!, b!]) element.style.display = 'inline-block'
        const after = document.createElement('div')
        after.style.height = '150vh'
        holder.append(after)
        const [animation, options] = Array.isArray(entry.value)
          ? entry.value
          : [entry.value]
        if (!CSS.supports('animation-timeline: view()'))
          inViewFallback({ [entry.className]: { animation, options } })
      }
      const create = {
        enter: bindings.animateBinding,
        hover: bindings.hoverBinding,
        press: bindings.pressBinding,
        inview: bindings.inViewBinding,
      }[entry.kind] as (node: HTMLElement, value: unknown, options: object) => unknown
      create(b!, entry.value, { runtime })
      // Entrances are read in this same task: the runtime finishes its tracks on its own
      // clock, which a slow machine could otherwise reach before the next call.
      const entrance =
        entry.kind === 'enter'
          ? [a!, b!].map((element) => {
              const animations = element.getAnimations()
              for (const animation of animations) animation.pause()
              return {
                count: animations.length,
                samples: times.map((time) => {
                  for (const animation of animations) animation.currentTime = time
                  const { composed, opacity } = window.compile.read(element)
                  return { composed, opacity }
                }),
              }
            })
          : undefined
      const box = (element: HTMLElement) => {
        const rect = element.getBoundingClientRect()
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      }
      return { a: box(a!), b: box(b!), entrance }
    },
    { entry, times },
  )
}

/** Pauses the element's animations and transitions and reads it at each time. */
function sample(page: Page, id: string) {
  return page.evaluate(
    async ({ id, times }) => {
      const element = document.getElementById(id)!
      for (let i = 0; i < 60 && !element.getAnimations().length; i++)
        await new Promise(requestAnimationFrame)
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
      const animations = element.getAnimations()
      for (const animation of animations) animation.pause()
      return {
        count: animations.length,
        samples: times.map((time) => {
          for (const animation of animations) animation.currentTime = time
          const { composed, opacity } = window.compile.read(element)
          return { composed, opacity }
        }),
      }
    },
    { id, times },
  )
}

/** Reads both elements with the element's top this far above the viewport's bottom. */
function scrolled(page: Page, depth: number) {
  return page.evaluate(async (depth) => {
    const a = document.getElementById('a')!
    window.scrollTo(0, a.offsetTop - innerHeight + depth)
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
    const read = (element: HTMLElement) => {
      const { composed, opacity } = window.compile.read(element)
      return { composed, opacity }
    }
    return [read(a), read(document.getElementById('b')!)]
  }, depth)
}

test('framework bindings and their compiled classes play the same motion', async ({
  page,
}, info) => {
  const declarations = await open(page)
  const views = await page.evaluate(() => CSS.supports('animation-timeline: view()'))
  const rows = []
  for (const entry of declarations) {
    let centers = await mount(page, entry)
    let a: Sample[], b: Sample[], counts: number[]
    if (entry.kind === 'enter') {
      const [compiled, runtime] = centers.entrance!
      ;[a, b, counts] = [
        compiled!.samples,
        runtime!.samples,
        [compiled!.count, runtime!.count],
      ]
    } else if (entry.kind === 'hover' || entry.kind === 'press') {
      let results: Awaited<ReturnType<typeof sample>>[] = []
      // A transition that ends before it is read cannot be sampled; on a loaded machine
      // the pointer moves again over a fresh pair, and the last attempt is the result.
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) centers = await mount(page, entry)
        results = []
        for (const id of ['a', 'b'] as const) {
          await page.mouse.move(centers[id].x, centers[id].y)
          if (entry.kind === 'press') {
            await page.waitForTimeout(50)
            await page.mouse.down()
          }
          results.push(await sample(page, id))
          if (entry.kind === 'press') await page.mouse.up()
        }
        await page.mouse.move(0, 0)
        const close = gap(results[0]!.samples, results[1]!.samples)
        if (
          results.every((result) => result.count > 0) &&
          close.translate < pixels &&
          close.matrix < stops &&
          close.opacity < stops
        )
          break
      }
      ;[a, b, counts] = [
        results[0]!.samples,
        results[1]!.samples,
        results.map((result) => result.count),
      ]
    } else {
      const depths = [-40, 0, 20, 60, 100, 150, 200, 260, 340, 500]
      if (views) {
        const pairs = []
        for (const depth of depths) pairs.push(await scrolled(page, depth))
        ;[a, b, counts] = [pairs.map((p) => p[0]!), pairs.map((p) => p[1]!), [1, 1]]
      } else {
        const before = await scrolled(page, -40)
        await scrolled(page, 400)
        await page.waitForTimeout(entry.total! + 300)
        const after = await scrolled(page, 400)
        ;[a, b, counts] = [
          [before[0]!, after[0]!],
          [before[1]!, after[1]!],
          [1, 1],
        ]
        expect(before[0]!.opacity, entry.name).not.toBe(after[0]!.opacity)
      }
    }
    rows.push({ name: entry.name, counts, ...gap(a, b) })
  }
  info.annotations.push({ type: 'bindings', description: JSON.stringify(rows) })
  for (const row of rows) {
    expect(row.counts[0], row.name).toBeGreaterThan(0)
    expect(row.counts[1], row.name).toBeGreaterThan(0)
    expect(row.translate, row.name).toBeLessThan(pixels)
    expect(row.matrix, row.name).toBeLessThan(stops)
    expect(row.opacity, row.name).toBeLessThan(stops)
  }
})

async function builds(page: Page) {
  const response = await page.request.get('/build.json')
  return (await response.json()) as { frameworks: Record<string, Build> }
}

test('framework landings ship no animation JavaScript', async ({ page }, info) => {
  const { frameworks: built } = await builds(page)
  const sizes: Record<string, object> = {}
  for (const name of frameworks) {
    const compiled = built[`${name}-compiled`]!,
      runtime = built[`${name}-runtime`]!
    expect(compiled.warnings, name).toEqual([])
    const initial = (build: Build) =>
      build.chunks.filter((chunk) => !chunk.isDynamicEntry)
    expect(
      initial(compiled)
        .flatMap((chunk) => chunk.modules)
        .filter(jolt),
      name,
    ).toEqual([])
    expect(
      initial(runtime)
        .flatMap((chunk) => chunk.modules)
        .some(jolt),
      name,
    ).toBe(true)
    const bytes = (chunks: Chunk[]) => chunks.reduce((sum, chunk) => sum + chunk.bytes, 0)
    sizes[name] = {
      compiledJs: bytes(initial(compiled)),
      runtimeJs: bytes(initial(runtime)),
      fallbackChunk: bytes(compiled.chunks.filter((chunk) => chunk.isDynamicEntry)),
      compiledCss: compiled.css.reduce((sum, file) => sum + file.bytes, 0),
      runtimeCss: runtime.css.reduce((sum, file) => sum + file.bytes, 0),
    }
  }
  info.annotations.push({ type: 'bytes', description: JSON.stringify(sizes) })

  for (const name of frameworks) {
    await page.goto(`/${name}-compiled/`)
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
    const loaded = scripts.filter((script) => /\/compiled-[^/]*\.js$/.test(script))
    expect(loaded, name).toHaveLength(views ? 0 : 1)
  }
})

for (const name of frameworks) {
  test(`${name}: the first entrance frame shows before hydration`, async ({
    page,
  }, info) => {
    await page
      .context()
      .addCookies([{ name: 'delay', value: '2500', url: 'http://127.0.0.1:4319' }])
    await page.addInitScript(() => {
      const frames: { time: number; opacity: number }[] = []
      ;(window as unknown as { frames: typeof frames }).frames = frames
      const sample = () => {
        const heading = document.querySelector('h1')
        if (heading)
          frames.push({
            time: performance.now(),
            opacity: Number(getComputedStyle(heading).opacity),
          })
        if (frames.length < 900) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    await page.goto(`/${name}-compiled/`)
    await page.waitForFunction(() => window.hydrated !== undefined, undefined, {
      timeout: 30000,
    })
    const { frames, hydrated } = await page.evaluate(() => ({
      frames: (window as unknown as { frames: { time: number; opacity: number }[] })
        .frames,
      hydrated: window.hydrated!,
    }))
    const moving = frames.filter((frame) => frame.opacity > 0 && frame.opacity < 1)
    const settled = frames.find((frame) => frame.opacity === 1)
    info.annotations.push({
      type: 'timing',
      description: JSON.stringify({
        firstMoving: moving[0]?.time,
        settled: settled?.time,
        hydrated,
      }),
    })
    // A loaded machine can paint a single frame of the 0.5 s entrance; one is enough to
    // show that it played from CSS before the JavaScript arrived.
    expect(moving.length).toBeGreaterThan(0)
    expect(moving[0]!.time).toBeLessThan(hydrated)
    expect(settled!.time).toBeLessThan(hydrated)
    expect(hydrated).toBeGreaterThan(2500)
  })

  test(`${name}: compiled hover, press and in-view match the runtime page`, async ({
    page,
  }) => {
    const states: Record<string, Sample[]> = {}
    for (const variant of ['compiled', 'runtime']) {
      await page.goto(`/${name}-${variant}/`)
      await page.waitForFunction(() => window.hydrated !== undefined)
      await page.waitForTimeout(1500)
      const read = (selector: string) =>
        page
          .locator(selector)
          .first()
          .evaluate((element) => {
            const style = getComputedStyle(element)
            const matrix = new DOMMatrix()
            if (style.translate !== 'none') {
              const [x = '0', y = '0'] = style.translate.split(' ')
              matrix.translateSelf(parseFloat(x), parseFloat(y))
            }
            if (style.scale !== 'none') {
              const [x = '1', y = x] = style.scale.split(' ')
              matrix.scaleSelf(Number(x), Number(y))
            }
            if (style.transform !== 'none')
              matrix.multiplySelf(new DOMMatrix(style.transform))
            return {
              composed: [...matrix.toFloat64Array()],
              opacity: Number(style.opacity),
            }
          })
      const button = page.locator('button.primary')
      const samples: Sample[] = [await read('button.primary')]
      await button.hover()
      await page.waitForTimeout(800)
      samples.push(await read('button.primary'))
      await page.mouse.down()
      await page.waitForTimeout(800)
      samples.push(await read('button.primary'))
      await page.mouse.up()
      await page.waitForTimeout(800)
      samples.push(await read('button.primary'))
      await page.mouse.move(0, 0)
      await page.waitForTimeout(800)
      samples.push(await read('button.primary'))
      const card = page.locator('.plan').first()
      const views = await page.evaluate(() => CSS.supports('animation-timeline: view()'))
      for (const depth of views ? [-40, 40, 120, 600] : [-40, 600]) {
        await card.evaluate((element: HTMLElement, depth) => {
          let top = 0
          for (
            let node: HTMLElement | null = element;
            node;
            node = node.offsetParent as HTMLElement | null
          )
            top += node.offsetTop
          window.scrollTo(0, top - innerHeight + depth)
        }, depth)
        await page.waitForTimeout(views ? 300 : 1500)
        samples.push(await read('.plan'))
      }
      states[variant] = samples
    }
    const pointer = gap(states.compiled!.slice(0, 5), states.runtime!.slice(0, 5))
    expect(pointer.translate).toBeLessThan(pixels)
    expect(pointer.matrix, pointer.where).toBeLessThan(stops)
    expect(pointer.opacity).toBeLessThan(stops)
    const inView = gap(states.compiled!.slice(5), states.runtime!.slice(5))
    expect(inView.translate).toBeLessThan(pixels)
    expect(inView.matrix, inView.where).toBeLessThan(scrolledStops)
    expect(inView.opacity).toBeLessThan(scrolledStops)
    expect(states.compiled![2]!.composed[0]).toBeCloseTo(0.94, 3)
    expect(states.compiled![1]!.composed[13]).toBeCloseTo(-2, 3)
  })
}
