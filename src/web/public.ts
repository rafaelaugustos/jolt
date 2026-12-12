import type { ListChanges } from '../core/list-changes.js'
import type { WebListChangesOptions } from './list-changes.js'
export type {
  ListChanges,
  WebListChangesOptions,
  WebListAdapter,
} from './list-changes.js'
export type { WebRig, RigDefinition, RigPart, RigSocket, RigTransform } from './rig.js'
export type { WebGradientText, WebGradientTextOptions } from './gradient-text.js'
import type {
  WebMotionBehavior,
  MotionBehaviorsOptions,
  MotionBehaviors,
} from './behaviors.js'
export { cubicBezier } from '../core/easing.js'
export { origamiSpring, springs } from '../core/transition.js'
export { presets } from '../core/presets.js'
export { createPreset } from '../core/preset-recipe.js'
export type {
  PortablePresetName,
  PresetParameters,
  PresetRecipe,
} from '../core/preset-recipe.js'
export type {
  WebBehaviorContext,
  WebMotionBehavior,
  BehaviorRun,
  BehaviorResult,
  BehaviorStatus,
  MotionBehaviorsOptions,
  MotionBehaviors,
} from './behaviors.js'
import type {
  TimelineCue,
  TimelineCueOptions,
  CuedTimeline,
} from '../core/timeline-cues.js'
export type {
  TimelineCue,
  TimelineCueOptions,
  CuedTimeline,
} from '../core/timeline-cues.js'
export { resolveListTarget } from './return-target.js'
export type {
  WebDropZoneOptions,
  DropZones,
  DropTarget,
  DropEvent,
  DropMoveEvent,
  DropPadding,
  DropRect,
  DropEffect,
} from './drop-zones.js'
export type {
  WebReturnContext,
  WebReturnTarget,
  WebListTargetOptions,
} from './return-target.js'
export type { WebNavigationEntry, WebNavigationEntryOptions } from './navigation-entry.js'
export type {
  WebInteractiveNavigation,
  WebInteractiveNavigationOptions,
  WebNavigationState,
} from './interactive-navigation.js'
export type { WebGlass, WebGlassOptions } from './glass.js'
export type {
  WebSensorKind,
  WebSensorStatus,
  WebSensorOptions,
  WebSensor,
  WebRotationSensor,
  WebGravitySensor,
  WebVectorSensor,
} from './sensors.js'
export type { Haptic, HapticStyle, HapticOptions, WebHapticResult } from './haptics.js'
export type {
  WebKeyboardState,
  WebKeyboardOptions,
  WebKeyboardSubscription,
} from './keyboard.js'
export type {
  WebSheetSnap,
  WebSheetChangeCause,
  WebBottomSheetOptions,
  WebBottomSheet,
} from './bottom-sheet.js'
export type {
  WebModalState,
  WebInteractiveModalOptions,
  WebInteractiveModal,
} from './interactive-modal.js'
export type {
  WebSharedNavigationOptions,
  WebSharedNavigationRequest,
  WebSharedNavigationResult,
  WebSharedNavigationOperation,
  WebSharedNavigation,
} from './shared-navigation.js'
export type {
  WebPhysicsVector,
  WebPhysicsLine,
  WebPhysicsAttachment,
  WebPhysicsSnap,
  WebPhysicsDrag,
  WebCircleBody,
  WebPhysicsSpring,
  WebPhysicsOptions,
  WebPhysicsSnapshot,
  WebPhysicsWorld,
} from './physics.js'
export type {
  WebSymbolEffectName,
  WebSymbolEffectOptions,
  WebSymbolEffect,
} from './symbol-effect.js'
import type { WebParticles, WebParticleOptions, WebConfettiOptions } from './particles.js'
import type { WebBlur, WebBlurOptions } from './blur.js'
import type { WebShape, WebShapeOptions } from './shape.js'
import type { Drawing } from '../core/drawing.js'
import type { WebDrawingOptions as DrawingOptions } from './drawing.js'
export type { WebDrawingOptions, WebDrawingOptions as DrawingOptions } from './drawing.js'
export type {
  Drawing,
  DrawingValues,
  DrawingItem,
  DrawingStyle,
  DrawingSnapshot,
} from '../core/drawing.js'
export { drawingLimits } from '../core/drawing.js'
import type { WebLiquid, WebLiquidOptions } from './liquid.js'
import type {
  WebImageEffect,
  WebImageEffectName,
  WebImageEffectOptions,
} from './image-effect.js'
export type { WebParticles, WebParticleOptions, WebConfettiOptions } from './particles.js'
export type { WebBlur, WebBlurOptions } from './blur.js'
export type { WebShape, WebShapeOptions, WebShapeValues } from './shape.js'
export type { WebLiquid, WebLiquidOptions } from './liquid.js'
export type {
  WebImageEffect,
  WebImageEffectName,
  WebImageEffectOptions,
} from './image-effect.js'
import type { ReorderKey } from '../core/reorder.js'
import type { WebGradient, WebGradientOptions } from './gradient.js'
import type { WebShimmerOptions, WebLoaderOptions, WebLoadingEffect } from './loading.js'
export type {
  WebGradient,
  WebGradientOptions,
  WebGradientValues,
  WebGradientBindings,
  WebGradientType,
} from './gradient.js'
export type { WebShimmerOptions, WebLoaderOptions, WebLoadingEffect } from './loading.js'
import type { WebRevealOptions, WebConcealOptions } from './reveal.js'
import type { WebTextOptions, WebRollOptions } from './text-effect.js'
export type { WebRevealOptions, WebConcealOptions } from './reveal.js'
export type { WebTextOptions, WebRollOptions } from './text-effect.js'
import type { WebZoomable, WebZoomableOptions } from './zoomable.js'
import type { WebScrollHeader, WebScrollHeaderOptions } from './scroll-header.js'
import type { WebReorder, WebReorderOptions } from './reorder.js'
export type {
  WebZoomable,
  WebZoomableOptions,
  WebZoomState,
  WebPhotoDismissal,
} from './zoomable.js'
export type {
  WebScrollHeader,
  WebScrollHeaderOptions,
  WebRefreshContext,
  WebHeaderItem,
} from './scroll-header.js'
export type {
  WebReorder,
  WebReorderOptions,
  WebReorderItem,
  WebReorderCancelReason,
} from './reorder.js'
export type { ReorderKey, ReorderMove } from '../core/reorder.js'
import type { WebGestures, WebGesturesOptions } from './gestures.js'
export type {
  WebGestures,
  WebGesturesOptions,
  WebGestureBounds,
  WebGesturePosition,
  WebGestureEvent,
} from './gestures.js'
export type { WebGestureScrollOptions } from './gesture-scroll.js'
export type { WebPathDrawing, WebPathOptions, WebPathTransition } from './stroke.js'
export type {
  WebMotionStates,
  WebMotionState,
  WebMotionDefinitions,
  WebMotionStatesOptions,
  WebStateTransition,
} from './motion-states.js'
export type {
  WebStep,
  WebTimelineStep,
  WebSequenceOptions,
  SequencePosition,
  PlayableAnimation,
  TimelineAnimation,
} from './sequence.js'
export type { WebDecayOptions, WebDecayVelocity } from './decay.js'
export type { WebValueAnimationOptions } from './value-playback.js'
import type { WebDrag, WebDragOptions } from './drag.js'
import type { WebMotionScope } from './scope.js'
import type { WebSharedLayout, WebSharedLayoutOptions } from './shared-layout.js'
export type {
  WebSharedLayout,
  WebSharedLayoutOptions,
  WebSharedLayoutAnimation,
  WebSharedLayoutResult,
} from './shared-layout.js'
import type { WebDiagnostics, WebDiagnosticsOptions } from './diagnostics.js'
export type {
  WebDiagnostics,
  WebDiagnosticsOptions,
  WebDiagnosticEvent,
  WebDiagnosticReason,
  WebDiagnosticSnapshot,
  WebDiagnosticTarget,
} from './diagnostics.js'
import type { WebPointerFollow, WebPointerOptions } from './pointer.js'
import type { RenderActivity, RenderActivityAdapter } from '../core/render-activity.js'
import type { WebProperty, WebPropertyDefinition, WebPropertyGroup } from './property.js'
export type {
  WebProperty,
  WebPropertyDefinition,
  WebPropertyGroup,
  WebGroupValues,
} from './property.js'
export type { RenderActivity, RenderActivityAdapter } from '../core/render-activity.js'
import type { WebViewportEntrance, WebViewportOptions } from './viewport.js'
import type { WebItem, WebItemsOptions, WebItemsAnimation } from './items.js'
export type { WebItem, WebItemKey, WebItemsOptions, WebItemsAnimation } from './items.js'
export type { WebMotionScope, WebMotionResource } from './scope.js'
export type { WebPointerFollow, WebPointerOptions } from './pointer.js'
export type { WebViewportEntrance, WebViewportOptions } from './viewport.js'
export type { WebDrag, WebDragOptions, WebDragEvent, WebDragRelease } from './drag.js'
import type { WebSpringOptions, WebSpringValue } from './spring-value.js'
export type { WebSpringOptions, WebSpringValue } from './spring-value.js'
import type {
  WebMotionValue,
  WebReadableValue,
  WebBindings,
  WebBinding,
} from './value.js'
export type {
  WebMotionValue,
  WebReadableValue,
  WebBindings,
  WebBinding,
  WebMapOptions,
} from './value.js'
import type {
  WebScrollValueOptions,
  WebScrollSource,
  WebScrollValue,
  WebScrollKeyframes,
  WebScrollOptions,
  WebScrollLink,
} from './scroll.js'
export type {
  WebElementScrollRange,
  WebScrollAlignment,
  WebScrollEdge,
} from './scroll-range.js'
export type {
  WebScrollValueOptions,
  WebScrollSource,
  WebScrollValue,
  WebScrollKeyframes,
  WebScrollOptions,
  WebScrollLink,
} from './scroll.js'
import { createWebRuntime as createInternalRuntime } from './runtime.js'
import type { WebSizeAnimation, WebSizeOptions, WebSizeValues } from './size.js'
export type { WebSizeAnimation, WebSizeOptions, WebSizeValues } from './size.js'
export type { WebColorValue } from './value.js'
import type { WebLayoutOptions } from './layout.js'
export type { WebLayoutOptions } from './layout.js'
import type { WebSeekableStep, WebSceneOptions } from './scene.js'
export type { WebSeekableStep, WebSceneOptions } from './scene.js'
import type { WebPress, WebPressOptions } from './press.js'
export type { WebPress, WebPressOptions, WebPressState } from './press.js'
import type {
  AnimateOptions,
  Keyframes,
  PlaybackAnimation,
  Preset,
  Property,
  RuntimeOptions,
  SpringName,
  Values,
  WebConfig,
} from './types.js'

export type {
  AnimateOptions,
  KeyframeProperty,
  KeyframeValue,
  Keyframes,
  Preset,
  Property,
  RuntimeOptions,
  SpringName,
  Stagger,
  Transition,
  Values,
  WebConfig,
} from './types.js'

/** Experimental finite playback handle. Activation/disposal resolves ready. */
export interface WebAnimation extends PlaybackAnimation {
  readonly ready: Promise<void>
  /** Cancel only selected channels still owned by this handle. */
  stop(
    properties?: readonly import('./types.js').KeyframeProperty[],
    options?: { layer?: string },
  ): void
}

import type { WebRuntimeMethods } from './runtime-methods.js'
import { attach } from './context.js'
export type { WebMotion } from './context.js'

/** Experimental DOM context; platform/framework adapters are not public APIs. */
export interface WebRuntime extends Pick<
  WebRuntimeMethods,
  | 'reducedMotion'
  | 'onReducedMotion'
  | 'scope'
  | 'animate'
  | 'set'
  | 'stop'
  | 'sequence'
  | 'timeline'
  | 'configure'
  | 'definePreset'
  | 'release'
  | 'dispose'
  | 'refresh'
  | 'observeGeometry'
> {}

/** Call after mounting in a browser; importing this module is safe during SSR. */
export function createWebRuntime(
  document: Document,
  options?: RuntimeOptions,
): WebRuntime {
  const runtime = createInternalRuntime(document, options)
  // Keep diagnostics, ownership internals and driver implementation off the
  // package API, including at runtime rather than only in the declarations.
  const motion: WebRuntime = {
    reducedMotion: runtime.reducedMotion.bind(runtime),
    onReducedMotion: runtime.onReducedMotion.bind(runtime),
    scope: runtime.scope.bind(runtime),
    animate: runtime.animate.bind(runtime),
    set: runtime.set.bind(runtime),
    stop: runtime.stop.bind(runtime),
    sequence: runtime.sequence.bind(runtime),
    timeline: runtime.timeline.bind(runtime),
    configure: runtime.configure.bind(runtime),
    definePreset: runtime.definePreset.bind(runtime),
    release: runtime.release.bind(runtime),
    dispose: runtime.dispose.bind(runtime),
    refresh: runtime.refresh.bind(runtime),
    observeGeometry: runtime.observeGeometry.bind(runtime),
  }
  attach(motion, runtime)
  return motion
}

export type { LayoutExit } from '../core/layout-exit.js'
export { gestureRelations } from '../core/gesture-relations.js'
export type {
  GestureRelation,
  GestureRelations,
  GestureRecognizerKind,
} from '../core/gesture-relations.js'

export { listTransferScroll } from './list-transfer-scroll.js'
export {
  listTransferOptions,
  type ListTransferMove,
  type TransferScrollPort,
} from '../core/list-transfer.js'
