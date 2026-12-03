import { ScrollView, type View as CoreView } from '@nativescript/core'
import { describe, expect, it, vi } from 'vitest'
import { configure, motionScope, viewportEnter } from '../src/index.js'
import { createView, driver, flush } from './helpers.js'
import { arrival } from './fixtures/viewport-arrival.js'
import type { View } from './shims/core.js'

type Scroller = InstanceType<typeof ScrollView> & View
type Card = View & CoreView & { measured: ReturnType<typeof vi.fn> }

function scroller(width = 300, height = 400) {
  const scroll = new ScrollView() as Scroller
  scroll.actualSize = { width, height }
  const content = createView()
  content.parent = scroll
  return { scroll, content }
}

function card(
  { scroll, content }: ReturnType<typeof scroller>,
  top: number,
  { left = 0, width = 300, height = 100 } = {},
) {
  const view = createView() as Card
  view.parent = content
  view.actualSize = { width, height }
  const frame = { left, top }
  view.measured = vi.fn(() => ({
    x: frame.left - scroll.horizontalOffset,
    y: frame.top - scroll.verticalOffset,
  }))
  Object.assign(view, { getLocationRelativeTo: view.measured, frame })
  return view as Card & { frame: typeof frame }
}

function scrollTo(scroll: Scroller, y: number, x = 0) {
  scroll.verticalOffset = y
  scroll.horizontalOffset = x
  scroll.notify({ eventName: 'scroll', object: scroll, scrollX: x, scrollY: y } as never)
}

const fade = { opacity: [0, 1], y: [40, 0] }
const tracks = (view: View) => driver.played.filter((played) => played.view === view)

describe('viewportEnter', () => {
  it('plays targets already inside the nearest ScrollView and waits for the others', async () => {
    const list = scroller()
    const first = card(list, 0)
    const below = card(list, 450)
    const entrance = viewportEnter([first, below], fade, {
      transition: { duration: 200 },
    })
    expect(driver.played).toHaveLength(0)
    await flush()
    expect(tracks(first).map(({ track }) => track.property)).toEqual(['opacity', 'y'])
    expect(tracks(below)).toHaveLength(0)
    expect(entrance.pending).toBe(1)
    scrollTo(list.scroll, 60)
    expect(tracks(below)).toHaveLength(2)
    driver.advance(200)
    await flush()
    expect(entrance.pending).toBe(0)
    expect(entrance.completed).toBe(2)
  })

  it('derives visibility from scroll offsets without measuring or scheduling frames', async () => {
    const list = scroller()
    const view = card(list, 900)
    viewportEnter(view, fade, { transition: { duration: 100 } })
    await flush()
    const measured = view.measured.mock.calls.length
    for (const offset of [100, 300, 480]) scrollTo(list.scroll, offset)
    expect(tracks(view)).toHaveLength(0)
    scrollTo(list.scroll, 520)
    expect(tracks(view)).toHaveLength(2)
    expect(view.measured).toHaveBeenCalledTimes(measured)
    expect(driver.frames.size).toBe(0)
  })

  it('plays once by default and releases its listeners when every target is done', async () => {
    const list = scroller()
    const view = card(list, 0)
    const entrance = viewportEnter(view, fade, { transition: { duration: 100 } })
    await flush()
    driver.advance(100)
    await flush()
    expect(entrance.completed).toBe(1)
    expect(list.scroll.listenerCount('scroll')).toBe(0)
    expect(list.content.listenerCount('layoutChanged')).toBe(0)
    expect(view.listenerCount('layoutChanged')).toBe(0)
    scrollTo(list.scroll, 900)
    scrollTo(list.scroll, 0)
    expect(tracks(view)).toHaveLength(2)
  })

  it('replays with once: false after the target leaves and returns', async () => {
    const list = scroller()
    const view = card(list, 0)
    const entrance = viewportEnter(view, fade, {
      once: false,
      transition: { duration: 100 },
    })
    await flush()
    driver.advance(100)
    await flush()
    scrollTo(list.scroll, 50)
    expect(tracks(view)).toHaveLength(2)
    scrollTo(list.scroll, 100)
    scrollTo(list.scroll, 0)
    expect(tracks(view)).toHaveLength(4)
    expect(entrance.pending).toBe(1)
  })

  it('settles a target at its end values when it leaves in the middle of the entrance', async () => {
    const list = scroller()
    const view = card(list, 0)
    const entrance = viewportEnter(view, fade, {
      once: false,
      transition: { duration: 400 },
    })
    await flush()
    driver.advance(100)
    scrollTo(list.scroll, 200)
    expect(entrance.pending).toBe(0)
    expect(view.opacity).toBe(1)
    expect(view.translateY).toBe(0)
    expect(tracks(view).every((played) => played.stopped)).toBe(true)
    expect(entrance.completed).toBe(0)
  })

  it('requires the requested amount to enter and the whole target to leave', async () => {
    const list = scroller()
    const half = card(list, 460)
    const whole = card(list, 460)
    viewportEnter(half, fade, { amount: 0.5, once: false, transition: { duration: 50 } })
    viewportEnter(whole, fade, { amount: 'all', transition: { duration: 50 } })
    await flush()
    scrollTo(list.scroll, 100)
    expect(tracks(half)).toHaveLength(0)
    scrollTo(list.scroll, 110)
    expect(tracks(half)).toHaveLength(2)
    expect(tracks(whole)).toHaveLength(0)
    scrollTo(list.scroll, 160)
    expect(tracks(whole)).toHaveLength(2)
    driver.advance(50)
    await flush()
    scrollTo(list.scroll, 70)
    scrollTo(list.scroll, 110)
    expect(tracks(half)).toHaveLength(2)
    scrollTo(list.scroll, 60)
    scrollTo(list.scroll, 110)
    expect(tracks(half)).toHaveLength(4)
  })

  it('treats a target taller than the viewport as whole once it fills it', async () => {
    const list = scroller()
    const tall = card(list, 300, { height: 900 })
    viewportEnter(tall, fade, { amount: 'all', transition: { duration: 50 } })
    await flush()
    scrollTo(list.scroll, 250)
    expect(tracks(tall)).toHaveLength(0)
    scrollTo(list.scroll, 300)
    expect(tracks(tall)).toHaveLength(2)
  })

  it('grows or shrinks the viewport with margin, per edge when asked', async () => {
    const list = scroller()
    const early = card(list, 480)
    const late = card(list, 380)
    const edge = card(list, 380)
    viewportEnter(early, fade, { margin: 100 })
    viewportEnter(late, fade, { margin: -50 })
    viewportEnter(edge, fade, { margin: { top: -50 } })
    await flush()
    expect(tracks(early)).toHaveLength(2)
    expect(tracks(late)).toHaveLength(0)
    expect(tracks(edge)).toHaveLength(2)
    scrollTo(list.scroll, 40)
    expect(tracks(late)).toHaveLength(2)
  })

  it('observes a horizontal ScrollView through the same events', async () => {
    const strip = scroller(300, 120)
    const view = card(strip, 0, { left: 700, width: 120 })
    viewportEnter(view, fade)
    await flush()
    scrollTo(strip.scroll, 0, 380)
    expect(tracks(view)).toHaveLength(0)
    scrollTo(strip.scroll, 0, 420)
    expect(tracks(view)).toHaveLength(2)
  })

  it('measures again after a layout change of the target or one of its ancestors', async () => {
    const list = scroller()
    const view = card(list, 900)
    viewportEnter(view, fade)
    await flush()
    view.frame.top = 200
    list.content.notify({ eventName: 'layoutChanged', object: list.content })
    list.content.notify({ eventName: 'layoutChanged', object: list.content })
    expect(tracks(view)).toHaveLength(0)
    await flush()
    expect(tracks(view)).toHaveLength(2)
    expect(view.measured).toHaveBeenCalledTimes(2)
  })

  it('keeps the measurement taken before its own entrance moved the target', async () => {
    const list = scroller()
    const view = card(list, 320)
    viewportEnter(view, fade, { once: false, transition: { duration: 200 } })
    await flush()
    view.frame.top = 900
    view.notify({ eventName: 'layoutChanged', object: view })
    await flush()
    expect(view.measured).toHaveBeenCalledTimes(1)
    driver.advance(200)
    await flush()
    expect(view.measured).toHaveBeenCalledTimes(2)
    expect(tracks(view)).toHaveLength(2)
  })

  it('staggers targets that enter in the same pass', async () => {
    const list = scroller()
    const views = [card(list, 0), card(list, 110), card(list, 220)]
    viewportEnter(views, fade, { transition: { duration: 100, delay: 20, stagger: 60 } })
    await flush()
    expect(views.map((view) => tracks(view)[0]!.track.delay)).toEqual([20, 80, 140])
  })

  it('staggers by arrival order within each pass, as the Web entry does', async () => {
    const list = scroller()
    const views = [
      card(list, 0),
      card(list, 150),
      card(list, 700),
      card(list, 1300, { width: 100 }),
      card(list, 1300, { left: 100, width: 100 }),
      card(list, 1300, { left: 200, width: 100 }),
    ]
    viewportEnter(views, fade, {
      transition: { duration: 100, stagger: arrival.stagger },
    })
    const delays: number[][] = []
    for (const [pass, offset] of [0, 400, 1000].entries()) {
      if (offset) scrollTo(list.scroll, offset)
      await flush()
      delays.push(arrival.passes[pass]!.map((i) => tracks(views[i]!)[0]!.track.delay))
    }
    expect(delays).toEqual(arrival.delays)
  })

  it('shows the final state without travel under reduced motion', async () => {
    driver.reduced = true
    const list = scroller()
    const view = card(list, 0)
    viewportEnter(view, fade, { transition: { duration: 300 } })
    await flush()
    const played = tracks(view)
    expect(played.find(({ track }) => track.property === 'opacity')!.track.end).toBe(300)
    expect(played.find(({ track }) => track.property === 'y')?.track.end ?? 0).toBe(0)
    expect(view.translateY).toBe(0)
    driver.advance(300)
    await flush()
    expect(view.opacity).toBe(1)
  })

  it('detaches on unload and observes again when the target is loaded', async () => {
    const list = scroller()
    const view = card(list, 0)
    const entrance = viewportEnter(view, fade, {
      once: false,
      transition: { duration: 100 },
    })
    await flush()
    driver.advance(100)
    await flush()
    view.isLoaded = false
    view.notify({ eventName: 'unloaded', object: view })
    expect(list.scroll.listenerCount('scroll')).toBe(0)
    expect(view.listenerCount('layoutChanged')).toBe(0)
    scrollTo(list.scroll, 10)
    expect(tracks(view)).toHaveLength(2)
    view.load()
    await flush()
    expect(list.scroll.listenerCount('scroll')).toBe(1)
    expect(tracks(view)).toHaveLength(4)
    entrance.dispose()
  })

  it('waits for a target that is not loaded yet', async () => {
    const list = scroller()
    const view = card(list, 0)
    view.isLoaded = false
    viewportEnter(view, fade)
    await flush()
    expect(tracks(view)).toHaveLength(0)
    view.load()
    await flush()
    expect(tracks(view)).toHaveLength(2)
  })

  it('uses the given root instead of the nearest ScrollView', async () => {
    const outer = scroller(300, 400)
    const inner = scroller(300, 150)
    inner.scroll.parent = outer.content
    const view = card(inner, 0)
    view.measured.mockImplementation(() => ({
      x: 0,
      y: 700 - outer.scroll.verticalOffset,
    }))
    viewportEnter(view, fade, { root: outer.scroll })
    await flush()
    expect(tracks(view)).toHaveLength(0)
    expect(inner.scroll.listenerCount('scroll')).toBe(1)
    scrollTo(outer.scroll, 400)
    expect(tracks(view)).toHaveLength(2)
  })

  it('refreshes geometry on demand and stops observing on dispose', async () => {
    const list = scroller()
    const view = card(list, 900)
    const entrance = viewportEnter(view, fade, { transition: { duration: 300 } })
    await flush()
    view.frame.top = 100
    entrance.refresh()
    await flush()
    expect(tracks(view)).toHaveLength(2)
    entrance.dispose()
    expect(entrance.disposed).toBe(true)
    expect(view.opacity).toBe(1)
    expect(list.scroll.listenerCount('scroll')).toBe(0)
    expect(view.listenerCount('loaded')).toBe(0)
    expect(view.listenerCount('unloaded')).toBe(0)
    entrance.refresh()
    scrollTo(list.scroll, 0)
    expect(tracks(view)).toHaveLength(2)
  })

  it('completes visible targets when disabled and resumes observing when enabled', async () => {
    const list = scroller()
    const shown = card(list, 0)
    const hidden = card(list, 900)
    const entrance = viewportEnter([shown, hidden], fade, {
      transition: { duration: 300 },
    })
    await flush()
    entrance.update({ disabled: true })
    expect(entrance.completed).toBe(1)
    expect(shown.translateY).toBe(0)
    scrollTo(list.scroll, 700)
    expect(tracks(hidden)).toHaveLength(0)
    entrance.update({ disabled: false })
    await flush()
    expect(tracks(hidden)).toHaveLength(2)
    expect(tracks(shown)).toHaveLength(2)
  })

  it('is owned by a motion scope through suspension, resume and disposal', async () => {
    const scope = motionScope()
    const list = scroller()
    const view = card(list, 0)
    const entrance = scope.viewportEnter(view, fade, {
      once: false,
      transition: { duration: 300 },
    })
    await flush()
    scope.suspend()
    expect(entrance.suspended).toBe(true)
    expect(entrance.pending).toBe(0)
    expect(view.opacity).toBe(1)
    expect(list.scroll.listenerCount('scroll')).toBe(0)
    scope.resume()
    await flush()
    expect(entrance.suspended).toBe(false)
    expect(tracks(view)).toHaveLength(4)
    scope.dispose()
    expect(entrance.disposed).toBe(true)
  })

  it('rejects invalid options before observing anything', () => {
    const list = scroller()
    const view = card(list, 0)
    expect(() => viewportEnter(view, fade, { amount: 2 })).toThrow(RangeError)
    expect(() => viewportEnter(view, fade, { amount: 'most' as never })).toThrow(
      RangeError,
    )
    expect(() => viewportEnter(view, fade, { margin: { top: NaN } })).toThrow(TypeError)
    expect(() => viewportEnter(view, fade, { once: 'yes' as never })).toThrow(TypeError)
    expect(() => viewportEnter(view, fade, null as never)).toThrow(TypeError)
    expect(() => viewportEnter(view, 'missing' as never)).toThrow()
    expect(view.listenerCount('loaded')).toBe(0)
    configure({ reducedMotion: 'user' })
  })
})
