import type { BindingDescription, MotionDocument } from '../core/description.js'
import { compileScrollPlan, type ScrollPlan } from '../core/scroll-interaction.js'
import { inputChild, type WebInteraction } from './interaction.js'
import { callbackOf, OwnedStyles, type ScrollHost } from './scroll-host.js'
import {
  ScrollAxis,
  ScrollBindings,
  SnapMarkers,
  mouseScrolling,
  nativeScrollSnap,
  observeSnaps,
  ProgramScroll,
} from './scroll-snap.js'

export type WebSwipeDirection = 'left' | 'right'
export interface WebSwipeToDismissOptions {
  /** Which way the row can leave. Defaults to `both`. */
  direction?: WebSwipeDirection | 'both'
  /** Fade the row as it leaves. Defaults to true. */
  fade?: boolean
  /** Called once the row has settled outside; the application removes it. */
  onDismiss?: (direction: WebSwipeDirection) => void
}
export interface WebSwipeToDismiss extends WebInteraction {
  /** `scroll-timeline` when the fade runs on the compositor, `scheduler` otherwise. */
  readonly execution: 'scroll-timeline' | 'scheduler'
  /** Where the row settled outside, or null while it rests. */
  readonly dismissed: WebSwipeDirection | null
  dismiss(direction?: WebSwipeDirection): void
  reset(): void
  remeasure(): void
}

/**
 * A swipe as an interaction description, the shape of the #630 swipe fixture: a
 * horizontal pan, a rest stop, dismiss stops one width away and a fade by distance.
 */
export function swipeDescription(
  width: number,
  direction: WebSwipeDirection | 'both',
  fade: boolean,
): MotionDocument {
  const left = direction !== 'right',
    right = direction !== 'left'
  const bindings: BindingDescription[] = [{ target: 'row', property: 'x', value: 'x' }]
  if (fade)
    bindings.push({
      target: 'row',
      property: 'opacity',
      value: 'distance',
      map: { input: [0, width], output: [1, 0], clamp: true },
    })
  const to: number | readonly [number, number] =
    left && right ? [-width, width] : left ? -width : width
  return {
    version: 1,
    interactions: {
      row: {
        inputs: { swipe: { kind: 'pan', target: 'row', axis: 'x' } },
        values: {
          x: {
            kind: 'drag',
            input: 'swipe',
            axis: 'x',
            bounds: [left ? -width : 0, right ? width : 0],
            release: {
              snap: [0],
              dismiss: { to, distance: width / 2, event: 'dismiss' },
            },
          },
          distance: {
            kind: 'program',
            inputs: ['x'],
            program: [
              { op: 'input', a: 0 },
              { op: 'abs', a: 0 },
            ],
          },
        },
        bindings,
      },
    },
  }
}

export function createSwipeToDismiss(
  row: HTMLElement,
  options: WebSwipeToDismissOptions,
  host: ScrollHost,
): WebSwipeToDismiss {
  const view = host.view
  if (
    !(row instanceof view.HTMLElement) ||
    row.ownerDocument !== host.document ||
    !row.isConnected ||
    !(row.parentElement instanceof view.HTMLElement)
  )
    throw new TypeError('Swipe to dismiss needs a mounted row inside a parent element.')
  if (!options || typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('Expected swipe options.')
  if (
    Object.keys(options).some((key) => !['direction', 'fade', 'onDismiss'].includes(key))
  )
    throw new TypeError('Unknown swipe option.')
  const direction = options.direction ?? 'both'
  if (!['left', 'right', 'both'].includes(direction))
    throw new TypeError('direction must be left, right or both.')
  if (options.onDismiss !== undefined && typeof options.onDismiss !== 'function')
    throw new TypeError('onDismiss must be a function.')
  if (!nativeScrollSnap(view))
    throw new TypeError('Swipe to dismiss needs scroll snapping and scrollend.')
  const scroller = row.parentElement
  if ([...scroller.children].some((child) => child !== row))
    throw new TypeError('The row must be the only element in its scrolling parent.')
  const axis = new ScrollAxis(scroller, 'x')
  const program = new ProgramScroll(axis, () => {
    if (!mouse?.active && !held && !ended) land()
  })
  const callback = callbackOf(host)
  const styles = new OwnedStyles(scroller),
    rowStyles = new OwnedStyles(row),
    off: (() => void)[] = []
  const rowDirection = view.getComputedStyle(scroller).direction
  let ended = false,
    held = false,
    dismissed: WebSwipeDirection | null = null,
    plan: ScrollPlan,
    markers: SnapMarkers | undefined,
    bindings: ScrollBindings | undefined
  const offsetOf = (value: number) => plan.range[1] - value
  const restOffset = () => offsetOf(0)
  const layout = () => {
    program.changed()
    const width = scroller.clientWidth
    plan = compileScrollPlan(
      swipeDescription(width, direction, options.fade !== false),
      'row',
    )
    rowStyles.set('width', `${width}px`)
    rowStyles.set('margin-left', `${plan.range[1]}px`)
    rowStyles.set('margin-right', `${-plan.range[0]}px`)
    markers ??= new SnapMarkers(axis, [])
    markers.update(plan.stops.map((stop) => offsetOf(stop.value)))
    if (plan.bindings.length) {
      bindings ??= new ScrollBindings(
        view,
        axis,
        new Map([[row, plan.bindings]]),
        host.reduced(),
      )
      bindings.update(plan.range[1], plan.range[1] - plan.range[0], host.reduced())
    }
  }
  const stopAt = (offset: number) =>
    plan.stops.find((stop) => Math.abs(offsetOf(stop.value) - offset) <= 1.5)
  const settle = (offset: number) => {
    if (ended || held) return
    const stop = stopAt(offset)
    if (!stop) return
    const next = stop.event ? (stop.value < 0 ? 'left' : 'right') : null
    if (next === dismissed) return
    dismissed = next
    if (next) callback(() => options.onDismiss?.(next))
  }
  const land = () => {
    const offsets = plan.stops.map((stop) => offsetOf(stop.value))
    const index = program.rest(offsets, host.reduced() ? 'instant' : 'smooth')
    if (index !== undefined) settle(offsets[index]!)
  }
  const to = (value: number, resume?: () => void) => {
    if (ended) return
    if (held) return resume?.()
    const offset = offsetOf(value)
    if (!program.to(offset, host.reduced() ? 'instant' : 'smooth', resume)) settle(offset)
  }
  const remeasure = () => {
    if (ended) return
    if (!row.isConnected || row.parentElement !== scroller) return dispose()
    layout()
    if (!held)
      axis.write(
        dismissed === null
          ? restOffset()
          : offsetOf(
              plan.stops.find(
                (stop) => stop.event && stop.value < 0 === (dismissed === 'left'),
              )!.value,
            ),
      )
  }
  function dispose() {
    if (ended) return
    ended = true
    program.dispose()
    mouse?.dispose()
    for (const cleanup of off.splice(0).reverse()) cleanup()
    bindings?.dispose()
    markers?.dispose()
    scroller.scrollLeft = 0
    rowStyles.restore()
    styles.restore()
  }
  let mouse: ReturnType<typeof mouseScrolling> | undefined
  const control: WebSwipeToDismiss = {
    get disposed() {
      return ended
    },
    get paused() {
      return held
    },
    get dismissed() {
      return dismissed
    },
    get execution() {
      return bindings?.execution ?? 'scroll-timeline'
    },
    dismiss(side) {
      if (side !== undefined && side !== 'left' && side !== 'right')
        throw new TypeError('dismiss takes left or right.')
      const stop =
        plan.stops.find(
          (entry) =>
            entry.event && (side === undefined || entry.value < 0 === (side === 'left')),
        ) ?? undefined
      if (!stop) throw new RangeError('This row cannot leave that way.')
      to(stop.value)
    },
    reset() {
      if (ended) return
      dismissed = null
      to(0)
    },
    remeasure,
    pause() {
      if (ended || held) return
      program.halt()
      held = true
      const offset = axis.read()
      styles.set('scroll-snap-type', 'none')
      axis.write(offset)
      styles.set('overflow-x', 'hidden')
    },
    play() {
      if (ended || !held) return
      held = false
      styles.set('overflow-x', 'auto')
      program.changed()
      const snap = () => styles.set('scroll-snap-type', 'x mandatory')
      if (stopAt(axis.read())) snap()
      else to(0, snap)
    },
    cancel() {
      if (!ended && dismissed === null) to(0)
    },
    dispose,
  }
  try {
    if (view.getComputedStyle(scroller).position === 'static')
      styles.set('position', 'relative')
    styles.set('display', 'flex')
    styles.set('direction', 'ltr')
    styles.set('overflow-x', 'auto')
    styles.set('overflow-y', 'hidden')
    styles.set('scroll-snap-type', 'x mandatory')
    styles.set('overscroll-behavior-x', 'contain')
    styles.set('scrollbar-width', 'none')
    styles.set('scroll-behavior', 'auto')
    rowStyles.set('flex', 'none')
    rowStyles.set('box-sizing', 'border-box')
    rowStyles.set('direction', rowDirection)
    layout()
    axis.write(restOffset())
    off.push(
      observeSnaps(scroller, {
        change() {
          if (!mouse?.active && !program.active) settle(axis.read())
        },
        end() {
          if (!mouse?.active && !held && program.ended()) land()
        },
      }),
    )
    mouse = mouseScrolling(row, axis, {
      accepts: (event) => !held && !inputChild(event, row),
      begin: () => styles.set('scroll-snap-type', 'none'),
      release(offset, velocity) {
        const projected = plan.range[1] - (offset + velocity * 0.2)
        let best = plan.stops[0]!
        for (const stop of plan.stops)
          if (Math.abs(stop.value - projected) < Math.abs(best.value - projected))
            best = stop
        to(best.value, () => styles.set('scroll-snap-type', 'x mandatory'))
      },
    })
    const dragStart = (event: Event) => event.preventDefault()
    row.addEventListener('dragstart', dragStart)
    off.push(() => row.removeEventListener('dragstart', dragStart))
    off.push(host.onReduced(() => layout()))
    const observer = new view.ResizeObserver(remeasure)
    observer.observe(scroller)
    off.push(() => observer.disconnect(), host.own(dispose))
    return control
  } catch (error) {
    dispose()
    throw error
  }
}
