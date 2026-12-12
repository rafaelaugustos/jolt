import type { WebRuntime } from './public.js'
import type { WebRuntime as Runtime } from './runtime.js'
import type { WebMotionScope } from './scope.js'

/** A runtime or one of its scopes. Work created through a scope is adopted by it. */
export type WebMotion = WebRuntime | WebMotionScope

type Adopt = <T>(create: () => T, retain: boolean) => T

const contexts = new WeakMap<object, { runtime: Runtime; adopt?: Adopt }>()

export function attach(context: object, runtime: Runtime, adopt?: Adopt) {
  contexts.set(context, { runtime, adopt })
}

export function use<T>(
  motion: WebMotion,
  create: (runtime: Runtime) => T,
  retain = false,
): T {
  const context = contexts.get(motion)
  if (!context) throw new TypeError('Expected a Web runtime or motion scope.')
  return context.adopt
    ? context.adopt(() => create(context.runtime), retain)
    : create(context.runtime)
}

export const call = (
  implementation: (runtime: Runtime, ...args: never[]) => unknown,
  runtime: Runtime,
  args: unknown[],
) =>
  (implementation as (runtime: Runtime, ...args: unknown[]) => unknown)(runtime, ...args)
