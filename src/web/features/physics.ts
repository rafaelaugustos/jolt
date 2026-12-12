import { bindInLayer, motionValue } from './values.js'
import { type WebDecayVelocity, type WebDecayOptions, decayPlans } from '../decay.js'
import {
  type WebCircleBody,
  type WebPhysicsOptions,
  createPhysicsWorld,
} from '../physics.js'
import type { WebRuntime } from '../runtime.js'
import { platformHost } from './hosts.js'

export function decay(
  runtime: WebRuntime,
  target: HTMLElement | readonly HTMLElement[],
  velocity: WebDecayVelocity,
  options?: WebDecayOptions,
) {
  runtime.assert()
  const targets = runtime.targets(target),
    plans = decayPlans(velocity, options)
  return runtime.play(
    targets,
    {},
    undefined,
    undefined,
    targets.map(() => plans),
  )
}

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
