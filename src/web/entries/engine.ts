import type { WebMotion } from '../context.js'
import { engineFor } from '../engine.js'
import { installValues } from '../value-system.js'

/**
 * Attach the full Web engine now, for layers, motion paths, path morphing,
 * gravity, timed haptics and the engine-only options of motion values. Feature entries
 * that need the engine attach it on their own. Returns `motion`.
 */
export function fullEngine<T extends WebMotion>(motion: T): T {
  installValues(engineFor(motion))
  return motion
}
