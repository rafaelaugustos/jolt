import type { WebRuntime } from '../runtime.js'
import { type WebSpringOptions, SpringValueNode } from '../spring-value.js'
import type { WebReadableValue } from '../value.js'
import { engineValues, valueHandle, type ValueHost } from '../value-host.js'
import { installValues } from '../value-system.js'

export function createSpringValue(
  values: ValueHost,
  source: WebReadableValue,
  options: WebSpringOptions = {},
) {
  const input = values.share.nodes.get(source)
  if (!input || input.disposed || input.kind !== 'number')
    throw new TypeError(
      'A continuous spring requires a live input motion value from this runtime.',
    )
  const node: SpringValueNode = new SpringValueNode(
    values.share.scheduler,
    input,
    options,
    () => ({ reduced: values.reduced(), timeScale: values.timeScale() }),
    values.report,
    () => values.share.values.delete(node),
  )
  return valueHandle(values, node, node.springHandle())
}

export function springValue(
  runtime: WebRuntime,
  source: WebReadableValue,
  options: WebSpringOptions = {},
) {
  runtime.assert()
  installValues(runtime)
  return createSpringValue(engineValues(runtime), source, options)
}
