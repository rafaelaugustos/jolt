import type { WebMotion } from '../context.js'
import { bindValues } from '../bindings.js'
import { createMotionValue } from '../features/motion-value.js'
import { valueFeature } from '../value-host.js'
import { createValuePlayer } from '../value-player.js'
import type { WebMotionValue, WebBindings, WebBinding } from '../value.js'

export function motionValue(motion: WebMotion, initial: number): WebMotionValue
export function motionValue(motion: WebMotion, ...args: unknown[]) {
  return valueFeature(
    motion,
    (values) => {
      values.share.valuePlayer ??= createValuePlayer(values)
      return createMotionValue(values, args[0] as number)
    },
    true,
  )
}

export function bind(
  motion: WebMotion,
  target: HTMLElement,
  values: WebBindings,
): WebBinding
export function bind(motion: WebMotion, ...args: unknown[]) {
  return valueFeature(motion, (_, host) => {
    const binding = bindValues(host, args[0] as HTMLElement, args[1] as WebBindings)
    return { dispose: binding.dispose }
  })
}
