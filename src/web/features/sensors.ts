import type { WebRuntime } from '../runtime.js'
import {
  type WebSensorOptions,
  type WebSensorKind,
  createSensor,
  SensorValueNode,
} from '../sensors.js'
import { platformHost } from './hosts.js'
import { valueHandle } from './values.js'

export function sensor(
  runtime: WebRuntime,
  kind: 'rotation',
  options?: WebSensorOptions,
): import('../sensors.js').WebRotationSensor

export function sensor<K extends import('../../core/sensor-kinds.js').VectorSensorKind>(
  runtime: WebRuntime,
  kind: K,
  options?: WebSensorOptions,
): import('../sensors.js').WebVectorSensor<K>

export function sensor(
  runtime: WebRuntime,
  kind: WebSensorKind,
  options?: WebSensorOptions,
): import('../sensors.js').WebRotationSensor | import('../sensors.js').WebVectorSensor

export function sensor(
  runtime: WebRuntime,
  kind: WebSensorKind,
  options: WebSensorOptions = {},
) {
  runtime.assert()
  return createSensor(kind, options, platformHost(runtime), (initial) => {
    const node = new SensorValueNode(runtime.scheduler, initial, runtime.report, () =>
      runtime.values.delete(node),
    )
    return { node, value: valueHandle(runtime, node, node.readableHandle()) }
  })
}
