import type { PackedGraph } from '../../core/interaction-program.js'
import { compileInteraction } from '../../core/interaction-graph.js'
import { bindValues, checkTarget } from '../bindings.js'
import { contextOf, type WebMotion } from '../context.js'
import { createMotionValue } from '../motion-values.js'
import { lifecycleFeature } from '../scroll-sheet-host.js'
import { valueHostOf } from '../value-host.js'
import { createInteractionGraph } from '../interaction-graph.js'
import type { MotionDocument } from '../../core/description.js'
import type {
  WebInteractionOptions,
  WebInteractionGraph,
  WebInteractionInput,
} from '../interaction-graph.js'
import type {
  InteractionAccessibility,
  InteractionAccessibilityActions,
  InteractionAccessibilityOptions,
  InteractionTargetOptions,
} from '../../core/interaction-control.js'

export type {
  InteractionAccessibility,
  InteractionAccessibilityActions,
  InteractionAccessibilityOptions,
  InteractionTargetOptions,
  WebInteractionOptions,
  WebInteractionGraph,
  WebInteractionInput,
  MotionDocument,
  PackedGraph,
}

/**
 * Run interaction `name` of a motion document on these elements. Pointer input, springs,
 * release rules and bindings run in the runtime's frame loop; only declared events call back.
 */
export function interaction(
  motion: WebMotion,
  document: MotionDocument,
  name: string,
  elements: Readonly<Record<string, HTMLElement>>,
  options: WebInteractionOptions = {},
): WebInteractionGraph {
  return run(motion, document, name, elements, options, compileInteraction)
}

/** Build plugin target for fixed graphs without dynamic parameters or accessible controls. */
export function packedInteraction(
  motion: WebMotion,
  graph: PackedGraph,
  elements: Readonly<Record<string, HTMLElement>>,
  options: WebInteractionOptions = {},
): Omit<WebInteractionGraph, 'update'> {
  return run(motion, { version: 1 }, '', elements, options, () => graph.compiled)
}

function run(
  motion: WebMotion,
  document: MotionDocument,
  name: string,
  elements: Readonly<Record<string, HTMLElement>>,
  options: WebInteractionOptions,
  pack: typeof compileInteraction,
) {
  const { host } = contextOf(motion)
  // Share lifecycle, preference tracking and the scheduler. No playback
  // engine is necessary for graph values driven by the executor itself.
  return lifecycleFeature(motion, (lifecycle) => {
    for (const element of new Set(Object.values(elements ?? {})))
      checkTarget(host, element)
    const values = valueHostOf(host)
    return createInteractionGraph(
      document,
      name,
      elements,
      options,
      {
        ...lifecycle,
        scheduler: values.share.scheduler,
        motionValue: (initial) => createMotionValue(values, initial),
        bind: (element, bindings) => bindValues(host, element, bindings),
      },
      pack,
    )
  })
}
