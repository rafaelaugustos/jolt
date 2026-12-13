import { type WebDecayVelocity, type WebDecayOptions, decayPlans } from '../decay.js'
import type { WebRuntime } from '../runtime.js'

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
