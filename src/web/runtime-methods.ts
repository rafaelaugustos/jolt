import type { Drawing } from '../core/drawing.js'
import type { ListChanges } from '../core/list-changes.js'
import type { RenderActivityAdapter, RenderActivity } from '../core/render-activity.js'
import type { ReorderKey } from '../core/reorder.js'
import type {
  TimelineCue,
  TimelineCueOptions,
  CuedTimeline,
} from '../core/timeline-cues.js'
import type {
  WebMotionBehavior,
  MotionBehaviorsOptions,
  MotionBehaviors,
} from './behaviors.js'
import type { WebBlurOptions, WebBlur } from './blur.js'
import type { WebDiagnosticsOptions, WebDiagnostics } from './diagnostics.js'
import type { WebDragOptions, WebDrag } from './drag.js'
import type { WebDrawingOptions as DrawingOptions } from './drawing.js'
import type { WebGesturesOptions, WebGestures } from './gestures.js'
import type { WebGradientOptions, WebGradient } from './gradient.js'
import type {
  WebImageEffectName,
  WebImageEffectOptions,
  WebImageEffect,
} from './image-effect.js'
import type { WebItem, WebItemsOptions, WebItemsAnimation } from './items.js'
import type { WebLayoutOptions } from './layout.js'
import type { WebLiquidOptions, WebLiquid } from './liquid.js'
import type { WebListChangesOptions } from './list-changes.js'
import type { WebShimmerOptions, WebLoadingEffect, WebLoaderOptions } from './loading.js'
import type { WebParticleOptions, WebParticles, WebConfettiOptions } from './particles.js'
import type { WebPointerOptions, WebPointerFollow } from './pointer.js'
import type { WebPressOptions, WebPress } from './press.js'
import type { WebPropertyDefinition, WebProperty, WebPropertyGroup } from './property.js'
import type { WebAnimation } from './public.js'
import type { WebReorderOptions, WebReorder } from './reorder.js'
import type { WebRevealOptions, WebConcealOptions } from './reveal.js'
import type { WebSeekableStep, WebSceneOptions } from './scene.js'
import type { WebMotionScope } from './scope.js'
import type { WebScrollHeaderOptions, WebScrollHeader } from './scroll-header.js'
import type {
  WebScrollSource,
  WebScrollValueOptions,
  WebScrollValue,
  WebScrollKeyframes,
  WebScrollOptions,
  WebScrollLink,
} from './scroll.js'
import type { WebShapeOptions, WebShape } from './shape.js'
import type { WebSharedLayoutOptions, WebSharedLayout } from './shared-layout.js'
import type { WebSizeValues, WebSizeOptions, WebSizeAnimation } from './size.js'
import type { WebSpringOptions, WebSpringValue } from './spring-value.js'
import type { WebTextOptions, WebRollOptions } from './text-effect.js'
import type {
  Keyframes,
  SpringName,
  AnimateOptions,
  Values,
  WebConfig,
  Preset,
} from './types.js'
import type {
  WebReadableValue,
  WebBinding,
  WebMotionValue,
  WebBindings,
} from './value.js'
import type { WebViewportOptions, WebViewportEntrance } from './viewport.js'
import type { WebZoomableOptions, WebZoomable } from './zoomable.js'

/** Signatures of the runtime and every feature entry, before the first argument. */
export interface WebRuntimeMethods {
  rig2d(
    definition: import('./rig.js').RigDefinition,
    targets?: Record<string, HTMLElement | null>,
  ): import('./rig.js').WebRig
  gradientText(
    target: HTMLElement,
    options: import('./gradient-text.js').WebGradientTextOptions,
  ): import('./gradient-text.js').WebGradientText
  /** Effective preference for this document/runtime, including configure overrides. */
  reducedMotion(): boolean
  /** Observe effective changes; read reducedMotion() for the initial value. */
  onReducedMotion(listener: (reduced: boolean) => void): () => void
  motionBehaviors<const D extends Record<string, WebMotionBehavior>>(
    definitions: D,
    options?: MotionBehaviorsOptions<Extract<keyof D, string>>,
  ): MotionBehaviors<Extract<keyof D, string>>
  interactiveNavigation(
    target: HTMLElement,
    options: import('./interactive-navigation.js').WebInteractiveNavigationOptions,
  ): import('./interactive-navigation.js').WebInteractiveNavigation
  sharedNavigationEntry(
    container: HTMLElement,
    options: import('./navigation-entry.js').WebNavigationEntryOptions,
  ): import('./navigation-entry.js').WebNavigationEntry
  glass(
    target: HTMLElement,
    options?: import('./glass.js').WebGlassOptions,
  ): import('./glass.js').WebGlass
  sensor(
    kind: 'rotation',
    options?: import('./sensors.js').WebSensorOptions,
  ): import('./sensors.js').WebRotationSensor
  sensor<K extends import('../core/sensor-kinds.js').VectorSensorKind>(
    kind: K,
    options?: import('./sensors.js').WebSensorOptions,
  ): import('./sensors.js').WebVectorSensor<K>
  sensor(
    kind: import('./sensors.js').WebSensorKind,
    options?: import('./sensors.js').WebSensorOptions,
  ): import('./sensors.js').WebRotationSensor | import('./sensors.js').WebVectorSensor

  haptic(
    style: import('./haptics.js').HapticStyle,
  ): import('./haptics.js').WebHapticResult
  onKeyboard(
    callback: (state: import('./keyboard.js').WebKeyboardState) => void,
  ): import('./keyboard.js').WebKeyboardSubscription
  followKeyboard(
    target: HTMLElement,
    options?: import('./keyboard.js').WebKeyboardOptions,
  ): import('./keyboard.js').WebKeyboardSubscription
  bottomSheet(
    target: HTMLElement,
    options: import('./bottom-sheet.js').WebBottomSheetOptions,
  ): import('./bottom-sheet.js').WebBottomSheet
  interactiveModal(
    target: HTMLDialogElement,
    options?: import('./interactive-modal.js').WebInteractiveModalOptions,
  ): import('./interactive-modal.js').WebInteractiveModal
  sharedNavigation(
    container: HTMLElement,
    options?: import('./shared-navigation.js').WebSharedNavigationOptions,
  ): import('./shared-navigation.js').WebSharedNavigation
  physicsWorld(
    container: HTMLElement,
    bodies: readonly import('./physics.js').WebCircleBody[],
    options?: import('./physics.js').WebPhysicsOptions,
  ): import('./physics.js').WebPhysicsWorld
  symbolEffect(
    target: HTMLElement,
    effect: import('./symbol-effect.js').WebSymbolEffectName,
    options?: import('./symbol-effect.js').WebSymbolEffectOptions,
  ): import('./symbol-effect.js').WebSymbolEffect

  particles(target: HTMLElement, options?: WebParticleOptions): WebParticles
  confetti(target: HTMLElement, options?: WebConfettiOptions): WebParticles
  blur(target: HTMLElement, options?: WebBlurOptions): WebBlur
  shape(target: HTMLElement, options: WebShapeOptions): WebShape
  drawBatch(target: HTMLElement, options: DrawingOptions): Drawing
  liquid(target: HTMLImageElement, options?: WebLiquidOptions): WebLiquid
  imageEffect(
    target: HTMLImageElement,
    effect: WebImageEffectName,
    options?: WebImageEffectOptions,
  ): WebImageEffect
  gradient(target: HTMLElement, options: WebGradientOptions): WebGradient
  reveal(target: HTMLElement, options?: WebRevealOptions): WebAnimation
  conceal(target: HTMLElement, options?: WebConcealOptions): WebAnimation
  animateText(target: HTMLElement, options?: WebTextOptions): WebAnimation
  rollTo(
    target: HTMLElement,
    value: number | string,
    options?: WebRollOptions,
  ): WebAnimation
  shimmer(target: HTMLElement, options?: WebShimmerOptions): WebLoadingEffect
  loader(target: HTMLElement, options?: WebLoaderOptions): WebLoadingEffect
  listChanges<T, K extends ReorderKey = ReorderKey>(
    container: HTMLElement,
    options: WebListChangesOptions<T, K>,
  ): ListChanges<T>
  animateItems(
    items: readonly WebItem[],
    animation?: Keyframes | string,
    options?: WebItemsOptions | SpringName,
  ): WebItemsAnimation
  drawPath(
    target: SVGGeometryElement,
    options?: import('./stroke.js').WebPathOptions,
  ): import('./stroke.js').WebPathDrawing
  motionStates<
    T extends Record<string, HTMLElement | null>,
    const S extends Record<string, import('./motion-states.js').WebMotionState<keyof T>>,
  >(
    targets: T,
    definitions: import('./motion-states.js').WebMotionDefinitions<T, S>,
    options?: import('./motion-states.js').WebMotionStatesOptions<
      Extract<keyof T, string>
    >,
  ): import('./motion-states.js').WebMotionStates<
    Extract<keyof S, string>,
    Extract<keyof T, string>
  >
  sequence(
    steps: readonly import('./sequence.js').WebStep[],
  ): import('../core/playback.js').Animation
  timeline(
    steps: readonly import('./sequence.js').WebTimelineStep[],
  ): import('../core/sequence.js').TimelineAnimation
  decay(
    target: HTMLElement | readonly HTMLElement[],
    velocity: import('./decay.js').WebDecayVelocity,
    options?: import('./decay.js').WebDecayOptions,
  ): WebAnimation
  playbackProgress(animation: import('../core/playback.js').Animation): WebReadableValue
  sharedLayout(container: HTMLElement, options?: WebSharedLayoutOptions): WebSharedLayout
  withTimelineCues(
    animation: import('../core/sequence.js').PlayableAnimation,
    cues: readonly TimelineCue[],
    options?: TimelineCueOptions,
  ): CuedTimeline
  diagnostics(options: WebDiagnosticsOptions): WebDiagnostics
  scope(setup?: (scope: WebMotionScope) => void): WebMotionScope
  renderActivity(adapter: RenderActivityAdapter): RenderActivity
  property<T>(target: object, definition: WebPropertyDefinition<T>): WebProperty<T>
  propertyGroup<const P extends Record<string, WebProperty<any>>>(
    properties: P,
  ): WebPropertyGroup<P>
  pointerFollow(region: HTMLElement, options?: WebPointerOptions): WebPointerFollow
  dropZones(
    source: HTMLElement,
    options: import('./drop-zones.js').WebDropZoneOptions,
  ): import('./drop-zones.js').DropZones
  viewportEnter(
    target: HTMLElement | readonly HTMLElement[],
    options?: WebViewportOptions,
  ): WebViewportEntrance
  seekableTimeline(
    steps: readonly WebSeekableStep[],
    options?: WebSceneOptions,
  ): WebAnimation
  animateLayout(
    container: HTMLElement,
    changeOrOptions?: (() => void) | WebLayoutOptions | SpringName,
    options?: WebLayoutOptions | SpringName,
  ): import('../core/playback.js').Animation
  animateSize(
    target: HTMLElement,
    values: WebSizeValues,
    changeOrOptions?: (() => void) | WebSizeOptions | SpringName,
    options?: WebSizeOptions | SpringName,
  ): WebSizeAnimation
  scrollValue(source?: WebScrollSource, options?: WebScrollValueOptions): WebScrollValue
  scrollLinked(
    source: WebScrollSource,
    target: HTMLElement,
    frames: WebScrollKeyframes,
    options: WebScrollOptions,
  ): WebScrollLink
  /** Accept a supported size/pivot change without replacing animation ownership. */
  refresh(target: HTMLElement): void
  /** Observe size changes on an already claimed surface. Dispose with its owner. */
  observeGeometry(target: HTMLElement): WebBinding
  zoomable(image: HTMLImageElement, options?: WebZoomableOptions): WebZoomable
  scrollHeader(source: HTMLElement, options: WebScrollHeaderOptions): WebScrollHeader
  reorder<K extends ReorderKey>(
    container: HTMLElement,
    options: WebReorderOptions<K>,
  ): WebReorder<K>
  gestures(target: HTMLElement, options?: WebGesturesOptions): WebGestures
  drag(target: HTMLElement, options?: WebDragOptions): WebDrag
  motionValue(initial: number): WebMotionValue
  springValue(source: WebReadableValue, options?: WebSpringOptions): WebSpringValue
  bind(target: HTMLElement, values: WebBindings): WebBinding
  animate(
    target: WebMotionValue,
    animation: number | readonly (number | null)[],
    options?: import('./value-playback.js').WebValueAnimationOptions | SpringName,
  ): WebAnimation
  animate(
    target: HTMLElement | readonly HTMLElement[],
    animation: Keyframes | string,
    options?: AnimateOptions | SpringName,
  ): WebAnimation
  set(target: WebMotionValue, value: number): void
  set(target: HTMLElement | readonly HTMLElement[], values: Values): WebAnimation
  press(target: HTMLElement, values?: Values, options?: WebPressOptions): WebPress
  stop(target: WebMotionValue, options?: { layer?: string }): void
  stop(
    target: HTMLElement | readonly HTMLElement[],
    properties?: readonly import('./types.js').KeyframeProperty[],
    options?: { layer?: string },
  ): void
  configure(options: WebConfig): void
  definePreset(name: string, preset: Preset): void
  release(target: HTMLElement): void
  dispose(): void
}
