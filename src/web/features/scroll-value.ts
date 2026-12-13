import type { WebRuntime } from '../runtime.js'
import {
  type WebScrollSource,
  type WebScrollValueOptions,
  type WebScrollValue,
  scrollAxis,
} from '../scroll.js'
import { scrollNode } from './scroll.js'
import { valueHandle } from './values.js'

export function scrollValue(
  runtime: WebRuntime,
  source: WebScrollSource = runtime.document,
  options?: WebScrollValueOptions,
): WebScrollValue {
  runtime.assert()
  const node = scrollNode(runtime, source, scrollAxis(options))
  return valueHandle(
    runtime,
    node,
    Object.assign(node.readableHandle(), { refresh: () => node.refresh() }),
  )
}
