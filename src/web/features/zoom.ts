import { gestures } from './gestures.js'
import { motionValue } from './motion-value.js'
import { bindInLayer } from './values.js'
import type { WebRuntime } from '../runtime.js'
import { type WebZoomableOptions, createZoomable } from '../zoomable.js'
import { interactionHost } from './hosts.js'

export function zoomable(
  runtime: WebRuntime,
  image: HTMLImageElement,
  options: WebZoomableOptions = {},
) {
  runtime.assert()
  runtime.targets(image)
  if (runtime.zoomInputs.has(image) && !runtime.zoomInputs.get(image)!.disposed)
    throw new Error('The image already has zoom input.')
  const handle = createZoomable(image, options, {
    ...interactionHost(runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    gestures: gestures.bind(undefined, runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
  runtime.zoomInputs.set(image, handle)
  return handle
}
