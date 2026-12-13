import { motionValue } from './motion-value.js'
import { bindInLayer } from './values.js'
import {
  type WebCircleBody,
  type WebPhysicsOptions,
  createPhysicsWorld,
} from '../physics.js'
import type { WebRuntime } from '../runtime.js'
import { platformHost } from './hosts.js'

export function physicsWorld(
  runtime: WebRuntime,
  container: HTMLElement,
  bodies: readonly WebCircleBody[],
  options: WebPhysicsOptions = {},
) {
  runtime.assert()
  return createPhysicsWorld(container, bodies, options, {
    ...platformHost(runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
}
