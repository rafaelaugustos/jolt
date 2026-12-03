import { finiteMotion, type DesktopMotionOptions } from './finite.js'
export type {
  DesktopAnimation,
  DesktopKeyframes,
  DesktopMotion,
  DesktopMotionOptions,
  DesktopOptions,
  DesktopOrigin,
  DesktopProperty,
  DesktopTransition,
  DesktopValues,
} from './finite.js'
interface AppKitPoint {
  x: number
  y: number
}
interface AppKitLayer {
  anchorPoint: AppKitPoint
  position: AppKitPoint
  bounds: { size: { width: number; height: number } }
  valueForKeyPath(key: string): number
  setValueForKeyPath(value: number, key: string): void
  presentationLayer(): AppKitLayer | null
  addAnimationForKey(animation: unknown, key: string): void
  removeAnimationForKey(key: string): void
  animationKeys(): { count: number; objectAtIndex(index: number): unknown } | null
}
interface AppKitGlobals {
  CAKeyframeAnimation: { animationWithKeyPath(key: string): any }
  CATransaction: {
    begin(): void
    setDisableActions(disable: boolean): void
    setCompletionBlock(done: () => void): void
    commit(): void
  }
  NSArray: { arrayWithArray(values: readonly number[]): unknown }
  NSNotificationCenter: {
    defaultCenter: {
      addObserverForNameObjectQueueUsingBlock(
        name: string,
        object: unknown,
        queue: null,
        block: () => void,
      ): unknown
      removeObserver(observer: unknown): void
    }
  }
  NSWorkspace: {
    sharedWorkspace: {
      accessibilityDisplayShouldReduceMotion: boolean
      notificationCenter?: {
        addObserverForNameObjectQueueUsingBlock(
          name: string,
          object: null,
          queue: null,
          block: () => void,
        ): unknown
        removeObserver(observer: unknown): void
      }
    }
  }
}
export function appKitMotion(
  view: {
    window?: { occlusionState: number; miniaturized: boolean; visible: boolean } | null
    wantsLayer: boolean
    layer: AppKitLayer
    postsFrameChangedNotifications: boolean
    superview?: { flipped: boolean } | null
  },
  options?: DesktopMotionOptions,
) {
  const api = globalThis as unknown as AppKitGlobals
  if (!api.CAKeyframeAnimation)
    throw new Error('Load AppKit and QuartzCore before creating a desktop motion owner.')
  view.wantsLayer = true
  const layer = view.layer
  function transaction(action: () => void) {
    api.CATransaction.begin()
    try {
      api.CATransaction.setDisableActions(true)
      action()
    } finally {
      api.CATransaction.commit()
    }
  }
  const model = new Map<string, number>()
  let origin = { x: 0.5, y: 0.5 }
  function set(value: number, key: string) {
    if (key !== 'opacity') model.set(key, value)
    layer.setValueForKeyPath(value, key)
  }
  // AppKit puts the anchor back at the frame origin and clears the layer transform
  // whenever the frame of a layer-backed view changes.
  function settle(changed = false) {
    const anchor = { x: origin.x, y: view.superview?.flipped ? origin.y : 1 - origin.y }
    const current = layer.anchorPoint
    const moved = current.x !== anchor.x || current.y !== anchor.y
    if (!moved && !changed) return
    transaction(() => {
      if (moved) {
        const { width, height } = layer.bounds.size
        const position = layer.position
        layer.anchorPoint = anchor
        layer.position = {
          x: position.x + (anchor.x - current.x) * width,
          y: position.y + (anchor.y - current.y) * height,
        }
      }
      for (const [key, value] of model) layer.setValueForKeyPath(value, key)
    })
  }
  return finiteMotion(
    view,
    (property) => {
      settle()
      const key = {
        opacity: 'opacity',
        x: 'transform.translation.x',
        y: 'transform.translation.y',
        scaleX: 'transform.scale.x',
        scaleY: 'transform.scale.y',
        rotate: 'transform.rotation.z',
      }[property]
      const factor = property === 'rotate' ? Math.PI / 180 : 1
      const animationKey = 'jolt.' + key
      // The presentation layer keeps the last committed value until the run loop
      // flushes, so an instant write is only visible on the model layer.
      const animated = () => {
        const keys = layer.animationKeys()
        for (let i = 0; i < (keys?.count ?? 0); i++) {
          const name = String(keys!.objectAtIndex(i))
          if (name === animationKey || !name.startsWith('jolt.')) return true
        }
        return false
      }
      const read = () =>
        Number(
          (animated() ? (layer.presentationLayer() ?? layer) : layer).valueForKeyPath(
            key,
          ),
        ) / factor
      return {
        read,
        write: (value) => transaction(() => set(value * factor, key)),
        play(track, done) {
          const animation = api.CAKeyframeAnimation.animationWithKeyPath(key)
          animation.values = api.NSArray.arrayWithArray(
            track.values.map((value) => value * factor),
          )
          animation.keyTimes = api.NSArray.arrayWithArray(track.times)
          animation.duration = track.duration / 1000
          if (track.loop) animation.repeatCount = Number.POSITIVE_INFINITY
          transaction(() => {
            set(track.to * factor, key)
            if (!track.loop) api.CATransaction.setCompletionBlock(done)
            layer.addAnimationForKey(animation, animationKey)
          })
          return () => {
            const current = read()
            transaction(() => {
              set(current * factor, key)
              layer.removeAnimationForKey(animationKey)
            })
          }
        },
      }
    },
    () => Boolean(api.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion),
    options,
    (changed, visibility) => {
      const frames = api.NSNotificationCenter.defaultCenter
      view.postsFrameChangedNotifications = true
      const resized = frames.addObserverForNameObjectQueueUsingBlock(
        'NSViewFrameDidChangeNotification',
        view,
        null,
        () => settle(true),
      )
      const center = api.NSWorkspace.sharedWorkspace.notificationCenter
      const observer = center?.addObserverForNameObjectQueueUsingBlock(
        'NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification',
        null,
        null,
        () => changed(),
      )
      // Ignore other windows. Reading view.window on every notification also
      // covers views moved between windows after owner construction.
      const notifications: unknown[] = []
      if ('window' in view || view.window) {
        let presented = false
        const update = () => {
          const window = view.window
          if (!window) return
          if (window.visible) presented = true
          if (presented)
            visibility(
              Boolean(
                window.visible && !window.miniaturized && window.occlusionState & 2,
              ),
            )
        }
        for (const name of [
          'NSWindowDidChangeOcclusionStateNotification',
          'NSWindowDidMiniaturizeNotification',
          'NSWindowDidDeminiaturizeNotification',
          'NSApplicationDidHideNotification',
          'NSApplicationDidUnhideNotification',
        ])
          notifications.push(
            frames.addObserverForNameObjectQueueUsingBlock(name, null, null, update),
          )
        update()
      }
      return () => {
        for (const token of notifications) frames.removeObserver(token)
        frames.removeObserver(resized)
        if (observer !== undefined) center!.removeObserver(observer)
      }
    },
    (next) => {
      origin = next
      settle()
    },
  )
}

export { scrollSource, pointerSource, layoutFrame } from './appkit-region.js'
export {
  stagger,
  sequence,
  viewportEnter,
  animateLayout,
  scrollValue,
  scrollLinked,
  pointerFollow,
} from './region.js'
export type { DesktopRect, DesktopScrollSource, DesktopPointerSource } from './region.js'

export { motionValue, springValue, bind } from './appkit-values.js'
export { reducedMotion, onReducedMotion } from './appkit-clock.js'
