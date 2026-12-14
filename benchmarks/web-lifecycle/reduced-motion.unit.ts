import { describe, expect, it } from 'vitest'
import { createCoreRuntime } from '../../src/web/core.js'
import { platformHost } from '../../src/web/features/hosts.js'
import { WebRuntime } from '../../src/web/runtime.js'

function page() {
  const frames = new Map<number, (time: number) => void>()
  const changes = new Set<() => void>()
  let id = 0,
    now = 0
  const query = {
    matches: false,
    addEventListener: (_: string, listener: () => void) => changes.add(listener),
    removeEventListener: (_: string, listener: () => void) => changes.delete(listener),
  }
  const view = {
    Animation: class {},
    KeyframeEffect: class {},
    performance: { now: () => now },
    requestAnimationFrame(callback: (time: number) => void) {
      frames.set(++id, callback)
      return id
    },
    cancelAnimationFrame(key: number) {
      frames.delete(key)
    },
    setTimeout,
    clearTimeout,
    reportError(error: unknown) {
      throw error
    },
    matchMedia: () => query,
  }
  const document = {
    defaultView: view,
    hidden: false,
    timeline: { currentTime: 0 },
    addEventListener() {},
    removeEventListener() {},
  } as unknown as Document
  return {
    document,
    frames,
    match(matches: boolean) {
      query.matches = matches
    },
    dispatch() {
      for (const listener of [...changes]) listener()
    },
    frame() {
      now += 16
      const callbacks = [...frames.values()]
      frames.clear()
      for (const callback of callbacks) callback(now)
    },
  }
}

describe('Web reduced-motion reconciliation', () => {
  it('resumes a resource that paused on a preference reverted before its change event', () => {
    const p = page(),
      runtime = new WebRuntime(p.document),
      host = platformHost(runtime)
    let paused = host.reduced(),
      passes = 0
    host.onReduced(() => {
      passes++
      paused = host.reduced()
    })
    p.match(true)
    paused = host.reduced()
    expect(paused).toBe(true)
    p.match(false)
    expect(p.frames.size).toBe(1)
    p.frame()
    expect(paused).toBe(false)
    expect(passes).toBe(1)
    expect(p.frames.size).toBe(0)
    runtime.dispose()
  })

  it('lets the change event replace the scheduled pass and applies the change once', () => {
    const p = page(),
      runtime = new WebRuntime(p.document),
      host = platformHost(runtime),
      seen: boolean[] = []
    runtime.onReducedMotion((reduced) => seen.push(reduced))
    let passes = 0
    host.onReduced(() => passes++)
    p.match(true)
    expect(runtime.reducedMotion()).toBe(true)
    p.dispatch()
    expect(p.frames.size).toBe(0)
    p.frame()
    expect({ seen, passes }).toEqual({ seen: [true], passes: 1 })
    p.match(false)
    p.dispatch()
    expect({ seen, passes }).toEqual({ seen: [true, false], passes: 2 })
    runtime.dispose()
  })

  it('stops a pending pass on disposal', () => {
    const p = page(),
      runtime = new WebRuntime(p.document)
    let passes = 0
    platformHost(runtime).onReduced(() => passes++)
    p.match(true)
    runtime.reducedMotion()
    runtime.dispose()
    expect(p.frames.size).toBe(0)
    p.match(false)
    p.frame()
    expect(passes).toBe(0)
  })

  it('tells a core listener that read an unreported preference when it reverts without an event', () => {
    const p = page(),
      runtime = createCoreRuntime(p.document)
    p.match(true)
    let value = runtime.reducedMotion()
    const seen: boolean[] = []
    runtime.onReducedMotion((reduced) => {
      value = reduced
      seen.push(reduced)
    })
    p.match(false)
    p.frame()
    expect(value).toBe(false)
    expect(seen).toEqual([false])
    expect(p.frames.size).toBe(0)
    runtime.dispose()
  })

  it('notifies each core listener only when the value differs from the one it last observed', () => {
    const p = page(),
      runtime = createCoreRuntime(p.document),
      before: boolean[] = [],
      during: boolean[] = []
    runtime.onReducedMotion((reduced) => before.push(reduced))
    p.match(true)
    runtime.onReducedMotion((reduced) => during.push(reduced))
    p.dispatch()
    p.frame()
    expect({ before, during }).toEqual({ before: [true], during: [] })
    runtime.configure({ reducedMotion: 'never' })
    expect({ before, during }).toEqual({ before: [true, false], during: [false] })
    p.match(false)
    p.dispatch()
    expect(before).toEqual([true, false])
    runtime.dispose()
    expect(p.frames.size).toBe(0)
  })
})
