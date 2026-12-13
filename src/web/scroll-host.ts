import { contextOf, type WebMotion } from './context.js'
import type { ScrollRealm } from './scroll-snap.js'

/** What a native-scrolling interaction needs from a runtime, without its engine. */
export interface ScrollHost {
  document: Document
  view: ScrollRealm
  reduced(): boolean
  onReduced(listener: () => void): () => void
  error(error: unknown): void
  /** Release with the runtime; returns the unregistration. */
  own(dispose: () => void): () => void
}

/** Create through the core, or through the engine once a feature attached it. */
export function scrollFeature<T>(motion: WebMotion, create: (host: ScrollHost) => T): T {
  const { host, adopt } = contextOf(motion)
  const make = () => {
    const core = host.core
    const engine = host.engine
    if (core) core.assert()
    else engine!.assert()
    const runtime = core ? core.runtime : engine!
    const document = core ? core.document : engine!.document
    const view = document.defaultView as ScrollRealm
    return create({
      document,
      view,
      reduced: () => runtime.reducedMotion(),
      onReduced: (listener) => runtime.onReducedMotion(listener),
      error: (error) => view.reportError(error),
      own(dispose) {
        if (core) {
          core.cleanups.add(dispose)
          return () => core.cleanups.delete(dispose)
        }
        const resource = { dispose }
        engine!.propertyResources.add(resource)
        return () => engine!.propertyResources.delete(resource)
      },
    })
  }
  return adopt ? adopt(make, false) : make()
}

export function callbackOf(host: ScrollHost) {
  return (fn: () => void) => {
    try {
      fn()
    } catch (error) {
      host.error(error)
    }
  }
}

/** Inline styles written here, restored only while they still hold what was written. */
export class OwnedStyles {
  private held = new Map<string, { before: string; priority: string; written: string }>()
  constructor(readonly target: HTMLElement) {}
  set(name: string, value: string) {
    const style = this.target.style
    const entry = this.held.get(name) ?? {
      before: style.getPropertyValue(name),
      priority: style.getPropertyPriority(name),
      written: '',
    }
    this.held.set(name, entry)
    style.setProperty(name, value)
    entry.written = style.getPropertyValue(name)
  }
  restore() {
    const style = this.target.style
    for (const [name, entry] of this.held) {
      if (style.getPropertyValue(name) !== entry.written) continue
      if (entry.before) style.setProperty(name, entry.before, entry.priority)
      else style.removeProperty(name)
    }
    this.held.clear()
  }
}
