import type {
  DesktopAnimation,
  DesktopMotion,
  DesktopProperty,
  DesktopTransition,
  DesktopValues,
} from './finite.js'
import { onDisplayFrame } from './appkit-clock.js'
import { pointerSource } from './appkit-region.js'

const api = globalThis as any
interface InteractionOptions {
  pressed?: DesktopValues
  hover?: DesktopValues
  transition?: DesktopTransition
}
export function interactionSurface(
  owner: DesktopMotion,
  options: InteractionOptions = {},
) {
  const view = owner.target as any
  const pressed = options.pressed ?? { scale: 0.96 },
    hover = options.hover ?? {}
  const keys = new Set([...Object.keys(pressed), ...Object.keys(hover)])
  let rest: DesktopValues | undefined, active: DesktopAnimation | undefined
  let releaseWatch: (() => void) | undefined
  let down = false,
    over = false,
    disposed = false
  function paint() {
    if (disposed) return
    const enabled = view.enabled !== false && view.window && !view.hidden
    const state = enabled && (down || over)
    if (!state && !rest) return
    if (!rest)
      rest = Object.fromEntries(
        [...keys].flatMap((k) =>
          k === 'scale'
            ? [
                ['scaleX', owner.read('scaleX')],
                ['scaleY', owner.read('scaleY')],
              ]
            : [[k, owner.read(k as DesktopProperty)]],
        ),
      )
    const pose = { ...rest }
    const apply = (values: DesktopValues) => {
      if (values.scale !== undefined) {
        pose.scaleX = values.scale
        pose.scaleY = values.scale
      }
      for (const key of Object.keys(values) as (keyof DesktopValues)[])
        if (key !== 'scale') pose[key] = values[key]
    }
    if (state && over) apply(hover)
    if (state && down) apply(pressed)
    if (owner.reducedMotion)
      for (const key of Object.keys(pose) as (keyof DesktopValues)[])
        if (key !== 'opacity') pose[key] = rest[key]
    if (Object.keys(pose).length)
      active = owner.animate(
        pose,
        options.transition ?? {
          type: 'spring',
          duration: down ? 200 : 420,
          bounce: down ? 0 : 0.2,
        },
      )
    if (!state) rest = undefined
  }
  const offPointer = pointerSource(view).subscribe((point) => {
    const inside = point !== null
    if (over === inside && !(down && !inside)) return
    over = inside
    if (!inside) down = false
    paint()
  })
  const mask = api.NSEventMask,
    type = api.NSEventType
  const monitor = api.NSEvent.addLocalMonitorForEventsMatchingMaskHandler(
    mask.LeftMouseDown | mask.LeftMouseUp | mask.KeyDown | mask.KeyUp,
    (event: any) => {
      if (disposed || event.windowNumber !== view.window?.windowNumber) return event
      const key = event.type === type.KeyDown || event.type === type.KeyUp
      if (key) {
        if (
          ![' ', '\r'].includes(String(event.charactersIgnoringModifiers)) ||
          view.window.firstResponder !== view
        )
          return event
        if (event.ARepeat) return event
      } else if (event.type === type.LeftMouseDown) {
        const content = view.window.contentView
        const hit = content.hitTest(
          content.convertPointFromView(event.locationInWindow, null),
        )
        if (hit !== view && !hit?.isDescendantOf?.(view)) return event
      }
      const next = event.type === type.KeyDown || event.type === type.LeftMouseDown
      if (next !== down && (!next || view.enabled !== false)) {
        down = next
        paint()
        releaseWatch?.()
        releaseWatch = undefined
        if (next && !key)
          releaseWatch = onDisplayFrame(view, () => {
            if (api.NSEvent.pressedMouseButtons & 1) return
            releaseWatch?.()
            releaseWatch = undefined
            if (down) {
              down = false
              paint()
            }
          })
      }
      return event
    },
  )
  const center = api.NSNotificationCenter.defaultCenter
  function reset() {
    if (!down && !over) return
    down = false
    over = false
    releaseWatch?.()
    releaseWatch = undefined
    paint()
  }
  // Removing an NSView under a stationary pointer need not deliver mouseExited:.
  const update = center.addObserverForNameObjectQueueUsingBlock(
    'NSWindowDidUpdateNotification',
    view.window,
    null,
    () => {
      if (!view.window || view.hidden || view.enabled === false) reset()
    },
  )
  const resign = center.addObserverForNameObjectQueueUsingBlock(
    'NSWindowDidResignKeyNotification',
    view.window,
    null,
    reset,
  )
  const close = center.addObserverForNameObjectQueueUsingBlock(
    'NSWindowWillCloseNotification',
    view.window,
    null,
    dispose,
  )
  function dispose() {
    if (disposed) return
    disposed = true
    down = false
    over = false
    releaseWatch?.()
    offPointer()
    api.NSEvent.removeMonitor(monitor)
    center.removeObserver(resign)
    center.removeObserver(update)
    center.removeObserver(close)
    active?.stop()
    if (rest && Object.keys(rest).length) owner.animate(rest, { reducedMotion: true })
  }
  return {
    dispose,
    get pressed() {
      return down
    },
    get hovered() {
      return over
    },
  }
}
export function press(
  owner: DesktopMotion,
  pressed: DesktopValues = { scale: 0.96 },
  transition?: DesktopTransition,
) {
  return interactionSurface(owner, { pressed, transition }).dispose
}
