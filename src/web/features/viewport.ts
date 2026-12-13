import { prepareArrival, delayPlans } from '../arrival.js'
import type { WebRuntime } from '../runtime.js'
import {
  type WebViewportOptions,
  type WebViewportEntrance,
  createViewportEntrance,
} from '../viewport.js'

export function viewportEnter(
  runtime: WebRuntime,
  target: HTMLElement | readonly HTMLElement[],
  options: WebViewportOptions = {},
): WebViewportEntrance {
  runtime.assert()
  if (!options || typeof options !== 'object')
    throw new TypeError('Expected viewport options.')
  const targets = runtime.targets(target)
  const frames = options.keyframes ?? 'fadeInUp'
  const { plans, stagger } = prepareArrival(frames, options.transition, runtime.presets)
  let controller: WebViewportEntrance | undefined
  controller = createViewportEntrance(targets, options, {
    document: runtime.document,
    alive: () => !runtime.disposed,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    stagger,
    play: (index, delay) =>
      runtime.play(targets[index]!, frames, undefined, undefined, [
        delayPlans(plans, delay),
      ]),
    forget: () => {
      if (controller) runtime.viewportEntrances.delete(controller)
    },
  })
  runtime.viewportEntrances.add(controller)
  return controller
}
