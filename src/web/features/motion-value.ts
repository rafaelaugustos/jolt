import { createMotionValue } from '../motion-values.js'
import type { WebRuntime } from '../runtime.js'
import { engineValues } from '../value-host.js'
import { installValues } from '../value-system.js'

export function motionValue(runtime: WebRuntime, initial: number) {
  runtime.assert()
  installValues(runtime)
  return createMotionValue(engineValues(runtime), initial)
}
