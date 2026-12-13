import {
  type WebPointerOptions,
  type WebPointerFollow,
  createPointerFollow,
} from '../pointer.js'
import type { WebRuntime } from '../runtime.js'

export function pointerFollow(
  runtime: WebRuntime,
  region: HTMLElement,
  options: WebPointerOptions = {},
): WebPointerFollow {
  runtime.assert()
  runtime.targets(region)
  let controller: WebPointerFollow | undefined
  controller = createPointerFollow(region, options, {
    runtime: runtime,
    scheduler: runtime.scheduler,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    forget: () => {
      if (controller) runtime.pointerFollowers.delete(controller)
    },
  })
  runtime.pointerFollowers.add(controller)
  return controller
}
