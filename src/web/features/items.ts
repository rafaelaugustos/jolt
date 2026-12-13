import {
  type WebItem,
  type WebItemsOptions,
  type WebItemsAnimation,
  createItemsAnimation,
} from '../items.js'
import { prepare } from '../plan.js'
import type { WebRuntime } from '../runtime.js'
import type { Keyframes, SpringName } from '../types.js'

export function animateItems(
  runtime: WebRuntime,
  items: readonly WebItem[],
  animation: Keyframes | string = 'fadeInUp',
  options: WebItemsOptions | SpringName = {},
): WebItemsAnimation {
  runtime.assert()
  let controller: WebItemsAnimation | undefined
  controller = createItemsAnimation(items, animation, options, {
    document: runtime.document,
    assert: () => runtime.assert(),
    alive: () => !runtime.disposed,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    prepare: (input, frames, transition) => {
      const targets = runtime.targets(input)
      const plans = prepare(frames, transition, runtime.presets, targets.length)
      const compiled = runtime.compileElements(targets, plans, runtime.now())
      if (
        compiled.some((surface) =>
          surface.plans.some(({ track }) => !Number.isFinite(track.end)),
        )
      )
        throw new RangeError('Item entrances must have finite duration.')
      return (index, settle) => {
        const tracks = plans[index]!
        const instant = settle
          ? tracks.map((plan) => ({
              ...plan,
              transition: {
                ...plan.transition,
                curve: {
                  type: 'tween' as const,
                  duration: 0,
                  ease: [(t: number) => t],
                  times: undefined,
                },
                delay: 0,
              },
            }))
          : tracks
        return runtime.play(targets[index]!, frames, undefined, undefined, [instant])
      }
    },
    forget: () => {
      if (controller) runtime.itemAnimations.delete(controller)
    },
  })
  runtime.itemAnimations.add(controller)
  return controller
}
