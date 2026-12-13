import type { WebRuntime } from '../runtime.js'
import { MotionInputNode } from '../value.js'
import { valueHandle } from './values.js'

export function motionValue(runtime: WebRuntime, initial: number) {
  runtime.assert()
  const node = new MotionInputNode(runtime.scheduler, initial, runtime.report, () =>
    runtime.values.delete(node),
  )
  return valueHandle(runtime, node, node.handle())
}
