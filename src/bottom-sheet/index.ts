import { gestureEndpoint, registerGestureEndpoints } from '../core/gesture-relations.js'
import {
  Application,
  GridLayout,
  ScrollView,
  Trace,
  View,
  isAndroid,
} from '@nativescript/core'
import { layout } from '@nativescript/core/utils/layout-helper'
import { bind, type SpringValueOptions } from '../motion-value.js'
import { GestureSurface, gestures, type Gestures } from '../gestures/index.js'
import { handoffSource, type ScrollHandoffSource } from '../scroll-handoff.js'
import { currentKeyboard, onKeyboard } from '../keyboard.js'
import { onReducedMotion, reducedMotion, timeScale } from '../config.js'
import { springPhysics } from '../spring.js'
import { springs } from '../transition.js'
import {
  releaseStop,
  sheetGeometry,
  validateSnaps,
  type SheetChangeCause,
  type SheetGeometry,
  type SheetSnap,
} from './geometry.js'
import {
  backPreview,
  captureFocus,
  dismissKeyboard,
  hostInsets,
  revealFocusedField,
  sheetActions,
  windowHeight,
  type SheetBackPreview,
} from './native.js'

export { GestureSurface }
export type { SheetChangeCause, SheetSnap }

export interface BottomSheetOptions {
  /** A separate, focusable drag handle inside the panel; receives native accessibility actions. */
  handle: View
  snap: readonly SheetSnap[]
  /** A descendant vertical ScrollView or a native scrollHandoff adapter. */
  scrollView?: ScrollHandoffSource
  /** Measured content for the content snap; defaults to scrollView.content. */
  content?: View
  /** A sibling behind the panel, filling the same one-cell GridLayout. */
  backdrop?: View
  backdropOpacity?: number
  /** Follow temporarily expands above the keyboard, then restores the selected snap. */
  keyboard?: 'follow' | 'none'
  /** Whether dragging, the backdrop, back and accessibility can dismiss. Defaults to true. */
  dismissible?: boolean
  /**
   * On by default. On Android 14+, in an app whose manifest sets
   * `android:enableOnBackInvokedCallback="true"`, the system back gesture moves a dismissible
   * sheet toward its closed position before it commits. `distance` caps that travel in DIPs
   * and defaults to 56. `false` keeps back as a single dismissal.
   */
  predictiveBack?: boolean | { distance?: number }
  /**
   * Overrides the host's safe-area insets, in DIPs. Core already lays the host's children
   * out inside its insets, so a top override only adds to that placement.
   */
  safeArea?: { top?: number; bottom?: number }
  returnFocus?: View
  spring?: Pick<SpringValueOptions, 'stiffness' | 'damping' | 'mass'>
  /**
   * Spoken labels for the handle. Expand and Collapse appear only where a larger or smaller
   * stop exists; `value` formats the spoken value per stop, with `null` when closed, and
   * replaces the default, which is omitted for a single stop.
   */
  accessibility?: {
    label?: string
    expand?: string
    collapse?: string
    dismiss?: string
    value?: (point: SheetSnap | null) => string | undefined
  }
  /** The selected snap, or `null` on a close request, with what caused the change. */
  onChange?: (point: SheetSnap | null, cause: SheetChangeCause) => void
  /** Called after a close settles, with the cause of that close; interrupted closes do not dismiss. */
  onDismiss?: (cause: SheetChangeCause) => void
  /**
   * Runs before back dismisses an open, dismissible sheet: as a predictive back gesture
   * commits, and for the back key or button. Return `false` to keep the sheet open; a
   * previewed panel then springs back to its snap. The sheet consumes that back either way.
   */
  onBack?: () => boolean | void
}

export interface BottomSheet {
  readonly isOpen: boolean
  readonly snapPoint: SheetSnap | null
  readonly visibleHeight: number
  readonly paused: boolean
  readonly disposed: boolean
  open(point?: SheetSnap): void
  snapTo(point: SheetSnap): void
  expand(): void
  collapse(): void
  dismiss(): void
  remeasure(): void
  pause(): void
  play(): void
  dispose(): void
}

const owners = new WeakMap<GestureSurface, BottomSheet>()
const descendant = (child: View, parent: View) => {
  for (let current = child.parent; current; current = current.parent)
    if (current === parent) return true
  return false
}
const failed = (error: unknown) =>
  Trace.write(
    `Jolt bottom sheet callback failed: ${String(error)}`,
    Trace.categories.Error,
    Trace.messageType.error,
  )
const report = (callback: (() => void) | undefined) => {
  try {
    callback?.()
  } catch (error) {
    failed(error)
  }
}

/** An in-page sheet, built from native gestures and live spring bindings. */
export function bottomSheet(
  panel: GestureSurface,
  options: BottomSheetOptions,
): BottomSheet {
  if (!(panel instanceof GestureSurface) || !(panel.parent instanceof GridLayout))
    throw new TypeError(
      'bottomSheet() needs a GestureSurface inside an overlay GridLayout.',
    )
  if (!options || typeof options !== 'object')
    throw new TypeError('Sheet options are required.')
  validateSnaps(options.snap)
  const points = [...options.snap],
    host = panel.parent
  if (!(options.handle instanceof View) || !descendant(options.handle, panel))
    throw new TypeError('Provide a separate accessibility handle inside the sheet.')
  const handle = options.handle,
    scrollAdapter = handoffSource(options.scrollView),
    scroll = scrollAdapter?.view
  if (scroll && (scrollAdapter!.axis !== 'y' || !descendant(scroll, panel)))
    throw new TypeError('Sheet scrolling needs a descendant vertical scroller.')
  const content =
    options.content ?? (scroll instanceof ScrollView ? scroll.content : undefined)
  if (content && (!(content instanceof View) || !descendant(content, panel)))
    throw new TypeError('Sheet content must be a descendant of its panel.')
  if (points.includes('content') && !content)
    throw new TypeError(
      'A content snap needs scrollView.content or an explicit content view.',
    )
  const backdrop = options.backdrop
  if (
    backdrop &&
    (!(backdrop instanceof View) || backdrop.parent !== host || backdrop === panel)
  )
    throw new TypeError('The backdrop must be a sibling behind the sheet.')
  const opacity = options.backdropOpacity ?? 0.45
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1)
    throw new RangeError('Backdrop opacity must be between zero and one.')
  if (options.keyboard !== undefined && !['follow', 'none'].includes(options.keyboard))
    throw new TypeError('Sheet keyboard behavior must be follow or none.')
  for (const inset of Object.values(options.safeArea ?? {}))
    if (!Number.isFinite(inset) || inset < 0)
      throw new RangeError('Safe-area insets must be finite and nonnegative.')
  if (options.dismissible !== undefined && typeof options.dismissible !== 'boolean')
    throw new TypeError('dismissible must be boolean.')
  const back = options.predictiveBack
  if (
    back !== undefined &&
    typeof back !== 'boolean' &&
    (!back ||
      typeof back !== 'object' ||
      (back.distance !== undefined &&
        (!Number.isFinite(back.distance) || back.distance <= 0)))
  )
    throw new TypeError(
      'predictiveBack must be boolean or have a positive finite distance.',
    )
  for (const callback of [options.onChange, options.onDismiss, options.onBack])
    if (callback !== undefined && typeof callback !== 'function')
      throw new TypeError('Sheet callbacks must be functions.')

  owners.get(panel)?.dispose()
  const original = {
    contentAlignment: content?.verticalAlignment,
    height: panel.height,
    ignoreSafeArea: panel.iosIgnoreSafeArea,
    paddingBottom: panel.paddingBottom,
    marginTop: panel.marginTop,
    marginBottom: panel.marginBottom,
    alignment: panel.verticalAlignment,
    visibility: panel.visibility,
    y: panel.translateY,
    clipping: host.clipToBounds,
    backdropOpacity: backdrop?.opacity,
    backdropVisibility: backdrop?.visibility,
    accessible: handle.accessible,
    label: handle.accessibilityLabel,
    value: handle.accessibilityValue,
  }
  let geometry: SheetGeometry | undefined, input: Gestures | undefined
  let extended = 0
  let opened = false,
    point = points[0]!,
    ended = false,
    held = false,
    changing = false,
    pendingDismiss = false,
    closeCause: SheetChangeCause = 'program',
    contactSettled = false,
    focusCaptured = false
  let keyboard = currentKeyboard(),
    timer: ReturnType<typeof setTimeout> | undefined
  let releasePanel = () => {},
    releaseBackdrop = () => {},
    releaseActions = () => {},
    releaseKeyboard = () => {}
  let releaseClose = () => {},
    restoreFocus = () => {},
    releaseMotion = () => {}
  let preview: SheetBackPreview | undefined
  const dismissible = options.dismissible !== false
  const backDistance = (typeof back === 'object' ? back.distance : undefined) ?? 56
  const followKeyboard = options.keyboard !== 'none'
  const labels = options.accessibility
  const spoken = (next: SheetSnap | null) =>
    labels?.value
      ? labels.value(next)
      : points.length > 1
        ? next === null
          ? 'Closed'
          : String(next)
        : undefined
  const announce = (next: SheetSnap | null) => {
    handle.accessibilityValue = spoken(next) as string
  }
  let installed: string | undefined
  // Only actions that can do something are offered; the set follows the selected stop.
  function installActions() {
    if (ended || !handle.isLoaded) return
    const current = geometry?.stops.find((stop) => stop.point === point)
    const larger =
      !!current && geometry!.stops.some((stop) => stop.height > current.height + 0.01)
    const smaller =
      !!current && geometry!.stops.some((stop) => stop.height < current.height - 0.01)
    const actions = [
      ...(larger
        ? [
            {
              label: labels?.expand ?? 'Expand',
              run: () => adjacent(true, 'accessibility'),
            },
          ]
        : []),
      ...(smaller
        ? [
            {
              label: labels?.collapse ?? 'Collapse',
              run: () => adjacent(false, 'accessibility'),
            },
          ]
        : []),
      ...(dismissible
        ? [
            {
              label: labels?.dismiss ?? 'Dismiss',
              run: () => setTarget(null, 'accessibility'),
            },
          ]
        : []),
    ]
    const signature = actions.map((action) => action.label).join('\n')
    if (signature === installed) return
    releaseActions()
    releaseActions = sheetActions(handle, actions)
    installed = signature
  }
  const keyboardOpen = () => followKeyboard && keyboard.visible
  const targetY = () =>
    !opened
      ? geometry!.closedY
      : keyboardOpen()
        ? 0
        : geometry!.stops.find((stop) => stop.point === point)!.y
  const minimum = () =>
    keyboardOpen() ? 0 : Math.min(...geometry!.stops.map((stop) => stop.y))
  function syncBack() {
    const active = opened && !held && !ended && !!geometry && !!input && !keyboard.visible
    if (active && !preview && isAndroid && dismissible && back !== false) {
      preview = backPreview(panel, backdrop, previewed)
      if (preview) releaseMotion = onReducedMotion(syncBack)
    }
    if (!preview) return
    if (active)
      preview.configure(
        backDistance,
        geometry!.closedY - targetY(),
        { ...springPhysics(springs.smooth), ...options.spring },
        reducedMotion(),
        timeScale(),
      )
    preview.active(active)
  }
  function previewed(state: 'started' | 'cancelled' | 'committed', offset: number) {
    if (ended || !input || !geometry || !opened) return
    if (state === 'started') {
      if (input.active || Math.abs(input.y.get() - targetY()) > 0.5) preview?.suppress()
    } else if (state === 'committed') {
      if (offset > 0) {
        changing = true
        try {
          input.jumpTo({ y: targetY() + offset })
        } finally {
          changing = false
        }
        preview?.adopt()
      }
      const allowed = backAllowed()
      if (ended || !opened) return
      if (allowed) setTarget(null, 'back')
      else move()
    }
  }
  function backAllowed() {
    try {
      return options.onBack?.() !== false
    } catch (error) {
      failed(error)
      return true
    }
  }

  function finishClose() {
    releaseClose()
    releaseClose = () => {}
    if (ended || opened) return
    panel.visibility = 'hidden'
    if (backdrop) backdrop.visibility = 'hidden'
    input?.pause()
    if (pendingDismiss) {
      pendingDismiss = false
      const restore = restoreFocus
      restoreFocus = () => {}
      focusCaptured = false
      restore()
      report(() => options.onDismiss?.(closeCause))
    }
  }
  function move() {
    if (!input || !geometry || held || ended) return
    changing = true
    try {
      input.updateBounds({
        top: minimum(),
        bottom:
          !opened || dismissible
            ? geometry.closedY
            : Math.max(...geometry.stops.map((stop) => stop.y)),
      })
      input.settleTo({ y: targetY() })
    } finally {
      changing = false
    }
    if (!opened) {
      releaseClose()
      const check = () => {
        if (
          !opened &&
          geometry &&
          input &&
          Math.abs(input.y.get() - geometry.closedY) < 0.01
        )
          finishClose()
      }
      releaseClose = input.y.subscribe(check, { immediate: false })
      check()
    }
  }
  function setTarget(next: SheetSnap | null, cause: SheetChangeCause) {
    if (ended) return
    if (next !== null && !points.includes(next))
      throw new RangeError('Choose one of the configured sheet snap points.')
    const wasOpen = opened,
      changed = (next !== null) !== opened || (next !== null && next !== point)
    releaseClose()
    releaseClose = () => {}
    if (next !== null) {
      if (!opened && !pendingDismiss && panel.isLoaded) {
        restoreFocus = captureFocus(panel, options.returnFocus)
        focusCaptured = true
      }
      opened = true
      pendingDismiss = false
      point = next
      panel.visibility = 'visible'
      if (backdrop) backdrop.visibility = 'visible'
      if (!held) input?.play()
    } else {
      opened = false
      pendingDismiss ||= wasOpen
      if (wasOpen) closeCause = cause
      dismissKeyboard(panel)
    }
    announce(opened ? point : null)
    installActions()
    preview?.reset()
    move()
    syncBack()
    if (changed) report(() => options.onChange?.(next, cause))
  }
  function adjacent(expand: boolean, cause: SheetChangeCause) {
    if (ended) return
    if (!opened) {
      if (expand) setTarget(point, cause)
      return
    }
    if (!geometry) return
    const current = geometry.stops.find((stop) => stop.point === point)!
    const candidates = geometry.stops
      .filter((stop) =>
        expand
          ? stop.height > current.height + 0.01
          : stop.height < current.height - 0.01,
      )
      .sort((a, b) => (expand ? a.height - b.height : b.height - a.height))
    if (candidates[0]) setTarget(candidates[0].point, cause)
    else if (!expand && dismissible) setTarget(null, cause)
  }
  function remeasure() {
    if (ended || !panel.isLoaded || !handle.isLoaded || (scroll && !scroll.isLoaded))
      return
    const size = host.getActualSize()
    if (!(size.height > 0)) return
    const safe = hostInsets(host)
    // The host places its children below its own top inset; the panel can only start lower.
    const top = Math.max(safe.top, options.safeArea?.top ?? safe.top)
    const bottom = options.safeArea?.bottom ?? safe.bottom
    // The padding that keeps rows above the bottom inset is not sheet chrome.
    const chrome = scroll
      ? Math.max(
          0,
          panel.getActualSize().height - scroll.getActualSize().height - extended,
        )
      : 0
    const contentHeight = (content?.getActualSize().height ?? 0) + chrome
    const next = sheetGeometry(
      points,
      size.height,
      (host.getLocationInWindow()?.y ?? 0) + size.height,
      windowHeight(host),
      followKeyboard ? keyboard.height : 0,
      top,
      bottom,
      contentHeight,
      safe.bottom === 0,
    )
    const previous = geometry
    geometry = next
    const panelHeight =
      (keyboardOpen()
        ? next.height
        : Math.max(...next.stops.map((stop) => stop.height))) + next.extension
    if (panel.height !== panelHeight) panel.height = panelHeight
    const margin = next.top - safe.top
    if (panel.marginTop !== margin) panel.marginTop = margin
    if (extended !== next.extension) {
      const base =
        layout.toDeviceIndependentPixels(panel.effectivePaddingBottom ?? 0) - extended
      panel.paddingBottom = base + next.extension
      extended = next.extension
    }
    if (!input) {
      input = gestures(panel, {
        pan: { axis: 'y', bounds: { top: minimum(), bottom: next.closedY } },
        initial: { y: next.closedY },
        scrollView: options.scrollView,
        spring: options.spring,
        onContactStart() {
          const wasOpen = opened
          preview?.reset()
          contactSettled = false
          releaseClose()
          releaseClose = () => {}
          opened = true
          pendingDismiss = false
          announce(point)
          if (!wasOpen) report(() => options.onChange?.(point, 'drag'))
        },
        onContactEnd(event) {
          if (contactSettled || changing || held || ended || !geometry) return
          const stop = releaseStop(geometry, event.y, 0, dismissible)
          setTarget(stop?.point ?? null, 'drag')
        },
        onStart() {
          releaseClose()
          releaseClose = () => {}
          opened = true
          pendingDismiss = false
        },
        onEnd(event) {
          contactSettled = true
          if (!geometry) return
          const stop = releaseStop(geometry, event.y, event.velocityY, dismissible)
          setTarget(stop?.point ?? null, 'drag')
        },
        onCancel() {
          contactSettled = true
          if (!changing && !held && !ended) move()
        },
      })
      releasePanel = bind(panel, { y: input.y })
      if (held || !opened) input.pause()
    }
    installActions()
    if (
      !previous ||
      previous.closedY !== next.closedY ||
      previous.height !== next.height ||
      previous.stops.some((stop, i) => stop.y !== next.stops[i]!.y)
    ) {
      releaseBackdrop()
      releaseBackdrop = backdrop
        ? bind(backdrop, { opacity: input.y.to([minimum(), next.closedY], [opacity, 0]) })
        : () => {}
      if (!input.active) move()
      else
        input.updateBounds({
          top: minimum(),
          bottom: dismissible
            ? next.closedY
            : Math.max(...next.stops.map((stop) => stop.y)),
        })
    }
    if (opened && keyboardOpen()) revealFocusedField(panel, scroll)
    syncBack()
  }
  function queueMeasure() {
    if (ended || timer !== undefined) return
    timer = setTimeout(() => {
      timer = undefined
      remeasure()
    }, 0)
  }
  function backPressed(event: { cancel: boolean }) {
    if (opened && panel.isLoaded && dismissible) {
      event.cancel = true
      if (backAllowed() && opened && !ended) setTarget(null, 'back')
    }
  }
  function backdropTap() {
    if (opened && dismissible) setTarget(null, 'backdrop')
  }
  function attach() {
    if (ended || !panel.isLoaded || !handle.isLoaded || (scroll && !scroll.isLoaded))
      return
    if (opened) {
      panel.visibility = 'visible'
      if (backdrop) backdrop.visibility = 'visible'
    }
    if (opened && !focusCaptured) {
      restoreFocus = captureFocus(panel, options.returnFocus)
      focusCaptured = true
    }
    installed = undefined
    installActions()
    releaseKeyboard()
    releaseKeyboard = onKeyboard((state) => {
      keyboard = state
      remeasure()
      if (opened) move()
      queueMeasure()
    })
    keyboard = currentKeyboard()
    remeasure()
    queueMeasure()
  }
  function detach() {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    releaseClose()
    releaseClose = () => {}
    if (backdrop) backdrop.visibility = 'hidden'
    releaseActions()
    releaseActions = () => {}
    installed = undefined
    releaseKeyboard()
    releaseKeyboard = () => {}
    releaseMotion()
    releaseMotion = () => {}
    preview?.dispose()
    preview = undefined
    releasePanel()
    releasePanel = () => {}
    releaseBackdrop()
    releaseBackdrop = () => {}
    changing = true
    input?.dispose()
    input = undefined
    geometry = undefined
    changing = false
  }
  const control: BottomSheet = {
    get isOpen() {
      return opened
    },
    get snapPoint() {
      return opened ? point : null
    },
    get visibleHeight() {
      return geometry && input
        ? Math.max(0, Math.min(geometry.height, geometry.height - input.y.get()))
        : 0
    },
    get paused() {
      return held
    },
    get disposed() {
      return ended
    },
    open: (next = point) => setTarget(next, 'program'),
    snapTo: (next) => setTarget(next, 'program'),
    expand: () => adjacent(true, 'program'),
    collapse: () => adjacent(false, 'program'),
    dismiss: () => setTarget(null, 'program'),
    remeasure,
    pause() {
      held = true
      input?.pause()
      syncBack()
    },
    play() {
      if (ended) return
      held = false
      input?.play()
      move()
      syncBack()
    },
    dispose() {
      if (ended) return
      ended = true
      detach()
      for (const view of [panel, handle, ...(scroll ? [scroll] : [])])
        view.off('loaded', attach)
      panel.off('unloaded', detach)
      for (const view of new Set([
        host,
        panel,
        ...(content ? [content] : []),
        ...(scroll ? [scroll] : []),
      ]))
        view.off('layoutChanged', queueMeasure)
      backdrop?.off('tap', backdropTap)
      if (isAndroid)
        Application.android.off(Application.android.activityBackPressedEvent, backPressed)
      if (content) content.verticalAlignment = original.contentAlignment!
      panel.height = original.height
      panel.iosIgnoreSafeArea = original.ignoreSafeArea
      panel.paddingBottom = original.paddingBottom
      panel.marginTop = original.marginTop
      panel.marginBottom = original.marginBottom
      panel.verticalAlignment = original.alignment
      panel.visibility = original.visibility
      panel.translateY = original.y
      host.clipToBounds = original.clipping
      handle.accessible = original.accessible
      handle.accessibilityLabel = original.label
      handle.accessibilityValue = original.value
      if (backdrop) {
        backdrop.opacity = original.backdropOpacity!
        backdrop.visibility = original.backdropVisibility!
      }
      if (owners.get(panel) === control) owners.delete(panel)
    },
  }
  owners.set(panel, control)
  if (content && points.includes('content')) content.verticalAlignment = 'top'
  // The geometry owns the panel's placement and its rows' distance from the bottom inset;
  // Core would otherwise stretch it to the screen edges or inset its rows a second time.
  panel.iosIgnoreSafeArea = true
  panel.verticalAlignment = 'top'
  panel.marginBottom = 0
  panel.visibility = 'hidden'
  host.clipToBounds = true
  handle.accessible = true
  handle.accessibilityLabel =
    options.accessibility?.label ?? (handle.accessibilityLabel || 'Bottom sheet')
  announce(null)
  if (backdrop) backdrop.visibility = 'hidden'
  for (const view of [panel, handle, ...(scroll ? [scroll] : [])])
    view.on('loaded', attach)
  panel.on('unloaded', detach)
  for (const view of new Set([
    host,
    panel,
    ...(content ? [content] : []),
    ...(scroll ? [scroll] : []),
  ]))
    view.on('layoutChanged', queueMeasure)
  backdrop?.on('tap', backdropTap)
  if (isAndroid)
    Application.android.on(Application.android.activityBackPressedEvent, backPressed)
  try {
    attach()
  } catch (error) {
    control.dispose()
    throw error
  }
  registerGestureEndpoints(control, (kind) => gestureEndpoint(input, kind))
  return control
}
