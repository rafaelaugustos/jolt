import { presets } from '../core/presets.js'
import { mergeTransitions, type SpringName, type Transition } from '../core/transition.js'
import type { PresetRecipe } from '../core/preset-recipe.js'
import { layoutExit, type LayoutExit } from '../core/layout-exit.js'
import { group } from './region.js'
import type {
  DesktopAnimation,
  DesktopMotion,
  DesktopProperty,
  DesktopTransition as BaseTransition,
  DesktopValues,
} from './finite.js'

import { layerProperties, type LayerProperty } from './appkit-layer.js'
import type { finiteMotion } from './finite.js'
type DesktopTransition = BaseTransition & {
  haptic?: import('../core/haptic.js').HapticStyle | false
}
type LayerOwner = ReturnType<typeof finiteMotion<object, LayerProperty>>
type Preset = keyof typeof presets | PresetRecipe
export function presetPlayback(owner: LayerOwner) {
  function animate(preset: Preset, transition?: DesktopTransition): DesktopAnimation
  function animate(
    values: DesktopValues<LayerProperty>,
    transition?: DesktopTransition | SpringName,
  ): DesktopAnimation
  function animate(
    property: DesktopProperty | LayerProperty,
    to: number,
    transition?: DesktopTransition | SpringName,
  ): DesktopAnimation
  function animate(
    input: Preset | DesktopValues<LayerProperty> | DesktopProperty | LayerProperty,
    second?: number | DesktopTransition | SpringName,
    third?: DesktopTransition | SpringName,
  ): DesktopAnimation {
    if (typeof second === 'number')
      return owner.animate(input as DesktopProperty, second, third)
    if (typeof input !== 'string' && !('keyframes' in input))
      return owner.animate(input, second)
    if (typeof input === 'string' && !Object.hasOwn(presets, input))
      throw new TypeError('Unknown AppKit preset "' + input + '".')
    const recipe =
      typeof input === 'string' ? presets[input as keyof typeof presets] : input
    const timing = recipe.transition as Transition &
      Partial<Record<keyof DesktopValues, Transition>> & { relative?: boolean }
    const base = Object.fromEntries(
      Object.entries(timing).filter(
        ([key]) => key !== 'relative' && !(key in recipe.keyframes),
      ),
    )
    const plans = Object.entries(recipe.keyframes).map(([key, raw]) => {
      if (
        ![
          'opacity',
          'x',
          'y',
          'scale',
          'scaleX',
          'scaleY',
          'rotate',
          ...layerProperties,
        ].includes(key)
      )
        throw new TypeError(
          'AppKit preset "' +
            (typeof input === 'string' ? input : 'recipe') +
            '" requires ' +
            key +
            '.',
        )
      const property = key as keyof DesktopValues
      const rest = owner.read(property === 'scale' ? 'scaleX' : property)
      const frames =
        Array.isArray(raw) && timing.relative
          ? raw.map((v) =>
              v === null
                ? rest
                : property.startsWith('scale') || property === 'opacity'
                  ? rest * v
                  : rest + v,
            )
          : raw
      const timingOverride = timing[property]
      const curve = timingOverride ? mergeTransitions(base, timingOverride) : base
      const settings =
        typeof second === 'object' ? mergeTransitions(curve, second) : curve
      return {
        values: { [property]: frames },
        transition:
          typeof second === 'string'
            ? second
            : ({
                ...settings,
                reducedMotion: typeof second === 'object' && second.reducedMotion,
              } as DesktopTransition),
      }
    })
    const handles: DesktopAnimation[] = []
    try {
      for (const p of plans) handles.push(owner.animate(p.values, p.transition))
    } catch (error) {
      handles.forEach((h) => h.stop())
      throw error
    }
    return group(handles)
  }
  return animate
}

type PresenceOwner = Omit<DesktopMotion, 'animate'> & {
  animate: ReturnType<typeof presetPlayback>
}
const api = globalThis as any
export function presence(
  owner: PresenceOwner,
  options: {
    enter?: Preset
    exit?: Preset | LayoutExit
    transition?: DesktopTransition
    onRemove?: () => void
  } = {},
) {
  const view = owner.target as any
  let running: DesktopAnimation | undefined,
    disposed = false,
    token = 0
  let restore: (() => void) | undefined
  function interrupt() {
    token++
    running?.stop()
    running = undefined
    restore?.()
    restore = undefined
  }
  function show() {
    if (disposed) throw new Error('Presence was disposed.')
    interrupt()
    view.hidden = false
    running = owner.animate(options.enter ?? 'fadeIn', options.transition)
    return running
  }
  function hide() {
    if (disposed) throw new Error('Presence was disposed.')
    interrupt()
    const generation = token
    const enabled = view.enabled,
      accessible = view.accessibilityElement
    const children = view.accessibilityChildren
    const canHideChildren = view.respondsToSelector?.('setAccessibilityChildren:')
    if (canHideChildren) view.accessibilityChildren = api.NSArray.arrayWithArray([])
    const accessibilityHidden = view.accessibilityElementsHidden
    if (typeof enabled === 'boolean') view.enabled = false
    if (typeof accessible === 'boolean') view.accessibilityElement = false
    if (typeof accessibilityHidden === 'boolean') view.accessibilityElementsHidden = true
    const mask = api.NSEventMask
    const intercept = api.NSEvent.addLocalMonitorForEventsMatchingMaskHandler(
      mask.LeftMouseDown | mask.RightMouseDown | mask.OtherMouseDown | mask.KeyDown,
      (event: any) => {
        if (event.windowNumber !== view.window?.windowNumber) return event
        const target =
          event.type === api.NSEventType.KeyDown
            ? view.window.firstResponder
            : view.window.contentView.hitTest(
                view.window.contentView.convertPointFromView(
                  event.locationInWindow,
                  null,
                ),
              )
        return target === view || target?.isDescendantOf?.(view) ? null : event
      },
    )
    restore = () => {
      api.NSEvent.removeMonitor(intercept)
      if (canHideChildren) view.accessibilityChildren = children
      if (typeof enabled === 'boolean') view.enabled = enabled
      if (typeof accessible === 'boolean') view.accessibilityElement = accessible
      if (typeof accessibilityHidden === 'boolean')
        view.accessibilityElementsHidden = accessibilityHidden
    }
    const effect = options.exit ?? 'fadeOut'
    try {
      if (typeof effect === 'string' || (effect && 'keyframes' in effect))
        running = owner.animate(effect, options.transition)
      else {
        const exit = layoutExit(effect)
        running = exit ? owner.animate(exit, options.transition) : group([])
      }
    } catch (error) {
      interrupt()
      throw error
    }
    void running.finished.then((done) => {
      if (generation !== token) return
      if (done) view.hidden = true
      restore?.()
      restore = undefined
      if (done) options.onRemove?.()
    })
    return running
  }
  return {
    show,
    hide,
    dispose() {
      if (!disposed) {
        disposed = true
        interrupt()
      }
    },
  }
}
