import { createDrag, type dragOptions, type DragHost } from './drag.js'
import { assertDragSpace } from './geometry.js'
import type { MotionInputNode } from './value.js'

/** Common input ownership for the core and the engine. Only release playback differs. */
export function attachValueDrag(
  target: HTMLElement,
  config: ReturnType<typeof dragOptions>,
  source: MotionInputNode,
  scheduler: DragHost['scheduler'],
  report: DragHost['error'],
  release: DragHost['release'],
  forget: () => void,
) {
  const axis = config.axis as 'x' | 'y'
  assertDragSpace(target, true)
  let owns = false
  const cancelled = () => {
    owns = false
    drag.handle.cancel()
  }
  const cleanup = () => {
    owns = false
    source.releaseWriter(cancelled)
  }
  const read = () => ({
    x: axis === 'x' ? source.get() : 0,
    y: axis === 'y' ? source.get() : 0,
  })
  const drag = createDrag(target, config, {
    scheduler,
    error: report,
    read,
    validate: () => assertDragSpace(target, true),
    begin: () => {
      source.claimWriter(cancelled)
      owns = true
    },
    owns: () => owns && !source.disposed,
    write: (point, speed) => source.writeSample(point[axis], speed[axis]),
    cancel: cleanup,
    release: (point, velocity) => {
      cleanup()
      return release(point, velocity)
    },
    dispose: () => {
      cleanup()
      unlisten()
      forget()
    },
  })
  const unlisten = source.onDispose(() => drag.handle.dispose())
  return drag
}
