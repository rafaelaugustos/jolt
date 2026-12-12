import type { HapticStyle } from '../../core/haptic.js'
import { requestHaptic } from '../haptics.js'
import {
  type WebKeyboardState,
  createKeyboardSubscription,
  type WebKeyboardOptions,
  createKeyboardFollower,
} from '../keyboard.js'
import type { WebRuntime } from '../runtime.js'
import {
  type WebSensorOptions,
  type WebSensorKind,
  createSensor,
  SensorValueNode,
} from '../sensors.js'
import { platformHost, effectHost } from './hosts.js'
import { valueHandle, motionValue, bindInLayer } from './values.js'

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

export function haptic(runtime: WebRuntime, style: HapticStyle) {
  runtime.assert()
  return requestHaptic(style, effectHost(runtime))
}

export function onKeyboard(
  runtime: WebRuntime,
  callback: (state: WebKeyboardState) => void,
) {
  runtime.assert()
  return createKeyboardSubscription(callback, {
    ...platformHost(runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
}

export function followKeyboard(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebKeyboardOptions = {},
) {
  runtime.assert()
  return createKeyboardFollower(target, options, {
    ...platformHost(runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
}
