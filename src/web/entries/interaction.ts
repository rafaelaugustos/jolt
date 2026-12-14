import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { interaction as interactionInFeature } from '../features/interaction.js'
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
  options?: WebInteractionOptions,
): WebInteractionGraph
export function interaction(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(interactionInFeature, runtime, args))
}
