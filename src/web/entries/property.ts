import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  property as propertyInProperty,
  propertyGroup as propertyGroupInProperty,
  renderActivity as renderActivityInProperty,
} from '../features/property.js'
import type { RenderActivityAdapter, RenderActivity } from '../../core/render-activity.js'
import type { WebPropertyDefinition, WebProperty, WebPropertyGroup } from '../property.js'

export function property<T>(
  motion: WebMotion,
  target: object,
  definition: WebPropertyDefinition<T>,
): WebProperty<T>
export function property(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(propertyInProperty, runtime, args), true)
}

export function propertyGroup<const P extends Record<string, WebProperty<any>>>(
  motion: WebMotion,
  properties: P,
): WebPropertyGroup<P>
export function propertyGroup(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(propertyGroupInProperty, runtime, args), true)
}

export function renderActivity(
  motion: WebMotion,
  adapter: RenderActivityAdapter,
): RenderActivity
export function renderActivity(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(renderActivityInProperty, runtime, args), true)
}
