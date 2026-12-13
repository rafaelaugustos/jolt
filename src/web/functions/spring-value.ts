import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { springValue as springValueInSpringValue } from '../features/spring-value.js'
import type { WebSpringOptions, WebSpringValue } from '../spring-value.js'
import type { WebReadableValue } from '../value.js'

export function springValue(
  motion: WebMotion,
  source: WebReadableValue,
  options?: WebSpringOptions,
): WebSpringValue
export function springValue(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(springValueInSpringValue, runtime, args))
}
