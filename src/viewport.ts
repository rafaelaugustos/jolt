import { ScrollView, type EventData, type View } from '@nativescript/core'
import { animate, endingValues, startingValues, toView, toViews } from './animate.js'
import { arrivalDelays } from './core/stagger.js'
import { getDriver } from './driver/index.js'
import { stopView, type Animation } from './engine.js'
import type { PresetName } from './presets.js'
import { writeValue } from './properties.js'
import type { SpringName } from './transition.js'
import type { AnimateOptions, Keyframes, Target } from './types.js'

export interface ViewportMargin {
  top?: number
  right?: number
  bottom?: number
  left?: number
}

export interface ViewportOptions {
  transition?: AnimateOptions | SpringName
  /** The scrolling ancestor to observe. Defaults to the nearest `ScrollView`. */
  root?: Target | null
  /** Play each target only the first time it enters. Defaults to true. */
  once?: boolean
  /** Share of the target that must be inside: 0 to 1, `'some'` or `'all'`. Defaults to `'some'`. */
  amount?: number | 'some' | 'all'
  /** DIPs added to the root's box on every edge, or per edge. Negative values shrink it. */
  margin?: number | ViewportMargin
  disabled?: boolean
}

export interface ViewportEntrance {
  readonly disposed: boolean
  readonly suspended: boolean
  /** Entrances playing right now. */
  readonly pending: number
  /** Targets whose entrance played to the end. */
  readonly completed: number
  update(state: { disabled: boolean }): void
  /** Looks for the scrolling ancestors again and measures every target. */
  refresh(): void
  suspend(): void
  resume(): void
  dispose(): void
}

interface Region {
  root: View
  count: number
  x: number
  y: number
  width: number
  height: number
  onScroll(event: EventData): void
}

interface State {
  view: View
  region?: Region
  chain: View[]
  scrollers: View[]
  box?: { x: number; y: number; width: number; height: number }
  stale: boolean
  visible: boolean
  done: boolean
  animation?: Animation
}

const LAYOUT = 'layoutChanged'
const EDGE = 1e-6

/**
 * Plays an entrance when a view scrolls into its `ScrollView`. Scroll and layout
 * events drive it; nothing runs while the content is still.
 *
 * ```ts
 * const entrance = viewportEnter(cards, 'fadeInUp', { once: false, amount: 0.3 })
 * entrance.dispose()
 * ```
 */
export function viewportEnter(
  targets: Target | readonly Target[],
  animation: Keyframes | PresetName = 'fadeInUp',
  options: ViewportOptions = {},
): ViewportEntrance {
  if (options === null || typeof options !== 'object')
    throw new TypeError('Expected viewport options.')
  const { transition, once = true, amount = 'some', margin = 0 } = options
  for (const [key, value] of [
    ['once', options.once],
    ['disabled', options.disabled],
  ] as const)
    if (value !== undefined && typeof value !== 'boolean')
      throw new TypeError(`${key} must be boolean.`)
  const share = amount === 'some' ? 0 : amount === 'all' ? 1 : amount
  if (typeof share !== 'number' || !Number.isFinite(share) || share < 0 || share > 1)
    throw new RangeError("Viewport amount must be between 0 and 1, 'some' or 'all'.")
  const edges =
    typeof margin === 'number'
      ? { top: margin, right: margin, bottom: margin, left: margin }
      : { top: 0, right: 0, bottom: 0, left: 0, ...margin }
  if (
    margin === null ||
    Object.values(edges).some(
      (edge) => typeof edge !== 'number' || !Number.isFinite(edge),
    )
  )
    throw new TypeError('Viewport margin must be finite DIPs.')
  const given = options.root ? toView(options.root) : undefined
  const views = toViews(targets)
  const { stagger, ...rest } = typeof transition === 'object' ? transition : {}
  const properties = [...startingValues(animation, transition).keys()]
  const ends = endingValues(animation, transition)

  const states: State[] = views.map((view) => ({
    view,
    chain: [],
    scrollers: [],
    stale: true,
    visible: false,
    done: false,
  }))
  const byView = new Map(states.map((state) => [state.view, state]))
  const regions = new Map<View, Region>()
  let disposed = false
  let suspended = false
  let disabled = options.disabled ?? false
  let queued = false

  const active = () => !disposed && !suspended && !disabled
  const settle = (state: State, complete = false) => {
    const playing = state.animation
    state.animation = undefined
    if (playing) {
      playing.stop()
      stopView(state.view, properties)
      for (const [property, value] of ends)
        if (value !== null) writeValue(state.view, property, value)
      getDriver().sync?.(state.view)
    }
    if (complete) state.done = true
  }
  const evaluate = (region: Region) => {
    const left = -edges.left
    const top = -edges.top
    const right = region.width + edges.right
    const bottom = region.height + edges.bottom
    const area = Math.max(0, right - left) * Math.max(0, bottom - top)
    const entering: State[] = []
    for (const state of states) {
      if (state.region !== region) continue
      const { width, height } = state.box ?? { width: 0, height: 0 }
      const x = (state.box?.x ?? 0) - region.x
      const y = (state.box?.y ?? 0) - region.y
      const across = Math.min(x + width, right) - Math.max(x, left)
      const down = Math.min(y + height, bottom) - Math.max(y, top)
      const inside = width > 0 && height > 0 && across > 0 && down > 0
      if (state.visible) {
        if (inside) continue
        state.visible = false
        settle(state)
      } else if (
        inside &&
        (across * down) / Math.min(width * height, area) >= share - EDGE
      ) {
        state.visible = true
        if (!state.animation && !(once && state.done)) entering.push(state)
      }
    }
    const delays = arrivalDelays(stagger, entering.length)
    entering.forEach((state, index) => {
      const playing: Animation = animate(
        state.view,
        animation,
        typeof transition === 'string'
          ? transition
          : {
              ...rest,
              delay: (rest.delay ?? 0) + delays[index]!,
            },
      )
      state.animation = playing
      void playing.finished.then((completed) => {
        if (state.animation !== playing) return
        state.animation = undefined
        if (completed) state.done = true
        if (once && state.done) detach(state)
        else if (state.stale) schedule()
      })
    })
  }
  const measure = () => {
    queued = false
    if (!active()) return
    const changed = new Set<Region>()
    for (const state of states) {
      const region = state.region
      if (!region || !state.stale || state.animation) continue
      const at = state.view.getLocationRelativeTo(region.root)
      const scroller = region.root as {
        horizontalOffset?: number
        verticalOffset?: number
      }
      const size = region.root.getActualSize()
      region.x = scroller.horizontalOffset ?? 0
      region.y = scroller.verticalOffset ?? 0
      region.width = size.width
      region.height = size.height
      state.stale = false
      state.box = at && {
        x: at.x + region.x,
        y: at.y + region.y,
        ...state.view.getActualSize(),
      }
      changed.add(region)
    }
    for (const region of changed) evaluate(region)
  }
  const schedule = () => {
    if (queued || !active()) return
    queued = true
    void Promise.resolve().then(measure)
  }
  const onLayout = (event: EventData) => {
    const moved = event.object as View
    for (const state of states)
      if (state.region && (state.view === moved || state.chain.includes(moved)))
        state.stale = true
    schedule()
  }
  const onInnerScroll = (event: EventData) => {
    const moved = event.object as View
    for (const state of states) if (state.scrollers.includes(moved)) state.stale = true
    schedule()
  }
  const laidOut = (view: View) =>
    states.some(
      (state) => state.region && (state.view === view || state.chain.includes(view)),
    )
  const scrolled = (view: View) =>
    states.some((state) => state.region && state.scrollers.includes(view))
  const detach = (state: State) => {
    const region = state.region
    if (!region) return
    state.region = undefined
    for (const view of [state.view, ...state.chain])
      if (!laidOut(view)) view.off(LAYOUT, onLayout)
    for (const view of state.scrollers)
      if (!scrolled(view)) view.off(ScrollView.scrollEvent, onInnerScroll)
    state.chain = []
    state.scrollers = []
    state.box = undefined
    if (--region.count > 0) return
    regions.delete(region.root)
    region.root.off(ScrollView.scrollEvent, region.onScroll)
  }
  const attach = (state: State) => {
    if (state.region || !state.view.isLoaded || (once && state.done)) return
    const chain: View[] = []
    const scrollers: View[] = []
    let root: View | undefined
    for (
      let parent = state.view.parent as View | undefined;
      parent;
      parent = parent.parent as View | undefined
    ) {
      chain.push(parent)
      root = parent
      if (given ? parent === given : parent instanceof ScrollView) break
      if (parent instanceof ScrollView) scrollers.push(parent)
    }
    if (!root) return
    let region = regions.get(root)
    if (!region) {
      const made: Region = {
        root,
        count: 0,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        onScroll(event) {
          const { scrollX, scrollY } = event as EventData & {
            scrollX?: number
            scrollY?: number
          }
          made.x = scrollX ?? made.x
          made.y = scrollY ?? made.y
          if (active()) evaluate(made)
        },
      }
      regions.set(root, (region = made))
      root.on(ScrollView.scrollEvent, made.onScroll)
    }
    region.count++
    for (const view of [state.view, ...chain])
      if (!laidOut(view)) view.on(LAYOUT, onLayout)
    for (const view of scrollers)
      if (!scrolled(view)) view.on(ScrollView.scrollEvent, onInnerScroll)
    state.region = region
    state.chain = chain
    state.scrollers = scrollers
    state.stale = true
  }
  const onLoaded = (event: EventData) => {
    const state = byView.get(event.object as View)
    if (!state || !active()) return
    attach(state)
    schedule()
  }
  const onUnloaded = (event: EventData) => {
    const state = byView.get(event.object as View)
    if (!state) return
    detach(state)
    state.visible = false
    state.animation = undefined
  }
  const observe = () => {
    if (!active()) return
    for (const state of states) attach(state)
    schedule()
  }
  const interrupt = (complete = false) => {
    for (const state of states) {
      detach(state)
      settle(state, complete && state.visible)
      state.visible = false
    }
  }

  for (const view of views) {
    view.on('loaded', onLoaded)
    view.on('unloaded', onUnloaded)
  }
  observe()
  return {
    get disposed() {
      return disposed
    },
    get suspended() {
      return suspended
    },
    get pending() {
      return states.filter((state) => state.animation).length
    },
    get completed() {
      return states.filter((state) => state.done).length
    },
    update(next) {
      if (disposed) throw new Error('Viewport entrance is disposed.')
      if (!next || typeof next.disabled !== 'boolean')
        throw new TypeError('disabled must be boolean.')
      if (disabled === next.disabled) return
      disabled = next.disabled
      if (disabled) interrupt(true)
      else observe()
    },
    refresh() {
      if (!active()) return
      for (const state of states) {
        const { visible } = state
        detach(state)
        attach(state)
        state.visible = visible && !!state.region
      }
      schedule()
    },
    suspend() {
      if (disposed || suspended) return
      suspended = true
      interrupt()
    },
    resume() {
      if (disposed || !suspended) return
      suspended = false
      observe()
    },
    dispose() {
      if (disposed) return
      disposed = true
      interrupt()
      for (const view of views) {
        view.off('loaded', onLoaded)
        view.off('unloaded', onUnloaded)
      }
    },
  }
}
