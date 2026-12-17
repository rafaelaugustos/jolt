import { contextOf, type WebMotion } from './context.js'
import { surfaceRegistries } from './input-registry.js'

/** Aggregate counts only. Scopes report their shared runtime. */
export interface WebRuntimeSnapshot {
  backend: 'core' | 'engine'
  disposed: boolean
  surfaces: number
  detachedTargets: number
  /** Element playback owners including paused animations. */
  animations: number
  values: number
  /** Composed gestures and drag controllers, excluding discrete press handlers. */
  registeredInputs: number
  activeInputs: number
  frameTasks: number
  framePending: boolean
}

/** Read existing state on demand without attaching the engine, observing DOM or starting a clock. */
export function inspect(motion: WebMotion): WebRuntimeSnapshot {
  const { engine, core } = contextOf(motion).host
  const surfaces = engine?.surfaces ?? core!.player.surfaces
  const targets = new Set(surfaces.keys())
  const document = engine?.document ?? core!.document
  const share = engine ?? core?.share
  let registeredInputs = 0,
    activeInputs = 0
  const add = (element: HTMLElement, handle: object) => {
    targets.add(element)
    registeredInputs++
    if ('dragging' in handle ? handle.dragging : 'active' in handle && handle.active)
      activeInputs++
  }
  if (engine) {
    for (const [element, input] of engine.drags) add(element, input.handle)
    for (const element of engine.interactions.keys()) {
      const input = engine.gestureInputs.get(element)
      if (input && !input.disposed) add(element, input)
    }
  } else {
    for (const [element, input] of surfaceRegistries.get(core!)?.bindings ?? [])
      add(element, input.handle)
  }
  return {
    backend: engine ? 'engine' : 'core',
    disposed: engine?.disposed ?? core!.disposed(),
    surfaces: surfaces.size,
    detachedTargets: [...targets].filter(
      (element) => !element.isConnected || element.ownerDocument !== document,
    ).length,
    animations: engine?.animations.size ?? core!.handles.size,
    values: share?.values.size ?? 0,
    registeredInputs,
    activeInputs,
    frameTasks: share?.scheduler.size ?? 0,
    framePending: share?.scheduler.pending ?? false,
  }
}
