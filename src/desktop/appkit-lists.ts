import { createDropPolicy, type DropOptions } from '../core/drop.js'
import {
  itemKeys,
  moveAt,
  reorderDestination,
  sameKeys,
  type ReorderKey,
  type ReorderMove,
} from '../core/reorder.js'
import type { DesktopMotion } from './finite.js'
import { createTrack, type Track } from '../core/track.js'
import { resolveTransition } from '../core/transition.js'
import { appKitTimeScale } from './appkit-clock.js'
declare const performance: { now(): number }
import { pan } from './appkit-gestures.js'
import { onDisplayFrame } from './appkit-clock.js'
const api = globalThis as any
function windowFrame(view: any) {
  const box = view.superview.convertRectToView(view.frame, null)
  return {
    x: box.origin.x,
    y: box.origin.y,
    width: box.size.width,
    height: box.size.height,
  }
}
function keyInput(view: any, callback: (code: number) => boolean) {
  const monitor = api.NSEvent.addLocalMonitorForEventsMatchingMaskHandler(
    api.NSEventMask.KeyDown,
    (event: any) => {
      if (
        view.window &&
        event.windowNumber === view.window.windowNumber &&
        callback(event.keyCode)
      )
        return null
      return event
    },
  )
  return () => api.NSEvent.removeMonitor(monitor)
}
export function dropZones(owner: DesktopMotion, options: DropOptions<object>) {
  const view = owner.target as any
  let rest = { x: 0, y: 0 }
  function reset() {
    owner.animate(rest, { type: 'spring', duration: 400, bounce: 0.1 })
  }
  const policy = createDropPolicy(view, options, {
    bounds(target: any) {
      if (!view.window || target.window !== view.window) return undefined
      const box = windowFrame(target)
      if (target === view) {
        box.x += owner.read('x')
        box.y += (view.superview?.flipped ? -1 : 1) * owner.read('y')
      }
      return box
    },
    enabled: () => Boolean(view.window && !view.hidden && view.enabled !== false),
    cancelDrag() {
      if (policy.handle.dragging) reset()
    },
  })
  const off = pan(view, (e) => {
    if (e.phase === 'begin') {
      rest = { x: owner.read('x'), y: owner.read('y') }
      policy.begin()
    }
    if (!policy.handle.dragging) return
    if (e.phase === 'cancel') {
      policy.handle.cancel()
      reset()
      return
    }
    owner.animate({ x: rest.x + e.x, y: rest.y + e.y }, { reducedMotion: true })
    if (e.phase === 'end') {
      if (!policy.release()) reset()
    } else policy.move()
  })
  const keys = keyInput(view, (code) => {
    if (code !== 53 || !policy.handle.dragging) return false
    policy.handle.cancel()
    reset()
    return true
  })
  return Object.assign(policy.handle, {
    dispose: ((dispose) => () => {
      keys()
      off()
      dispose()
    })(policy.handle.dispose),
  })
}

export function reorder<K extends ReorderKey>(
  owner: DesktopMotion,
  options: {
    key: K
    rows(): readonly { key: K; view: object }[]
    onCommit(move: ReorderMove<K>): void
    scrollView?: any
    labels?: { moveUp?: string; moveDown?: string }
  },
) {
  const view = owner.target as any
  let original: K[] | undefined,
    initial = 0,
    delta = 0,
    scrollDelta = 0
  let cancelFrame: (() => void) | undefined
  const keys = () => itemKeys(options.rows(), (row) => row.key)
  let pointerToCenter = 0
  const shifted = new Map<any, { track: Track; started: number; to: number }>()
  const animationKey = 'jolt.reorder-neighbour'
  function shift(row: any, to: number) {
    const prior = shifted.get(row)
    if ((prior?.to ?? 0) === to) return
    const now = performance.now(),
      from = prior?.track.valueAt(now - prior.started) ?? 0
    const timing = resolveTransition(
      { type: 'spring', duration: 320, bounce: 0.12 },
      'y',
      2,
    )
    const track = createTrack(
      'y',
      [from, to],
      timing,
      prior?.track.velocityAt(now - prior.started) ?? 0,
      { timeScale: appKitTimeScale(), reducedMotion: false },
    )
    row.wantsLayer = true
    const animation = api.CAKeyframeAnimation.animationWithKeyPath(
      'transform.translation.y',
    )
    animation.values = api.NSArray.arrayWithArray(track.values)
    animation.keyTimes = api.NSArray.arrayWithArray(track.times)
    animation.duration = track.duration / 1000
    animation.additive = true
    animation.removedOnCompletion = false
    animation.fillMode = 'forwards'
    row.layer.addAnimationForKey(animation, animationKey)
    shifted.set(row, { track, started: now, to })
  }
  function layoutTarget(preview: boolean) {
    if (!original || !sameKeys(original, keys())) return
    const rows = options.rows(),
      from = original.indexOf(options.key)
    const frames = rows.map(({ view }) => {
      const b = windowFrame(view)
      return { start: -b.y - b.height, size: b.height }
    })
    const dest = reorderDestination(
      frames,
      from,
      -view.window.mouseLocationOutsideOfEventStream.y + pointerToCenter,
    )
    if (dest === undefined) return
    if (preview && !owner.reducedMotion) {
      const sign = view.superview?.flipped ? -1 : 1
      rows.forEach(({ view: row }, i) => {
        if (i === from) return
        const neighbor =
          dest > from && i > from && i <= dest
            ? i - 1
            : dest < from && i >= dest && i < from
              ? i + 1
              : i
        shift(row, sign * (frames[i]!.start - frames[neighbor]!.start))
      })
    }
    return moveAt(original, from, dest)
  }
  function finish(cancel: boolean) {
    if (!original) return
    const move = cancel ? undefined : layoutTarget(false)
    original = undefined
    cancelFrame?.()
    cancelFrame = undefined
    for (const row of shifted.keys()) row.layer.removeAnimationForKey(animationKey)
    shifted.clear()
    if (move) options.onCommit(move)
    owner.animate({ y: initial }, { type: 'spring', duration: 350, bounce: 0 })
  }
  function keyboard(offset: number) {
    const order = keys(),
      from = order.indexOf(options.key),
      move = moveAt(order, from, from + offset)
    if (!move) return false
    options.onCommit(move)
    return true
  }
  const scroll = options.scrollView
  const off = pan(view, (event) => {
    if (event.phase === 'begin') {
      original = keys()
      const box = windowFrame(view)
      pointerToCenter =
        view.window.mouseLocationOutsideOfEventStream.y - box.y - box.height / 2
      initial = owner.read('y')
      scrollDelta = 0
      if (scroll)
        cancelFrame = onDisplayFrame(view, () => {
          const clip = scroll.contentView
          const at = clip.convertPointFromView(
              view.window.mouseLocationOutsideOfEventStream,
              null,
            ),
            box = clip.bounds
          const relative = at.y - box.origin.y
          const edge = Math.min(box.size.height / 3, 38)
          const speed =
            relative < edge
              ? -Math.max(0, 1 - relative / edge)
              : relative > box.size.height - edge
                ? Math.max(0, 1 - (box.size.height - relative) / edge)
                : 0
          if (!speed) return
          const old = box.origin.y
          clip.scrollToPoint({
            x: box.origin.x,
            y: old + Math.sign(speed) * Math.min(8, Math.abs(speed) * 8),
          })
          scroll.reflectScrolledClipView(clip)
          scrollDelta += clip.bounds.origin.y - old
          owner.animate({ y: initial + delta + scrollDelta }, { reducedMotion: true })
        })
    }
    if (!original) return
    delta = event.y
    if (event.phase === 'end' || event.phase === 'cancel')
      finish(event.phase === 'cancel')
    else {
      owner.animate({ y: initial + delta + scrollDelta }, { reducedMotion: true })
      layoutTarget(true)
    }
  })
  const offKey = keyInput(view, (code) => {
    if (code === 53 && original) {
      finish(true)
      return true
    }
    if (view.window?.firstResponder !== view) return false
    return code === 126 ? keyboard(-1) : code === 125 ? keyboard(1) : false
  })
  const previous = view.accessibilityCustomActions
  const existing = previous
    ? Array.from({ length: previous.count }, (_, i) => previous.objectAtIndex(i))
    : []
  const action = (name: string, offset: number) =>
    api.NSAccessibilityCustomAction.alloc().initWithNameHandler(name, () =>
      keyboard(offset),
    )
  view.accessibilityCustomActions = api.NSArray.arrayWithArray([
    ...existing,
    action(options.labels?.moveUp ?? 'Move up', -1),
    action(options.labels?.moveDown ?? 'Move down', 1),
  ])
  return {
    moveUp: () => keyboard(-1),
    moveDown: () => keyboard(1),
    cancel: () => finish(true),
    dispose() {
      finish(true)
      off()
      offKey()
      view.accessibilityCustomActions = previous
    },
  }
}
