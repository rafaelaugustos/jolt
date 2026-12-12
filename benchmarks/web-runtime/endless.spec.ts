import { expect, test } from '@playwright/test'
import type {} from './fixture.js'
import type {} from '../web-shared/features.js'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    window.rt = window.lab.createWebRuntime(document, { reducedMotion: 'never' })
    window.target = window.lab.makeTarget()
    window.handles = {}
  })
})

test('loops and reverses until stopped, matching the shared track', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const x = () => new DOMMatrix(getComputedStyle(target).transform).e
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const run = async (transition: Record<string, unknown>, timeScale = 1) => {
      rt.configure({ timeScale })
      const h = rt.animate(target, { x: [0, 120] }, transition)
      const track = lab.createTrack(
        'x',
        [0, 120],
        lab.resolveTransition(transition, 'x', 2),
        0,
        { timeScale, reducedMotion: false },
      )
      const duration = h.duration
      const prepared = (
        target.getAnimations()[0]!.effect as KeyframeEffect
      ).getKeyframes().length
      const errors: string[] = []
      for (const read of [() => h.progress, () => (h.progress = 0.5)])
        try {
          read()
        } catch (error) {
          errors.push((error as Error).name)
        }
      const seen: number[] = []
      const until = performance.now() + 620
      while (performance.now() < until || seen.length < 24) {
        await frame()
        seen.push(x())
      }
      const samples: { expected: number; actual: number; time: number }[] = []
      for (const pause of [37, 61, 113, 29, 83]) {
        h.pause()
        const time = rt.inspect(target).tracks![0]!.time
        samples.push({ expected: track.valueAt(time), actual: x(), time })
        h.play()
        await wait(pause)
      }
      const settled = await Promise.race([h.finished, wait(30).then(() => 'running')])
      h.stop()
      const stopped = await h
      rt.release(target)
      return { duration, prepared, errors, seen, samples, settled, stopped }
    }
    return {
      loop: await run({ duration: 180, ease: 'linear', repeat: Infinity }),
      reverse: await run({
        duration: 180,
        ease: 'easeInOut',
        repeat: Infinity,
        repeatType: 'reverse',
      }),
      held: await run(
        {
          duration: 90,
          delay: 40,
          ease: 'linear',
          repeat: Infinity,
          repeatType: 'reverse',
          repeatDelay: 30,
        },
        0.5,
      ),
    }
  })
  for (const run of Object.values(result)) {
    expect(run.duration).toBe(Infinity)
    expect(run.prepared).toBeGreaterThan(3)
    expect(run.prepared).toBeLessThanOrEqual(257)
    expect(run.errors).toEqual(['RangeError', 'RangeError'])
    expect(run.settled).toBe('running')
    expect(run.stopped).toBe(false)
    expect(Math.min(...run.seen)).toBeGreaterThanOrEqual(-0.01)
    expect(Math.max(...run.seen)).toBeLessThanOrEqual(120.01)
    expect(Math.max(...run.seen) - Math.min(...run.seen)).toBeGreaterThan(60)
    expect(run.samples.at(-1)!.time).toBeGreaterThan(600)
    for (const sample of run.samples)
      expect(Math.abs(sample.actual - sample.expected)).toBeLessThan(0.1)
  }
})

test('plays an endless loop without a frame loop or style writes, and renews its cycles', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    rt.dispose()
    window.rt = lab.createWebRuntime(document, {
      maxKeyframes: 16,
      reducedMotion: 'never',
    })
    let frames = 0
    const original = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) => {
      frames++
      return original(callback)
    }
    const frame = () => new Promise<void>((r) => original(() => r()))
    const x = () => new DOMMatrix(getComputedStyle(target).transform).e
    const h = rt.animate(
      target,
      { x: [0, 100] },
      { duration: 100, ease: 'linear', repeat: Infinity, repeatType: 'reverse' },
    )
    await Promise.all(target.getAnimations().map((a) => a.ready))
    const before = rt.inspect(target)
    let writes = 0
    const observer = new MutationObserver((records) => {
      writes += records.length
    })
    observer.observe(target, { attributes: true, attributeFilter: ['style'] })
    const moved = async () => {
      const seen = new Set<number>()
      for (let i = 0; i < 6; i++) {
        await frame()
        seen.add(Math.round(x()))
      }
      return seen.size
    }
    const early = await moved()
    await new Promise<void>((r) => setTimeout(r, 1200))
    const late = await moved()
    observer.disconnect()
    const after = rt.inspect(target)
    window.requestAnimationFrame = original
    h.stop()
    await h
    const stopped = rt.inspect(target)
    return {
      frames,
      early,
      late,
      timers: [before.timers, after.timers, stopped.timers],
      keyframes: after.keyframes,
      rebuilds: after.rebuilds! - before.rebuilds!,
      writes,
      effects: [after.effects, stopped.effects],
    }
  })
  expect(result.frames).toBe(0)
  expect(result.early).toBeGreaterThan(2)
  expect(result.late).toBeGreaterThan(2)
  expect(result.timers).toEqual([1, 1, 0])
  expect(result.keyframes).toBeLessThanOrEqual(16)
  expect(result.rebuilds).toBeGreaterThanOrEqual(3)
  expect(result.rebuilds).toBeLessThan(20)
  expect(result.writes).toBeLessThanOrEqual(result.rebuilds * 2)
  expect(result.effects).toEqual([1, 0])
})

test('pause and play hold the phase and continue from it', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const read = () => {
      const before = performance.now()
      const time = rt.inspect(target).tracks![0]!.time
      return {
        before,
        time,
        after: performance.now(),
        x: new DOMMatrix(getComputedStyle(target).transform).e,
        opacity: Number(getComputedStyle(target).opacity),
      }
    }
    const pose = ({ x, opacity, time }: ReturnType<typeof read>) => ({ x, opacity, time })
    const h = rt.animate(
      target,
      { x: [0, 200], opacity: [1, 0.2] },
      { duration: 400, ease: 'linear', repeat: Infinity, repeatType: 'reverse' },
    )
    await wait(250)
    h.pause()
    const held = read(),
      info = rt.inspect(target)
    await wait(300)
    const later = read()
    const played = [performance.now()]
    h.play()
    played.push(performance.now())
    const resumed = read()
    await wait(120)
    const moving = read()
    h.pause()
    h.pause()
    h.play()
    h.play()
    await wait(60)
    const again = read()
    h.stop()
    return {
      held: pose(held),
      later: pose(later),
      resumed: [resumed, moving].map((sample) => ({
        advanced: sample.time - held.time,
        least: sample.before - played[1]!,
        most: sample.after - played[0]!,
      })),
      moving,
      again,
      paused: { effects: info.effects, timers: info.timers },
      finished: await h,
    }
  })
  expect(result.paused).toEqual({ effects: 0, timers: 0 })
  expect(result.later).toEqual(result.held)
  expect(result.held.x).toBeGreaterThan(20)
  expect(result.held.opacity).toBeLessThan(0.95)
  for (const sample of result.resumed) {
    expect(sample.advanced).toBeGreaterThanOrEqual(sample.least - 0.01)
    expect(sample.advanced).toBeLessThanOrEqual(sample.most + 0.01)
  }
  expect(result.resumed[1]!.advanced).toBeGreaterThan(100)
  expect(result.moving.x).not.toBeCloseTo(result.held.x, 0)
  expect(result.again.time).toBeGreaterThan(result.moving.time + 40)
  expect(result.finished).toBe(false)
})

test('a hidden document and a suspended scope stop the loop and resume it', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    rt.dispose()
    window.rt = lab.createWebRuntime(document, {
      maxKeyframes: 16,
      reducedMotion: 'never',
    })
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
    const x = (node = target) => new DOMMatrix(getComputedStyle(node).transform).e
    const moves = async (node = target) => {
      const seen = new Set<number>()
      for (let i = 0; i < 6; i++) {
        await frame()
        seen.add(Math.round(x(node)))
      }
      return seen.size > 2
    }
    const visibility = (hidden: boolean) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    const transition = {
      duration: 100,
      ease: 'linear' as const,
      repeat: Infinity,
      repeatType: 'reverse' as const,
    }
    const h = rt.animate(target, { x: [0, 100] }, transition)
    await wait(80)
    const visible = { moves: await moves(), timers: rt.inspect(target).timers }
    visibility(true)
    const state = () => ({
      play: target.getAnimations().map((a) => a.playState),
      rebuilds: rt.inspect(target).rebuilds,
      x: x(),
    })
    const hidden = state()
    await wait(700)
    const stillHidden = state()
    const started = rt.animate(target, { opacity: [1, 0.5] }, transition)
    const startedHidden = target.getAnimations().map((a) => a.playState)
    visibility(false)
    const shown = {
      play: target.getAnimations().map((a) => a.playState),
      moves: await moves(),
    }
    await wait(700)
    const later = { moves: await moves(), paused: h.paused }
    started.stop()
    h.stop()

    const other = lab.makeTarget()
    const scope = rt.scope()
    const owned = scope.animate(other, { x: [0, 100] }, transition)
    await wait(130)
    scope.suspend()
    const suspended = {
      paused: owned.paused,
      effects: other.getAnimations().length,
      timers: rt.inspect(other).timers,
      time: rt.inspect(other).tracks![0]!.time,
      x: x(other),
    }
    await wait(400)
    const held = { x: x(other), rebuilds: rt.inspect(other).rebuilds! }
    const before = performance.now()
    scope.resume()
    const resumed = {
      paused: owned.paused,
      time: rt.inspect(other).tracks![0]!.time,
      within: performance.now() - before,
      rebuilds: rt.inspect(other).rebuilds,
    }
    const resumedMoves = await moves(other)
    await wait(500)
    const resumedLater = await moves(other)
    scope.dispose()
    const disposed = {
      finished: await owned,
      effects: other.getAnimations().length,
      timers: rt.inspect(target).timers,
    }
    return {
      visible,
      hidden,
      stillHidden,
      startedHidden,
      shown,
      later,
      suspended,
      held,
      resumed,
      resumedMoves,
      resumedLater,
      disposed,
    }
  })
  expect(result.visible).toEqual({ moves: true, timers: 1 })
  expect(result.hidden.play).toEqual(['paused'])
  expect(result.stillHidden).toEqual(result.hidden)
  expect(result.startedHidden).toEqual(['paused'])
  expect(result.shown.play).toEqual(['running'])
  expect(result.shown.moves).toBe(true)
  expect(result.later).toEqual({ moves: true, paused: false })
  expect(result.suspended).toMatchObject({ paused: true, effects: 0, timers: 0 })
  expect(result.held.x).toBeCloseTo(result.suspended.x, 5)
  expect(result.resumed.paused).toBe(false)
  expect(result.resumed.time - result.suspended.time).toBeLessThanOrEqual(
    result.resumed.within + 0.01,
  )
  expect(result.resumed.time).toBeGreaterThanOrEqual(result.suspended.time)
  expect(result.resumed.rebuilds).toBe(result.held.rebuilds + 1)
  expect(result.resumedMoves).toBe(true)
  expect(result.resumedLater).toBe(true)
  expect(result.disposed).toEqual({ finished: false, effects: 0, timers: 0 })
})

test('reduced motion leaves endless transforms at rest and keeps opacity', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const transition = {
      duration: 120,
      repeat: Infinity,
      repeatType: 'reverse' as const,
    }
    rt.configure({ reducedMotion: 'always' })
    const still = rt.animate(target, { x: [20, 160], scale: [1, 1.4] }, transition)
    const finished = await still
    const rest = { pose: rt.inspect(target).pose, effects: rt.inspect(target).effects }
    const fade = rt.animate(target, { opacity: [1, 0.3] }, transition)
    await wait(200)
    const fading = {
      effects: rt.inspect(target).effects,
      duration: fade.duration,
      x: rt.inspect(target).pose!.x,
    }
    fade.stop()
    rt.release(target)

    rt.configure({ reducedMotion: 'never' })
    const live = rt.animate(
      target,
      { x: [30, 160], rotate: [5, 40], opacity: [1, 0.3] },
      { ...transition, ease: 'linear' },
    )
    await wait(90)
    rt.configure({ reducedMotion: 'always' })
    const reduced = rt.inspect(target)
    await wait(150)
    const after = rt.inspect(target)
    const running = await Promise.race([live.finished, wait(20).then(() => 'running')])
    live.stop()
    return {
      finished,
      rest,
      fading,
      reduced: {
        x: reduced.pose!.x,
        rotate: reduced.pose!.rotate,
        tracks: reduced.tracks!.map((t) => t.property),
      },
      after: { x: after.pose!.x, rotate: after.pose!.rotate, effects: after.effects },
      running,
      partial: await live,
    }
  })
  expect(result.finished).toBe(true)
  expect(result.rest.effects).toBe(0)
  expect(result.rest.pose).toMatchObject({ x: 20, scaleX: 1, scaleY: 1 })
  expect(result.fading).toEqual({ effects: 1, duration: Infinity, x: 20 })
  expect(result.reduced).toEqual({ x: 30, rotate: 5, tracks: ['opacity'] })
  expect(result.after).toEqual({ x: 30, rotate: 5, effects: 1 })
  expect(result.running).toBe('running')
  expect(result.partial).toBe(false)
})

test('stop, takeover and release leave no effect, timer or style behind', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const x = () => new DOMMatrix(getComputedStyle(target).transform).e
    const loop = { duration: 150, ease: 'linear' as const, repeat: Infinity }
    const original = target.style.cssText
    const first = rt.animate(target, { x: [0, 90], opacity: [1, 0.4] }, loop)
    await wait(220)
    first.stop()
    const stopped = {
      finished: await first,
      effects: target.getAnimations().length,
      timers: rt.inspect(target).timers,
      x: x(),
      pose: rt.inspect(target).pose!.x,
    }
    await wait(120)
    const still = x()
    rt.release(target)
    const released = target.style.cssText

    const second = rt.animate(target, { x: [0, 90], opacity: [1, 0.4] }, loop)
    await wait(100)
    const partial = rt.animate(target, { x: 40 }, { duration: 80, ease: 'linear' })
    const partialDone = await partial
    const shared = {
      effects: target.getAnimations().length,
      tracks: rt.inspect(target).tracks!.map((t) => t.property),
      x: x(),
      duration: second.duration,
    }
    const takeover = rt.animate(target, { opacity: 1 }, { duration: 80 })
    const old = await second
    const done = await takeover
    const taken = {
      effects: target.getAnimations().length,
      timers: rt.inspect(target).timers,
      animations: rt.inspect(target).animations,
      x: x(),
      opacity: getComputedStyle(target).opacity,
    }
    const third = rt.animate(
      [target, lab.makeTarget()],
      { rotate: [0, 30] },
      {
        ...loop,
        stagger: 40,
      },
    )
    await wait(100)
    rt.stop(target)
    const surviving = rt.inspect(target).animations
    rt.dispose()
    return {
      original,
      stopped,
      still,
      released,
      partialDone,
      shared,
      old,
      done,
      taken,
      surviving,
      disposed: await third,
      after: target.style.cssText,
    }
  })
  expect(result.stopped).toMatchObject({ finished: false, effects: 0, timers: 0 })
  expect(result.stopped.x).toBeCloseTo(result.stopped.pose, 3)
  expect(result.stopped.x).toBeGreaterThan(0)
  expect(result.still).toBe(result.stopped.x)
  expect(result.released).toBe(result.original)
  expect(result.partialDone).toBe(true)
  expect(result.shared).toEqual({
    effects: 1,
    tracks: ['opacity'],
    x: 40,
    duration: Infinity,
  })
  expect(result.old).toBe(false)
  expect(result.done).toBe(true)
  expect(result.taken).toEqual({
    effects: 0,
    timers: 0,
    animations: 0,
    x: 40,
    opacity: '1',
  })
  expect(result.surviving).toBe(1)
  expect(result.disposed).toBe(false)
  expect(result.after).toBe(result.original)
})

test('keeps endless repeats to animate(), presets and numeric values', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const errors: string[] = []
    const loop = { duration: 100, repeat: Infinity }
    for (const operation of [
      () => rt.animate(target, { x: 10 }, { repeat: 1001 }),
      () => rt.animate(target, { x: 10 }, { repeat: 1.5 }),
      () => rt.animate(target, { x: 10 }, { repeat: Infinity, delay: Infinity }),
      () => rt.sequence([[target, { x: 10 }, loop]]),
      () => rt.timeline([[target, { x: 10 }, loop]]),
      () => jolt.press(rt, target, { scale: 0.9 }, { transition: loop }),
    ])
      try {
        operation()
      } catch (error) {
        errors.push((error as Error).name)
      }
    const idle = rt.inspect(target).animations
    rt.definePreset('breathe', {
      keyframes: { scale: [1, 1.2] },
      transition: { duration: 100, repeat: Infinity, repeatType: 'reverse' },
    })
    const preset = rt.animate(target, 'breathe')
    const value = jolt.motionValue(rt, 0)
    const seen: number[] = []
    let wrapped!: () => void
    const twice = new Promise<void>((resolve) => (wrapped = resolve))
    const off = value.subscribe((next) => {
      seen.push(next)
      if (seen.filter((n, i) => i > 0 && n < seen[i - 1]!).length >= 2) wrapped()
    })
    const numeric = rt.animate(value, [0, 10], { ...loop, ease: 'linear' })
    await Promise.race([twice, wait(10000)])
    const durations = [preset.duration, numeric.duration]
    const scale = rt.inspect(target).tracks!.map((t) => t.property)
    preset.stop()
    numeric.stop()
    off()
    return {
      errors,
      idle,
      durations,
      scale,
      wraps: seen.filter((next, i) => i > 0 && next < seen[i - 1]!).length,
      range: [Math.min(...seen), Math.max(...seen)],
      finished: [await preset, await numeric],
    }
  })
  expect(result.errors).toEqual([
    'RangeError',
    'RangeError',
    'RangeError',
    'RangeError',
    'RangeError',
    'RangeError',
  ])
  expect(result.idle).toBe(0)
  expect(result.durations).toEqual([Infinity, Infinity])
  expect(result.scale).toEqual(['scaleX', 'scaleY'])
  expect(result.wraps).toBeGreaterThanOrEqual(2)
  expect(result.range[0]).toBeGreaterThanOrEqual(0)
  expect(result.range[1]).toBeLessThanOrEqual(10)
  expect(result.finished).toEqual([false, false])
})

test('loops a color and restores the inline style on release', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const h = rt.animate(
      target,
      { backgroundColor: ['#ff0000', '#0000ff'] },
      { duration: 200, ease: 'linear', repeat: Infinity, repeatType: 'reverse' },
    )
    const seen: number[] = []
    for (let i = 0; i < 12; i++) {
      await wait(50)
      seen.push(Number(getComputedStyle(target).backgroundColor.match(/\d+/)![0]))
    }
    const duration = h.duration
    h.stop()
    const finished = await h.finished
    rt.release(target)
    return {
      turns: seen.filter(
        (red, i) => i > 1 && red - seen[i - 1]! > 0 !== seen[i - 1]! - seen[i - 2]! > 0,
      ).length,
      duration,
      finished,
      style: target.style.backgroundColor,
      effects: target.getAnimations().length,
    }
  })
  expect(result.turns).toBeGreaterThanOrEqual(2)
  expect(result.duration).toBe(Infinity)
  expect(result.finished).toBe(false)
  expect(result.style).toBe('')
  expect(result.effects).toBe(0)
})
