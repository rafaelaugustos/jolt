import {
  type WebKeyboardState,
  createKeyboardSubscription,
  type WebKeyboardOptions,
  createKeyboardFollower,
} from '../keyboard.js'
import type { WebRuntime } from '../runtime.js'
import { platformHost } from './hosts.js'
import { motionValue } from './motion-value.js'
import { bindInLayer } from './values.js'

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
