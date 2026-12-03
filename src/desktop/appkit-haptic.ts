import { resolveHaptic, type HapticStyle } from '../core/haptic.js'
import { invokeAppKit, reducedMotion } from './appkit-clock.js'
const api = globalThis as any
export interface AppKitHapticResult {
  backend: 'feedback' | 'none'
  status: 'requested' | 'unavailable' | 'blocked' | 'disabled'
}
/** AppKit has no acknowledgement of tactile delivery. Limit requests to a
 * pressure-capable contact reported by the current input event. */
export function haptic(
  style: HapticStyle,
  options: { view?: object; event?: object } = {},
): AppKitHapticResult {
  if (typeof style !== 'string' || !resolveHaptic(style))
    throw new TypeError('Unknown haptic style.')
  const performer = api.NSHapticFeedbackManager?.defaultPerformer
  if (!performer) return { backend: 'none', status: 'unavailable' }
  if (reducedMotion()) return { backend: 'feedback', status: 'disabled' }
  const app = api.NSApplication.sharedApplication
  const view = options.view as any
  if (!app.active || (view && (!view.window?.keyWindow || view.hidden)))
    return { backend: 'feedback', status: 'blocked' }
  const event = (options.event as any) ?? app.currentEvent
  if (
    event?.type !== api.NSEventType.Pressure ||
    !(event.stage > 0) ||
    !api.NSEvent.pressedMouseButtons
  )
    return { backend: 'feedback', status: 'unavailable' }
  const selector = 'performFeedbackPattern:performanceTime:'
  if (!performer.respondsToSelector(selector))
    return { backend: 'none', status: 'unavailable' }
  invokeAppKit(performer, selector, [
    [api.interop.types.int64, { light: 0, medium: 1, heavy: 2 }[style]],
    [api.interop.types.uint64, 1],
  ])
  return { backend: 'feedback', status: 'requested' }
}

declare const performance: { now(): number }
declare function setTimeout(fn: () => void, ms: number): unknown
declare function clearTimeout(timer: unknown): void

/** Follow the presented playback time across handle pauses and scope suspension. */
export function arrivalFeedback(view: object, style: HapticStyle, arrival: number) {
  let elapsed = 0,
    started = 0,
    running = false,
    stopped = false,
    timer: unknown
  function stop() {
    stopped = true
    running = false
    clearTimeout(timer)
  }
  function fire() {
    if (stopped) return
    stop()
    haptic(style, { view })
  }
  return {
    update(held: boolean) {
      if (stopped || held === !running) return
      if (held) {
        elapsed += performance.now() - started
        running = false
        clearTimeout(timer)
      } else {
        running = true
        started = performance.now()
        timer = setTimeout(fire, Math.max(0, arrival - elapsed))
      }
    },
    stop,
    finish: fire,
  }
}
