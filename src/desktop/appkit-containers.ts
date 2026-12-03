import { headerGeometry, resizedOffset } from '../core/scroll-header.js'
import { consumeScroll, constrain } from '../core/gesture-math.js'
import {
  sheetGeometry,
  validateSnaps,
  releaseStop,
  type SheetSnap,
  type SheetChangeCause,
} from '../core/sheet-geometry.js'
import { scrollSource } from './appkit-region.js'
import { pan } from './appkit-gestures.js'
import { parameter } from './appkit-layout.js'
import type { DesktopMotion, DesktopAnimation } from './finite.js'
const api = globalThis as any

/** AppKit's clip view uses document coordinates, with y increasing downward
 * only for flipped documents. Expose offsets from the top in both cases. */
function verticalScroll(scroll: any) {
  const source = scrollSource(scroll)
  const max = () =>
    Math.max(
      0,
      scroll.documentView.bounds.size.height - scroll.contentView.bounds.size.height,
    )
  function set(offset: number) {
    const clip = scroll.contentView,
      document = scroll.documentView
    const y = constrain(offset, 0, max())
    clip.scrollToPoint({
      x: clip.bounds.origin.x,
      y: document.bounds.origin.y + (document.flipped ? y : max() - y),
    })
    scroll.reflectScrolledClipView(clip)
  }
  return { source, max, set, get: () => source.viewport().y }
}

type HeaderOptions = {
  expanded: number
  minimum: number
  section?: number
  rowHeight?: number
  parallax?: number
  title?: DesktopMotion
  toolbar?: DesktopMotion
}
export function scrollHeader(scroll: any, header: any, options: HeaderOptions) {
  const port = verticalScroll(scroll)
  const geometry = (o: HeaderOptions) =>
    headerGeometry(
      o.expanded,
      o.minimum,
      o.section ?? 0,
      o.rowHeight ?? 1,
      o.parallax ?? 0,
    )
  let g = geometry(options),
    disposed = false
  function render() {
    if (disposed) return
    const offset = port.get(),
      t = constrain(offset / g.range, 0, 1)
    const box = header.frame,
      height = g.expanded - t * g.range
    const top = box.origin.y + box.size.height
    header.frame = {
      origin: {
        x: box.origin.x,
        y: header.superview?.flipped ? box.origin.y : top - height,
      },
      size: { width: box.size.width, height },
    }
    options.title?.animate(
      {
        y: options.title.reducedMotion ? 0 : -t * g.parallax,
        opacity: 1 - constrain(t / g.titleFade[1], 0, 1),
      },
      { reducedMotion: true },
    )
    options.toolbar?.animate(
      {
        opacity: constrain(
          (t - g.toolbarFade[0]) / (g.toolbarFade[1] - g.toolbarFade[0]),
          0,
          1,
        ),
      },
      { reducedMotion: true },
    )
  }
  const off = port.source.subscribe(render)
  let start = 0
  const offPan = pan(header, (e) => {
    if (e.phase === 'begin') start = port.get()
    const down = header.superview?.flipped ? e.y : -e.y
    if (e.phase !== 'cancel') port.set(start - down)
  })
  render()
  return {
    get progress() {
      return constrain(port.get() / g.range, 0, 1)
    },
    scrollToTop() {
      if (!disposed) port.set(0)
    },
    remeasure(next: HeaderOptions) {
      const previous = g,
        offset = port.get()
      g = geometry(next)
      options = next
      port.set(resizedOffset(offset, previous, g))
      render()
    },
    dispose() {
      disposed = true
      offPan()
      off()
    },
  }
}

export function bottomSheet(
  owner: DesktopMotion,
  options: {
    handle: object
    backdrop?: object
    scrollView?: object
    snaps: readonly SheetSnap[]
    initial?: SheetSnap
    dismissible?: boolean
    onChange?: (snap: SheetSnap | null, cause: SheetChangeCause) => void
  },
) {
  validateSnaps(options.snaps)
  const view = owner.target as any,
    handle = options.handle as any
  const port = options.scrollView ? verticalScroll(options.scrollView) : undefined
  const geometry = () => {
    const h = view.superview.bounds.size.height
    return sheetGeometry(options.snaps, h, h, h, 0, 0, 0, view.bounds.size.height, false)
  }
  const sign = () => (view.superview?.flipped ? 1 : -1)
  const initialY = view.frame.origin.y
  let selected: SheetSnap | null = options.initial ?? options.snaps[0]!,
    animation: ReturnType<typeof parameter> | undefined,
    disposed = false
  // Move the native frame so controls and the visible backdrop stay hit-testable.
  const getY = () => sign() * (view.frame.origin.y - initialY)
  const setY = (offset: number) =>
    view.setFrameOrigin({ x: view.frame.origin.x, y: initialY + sign() * offset })
  function snap(point: SheetSnap | null, cause: SheetChangeCause = 'program', speed = 0) {
    if (disposed) throw new Error('Sheet was disposed.')
    const g = geometry(),
      stop = g.stops.find((s) => s.point === point)
    if (point !== null && !stop) throw new RangeError('Unknown snap point.')
    if (point === null && options.dismissible === false) return
    selected = point
    animation?.stop()
    animation = parameter(
      view,
      getY(),
      stop?.y ?? g.closedY,
      setY,
      owner.reducedMotion
        ? { duration: 0 }
        : { type: 'spring', duration: 460, bounce: 0, velocity: speed },
    )
    options.onChange?.(point, cause)
    return animation
  }
  let previous = 0
  const gesture = (surface: object) =>
    pan(surface, (e) => {
      if (e.phase === 'begin') {
        animation?.stop()
        previous = 0
      }
      const g = geometry(),
        delta = (e.y - previous) * sign()
      previous = e.y
      if (e.phase === 'cancel') {
        snap(selected, 'drag')
        return
      }
      const min = Math.min(...g.stops.map((s) => s.y)),
        max =
          options.dismissible === false ? Math.max(...g.stops.map((s) => s.y)) : g.closedY
      const consumed = consumeScroll(
        delta,
        getY(),
        [min, max],
        port ? [{ position: port.get(), max: port.max() }] : [],
      )
      setY(consumed.panel)
      if (port && consumed.scroll[0] !== undefined) port.set(consumed.scroll[0])
      if (e.phase === 'end')
        snap(
          releaseStop(g, consumed.panel, e.vy * sign(), options.dismissible !== false)
            ?.point ?? null,
          'drag',
          e.vy * sign(),
        )
    })
  const first = geometry().stops.find((s) => s.point === selected)
  if (!first) throw new RangeError('Unknown initial sheet stop.')
  const backdrop = options.backdrop as any
  const onBackdrop =
    backdrop &&
    api.NSEvent.addLocalMonitorForEventsMatchingMaskHandler(
      api.NSEventMask.LeftMouseDown,
      (event: any) => {
        if (
          options.dismissible === false ||
          selected === null ||
          event.windowNumber !== view.window?.windowNumber
        )
          return event
        const root = view.window.contentView,
          hit = root.hitTest(root.convertPointFromView(event.locationInWindow, null))
        if (
          hit &&
          (hit === backdrop || hit.isDescendantOf(backdrop)) &&
          hit !== view &&
          !hit.isDescendantOf(view)
        ) {
          snap(null, 'backdrop')
          return null
        }
        return event
      },
    )
  const stop = gesture(handle)
  const scoped =
    options.scrollView && options.scrollView !== handle
      ? gesture(options.scrollView)
      : undefined
  const monitor = api.NSEvent.addLocalMonitorForEventsMatchingMaskHandler(
    api.NSEventMask.KeyDown,
    (e: any) => {
      if (
        e.windowNumber !== view.window?.windowNumber ||
        view.window.firstResponder !== handle
      )
        return e
      if (e.keyCode === 53 && options.dismissible !== false) {
        snap(null, 'back')
        return null
      }
      if (e.keyCode === 125 || e.keyCode === 126) {
        const stops = geometry().stops.sort((a, b) => a.height - b.height)
        const index = stops.findIndex((s) => s.point === selected)
        snap(
          stops[constrain(index + (e.keyCode === 126 ? 1 : -1), 0, stops.length - 1)]!
            .point,
          'accessibility',
        )
        return null
      }
      return e
    },
  )
  setY(first.y)
  return {
    snap,
    dismiss: () => snap(null),
    get selected() {
      return selected
    },
    dispose() {
      disposed = true
      stop()
      scoped?.()
      if (onBackdrop) api.NSEvent.removeMonitor(onBackdrop)
      api.NSEvent.removeMonitor(monitor)
      animation?.stop()
      setY(0)
    },
  }
}

/** Horizontal trackpad scrolling with a native NSEvent phase. The app commits
 * its history only after the outgoing animation completes. */
export function interactiveNavigation(
  owner: DesktopMotion,
  options: {
    onCommit: () => void
    threshold?: number
    direction?: 1 | -1
    incoming?: DesktopMotion
  },
) {
  const view = owner.target as any
  let distance = 0,
    tracking = false,
    active: DesktopAnimation | undefined
  let incoming: DesktopAnimation | undefined
  const incomingStart = -0.24 * (options.direction ?? 1) * view.bounds.size.width
  const sign = options.direction ?? 1,
    threshold = options.threshold ?? 0.4
  if (!(threshold > 0 && threshold <= 1))
    throw new RangeError('Threshold must be in (0,1].')
  function finish(commit: boolean) {
    tracking = false
    const handle = owner.animate('x', commit ? sign * view.bounds.size.width : 0, {
      type: 'spring',
      duration: 350,
      bounce: 0,
    })
    incoming = options.incoming?.animate('x', commit ? 0 : incomingStart, {
      type: 'spring',
      duration: 350,
      bounce: 0,
    })
    active = handle
    void handle.finished.then((done) => {
      if (done && commit && active === handle) options.onCommit()
    })
    return handle
  }
  const monitor = api.NSEvent.addLocalMonitorForEventsMatchingMaskHandler(
    api.NSEventMask.ScrollWheel,
    (event: any) => {
      if (
        event.windowNumber !== view.window?.windowNumber ||
        !event.hasPreciseScrollingDeltas ||
        event.momentumPhase
      )
        return event
      const p = view.convertPointFromView(event.locationInWindow, null),
        box = view.bounds
      if (
        !tracking &&
        (p.x < box.origin.x ||
          p.y < box.origin.y ||
          p.x > box.origin.x + box.size.width ||
          p.y > box.origin.y + box.size.height)
      )
        return event
      const dx = event.scrollingDeltaX * sign
      if (!tracking && (dx <= 0 || dx < Math.abs(event.scrollingDeltaY))) return event
      if (!tracking) {
        tracking = true
        distance = sign * owner.read('x')
        active?.stop()
      }
      distance = constrain(distance + dx, 0, box.size.width)
      if (event.phase & 16) finish(false)
      else if (event.phase & 8) finish(distance >= threshold * box.size.width)
      else {
        owner.animate({ x: distance * sign }, { reducedMotion: true })
        options.incoming?.animate(
          { x: incomingStart * (1 - distance / box.size.width) },
          { reducedMotion: true },
        )
      }
      return null
    },
  )
  return {
    cancel: () => finish(false),
    dispose() {
      tracking = false
      api.NSEvent.removeMonitor(monitor)
      active?.stop()
      incoming?.stop()
    },
  }
}
