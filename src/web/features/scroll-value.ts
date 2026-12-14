import type { Host } from '../context.js'
import type { WebRuntime } from '../runtime.js'
import {
  type WebScrollSource,
  type WebScrollValueOptions,
  type WebScrollValue,
  scrollAxis,
} from '../scroll.js'
import { engineValues, valueHandle, type ValueHost } from '../value-host.js'
import { scrollSource } from './scroll.js'
import { installValues } from '../value-system.js'

export function createScrollValue(
  values: ValueHost,
  host: Host,
  source: WebScrollSource = values.document,
  options?: WebScrollValueOptions,
): WebScrollValue {
  const node = scrollSource(values, host, source, scrollAxis(options))
  return valueHandle(
    values,
    node,
    Object.assign(node.readableHandle(), { refresh: () => node.refresh() }),
  )
}

export function scrollValue(
  runtime: WebRuntime,
  source: WebScrollSource = runtime.document,
  options?: WebScrollValueOptions,
): WebScrollValue {
  runtime.assert()
  installValues(runtime)
  return createScrollValue(engineValues(runtime), { engine: runtime }, source, options)
}
