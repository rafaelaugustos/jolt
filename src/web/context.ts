import type { CoreState } from './core.js'
import type { WebRuntime } from './public.js'
import type { WebRuntime as Runtime } from './runtime.js'
import type { WebMotionScope } from './scope.js'

/** A runtime or one of its scopes. Work created through a scope is adopted by it. */
export type WebMotion = WebRuntime | WebMotionScope

export type Adopt = <T>(create: () => T, retain: boolean) => T

/** The core a handle runs on, and the full engine once a feature needed it. */
export interface Host {
  core?: CoreState
  engine?: Runtime
}

const contexts = new WeakMap<object, { host: Host; adopt?: Adopt }>()

export function attach(context: object, host: Host, adopt?: Adopt) {
  contexts.set(context, { host, adopt })
}

export function contextOf(motion: WebMotion) {
  const context = contexts.get(motion)
  if (!context) throw new TypeError('Expected a Web runtime or motion scope.')
  return context
}

/** Throw unless `target` is a mounted element of this runtime's document. */
export function checkTarget(host: Host, target: HTMLElement) {
  if (host.engine) return host.engine.targets(target)
  const document = host.core!.document
  if (
    !(target instanceof document.defaultView!.HTMLElement) ||
    target.ownerDocument !== document ||
    !target.isConnected
  )
    throw new TypeError('Targets must be mounted HTML elements in this runtime document.')
}
