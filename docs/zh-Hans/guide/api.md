# API {#api}

请为目标平台选择对应入口。Web 应用应从[功能入口](./web-runtime#feature-entries)导入函数并传入运行时或作用域。使用 [`inspect`](./web-interactions#inspect) 查看当前状态，使用[构建报告](./compile#build-report)了解哪些调用已编译。

- [**createMotionInspector**](./motion-inspector) — 可选的开发检查、本地批次、所有权、绑定图和可重复的弹簧调整。

## 入口 {#entries}

软件包的所有公开入口及其运行时导出。平台与 peer 依赖见[安装表格](./install#entries)。

- [`@rafaelaugusto/jolt`](./animating) — NativeScript
  - 动画 — `animate`、`createPreset`、`cubicBezier`、`decay`、`definePreset`、`origamiSpring`、`playbackProgress`、`presets`、`seekableTimeline`、`sequence`、`set`、`springs`、`stop`、`timeline`、`toView`、`withTimelineCues`。
  - 数值与生命周期 — `bind`、`configure`、`motionBehaviors`、`motionScope`、`motionStates`、`motionValue`、`onReducedMotion`、`reducedMotion`、`renderActivity`、`springValue`。
  - 布局与滚动 — `ScrollHeaderSurface`、`animateItems`、`animateLayout`、`animateSize`、`collectionViewListAdapter`、`currentKeyboard`、`followKeyboard`、`listChanges`、`listTransferOptions`、`listTransferScroll`、`onKeyboard`、`scrollHeader`、`scrollLinked`、`scrollValue`、`viewportEnter`。
  - 输入与手势 — `drag`、`dropZones`、`gestureRelations`、`haptic`、`interactionSurface`、`nativeGestureRecognizer`、`pointerFollow`、`press`、`zoomable`。
  - 绘制与效果 — `animateText`、`conceal`、`confetti`、`gradient`、`gradientText`、`imageEffect`、`liquid`、`loader`、`particles`、`reveal`、`rollTo`、`shimmer`、`symbolEffect`。
- [`@rafaelaugusto/jolt/vue`](./vue) — Vue 插件 (`default`) · `JoltTransition`、`JoltTransitionGroup`、`install`、`transitionHooks`、`useBinding`、`useKeyboard`、`useMotionScope`、`useMotionValue`、`useReducedMotion`、`useScrollValue`、`useShape`、`vAnimate`、`vGradient`、`vPress`。
- [`@rafaelaugusto/jolt/engine`](./install#full-engine) — `fullEngine`。
- [`@rafaelaugusto/jolt/gestures`](./gestures) — `GestureSurface`、`gestureRelations`、`gestures`、`scrollHandoff`。
- [`@rafaelaugusto/jolt/interaction`](./interaction-graphs) — `interaction`、`packedInteraction`。
- [`@rafaelaugusto/jolt/appkit`](./native-properties#desktop-motion) — 实验性桌面 API
  - 动画 — `appKitMotion`、`configure`、`createPreset`、`seekableTimeline`、`sequence`、`stagger`、`withTimelineCues`。
  - 数值与生命周期 — `bind`、`motionBehaviors`、`motionScope`、`motionStates`、`motionValue`、`onReducedMotion`、`presence`、`propertyGroup`、`reducedMotion`、`registerNativeProperty`、`springValue`。
  - 布局与滚动 — `animateLayout`、`animateSize`、`bottomSheet`、`collectionChanges`、`interactiveNavigation`、`layoutFrame`、`reorder`、`scrollHeader`、`scrollLinked`、`scrollSource`、`scrollValue`、`sharedElement`、`tableChanges`、`viewportEnter`。
  - 输入与手势 — `drag`、`dropZones`、`haptic`、`interactionSurface`、`pan`、`pinch`、`pointerFollow`、`pointerSource`、`press`、`rotate`。
  - 绘制与效果 — `animateText`、`blur`、`conceal`、`confetti`、`drawBatch`、`gradient`、`gradientText`、`imageEffect`、`liquid`、`loader`、`particles`、`reveal`、`rollTo`、`shape`、`shimmer`。
  - MapKit / SceneKit — `mapKitCamera`、`mapKitCoordinate`、`sceneKitFieldOfView`、`sceneKitLightColor`、`sceneKitLightIntensity`、`sceneKitMaterialDiffuse`、`sceneKitMaterialEmission`、`sceneKitMaterialTransparency`、`sceneKitPose`。
- [`@rafaelaugusto/jolt/windows`](./native-properties#desktop-motion) — 实验性桌面 API · `animateLayout`、`layoutFrame`、`pointerFollow`、`pointerSource`、`scrollLinked`、`scrollSource`、`scrollValue`、`sequence`、`stagger`、`viewportEnter`、`windowsMotion`。
- [`@rafaelaugusto/jolt/native`](./native-properties) — `checkNativeProperty`、`mapKitCamera`、`mapKitCoordinate`、`mapLibreCamera`、`mapLibreCoordinate`、`propertyGroup`、`registerNativeProperty`、`sceneKitEnvironmentIntensity`、`sceneKitFieldOfView`、`sceneKitLightColor`、`sceneKitLightIntensity`、`sceneKitMaterialDiffuse`、`sceneKitMaterialEmission`、`sceneKitMaterialTransparency`、`sceneKitPose`、`sceneKitUniform`。
- [`@rafaelaugusto/jolt/bottom-sheet`](./bottom-sheet) — `GestureSurface`、`bottomSheet`。
- [`@rafaelaugusto/jolt/reorder`](./reorder) — `ReorderHandle`、`ReorderSurface`、`collectionViewReorderAdapter`、`coreListAdapter`、`realizedRowsAdapter`、`reorder`。
- [`@rafaelaugusto/jolt/shared-layout`](./shared-layout) — `sharedLayout`。
- [`@rafaelaugusto/jolt/testing`](./interaction-replay) — `parseTrace`、`recordInteraction`、`replayInteraction`、`replayPlot`、`replaySensor`、`scrollHandoffTraceGraph`、`traceRandom`。
- [`@rafaelaugusto/jolt/testing/native`](./interaction-replay) — `ReplayClock`、`motionTraceGraph`、`nativeScrollHandoffTraceGraph`、`nativeTracePosition`、`observeScrollHandoffInputs`、`observeTraceInputs`、`replayPan`、`replayWithDriver`、`traceMetadata`、`traceNow`、`traceSettings`。
- [`@rafaelaugusto/jolt/inspector`](./motion-inspector) — `createMotionInspector`、`inspectorPlot`、`inspectorSpring`、`springCode`。
- [`@rafaelaugusto/jolt/shared-navigation`](./shared-navigation) — `resolveListTarget`、`sharedNavigation`、`sharedNavigationEntry`。
- [`@rafaelaugusto/jolt/interactive-navigation`](./interactive-navigation) — `interactiveModal`、`interactiveNavigation`。
- [`@rafaelaugusto/jolt/predictive-back`](./predictive-back) — `predictiveBack`。
- [`@rafaelaugusto/jolt/sensors`](./device-sensors) — `sensor`。
- [`@rafaelaugusto/jolt/physics`](./circle-physics) — `physicsWorld`。
- [`@rafaelaugusto/jolt/shapes`](./shapes) — `drawBatch`、`drawingLimits`、`shape`。
- [`@rafaelaugusto/jolt/rig`](./native-composition) — `rig2d`。
- [`@rafaelaugusto/jolt/blur`](./blur) — `blur`。
- [`@rafaelaugusto/jolt/glass`](./glass) — `GlassContainer`、`GlassView`、`supportsLiquidGlass`。
- [`@rafaelaugusto/jolt/web`](./web-runtime) — `createPreset`、`createWebRuntime`、`cubicBezier`、`drawingLimits`、`gestureRelations`、`listTransferOptions`、`listTransferScroll`、`origamiSpring`、`presets`、`resolveListTarget`、`sequence`、`springs`。运行时只包含核心（`animate`、`set`、`stop`、`scope`、`configure`、`observeGeometry`）；其他功能都是下列入口中的函数，第一个参数是运行时或作用域。图层、运动路径、重力、阴影和 `repeatDelay` 需要[完整引擎](./web-runtime#full-engine)。
- [`@rafaelaugusto/jolt/web/blur`](./web-surfaces) — `blur`。
- [`@rafaelaugusto/jolt/web/bottom-sheet`](./web-platforms) — `bottomSheet`，包含所有执行方式。
- [`@rafaelaugusto/jolt/web/diagnostics`](./web-interactions) — `diagnostics`, [`inspect`](./web-interactions#inspect)。
- [`@rafaelaugusto/jolt/web/effects`](./web-effects) — `conceal`、`confetti`、`gradient`、`gradientText`、`imageEffect`、`liquid`、`loader`、`particles`、`reveal`、`shimmer`、`symbolEffect`。
- [`@rafaelaugusto/jolt/web/engine`](./web-runtime#full-engine) — `fullEngine`。
- [`@rafaelaugusto/jolt/web/gesture-sheet`](./web-native-scrolling#entries) — `bottomSheet`，仅指针手势。
- [`@rafaelaugusto/jolt/web/value-drag`](./web-gestures) — `dragValue`。
- [`@rafaelaugusto/jolt/web/gestures`](./web-gestures) — `drag`、`dropZones`、`gestures`、`pointerFollow`。
- [`@rafaelaugusto/jolt/web/interaction`](./interaction-graphs#web) — `interaction`、`packedInteraction`。
- [`@rafaelaugusto/jolt/web/glass`](./web-parity) — `glass`。
- [`@rafaelaugusto/jolt/web/haptics`](./web-parity) — `haptic`。
- [`@rafaelaugusto/jolt/web/interactive-navigation`](./web-platforms) — `interactiveModal`、`interactiveNavigation`。
- [`@rafaelaugusto/jolt/web/keyboard`](./web-platforms) — `followKeyboard`、`onKeyboard`。
- [`@rafaelaugusto/jolt/web/layout`](./web-visual) — `animateLayout`、`animateSize`。
- [`@rafaelaugusto/jolt/web/lists`](./web-collections) — `animateItems`、`listChanges`。
- [`@rafaelaugusto/jolt/web/physics`](./web-orchestration) — `decay`、`physicsWorld`。
- [`@rafaelaugusto/jolt/web/press`](./web-press) — `press`。
- [`@rafaelaugusto/jolt/web/property`](./portable-foundations) — `property`、`propertyGroup`、`renderActivity`。
- [`@rafaelaugusto/jolt/web/reorder`](./web-gestures) — `reorder`。
- [`@rafaelaugusto/jolt/web/rig`](./portable-composition) — `rig2d`。
- [`@rafaelaugusto/jolt/web/scroll`](./web-support) — `scrollHeader`、`scrollLinked`、`scrollValue`、`viewportEnter`。
- [`@rafaelaugusto/jolt/web/scroll-sheet`](./web-native-scrolling#entries) — `bottomSheet`，仅原生滚动，不含引擎。
- [`@rafaelaugusto/jolt/web/scroll-snap`](./web-native-scrolling) — `carousel`, `swipeToDismiss`。
- [`@rafaelaugusto/jolt/web/sensors`](./web-parity) — `sensor`。
- [`@rafaelaugusto/jolt/web/shapes`](./portable-foundations) — `drawBatch`、`shape`。
- [`@rafaelaugusto/jolt/web/shared-layout`](./web-interactions) — `sharedLayout`。
- [`@rafaelaugusto/jolt/web/shared-navigation`](./web-platforms) — `sharedNavigation`、`sharedNavigationEntry`。
- [`@rafaelaugusto/jolt/web/states`](./portable-composition) — `motionBehaviors`、`motionStates`。
- [`@rafaelaugusto/jolt/web/stroke`](./web-orchestration) — `drawPath`。
- [`@rafaelaugusto/jolt/web/text`](./web-effects) — `animateText`、`rollTo`。
- [`@rafaelaugusto/jolt/web/timeline`](./web-visual) — `seekableTimeline`、`timeline`、`withTimelineCues`。
- [`@rafaelaugusto/jolt/web/values`](./web-dynamic) — `bind`、`motionValue`、`playbackProgress`、`springValue`。
- [`@rafaelaugusto/jolt/web/zoom`](./web-parity) — `zoomable`。
- [`@rafaelaugusto/jolt/web/vue`](./web-vue) — `JoltTransitionGroup`、`createViewportEnterDirective`、`useReducedMotion`、`useShape`、`useWebMotion`。
- [`@rafaelaugusto/jolt/react`](./frameworks) — `useAnimate`、`usePress`。
- [`@rafaelaugusto/jolt/svelte`](./frameworks) — `animate`、`press`。
- [`@rafaelaugusto/jolt/solid`](./frameworks) — `animate`、`press`。
- [`@rafaelaugusto/jolt/angular`](./frameworks) — `JoltAnimateDirective`、`JoltIfDirective`、`JoltPressDirective`。
- [`@rafaelaugusto/jolt/audio`](./interaction-depth) — `audioCue`。
- [`@rafaelaugusto/jolt/web/audio`](./interaction-depth) — `audioCue`。
- [`@rafaelaugusto/jolt/scene`](./sampled-scenes) — `createScene`。
- [`@rafaelaugusto/jolt/scene/stage`](./directed-scenes) — `stageScene`, `amplitudeEnvelope`, `detectBeats`, `pausesBetween`。
- [`@rafaelaugusto/jolt/scene/record`](./motion-recording) — `createRecorder`。
- [`@rafaelaugusto/jolt/web/record`](./motion-recording#web) — `recordElements`。
- [`@rafaelaugusto/jolt/vite`](./compile) — Vite 插件 `jolt`。
- [`@rafaelaugusto/jolt/webpack`](./compile) — `JoltWebpackPlugin`。
- [`@rafaelaugusto/jolt/compiler`](./compile) — 构建工具
  - Vite / webpack — `jolt`、`JoltWebpackPlugin`。
  - Web — `planElement`、`planWebMotion`、`defaultViewRange`、`entranceCss`、`inViewCss`、`interactionCss`。
  - 框架 — `compileAngularMotion`、`compileReactMotion`、`compileSolidMotion`、`compileSvelteMotion`、`compileVueMotion`。
  - 源码分析 — `compileCallSites`、`compileGraphs`、`compileModule`、`parseLiteral`、`sourceFiles`、`staticCallsIn`。
  - NativeScript — `nativeCurveTables`、`curveTableModule`、`curveTablesFor`。
- [`@rafaelaugusto/jolt/compiled`](./compile) — `registerCurveTables`、`curveTableUse`、`forgetCurveTables`。
- [`@rafaelaugusto/jolt/web/compiled`](./compile) — 编译器输出 · `compiledHaptic`、`compiledRuntime`、`inViewFallback`、`play`、`scrollLinked`、`sequence`。
- [`@rafaelaugusto/jolt/web/inspector`](./portable-tools) — `createMotionInspector`、`inspectorPlot`、`inspectorSpring`、`springCode`。
- [`@rafaelaugusto/jolt/web/testing`](./portable-tools) — `parseTrace`、`recordInteraction`、`replayInteraction`、`replayPlot`、`replaySensor`、`traceRandom`。
- [`@rafaelaugusto/jolt/web/react`](./web-frameworks) — `useAnimate`、`useHover`、`useInView`、`useMotion`、`usePresence`、`usePress`。
- [`@rafaelaugusto/jolt/web/angular`](./web-frameworks) — `JoltAnimateDirective`、`JoltHoverDirective`、`JoltIfDirective`、`JoltInViewDirective`、`JoltMotionDirective`、`JoltPressDirective`。
- [`@rafaelaugusto/jolt/web/svelte`](./web-frameworks) — `animate`、`createActions`、`createPresence`、`hover`、`inView`、`motion`、`press`。
- [`@rafaelaugusto/jolt/web/solid`](./web-frameworks) — `animate`、`createDirectives`、`createPresence`、`hover`、`inView`、`motion`、`press`。

## 动画 {#animating}

- [**recordInteraction / replayInteraction**](./interaction-replay) — 可选的开发跟踪、受控时钟重放和原生回归探针。自 beta.18 起可用。
- [**sharedLayout(container, options)**](./shared-layout) — 可选的同页共享身份、原生快照、交叉淡入淡出和中断。自 beta.18 起可用。
- [**sharedNavigationEntry(frame, options)**](./shared-gestures) — 在稳定的 iOS 和 Android 14+ 页面上交互式原生图像/卡返回。自 rc.1 起可用。
- [**resolveListTarget(context, options)**](./return-targets) — 通过稳定键限制当前单元分辨率，以便在回收、滚动或重新排序后共享返回。自 rc.1 起可用。
- [**entry.returnToSource(options?)**](./gallery) — 通过当前单元分辨率返回保持的照片姿势，将平移速度和视口剪切带入本地飞行。
- [**sharedNavigation(frame, options)**](./shared-navigation) — 跨编程路线、范围标签和有界后备的可选原生图像/卡运动。自 rc.1 起可用。
- [**interactiveNavigation(frame, options)**](./interactive-navigation) — 原生 iOS 边缘滑动页面转换，具有取消、速度感知弹簧完成和核心/路由器历史记录。自 rc.1 起可用。
- [**predictiveBack(view, values, options)**](./predictive-back) — 原生 Android 14+ 系统后台进度、spring 取消和一次受保护的提交。自 rc.1 起可用。
- `animate(target, keyframes | preset, transition?)` — [路径](./paths), [颜色](./colors), [角、边框和阴影](./decorations)
- [`interactionSurface(target)`](./interaction-surface) — 选择动画子树的原生触摸几何体。
- [`animateLayout(container, change?, options?)`](./layout) — 为容器的直接子级的下一个布局设置动画。
- [`animateSize(view, dimensions, change?, options?)`](./size) — 通过文本回流、暂停/恢复和范围所有权对实际宽度/高度/自动进行动画处理；每帧执行 JS 布局。
- [`motionScope()`](./motion-controllers) — 自己的动画句柄、订阅和组件生命周期。
- [`motionStates(targets, definitions, options?)`](./motion-controllers#named-visual-states) — 协调的、可中断的命名视觉状态； [`attach()` 和 `ref()`](./motion-controllers#views-that-come-back) 将它们保留在重新创建的视图上，并且转换可以 [设定不同的目标](./motion-controllers#a-transition-per-target)。
- [`motionValue(initial)`, `bind(target, bindings)`](./motion-values) — 一个值驱动多个属性和视图； `animate()`、`set()` 和 `stop()` 也取值。 [`scrollValue(scrollView, { axis? })`](./motion-values#scroll-offsets) 是一个滚动偏移值。
- [`springValue(source, options?)`](./live-springs) - 保留具有位置/速度连续性、本地链、数字映射和变换/不透明层的本地追随者。使用其所属范围处置订阅。
- [`gestures(surface, options?)`](./gestures) 和 `GestureSurface` — 来自可选 `@rafaelaugusto/jolt/gestures` 入口点的原生平移/捏合/旋转、点击关系和核心 ScrollView 切换。
- [`bottomSheet(panel, options)`](./bottom-sheet) — 可选页内工作表，具有原生滚动切换、动态捕捉、键盘跟随、可访问操作、Android 预测性返回预览、变化原因，以及可让工作表保持打开的 `onBack`。
- [`reorder(list, options)`](./reorder) — 可选的扁平核心 ListView 重新排序，具有稳定的按键、可变高度、原生边缘滚动和键盘/辅助功能移动。
- [`value.subscribe(listener, { immediate? })`](./motion-values#observing-outside-views) — 观察 JavaScript 中的数字、派生颜色和滚动值；返回取消订阅。
- [`animate(value, target, { layer })`, `stop(value, { layer })`](./motion-values#layers-on-a-value) — 映射之前的加性标量层。
- [`animate(target, { y }, { type: 'gravity' })`](./gravity) — 弹道下落并弹到一个固定着陆点。
- [`decay(target, velocity, options?)`](./decay)
- [`gradient(target, options)`](./gradients) — 具有混合静态/动画值分量的原生线性、径向和圆锥梯度 (`GradientBindings`)；返回 `Gradient` 和 `bind()`、`animate()`、`set()`、`stop()`、`suspend()`、`resume()`、`suspended` 和 `remove()`。 [`motionScope().gradient()` and `v-gradient`](./gradients#scopes-and-vue) 拥有它的范围或模板。
- `stop(target, properties?)`
- [`set(target, values)`](./interrupting#setting-values-without-animating) — 立即应用值并停止动画。
- [`playbackProgress(animation)`](./playback) — 现有动画时钟上的只读、可观察进度。
- [`timeline(steps)`](./sequences) — 一起暂停和恢复活动步骤和挂起步骤。
- [`seekableTimeline(steps, { paused? })`](./sequences#seekable-scenes) — 显式视图/数值轨道组成的有限原生场景定位。
- [`@rafaelaugusto/jolt/native`](./native-properties) — 可选的属性注册表、原生地图和 SceneKit 相机、[灯和材料](./scene-lighting) 和 [相机视场](./scene-camera)。
- [`sequence(steps)`](./sequences) — 重叠步骤和固定位置。
- `press(target, pressed?, transition?)`
- [`drag(target, options?)`](./drag) — 使用 `value`，手势驱动 [动画值](./motion-values#dragging) 而不是视图。
- [`physicsWorld(container, bodies, options)`](./circle-physics) — 原生圆碰撞、拖动/释放和生命周期所有权。
- [`motionBehaviors()`, `gradientText()`, `withTimelineCues()`, `/rig` / `rig2d()`](./native-composition) — 原生场景与保留资源.
- [`shape()`](./shapes) — 原生 SVG 笔画绘制和匹配路径变形。
- [`blur()`](./blur) — 对拥有的原生模糊量进行动画处理。
- [`GlassContainer` / `GlassView`](./glass) — 使用现有变换播放的原生 iOS 26 Liquid Glass 融合。
- [`world.attach()` / `world.snapTo()`](./physics-attachments) — 原生锚定弹簧和释放卡扣点。
- [`world.spring(id, options | null)`](./physics-attachments#body-springs) — 圆形物体中心之间的弹簧连接。
- [`sensor(kind, options)`](./device-sensors) — 用于动画值、绑定和弹簧的可选原生旋转/重力源。
- [`scrollHeader(list, options)`](./scroll-header) — 原生核心 ListView 组成：测量英雄、视差、标题切换、固定部分和稳定项目锚点。 可通过 `onRefresh` 与 `ScrollHeaderSurface` 启用原生下拉刷新；`refreshIndicator` 可设置圆环颜色或将其隐藏。
- [`scrollLinked(scrollView, target, keyframes, { range, axis? })`](./scroll-linked) — 返回清理函数。
- [`animateItems(list, keyframes | preset, options?)`](./lists) — 出现的行，带有 `once`；返回一个清理函数。
- [`viewportEnter(targets, keyframes | preset, options?)`](./lists#viewport-enter) — 视图滚动进入 `ScrollView` 可视区域时的入场动画；返回带有 `refresh()` 和 `dispose()` 的句柄。
- [`followKeyboard(target, options?)`](./keyboard) — 在 iOS 和 Android 7+ 上使用键盘移动视图；返回一个清理函数。
- [`onKeyboard(callback)`](./keyboard#keyboard-state) — 键盘覆盖的窗口大小及其计时；返回一个清理函数。
- [`currentKeyboard()`](./keyboard#current-keyboard) — `onKeyboard()` 最近一次报告的状态。
- [`symbolEffect(image, effect, options?)`](./symbol-effects) — iOS SF Symbols.
- [`shimmer(target, options?)`](./shimmer) — iOS 与 Android 上的加载占位符；返回一个清理函数。
- [`liquid(image, options?)`](./liquid) — iOS 纹理变形；返回 `LiquidEffect` 以及 `pause()`、`resume()` 和 `stop()`。
- [`imageEffect(image, name, options?)`](./image-effects) — 原生波纹、触摸失真和确定性溶解；播放控制和显式兼容性回退。
- [`zoomable(image, options?)`](./photo-zoom) - 原生照片捏合、双击缩放、有界平移和可选的消除意图。
- [`loader(target, options?)`](./loaders) — iOS 与 Android 上的点、条和环指示器；返回一个清理函数。
- [`reveal(target, options?)`, `conceal(target, options?)`](./reveal) — iOS 与 Android 上的圆形可见性过渡；返回 `Animation`。
- [`animateText(label, options?)`](./text) — iOS 和 Android 上的逐字或逐词入口；返回 `Animation`。
- [`rollTo(label, value, options?)`](./rolling) — iOS 和 Android 上的滚动数字；返回 `Animation`。
- [`confetti(target, options?)`, `particles(target, options?)`](./particles) — 原生 iOS/Android 粒子效果；返回清理函数。每帧没有 JS 模拟或绘制回调； Android绘图共享UI线程。

`target` 是一个视图或任何持有视图的东西（元素或组件上的模板引用、`ElementRef`）。 `animate()`、`decay()`、`stop()`、`set()` 和序列步骤也接受目标数组。

`animate()` 选项还接受 [`haptic`](./haptics)：`light`、`medium`、`heavy`、`{ style, times }` 或 `false`。反馈支持 iOS 和 Android，尊重设备设置。

[`haptic(style, { view? })`](./haptics#on-request) 在没有动画的情况下请求一次触感，并返回 `{ backend, status }`。

## 动画 {#animations}

什么`animate()`、`decay()`、`sequence()`和一个序列的步骤返回：`await`呢，读取`finished`，或者调用`stop()`。当播放到最后时，它会解析为 `true`；当它被停止或接管时，它会解析为 `false`，并且取消永远不会拒绝。序列设置/回调错误可以在取消其其他工作后拒绝 `finished`。

`animate()` 和 `decay()` 返回 [`PlaybackAnimation`](./playback)：基本生命周期加上 `pause()`、`play()`、可写 `progress` 和只读 `paused`/`duration`。序列和效果句柄保留基本 `Animation` 合同。

## 转变 {#transitions}

- **弹簧**：`'smooth' | 'snappy' | 'bouncy'`、`{ bounce, duration, velocity }` 或 `{ stiffness, damping, mass, velocity }`。
- **补间**: `{ duration, ease, times, easeTrack }`.
- **时序**: `delay`, `repeat`, `repeatType: 'loop' | 'reverse'`, `repeatDelay`, `stagger: number | { each, from }`.
- **层**：[`layer: 'name'`](./layers) 在属性的其他动画之上播放； `stop(target, properties, { layer })` 停止一层。
- **每个属性**：映射到其自身转换的任何属性名称。
- **相对关键帧**：`{ relative: true }` 添加平移/旋转偏移并将比例/不透明度乘以其起始值。

## 助手 {#helpers}

`definePreset(name, preset)`、`presets`、`springs`、[`origamiSpring({ friction, tension })`](./react-native#springs)、`cubicBezier`、`toView(target)`。`toView()` 返回任何可接受目标背后的 NativeScript 视图，供接受与 `animate()` 相同目标的辅助函数使用。有关注册和键入的名称，请参阅 [自定义预设](./presets#custom-presets)。

[`configure({ timeScale, reducedMotion })`](./configure) 为随后启动的动画设置全局播放速度和简化运动首选项（`'user'`、`'always'` 或 `'never'`）。 [`reducedMotion()` and `onReducedMotion(callback)`](./configure#reading-the-preference) 阅读并观察该偏好。

## Vue {#vue}

`@rafaelaugusto/jolt/vue` 是 NativeScript-Vue 3 的单独入口点：`vAnimate` (`v-animate`)、`vPress` (`v-press`)、`JoltTransition`、`transitionHooks(props)`、 `useMotionScope()`、`useReducedMotion()`、`useKeyboard()`、`useMotionValue()`、`useBinding()`、`useScrollValue()` 和 `install(app)`，也是 `app.use()` 的默认导出。型号：`AnimateValue`、`PressValue`、`TransitionProps`。请参阅 [Vue 指南](./vue)。

## 类型 {#types}

`Step`、`SequenceOptions`、`SequencePosition`、`JoltConfig`、`KeyframeProperty`、`ScrollLinkedOptions`、`KeyboardOptions`、`ItemsOptions`、`ColorValue`、 `ColorKeyframes`、`Keyframes`、`Transition`、`Spring`、`Tween`、`Preset`、`Presets`、`PresetName`、`SpringName`、`Easing`、 `Animation`、`Target`、`DecayVelocity`、`DecayOptions`、`SymbolEffect`、`SymbolEffectName`、`SymbolEffectOptions`、`ShimmerOptions`、`LiquidOptions`、`LiquidEffect`、 `LoaderOptions`、`LoaderStyle`、`TextOptions`、`RollOptions`、`RevealOptions`、`ConcealOptions`、`Haptic`、`HapticOptions`、`HapticStyle`、`ConfettiOptions`、 `ParticleOptions` 和其余的从包中导出。

- [SceneKit 环境和着色器输入](./scene-shaders) — 原生照明和类型标量/矢量uniform 参数。

## 可移植基础（RC.12 工作）

[可移植基础（RC.12 工作）](./portable-foundations): 指针存在状态、属性组、渲染活动、有界绘图与原生 press/shape 修复。

## 桌面入口 {#desktop-entries}

- 来自 `@rafaelaugusto/jolt/appkit` 的 [`appKitMotion(view, options?)`](./native-properties#desktop-motion) 和来自 `@rafaelaugusto/jolt/windows` 的 [`windowsMotion(element, Windows, options?)`](./native-properties#desktop-motion) — 实验性；每个带 layer 的 `NSView` 或 XAML `UIElement` 对应一个控制器。选项：`timeScale`（默认 `1`）、`reducedMotion: 'user' | 'always' | 'never'`（默认 `'user'`）以及 [`origin`](./native-properties#desktop-origin)：`'center'` 或从左上角起算的单位点 `{ x, y }`（默认 `'center'`）。
- [`owner.animate(values, transition?)`](./native-properties#desktop-springs) — 用同一个句柄驱动 `opacity`、`x`、`y`、`scale`、`scaleX`、`scaleY` 和 `rotate`。`transition` 可为弹簧名称、弹簧或补间，并支持 `delay` 和有限次数的 `repeat` 或 `repeat: Infinity`。默认值：透明度和关键帧列表使用 300 毫秒 `easeOut` 补间，平移、缩放和旋转使用 stiffness 170、damping 26、mass 1 的弹簧，`delay` 为 0，`repeat` 为 0。`owner.animate(property, to, transition?)` 保持 240 毫秒 `easeOut` 的默认值。
- 句柄提供 `finished`、`paused`、`pause()`、`play()`/`resume()` 和 `stop()`/`cancel()`。控制器提供 `configure(options)`、`suspend()`、`resume()`、`stop(properties?)`、`dispose()` 和只读的 `suspended`。

## 桌面区域

[`/appkit` · `/windows`](./native-properties.md#desktop-regions)

`stagger(owners, values, timing)`, `sequence(cues)`, `animateLayout(owners, measure)`, `layoutFrame`, `viewportEnter(source, owners, values, options)`, `scrollSource`, `scrollValue`, `scrollLinked`, `pointerSource`, `pointerFollow`.

[AppKit 数值、显示状态与输入](./native-properties.md#appkit-values-presence) · `motionValue`, `springValue`, `bind`, `createPreset`, `presence`, `interactionSurface`, `press`.

[交互、时间和窗口生命周期](./native-properties#appkit-window-interactions) · [AppKit / MapKit / SceneKit](./native-properties#appkit-map-scene) · [AppKit / Core Animation / Core Image](./native-properties#appkit-surfaces)
