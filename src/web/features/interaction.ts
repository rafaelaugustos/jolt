import type { MotionDocument } from '../../core/description.js'
import {
  type WebInteractionOptions,
  type WebInteractionGraph,
  createInteractionGraph,
} from '../interaction-graph.js'
import type { WebRuntime } from '../runtime.js'
import { interactionHost } from './hosts.js'
import { motionValue } from './motion-value.js'
import { bind } from './values.js'

export function interaction(
  runtime: WebRuntime,
  document: MotionDocument,
  name: string,
  elements: Readonly<Record<string, HTMLElement>>,
  options: WebInteractionOptions = {},
): WebInteractionGraph {
  runtime.assert()
  runtime.targets([...new Set(Object.values(elements ?? {}))])
  return createInteractionGraph(document, name, elements, options, {
    ...interactionHost(runtime),
    motionValue: motionValue.bind(undefined, runtime),
    bind: bind.bind(undefined, runtime),
  })
}
