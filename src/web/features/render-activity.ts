import {
  type RenderActivityAdapter,
  type RenderActivity,
  createRenderActivity,
} from '../../core/render-activity.js'
import type { WebRuntime } from '../runtime.js'
import { interactionHost } from './hosts.js'

export function renderActivity(
  runtime: WebRuntime,
  adapter: RenderActivityAdapter,
): RenderActivity {
  if (runtime.disposed) throw new Error('Web runtime is disposed.')
  const activity = createRenderActivity(adapter, {
    hidden: () => runtime.document.hidden,
    visibility: (callback) => {
      runtime.groupVisibility.add(callback)
      return () => {
        runtime.groupVisibility.delete(callback)
      }
    },
    error: (error) => interactionHost(runtime).error(error),
    disposed: () => {
      runtime.renderActivities.delete(activity)
    },
  })
  runtime.renderActivities.add(activity)
  return activity
}
