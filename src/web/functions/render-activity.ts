import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { renderActivity as renderActivityInRenderActivity } from '../features/render-activity.js'
import type { RenderActivityAdapter, RenderActivity } from '../../core/render-activity.js'

export function renderActivity(
  motion: WebMotion,
  adapter: RenderActivityAdapter,
): RenderActivity
export function renderActivity(motion: WebMotion, ...args: unknown[]) {
  return use(
    motion,
    (runtime) => call(renderActivityInRenderActivity, runtime, args),
    true,
  )
}
