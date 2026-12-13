import { gestureEndpoint, registerGestureEndpoints } from '../core/gesture-relations.js'
import {
  releaseStop,
  sheetGeometry,
  type SheetChangeCause,
  type SheetSnap,
} from '../core/sheet-geometry.js'
import type { SpringParams } from '../core/spring.js'
import { EffectStyles, effectOwnership } from './effect.js'
import {
  ownAttribute,
  type WebInteraction,
  type Uses,
  type HostFeatures,
} from './interaction.js'
import { createKeyboardSubscription } from './keyboard.js'
import type { PlatformHost } from './platform-host.js'
import type { WebGestures } from './gestures.js'
import { createScrollSheet, scrollSheetAvailable } from './scroll-sheet.js'
import { sheetKey, sheetSetup, sheetValueText } from './sheet-setup.js'

export type WebSheetSnap = SheetSnap
/** `back` is Escape on the handle; browsers expose no system back gesture to a page. */
export type WebSheetChangeCause = SheetChangeCause
export interface WebBottomSheetOptions {
  /** A positioned, clipped host containing the panel as a direct child. */
  host: HTMLElement
  /** Focusable drag handle inside the panel; arrows/Home/End/Escape are supported. */
  handle: HTMLElement
  snap: readonly SheetSnap[]
  scrollView?: HTMLElement
  content?: HTMLElement
  backdrop?: HTMLElement
  backdropOpacity?: number
  keyboard?: 'follow' | 'none'
  dismissible?: boolean
  safeArea?: { top?: number; bottom?: number }
  returnFocus?: HTMLElement
  spring?: SpringParams
  /** Names the handle. `accessibility.label` takes precedence. */
  label?: string
  /**
   * Spoken text for the handle. `value` formats `aria-valuetext` per stop, with `null` when
   * closed, and replaces the default; returning `undefined` leaves the numeric height.
   */
  accessibility?: {
    label?: string
    value?: (point: SheetSnap | null) => string | undefined
  }
  /**
   * `gestures`, the default, follows pointers from script; `scroll` runs the sheet on
   * the browser's own scrolling, snap points and scroll timelines. `auto` picks
   * `scroll` where scroll-driven animations exist and the host holds only the panel
   * and backdrop.
   */
  execution?: 'auto' | 'scroll' | 'gestures'
  /** The selected snap, or `null` on a close request, with what caused the change. */
  onChange?: (point: SheetSnap | null, cause: WebSheetChangeCause) => void
  /** Called after a close settles, with the cause of that close. */
  onDismiss?: (cause: WebSheetChangeCause) => void
}
export interface WebBottomSheet extends WebInteraction {
  /** Whether the browser's scrolling or script-driven gestures move the panel. */
  readonly execution: 'scroll' | 'gestures'
  readonly isOpen: boolean
  readonly snapPoint: SheetSnap | null
  readonly visibleHeight: number
  open(point?: SheetSnap): void
  snapTo(point: SheetSnap): void
  expand(): void
  collapse(): void
  dismiss(): void
  remeasure(): void
}

export function createBottomSheet(
  panel: HTMLElement,
  options: WebBottomSheetOptions,
  host: PlatformHost & Uses<'bindLayer' | 'gestures' | 'motionValue'>,
): WebBottomSheet {
  const setup = sheetSetup(panel, options, host)
  if (
    options.execution === 'scroll' ||
    (options.execution === 'auto' && scrollSheetAvailable(panel, options, setup.view))
  )
    return createScrollSheet(panel, options, host, setup)
  const { view, snaps, opacity, safeTop, safeBottom, labels } = setup
  const styles = new EffectStyles(panel),
    attributes = new Map<string, () => void>(),
    off: (() => void)[] = []
  const backdropStyles = options.backdrop ? new EffectStyles(options.backdrop) : undefined
  let ended = false,
    held = false,
    contactOwnsSnap = false,
    point: SheetSnap | null = null,
    wasOpen = false,
    closeCause: SheetChangeCause = 'program',
    fresh = false,
    entering = false
  let focus: HTMLElement | undefined, gesture: WebGestures | undefined
  let binding: ReturnType<HostFeatures['bindLayer']> | undefined
  const keyboard = createKeyboardSubscription(() => {
    if (gesture) remeasure()
  }, host)
  const measure = () => {
    const rect = options.host.getBoundingClientRect()
    return sheetGeometry(
      snaps,
      options.host.clientHeight,
      rect.bottom,
      view.innerHeight,
      options.keyboard === 'none' ? 0 : keyboard.snapshot().height,
      safeTop,
      safeBottom,
      options.content?.scrollHeight ?? panel.scrollHeight,
    )
  }
  let geometry = measure()
  const shown = () => options.host.getClientRects().length > 0
  const intact = () =>
    !ended &&
    panel.isConnected &&
    options.host.isConnected &&
    panel.parentElement === options.host &&
    styles.owns() &&
    !!binding?.owns()
  const rest = () =>
    entering || point === null
      ? geometry.closedY
      : geometry.stops.find((s) => s.point === point)!.y
  const bounds = () => ({
    left: 0,
    right: 0,
    top: Math.min(...geometry.stops.map((s) => s.y)),
    bottom: geometry.closedY,
  })
  const attr = (name: string, value: string) => {
    attributes.get(name)?.()
    attributes.set(name, ownAttribute(options.handle, name, value))
  }
  const callback = (fn: (() => void) | undefined) => {
    try {
      fn?.()
    } catch (error) {
      host.error(error)
    }
  }
  const spoken = sheetValueText(labels, host.error)
  const valueText = () => spoken.text(point)
  const display = () => {
    if (!gesture || ended) return
    const height = Math.max(0, geometry.height - gesture.y.get())
    if (backdropStyles) {
      backdropStyles.set(
        'opacity',
        String(
          opacity *
            Math.min(1, height / Math.max(1, ...geometry.stops.map((s) => s.height))),
        ),
      )
      backdropStyles.set('pointer-events', point === null ? 'none' : 'auto')
    }
    attr('aria-valuenow', String(Math.round(height)))
    const text = valueText()
    if (text === undefined) {
      attributes.get('aria-valuetext')?.()
      attributes.delete('aria-valuetext')
    } else attr('aria-valuetext', text)
  }
  const settled = () => {
    if (ended) return
    display()
    if (point === null) {
      styles.set('visibility', 'hidden')
      if (wasOpen) {
        wasOpen = false
        if (focus?.isConnected && panel.contains(host.document.activeElement))
          focus.focus({ preventScroll: true })
        callback(() => options.onDismiss?.(closeCause))
      }
    }
  }
  /**
   * Without a box, as in a closed dialog, the host has nothing to measure or show: calls
   * take effect at once, and an opening sheet enters once the host appears.
   */
  const move = (next: SheetSnap | null, cause: SheetChangeCause, immediate = false) => {
    if (ended) return
    const visible = shown()
    if (visible && !fresh) remeasure()
    if (ended) return
    if (next !== null && !geometry.stops.some((s) => s.point === next))
      throw new RangeError('Unknown sheet snap point.')
    const opening = next !== null && point === null
    if (opening) {
      focus =
        options.returnFocus ??
        (host.document.activeElement instanceof view.HTMLElement
          ? host.document.activeElement
          : undefined)
      wasOpen = true
      if (visible) styles.set('visibility', 'visible')
    }
    const changed = point !== next
    if (next === null && point !== null) closeCause = cause
    point = next
    entering = next !== null && (opening ? !visible : entering)
    const now = immediate || !visible
    if (now) gesture?.jumpTo({ y: rest() })
    else {
      // settleTo cancels the current recognizer synchronously. A programmatic
      // target or an admitted drag release already owns this settlement.
      contactOwnsSnap = false
      gesture?.settleTo({ y: rest() })
    }
    display()
    if (changed) callback(() => options.onChange?.(next, cause))
    if (now) settled()
  }
  /** The binding paints the closed panel on the next frame; show it on that frame. */
  const reveal = {
    write() {
      if (!ended && point !== null) styles.set('visibility', 'visible')
    },
  }
  function finishContact() {
    if (!contactOwnsSnap || ended || held || !gesture || gesture.contacts) return
    contactOwnsSnap = false
    // A tap or losing recognizer can stop the spring without ever starting
    // a drag. Resolve the current snap against the latest measurements.
    if (gesture.y.get() !== rest() || (point === null && wasOpen)) move(point, 'drag')
  }
  function remeasure() {
    if (ended) return
    if (!intact()) {
      dispose()
      return
    }
    fresh = shown()
    if (!fresh) return
    const next = measure()
    const changed = JSON.stringify(next) !== JSON.stringify(geometry)
    geometry = next
    spoken.reset()
    styles.set('top', `${geometry.top}px`)
    styles.set('height', `${geometry.height + geometry.extension}px`)
    if (changed) gesture?.updateBounds(bounds())
    attr('aria-valuemax', String(Math.round(geometry.height)))
    if (entering) {
      entering = false
      styles.set('visibility', 'hidden')
      gesture?.jumpTo({ y: geometry.closedY })
      move(point, 'program')
      host.scheduler.add(reveal)
    } else if (changed) move(point, 'program', true)
    else display()
  }
  function dispose() {
    if (ended) return
    ended = true
    keyboard.dispose()
    host.scheduler.remove(reveal)
    // Restore geometry while the binding still owns its geometry lease.
    styles.restore()
    binding?.dispose()
    gesture?.dispose()
    for (const cleanup of off.splice(0).reverse()) cleanup()
    for (const restore of attributes.values()) restore()
    backdropStyles?.restore()
  }
  const ordered = () => [...geometry.stops].sort((a, b) => a.height - b.height)
  const expand = (cause: SheetChangeCause) =>
    move(
      ordered().find((s) => s.height > control.visibleHeight + 1)?.point ??
        ordered().at(-1)!.point,
      cause,
    )
  const collapse = (cause: SheetChangeCause) =>
    move(
      ordered()
        .reverse()
        .find((s) => s.height < control.visibleHeight - 1)?.point ?? ordered()[0]!.point,
      cause,
    )
  const dismiss = (cause: SheetChangeCause) => {
    if (options.dismissible !== false) move(null, cause)
  }
  const control: WebBottomSheet = {
    execution: 'gestures',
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
      return gesture ? Math.max(0, geometry.height - gesture.y.get()) : 0
    },
    open(next = ordered()[0]!.point) {
      move(next, 'program')
    },
    snapTo: (next) => move(next, 'program'),
    expand: () => expand('program'),
    collapse: () => collapse('program'),
    dismiss: () => dismiss('program'),
    remeasure,
    pause() {
      if (!ended) {
        held = true
        gesture?.pause()
        keyboard.pause()
      }
    },
    play() {
      if (!ended) {
        held = false
        keyboard.play()
        gesture?.play()
        finishContact()
      }
    },
    cancel() {
      if (!ended) move(point, 'program')
    },
    dispose,
    retainUnrendered: intact,
  }
  try {
    off.push(effectOwnership(panel, 'sheet', host, dispose))
    styles.set('position', 'absolute')
    styles.set('left', '0px')
    styles.set('right', '0px')
    styles.set('margin', '0px')
    styles.set('box-sizing', 'border-box')
    styles.set('visibility', 'hidden')
    attr('role', 'slider')
    attr('tabindex', '0')
    attr('aria-orientation', 'vertical')
    attr('aria-valuemin', '0')
    attr('aria-label', setup.label)
    gesture = host.gestures(panel, {
      pan: { axis: 'y', bounds: bounds() },
      initial: { y: geometry.closedY },
      spring: options.spring,
      scroll: options.scrollView ? { element: options.scrollView, axis: 'y' } : undefined,
      onContactStart() {
        contactOwnsSnap = true
      },
      onEnd(event) {
        move(
          releaseStop(geometry, event.y, event.velocityY, options.dismissible !== false)
            ?.point ?? null,
          'drag',
        )
      },
      onContactEnd: finishContact,
      onSettled: settled,
    })
    binding = host.bindLayer(panel, { y: gesture.y }, host.layer('sheet'))
    off.push(gesture.y.subscribe(display))
    const key = (event: KeyboardEvent) => {
      if (held || event.defaultPrevented) return
      sheetKey(event, {
        expand,
        collapse,
        first: () => move(ordered()[0]!.point, 'accessibility'),
        last: () => move(ordered().at(-1)!.point, 'accessibility'),
        dismiss,
      })
    }
    options.handle.addEventListener('keydown', key)
    off.push(() => options.handle.removeEventListener('keydown', key))
    const click = () => {
      if (!held) dismiss('backdrop')
    }
    options.backdrop?.addEventListener('click', click)
    off.push(() => options.backdrop?.removeEventListener('click', click))
    const observer = new view.ResizeObserver(remeasure)
    observer.observe(options.host)
    if (options.content) observer.observe(options.content)
    off.push(
      () => observer.disconnect(),
      host.register(panel, control, () => {
        if (!intact()) dispose()
        // Hiding the host cancels the recognizer's spring; finish it where it was going.
        else if (!shown() && gesture && gesture.y.get() !== rest())
          move(point, 'program', true)
      }),
    )
    remeasure()
    display()
    registerGestureEndpoints(control, (kind) => gestureEndpoint(gesture, kind))
    return control
  } catch (error) {
    dispose()
    throw error
  }
}
