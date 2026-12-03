import { watchWindow } from './appkit-clock.js'
import type { DesktopMotion, DesktopValues, DesktopTransition } from './finite.js'
import { group } from './region.js'

interface Scoped {
  dispose(): void
  holdActivity?(): () => void
}
export function motionScope(view?: object) {
  const resources = new Map<Scoped, (() => void) | undefined>()
  let visible = true,
    paused = false,
    disposed = false
  function update() {
    for (const [resource, release] of resources) {
      if (visible && !paused) {
        release?.()
        resources.set(resource, undefined)
      } else if (!release && resource.holdActivity)
        resources.set(resource, resource.holdActivity())
    }
  }
  const off = view
    ? watchWindow(view, (next) => {
        visible = next
        update()
      })
    : undefined
  return {
    own<T extends Scoped>(resource: T): T {
      if (disposed) throw new Error('Motion scope was disposed.')
      if (!resources.has(resource)) {
        resources.set(resource, undefined)
        update()
      }
      return resource
    },
    suspend() {
      paused = true
      update()
    },
    resume() {
      paused = false
      update()
    },
    dispose() {
      if (disposed) return
      disposed = true
      off?.()
      for (const resource of resources.keys()) resource.dispose()
      resources.clear()
    },
  }
}
export function motionStates<Name extends string>(
  states: Record<
    Name,
    readonly {
      owner: DesktopMotion
      values: DesktopValues
      transition?: DesktopTransition
    }[]
  >,
) {
  let active: ReturnType<typeof group> | undefined,
    disposed = false
  return {
    set(name: Name) {
      if (disposed || !Object.hasOwn(states, name))
        throw new Error('Unknown or disposed AppKit motion state.')
      const next = states[name],
        handles = []
      try {
        for (const step of next)
          handles.push(step.owner.animate(step.values, step.transition))
      } catch (error) {
        for (const handle of handles) handle.stop()
        throw error
      }
      active?.stop()
      active = group(handles)
      return active
    },
    dispose() {
      disposed = true
      active?.stop()
    },
  }
}

import {
  createMotionBehaviors,
  type MotionBehavior,
  type MotionBehaviorsOptions,
} from '../core/motion-behaviors.js'
export function motionBehaviors<
  const D extends Record<string, MotionBehavior<ReturnType<typeof motionScope>>>,
>(
  view: object,
  definitions: D,
  options: MotionBehaviorsOptions<Extract<keyof D, string>> = {},
) {
  let visible = true
  return createMotionBehaviors(definitions, options, {
    scope: () => motionScope(view),
    hidden: () => !visible,
    visibility: (notify) =>
      watchWindow(view, (next) => {
        visible = next
        notify()
      }),
  })
}
