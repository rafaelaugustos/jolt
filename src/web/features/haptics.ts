import type { HapticStyle } from '../../core/haptic.js'
import { requestHaptic } from '../haptics.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function haptic(runtime: WebRuntime, style: HapticStyle) {
  runtime.assert()
  return requestHaptic(style, effectHost(runtime))
}
