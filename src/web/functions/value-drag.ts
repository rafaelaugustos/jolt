import type { WebMotion } from '../context.js'
import { dragOptions, type WebDragOptions, type WebDrag } from '../drag.js'
import { inputRegistry } from '../input-registry.js'
import { MotionInputNode, type WebMotionValue } from '../value.js'
import { attachValueDrag } from '../value-drag.js'
import { valueFeature } from '../value-host.js'

const registryOf = /* @__PURE__ */ inputRegistry<ReturnType<typeof attachValueDrag>>(
  (engine, element, entry) => engine.drags.set(element, entry),
)

export type WebValueDragOptions = WebDragOptions & {
  value: WebMotionValue
  axis: 'x' | 'y'
  release?: 'spring'
}

/** One borrowed number with spring release. Bind it to choose what moves. */
export function dragValue(
  motion: WebMotion,
  target: HTMLElement,
  options: WebValueDragOptions,
): WebDrag {
  return valueFeature(motion, (values, host) => {
    const config = dragOptions(options)
    const { axis, value } = config
    if (!value || axis === 'both' || config.release === 'decay')
      throw new TypeError('A value drag requires a motion value and spring release.')
    const source = values.share.nodes.get(value)
    if (!(source instanceof MotionInputNode) || source.disposed)
      throw new TypeError('Expected a live motion value from this runtime.')
    const { engine, core } = host
    if (engine) engine.targets(target)
    else core!.check(target, { x: 0 }, { duration: 0 })
    const registry = engine ? undefined : registryOf(core!)
    const other = engine?.gestureInputs.get(target)
    if ((engine?.drags ?? registry!.bindings).has(target) || (other && !other.disposed))
      throw new Error('The surface already has drag input.')
    const input = attachValueDrag(
      target,
      config,
      source,
      values.share.scheduler,
      values.report,
      (point, velocity) => {
        const owner = host.engine ?? core!.runtime
        return owner.animate(value, point[axis], {
          type: 'spring',
          ...config.spring,
          velocity: velocity[axis],
        })
      },
      () => {
        if (host.engine) {
          host.engine.drags.delete(target)
          host.engine.observe()
        } else registry!.set(target, null)
      },
    )
    if (engine) {
      engine.drags.set(target, input)
      engine.observe()
    } else registry!.set(target, input)
    return input.handle
  })
}
