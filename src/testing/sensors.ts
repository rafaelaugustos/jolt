import type { Sensor } from '../sensors/index.js'
import { sensorDriver } from '../sensors/native.js'
import {
  validateSensorSamples,
  type SensorSample,
  type SensorReplay,
  type SensorReplayOptions,
} from '../core/sensor-replay.js'
export type {
  SensorSample,
  SensorReplay,
  SensorReplayOptions,
} from '../core/sensor-replay.js'
/** Play finite test inputs through the native sensor pipeline; hardware is detached during playback. */
export function replaySensor(
  source: Sensor,
  samples: readonly SensorSample[],
  options: SensorReplayOptions = {},
): SensorReplay {
  const checked = validateSensorSamples(source.kind, samples)
  if (options.manual !== undefined && typeof options.manual !== 'boolean')
    throw new TypeError('manual must be boolean.')
  return sensorDriver(source).replay(JSON.stringify(checked), options)
}
