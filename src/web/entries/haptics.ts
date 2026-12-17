import { contextOf, type WebMotion } from '../context.js'
import { requestHaptic, type HapticStyle, type WebHapticResult } from '../haptics.js'

/** Request one immediate impact. No timer, pending import or playback owner. */
export function haptic(motion: WebMotion, style: HapticStyle): WebHapticResult {
  const { host } = contextOf(motion)
  if (typeof style !== 'string')
    throw new TypeError('A haptic request needs an impact style.')
  if ('suspended' in motion && (motion.suspended || motion.disposed))
    throw new Error('A haptic needs an active motion scope.')
  const { engine, core } = host
  if (engine) {
    engine.assert()
    return requestHaptic(style, {
      document: engine.document,
      reduced: () => engine.reduced(),
    })
  }
  core!.assert()
  return requestHaptic(style, {
    document: core!.document,
    reduced: () => core!.runtime.reducedMotion(),
  })
}
