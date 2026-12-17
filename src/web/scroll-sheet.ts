import type { MotionDocument } from '../core/description.js'
import { registerGestureEndpoints } from '../core/gesture-relations.js'
import type { ScrollPlan } from '../core/scroll-interaction.js'
import {
  canDragDismiss,
  releaseStop,
  sheetGeometry,
  type SheetChangeCause,
  type SheetGeometry,
  type SheetSnap,
} from '../core/sheet-geometry.js'
import type { WebBottomSheet, WebBottomSheetOptions } from './bottom-sheet.js'
import { EffectStyles, effectOwnership } from './effect.js'
import { inputChild, ownAttribute } from './interaction.js'
import { createKeyboardSubscription } from './keyboard.js'
import type { ScrollSheetHost } from './platform-host.js'
import {
  ScrollAxis,
  ScrollBindings,
  SnapMarkers,
  mouseScrolling,
  nativeScrollSnap,
  observeSnaps,
  ProgramScroll,
  scrollTimelines,
  type ScrollRealm,
} from './scroll-snap.js'
import { sheetCommands, sheetValueText, type sheetSetup } from './sheet-setup.js'

/**
 * Touch WebKit starts no touch scroll in a scroller that ignores pointer events, even from
 * a child that takes them. A sheet without a backdrop keeps its host that way so the page
 * stays usable around the panel, so its panel could not be dragged there.
 */
function touchWebKit(view: ScrollRealm) {
  return 'ongesturestart' in view && view.navigator.maxTouchPoints > 0
}

/** Native scrolling replaces the gestures only where nothing else lives in the host. */
export function scrollSheetAvailable(
  panel: HTMLElement,
  options: WebBottomSheetOptions,
  view: ScrollRealm,
) {
  return (
    nativeScrollSnap(view) &&
    scrollTimelines(view) &&
    (options.backdrop !== undefined || !touchWebKit(view)) &&
    [...options.host.children].every(
      (child) => child === panel || child === options.backdrop,
    )
  )
}

/**
 * The sheet as an interaction description (#630): a vertical pan that drags the panel
 * between its stops, the closed position as one more stop when the sheet can close, and
 * the backdrop fading with the visible height.
 */
export function sheetDescription(
  geometry: SheetGeometry,
  opacity: number,
  dismissible: boolean,
): MotionDocument {
  const largest = geometry.maxHeight
  return {
    version: 1,
    interactions: {
      sheet: {
        inputs: { drag: { kind: 'pan', target: 'panel', handle: 'handle', axis: 'y' } },
        values: {
          y: {
            kind: 'drag',
            input: 'drag',
            axis: 'y',
            initial: geometry.closedY,
            bounds: [geometry.height - largest, geometry.closedY],
            release: {
              snap: [
                ...geometry.stops.map((stop) => stop.y),
                ...(dismissible ? [geometry.closedY] : []),
              ],
            },
          },
        },
        bindings: [
          { target: 'panel', property: 'y', value: 'y' },
          {
            target: 'backdrop',
            property: 'opacity',
            value: 'y',
            map: {
              input: [geometry.height - largest, geometry.height],
              output: [opacity, 0],
              clamp: true,
            },
          },
        ],
        events: {
          dismissed: { value: 'y', crosses: geometry.closedY - 0.5, direction: 'up' },
        },
      },
    },
  }
}

/**
 * Specialize the fixed sheet description. Its only derived channel is a
 * clamped, linear opacity. Avoid interpreting a general graph and sampling
 * it at 65 positions on every resize. See the equivalence test.
 */
export function sheetScrollPlan(
  geometry: SheetGeometry,
  opacity: number,
  dismissible: boolean,
): Pick<ScrollPlan, 'range' | 'stops' | 'bindings'> {
  const { height, closedY, maxHeight } = geometry
  const top = height - maxHeight
  const stops = geometry.stops
    .map((stop) => ({ value: stop.y }))
    .sort((a, b) => a.value - b.value)
  if (dismissible) stops.push({ value: closedY })
  const curve: [number, number][] = [
    [top, opacity],
    [height, 0],
  ]
  if (closedY > height) curve.push([closedY, 0])
  return {
    range: [top, closedY],
    stops,
    bindings: [{ target: 'backdrop', property: 'opacity', curve }],
  }
}

export function createScrollSheet(
  panel: HTMLElement,
  options: WebBottomSheetOptions,
  host: ScrollSheetHost,
  setup: ReturnType<typeof sheetSetup>,
): WebBottomSheet {
  const { view, snaps, opacity, safeTop, safeBottom, labels } = setup
  if (!nativeScrollSnap(view))
    throw new TypeError('Scroll execution needs scroll snapping and scrollend.')
  if (
    ![...options.host.children].every(
      (child) => child === panel || child === options.backdrop,
    )
  )
    throw new TypeError(
      'Scroll execution scrolls the host; give it only the panel and backdrop.',
    )
  const dismissible = options.dismissible !== false
  let dragCloses = dismissible
  const scroller = options.host
  const hostStyles = new EffectStyles(scroller),
    styles = new EffectStyles(panel),
    backdropStyles = options.backdrop ? new EffectStyles(options.backdrop) : undefined,
    attributes = new Map<string, () => void>(),
    off: (() => void)[] = []
  const axis = new ScrollAxis(scroller, 'y')
  const program = new ProgramScroll(axis, () => {
    if (!mouse?.active && !held) land()
  })
  const shown = () => scroller.getClientRects().length > 0
  let ended = false,
    held = false,
    boxed = shown(),
    entering = false,
    frame = 0,
    point: SheetSnap | null = null,
    wasOpen = false,
    closeCause: SheetChangeCause = 'program',
    focus: HTMLElement | undefined,
    markers: SnapMarkers | undefined,
    bindings: ScrollBindings | undefined,
    offsets: { point: SheetSnap | null; offset: number }[] = [],
    wheel: { origin: number; travel: number; time: number; last: number } | undefined
  const keyboard = createKeyboardSubscription(() => {
    if (markers) remeasure()
  }, host)
  let size = ''
  const natural = () => options.content?.scrollHeight ?? panel.scrollHeight
  /**
   * The content at its own size, not at the height the panel last took from it. The
   * minimum height keeps the scroll range while it does, and the body its position.
   */
  const unbounded = () => {
    const body = options.scrollView,
      offset = body?.scrollTop ?? 0
    panel.style.setProperty('height', 'auto')
    const height = natural()
    panel.style.setProperty('height', size)
    if (body && body.scrollTop !== offset)
      body.scrollTo({ top: offset, behavior: 'instant' })
    return height
  }
  /** A content stop held at the full height already has its size. */
  const measure = () => {
    const rect = scroller.getBoundingClientRect(),
      covered = options.keyboard === 'none' ? 0 : keyboard.snapshot().height
    const at = (content: number) =>
      sheetGeometry(
        snaps,
        scroller.clientHeight,
        rect.bottom,
        view.innerHeight,
        covered,
        safeTop,
        safeBottom,
        content,
      )
    const held = natural(),
      next = at(held)
    return !size || !snaps.includes('content') || held >= next.height - 1
      ? next
      : at(unbounded())
  }
  let geometry = measure()
  const offsetOf = (next: SheetSnap | null) =>
    next === null
      ? 0
      : geometry.closedY - geometry.stops.find((stop) => stop.point === next)!.y
  /** A hidden host has no scroll offset; the sheet rests where its calls left it. */
  const visible = () =>
    Math.max(
      0,
      Math.min(
        geometry.height,
        (boxed ? axis.read() : entering ? 0 : offsetOf(point)) -
          (geometry.closedY - geometry.height),
      ),
    )
  const later = () =>
    (frame ||= view.requestAnimationFrame(() => {
      frame = 0
      remeasure()
    }))
  const attr = (name: string, value: string) => {
    attributes.get(name)?.()
    attributes.set(name, ownAttribute(options.handle, name, value))
  }
  const callback = (fn: () => void) => {
    try {
      fn()
    } catch (error) {
      host.error(error)
    }
  }
  const spoken = sheetValueText(labels, host.error)
  const display = (height = visible()) => {
    if (ended) return
    if (backdropStyles) {
      backdropStyles.set('pointer-events', point === null ? 'none' : 'auto')
      hostStyles.set('pointer-events', point === null ? 'none' : 'auto')
    }
    attr('aria-valuenow', String(Math.round(height)))
    const text = spoken.text(point)
    if (text === undefined) {
      attributes.get('aria-valuetext')?.()
      attributes.delete('aria-valuetext')
    } else attr('aria-valuetext', text)
  }
  let plan: ReturnType<typeof sheetScrollPlan>
  const backdrop = new Map<HTMLElement, ScrollPlan['bindings']>()
  /**
   * One marker per stop of the plan, at `closedY - y`. A sheet that cannot close keeps
   * its closed position only until it first opens.
   */
  const place = () => {
    program.changed()
    offsets = plan.stops.map((stop) => ({
      point:
        stop.value >= geometry.closedY
          ? null
          : (
              geometry.stops.find(
                (entry) => entry.point === point && entry.y === stop.value,
              ) ?? geometry.stops.find((entry) => entry.y === stop.value)!
            ).point,
      offset: plan.range[1] - stop.value,
    }))
    // The last plan stop is closed. Exclude it from native snapping too,
    // so a fast touch fling cannot briefly select it before scrollend.
    if (!dragCloses && point !== null && dismissible) offsets.pop()
    if (!dismissible && point === null) offsets.unshift({ point: null, offset: 0 })
    markers?.update(offsets.map((entry) => entry.offset))
  }
  const prepareDrag = () => {
    if (options.dragDismiss !== 'lowest' || !dismissible) return
    const allow = point === null || canDragDismiss(geometry, point, options)
    if (allow === dragCloses) return
    dragCloses = allow
    place()
  }
  const layout = () => {
    plan = sheetScrollPlan(geometry, opacity, dismissible)
    const travel = geometry.closedY - geometry.height
    const largest = geometry.maxHeight
    styles.set('top', `${geometry.top + geometry.closedY}px`)
    // A host without a box leaves the panel unsized, so content measures in full once it appears.
    const fixed = scroller.getClientRects().length ? `${largest + travel}px` : ''
    styles.set('min-height', fixed)
    styles.set('height', fixed)
    size = panel.style.getPropertyValue('height')
    if (backdropStyles) {
      backdropStyles.set('height', `${scroller.clientHeight}px`)
      backdropStyles.set('margin-bottom', `${-scroller.clientHeight}px`)
    }
    place()
    if (options.backdrop) {
      backdrop.set(options.backdrop, plan.bindings)
      if (!bindings) bindings = new ScrollBindings(view, axis, backdrop, host.reduced())
      bindings.update(plan.range[1], plan.range[1] - plan.range[0], host.reduced())
    }
    attr('aria-valuemax', String(Math.round(geometry.height)))
  }
  const settled = () => {
    if (ended || held) return
    display()
    if (point === null) {
      hostStyles.set('overflow-y', 'hidden')
      styles.set('visibility', 'hidden')
      if (wasOpen) {
        wasOpen = false
        if (focus?.isConnected && panel.contains(host.document.activeElement))
          focus.focus({ preventScroll: true })
        callback(() => options.onDismiss?.(closeCause))
      }
    } else if (!dismissible && offsets[0]?.point === null) place()
    else prepareDrag()
  }
  const select = (next: SheetSnap | null, cause: SheetChangeCause) => {
    if (next !== null && point === null) {
      focus =
        options.returnFocus ??
        (host.document.activeElement instanceof view.HTMLElement
          ? host.document.activeElement
          : undefined)
      wasOpen = true
      styles.set('visibility', 'visible')
      hostStyles.set('overflow-y', 'auto')
      program.changed()
    }
    const changed = point !== next
    if (next === null && point !== null) closeCause = cause
    point = next
    // Programmatic closes need their own marker. A drag keeps its decision
    // through momentum until it settles.
    if (cause !== 'drag') prepareDrag()
    if (changed) callback(() => options.onChange?.(next, cause))
  }
  /**
   * Without a box, as in a closed dialog, the host cannot scroll: calls take effect at
   * once, and an opening sheet enters once the host appears.
   */
  const move = (
    next: SheetSnap | null,
    cause: SheetChangeCause,
    immediate = false,
    resume?: () => void,
  ) => {
    if (ended) return
    const opening = next !== null && (point === null || entering)
    if (shown() !== boxed) remeasure()
    if (ended) return
    if (next !== null && !geometry.stops.some((stop) => stop.point === next))
      throw new RangeError('Unknown sheet snap point.')
    select(next, cause)
    endWheel()
    const offset = offsetOf(next)
    if (!boxed) entering = opening
    display(
      !boxed
        ? visible()
        : next === null
          ? 0
          : geometry.height - (geometry.closedY - offset),
    )
    if (held) return resume?.()
    if (!boxed) {
      resume?.()
      return settled()
    }
    const instant = immediate || host.reduced()
    if (!program.to(offset, instant ? 'instant' : 'smooth', resume, opening)) settled()
  }
  /**
   * The stop nearest to where a recent wheel took the sheet, as a drag released without
   * velocity. Some engines snap a wheel to the next stop in its direction instead.
   */
  const wheelStop = () => {
    if (!wheel || view.performance.now() - wheel.time > 2000) return
    const intended = Math.min(axis.max, Math.max(0, wheel.origin + wheel.travel))
    let best: (typeof offsets)[number] | undefined
    for (const entry of offsets)
      if (
        (entry.point !== null || dragCloses) &&
        (!best || Math.abs(entry.offset - intended) < Math.abs(best.offset - intended))
      )
        best = entry
    return best && { intended, stop: best }
  }
  function endWheel() {
    if (!wheel) return
    wheel = undefined
    scroller.removeEventListener('scroll', follow)
  }
  /** Settles a wheel on its own stop when the browser chose another one. */
  const redirect = () => {
    const target = wheelStop()
    endWheel()
    if (!target || Math.abs(target.stop.offset - axis.read()) <= 1.5) return false
    move(target.stop.point, 'drag')
    return true
  }
  /** Takes over as soon as the browser carries a finished wheel away from its stop. */
  function follow() {
    if (!wheel || held || program.active || mouse?.active) return
    const now = axis.read(),
      last = wheel.last
    wheel.last = now
    if (view.performance.now() - wheel.time < 50) return
    const target = wheelStop()
    if (!target) return
    const away = Math.abs(now - target.stop.offset)
    if (
      away > Math.abs(target.intended - target.stop.offset) + 2 &&
      away > Math.abs(last - target.stop.offset)
    )
      redirect()
  }
  const land = () => {
    if (redirect()) return
    const index = program.rest(
      offsets.map((entry) => entry.offset),
      host.reduced() ? 'instant' : 'smooth',
    )
    if (index !== undefined) arrive(offsets[index]!.point)
  }
  /** The browser settled somewhere: adopt the stop it snapped to, if any. */
  const arrive = (next: SheetSnap | null | undefined) => {
    if (ended || held || next === undefined) return
    if (next === null && point !== null && !dragCloses) return move(point, 'program')
    if (next !== point) select(next, 'drag')
    settled()
  }
  function remeasure() {
    if (ended) return
    if (
      !panel.isConnected ||
      !scroller.isConnected ||
      panel.parentElement !== scroller ||
      !styles.owns() ||
      !hostStyles.owns()
    ) {
      dispose()
      return
    }
    if (!shown()) {
      if (boxed) {
        boxed = false
        endWheel()
        program.finish()
        settled()
        later()
      }
      return
    }
    /**
     * The browser restores or re-snaps the offset of a host that appears, so the sheet
     * writes its own before the first frame and enters from there.
     */
    const appeared = !boxed
    boxed = true
    const next = measure()
    const changed = appeared || JSON.stringify(next) !== JSON.stringify(geometry)
    const before = offsetOf(point)
    geometry = next
    spoken.reset()
    if (changed) {
      layout()
      const offset = offsetOf(point)
      if (appeared) {
        const enter = entering
        entering = false
        axis.write(enter ? 0 : offset)
        if (
          enter &&
          !held &&
          !program.to(offset, host.reduced() ? 'instant' : 'smooth', undefined, true)
        )
          settled()
      } else if (mouse?.active) mouse.shift(offset - before)
      else if (!held && !program.retarget(offset)) axis.write(offset)
    }
    display()
  }
  function dispose() {
    if (ended) return
    ended = true
    endWheel()
    program.dispose()
    keyboard.dispose()
    mouse?.dispose()
    for (const cleanup of off.splice(0).reverse()) cleanup()
    bindings?.dispose()
    markers?.dispose()
    scroller.scrollTop = 0
    styles.restore()
    hostStyles.restore()
    backdropStyles?.restore()
    for (const restore of attributes.values()) restore()
  }
  const commands = sheetCommands(
    () => geometry,
    () => control.visibleHeight,
    move,
    dismissible,
  )
  const control: WebBottomSheet = {
    execution: 'scroll',
    get disposed() {
      return ended
    },
    get paused() {
      return held
    },
    get isOpen() {
      return point !== null
    },
    get snapPoint() {
      return point
    },
    get visibleHeight() {
      return ended ? 0 : visible()
    },
    open(next = commands.first()) {
      move(next, 'program')
    },
    snapTo: (next) => move(next, 'program'),
    expand: () => commands.step(true, 'program'),
    collapse: () => commands.step(false, 'program'),
    dismiss: () => commands.dismiss('program'),
    remeasure,
    pause() {
      if (ended || held) return
      endWheel()
      program.halt()
      held = true
      keyboard.pause()
      const offset = axis.read()
      hostStyles.set('scroll-snap-type', 'none')
      axis.write(offset)
      hostStyles.set('overflow-y', 'hidden')
    },
    play() {
      if (ended || !held) return
      held = false
      keyboard.play()
      hostStyles.set('overflow-y', point === null && !wasOpen ? 'hidden' : 'auto')
      program.changed()
      move(point, 'program', false, () =>
        hostStyles.set('scroll-snap-type', 'y mandatory'),
      )
    },
    cancel() {
      if (!ended) move(point, 'program')
    },
    dispose,
  }
  let mouse: ReturnType<typeof mouseScrolling> | undefined
  try {
    off.push(effectOwnership(panel, 'sheet', host, dispose))
    hostStyles.set('overflow-x', 'hidden')
    hostStyles.set('overflow-y', 'hidden')
    hostStyles.set('scroll-snap-type', 'y mandatory')
    hostStyles.set('overscroll-behavior', 'none')
    hostStyles.set('scrollbar-width', 'none')
    hostStyles.set('scroll-behavior', 'auto')
    hostStyles.set('pointer-events', 'none')
    styles.set('position', 'absolute')
    styles.set('left', '0px')
    styles.set('right', '0px')
    styles.set('margin', '0px')
    styles.set('box-sizing', 'border-box')
    styles.set('visibility', 'hidden')
    styles.set('pointer-events', 'auto')
    styles.set('user-select', 'none')
    if (backdropStyles) {
      backdropStyles.set('position', 'sticky')
      backdropStyles.set('display', 'block')
      backdropStyles.set('top', '0px')
      backdropStyles.set('bottom', 'auto')
      backdropStyles.set('left', 'auto')
      backdropStyles.set('right', 'auto')
      backdropStyles.set('margin-top', '0px')
      backdropStyles.set('touch-action', 'none')
      backdropStyles.set('pointer-events', 'none')
      backdropStyles.set('opacity', '0')
    }
    scroller.scrollTop = 0
    markers = new SnapMarkers(axis, [])
    attr('role', 'slider')
    attr('tabindex', '0')
    attr('aria-orientation', 'vertical')
    attr('aria-valuemin', '0')
    attr('aria-label', setup.label)
    layout()
    off.push(
      observeSnaps(scroller, {
        change: (target) => {
          // A host shown again in the task that hid it reports the offset the browser restored.
          if (!boxed) remeasure()
          const index = markers!.indexOf(target)
          if (
            index >= 0 &&
            !mouse?.active &&
            !program.active &&
            Math.abs(offsets[index]!.offset - axis.read()) <= 1.5 &&
            !redirect()
          )
            arrive(offsets[index]!.point)
        },
        end: () => {
          if (!boxed) remeasure()
          if (!mouse?.active && !held && program.ended()) land()
        },
      }),
    )
    mouse = mouseScrolling(panel, axis, {
      accepts: (event) => !held && point !== null && !inputChild(event, panel),
      begin: () => hostStyles.set('scroll-snap-type', 'none'),
      measure: remeasure,
      release: (offset, velocity) => {
        const next =
          releaseStop(geometry, geometry.closedY - offset, -velocity, dragCloses)
            ?.point ?? null
        move(next, 'drag', false, () => hostStyles.set('scroll-snap-type', 'y mandatory'))
      },
    })
    const key = (event: KeyboardEvent) => {
      if (!held) commands.key(event)
    }
    options.handle.addEventListener('keydown', key)
    off.push(() => options.handle.removeEventListener('keydown', key))
    const click = () => {
      if (!held) commands.dismiss('backdrop')
    }
    options.backdrop?.addEventListener('click', click)
    off.push(() => options.backdrop?.removeEventListener('click', click))
    const scrollsInside = (event: WheelEvent) => {
      for (const node of event.composedPath()) {
        if (node === panel || node === scroller) return false
        if (
          node instanceof view.Element &&
          node.scrollHeight > node.clientHeight &&
          (event.deltaY < 0
            ? node.scrollTop > 0
            : node.scrollTop + node.clientHeight < node.scrollHeight - 1) &&
          /^(auto|scroll)$/.test(view.getComputedStyle(node).overflowY)
        )
          return true
      }
      return false
    }
    const wheeled = (event: WheelEvent) => {
      if (held || point === null || mouse?.active || !event.deltaY) return
      if (scrollsInside(event)) return
      if (!wheel || event.timeStamp - wheel.time > 300) {
        prepareDrag()
        const origin = program.active ? axis.read() : offsetOf(point)
        if (!wheel) scroller.addEventListener('scroll', follow, { passive: true })
        wheel = { origin, travel: 0, time: 0, last: axis.read() }
      }
      wheel.travel +=
        event.deltaY *
        (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? axis.size : 1)
      wheel.time = event.timeStamp
    }
    const down = (event: PointerEvent) => {
      endWheel()
      if (!held && event.isPrimary) prepareDrag()
    }
    scroller.addEventListener('wheel', wheeled, { passive: true })
    scroller.addEventListener('pointerdown', down, { passive: true })
    scroller.addEventListener('keydown', endWheel, { passive: true })
    off.push(() => {
      scroller.removeEventListener('wheel', wheeled)
      scroller.removeEventListener('pointerdown', down)
      scroller.removeEventListener('keydown', endWheel)
    })
    // WebKit can start a native drag on the sibling backdrop during a
    // second pull, taking the pointerup away from the panel.
    const dragStart = (event: Event) => {
      if (mouse?.active || panel.contains(event.target as Node)) event.preventDefault()
    }
    scroller.addEventListener('dragstart', dragStart)
    off.push(() => scroller.removeEventListener('dragstart', dragStart))
    off.push(
      host.onReduced(() => {
        if (bindings) layout()
      }),
    )
    /**
     * The panel's new height can resize the content again, inside the observation that
     * reported it, so a content change remeasures on the next frame.
     */
    const observer = new view.ResizeObserver((entries) => {
      if (entries.some((entry) => entry.target === scroller)) remeasure()
      else later()
    })
    observer.observe(scroller)
    if (options.content) observer.observe(options.content)
    off.push(
      () => {
        observer.disconnect()
        view.cancelAnimationFrame(frame)
      },
      host.register(panel, control, () => {
        if (!styles.owns() || !hostStyles.owns() || !panel.isConnected) dispose()
      }),
      registerGestureEndpoints(control, () => {
        throw new TypeError(
          "A sheet on native scrolling has no recognizer to relate; create it with execution: 'gestures'.",
        )
      }),
    )
    display(0)
    return control
  } catch (error) {
    dispose()
    throw error
  }
}
