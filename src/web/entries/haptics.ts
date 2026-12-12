import { call, use, type WebMotion } from '../context.js'
import { haptic as hapticInPlatform } from '../features/platform.js'

export function haptic(
  motion: WebMotion,
  style: import('../haptics.js').HapticStyle,
): import('../haptics.js').WebHapticResult
export function haptic(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(hapticInPlatform, runtime, args))
}
