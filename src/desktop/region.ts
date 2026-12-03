import { arrivalDelays, checkStagger, type StaggerInput } from '../core/stagger.js'
import { layoutExit, type LayoutExit } from '../core/layout-exit.js'
import type {
  DesktopAnimation,
  DesktopMotion,
  DesktopTransition,
  DesktopValues,
} from './finite.js'

export interface DesktopRect {
  x: number
  y: number
  width: number
  height: number
}
export interface DesktopScrollSource {
  /** Visible content in points (AppKit) or device-independent pixels (Windows). */
  viewport(): DesktopRect
  frame(target: object): DesktopRect
  subscribe(listener: () => void): () => void
}

export function group(animations: readonly DesktopAnimation[]) {
  const handles = [...animations]
  const pause = () => handles.forEach((handle) => handle.pause())
  const resume = () => handles.forEach((handle) => handle.resume())
  const stop = () => handles.forEach((handle) => handle.stop())
  return {
    finished: Promise.all(handles.map((handle) => handle.finished)).then((results) =>
      results.every(Boolean),
    ),
    get paused() {
      return handles.some((handle) => handle.paused)
    },
    pause,
    suspend: pause,
    play: resume,
    resume,
    cancel: stop,
    stop,
  }
}

type RegionTiming = DesktopTransition & { stagger?: StaggerInput }

export function stagger(
  owners: readonly DesktopMotion[],
  values: DesktopValues,
  options: RegionTiming = {},
) {
  const { stagger: spacing, ...timing } = options
  const delays = arrivalDelays(checkStagger(spacing), owners.length)
  const handles: DesktopAnimation[] = []
  try {
    owners.forEach((owner, index) =>
      handles.push(
        owner.animate(values, { ...timing, delay: (timing.delay ?? 0) + delays[index]! }),
      ),
    )
  } catch (error) {
    handles.forEach((handle) => handle.stop())
    throw error
  }
  return group(handles)
}

/** Each cue starts at an absolute offset in milliseconds on its owner's native clock. */
export function sequence(
  cues: readonly {
    owner: DesktopMotion
    at: number
    values: DesktopValues
    transition?: DesktopTransition
  }[],
) {
  for (const cue of cues)
    if (!Number.isFinite(cue.at) || cue.at < 0)
      throw new RangeError('Sequence offsets must be finite and nonnegative.')
  const handles: DesktopAnimation[] = []
  try {
    for (const { owner, at, values, transition } of cues)
      handles.push(
        owner.animate(values, { ...transition, delay: at + (transition?.delay ?? 0) }),
      )
  } catch (error) {
    handles.forEach((handle) => handle.stop())
    throw error
  }
  return group(handles)
}

export function viewportEnter(
  source: DesktopScrollSource,
  owners: readonly DesktopMotion[],
  values: DesktopValues,
  options: {
    once?: boolean
    amount?: number | 'some' | 'all'
    margin?: number | Partial<Record<'top' | 'bottom' | 'left' | 'right', number>>
    transition?: RegionTiming
  } = {},
) {
  const { once = true, amount = 'some', margin = 0, transition = {} } = options
  const share = amount === 'all' ? 1 : amount === 'some' ? 0 : amount
  if (!Number.isFinite(share) || share < 0 || share > 1)
    throw new RangeError('Viewport amount must be in [0,1].')
  const edges =
    typeof margin === 'number'
      ? { top: margin, right: margin, bottom: margin, left: margin }
      : { top: 0, right: 0, bottom: 0, left: 0, ...margin }
  if (!Object.values(edges).every(Number.isFinite))
    throw new TypeError('Viewport margins must be finite.')
  const { stagger: spacing, ...timing } = transition
  checkStagger(spacing)
  const states = owners.map((owner) => ({
    owner,
    inside: false,
    completed: false,
    playing: undefined as DesktopAnimation | undefined,
  }))
  let disposed = false
  function refresh() {
    if (disposed) return
    const box = source.viewport()
    const left = box.x - edges.left,
      top = box.y - edges.top
    const right = box.x + box.width + edges.right,
      bottom = box.y + box.height + edges.bottom
    const entering = states.filter((state) => {
      if (once && state.completed) return false
      const frame = source.frame(state.owner.target)
      const w = Math.min(frame.x + frame.width, right) - Math.max(frame.x, left)
      const h = Math.min(frame.y + frame.height, bottom) - Math.max(frame.y, top)
      if (w <= 0 || h <= 0) {
        state.inside = false
        state.playing?.stop()
        state.playing = undefined
        return false
      }
      if (
        state.inside ||
        (w * h) / Math.min(frame.width * frame.height, (right - left) * (bottom - top)) <
          share - 1e-6
      )
        return false
      state.inside = true
      return true
    })
    const delays = arrivalDelays(spacing, entering.length)
    entering.forEach((state, index) => {
      const handle = state.owner.animate(values, {
        ...timing,
        delay: (timing.delay ?? 0) + delays[index]!,
      })
      state.playing = handle
      void handle.finished.then((done) => {
        if (state.playing !== handle) return
        state.completed = done
        state.playing = undefined
      })
    })
  }
  const unsubscribe = source.subscribe(refresh)
  function dispose() {
    if (disposed) return
    disposed = true
    unsubscribe()
    for (const state of states) state.playing?.stop()
  }
  try {
    refresh()
  } catch (error) {
    dispose()
    throw error
  }
  return { refresh, dispose }
}

export function scrollValue(source: DesktopScrollSource, axis: 'x' | 'y' = 'y') {
  if (axis !== 'x' && axis !== 'y') throw new TypeError('Expected scroll axis x or y.')
  return {
    get: () => source.viewport()[axis],
    subscribe(listener: (value: number) => void) {
      return source.subscribe(() => listener(source.viewport()[axis]))
    },
  }
}

export function scrollLinked(
  source: DesktopScrollSource,
  owner: DesktopMotion,
  keyframes: DesktopValues,
  options: { range: readonly [number, number]; axis?: 'x' | 'y' },
) {
  const [start, end] = options.range
  if (!Number.isFinite(start) || !Number.isFinite(end - start) || start === end)
    throw new RangeError('Scroll range requires two distinct finite offsets.')
  const input = scrollValue(source, options.axis)
  const channels = Object.entries(keyframes).map(([key, value]) => {
    const property = key as keyof DesktopValues
    const initial = owner.read(property === 'scale' ? 'scaleX' : property)
    const frames =
      typeof value === 'number' ? [initial, value] : value.map((v) => v ?? initial)
    if (frames.length === 1) frames.unshift(initial)
    if (frames.length < 2 || !frames.every(Number.isFinite))
      throw new TypeError('Expected finite scroll keyframes.')
    return { property, frames }
  })
  function update(offset: number) {
    const progress = Math.max(0, Math.min(1, (offset - start) / (end - start)))
    const values: DesktopValues = {}
    for (const { property, frames } of channels) {
      const t =
        (owner.reducedMotion && property !== 'opacity' ? 1 : progress) *
        (frames.length - 1)
      const i = Math.min(Math.floor(t), frames.length - 2)
      values[property] = frames[i]! + (frames[i + 1]! - frames[i]!) * (t - i)
    }
    owner.animate(values, { reducedMotion: true })
  }
  update(input.get())
  return input.subscribe(update)
}

/** Capture before the host changes layout, then play after it measures the new frames.
 * Keep removed views attached until onExit receives their owners. */
export function animateLayout(
  owners: readonly DesktopMotion[],
  measure: (target: object) => DesktopRect,
) {
  const before = new Map(
    owners.map((owner) => {
      const frame = measure(owner.target)
      return [
        owner,
        { x: frame.x + owner.read('x'), y: frame.y + owner.read('y') },
      ] as const
    }),
  )
  return (
    next: readonly DesktopMotion[],
    options: {
      enter?: DesktopValues
      exit?: LayoutExit
      onExit?: (owner: DesktopMotion) => void
      transition?: DesktopTransition
    } = {},
  ) => {
    const exit = layoutExit(options.exit)
    const remaining = new Set(next)
    const animations: DesktopAnimation[] = []
    try {
      for (const owner of next) {
        const old = before.get(owner)
        if (old) {
          const frame = measure(owner.target)
          animations.push(
            owner.animate(
              { x: [old.x - frame.x, 0], y: [old.y - frame.y, 0] },
              options.transition,
            ),
          )
        } else if (options.enter)
          animations.push(owner.animate(options.enter, options.transition))
      }
      for (const owner of before.keys()) {
        if (remaining.has(owner)) continue
        if (!exit) {
          options.onExit?.(owner)
          continue
        }
        const animation = owner.animate(exit, options.transition)
        animations.push(animation)
        void animation.finished.then((done) => {
          if (done) options.onExit?.(owner)
        })
      }
    } catch (error) {
      animations.forEach((handle) => handle.stop())
      throw error
    }
    return group(animations)
  }
}

export interface DesktopPointerSource {
  /** Normalized coordinates in [-1,1] from the centre; null when the pointer leaves. */
  subscribe(listener: (point: { x: number; y: number } | null) => void): () => void
}

export function pointerFollow(
  source: DesktopPointerSource,
  owner: DesktopMotion,
  options: { x?: number; y?: number; transition?: DesktopTransition } = {},
) {
  const {
    x = 12,
    y = 12,
    transition = { type: 'spring', duration: 300, bounce: 0 },
  } = options
  if (!Number.isFinite(x) || !Number.isFinite(y))
    throw new RangeError('Pointer travel must be finite.')
  let active: DesktopAnimation | undefined
  const unsubscribe = source.subscribe((point) => {
    const p = owner.reducedMotion ? null : point
    active = owner.animate({ x: (p?.x ?? 0) * x, y: (p?.y ?? 0) * y }, transition)
  })
  return () => {
    unsubscribe()
    active?.stop()
  }
}
