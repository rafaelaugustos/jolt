import { type WebSpringOptions, SpringValueNode } from './spring-value.js'
import { MotionInputNode, type WebReadableValue } from './value.js'
import { valueHandle, type ValueHost } from './value-host.js'

export function createMotionValue(values: ValueHost, initial: number) {
  const node: MotionInputNode = new MotionInputNode(
    values.share.scheduler,
    initial,
    values.report,
    () => values.share.values.delete(node),
  )
  return valueHandle(values, node, node.handle())
}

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
