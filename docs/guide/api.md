# API

Choose the import for your platform. On the Web, pass a runtime or scope to the function from its [feature entry](./web-runtime#feature-entries). Use [`inspect`](./web-interactions#inspect) for a snapshot or the [build report](./compile#build-report) to see which calls were compiled.

- [**createMotionInspector**](./motion-inspector) — optional development inspection, native batches, ownership, binding graphs and reproducible spring tuning.

## Entry points {#entries}

Every public entry of the package and what it exports at runtime. Platforms and peer dependencies are in the [install table](./install#entries).

- [`@rafaelaugusto/jolt`](./animating) — NativeScript
  - Motion — `animate`, `createPreset`, `cubicBezier`, `decay`, `definePreset`, `origamiSpring`, `playbackProgress`, `presets`, `seekableTimeline`, `sequence`, `set`, `springs`, `stop`, `timeline`, `toView`, `withTimelineCues`.
  - Values and lifecycle — `bind`, `configure`, `motionBehaviors`, `motionScope`, `motionStates`, `motionValue`, `onReducedMotion`, `reducedMotion`, `renderActivity`, `springValue`.
  - Layout and scrolling — `ScrollHeaderSurface`, `animateItems`, `animateLayout`, `animateSize`, `collectionViewListAdapter`, `currentKeyboard`, `followKeyboard`, `listChanges`, `listTransferOptions`, `listTransferScroll`, `onKeyboard`, `scrollHeader`, `scrollLinked`, `scrollValue`, `viewportEnter`.
  - Input and gestures — `drag`, `dropZones`, `gestureRelations`, `haptic`, `interactionSurface`, `nativeGestureRecognizer`, `pointerFollow`, `press`, `zoomable`.
  - Drawing and effects — `animateText`, `conceal`, `confetti`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `rollTo`, `shimmer`, `symbolEffect`.
- [`@rafaelaugusto/jolt/vue`](./vue) — Vue plugin (`default`) · `JoltTransition`, `JoltTransitionGroup`, `install`, `transitionHooks`, `useBinding`, `useKeyboard`, `useMotionScope`, `useMotionValue`, `useReducedMotion`, `useScrollValue`, `useShape`, `vAnimate`, `vGradient`, `vPress`.
- [`@rafaelaugusto/jolt/engine`](./install#full-engine) — `fullEngine`.
- [`@rafaelaugusto/jolt/gestures`](./gestures) — `GestureSurface`, `gestureRelations`, `gestures`, `scrollHandoff`.
- [`@rafaelaugusto/jolt/interaction`](./interaction-graphs) — `interaction`, `packedInteraction`.
- [`@rafaelaugusto/jolt/appkit`](./native-properties#desktop-motion) — Experimental desktop API
  - Motion — `appKitMotion`, `configure`, `createPreset`, `seekableTimeline`, `sequence`, `stagger`, `withTimelineCues`.
  - Values and lifecycle — `bind`, `motionBehaviors`, `motionScope`, `motionStates`, `motionValue`, `onReducedMotion`, `presence`, `propertyGroup`, `reducedMotion`, `registerNativeProperty`, `springValue`.
  - Layout and scrolling — `animateLayout`, `animateSize`, `bottomSheet`, `collectionChanges`, `interactiveNavigation`, `layoutFrame`, `reorder`, `scrollHeader`, `scrollLinked`, `scrollSource`, `scrollValue`, `sharedElement`, `tableChanges`, `viewportEnter`.
  - Input and gestures — `drag`, `dropZones`, `haptic`, `interactionSurface`, `pan`, `pinch`, `pointerFollow`, `pointerSource`, `press`, `rotate`.
  - Drawing and effects — `animateText`, `blur`, `conceal`, `confetti`, `drawBatch`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `rollTo`, `shape`, `shimmer`.
  - MapKit / SceneKit — `mapKitCamera`, `mapKitCoordinate`, `sceneKitFieldOfView`, `sceneKitLightColor`, `sceneKitLightIntensity`, `sceneKitMaterialDiffuse`, `sceneKitMaterialEmission`, `sceneKitMaterialTransparency`, `sceneKitPose`.
- [`@rafaelaugusto/jolt/windows`](./native-properties#desktop-motion) — Experimental desktop API · `animateLayout`, `layoutFrame`, `pointerFollow`, `pointerSource`, `scrollLinked`, `scrollSource`, `scrollValue`, `sequence`, `stagger`, `viewportEnter`, `windowsMotion`.
- [`@rafaelaugusto/jolt/native`](./native-properties) — `checkNativeProperty`, `mapKitCamera`, `mapKitCoordinate`, `mapLibreCamera`, `mapLibreCoordinate`, `propertyGroup`, `registerNativeProperty`, `sceneKitEnvironmentIntensity`, `sceneKitFieldOfView`, `sceneKitLightColor`, `sceneKitLightIntensity`, `sceneKitMaterialDiffuse`, `sceneKitMaterialEmission`, `sceneKitMaterialTransparency`, `sceneKitPose`, `sceneKitUniform`.
- [`@rafaelaugusto/jolt/bottom-sheet`](./bottom-sheet) — `GestureSurface`, `bottomSheet`.
- [`@rafaelaugusto/jolt/reorder`](./reorder) — `ReorderHandle`, `ReorderSurface`, `collectionViewReorderAdapter`, `coreListAdapter`, `realizedRowsAdapter`, `reorder`.
- [`@rafaelaugusto/jolt/shared-layout`](./shared-layout) — `sharedLayout`.
- [`@rafaelaugusto/jolt/testing`](./interaction-replay) — `parseTrace`, `recordInteraction`, `replayInteraction`, `replayPlot`, `replaySensor`, `scrollHandoffTraceGraph`, `traceRandom`.
- [`@rafaelaugusto/jolt/testing/native`](./interaction-replay) — `ReplayClock`, `motionTraceGraph`, `nativeScrollHandoffTraceGraph`, `nativeTracePosition`, `observeScrollHandoffInputs`, `observeTraceInputs`, `replayPan`, `replayWithDriver`, `traceMetadata`, `traceNow`, `traceSettings`.
- [`@rafaelaugusto/jolt/inspector`](./motion-inspector) — `createMotionInspector`, `inspectorPlot`, `inspectorSpring`, `springCode`.
- [`@rafaelaugusto/jolt/shared-navigation`](./shared-navigation) — `resolveListTarget`, `sharedNavigation`, `sharedNavigationEntry`.
- [`@rafaelaugusto/jolt/interactive-navigation`](./interactive-navigation) — `interactiveModal`, `interactiveNavigation`.
- [`@rafaelaugusto/jolt/predictive-back`](./predictive-back) — `predictiveBack`.
- [`@rafaelaugusto/jolt/sensors`](./device-sensors) — `sensor`.
- [`@rafaelaugusto/jolt/physics`](./circle-physics) — `physicsWorld`.
- [`@rafaelaugusto/jolt/shapes`](./shapes) — `drawBatch`, `drawingLimits`, `shape`.
- [`@rafaelaugusto/jolt/rig`](./native-composition) — `rig2d`.
- [`@rafaelaugusto/jolt/blur`](./blur) — `blur`.
- [`@rafaelaugusto/jolt/glass`](./glass) — `GlassContainer`, `GlassView`, `supportsLiquidGlass`.
- [`@rafaelaugusto/jolt/web`](./web-runtime) — `createPreset`, `createWebRuntime`, `cubicBezier`, `drawingLimits`, `gestureRelations`, `listTransferOptions`, `listTransferScroll`, `origamiSpring`, `presets`, `resolveListTarget`, `sequence`, `springs`. The runtime carries the core (`animate`, `set`, `stop`, `scope`, `configure`, `observeGeometry`); every other capability is a function from the entries below that takes the runtime or a scope first. Layers, motion paths, gravity, shadows and `repeatDelay` need the [full engine](./web-runtime#full-engine).
- [`@rafaelaugusto/jolt/web/blur`](./web-surfaces) — `blur`.
- [`@rafaelaugusto/jolt/web/bottom-sheet`](./web-platforms) — `bottomSheet` with every execution.
- [`@rafaelaugusto/jolt/web/diagnostics`](./web-interactions) — `diagnostics`, [`inspect`](./web-interactions#inspect).
- [`@rafaelaugusto/jolt/web/effects`](./web-effects) — `conceal`, `confetti`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `shimmer`, `symbolEffect`.
- [`@rafaelaugusto/jolt/web/engine`](./web-runtime#full-engine) — `fullEngine`.
- [`@rafaelaugusto/jolt/web/gesture-sheet`](./web-native-scrolling#entries) — `bottomSheet`, pointer gestures only.
- [`@rafaelaugusto/jolt/web/value-drag`](./web-gestures) — `dragValue`.
- [`@rafaelaugusto/jolt/web/gestures`](./web-gestures) — `drag`, `dropZones`, `gestures`, `pointerFollow`.
- [`@rafaelaugusto/jolt/web/interaction`](./interaction-graphs#web) — `interaction`, `packedInteraction`.
- [`@rafaelaugusto/jolt/web/glass`](./web-parity) — `glass`.
- [`@rafaelaugusto/jolt/web/haptics`](./web-parity) — `haptic`.
- [`@rafaelaugusto/jolt/web/interactive-navigation`](./web-platforms) — `interactiveModal`, `interactiveNavigation`.
- [`@rafaelaugusto/jolt/web/keyboard`](./web-platforms) — `followKeyboard`, `onKeyboard`.
- [`@rafaelaugusto/jolt/web/layout`](./web-visual) — `animateLayout`, `animateSize`.
- [`@rafaelaugusto/jolt/web/lists`](./web-collections) — `animateItems`, `listChanges`.
- [`@rafaelaugusto/jolt/web/physics`](./web-orchestration) — `decay`, `physicsWorld`.
- [`@rafaelaugusto/jolt/web/press`](./web-press) — `press`.
- [`@rafaelaugusto/jolt/web/property`](./portable-foundations) — `property`, `propertyGroup`, `renderActivity`.
- [`@rafaelaugusto/jolt/web/reorder`](./web-gestures) — `reorder`.
- [`@rafaelaugusto/jolt/web/rig`](./portable-composition) — `rig2d`.
- [`@rafaelaugusto/jolt/web/scroll`](./web-support) — `scrollHeader`, `scrollLinked`, `scrollValue`, `viewportEnter`.
- [`@rafaelaugusto/jolt/web/scroll-sheet`](./web-native-scrolling#entries) — `bottomSheet`, native scrolling only, without the engine.
- [`@rafaelaugusto/jolt/web/scroll-snap`](./web-native-scrolling) — `carousel`, `swipeToDismiss`.
- [`@rafaelaugusto/jolt/web/sensors`](./web-parity) — `sensor`.
- [`@rafaelaugusto/jolt/web/shapes`](./portable-foundations) — `drawBatch`, `shape`.
- [`@rafaelaugusto/jolt/web/shared-layout`](./web-interactions) — `sharedLayout`.
- [`@rafaelaugusto/jolt/web/shared-navigation`](./web-platforms) — `sharedNavigation`, `sharedNavigationEntry`.
- [`@rafaelaugusto/jolt/web/states`](./portable-composition) — `motionBehaviors`, `motionStates`.
- [`@rafaelaugusto/jolt/web/stroke`](./web-orchestration) — `drawPath`.
- [`@rafaelaugusto/jolt/web/text`](./web-effects) — `animateText`, `rollTo`.
- [`@rafaelaugusto/jolt/web/timeline`](./web-visual) — `seekableTimeline`, `timeline`, `withTimelineCues`.
- [`@rafaelaugusto/jolt/web/values`](./web-dynamic) — `bind`, `motionValue`, `playbackProgress`, `springValue`.
- [`@rafaelaugusto/jolt/web/zoom`](./web-parity) — `zoomable`.
- [`@rafaelaugusto/jolt/web/vue`](./web-vue) — `JoltTransitionGroup`, `createViewportEnterDirective`, `useReducedMotion`, `useShape`, `useWebMotion`.
- [`@rafaelaugusto/jolt/react`](./frameworks) — `useAnimate`, `usePress`.
- [`@rafaelaugusto/jolt/svelte`](./frameworks) — `animate`, `press`.
- [`@rafaelaugusto/jolt/solid`](./frameworks) — `animate`, `press`.
- [`@rafaelaugusto/jolt/angular`](./frameworks) — `JoltAnimateDirective`, `JoltIfDirective`, `JoltPressDirective`.
- [`@rafaelaugusto/jolt/audio`](./interaction-depth) — `audioCue`.
- [`@rafaelaugusto/jolt/web/audio`](./interaction-depth) — `audioCue`.
- [`@rafaelaugusto/jolt/scene`](./sampled-scenes) — `createScene`.
- [`@rafaelaugusto/jolt/scene/stage`](./directed-scenes) — `stageScene`, `amplitudeEnvelope`, `detectBeats`, `pausesBetween`.
- [`@rafaelaugusto/jolt/scene/record`](./motion-recording) — `createRecorder`.
- [`@rafaelaugusto/jolt/web/record`](./motion-recording#web) — `recordElements`.
- [`@rafaelaugusto/jolt/vite`](./compile) — `jolt` Vite plugin.
- [`@rafaelaugusto/jolt/webpack`](./compile) — `JoltWebpackPlugin`.
- [`@rafaelaugusto/jolt/compiler`](./compile) — Build tools
  - Vite / webpack — `jolt`, `JoltWebpackPlugin`.
  - Web — `planElement`, `planWebMotion`, `defaultViewRange`, `entranceCss`, `inViewCss`, `interactionCss`.
  - Frameworks — `compileAngularMotion`, `compileReactMotion`, `compileSolidMotion`, `compileSvelteMotion`, `compileVueMotion`.
  - Source analysis — `compileCallSites`, `compileGraphs`, `compileModule`, `parseLiteral`, `sourceFiles`, `staticCallsIn`.
  - NativeScript — `nativeCurveTables`, `curveTableModule`, `curveTablesFor`.
- [`@rafaelaugusto/jolt/compiled`](./compile) — `registerCurveTables`, `curveTableUse`, `forgetCurveTables`.
- [`@rafaelaugusto/jolt/web/compiled`](./compile) — Compiler output · `compiledHaptic`, `compiledRuntime`, `inViewFallback`, `play`, `scrollLinked`, `sequence`.
- [`@rafaelaugusto/jolt/web/inspector`](./portable-tools) — `createMotionInspector`, `inspectorPlot`, `inspectorSpring`, `springCode`.
- [`@rafaelaugusto/jolt/web/testing`](./portable-tools) — `parseTrace`, `recordInteraction`, `replayInteraction`, `replayPlot`, `replaySensor`, `traceRandom`.
- [`@rafaelaugusto/jolt/web/react`](./web-frameworks) — `useAnimate`, `useHover`, `useInView`, `useMotion`, `usePresence`, `usePress`.
- [`@rafaelaugusto/jolt/web/angular`](./web-frameworks) — `JoltAnimateDirective`, `JoltHoverDirective`, `JoltIfDirective`, `JoltInViewDirective`, `JoltMotionDirective`, `JoltPressDirective`.
- [`@rafaelaugusto/jolt/web/svelte`](./web-frameworks) — `animate`, `createActions`, `createPresence`, `hover`, `inView`, `motion`, `press`.
- [`@rafaelaugusto/jolt/web/solid`](./web-frameworks) — `animate`, `createDirectives`, `createPresence`, `hover`, `inView`, `motion`, `press`.

## Animating

- [**recordInteraction / replayInteraction**](./interaction-replay) — optional development traces, controlled-clock replay and native regression probes. Available since beta.18.
- [**sharedLayout(container, options)**](./shared-layout) — optional same-page shared identities, native snapshots, crossfades and interruption. Available since beta.18.
- [**sharedNavigationEntry(frame, options)**](./shared-gestures) — interactive native image/card return on stable iOS and Android 14+ pages. Available since rc.1.
- [**resolveListTarget(context, options)**](./return-targets) — bounded current-cell resolution by stable key for shared return after recycling, scrolling or reordering. Available since rc.1.
- [**entry.returnToSource(options?)**](./gallery) — return a held photo pose through current-cell resolution, carrying translation velocity and viewport clipping into the native flight.
- [**sharedNavigation(frame, options)**](./shared-navigation) — optional native image/card motion across programmatic routes, scoped tags and bounded fallback. Available since rc.1.
- [**interactiveNavigation(frame, options)**](./interactive-navigation) — native iOS edge-swipe page transitions with cancellation, velocity-aware spring completion and Core/router history. Available since rc.1.
- [**predictiveBack(view, values, options)**](./predictive-back) — native Android 14+ system-back progress, spring cancellation and one guarded commit. Available since rc.1.
- `animate(target, keyframes | preset, transition?)` — [paths](./paths), [colors](./colors), [corners, borders and shadows](./decorations)
- [`interactionSurface(target)`](./interaction-surface) — opt into native touch geometry for an animated subtree.
- [`animateLayout(container, change?, options?)`](./layout) — animate the next layout of a container’s direct children.
- [`animateSize(view, dimensions, change?, options?)`](./size) — animate actual width/height/auto with text reflow, pause/resume and scope ownership; performs JS layout per frame.
- [`motionScope()`](./motion-controllers) — own animation handles, subscriptions and component lifecycle.
- [`motionStates(targets, definitions, options?)`](./motion-controllers#named-visual-states) — coordinated, interruptible named visual states; [`attach()` and `ref()`](./motion-controllers#views-that-come-back) keep them on views that are recreated, and a transition can [set targets apart](./motion-controllers#a-transition-per-target).
- [`motionValue(initial)`, `bind(target, bindings)`](./motion-values) — one value driving several properties and views; `animate()`, `set()` and `stop()` take a value too. [`scrollValue(scrollView, { axis? })`](./motion-values#scroll-offsets) is a scroll offset as a value.
- [`springValue(source, options?)`](./live-springs) — retained native followers with position/velocity continuity, native chains, numeric mappings and transform/opacity layers. Dispose the subscription with its owning scope.
- [`gestures(surface, options?)`](./gestures) and `GestureSurface` — native pan/pinch/rotation, tap relationships and core ScrollView handoff, from the optional `@rafaelaugusto/jolt/gestures` entry point.
- [`bottomSheet(panel, options)`](./bottom-sheet) — optional in-page sheet with native scroll handoff, dynamic snaps, keyboard following, accessible actions, an Android predictive back preview, change causes and an `onBack` that can keep the sheet open.
- [`reorder(list, options)`](./reorder) — optional flat Core ListView reordering with stable keys, variable heights, native edge scrolling and keyboard/accessibility moves.
- [`value.subscribe(listener, { immediate? })`](./motion-values#observing-outside-views) — observe numbers, derived colors and scroll values in JavaScript; returns unsubscribe.
- [`animate(value, target, { layer })`, `stop(value, { layer })`](./motion-values#layers-on-a-value) — additive scalar layers before mappings.
- [`animate(target, { y }, { type: 'gravity' })`](./gravity) — ballistic fall and bounce to one fixed landing.
- [`decay(target, velocity, options?)`](./decay)
- [`gradient(target, options)`](./gradients) — native linear, radial and conic gradients with mixed static/motion-value components (`GradientBindings`); returns a `Gradient` with `bind()`, `animate()`, `set()`, `stop()`, `suspend()`, `resume()`, `suspended` and `remove()`. [`motionScope().gradient()` and `v-gradient`](./gradients#scopes-and-vue) own it for a scope or a template.
- `stop(target, properties?)`
- [`set(target, values)`](./interrupting#setting-values-without-animating) — applies values at once and stops what animates them.
- [`playbackProgress(animation)`](./playback) — read-only, observable progress on an existing animation’s clock.
- [`timeline(steps)`](./sequences) — pause and resume active and pending steps together.
- [`seekableTimeline(steps, { paused? })`](./sequences#seekable-scenes) — finite native scene seeking for explicit view/value tracks.
- [`@rafaelaugusto/jolt/native`](./native-properties) — optional property registry, native maps and SceneKit cameras, [lights and materials](./scene-lighting), and [camera FOV](./scene-camera).
- [`sequence(steps)`](./sequences) — overlapping steps and fixed positions.
- `press(target, pressed?, transition?)`
- [`drag(target, options?)`](./drag) — with `value`, the gesture drives a [motion value](./motion-values#dragging) instead of the view.
- [`physicsWorld(container, bodies, options)`](./circle-physics) — native circle collisions, drag/release and lifecycle ownership.
- [`motionBehaviors()`, `gradientText()`, `withTimelineCues()`, `/rig` / `rig2d()`](./native-composition) — Native scenes and retained resources.
- [`shape()`](./shapes) — native SVG stroke drawing and matching-path morphing.
- [`blur()`](./blur) — animate an owned native blur amount.
- [`GlassContainer` / `GlassView`](./glass) — native iOS 26 Liquid Glass fusion using existing transform playback.
- [`world.attach()` / `world.snapTo()`](./physics-attachments) — native anchor springs and release snap points.
- [`world.spring(id, options | null)`](./physics-attachments#body-springs) — elastic links between circle centers.
- [`sensor(kind, options)`](./device-sensors) — optional native rotation/gravity sources for motion values, bindings and springs.
- [`scrollHeader(list, options)`](./scroll-header) — native Core ListView composition: measured hero, parallax, title handoff, pinned section and stable item anchors. Optional native pull-to-refresh uses `onRefresh` and `ScrollHeaderSurface`; `refreshIndicator` themes or hides its ring.
- [`scrollLinked(scrollView, target, keyframes, { range, axis? })`](./scroll-linked) — returns a cleanup function.
- [`animateItems(list, keyframes | preset, options?)`](./lists) — rows as they appear, with `once`; returns a cleanup function.
- [`viewportEnter(targets, keyframes | preset, options?)`](./lists#viewport-enter) — entrances for views scrolling into a `ScrollView`; returns a handle with `refresh()` and `dispose()`.
- [`followKeyboard(target, options?)`](./keyboard) — moves a view with the keyboard on iOS and Android 7+; returns a cleanup function.
- [`onKeyboard(callback)`](./keyboard#keyboard-state) — how much of the window the keyboard covers, with its timing; returns a cleanup function.
- [`currentKeyboard()`](./keyboard#current-keyboard) — the last state `onKeyboard()` reported.
- [`symbolEffect(image, effect, options?)`](./symbol-effects) — iOS SF Symbols.
- [`shimmer(target, options?)`](./shimmer) — loading placeholders on iOS and Android; returns a cleanup function.
- [`liquid(image, options?)`](./liquid) — iOS texture deformation; returns a `LiquidEffect` with `pause()`, `resume()` and `stop()`.
- [`imageEffect(image, name, options?)`](./image-effects) — native ripple, touch distortion and deterministic dissolve; playback controls and explicit compatibility fallback.
- [`zoomable(image, options?)`](./photo-zoom) — native photo pinch, double-tap zoom, bounded pan and optional dismissal intents.
- [`loader(target, options?)`](./loaders) — dots, bars and ring indicators on iOS and Android; returns a cleanup function.
- [`reveal(target, options?)`, `conceal(target, options?)`](./reveal) — circular visibility transitions on iOS and Android; return an `Animation`.
- [`animateText(label, options?)`](./text) — letter-by-letter or word-by-word entrances on iOS and Android; returns an `Animation`.
- [`rollTo(label, value, options?)`](./rolling) — rolling digits on iOS and Android; returns an `Animation`.
- [`confetti(target, options?)`, `particles(target, options?)`](./particles) — native iOS/Android particle effects; return cleanup functions. No JS simulation or paint callback per frame; Android drawing shares the UI thread.

`target` is a view or anything holding one (a template ref on an element or a component, an `ElementRef`). `animate()`, `decay()`, `stop()`, `set()` and sequence steps also accept arrays of targets.

`animate()` options also accept [`haptic`](./haptics): `light`, `medium`, `heavy`, `{ style, times }`, or `false`. Feedback supports iOS and Android, respecting device settings.

[`haptic(style, { view? })`](./haptics#on-request) requests one impact without an animation and returns `{ backend, status }`.

## Animations

What `animate()`, `decay()`, `sequence()` and the steps of a sequence return: `await` it, read `finished`, or call `stop()`. It resolves with `true` when it played to the end and `false` when it was stopped or taken over, and cancellation never rejects. Sequence setup/callback errors can reject `finished` after canceling its other work.

`animate()` and `decay()` return [`PlaybackAnimation`](./playback): the base lifecycle plus `pause()`, `play()`, writable `progress`, and readonly `paused`/`duration`. Sequence and effect handles keep the base `Animation` contract.

## Transitions

- **Springs**: `'smooth' | 'snappy' | 'bouncy'`, `{ bounce, duration, velocity }` or `{ stiffness, damping, mass, velocity }`.
- **Tweens**: `{ duration, ease, times, easeTrack }`.
- **Timing**: `delay`, `repeat`, `repeatType: 'loop' | 'reverse'`, `repeatDelay`, `stagger: number | { each, from }`.
- **Layers**: [`layer: 'name'`](./layers) plays on top of the property's other animations; `stop(target, properties, { layer })` stops one layer.
- **Per property**: any property name mapped to its own transition.
- **Relative keyframes**: `{ relative: true }` adds translation/rotation offsets and multiplies scale/opacity by their starting values.

## Helpers

`definePreset(name, preset)`, `presets`, `springs`, [`origamiSpring({ friction, tension })`](./react-native#springs), `cubicBezier`, `toView(target)`. `toView()` returns the NativeScript view behind any accepted target, for helpers that take the same targets as `animate()`. See [custom presets](./presets#custom-presets) for registration and typed names.

[`configure({ timeScale, reducedMotion })`](./configure) sets the global playback speed and the reduced-motion preference (`'user'`, `'always'` or `'never'`) for animations started afterwards. [`reducedMotion()` and `onReducedMotion(callback)`](./configure#reading-the-preference) read and watch that preference.

## Vue

`@rafaelaugusto/jolt/vue` is a separate entry point for NativeScript-Vue 3: `vAnimate` (`v-animate`), `vPress` (`v-press`), `JoltTransition`, `transitionHooks(props)`, `useMotionScope()`, `useReducedMotion()`, `useKeyboard()`, `useMotionValue()`, `useBinding()`, `useScrollValue()` and `install(app)`, also the default export for `app.use()`. Types: `AnimateValue`, `PressValue`, `TransitionProps`. See the [Vue guide](./vue).

## Types

`Step`, `SequenceOptions`, `SequencePosition`, `JoltConfig`, `KeyframeProperty`, `ScrollLinkedOptions`, `KeyboardOptions`, `ItemsOptions`, `ColorValue`, `ColorKeyframes`, `Keyframes`, `Transition`, `Spring`, `Tween`, `Preset`, `Presets`, `PresetName`, `SpringName`, `Easing`, `Animation`, `Target`, `DecayVelocity`, `DecayOptions`, `SymbolEffect`, `SymbolEffectName`, `SymbolEffectOptions`, `ShimmerOptions`, `LiquidOptions`, `LiquidEffect`, `LoaderOptions`, `LoaderStyle`, `TextOptions`, `RollOptions`, `RevealOptions`, `ConcealOptions`, `Haptic`, `HapticOptions`, `HapticStyle`, `ConfettiOptions`, `ParticleOptions` and the rest exported from the package.

- [SceneKit environment and shader inputs](./scene-shaders) — native illumination and typed scalar/vector uniforms.

## Portable foundations (RC.12 work)

[Portable foundations (RC.12 work)](./portable-foundations): Pointer presence, coordinated property groups, renderer activity, bounded drawings and native press/shape fixes.

## Desktop entries {#desktop-entries}

- [`appKitMotion(view, options?)`](./native-properties#desktop-motion) from `@rafaelaugusto/jolt/appkit` and [`windowsMotion(element, Windows, options?)`](./native-properties#desktop-motion) from `@rafaelaugusto/jolt/windows` — experimental; one owner per layer-backed `NSView` or XAML `UIElement`. Options: `timeScale` (default `1`), `reducedMotion: 'user' | 'always' | 'never'` (default `'user'`) and [`origin`](./native-properties#desktop-origin): `'center'` or a unit point `{ x, y }` from the top-left corner (default `'center'`).
- [`owner.animate(values, transition?)`](./native-properties#desktop-springs) — `opacity`, `x`, `y`, `scale`, `scaleX`, `scaleY` and `rotate` under one handle. `transition` is a spring name, a spring or a tween, with `delay` and either a finite `repeat` or `repeat: Infinity`. Defaults: a 300 ms `easeOut` tween for opacity and keyframe lists, a spring with stiffness 170, damping 26 and mass 1 for translation, scale and rotation, `delay` 0 and `repeat` 0. `owner.animate(property, to, transition?)` keeps its 240 ms `easeOut` default.
- The handle has `finished`, `paused`, `pause()`, `play()`/`resume()` and `stop()`/`cancel()`. The owner has `configure(options)`, `suspend()`, `resume()`, `stop(properties?)`, `dispose()` and readonly `suspended`.

## Desktop regions

[`/appkit` · `/windows`](./native-properties.md#desktop-regions)

`stagger(owners, values, timing)`, `sequence(cues)`, `animateLayout(owners, measure)`, `layoutFrame`, `viewportEnter(source, owners, values, options)`, `scrollSource`, `scrollValue`, `scrollLinked`, `pointerSource`, `pointerFollow`.

[AppKit values, presence and input](./native-properties.md#appkit-values-presence) · `motionValue`, `springValue`, `bind`, `createPreset`, `presence`, `interactionSurface`, `press`.

[Interaction, timing and window ownership](./native-properties#appkit-window-interactions) · [AppKit / MapKit / SceneKit](./native-properties#appkit-map-scene) · [AppKit / Core Animation / Core Image](./native-properties#appkit-surfaces)
