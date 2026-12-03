import { watchViewWindow } from './appkit-region.js'
import { arrivalFeedback } from './appkit-haptic.js'
import { reducedMotion, onReducedMotion, appKitTimeScale } from './appkit-clock.js'
import {
  layerProperties,
  appKitLayerChannel,
  type LayerProperty,
} from './appkit-layer.js'
import { presetPlayback } from './appkit-presence.js'
import { finiteMotion, type DesktopMotionOptions } from './finite.js'
export type {
  DesktopAnimation,
  DesktopKeyframes,
  DesktopMotionOptions,
  DesktopOrigin,
} from './finite.js'
export type DesktopMotion = ReturnType<typeof appKitMotion>
export type DesktopProperty = import('./finite.js').DesktopProperty | LayerProperty
export type DesktopValues = import('./finite.js').DesktopValues<LayerProperty>
export type DesktopTransition = import('./finite.js').DesktopTransition & {
  haptic?: import('../core/haptic.js').HapticStyle | false
}
export type DesktopOptions = DesktopTransition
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
  NSApplication?: { sharedApplication: { hidden: boolean } }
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
  const owner = finiteMotion(
    view,
    (property) => {
      if ((layerProperties as readonly string[]).includes(property))
        return appKitLayerChannel(view, property as LayerProperty)
      settle()
      const key = {
        opacity: 'opacity',
        x: 'transform.translation.x',
        y: 'transform.translation.y',
        scaleX: 'transform.scale.x',
        scaleY: 'transform.scale.y',
        rotate: 'transform.rotation.z',
      }[property as import('./finite.js').DesktopProperty]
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
    reducedMotion,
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
      const offPreference = onReducedMotion(changed)
      // Ignore other windows. Reading view.window on every notification also
      // covers views moved between windows after owner construction.
      const notifications: unknown[] = []
      let offAttachment: (() => void) | undefined
      if ('window' in view || view.window) {
        let presented = false
        const update = () => {
          const window = view.window
          if (!window) {
            if (presented) visibility(false)
            return
          }
          if (window.visible) presented = true
          if (presented)
            visibility(
              Boolean(
                window.visible &&
                !window.miniaturized &&
                window.occlusionState & 2 &&
                !api.NSApplication?.sharedApplication.hidden,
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
        offAttachment = watchViewWindow(view, update)
        update()
      }
      return () => {
        offAttachment?.()
        for (const token of notifications) frames.removeObserver(token)
        frames.removeObserver(resized)
        offPreference()
      }
    },
    (next) => {
      origin = next
      settle()
    },
    layerProperties,
    (style, ms) => arrivalFeedback(view, style, ms),
    appKitTimeScale,
    'all',
  )
  return Object.assign(owner, {
    animate: presetPlayback({ ...owner, animate: owner.animate }),
  })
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
export { configure, reducedMotion, onReducedMotion } from './appkit-clock.js'

export { presence } from './appkit-presence.js'
export { createPreset } from '../core/preset-recipe.js'

export { interactionSurface, press } from './appkit-interaction.js'

export { motionScope, motionStates, motionBehaviors } from './appkit-scope.js'
export { drag, pan, pinch, rotate } from './appkit-gestures.js'
export { reorder, dropZones } from './appkit-lists.js'
export { haptic } from './appkit-haptic.js'
export { seekableTimeline, withTimelineCues } from './appkit-timeline.js'
export {
  animateSize,
  sharedElement,
  tableChanges,
  collectionChanges,
} from './appkit-layout.js'
export { scrollHeader, bottomSheet, interactiveNavigation } from './appkit-containers.js'
export { animateText, rollTo, gradientText } from './appkit-text.js'
export {
  shimmer,
  loader,
  reveal,
  conceal,
  particles,
  confetti,
} from './appkit-loading.js'
export {
  gradient,
  blur,
  shape,
  drawBatch,
  imageEffect,
  liquid,
} from './appkit-surfaces.js'
export {
  registerNativeProperty,
  propertyGroup,
  mapKitCoordinate,
  mapKitCamera,
  sceneKitPose,
  sceneKitFieldOfView,
  sceneKitLightIntensity,
  sceneKitLightColor,
  sceneKitMaterialTransparency,
  sceneKitMaterialDiffuse,
  sceneKitMaterialEmission,
} from './appkit-properties.js'
