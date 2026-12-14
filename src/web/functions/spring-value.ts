import type { WebMotion } from '../context.js'
import { createSpringValue } from '../features/spring-value.js'
import type { WebSpringOptions, WebSpringValue } from '../spring-value.js'
import type { WebReadableValue } from '../value.js'
import { valueFeature } from '../value-host.js'

export function springValue(
  motion: WebMotion,
  source: WebReadableValue,
  options?: WebSpringOptions,
): WebSpringValue
export function springValue(motion: WebMotion, ...args: unknown[]) {
  return valueFeature(motion, (values) =>
    createSpringValue(
      values,
      args[0] as WebReadableValue,
      args[1] as WebSpringOptions | undefined,
    ),
  )
}
