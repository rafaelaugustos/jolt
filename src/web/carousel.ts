import type { BindingDescription, MotionDocument } from '../core/description.js'
import {
  compileScrollPlan,
  scrollProperties,
  type ScrollBinding,
  type ScrollProperty,
} from '../core/scroll-interaction.js'
import { inputChild, ownAttribute, type WebInteraction } from './interaction.js'
import { callbackOf, OwnedStyles, type ScrollHost } from './scroll-host.js'
import {
  ScrollAxis,
  ScrollBindings,
  mouseScrolling,
  nativeScrollSnap,
  observeSnaps,
  ProgramScroll,
} from './scroll-snap.js'

/** What moved the carousel: scrolling of any kind, its keys, or a call. */
export type WebCarouselCause = 'drag' | 'accessibility' | 'program'
/**
 * Values a slide takes one slide toward the start, at rest, and one slide toward the
 * end. A pair is `[away, rest]` on both sides.
 */
export type WebCarouselEffect = Partial<
  Record<ScrollProperty, readonly [number, number] | readonly [number, number, number]>
>
export interface WebCarouselOptions {
  /** Slides in order; the scroller's element children by default. */
  items?: readonly HTMLElement[]
  /** Where a resting slide sits in the scrollport. Defaults to `center`. */
  align?: 'start' | 'center' | 'end'
  /** `always` stops a fling at the next slide. Defaults to `normal`. */
  stop?: 'normal' | 'always'
  /** Transforms and opacity driven by each slide's distance from rest. */
  effect?: WebCarouselEffect
  /** Accessible name for the carousel region. */
  label?: string
  /** Arrow keys, Home and End on the focused carousel. Defaults to true. */
  keyboard?: boolean
  onChange?: (index: number, cause: WebCarouselCause) => void
}
export interface WebCarousel extends WebInteraction {
  readonly index: number
  readonly count: number
  /** `scroll-timeline` when the effect runs on the compositor, `scheduler` otherwise. */
  readonly execution: 'scroll-timeline' | 'scheduler'
  goTo(index: number, options?: { behavior?: 'smooth' | 'instant' }): void
  next(): void
  previous(): void
  remeasure(): void
}

const optionNames = ['items', 'align', 'stop', 'effect', 'label', 'keyboard', 'onChange']

/** Resting scroll offsets of each slide, measured from the inline start. */
function restOffsets(axis: ScrollAxis, items: readonly HTMLElement[], align: string) {
  const view = axis.scroller.ownerDocument.defaultView!
  const css = view.getComputedStyle(axis.scroller)
  const padStart =
    Number.parseFloat(axis.rtl ? css.scrollPaddingRight : css.scrollPaddingLeft) || 0
  const padEnd =
    Number.parseFloat(axis.rtl ? css.scrollPaddingLeft : css.scrollPaddingRight) || 0
  const port = axis.size - padStart - padEnd,
    max = axis.max
  return items.map((item) => {
    const start = axis.start(item),
      size = axis.extent(item)
    const offset =
      align === 'start'
        ? start - padStart
        : align === 'end'
          ? start + size - padStart - port
          : start + size / 2 - padStart - port / 2
    return Math.min(max, Math.max(0, offset))
  })
}

/**
 * The carousel as an interaction description: a horizontal pan dragging the track
 * between slide offsets, and each slide's effect as a mapping of that position.
 */
export function carouselDescription(
  offsets: readonly number[],
  extents: readonly number[],
  max: number,
  effect: WebCarouselEffect,
): MotionDocument {
  const distinct = [...new Set(offsets)].sort((a, b) => a - b)
  const bindings: BindingDescription[] = [{ target: 'track', property: 'x', value: 'x' }]
  offsets.forEach((offset, i) => {
    const before = distinct.filter((value) => value < offset).at(-1),
      after = distinct.find((value) => value > offset)
    const fallback = Math.max(1, extents[i] ?? 1)
    const back =
      before === undefined ? (after ?? offset + fallback) - offset : offset - before
    const ahead =
      after === undefined ? offset - (before ?? offset - fallback) : after - offset
    for (const [property, values] of Object.entries(effect) as [
      ScrollProperty,
      readonly number[],
    ][]) {
      const [start, rest, end] =
        values.length === 2 ? [values[0]!, values[1]!, values[0]!] : values
      bindings.push({
        target: `item${i}`,
        property,
        value: 'x',
        map: {
          input: [-(offset + ahead), -offset, -(offset - back)],
          output: [start!, rest!, end!],
          clamp: true,
        },
      })
    }
  })
  return {
    version: 1,
    interactions: {
      carousel: {
        inputs: { swipe: { kind: 'pan', target: 'track', axis: 'x' } },
        values: {
          x: {
            kind: 'drag',
            input: 'swipe',
            axis: 'x',
            bounds: [-Math.max(max, 1), 0],
            release: { snap: distinct.map((offset) => -offset) },
          },
        },
        bindings,
      },
    },
  }
}

export function createCarousel(
  scroller: HTMLElement,
  options: WebCarouselOptions,
  host: ScrollHost,
): WebCarousel {
  const view = host.view
  if (
    !(scroller instanceof view.HTMLElement) ||
    scroller.ownerDocument !== host.document ||
    !scroller.isConnected
  )
    throw new TypeError('A carousel needs a mounted scroll container in this document.')
  if (!options || typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('Expected carousel options.')
  if (Object.keys(options).some((key) => !optionNames.includes(key)))
    throw new TypeError('Unknown carousel option.')
  if (!nativeScrollSnap(view))
    throw new TypeError('Carousels need scroll snapping and scrollend.')
  const align = options.align ?? 'center',
    stop = options.stop ?? 'normal'
  if (!['start', 'center', 'end'].includes(align))
    throw new TypeError('align must be start, center or end.')
  if (!['normal', 'always'].includes(stop))
    throw new TypeError('stop must be normal or always.')
  if (options.onChange !== undefined && typeof options.onChange !== 'function')
    throw new TypeError('onChange must be a function.')
  if (options.label !== undefined && typeof options.label !== 'string')
    throw new TypeError('label must be a string.')
  const effect = options.effect ?? {}
  if (!effect || typeof effect !== 'object' || Array.isArray(effect))
    throw new TypeError('effect must map properties to values.')
  for (const [property, values] of Object.entries(effect))
    if (
      !(scrollProperties as readonly string[]).includes(property) ||
      !Array.isArray(values) ||
      (values.length !== 2 && values.length !== 3) ||
      values.some((value) => typeof value !== 'number' || !Number.isFinite(value))
    )
      throw new TypeError(
        'Carousel effects take two or three numbers for opacity, x, y, scale or rotate.',
      )
  const items = [
    ...(options.items ??
      [...scroller.children].filter(
        (child): child is HTMLElement => child instanceof view.HTMLElement,
      )),
  ]
  if (
    !items.length ||
    new Set(items).size !== items.length ||
    items.some(
      (item) =>
        !(item instanceof view.HTMLElement) ||
        !scroller.contains(item) ||
        item === scroller,
    )
  )
    throw new TypeError('Carousel slides must be distinct elements inside the scroller.')
  const axis = new ScrollAxis(scroller, 'x')
  const program = new ProgramScroll(axis, () => {
    if (!held && !ended) settle()
  })
  const callback = callbackOf(host)
  const styles = new OwnedStyles(scroller),
    slideStyles = items.map((item) => new OwnedStyles(item)),
    attributes: (() => void)[] = [],
    off: (() => void)[] = []
  let ended = false,
    held = false,
    index = 0,
    offsets: number[] = [],
    bindings: ScrollBindings | undefined
  const measure = () => {
    program.changed()
    offsets = restOffsets(axis, items, align)
    const plan = compileScrollPlan(
      carouselDescription(
        offsets,
        items.map((item) => axis.extent(item)),
        axis.max,
        effect,
      ),
      'carousel',
    )
    const targets = new Map<HTMLElement, ScrollBinding[]>()
    for (const binding of plan.bindings) {
      const item = items[Number(binding.target.slice(4))]!
      targets.set(item, [...(targets.get(item) ?? []), binding])
    }
    if (targets.size) {
      bindings ??= new ScrollBindings(view, axis, targets, host.reduced())
      bindings.update(plan.range[1], plan.range[1] - plan.range[0], host.reduced())
    }
  }
  const settle = () => {
    const next = program.rest(offsets, host.reduced() ? 'instant' : 'smooth')
    if (next !== undefined) select(next, 'drag')
  }
  const nearest = (offset: number) => {
    let best = 0
    offsets.forEach((value, i) => {
      if (Math.abs(value - offset) < Math.abs(offsets[best]! - offset)) best = i
    })
    return best
  }
  const select = (next: number, cause: WebCarouselCause) => {
    if (next === index) return
    index = next
    callback(() => options.onChange?.(next, cause))
  }
  const goTo = (
    next: number,
    cause: WebCarouselCause,
    behavior?: 'smooth' | 'instant',
    resume?: () => void,
  ) => {
    if (ended) return
    if (!Number.isInteger(next) || next < 0 || next >= items.length)
      throw new RangeError('Carousel index out of range.')
    select(next, cause)
    if (held) return resume?.()
    program.to(
      offsets[next]!,
      host.reduced() ? 'instant' : (behavior ?? 'smooth'),
      resume,
    )
  }
  const remeasure = () => {
    if (ended) return
    if (!scroller.isConnected) return dispose()
    measure()
    if (!held) axis.write(offsets[index]!)
  }
  function dispose() {
    if (ended) return
    ended = true
    program.dispose()
    mouse.dispose()
    for (const cleanup of off.splice(0).reverse()) cleanup()
    bindings?.dispose()
    for (const restore of attributes.splice(0).reverse()) restore()
    for (const style of slideStyles) style.restore()
    styles.restore()
  }
  styles.set('overflow-x', 'auto')
  styles.set('overflow-y', 'hidden')
  styles.set('scroll-snap-type', 'x mandatory')
  styles.set('overscroll-behavior-x', 'contain')
  styles.set('scrollbar-width', 'none')
  styles.set('scroll-behavior', 'auto')
  styles.set('user-select', 'none')
  slideStyles.forEach((style) => {
    style.set('scroll-snap-align', align)
    style.set('scroll-snap-stop', stop)
  })
  if (options.keyboard !== false && !scroller.hasAttribute('tabindex'))
    attributes.push(ownAttribute(scroller, 'tabindex', '0'))
  attributes.push(ownAttribute(scroller, 'aria-roledescription', 'carousel'))
  if (options.label !== undefined)
    attributes.push(ownAttribute(scroller, 'aria-label', options.label))
  const mouse = mouseScrolling(scroller, axis, {
    accepts: (event) => !held && !inputChild(event, scroller),
    begin: () => styles.set('scroll-snap-type', 'none'),
    release(offset, velocity) {
      goTo(nearest(offset + velocity * 0.2), 'drag', undefined, () =>
        styles.set('scroll-snap-type', 'x mandatory'),
      )
    },
  })
  const control: WebCarousel = {
    get disposed() {
      return ended
    },
    get paused() {
      return held
    },
    get index() {
      return index
    },
    get count() {
      return items.length
    },
    get execution() {
      return bindings?.execution ?? 'scroll-timeline'
    },
    goTo: (next, config) => {
      if (
        config !== undefined &&
        (typeof config !== 'object' ||
          Object.keys(config).some((key) => key !== 'behavior') ||
          (config.behavior !== undefined &&
            !['smooth', 'instant'].includes(config.behavior)))
      )
        throw new TypeError('goTo takes { behavior: "smooth" | "instant" }.')
      goTo(next, 'program', config?.behavior)
    },
    next: () => goTo(Math.min(items.length - 1, index + 1), 'program'),
    previous: () => goTo(Math.max(0, index - 1), 'program'),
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
      program.to(offsets[index]!, host.reduced() ? 'instant' : 'smooth', () =>
        styles.set('scroll-snap-type', 'x mandatory'),
      )
    },
    cancel() {
      if (!ended) goTo(index, 'program')
    },
    dispose,
  }
  try {
    measure()
    index = nearest(axis.read())
    off.push(
      observeSnaps(scroller, {
        change(target) {
          const next = items.indexOf(target as HTMLElement)
          if (next >= 0 && !held && !mouse.active && !program.active) select(next, 'drag')
        },
        end() {
          if (!held && !mouse.active && program.ended()) settle()
        },
      }),
    )
    if (options.keyboard !== false) {
      const key = (event: KeyboardEvent) => {
        if (held || event.defaultPrevented || event.target !== scroller) return
        const forward = axis.rtl ? 'ArrowLeft' : 'ArrowRight',
          back = axis.rtl ? 'ArrowRight' : 'ArrowLeft'
        if (event.key === forward)
          goTo(Math.min(items.length - 1, index + 1), 'accessibility')
        else if (event.key === back) goTo(Math.max(0, index - 1), 'accessibility')
        else if (event.key === 'Home') goTo(0, 'accessibility')
        else if (event.key === 'End') goTo(items.length - 1, 'accessibility')
        else return
        event.preventDefault()
      }
      scroller.addEventListener('keydown', key)
      off.push(() => scroller.removeEventListener('keydown', key))
    }
    const dragStart = (event: Event) => event.preventDefault()
    scroller.addEventListener('dragstart', dragStart)
    off.push(() => scroller.removeEventListener('dragstart', dragStart))
    off.push(host.onReduced(() => measure()))
    const observer = new view.ResizeObserver(remeasure)
    observer.observe(scroller)
    for (const item of items) observer.observe(item)
    off.push(() => observer.disconnect(), host.own(dispose))
    return control
  } catch (error) {
    dispose()
    throw error
  }
}
