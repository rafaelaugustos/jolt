import {
  type WebPropertyDefinition,
  type WebProperty,
  PropertyTarget,
  type WebPropertyGroup,
  createPropertyGroup,
} from '../property.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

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
