import type { View } from '@nativescript/core'
import { extensions, needsEngine } from './extensions.js'
import type { Mix } from './mixer.js'
import type { Property } from './properties.js'

/** The channel of regular animations; layers are named next to it. */
export const BASE = ''

export const multiplies = (property: Property) =>
  property === 'opacity' || property === 'scaleX' || property === 'scaleY'
export const identity = (property: Property) => (multiplies(property) ? 1 : 0)
export const layerable = (property: Property) =>
  multiplies(property) ||
  property === 'x' ||
  property === 'y' ||
  property === 'rotate' ||
  property === 'rotateX' ||
  property === 'rotateY'

/** What the engine holds instead of a driver handle while a property is mixed. */
export class MixHandle {
  constructor(
    readonly mix: Mix,
    readonly key: string,
  ) {}
  elapsed() {
    return this.mix.elapsed(this.key)
  }
  control(position: number, paused: boolean) {
    this.mix.control(this.key, position, paused)
  }
}

const mixes = new WeakMap<View, Map<Property, Mix>>()

export function mixOf(view: View, property: Property): Mix | undefined {
  return mixes.get(view)?.get(property)
}

export function mixesOf(view: View): Mix[] {
  return [...(mixes.get(view)?.values() ?? [])]
}

export function mixAt(
  view: View,
  property: Property,
  create = extensions.mix ?? needsEngine('A layer'),
): Mix {
  let properties = mixes.get(view)
  if (!properties) mixes.set(view, (properties = new Map()))
  let mix = properties.get(property)
  if (!mix) properties.set(property, (mix = create(view, property)))
  return mix
}

export function forgetMix(mix: Mix) {
  const properties = mixes.get(mix.view)
  if (properties?.get(mix.property) === mix) properties.delete(mix.property)
}
