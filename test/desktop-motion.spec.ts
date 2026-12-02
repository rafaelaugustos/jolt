import { afterEach, expect, it, vi } from 'vitest'
import { createTrack, resolveTransition } from '../src/core/index.js'
import { appKitMotion } from '../src/desktop/appkit.js'
import { finiteMotion, type DesktopProperty } from '../src/desktop/finite.js'
import { windowsMotion } from '../src/desktop/windows.js'

type Segment = { duration: number; to: number; times: number[]; values: number[] }
function surface(
  reduced = () => false,
  options = {},
  initial: Record<string, number> = {},
) {
  let time = 0
  vi.stubGlobal('performance', { now: () => time })
  const values: Record<string, number> = {
    opacity: 1,
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotate: 0,
    ...initial,
  }
  const plays: { property: DesktopProperty; segment: Segment; done: () => void }[] = []
  const writes: [DesktopProperty, number][] = []
  const stops: DesktopProperty[] = []
  let changed = () => {}
  const unwatch = vi.fn()
  const owner = finiteMotion(
    {},
    (property) => ({
      read: () => values[property]!,
      write: (value) => {
        values[property] = value
        writes.push([property, value])
      },
      play: (segment, done) => {
        plays.push({ property, segment: segment as Segment, done })
        return () => stops.push(property)
      },
    }),
    reduced,
    options,
    (callback) => {
      changed = callback
      return unwatch
    },
  )
  return {
    owner,
    values,
    plays,
    writes,
    stops,
    unwatch,
    changed: () => changed(),
    at(ms: number) {
      time = ms
    },
    last: (property: DesktopProperty) =>
      plays.findLast((play) => play.property === property)!,
  }
}
afterEach(() => vi.unstubAllGlobals())

it('isolates channels and ignores late native completion after cancellation, disposal and reuse', async () => {
  const surface = {},
    stop = vi.fn(),
    write = vi.fn(),
    callbacks: (() => void)[] = []
  const channel = () => ({
    read: () => 0,
    write,
    play: (_track: unknown, done: () => void) => {
      callbacks.push(done)
      return stop
    },
  })
  const owner = finiteMotion(surface, channel, () => false)
  expect(() => finiteMotion(surface, channel, () => false)).toThrow(/owner/)
  const x = owner.animate('x', 40),
    y = owner.animate('y', 60)
  const replacement = owner.animate('x', 20)
  callbacks[0]!()
  expect(await x.finished).toBe(false)
  callbacks[2]!()
  expect(await replacement.finished).toBe(true)
  owner.dispose()
  expect(await y.finished).toBe(false)
  const next = finiteMotion(surface, channel, () => true)
  owner.dispose()
  callbacks[1]!()
  expect(await next.animate('x', 30).finished).toBe(true)
  expect(write).toHaveBeenCalledWith(30)
  const fade = next.animate('opacity', 1)
  expect(callbacks).toHaveLength(4)
  callbacks[3]!()
  expect(await fade.finished).toBe(true)
  expect(await next.animate('opacity', 0.5, { reducedMotion: true }).finished).toBe(true)
  expect(write).toHaveBeenCalledWith(0.5)
  expect(stop).toHaveBeenCalledTimes(2)
  next.dispose()
})

it('retains the sampled scale and original remaining duration across two pauses', async () => {
  let time = 0,
    value = 1
  vi.stubGlobal('performance', { now: () => time })
  const segments: { duration: number; values: readonly number[] }[] = []
  const callbacks: (() => void)[] = []
  const owner = finiteMotion(
    {},
    () => ({
      read: () => value,
      write: (next) => {
        value = next
      },
      play: (segment, done) => {
        segments.push(segment)
        callbacks.push(done)
        return () => {}
      },
    }),
    () => false,
  )
  try {
    const handle = owner.animate('scaleX', 2, { duration: 1000, ease: 'easeIn' })
    time = 300
    value = 1.12
    handle.pause()
    handle.pause()
    expect(handle.paused).toBe(true)
    callbacks[0]!()
    time = 2000
    handle.resume()
    expect(handle.paused).toBe(false)
    expect(segments[1]?.duration).toBe(700)
    expect(segments[1]?.values[0]).toBe(1.12)
    time = 2200
    value = 1.4
    handle.pause()
    time = 4500
    handle.play()
    expect(segments[2]?.duration).toBe(500)
    callbacks[2]!()
    expect(await handle.finished).toBe(true)
    expect(() => owner.animate('scaleY', 0)).toThrow(RangeError)
    const rotation = owner.animate('rotate', -25)
    rotation.pause()
    owner.suspend()
    rotation.resume()
    expect(segments).toHaveLength(4)
    owner.resume()
    expect(segments).toHaveLength(5)
    rotation.stop()
    expect(await rotation.finished).toBe(false)
  } finally {
    owner.dispose()
  }
})

it('moves several properties under one handle and expands scale', async () => {
  const s = surface(undefined, undefined, { opacity: 0, y: 24 })
  const reveal = s.owner.animate({ opacity: 1, y: 0 }, { duration: 300 })
  expect(s.plays.map((play) => play.property)).toEqual(['opacity', 'y'])
  expect(s.plays.map((play) => play.segment.duration)).toEqual([300, 300])
  let settled: boolean | undefined
  void reveal.finished.then((value) => (settled = value))
  s.plays[0]!.done()
  await Promise.resolve()
  expect(settled).toBeUndefined()
  s.plays[1]!.done()
  expect(await reveal.finished).toBe(true)

  const grow = s.owner.animate({ scale: 1.2, scaleY: [null, 2], rotate: [0, 10, -5] })
  expect(s.plays.slice(2).map((play) => [play.property, play.segment.to])).toEqual([
    ['scaleX', 1.2],
    ['scaleY', 2],
    ['rotate', -5],
  ])
  grow.pause()
  expect(s.stops).toEqual(['scaleX', 'scaleY', 'rotate'])
  expect(grow.paused).toBe(true)
  const turn = s.owner.animate({ rotate: 90 }, { duration: 100 })
  grow.play()
  expect(s.plays.slice(5).map((play) => play.property)).toEqual([
    'rotate',
    'scaleX',
    'scaleY',
  ])
  s.last('scaleX').done()
  s.last('scaleY').done()
  expect(await grow.finished).toBe(false)
  turn.cancel()
  expect(await turn.finished).toBe(false)
  for (const invalid of [{}, { z: 1 }, { opacity: 2 }, { scale: 0 }, { x: [] }])
    expect(() => s.owner.animate(invalid as never)).toThrow()
  expect(() => s.owner.animate(null as never)).toThrow(TypeError)
  s.owner.dispose()
  expect(s.unwatch).toHaveBeenCalledTimes(1)
})

it('plays named and timed springs from the presented value and velocity', () => {
  const s = surface()
  s.owner.animate({ x: 200 }, 'bouncy')
  const bouncy = s.last('x').segment
  expect(Math.max(...bouncy.values)).toBeGreaterThan(200)
  s.owner.animate({ y: 100 }, { duration: 400, bounce: 0 })
  const smooth = s.last('y').segment
  expect(Math.max(...smooth.values)).toBeLessThanOrEqual(100)
  expect(smooth.duration).not.toBe(bouncy.duration)
  s.owner.animate({ rotate: 30 })
  const implied = createTrack('rotate', [0, 30], resolveTransition({}, 'rotate', 2), 0, {
    timeScale: 1,
    reducedMotion: false,
  })
  expect(s.last('rotate').segment.duration).toBe(implied.end)
  s.owner.animate({ opacity: 0 })
  expect(s.last('opacity').segment.duration).toBe(300)
  s.owner.stop()

  s.owner.animate({ x: [0, 100] }, { duration: 1000, ease: 'linear' })
  s.at(500)
  s.values.x = 50
  s.owner.animate({ x: 0 }, 'smooth')
  const carried = s.last('x').segment
  expect(carried.values[0]).toBe(50)
  expect(carried.values[1]).toBeGreaterThan(50)
  expect(carried.to).toBe(0)
  s.owner.animate({ x: 0 }, 'smooth').pause()
  s.owner.animate({ x: 100 }, 'smooth')
  const rested = s.last('x').segment
  expect(rested.values[1]).toBeGreaterThanOrEqual(rested.values[0]!)
  expect(() => s.owner.animate({ x: 1 }, 'wobbly' as never)).toThrow(/Unknown spring/)
  s.owner.dispose()
})

it('accepts delay, bezier easing, finite repeats and rejects what it cannot play', () => {
  const s = surface()
  const transition = { duration: 200, delay: 100, ease: [0.2, 0, 0, 1] as const }
  s.owner.animate({ x: 90 }, transition)
  const delayed = s.last('x').segment
  const reference = createTrack('x', [0, 90], resolveTransition(transition, 'x', 2), 0, {
    timeScale: 1,
    reducedMotion: false,
  })
  expect(delayed.duration).toBe(300)
  expect(delayed.times[1]).toBeCloseTo(1 / 3, 10)
  expect(delayed.values.slice(0, 2)).toEqual([0, 0])
  expect(delayed.values.slice(1)).toEqual([...reference.values])
  expect(delayed.to).toBe(90)

  s.owner.animate(
    { y: [0, 10] },
    { duration: 100, ease: 'linear', repeat: 1, repeatType: 'reverse', repeatDelay: 50 },
  )
  const repeated = s.last('y').segment
  expect(repeated.duration).toBe(250)
  expect(repeated.values).toEqual([0, 10, 10, 0])
  expect(repeated.to).toBe(0)
  s.owner.animate('opacity', 0.2, { delay: 60 })
  expect(s.last('opacity').segment.duration).toBe(300)
  s.owner.animate({ opacity: 1 }, 'bouncy')
  expect(Math.max(...s.last('opacity').segment.values)).toBe(1)

  const before = s.plays.length
  for (const invalid of [
    { repeat: Infinity },
    { repeat: 1001 },
    { repeat: 0.5 },
    { delay: Infinity },
    { duration: Infinity },
    { type: 'gravity' },
    { layer: 'press' },
    'fast',
    42,
  ])
    expect(() => s.owner.animate({ x: 5 }, invalid as never)).toThrow()
  expect(s.plays).toHaveLength(before)
  expect(s.stops).not.toContain('x')
  s.owner.dispose()
})

it('jumps spatial properties under reduced motion while opacity keeps its timing', async () => {
  let reduce = true
  const s = surface(() => reduce)
  const all = s.owner.animate(
    { opacity: 0.5, x: 40, scale: 2, rotate: 10 },
    { duration: 300 },
  )
  expect(s.writes).toEqual([
    ['x', 40],
    ['scaleX', 2],
    ['scaleY', 2],
    ['rotate', 10],
  ])
  expect(s.plays.map((play) => [play.property, play.segment.duration])).toEqual([
    ['opacity', 300],
  ])
  s.plays[0]!.done()
  expect(await all.finished).toBe(true)

  reduce = false
  const move = s.owner.animate({ x: 0, opacity: 1 }, { duration: 500 })
  expect(s.plays.slice(1).map((play) => play.property)).toEqual(['x', 'opacity'])
  reduce = true
  s.changed()
  expect(s.writes.at(-1)).toEqual(['x', 0])
  expect(s.stops).toEqual(['x'])
  s.last('opacity').done()
  expect(await move.finished).toBe(true)

  reduce = false
  s.changed()
  const lazy = s.owner.animate({ y: 80 }, { duration: 500 })
  reduce = true
  s.owner.animate({ rotate: 0 }, { duration: 500 })
  expect(s.writes.slice(-2)).toEqual([
    ['y', 80],
    ['rotate', 0],
  ])
  expect(await lazy.finished).toBe(true)

  reduce = false
  s.owner.configure({ reducedMotion: 'always' })
  s.owner.animate({ y: 0 })
  expect(s.writes.at(-1)).toEqual(['y', 0])
  s.owner.configure({ reducedMotion: 'never' })
  reduce = true
  s.changed()
  s.owner.animate({ y: 50 }, { duration: 100 })
  expect(s.last('y').segment.duration).toBe(100)
  s.owner.configure({ reducedMotion: 'user' })
  expect(s.writes.at(-1)).toEqual(['y', 50])
  s.owner.dispose()
  s.changed()
})

it('applies the owner time scale to later tracks', () => {
  const s = surface(undefined, { timeScale: 0.5 })
  s.owner.animate({ x: 10 }, { duration: 200, delay: 100 })
  expect(s.last('x').segment.duration).toBe(600)
  s.owner.configure({ timeScale: 2 })
  s.owner.animate({ y: 10 }, { duration: 200 })
  expect(s.last('y').segment.duration).toBe(100)
  expect(s.last('x').segment.duration).toBe(600)
  for (const invalid of [{ timeScale: 0 }, { timeScale: NaN }, { reducedMotion: 'off' }])
    expect(() => s.owner.configure(invalid as never)).toThrow()
  expect(() =>
    finiteMotion(
      {},
      () => ({}) as never,
      () => false,
      null as never,
    ),
  ).toThrow(TypeError)
  s.owner.dispose()
  expect(() => s.owner.configure({})).toThrow(/disposed/)
})

it('suspends running tracks and resumes them along their remaining time', async () => {
  const s = surface()
  const move = s.owner.animate({ x: 100, opacity: 0 }, { duration: 1000, ease: 'linear' })
  const turn = s.owner.animate({ rotate: 90 }, { duration: 400, ease: 'linear' })
  s.at(100)
  s.values.rotate = 22.5
  turn.pause()
  s.at(300)
  s.values.x = 30
  s.values.opacity = 0.7
  s.owner.suspend()
  s.owner.suspend()
  expect(s.owner.suspended).toBe(true)
  expect(s.stops).toEqual(['rotate', 'x', 'opacity'])
  s.plays[0]!.done()
  const late = s.owner.animate({ y: 40 }, { duration: 200, ease: 'linear' })
  const placed = s.owner.animate({ scale: 2 }, { reducedMotion: true })
  expect(await placed.finished).toBe(true)
  expect(s.plays).toHaveLength(3)
  let settled = false
  void move.finished.then(() => (settled = true))
  await Promise.resolve()
  expect(settled).toBe(false)

  s.at(5000)
  s.owner.resume()
  s.owner.resume()
  expect(s.owner.suspended).toBe(false)
  expect(s.plays.slice(3).map((play) => [play.property, play.segment.duration])).toEqual([
    ['x', 700],
    ['opacity', 700],
    ['y', 200],
  ])
  expect(s.last('x').segment.values).toEqual([30, 100])
  expect(s.last('opacity').segment.values[0]).toBe(0.7)
  expect(turn.paused).toBe(true)
  turn.play()
  expect(s.last('rotate').segment).toMatchObject({ duration: 300, values: [22.5, 90] })
  for (const play of s.plays.slice(3)) play.done()
  expect(await move.finished).toBe(true)
  expect(await late.finished).toBe(true)
  expect(await turn.finished).toBe(true)

  const scale = s.owner.animate({ scale: 3, x: 0 }, { duration: 300 })
  s.owner.stop(['scale'])
  expect(s.stops.slice(-2)).toEqual(['scaleX', 'scaleY'])
  s.last('x').done()
  expect(await scale.finished).toBe(false)
  s.owner.dispose()
  s.owner.suspend()
  expect(s.owner.suspended).toBe(false)
})

it('observes the AppKit reduce-motion notification until disposal', () => {
  let reduce = false
  const observers: { name: string; block: () => void }[] = []
  const removed: unknown[] = []
  const values: Record<string, number> = { 'transform.translation.x': 0, opacity: 1 }
  const animations: { key: string; duration: number; values: number[] }[] = []
  const layer = {
    valueForKeyPath: (key: string) => values[key]!,
    setValueForKeyPath: (value: number, key: string) => {
      values[key] = value
    },
    presentationLayer: () => null,
    addAnimationForKey: (animation: never) => animations.push(animation),
    removeAnimationForKey: () => {},
  }
  vi.stubGlobal('CAKeyframeAnimation', {
    animationWithKeyPath: (key: string) => ({ key }),
  })
  vi.stubGlobal('CATransaction', {
    begin() {},
    setDisableActions() {},
    setCompletionBlock() {},
    commit() {},
  })
  vi.stubGlobal('NSArray', { arrayWithArray: (list: number[]) => list })
  vi.stubGlobal('NSWorkspace', {
    sharedWorkspace: {
      get accessibilityDisplayShouldReduceMotion() {
        return reduce
      },
      notificationCenter: {
        addObserverForNameObjectQueueUsingBlock(
          name: string,
          _object: null,
          _queue: null,
          block: () => void,
        ) {
          observers.push({ name, block })
          return observers.length
        },
        removeObserver: (observer: unknown) => removed.push(observer),
      },
    },
  })
  vi.stubGlobal('performance', { now: () => 0 })
  const owner = appKitMotion({ wantsLayer: false, layer }, { timeScale: 2 })
  expect(observers.map((observer) => observer.name)).toEqual([
    'NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification',
  ])
  owner.animate({ x: 120, opacity: 0.4 }, { duration: 600, delay: 200 })
  expect(animations.map((animation) => animation.duration)).toEqual([0.4, 0.4])
  expect(values['transform.translation.x']).toBe(120)
  values['transform.translation.x'] = 60
  reduce = true
  observers[0]!.block()
  expect(values['transform.translation.x']).toBe(120)
  owner.animate({ x: 0 }, 'bouncy')
  expect(animations).toHaveLength(2)
  expect(values['transform.translation.x']).toBe(0)
  owner.dispose()
  expect(removed).toEqual([1])
})

it('compiles delayed XAML keyframes and follows the Windows animation setting', async () => {
  const stories: { xaml: string; begun: number; Completed: (() => void) | null }[] = []
  class CompositeTransform {
    TranslateX = 0
    TranslateY = 0
    ScaleX = 1
    ScaleY = 1
    Rotation = 0
  }
  class TranslateTransform {}
  class TransformGroup {}
  let settings!: { AnimationsEnabled: boolean; AnimationsEnabledChanged?: unknown }
  const element = { Opacity: 0, RenderTransform: undefined as unknown }
  vi.stubGlobal('performance', { now: () => 0 })
  const owner = windowsMotion(element, {
    UI: {
      Xaml: {
        Markup: {
          XamlReader: {
            Load(xaml: string) {
              const story = {
                xaml,
                begun: 0,
                Completed: null as (() => void) | null,
                Children: { GetAt: () => ({}) },
                Begin: () => story.begun++,
                Stop() {},
              }
              stories.push(story)
              return story
            },
          },
        },
        Media: {
          TranslateTransform,
          CompositeTransform,
          TransformGroup,
          Animation: { Storyboard: { SetTarget() {} } },
        },
      },
      ViewManagement: {
        UISettings: class {
          AnimationsEnabled = true
          constructor() {
            settings = this
          }
        },
      },
    },
  } as never)
  const reveal = owner.animate(
    { opacity: 1, y: [12, 0] },
    { duration: 100, delay: 50, ease: 'linear' },
  )
  expect(stories).toHaveLength(2)
  expect(stories[0]!.xaml).toContain('Storyboard.TargetProperty="Opacity"')
  expect(stories[0]!.xaml).toContain(
    '<LinearDoubleKeyFrame KeyTime="00:00:00.0000000" Value="0"/>' +
      '<LinearDoubleKeyFrame KeyTime="00:00:00.0500000" Value="0"/>' +
      '<LinearDoubleKeyFrame KeyTime="00:00:00.1500000" Value="1"/>',
  )
  expect(stories[1]!.xaml).toContain('Storyboard.TargetProperty="TranslateY"')
  expect(stories[1]!.xaml).toContain('KeyTime="00:00:00.0500000" Value="12"')
  const transform = element.RenderTransform as CompositeTransform
  expect(typeof settings.AnimationsEnabledChanged).toBe('function')
  settings.AnimationsEnabled = false
  ;(settings.AnimationsEnabledChanged as () => void)()
  expect(transform.TranslateY).toBe(0)
  expect(stories[1]!.Completed).toBeNull()
  stories[0]!.Completed!()
  expect(element.Opacity).toBe(1)
  expect(await reveal.finished).toBe(true)
  owner.animate({ scale: 1.5 }, 'snappy')
  expect(stories).toHaveLength(2)
  expect([transform.ScaleX, transform.ScaleY]).toEqual([1.5, 1.5])
  owner.dispose()
  expect(settings.AnimationsEnabledChanged).toBeNull()
})
