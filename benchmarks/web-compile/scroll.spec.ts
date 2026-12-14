import { expect, test, type Page } from '@playwright/test'

interface ScrollCase {
  name: string
  source?: 'scroller'
  compiled: string
}

interface Link {
  readonly execution: string
  dispose(): void
}
declare global {
  interface Window {
    links: { runtime: Link; compiled: Link }[]
    ready?: boolean
  }
}

const pixels = 0.1
const stops = 0.001
const depths = [0, 60, 150, 300, 420, 560, 700, 900, 1100, 1300, 1600]

async function open(page: Page) {
  await page.goto('/scroll/')
  await page.waitForFunction(() => window.ready)
  const response = await page.request.get('/scrolls.json')
  const cases = (await response.json()) as ScrollCase[]
  const timelines = await page.evaluate(
    () => 'ScrollTimeline' in window && CSS.supports('animation-range-start', '1px'),
  )
  await page
    .waitForFunction(
      () => window.links.every(({ compiled }) => compiled.execution !== 'scheduler'),
      undefined,
      { timeout: 2000 },
    )
    .catch(() => {})
  return { cases, timelines }
}

/** Scrolls the page and every scrolling container, then reads each pair once painted. */
function readAt(page: Page, depth: number) {
  return page.evaluate(async (depth) => {
    window.scrollTo(0, depth)
    for (const scroller of document.querySelectorAll<HTMLElement>('.scroller'))
      scroller.scrollTop = depth / 4
    for (let frame = 0; frame < 3; frame++)
      await new Promise((resolve) => requestAnimationFrame(resolve))
    const read = (target: Element) => {
      const style = getComputedStyle(target)
      return {
        matrix: [
          ...new DOMMatrix(
            style.transform === 'none' ? undefined : style.transform,
          ).toFloat64Array(),
        ],
        opacity: Number(style.opacity),
      }
    }
    return [...document.querySelectorAll('.pair')].map((pair) => ({
      runtime: read(pair.querySelector('.runtime .target')!),
      compiled: read(pair.querySelector('.compiled .target')!),
    }))
  }, depth)
}

async function compare(page: Page, cases: ScrollCase[]) {
  const worst = { translate: 0, matrix: 0, opacity: 0, where: '' }
  const poses = cases.map(() => new Set<string>())
  for (const depth of depths) {
    const pairs = await readAt(page, depth)
    pairs.forEach(({ runtime, compiled }, index) => {
      poses[index]!.add(
        [...compiled.matrix, compiled.opacity].map((value) => value.toFixed(2)).join(),
      )
      compiled.matrix.forEach((value, entry) => {
        const difference = Math.abs(value - runtime.matrix[entry]!)
        if (entry === 12 || entry === 13 || entry === 14)
          worst.translate = Math.max(worst.translate, difference)
        else if (difference > worst.matrix) {
          worst.matrix = difference
          worst.where = `${cases[index]!.name} at ${depth}px, entry ${entry}`
        }
      })
      worst.opacity = Math.max(
        worst.opacity,
        Math.abs(compiled.opacity - runtime.opacity),
      )
    })
  }
  return { ...worst, poses: poses.map((seen) => seen.size) }
}

test('compiled scroll-linked motion matches the runtime while scrolling', async ({
  page,
}, info) => {
  const { cases, timelines } = await open(page)
  const executions = await page.evaluate(() =>
    window.links.map(({ compiled, runtime }) => [compiled.execution, runtime.execution]),
  )
  for (const [compiled] of executions)
    expect(compiled).toBe(timelines ? 'scroll-timeline' : 'scheduler')
  const worst = await compare(page, cases)
  info.annotations.push({
    type: 'gap',
    description: JSON.stringify({ timelines, worst }),
  })
  for (const seen of worst.poses) expect(seen).toBeGreaterThan(3)
  expect(worst.translate).toBeLessThan(pixels)
  expect(worst.matrix, worst.where).toBeLessThan(stops)
  expect(worst.opacity).toBeLessThan(stops)
})

test('reduced motion holds spatial channels on both sides', async ({ page }, info) => {
  const { cases } = await open(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await compare(page, cases)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const restored = await compare(page, cases)
  info.annotations.push({
    type: 'gap',
    description: JSON.stringify({ reduced, restored }),
  })
  for (const worst of [reduced, restored]) {
    expect(worst.translate).toBeLessThan(pixels)
    expect(worst.matrix, worst.where).toBeLessThan(stops)
    expect(worst.opacity).toBeLessThan(stops)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const [first] = await readAt(page, 300)
  expect(first!.compiled.matrix[13]).toBeCloseTo(-60, 3)
})

test('disposing leaves the same pose as the runtime', async ({ page }) => {
  await open(page)
  const after = await page.evaluate(async () => {
    window.scrollTo(0, 300)
    for (const scroller of document.querySelectorAll<HTMLElement>('.scroller'))
      scroller.scrollTop = 75
    for (let frame = 0; frame < 3; frame++)
      await new Promise((resolve) => requestAnimationFrame(resolve))
    for (const { compiled, runtime } of window.links) {
      compiled.dispose()
      runtime.dispose()
    }
    window.scrollTo(0, 0)
    for (let frame = 0; frame < 3; frame++)
      await new Promise((resolve) => requestAnimationFrame(resolve))
    const read = (target: Element) => {
      const style = getComputedStyle(target)
      return [
        ...new DOMMatrix(
          style.transform === 'none' ? undefined : style.transform,
        ).toFloat64Array(),
        Number(style.opacity),
      ]
    }
    return {
      executions: window.links.map(({ compiled }) => compiled.execution),
      pairs: [...document.querySelectorAll('.pair')].map((pair) => [
        read(pair.querySelector('.runtime .target')!),
        read(pair.querySelector('.compiled .target')!),
      ]),
    }
  })
  expect(after.executions.every((execution) => execution === 'released')).toBe(true)
  for (const [runtime, compiled] of after.pairs)
    compiled!.forEach((value, index) =>
      expect(Math.abs(value - runtime![index]!)).toBeLessThan(stops),
    )
})
