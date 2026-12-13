import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { sensor as sensorInPlatform } from '../features/platform.js'

export function sensor(
  motion: WebMotion,
  kind: 'rotation',
  options?: import('../sensors.js').WebSensorOptions,
): import('../sensors.js').WebRotationSensor
export function sensor<K extends import('../../core/sensor-kinds.js').VectorSensorKind>(
  motion: WebMotion,
  kind: K,
  options?: import('../sensors.js').WebSensorOptions,
): import('../sensors.js').WebVectorSensor<K>
export function sensor(
  motion: WebMotion,
  kind: import('../sensors.js').WebSensorKind,
  options?: import('../sensors.js').WebSensorOptions,
): import('../sensors.js').WebRotationSensor | import('../sensors.js').WebVectorSensor
export function sensor(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(sensorInPlatform, runtime, args))
}
