import type { ReorderKey } from '../../core/reorder.js'
import { type WebReorderOptions, createReorder } from '../reorder.js'
import type { WebRuntime } from '../runtime.js'
import { interactionHost } from './hosts.js'
import { animateLayout } from './layout.js'
import { motionValue } from './motion-value.js'
import { bindInLayer } from './values.js'

export function reorder<K extends ReorderKey>(
  runtime: WebRuntime,
  container: HTMLElement,
  options: WebReorderOptions<K>,
) {
  runtime.assert()
  runtime.targets(container)
  if (
    runtime.reorderInputs.has(container) &&
    !runtime.reorderInputs.get(container)!.disposed
  )
    throw new Error('The list already has reorder input.')
  const handle = createReorder(container, options, {
    ...interactionHost(runtime),
    animateLayout: animateLayout.bind(undefined, runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
  runtime.reorderInputs.set(container, handle)
  return handle
}
