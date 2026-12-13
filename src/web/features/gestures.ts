import { type WebGesturesOptions, createGestures } from '../gestures.js'
import type { WebRuntime } from '../runtime.js'
import { interactionHost } from './hosts.js'
import { motionValue } from './motion-value.js'

export function gestures(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebGesturesOptions = {},
) {
  runtime.assert()
  runtime.targets(target)
  if (
    runtime.drags.has(target) ||
    (!runtime.gestureInputs.get(target)?.disposed && runtime.gestureInputs.has(target))
  )
    throw new Error('The surface already has gesture input.')
  const handle = createGestures(target, options, {
    ...interactionHost(runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
  runtime.gestureInputs.set(target, handle)
  return handle
}
