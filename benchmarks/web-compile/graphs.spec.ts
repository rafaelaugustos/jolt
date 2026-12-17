import { expect, test, type Page } from '@playwright/test'

interface Graph {
  log: number[]
  to(name: string, target: number, options?: { velocity?: number }): void
  value(name: string): number
  scale(): number
}
declare global {
  interface Window {
    graphs: { runtime: Graph; compiled: Graph }
    ready?: boolean
  }
}

interface Bundle {
  bytes: number
  modules: Record<string, number>
}

async function open(page: Page) {
  await page.goto('/graph/')
  await page.waitForFunction(() => window.ready)
}

const translate = (page: Page, kind: string) =>
  page.evaluate(
    (kind) =>
      new DOMMatrix(getComputedStyle(document.querySelector(`.${kind} .card`)!).transform)
        .m41,
    kind,
  )

test('the build packs both graphs and the page ships neither the validator nor the packer', async ({
  page,
}) => {
  const report = (await (await page.request.get('/graphs.json')).json()) as {
    code: string
    runtime: Bundle
    compiled: Bundle
  }
  expect(report.code.match(/__joltPacked\(/g)).toHaveLength(2)
  expect(report.code).not.toMatch(/\binteraction\(/)
  for (const bundle of [report.compiled, report.runtime]) {
    expect(bundle.modules['src/web/runtime.ts'] ?? 0).toBe(0)
    expect(bundle.modules['src/web/engine.ts'] ?? 0).toBe(0)
  }
  expect(report.runtime.modules['src/core/description.ts']).toBeGreaterThan(5000)
  expect(report.compiled.modules['src/core/description.ts'] ?? 0).toBe(0)
  expect(report.compiled.modules['src/core/interaction-graph.ts'] ?? 0).toBeLessThan(200)
  expect(report.compiled.bytes).toBeLessThan(report.runtime.bytes - 5000)
})

test('an app-set target moves both graphs through the same values on every frame', async ({
  page,
}) => {
  await open(page)
  const frames = await page.evaluate(
    () =>
      new Promise<[number, number][]>((resolve) => {
        const { runtime, compiled } = window.graphs
        for (const graph of [runtime, compiled]) graph.to('x', 360, { velocity: -900 })
        const samples: [number, number][] = []
        const sample = () => {
          samples.push([runtime.value('x'), compiled.value('x')])
          if (samples.length < 90) requestAnimationFrame(sample)
          else resolve(samples)
        }
        requestAnimationFrame(sample)
      }),
  )
  expect(new Set(frames.map(([x]) => Math.round(x))).size).toBeGreaterThan(20)
  for (const [runtime, compiled] of frames) expect(compiled).toBe(runtime)
  await page.waitForFunction(() =>
    Object.values(window.graphs).every((graph) => graph.value('x') === 360),
  )
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  )
  expect(await translate(page, 'compiled')).toBe(await translate(page, 'runtime'))
})

test('a drag snaps both cards to the same stop and reports the same settle', async ({
  page,
}) => {
  await open(page)
  for (const kind of ['runtime', 'compiled']) {
    const box = (await page.locator(`.${kind} .card`).boundingBox())!
    await page.mouse.move(box.x + 20, box.y + 40)
    await page.mouse.down()
    await page.mouse.move(box.x + 20 + 250, box.y + 40, { steps: 25 })
    await page.waitForTimeout(250)
    await page.mouse.up()
    await page.waitForFunction(
      (kind) => window.graphs[kind as 'runtime'].log.length > 0,
      kind,
    )
  }
  const logs = await page.evaluate(() => [
    window.graphs.runtime.log,
    window.graphs.compiled.log,
  ])
  expect(logs[0]).toEqual([180])
  expect(logs[1]).toEqual(logs[0])
  expect(await translate(page, 'compiled')).toBe(await translate(page, 'runtime'))
  for (const kind of ['runtime', 'compiled']) {
    const box = (await page.locator(`.${kind} button`).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(1200)
    expect(
      await page.evaluate((kind) => window.graphs[kind as 'runtime'].scale(), kind),
    ).toBe(1)
    const scale = await page.evaluate(
      (kind) =>
        new DOMMatrix(
          getComputedStyle(document.querySelector(`.${kind} button`)!).transform,
        ).a,
      kind,
    )
    expect(scale).toBeCloseTo(0.9, 3)
    await page.mouse.up()
  }
})
