import type { CompiledRuntime } from './compiled.js'
import { scrollLinked } from './functions/scroll-linked.js'
import { createWebRuntime, type WebRuntime } from './public.js'

const runtimes = new WeakMap<CompiledRuntime, WebRuntime>()

/** Links compiled scroll motion with the runtime where scroll timelines are missing. */
export function link(
  compiled: CompiledRuntime,
  ...args: [Document | HTMLElement, HTMLElement, unknown, unknown]
) {
  let runtime = runtimes.get(compiled)
  if (!runtime) {
    runtime = createWebRuntime(compiled.document, compiled.options)
    runtimes.set(compiled, runtime)
  }
  const [source, target, frames, options] = args
  return scrollLinked(runtime, source, target, frames as never, options as never)
}
