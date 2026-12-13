import type { WebRuntime } from '../runtime.js'
import {
  type WebSizeValues,
  type WebSizeOptions,
  validateSize,
  SizeOperation,
} from '../size.js'
import type { SpringName } from '../types.js'

export function animateSize(
  runtime: WebRuntime,
  target: HTMLElement,
  values: WebSizeValues,
  changeOrOptions?: (() => void) | WebSizeOptions | SpringName,
  options?: WebSizeOptions | SpringName,
) {
  runtime.assert()
  runtime.targets(target)
  const change = typeof changeOrOptions === 'function' ? changeOrOptions : undefined
  const config = change
    ? options
    : (changeOrOptions as WebSizeOptions | SpringName | undefined)
  validateSize(values, change, config)
  let operation: SizeOperation | undefined
  operation = new SizeOperation(
    target,
    { ...values },
    change,
    config,
    {
      scheduler: runtime.scheduler,
      settings: () => ({
        timeScale: runtime.settings.timeScale,
        reducedMotion: runtime.reduced(),
      }),
      geometry: (target) => runtime.geometryLease(target),
      forget: () => {
        if (runtime.sizes.get(target) === operation) runtime.sizes.delete(target)
      },
    },
    runtime.sizes.get(target),
  )
  runtime.sizes.set(target, operation)
  return operation
}
