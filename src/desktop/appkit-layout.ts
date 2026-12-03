import { motionValue } from './appkit-values.js'
import type { Transition } from '../core/transition.js'
import type { DesktopRect } from './region.js'
import { layoutFrame } from './appkit-region.js'
const api = globalThis as any
const frame = (r: DesktopRect) => ({
  origin: { x: r.x, y: r.y },
  size: { width: r.width, height: r.height },
})
const nativeRect = (r: any) => ({
  x: r.origin.x,
  y: r.origin.y,
  width: r.size.width,
  height: r.size.height,
})

/** Apply a scalar interpolation on the window's display clock. */
export function parameter(
  view: object,
  from: number,
  to: number,
  apply: (n: number) => void,
  timing: Transition = { duration: 300 },
) {
  const value = motionValue(from, { view })
  const off = value.subscribe(apply)
  try {
    apply(from)
    const animation = value.animateTo(to, timing)
    const dispose = () => {
      off()
      value.dispose()
    }
    void animation.finished.then(dispose)
    return {
      finished: animation.finished,
      pause: value.suspend,
      play: value.resume,
      resume: value.resume,
      suspend: value.suspend,
      stop: animation.stop,
      dispose,
    }
  } catch (error) {
    off()
    value.dispose()
    throw error
  }
}

const resizing = new WeakMap<object, ReturnType<typeof parameter>>()
export function animateSize(
  view: any,
  size: { width: number; height: number },
  timing?: Transition,
) {
  if (![size.width, size.height].every((n) => Number.isFinite(n) && n >= 0))
    throw new RangeError('Size must be finite and nonnegative.')
  const before = layoutFrame(view)
  resizing.get(view)?.stop()
  const handle = parameter(
    view,
    0,
    1,
    (t) => {
      view.setFrameSize({
        width: before.width + (size.width - before.width) * t,
        height: before.height + (size.height - before.height) * t,
      })
      view.layoutSubtreeIfNeeded()
    },
    timing,
  )
  resizing.set(view, handle)
  void handle.finished.then(() => {
    if (resizing.get(view) === handle) resizing.delete(view)
  })
  return handle
}

/** One reversible presentation copy in a single window; no scaling on live text. */
export function sharedElement(source: any, destination: any) {
  if (!source.window || source.window !== destination.window)
    throw new Error('Shared views must be in the same window.')
  const root = source.window.contentView
  const measure = (view: any) => nativeRect(root.convertRectFromView(view.bounds, view))
  const imageRep = source.bitmapImageRepForCachingDisplayInRect(source.bounds)
  if (!imageRep) throw new Error('Cannot capture an empty source view.')
  source.cacheDisplayInRectToBitmapImageRep(source.bounds, imageRep)
  const image = api.NSImage.alloc().initWithSize(source.bounds.size)
  image.addRepresentation(imageRep)
  const overlay = api.NSImageView.alloc().initWithFrame(frame(measure(source)))
  overlay.image = image
  overlay.imageScaling = 1
  overlay.accessibilityElement = false
  const initialSource = source.hidden,
    initialDestination = destination.hidden
  let active: ReturnType<typeof parameter> | undefined,
    disposed = false
  function travel(back: boolean, timing?: Transition) {
    if (disposed) throw new Error('Shared transition was disposed.')
    active?.stop()
    const from = overlay.superview
      ? layoutFrame(overlay)
      : measure(back ? destination : source)
    const to = measure(back ? source : destination)
    overlay.frame = frame(from)
    if (!overlay.superview) root.addSubview(overlay)
    source.hidden = true
    destination.hidden = true
    const handle = parameter(
      root,
      0,
      1,
      (t) => {
        overlay.frame = frame({
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          width: from.width + (to.width - from.width) * t,
          height: from.height + (to.height - from.height) * t,
        })
      },
      timing,
    )
    active = handle
    void handle.finished.then((done) => {
      if (active !== handle || !done || disposed) return
      overlay.removeFromSuperview()
      source.hidden = !back
      destination.hidden = back
    })
    return handle
  }
  return {
    present: (t?: Transition) => travel(false, t),
    dismiss: (t?: Transition) => travel(true, t),
    dispose() {
      if (disposed) return
      disposed = true
      active?.dispose()
      overlay.removeFromSuperview()
      source.hidden = initialSource
      destination.hidden = initialDestination
    },
  }
}

export interface RowChanges {
  remove?: readonly number[]
  insert?: readonly number[]
  move?: readonly { from: number; to: number }[]
}
function validateChanges(changes: RowChanges, section = 0) {
  const before = [...(changes.remove ?? []), ...(changes.move ?? []).map((m) => m.from)]
  const after = [...(changes.insert ?? []), ...(changes.move ?? []).map((m) => m.to)]
  if (
    ![section, ...before, ...after].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    new Set(before).size !== before.length ||
    new Set(after).size !== after.length
  )
    throw new RangeError(
      'Batch indices must be nonnegative and unique within each source and destination.',
    )
}
export function tableChanges(table: any, changes: RowChanges, updateModel: () => void) {
  validateChanges(changes)
  const set = (values: readonly number[]) => {
    const result = api.NSMutableIndexSet.indexSet()
    for (const n of values) {
      result.addIndex(n)
    }
    return result
  }
  const removed = set(changes.remove ?? []),
    inserted = set(changes.insert ?? [])
  table.beginUpdates()
  try {
    updateModel()
    if (removed.count)
      table.removeRowsAtIndexesWithAnimation(
        removed,
        api.NSTableViewAnimationOptions.EffectFade,
      )
    if (inserted.count)
      table.insertRowsAtIndexesWithAnimation(
        inserted,
        api.NSTableViewAnimationOptions.EffectFade,
      )
    for (const move of changes.move ?? []) table.moveRowAtIndexToIndex(move.from, move.to)
  } finally {
    table.endUpdates()
  }
}
export function collectionChanges(
  collection: any,
  changes: RowChanges,
  updateModel: () => void,
  section = 0,
) {
  validateChanges(changes, section)
  const at = (index: number) => api.NSIndexPath.indexPathForItemInSection(index, section)
  const set = (values: readonly number[]) =>
    api.NSSet.setWithArray(api.NSArray.arrayWithArray(values.map(at)))
  return new Promise<boolean>((resolve, reject) => {
    try {
      collection.performBatchUpdatesCompletionHandler(() => {
        updateModel()
        if (changes.remove?.length)
          collection.deleteItemsAtIndexPaths(set(changes.remove))
        if (changes.insert?.length)
          collection.insertItemsAtIndexPaths(set(changes.insert))
        for (const m of changes.move ?? [])
          collection.moveItemAtIndexPathToIndexPath(at(m.from), at(m.to))
      }, resolve)
    } catch (e) {
      reject(e)
    }
  })
}
