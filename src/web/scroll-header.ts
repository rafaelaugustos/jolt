import {
  headerGeometry,
  headerTracks,
  resizedOffset,
  type HeaderTrack,
  type ScrollHeaderGeometry,
} from '../core/scroll-header.js'
import { constrain } from '../core/gesture-math.js'
import { itemKeys, type ReorderKey } from '../core/reorder.js'
import {
  cleanupResources,
  gesturePointers,
  inputBlocked,
  inputEvents,
  ownAttribute,
  ownStyle,
  type InteractionHost,
  type OwnedBinding,
  type WebInteraction,
  type Uses,
} from './interaction.js'
import type { WebBinding, WebReadableValue } from './value.js'
import type { WebGestures } from './gestures.js'
import type { FrameTask } from './scheduler.js'
export interface WebHeaderItem {
  key: ReorderKey
  target: HTMLElement
}
export interface WebRefreshContext {
  readonly cancelled: boolean
  /** Guard invocation and anchor restoration; async callbacks must also check cancelled before their own writes. */
  commit(change: () => void | Promise<void>): Promise<boolean>
}
export interface WebScrollHeaderOptions {
  header: HTMLElement
  artwork?: HTMLElement
  title?: HTMLElement
  toolbarTitle?: HTMLElement
  section?: HTMLElement
  /** Defaults to measured header height; a function supports responsive geometry. */
  expanded?: number | (() => number)
  minimum: number | (() => number)
  parallax?: number
  titleFade?: readonly [number, number]
  toolbarFade?: readonly [number, number]
  items?: () => readonly WebHeaderItem[]
  /** Input ancestor, or the scroll source itself. */
  inputSurface?: HTMLElement
  onRefresh?: (context: WebRefreshContext) => void | Promise<void>
  onRefreshError?: (error: unknown) => void
  refreshThreshold?: number
  /**
   * `'auto'` (default) lets the browser play the collapse, parallax and title fades
   * from a scroll timeline where it has one, so they need no script per frame.
   * `'scheduler'` updates them from script on every frame.
   */
  execution?: 'auto' | 'scheduler'
}
export interface WebScrollHeader extends WebInteraction {
  /** `'scroll-timeline'` while the browser plays the header from the scroll position. */
  readonly execution: 'scroll-timeline' | 'scheduler'
  readonly geometry: Readonly<ScrollHeaderGeometry>
  readonly state: Readonly<{
    offset: number
    progress: number
    pull: number
    refreshing: boolean
    error: unknown
  }>
  remeasure(): void
  preserveAnchor(change: () => void | Promise<void>): Promise<boolean>
  scrollToItem(key: ReorderKey, options?: { behavior?: ScrollBehavior }): boolean
  scrollToTop(options?: { behavior?: ScrollBehavior }): void
  refresh(): Promise<boolean>
  cancelRefresh(): void
}
function titleVisibility(target: HTMLElement | undefined) {
  if (!target) return { set(_hidden: boolean) {}, focus() {}, restore() {} }
  const original = target.getAttribute('aria-hidden'),
    inert = target.hasAttribute('inert')
  let written: string | undefined, ownInert: boolean | undefined
  let restoreFocus: (() => void) | undefined
  const clearFocus = () => {
    target.removeEventListener('blur', clearFocus)
    restoreFocus?.()
    restoreFocus = undefined
  }
  return {
    set(hidden: boolean) {
      if (written !== undefined && target.getAttribute('aria-hidden') !== written) return
      if (ownInert !== undefined && target.hasAttribute('inert') !== ownInert) return
      written = String(hidden)
      target.setAttribute('aria-hidden', written)
      ownInert = hidden || inert
      target.toggleAttribute('inert', ownInert)
    },
    focus() {
      if (target.hasAttribute('inert') || target.getAttribute('aria-hidden') === 'true')
        return
      if (!target.hasAttribute('tabindex')) {
        restoreFocus = ownAttribute(target, 'tabindex', '-1')
        target.addEventListener('blur', clearFocus)
      }
      target.focus({ preventScroll: true })
    },
    restore() {
      clearFocus()
      if (target.getAttribute('aria-hidden') === written) {
        if (original === null) target.removeAttribute('aria-hidden')
        else target.setAttribute('aria-hidden', original)
      }
      if (target.hasAttribute('inert') === ownInert)
        target.toggleAttribute('inert', inert)
    },
  }
}
export function createScrollHeader(
  source: HTMLElement,
  options: WebScrollHeaderOptions,
  host: InteractionHost & Uses<'bindLayer' | 'gestures' | 'motionValue' | 'scrollValue'>,
): WebScrollHeader {
  if (!options || typeof options !== 'object')
    throw new TypeError('Expected scroll header options.')
  const document = source.ownerDocument,
    view = document.defaultView! as Window & typeof globalThis
  const surfaces = [
    options.header,
    options.artwork,
    options.title,
    options.toolbarTitle,
    options.section,
  ].filter((x): x is HTMLElement => !!x)
  if (
    !(options.header instanceof view.HTMLElement) ||
    surfaces.some(
      (el) => el.ownerDocument !== document || !el.isConnected || el === source,
    )
  )
    throw new TypeError(
      'Header surfaces must be connected, distinct from the scroll source and in its document.',
    )
  if (options.title && options.title === options.toolbarTitle)
    throw new TypeError('Expanded and compact titles must be distinct.')
  const threshold = options.refreshThreshold ?? 80
  if (!Number.isFinite(threshold) || threshold <= 0)
    throw new RangeError('Refresh threshold must be positive.')
  for (const fn of [options.items, options.onRefresh, options.onRefreshError])
    if (fn !== undefined && typeof fn !== 'function')
      throw new TypeError('Header callbacks must be functions.')
  if (
    options.execution !== undefined &&
    !['auto', 'scheduler'].includes(options.execution)
  )
    throw new TypeError("Header execution must be 'auto' or 'scheduler'.")
  const timeline = options.execution !== 'scheduler'
  const readGeometry = () => {
    const resolve = (value: number | (() => number) | undefined, fallback: number) =>
      typeof value === 'function' ? value() : (value ?? fallback)
    const expanded = resolve(options.expanded, options.header.offsetHeight),
      minimum = resolve(options.minimum, 0)
    return headerGeometry(
      expanded,
      minimum,
      options.section?.offsetHeight ?? 0,
      1,
      options.parallax ?? (expanded - minimum) * 0.3,
      0,
      options.titleFade,
      options.toolbarFade,
    )
  }
  let geometry = readGeometry(),
    disposed = false,
    paused = false,
    error: unknown,
    version = 0,
    anchorVersion = 0
  let request:
    | {
        version: number
        promise: Promise<boolean>
        cancelled: boolean
        finish(value: boolean): void
      }
    | undefined
  const offset = host.scrollValue(source)
  const scripted = timeline
    ? undefined
    : {
        pull: host.motionValue(0),
        translate: host.motionValue(0),
        artwork: host.motionValue(0),
        title: host.motionValue(1),
        toolbar: host.motionValue(0),
      }
  const values = [offset, ...Object.values(scripted ?? {})],
    bindings: WebBinding[] = [],
    restores: (() => void)[] = []
  const expandedTitle = titleVisibility(options.title),
    compactTitle = titleVisibility(options.toolbarTitle)
  const spacer = document.createElement('div')
  spacer.setAttribute('aria-hidden', 'true')
  spacer.dataset.joltHeaderSpacer = ''
  spacer.style.cssText = `flex:none;pointer-events:none;${timeline ? 'position:relative;' : ''}`
  /** Ends where the titles hand over, so crossing it is the only scroll script sees. */
  const sentinel = timeline ? document.createElement('div') : undefined
  if (sentinel) {
    sentinel.style.cssText = 'position:absolute;left:0;width:1px;pointer-events:none;'
    spacer.append(sentinel)
  }
  const events = inputEvents(source),
    layer = host.layer('header'),
    pullLayer = host.layer('header-pull')
  let gesture: WebGestures | undefined,
    lastCompact = false,
    links = new Map<HTMLElement, OwnedBinding>(),
    linked: WebReadableValue[] = [],
    linkKey = '',
    pulled: OwnedBinding[] = []
  const rows = () => {
    const items = [...(options.items?.() ?? [])]
    itemKeys(items, (item) => item.key)
    if (
      new Set(items.map((row) => row.target)).size !== items.length ||
      items.some(
        (row) =>
          !(row.target instanceof view.HTMLElement) ||
          !source.contains(row.target) ||
          !row.target.isConnected,
      )
    )
      throw new TypeError('Header items require unique connected descendants.')
    return items
  }
  const fade = (p: number, interval: readonly [number, number]) =>
    constrain((p - interval[0]) / (interval[1] - interval[0]), 0, 1)
  const at = (track: HeaderTrack, y: number) =>
    track.output[0] +
    (track.output[1] - track.output[0]) *
      constrain((y - track.input[0]) / (track.input[1] - track.input[0]), 0, 1)
  /**
   * Binds each surface to its track of the scroll offset, which the runtime plays from
   * a scroll timeline where the browser has one. A paused header holds where it is.
   */
  const link = () => {
    const tracks = headerTracks(geometry),
      reduced = host.reduced(),
      key = JSON.stringify([tracks, paused, reduced])
    if (key === linkKey) return
    const y = offset.get(),
      made: WebReadableValue[] = [],
      next = new Map<HTMLElement, OwnedBinding>()
    const value = (track: HeaderTrack) => {
      const created = paused
        ? host.motionValue(at(track, y))
        : offset.to([...track.input], [...track.output])
      made.push(created)
      return created
    }
    try {
      const translate = value(tracks.translate)
      next.set(options.header, host.bindLayer(options.header, { y: translate }, layer))
      if (options.section)
        next.set(
          options.section,
          host.bindLayer(options.section, { y: translate }, layer),
        )
      if (options.artwork && !reduced)
        next.set(
          options.artwork,
          host.bindLayer(options.artwork, { y: value(tracks.artwork) }, layer),
        )
      if (options.title)
        next.set(
          options.title,
          host.bindLayer(options.title, { opacity: value(tracks.title) }, layer),
        )
      if (options.toolbarTitle)
        next.set(
          options.toolbarTitle,
          host.bindLayer(options.toolbarTitle, { opacity: value(tracks.toolbar) }, layer),
        )
    } catch (error) {
      for (const binding of next.values()) binding.dispose()
      for (const created of made) created.dispose()
      throw error
    }
    const previous = [...links.values()],
      values = linked
    links = next
    linked = made
    linkKey = key
    cleanupResources([
      ...previous.map((binding) => () => binding.dispose()),
      ...values.map((value) => () => value.dispose()),
    ])
  }
  /** The pull adds to the collapse from script, only while it is away from rest. */
  const syncPull = () => {
    if (!gesture) return
    const active = Math.abs(gesture.position.y) > 0.01 || !!request
    if (active && !pulled.length) {
      pulled.push(host.bindLayer(options.header, { y: gesture.y }, pullLayer))
      if (options.section)
        pulled.push(host.bindLayer(options.section, { y: gesture.y }, pullLayer))
    } else if (!active && pulled.length)
      cleanupResources(pulled.splice(0).map((binding) => () => binding.dispose()))
  }
  const place = () => {
    if (!sentinel) return
    const root = source === document.scrollingElement,
      origin = root ? 0 : source.getBoundingClientRect().top + source.clientTop,
      start = spacer.getBoundingClientRect().top - origin + source.scrollTop
    sentinel.style.top = `${-start}px`
    sentinel.style.height = `${Math.max(0, geometry.focusHandoff * geometry.range - 0.1)}px`
  }
  const compactAt = (compact: boolean) => {
    const old = compact ? options.title : options.toolbarTitle
    const transferFocus = compact !== lastCompact && old?.contains(document.activeElement)
    // Update our visibility ownership before moving focus; mutating inert outside
    // that owner would look like an application override and strand aria-hidden.
    expandedTitle.set(compact)
    compactTitle.set(!compact)
    if (compact !== lastCompact) {
      if (transferFocus) (compact ? compactTitle : expandedTitle).focus()
      lastCompact = compact
    }
  }
  const update = () => {
    if (disposed || paused) return
    if (!scripted) return syncPull()
    const y = offset.get(),
      progress = constrain(y / geometry.range, 0, 1),
      drag = gesture?.position.y ?? 0
    scripted.pull.set(drag)
    scripted.translate.set(-Math.min(geometry.range, Math.max(0, y)) + drag)
    scripted.artwork.set(host.reduced() ? 0 : progress * geometry.parallax)
    scripted.title.set(1 - fade(progress, geometry.titleFade))
    scripted.toolbar.set(fade(progress, geometry.toolbarFade))
    compactAt(progress >= geometry.focusHandoff)
  }
  const task: FrameTask = { update }
  const schedule = () => {
    if (!paused && !disposed) host.scheduler.add(task)
  }
  const snapshotAnchor = () => {
    const items = rows(),
      edge = source.getBoundingClientRect().top + geometry.minimum + geometry.section
    const index = items.findIndex(
      (item) => item.target.getBoundingClientRect().bottom > edge,
    )
    const row = items[Math.max(0, index)]
    return row
      ? {
          key: row.key,
          index: Math.max(0, index),
          top: row.target.getBoundingClientRect().top,
        }
      : undefined
  }
  const preserve = async (
    change: () => void | Promise<void>,
    valid: () => boolean = () => true,
  ) => {
    if (disposed || !valid()) return false
    if (typeof change !== 'function')
      throw new TypeError('Expected an anchor-preserving change.')
    const saved = snapshotAnchor(),
      generation = ++anchorVersion
    await change()
    if (disposed || !valid() || generation !== anchorVersion) return false
    measure(false)
    if (saved) {
      const items = rows(),
        row =
          items.find((row) => row.key === saved.key) ??
          items[Math.min(saved.index, items.length - 1)]
      if (row) source.scrollTop += row.target.getBoundingClientRect().top - saved.top
    }
    offset.refresh()
    schedule()
    return true
  }
  const measure = (preserveOffset = true) => {
    // A hidden host, such as a closed dialog, keeps the last geometry until it has a box.
    if (disposed || !source.getClientRects().length) return
    const next = readGeometry(),
      before = geometry,
      current = source.scrollTop
    geometry = next
    spacer.style.height = `${next.spacer}px`
    for (const surface of surfaces) host.refresh(surface)
    if (preserveOffset) source.scrollTop = resizedOffset(current, before, next)
    offset.refresh()
    if (timeline) {
      link()
      place()
      compactAt(offset.get() >= geometry.focusHandoff * geometry.range)
    }
    schedule()
  }
  const measureTask: FrameTask = { read: () => measure() }
  const resize = new view.ResizeObserver(() => {
    if (!disposed && !paused) host.scheduler.add(measureTask)
  })
  const cancelRefresh = () => {
    version++
    if (request) {
      request.cancelled = true
      request.finish(false)
    }
    request = undefined
    if (!disposed && paused) gesture?.jumpTo({ y: 0 })
    if (!disposed && !paused) {
      gesture?.play()
      gesture?.settleTo({ y: 0 })
    }
    schedule()
  }
  let touch: { id: number; anchor?: number } | undefined
  const intersections = sentinel
    ? new view.IntersectionObserver(
        (entries) => {
          const entry = entries.at(-1)
          // A hidden host reports no intersection; the titles keep their state until it returns.
          if (entry && !disposed && !paused && source.getClientRects().length)
            compactAt(!entry.isIntersecting)
        },
        { root: source === document.scrollingElement ? null : source },
      )
    : undefined
  const handle: WebScrollHeader = {
    get execution() {
      return timeline &&
        !disposed &&
        links.size > 0 &&
        [...links.values()].every((binding) => binding.timeline?.())
        ? 'scroll-timeline'
        : 'scheduler'
    },
    get geometry() {
      return { ...geometry }
    },
    get state() {
      return {
        offset: offset.get(),
        progress: constrain(offset.get() / geometry.range, 0, 1),
        pull: gesture?.position.y ?? 0,
        refreshing: !!request,
        error,
      }
    },
    get paused() {
      return paused
    },
    get disposed() {
      return disposed
    },
    retainUnrendered: () =>
      !disposed &&
      source.isConnected &&
      source.ownerDocument === document &&
      surfaces.every((node) => node.isConnected),
    remeasure() {
      if (!disposed) host.scheduler.add(measureTask)
    },
    preserveAnchor: (change) => preserve(change),
    scrollToItem(key, config = {}) {
      if (disposed) return false
      const row = rows().find((row) => row.key === key)
      if (!row) return false
      const top =
        row.target.getBoundingClientRect().top -
        source.getBoundingClientRect().top +
        source.scrollTop -
        geometry.minimum -
        geometry.section
      source.scrollTo({
        top: Math.max(0, top),
        behavior: host.reduced() ? 'instant' : (config.behavior ?? 'auto'),
      })
      return true
    },
    scrollToTop(config = {}) {
      if (!disposed)
        source.scrollTo({
          top: 0,
          behavior: host.reduced() ? 'instant' : (config.behavior ?? 'auto'),
        })
    },
    refresh() {
      if (disposed || paused || !options.onRefresh) return Promise.resolve(false)
      if (request) return request.promise
      error = undefined
      const id = ++version
      let finish!: (value: boolean) => void
      const current = {
        version: id,
        cancelled: false,
        finish(value: boolean) {
          finish(value)
        },
        promise: new Promise<boolean>((resolve) => {
          finish = resolve
        }),
      }
      request = current
      const valid = () =>
        !disposed && !current.cancelled && request === current && version === id
      const context: WebRefreshContext = {
        get cancelled() {
          return !valid()
        },
        commit: (change) => preserve(change, valid),
      }
      gesture?.jumpTo({ y: threshold })
      gesture?.pause()
      schedule()
      void Promise.resolve()
        .then(() => (valid() ? options.onRefresh!(context) : undefined))
        .then(
          () => {
            if (!valid()) {
              finish(false)
              return
            }
            request = undefined
            gesture?.play()
            gesture?.settleTo({ y: 0 })
            schedule()
            finish(true)
          },
          (reason) => {
            if (valid()) {
              error = reason
              request = undefined
              gesture?.play()
              gesture?.settleTo({ y: 0 })
              schedule()
              try {
                options.onRefreshError?.(reason)
              } catch (callback) {
                host.error(callback)
              }
            }
            finish(false)
          },
        )
      return current.promise
    },
    cancelRefresh,
    cancel() {
      touch = undefined
      gesture?.cancel()
      cancelRefresh()
    },
    pause() {
      if (disposed || paused) return
      paused = true
      touch = undefined
      cancelRefresh()
      gesture?.pause()
      host.scheduler.remove(task)
      host.scheduler.remove(measureTask)
      if (timeline) link()
    },
    play() {
      if (disposed || !paused) return
      paused = false
      gesture?.play()
      measure()
    },
    dispose() {
      if (disposed) return
      disposed = true
      version++
      anchorVersion++
      if (request) {
        request.cancelled = true
        request.finish(false)
      }
      request = undefined
      host.scheduler.remove(task)
      host.scheduler.remove(measureTask)
      resize.disconnect()
      intersections?.disconnect()
      events.dispose()
      cleanupResources([
        ...pulled.splice(0).map((binding) => () => binding.dispose()),
        () => gesture?.dispose(),
        ...restores.reverse(),
        ...bindings.reverse().map((binding) => () => binding.dispose()),
        ...[...links.values()].map((binding) => () => binding.dispose()),
        ...linked.map((value) => () => value.dispose()),
        ...values.map((value) => () => value.dispose()),
        () => expandedTitle.restore(),
        () => compactTitle.restore(),
        () => spacer.remove(),
      ])
    },
  }
  try {
    source.prepend(spacer)
    spacer.style.height = `${geometry.spacer}px`
    if (scripted) {
      const { translate, artwork, title, toolbar } = scripted
      bindings.push(host.bindLayer(options.header, { y: translate }, layer))
      if (options.section)
        bindings.push(host.bindLayer(options.section, { y: translate }, layer))
      if (options.artwork)
        bindings.push(host.bindLayer(options.artwork, { y: artwork }, layer))
      if (options.title)
        bindings.push(host.bindLayer(options.title, { opacity: title }, layer))
      if (options.toolbarTitle)
        bindings.push(host.bindLayer(options.toolbarTitle, { opacity: toolbar }, layer))
    } else link()
    if (options.onRefresh) {
      const surface = options.inputSurface ?? source
      const config = {
        pan: { axis: 'y' as const, bounds: { top: 0, bottom: threshold * 1.8 } },
        scroll: { element: source },
        onEnd() {
          if (gesture!.position.y >= threshold) void handle.refresh()
          else gesture!.settleTo({ y: 0 })
        },
      }
      // Touch scrolls natively on a scroll timeline; mice and pens still drag from script.
      if (timeline) gesturePointers.set(config, ['mouse', 'pen'])
      gesture = host.gestures(surface, config)
      restores.push(gesture.y.subscribe(schedule))
      if (timeline) {
        restores.push(ownStyle(source, 'overscroll-behavior-y', 'none'))
        const pulls = gesture
        const finger = (event: TouchEvent) =>
          touch && [...event.changedTouches].find((t) => t.identifier === touch!.id)
        const release = (refresh: boolean) => {
          const pulling = touch?.anchor !== undefined
          touch = undefined
          if (!pulling || paused || request) return
          if (refresh && pulls.position.y >= threshold) void handle.refresh()
          else pulls.settleTo({ y: 0 })
        }
        events.on(surface, 'touchstart', (event: TouchEvent) => {
          if (touch) return release(false)
          if (event.touches.length === 1 && !paused && !request && !inputBlocked(source))
            touch = { id: event.changedTouches[0]!.identifier }
        })
        /**
         * The pull starts where the content reached its top during the touch, and the
         * browser scrolls the content again once the finger returns above that point.
         */
        events.on(surface, 'touchmove', (event: TouchEvent) => {
          const point = finger(event)
          if (!point || paused || request) return
          if (source.scrollTop > 0.5) {
            if (touch!.anchor !== undefined) {
              touch!.anchor = undefined
              if (pulls.position.y > 0) pulls.settleTo({ y: 0 })
            }
            return
          }
          touch!.anchor ??= point.clientY - pulls.position.y
          pulls.jumpTo({
            y: constrain(point.clientY - touch!.anchor, 0, threshold * 1.8),
          })
        })
        events.on(surface, 'touchend', (event: TouchEvent) => {
          if (finger(event)) release(true)
        })
        events.on(surface, 'touchcancel', (event: TouchEvent) => {
          if (finger(event)) release(false)
        })
      }
    }
    if (scripted) restores.push(offset.subscribe(schedule), host.onReduced(schedule))
    else restores.push(host.onReduced(link))
    const refresh = () => {
      if (!handle.retainUnrendered!()) handle.dispose()
      else if (inputBlocked(source)) handle.cancel()
    }
    restores.push(host.register(source, handle, refresh))
    // The bound surfaces keep the header too, so a hidden host does not release them.
    for (const node of surfaces) restores.push(host.register(node, handle, () => {}))
    for (const node of new Set([source, ...surfaces])) resize.observe(node)
    events.on(document, 'visibilitychange', () => {
      if (document.hidden) handle.cancel()
    })
    if (scripted) events.on(source, 'scroll', schedule)
    else {
      place()
      compactAt(offset.get() >= geometry.focusHandoff * geometry.range)
      intersections!.observe(sentinel!)
    }
    rows()
    update()
  } catch (reason) {
    handle.dispose()
    throw reason
  }
  return handle
}
