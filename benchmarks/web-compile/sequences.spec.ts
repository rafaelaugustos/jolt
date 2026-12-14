import { expect, test, type Page } from '@playwright/test'

interface SequenceCase {
  name: string
  targets: number[]
  steps: [number, ...unknown[]][]
  compiled: string
}

type Run = (targets: unknown[]) => { finished: Promise<boolean>; stop(): void }
declare global {
  interface Window {
    sequences: {
      runtime: Run
      compiled: Run
      motion: { animate(...args: unknown[]): unknown }
    }[]
  }
}

const pixels = 0.1
const stops = 0.001
/** Both sides start their steps from timers; a loaded machine delays either one. */
const startSlack = 40

async function open(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => window.compile !== undefined && !!window.sequences)
  const response = await page.request.get('/sequences.json')
  return (await response.json()) as SequenceCase[]
}

interface Played {
  /** Step starts, in ms from the sequence's creation. */
  starts: { compiled: number[]; runtime: number[] }
  worst: { translate: number; matrix: number; opacity: number; where: string }
  done: boolean[]
  settled: { compiled: number[][]; runtime: number[][] }
}

/**
 * Runs one sequence compiled and on the core side by side. Each step's new effects are read
 * at the same times from their start, as soon as the step starts on each side.
 */
function playBoth(page: Page, index: number, entry: SequenceCase) {
  return page.evaluate(
    async ({ index, entry }) => {
      const { targets, read, stage } = window.compile
      const { compiled, runtime, motion } = window.sequences[index]!
      stage.replaceChildren()
      const make = () =>
        entry.targets.map((count) => {
          const list = targets(count)
          return count > 1 ? list : list[0]!
        })
      const a = make(),
        b = make()
      const flat = (target: unknown) =>
        (Array.isArray(target) ? target : [target]) as HTMLElement[]
      const times = [0, 16, 50, 100, 180, 280, 400, 600, 900, 1300]
      const sample = (element: HTMLElement, fresh: Animation[]) => {
        const saved = fresh.map((animation) => animation.currentTime)
        for (const animation of fresh) animation.pause()
        const rows = times.map((time) => {
          for (const animation of fresh) animation.currentTime = time
          return read(element)
        })
        fresh.forEach((animation, i) => {
          animation.currentTime = saved[i] ?? 0
          animation.play()
        })
        return rows
      }
      const clock = performance.now.bind(performance)
      const origin = clock()
      const runtimeSteps: { time: number; rows: ReturnType<typeof read>[][] }[] = []
      const animate = motion.animate
      motion.animate = function (this: unknown, ...args: unknown[]) {
        const elements = flat(args[0])
        const before = new Map(elements.map((el) => [el, new Set(el.getAnimations())]))
        const time = clock() - origin
        // The core reads its clock while it builds a run; holding it still starts every
        // effect at the run's origin, as the build-time capture does.
        const still = clock()
        performance.now = () => still
        let handle: unknown
        try {
          handle = animate.apply(this, args)
        } finally {
          performance.now = clock
        }
        runtimeSteps.push({
          time,
          rows: elements.map((el) =>
            sample(
              el,
              el.getAnimations().filter((animation) => !before.get(el)!.has(animation)),
            ),
          ),
        })
        return handle
      }
      const watched = new Set(a.flatMap(flat))
      const compiledCalls = new Map<
        HTMLElement,
        { time: number; fresh: Animation[]; rows?: ReturnType<typeof read>[] }[]
      >()
      const original = HTMLElement.prototype.animate
      HTMLElement.prototype.animate = function (
        this: HTMLElement,
        ...args: Parameters<HTMLElement['animate']>
      ) {
        const animation = original.apply(this, args)
        if (!watched.has(this)) return animation
        const list = compiledCalls.get(this) ?? []
        compiledCalls.set(this, list)
        const time = clock() - origin
        const last = list.at(-1)
        if (last && !last.rows) last.fresh.push(animation)
        else {
          const call = { time, fresh: [animation] as Animation[] } as {
            time: number
            fresh: Animation[]
            rows?: ReturnType<typeof read>[]
          }
          list.push(call)
          queueMicrotask(() => (call.rows = sample(this, call.fresh)))
        }
        return animation
      }
      let done: boolean[]
      try {
        const handles = [compiled(a), runtime(b)]
        done = await Promise.all(handles.map((handle) => handle.finished))
      } finally {
        HTMLElement.prototype.animate = original
        motion.animate = animate
      }
      const seen = new Map<HTMLElement, number>()
      const compiledSteps = entry.steps.map(([target]) => {
        const elements = flat(a[target])
        const calls = elements.map((el) => {
          const nth = seen.get(el) ?? 0
          seen.set(el, nth + 1)
          return compiledCalls.get(el)?.[nth]
        })
        return {
          time: Math.min(...calls.map((call) => call?.time ?? Infinity)),
          rows: calls.map((call) => call?.rows ?? []),
        }
      })
      const worst = { translate: 0, matrix: 0, opacity: 0, where: '' }
      compiledSteps.forEach((step, k) =>
        step.rows.forEach((rows, e) =>
          rows.forEach((x, t) => {
            const y = runtimeSteps[k]?.rows[e]?.[t]
            if (!y) {
              worst.translate = Infinity
              worst.where = `step ${k} target ${e} has no runtime sample`
              return
            }
            const translate = Math.max(
              ...[12, 13, 14].map((i) => Math.abs(x.composed[i]! - y.composed[i]!)),
            )
            const matrix = Math.max(
              ...x.composed.map((value, i) =>
                [12, 13, 14].includes(i) ? 0 : Math.abs(value - y.composed[i]!),
              ),
            )
            if (translate > worst.translate) {
              worst.translate = translate
              worst.where = `step ${k} target ${e} at ${times[t]}ms`
            }
            worst.matrix = Math.max(worst.matrix, matrix)
            worst.opacity = Math.max(worst.opacity, Math.abs(x.opacity - y.opacity))
          }),
        ),
      )
      const settle = (list: unknown[]) =>
        list.flatMap(flat).map((el) => {
          const state = read(el)
          return [...state.composed, state.opacity]
        })
      return {
        starts: {
          compiled: compiledSteps.map((step) => step.time),
          runtime: runtimeSteps.map((step) => step.time),
        },
        worst,
        done,
        settled: { compiled: settle(a), runtime: settle(b) },
      } satisfies Played
    },
    { index, entry },
  )
}

for (const reduced of [false, true])
  test(`compiled sequences start each step when the core does${reduced ? ' under reduced motion' : ''}`, async ({
    page,
  }, info) => {
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' })
    const entries = await open(page)
    const rows = []
    for (const [index, entry] of entries.entries()) {
      let played = await playBoth(page, index, entry)
      for (
        let attempt = 1;
        attempt < 3 &&
        played.starts.compiled.some(
          (time, k) => Math.abs(time - played.starts.runtime[k]!) > startSlack,
        );
        attempt++
      )
        played = await playBoth(page, index, entry)
      rows.push({ name: entry.name, ...played.starts, worst: played.worst })
      expect(played.done, entry.name).toEqual([true, true])
      expect(played.starts.runtime, entry.name).toHaveLength(entry.steps.length)
      expect(played.starts.compiled, entry.name).toHaveLength(entry.steps.length)
      played.starts.compiled.forEach((time, k) =>
        expect(
          Math.abs(time - played.starts.runtime[k]!),
          `${entry.name}: step ${k} at ${time} ms compiled, ${played.starts.runtime[k]} ms on the core`,
        ).toBeLessThanOrEqual(startSlack),
      )
      expect(played.worst.translate, `${entry.name} ${played.worst.where}`).toBeLessThan(
        pixels,
      )
      expect(played.worst.matrix, entry.name).toBeLessThan(stops)
      expect(played.worst.opacity, entry.name).toBeLessThan(stops)
      played.settled.compiled.forEach((values, e) =>
        values.forEach((value, i) =>
          expect(
            Math.abs(value - played.settled.runtime[e]![i]!),
            `${entry.name} settled target ${e}`,
          ).toBeLessThan(1e-6),
        ),
      )
    }
    info.annotations.push({ type: 'sequences', description: JSON.stringify(rows) })
  })

test('a stopped compiled sequence starts nothing more, like the core', async ({
  page,
}) => {
  const entries = await open(page)
  const index = entries.findIndex((entry) => entry.name === 'gaps and absolute times')
  const out = await page.evaluate(
    async ({ index, counts }) => {
      const { targets, stage } = window.compile
      const { compiled, runtime } = window.sequences[index]!
      stage.replaceChildren()
      const make = () => counts.map((count) => targets(count)[0]!)
      const a = make(),
        b = make()
      const handles = [compiled(a), runtime(b)]
      await new Promise((resolve) => setTimeout(resolve, 450))
      for (const handle of handles) handle.stop()
      const done = await Promise.all(handles.map((handle) => handle.finished))
      await new Promise((resolve) => setTimeout(resolve, 900))
      const moving = (list: HTMLElement[]) =>
        list.map((element) => element.getAnimations().length)
      const shown = (list: HTMLElement[]) =>
        list.map((element) => Number(getComputedStyle(element).opacity))
      return { done, moving: [moving(a), moving(b)], shown: [shown(a), shown(b)] }
    },
    { index, counts: entries[index]!.targets },
  )
  expect(out.done).toEqual([false, false])
  expect(out.moving).toEqual([
    [0, 0, 0],
    [0, 0, 0],
  ])
  expect(out.shown[0]![2]).toBe(1)
  expect(out.shown[1]![2]).toBe(1)
})
