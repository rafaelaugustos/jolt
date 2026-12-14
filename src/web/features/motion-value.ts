import type { WebRuntime } from '../runtime.js'
import { MotionInputNode } from '../value.js'
import { engineValues, valueHandle, type ValueHost } from '../value-host.js'
import { installValues } from '../value-system.js'

export function createMotionValue(values: ValueHost, initial: number) {
  const node: MotionInputNode = new MotionInputNode(
    values.share.scheduler,
    initial,
    values.report,
    () => values.share.values.delete(node),
  )
  return valueHandle(values, node, node.handle())
}

export function motionValue(runtime: WebRuntime, initial: number) {
  runtime.assert()
  installValues(runtime)
  return createMotionValue(engineValues(runtime), initial)
}
