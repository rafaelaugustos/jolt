import type { WebRuntime } from '../runtime.js'
import { type WebSpringOptions, SpringValueNode } from '../spring-value.js'
import type { WebReadableValue } from '../value.js'
import { valueHandle } from './values.js'

export function springValue(
  runtime: WebRuntime,
  source: WebReadableValue,
  options: WebSpringOptions = {},
) {
  runtime.assert()
  const input = runtime.nodes.get(source)
  if (!input || input.disposed || input.kind !== 'number')
    throw new TypeError(
      'A continuous spring requires a live input motion value from this runtime.',
    )
  const node = new SpringValueNode(
    runtime.scheduler,
    input,
    options,
    () => ({ reduced: runtime.reduced(), timeScale: runtime.settings.timeScale }),
    runtime.report,
    () => runtime.values.delete(node),
  )
  return valueHandle(runtime, node, node.springHandle())
}
