import {
  type RenderActivityAdapter,
  type RenderActivity,
  createRenderActivity,
} from '../../core/render-activity.js'
import {
  type WebPropertyDefinition,
  type WebProperty,
  PropertyTarget,
  type WebPropertyGroup,
  createPropertyGroup,
} from '../property.js'
import type { WebRuntime } from '../runtime.js'
import { properties } from '../types.js'
import { interactionHost, effectHost } from './hosts.js'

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

export function property<T>(
  runtime: WebRuntime,
  target: object,
  definition: WebPropertyDefinition<T>,
): WebProperty<T> {
  runtime.assert()
  const property = new PropertyTarget(target, definition, effectHost(runtime), () => {
    runtime.propertyResources.delete(property)
  })
  runtime.propertyResources.add(property)
  return property
}

export function propertyGroup<const P extends Record<string, WebProperty<any>>>(
  runtime: WebRuntime,
  properties: P,
): WebPropertyGroup<P> {
  runtime.assert()
  const group = createPropertyGroup(properties, effectHost(runtime), () => {
    runtime.propertyResources.delete(group)
  })
  runtime.propertyResources.add(group)
  return group
}
