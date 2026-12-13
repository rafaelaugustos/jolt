import { checkStagger } from '../core/stagger.js'
import { type Plan, preparation } from './plan.js'
import type { AnimateOptions, Keyframes, Preset, SpringName } from './types.js'

/** One target's plans before stagger, and the stagger for the targets that enter together. */
export function prepareArrival(
  animation: Keyframes | string,
  options: AnimateOptions | SpringName | undefined,
  presets: ReadonlyMap<string, Preset>,
) {
  const { stagger, plan } = preparation(animation, options, presets, false)
  return { plans: plan(0), stagger: checkStagger(stagger) }
}

/** A copy of prepared plans that starts `delay` milliseconds later. */
export function delayPlans(plans: readonly Plan[], delay: number): Plan[] {
  return plans.map((plan) => ({
    ...plan,
    frames: [...plan.frames],
    transition: { ...plan.transition, delay: plan.transition.delay + delay },
  }))
}
