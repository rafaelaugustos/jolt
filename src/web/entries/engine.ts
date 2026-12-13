import type { WebMotion } from '../context.js'
import { engineFor } from '../engine.js'

/**
 * Attach the full Web engine now, for layers, motion paths, path morphing,
 * gravity, haptics and motion values in `animate()`. Feature entries attach it
 * on their own the first time they need it. Returns `motion`.
 */
export function fullEngine<T extends WebMotion>(motion: T): T {
  engineFor(motion)
  return motion
}
