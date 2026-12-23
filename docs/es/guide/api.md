# API {#api}

Elige el import de tu plataforma. En la Web, pasa el runtime o el ámbito a la función de la [entrada correspondiente](./web-runtime#feature-entries). Consulta el estado actual con [`inspect`](./web-interactions#inspect) y las llamadas compiladas en el [informe de compilación](./compile#build-report).

- [**createMotionInspector**](./motion-inspector): inspección de desarrollo opcional, lotes nativos, propiedad, gráficos vinculantes y ajuste de resorte reproducible.

## Puntos de entrada {#entries}

Todas las entradas públicas del paquete y lo que cada una exporta en runtime. Las plataformas y dependencias peer están en la [tabla de instalación](./install#entries).

- [`@rafaelaugusto/jolt`](./animating) — NativeScript
  - Movimiento — `animate`, `createPreset`, `cubicBezier`, `decay`, `definePreset`, `origamiSpring`, `playbackProgress`, `presets`, `seekableTimeline`, `sequence`, `set`, `springs`, `stop`, `timeline`, `toView`, `withTimelineCues`.
  - Valores y ciclo de vida — `bind`, `configure`, `motionBehaviors`, `motionScope`, `motionStates`, `motionValue`, `onReducedMotion`, `reducedMotion`, `renderActivity`, `springValue`.
  - Diseño y desplazamiento — `ScrollHeaderSurface`, `animateItems`, `animateLayout`, `animateSize`, `collectionViewListAdapter`, `currentKeyboard`, `followKeyboard`, `listChanges`, `listTransferOptions`, `listTransferScroll`, `onKeyboard`, `scrollHeader`, `scrollLinked`, `scrollValue`, `viewportEnter`.
  - Entrada y gestos — `drag`, `dropZones`, `gestureRelations`, `haptic`, `interactionSurface`, `nativeGestureRecognizer`, `pointerFollow`, `press`, `zoomable`.
  - Dibujo y efectos — `animateText`, `conceal`, `confetti`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `rollTo`, `shimmer`, `symbolEffect`.
- [`@rafaelaugusto/jolt/vue`](./vue) — Plugin de Vue (`default`) · `JoltTransition`, `JoltTransitionGroup`, `install`, `transitionHooks`, `useBinding`, `useKeyboard`, `useMotionScope`, `useMotionValue`, `useReducedMotion`, `useScrollValue`, `useShape`, `vAnimate`, `vGradient`, `vPress`.
- [`@rafaelaugusto/jolt/engine`](./install#full-engine) — `fullEngine`.
- [`@rafaelaugusto/jolt/gestures`](./gestures) — `GestureSurface`, `gestureRelations`, `gestures`, `scrollHandoff`.
- [`@rafaelaugusto/jolt/interaction`](./interaction-graphs) — `interaction`, `packedInteraction`.
- [`@rafaelaugusto/jolt/appkit`](./native-properties#desktop-motion) — API experimental de escritorio
  - Movimiento — `appKitMotion`, `configure`, `createPreset`, `seekableTimeline`, `sequence`, `stagger`, `withTimelineCues`.
  - Valores y ciclo de vida — `bind`, `motionBehaviors`, `motionScope`, `motionStates`, `motionValue`, `onReducedMotion`, `presence`, `propertyGroup`, `reducedMotion`, `registerNativeProperty`, `springValue`.
  - Diseño y desplazamiento — `animateLayout`, `animateSize`, `bottomSheet`, `collectionChanges`, `interactiveNavigation`, `layoutFrame`, `reorder`, `scrollHeader`, `scrollLinked`, `scrollSource`, `scrollValue`, `sharedElement`, `tableChanges`, `viewportEnter`.
  - Entrada y gestos — `drag`, `dropZones`, `haptic`, `interactionSurface`, `pan`, `pinch`, `pointerFollow`, `pointerSource`, `press`, `rotate`.
  - Dibujo y efectos — `animateText`, `blur`, `conceal`, `confetti`, `drawBatch`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `rollTo`, `shape`, `shimmer`.
  - MapKit / SceneKit — `mapKitCamera`, `mapKitCoordinate`, `sceneKitFieldOfView`, `sceneKitLightColor`, `sceneKitLightIntensity`, `sceneKitMaterialDiffuse`, `sceneKitMaterialEmission`, `sceneKitMaterialTransparency`, `sceneKitPose`.
- [`@rafaelaugusto/jolt/windows`](./native-properties#desktop-motion) — API experimental de escritorio · `animateLayout`, `layoutFrame`, `pointerFollow`, `pointerSource`, `scrollLinked`, `scrollSource`, `scrollValue`, `sequence`, `stagger`, `viewportEnter`, `windowsMotion`.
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
- [`@rafaelaugusto/jolt/web`](./web-runtime) — `createPreset`, `createWebRuntime`, `cubicBezier`, `drawingLimits`, `gestureRelations`, `listTransferOptions`, `listTransferScroll`, `origamiSpring`, `presets`, `resolveListTarget`, `sequence`, `springs`. El runtime lleva el núcleo (`animate`, `set`, `stop`, `scope`, `configure`, `observeGeometry`); cada otra capacidad es una función de las entradas siguientes que recibe primero el runtime o un scope. Las capas, trayectorias de movimiento, gravedad, sombras y `repeatDelay` necesitan el [motor completo](./web-runtime#full-engine).
- [`@rafaelaugusto/jolt/web/blur`](./web-surfaces) — `blur`.
- [`@rafaelaugusto/jolt/web/bottom-sheet`](./web-platforms) — `bottomSheet` con todas las ejecuciones.
- [`@rafaelaugusto/jolt/web/diagnostics`](./web-interactions) — `diagnostics`, [`inspect`](./web-interactions#inspect).
- [`@rafaelaugusto/jolt/web/effects`](./web-effects) — `conceal`, `confetti`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `shimmer`, `symbolEffect`.
- [`@rafaelaugusto/jolt/web/engine`](./web-runtime#full-engine) — `fullEngine`.
- [`@rafaelaugusto/jolt/web/gesture-sheet`](./web-native-scrolling#entries) — `bottomSheet`, solo gestos de puntero.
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
- [`@rafaelaugusto/jolt/web/scroll-sheet`](./web-native-scrolling#entries) — `bottomSheet`, solo desplazamiento nativo, sin el motor.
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
- [`@rafaelaugusto/jolt/vite`](./compile) — plugin `jolt` de Vite.
- [`@rafaelaugusto/jolt/webpack`](./compile) — `JoltWebpackPlugin`.
- [`@rafaelaugusto/jolt/compiler`](./compile) — Herramientas de compilación
  - Vite / webpack — `jolt`, `JoltWebpackPlugin`.
  - Web — `planElement`, `planWebMotion`, `defaultViewRange`, `entranceCss`, `inViewCss`, `interactionCss`.
  - Frameworks — `compileAngularMotion`, `compileReactMotion`, `compileSolidMotion`, `compileSvelteMotion`, `compileVueMotion`.
  - Análisis del código — `compileCallSites`, `compileGraphs`, `compileModule`, `parseLiteral`, `sourceFiles`, `staticCallsIn`.
  - NativeScript — `nativeCurveTables`, `curveTableModule`, `curveTablesFor`.
- [`@rafaelaugusto/jolt/compiled`](./compile) — `registerCurveTables`, `curveTableUse`, `forgetCurveTables`.
- [`@rafaelaugusto/jolt/web/compiled`](./compile) — Salida del compilador · `compiledHaptic`, `compiledRuntime`, `inViewFallback`, `play`, `scrollLinked`, `sequence`.
- [`@rafaelaugusto/jolt/web/inspector`](./portable-tools) — `createMotionInspector`, `inspectorPlot`, `inspectorSpring`, `springCode`.
- [`@rafaelaugusto/jolt/web/testing`](./portable-tools) — `parseTrace`, `recordInteraction`, `replayInteraction`, `replayPlot`, `replaySensor`, `traceRandom`.
- [`@rafaelaugusto/jolt/web/react`](./web-frameworks) — `useAnimate`, `useHover`, `useInView`, `useMotion`, `usePresence`, `usePress`.
- [`@rafaelaugusto/jolt/web/angular`](./web-frameworks) — `JoltAnimateDirective`, `JoltHoverDirective`, `JoltIfDirective`, `JoltInViewDirective`, `JoltMotionDirective`, `JoltPressDirective`.
- [`@rafaelaugusto/jolt/web/svelte`](./web-frameworks) — `animate`, `createActions`, `createPresence`, `hover`, `inView`, `motion`, `press`.
- [`@rafaelaugusto/jolt/web/solid`](./web-frameworks) — `animate`, `createDirectives`, `createPresence`, `hover`, `inView`, `motion`, `press`.

## Animando {#animating}

- [**recordInteraction / replayInteraction**](./interaction-replay): seguimientos de desarrollo opcionales, reproducción de reloj controlado y sondas de regresión nativas. Disponible desde beta.18.
- [**sharedLayout(container, options)**](./shared-layout): identidades compartidas opcionales en la misma página, instantáneas nativas, fundidos cruzados e interrupciones. Disponible desde beta.18.
- [**sharedNavigationEntry(frame, options)**](./shared-gestures): devolución de tarjeta/imagen nativa interactiva en páginas estables iOS y Android 14+. Disponible desde rc.1.
- [**resolveListTarget(context, options)**](./return-targets): resolución de celda actual limitada por clave estable para retorno compartido después de reciclar, desplazarse o reordenar. Disponible desde rc.1.
- [**entry.returnToSource(options?)**](./gallery): devuelve una pose de fotografía retenida a través de la resolución de la celda actual, llevando la velocidad de traducción y el recorte de la ventana gráfica al vuelo nativo.
- [**sharedNavigation(frame, options)**](./shared-navigation): movimiento nativo opcional de imagen/tarjeta a través de rutas programáticas, etiquetas con alcance y respaldo limitado. Disponible desde rc.1.
- [**interactiveNavigation(frame, options)**](./interactive-navigation): transiciones nativas de página con desplazamiento de borde iOS con cancelación, finalización de resorte con reconocimiento de velocidad e historial de núcleo/enrutador. Disponible desde rc.1.
- [**predictiveBack(view, values, options)**](./predictive-back) — Progreso de retroceso del sistema nativo Android 14+, cancelación de resorte y un compromiso protegido. Disponible desde rc.1.
- `animate(target, keyframes | preset, transition?)` — [caminos](./paths), [colores](./colors), [esquinas, bordes y sombras](./decorations)
- [`interactionSurface(target)`](./interaction-surface): opte por la geometría táctil nativa para un subárbol animado.
- [`animateLayout(container, change?, options?)`](./layout) — anima el siguiente diseño de los hijos directos de un contenedor.
- [`animateSize(view, dimensions, change?, options?)`](./size) — anima el ancho/alto/automático real con reflujo de texto, pausa/reanudación y propiedad del alcance; realiza el diseño JS por cuadro.
- [`motionScope()`](./motion-controllers): identificadores de animación propios, suscripciones y ciclo de vida de componentes.
- [`motionStates(targets, definitions, options?)`](./motion-controllers#named-visual-states) — estados visuales con nombre coordinados e interrumpibles; [`attach()` y `ref()`](./motion-controllers#views-that-come-back) los mantiene en las vistas que se recrean y se puede realizar una transición [diferenciar objetivos](./motion-controllers#a-transition-per-target).
- [`motionValue(initial)`, `bind(target, bindings)`](./motion-values) — un valor que impulsa varias propiedades y vistas; `animate()`, `set()` y `stop()` también toman un valor. [`scrollValue(scrollView, { axis? })`](./motion-values#scroll-offsets) es un desplazamiento de desplazamiento como valor.
- [`springValue(source, options?)`](./live-springs): seguidores nativos retenidos con continuidad de posición/velocidad, cadenas nativas, asignaciones numéricas y capas de transformación/opacidad. Disponer de la suscripción con su ámbito de propiedad.
- [`gestures(surface, options?)`](./gestures) y `GestureSurface`: panorámica/pellizco/rotación nativa, relaciones de derivación y transferencia central ScrollView, desde el punto de entrada opcional `@rafaelaugusto/jolt/gestures`.
- [`bottomSheet(panel, options)`](./bottom-sheet): hoja en página opcional con transferencia de desplazamiento nativo, instantáneas dinámicas, seguimiento del teclado, acciones accesibles, vista previa del retroceso predictivo de Android, causas de los cambios y un `onBack` que puede mantener la hoja abierta.
- [`reorder(list, options)`](./reorder): reordenamiento opcional de Core ListView plano con teclas estables, alturas variables, desplazamiento de borde nativo y movimientos de teclado/accesibilidad.
- [`value.subscribe(listener, { immediate? })`](./motion-values#observing-outside-views) — observar números, colores derivados y valores de desplazamiento en JavaScript; devuelve darse de baja.
- [`animate(value, target, { layer })`, `stop(value, { layer })`](./motion-values#layers-on-a-value) — capas escalares aditivas antes de las asignaciones.
- [`animate(target, { y }, { type: 'gravity' })`](./gravity) — caída balística y rebote hasta un aterrizaje fijo.
- [`decay(target, velocity, options?)`](./decay)
- [`gradient(target, options)`](./gradients) — gradientes nativos lineales, radiales y cónicos con componentes mixtos de valor estático/de movimiento (`GradientBindings`); devuelve un `Gradient` con `bind()`, `animate()`, `set()`, `stop()`, `suspend()`, `resume()`, `suspended` y `remove()`. [`motionScope().gradient()` and `v-gradient`](./gradients#scopes-and-vue) lo posee para un alcance o una plantilla.
- `stop(target, properties?)`
- [`set(target, values)`](./interrupting#setting-values-without-animating) — aplica valores a la vez y detiene lo que los anima.
- [`playbackProgress(animation)`](./playback): progreso observable y de solo lectura en el reloj de una animación existente.
- [`timeline(steps)`](./sequences): pausa y reanuda los pasos activos y pendientes juntos.
- [`seekableTimeline(steps, { paused? })`](./sequences#seekable-scenes) — búsqueda en escenas nativas finitas con pistas explícitas de vistas/valores.
- [`@rafaelaugusto/jolt/native`](./native-properties) — registro de propiedad opcional, mapas nativos y cámaras SceneKit, [luces y materiales](./scene-lighting) y [cámara FOV](./scene-camera).
- [`sequence(steps)`](./sequences) — pasos superpuestos y posiciones fijas.
- `press(target, pressed?, transition?)`
- [`drag(target, options?)`](./drag) — con `value`, el gesto controla un [valor de movimiento](./motion-values#dragging) en lugar de la vista.
- [`physicsWorld(container, bodies, options)`](./circle-physics) — colisiones de círculos nativos, arrastrar/liberar y propiedad del ciclo de vida.
- [`motionBehaviors()`, `gradientText()`, `withTimelineCues()`, `/rig` / `rig2d()`](./native-composition) — Escenas nativas y recursos retenidos.
- [`shape()`](./shapes): dibujo de trazo SVG nativo y transformación de ruta coincidente.
- [`blur()`](./blur): anima una cantidad de desenfoque nativa propia.
- [`GlassContainer` / `GlassView`](./glass) — fusión nativa iOS 26 Liquid Glass utilizando la reproducción de transformación existente.
- [`world.attach()` / `world.snapTo()`](./physics-attachments) — resortes de anclaje nativos y puntos de liberación.
- [`world.spring(id, options | null)`](./physics-attachments#body-springs) — resortes entre centros de círculos.
- [`sensor(kind, options)`](./device-sensors): fuentes nativas opcionales de rotación/gravedad para valores de movimiento, fijaciones y resortes.
- [`scrollHeader(list, options)`](./scroll-header) — Composición nativa de Core ListView: héroe medido, paralaje, transferencia de título, sección fijada y anclajes de elementos estables. Actualización nativa opcional con `onRefresh` y `ScrollHeaderSurface`; `refreshIndicator` define los colores del anillo o lo oculta.
- [`scrollLinked(scrollView, target, keyframes, { range, axis? })`](./scroll-linked) — devuelve una función de limpieza.
- [`animateItems(list, keyframes | preset, options?)`](./lists) — filas tal como aparecen, con `once`; devuelve una función de limpieza.
- [`viewportEnter(targets, keyframes | preset, options?)`](./lists#viewport-enter) — entradas para vistas que aparecen al desplazar un `ScrollView`; devuelve un handle con `refresh()` y `dispose()`.
- [`followKeyboard(target, options?)`](./keyboard) — mueve una vista con el teclado en iOS y Android 7+; devuelve una función de limpieza.
- [`onKeyboard(callback)`](./keyboard#keyboard-state) — qué parte de la ventana cubre el teclado, con su sincronización; devuelve una función de limpieza.
- [`currentKeyboard()`](./keyboard#current-keyboard) — el último estado que informó `onKeyboard()`.
- [`symbolEffect(image, effect, options?)`](./symbol-effects) — iOS SF Symbols.
- [`shimmer(target, options?)`](./shimmer) — marcadores de carga en iOS y Android; devuelve una función de limpieza.
- [`liquid(image, options?)`](./liquid) — iOS deformación de textura; devuelve un `LiquidEffect` con `pause()`, `resume()` y `stop()`.
- [`imageEffect(image, name, options?)`](./image-effects) — ondulación nativa, distorsión táctil y disolución determinista; controles de reproducción y respaldo de compatibilidad explícito.
- [`zoomable(image, options?)`](./photo-zoom): pellizco de foto nativo, zoom con doble toque, panorámica limitada e intentos de descarte opcionales.
- [`loader(target, options?)`](./loaders) — indicadores de puntos, barras y anillo en iOS y Android; devuelve una función de limpieza.
- [`reveal(target, options?)`, `conceal(target, options?)`](./reveal) — transiciones circulares de visibilidad en iOS y Android; devuelven una `Animation`.
- [`animateText(label, options?)`](./text) — entradas letra por letra o palabra por palabra en iOS y Android; devuelve un `Animation`.
- [`rollTo(label, value, options?)`](./rolling) — dígitos continuos en iOS y Android; devuelve un `Animation`.
- [`confetti(target, options?)`, `particles(target, options?)`](./particles) — efectos de partículas nativas iOS/Android; funciones de limpieza de retorno. Sin simulación JS ni devolución de llamada de pintura por cuadro; El dibujo Android comparte el hilo de la interfaz de usuario.

`target` es una vista o cualquier cosa que contenga una (una referencia de plantilla en un elemento o en un componente, un `ElementRef`). `animate()`, `decay()`, `stop()`, `set()` y los pasos de secuencia también aceptan matrices de objetivos.

Las opciones `animate()` también aceptan [`haptic`](./haptics): `light`, `medium`, `heavy`, `{ style, times }` o `false`. Los comentarios son compatibles con iOS y Android, respetando la configuración del dispositivo.

[`haptic(style, { view? })`](./haptics#on-request) solicita un impacto sin animación y devuelve `{ backend, status }`.

## Animaciones {#animations}

Lo que devuelve `animate()`, `decay()`, `sequence()` y los pasos de una secuencia: `await` it, lee `finished`, o llama a `stop()`. Se resuelve con `true` cuando se reproduce hasta el final y `false` cuando se detiene o toma el control, y la cancelación nunca rechaza. Los errores de configuración de secuencia/devolución de llamada pueden rechazar `finished` después de cancelar su otro trabajo.

`animate()` y `decay()` devuelven [`PlaybackAnimation`](./playback): el ciclo de vida base más `pause()`, `play()`, `progress` grabable y `paused`/`duration` de solo lectura. Los controladores de secuencia y efecto mantienen el contrato base `Animation`.

## Transiciones {#transitions}

- **Resortes**: `'smooth' | 'snappy' | 'bouncy'`, `{ bounce, duration, velocity }` o `{ stiffness, damping, mass, velocity }`.
- **Preadolescentes**: `{ duration, ease, times, easeTrack }`.
- **Sincronización**: `delay`, `repeat`, `repeatType: 'loop' | 'reverse'`, `repeatDelay`, `stagger: number | { each, from }`.
- **Capas**: [`layer: 'name'`](./layers) se reproduce encima de otras animaciones de la propiedad; `stop(target, properties, { layer })` detiene una capa.
- **Por propiedad**: cualquier nombre de propiedad asignado a su propia transición.
- **Fotogramas clave relativos**: `{ relative: true }` agrega desplazamientos de traslación/rotación y multiplica escala/opacidad por sus valores iniciales.

## Ayudantes {#helpers}

`definePreset(name, preset)`, `presets`, `springs`, [`origamiSpring({ friction, tension })`](./react-native#springs), `cubicBezier`, `toView(target)`. `toView()` devuelve la vista NativeScript detrás de cualquier objetivo aceptado, para ayudantes que reciben los mismos objetivos que `animate()`. Consulte [ajustes preestablecidos personalizados](./presets#custom-presets) para obtener información sobre el registro y los nombres escritos.

[`configure({ timeScale, reducedMotion })`](./configure) establece la velocidad de reproducción global y la preferencia de movimiento reducido (`'user'`, `'always'` o `'never'`) para las animaciones iniciadas posteriormente. [`reducedMotion()` and `onReducedMotion(callback)`](./configure#reading-the-preference) lee y observa esa preferencia.

## Vue {#vue}

`@rafaelaugusto/jolt/vue` es un punto de entrada independiente para NativeScript-Vue 3: `vAnimate` (`v-animate`), `vPress` (`v-press`), `JoltTransition`, `transitionHooks(props)`, `useMotionScope()`, `useReducedMotion()`, `useKeyboard()`, `useMotionValue()`, `useBinding()`, `useScrollValue()` y `install(app)`, también la exportación predeterminada para `app.use()`. Tipos: `AnimateValue`, `PressValue`, `TransitionProps`. Ver el [Guía Vue](./vue).

## Tipos {#types}

`Step`, `SequenceOptions`, `SequencePosition`, `JoltConfig`, `KeyframeProperty`, `ScrollLinkedOptions`, `KeyboardOptions`, `ItemsOptions`, `ColorValue`, `ColorKeyframes`, `Keyframes`, `Transition`, `Spring`, `Tween`, `Preset`, `Presets`, `PresetName`, `SpringName`, `Easing`, `Animation`, `Target`, `DecayVelocity`, `DecayOptions`, `SymbolEffect`, `SymbolEffectName`, `SymbolEffectOptions`, `ShimmerOptions`, `LiquidOptions`, `LiquidEffect`, `LoaderOptions`, `LoaderStyle`, `TextOptions`, `RollOptions`, `RevealOptions`, `ConcealOptions`, `Haptic`, `HapticOptions`, `HapticStyle`, `ConfettiOptions`, `ParticleOptions` y el resto exportados del paquete.

- [SceneKit entorno y entradas de sombreado](./scene-shaders) — iluminación nativa y uniformes escalares/vectoriales tipificados.

## Bases portables (trabajo de RC.12)

[Bases portables (trabajo de RC.12)](./portable-foundations): Presencia del puntero, grupos de propiedades, actividad del renderer, dibujos acotados y correcciones nativas de press/shape.

## Entradas de escritorio {#desktop-entries}

- [`appKitMotion(view, options?)`](./native-properties#desktop-motion) de `@rafaelaugusto/jolt/appkit` y [`windowsMotion(element, Windows, options?)`](./native-properties#desktop-motion) de `@rafaelaugusto/jolt/windows` — experimentales; un controlador por `NSView` con layer o `UIElement` XAML. Opciones: `timeScale` (predeterminado `1`), `reducedMotion: 'user' | 'always' | 'never'` (predeterminado `'user'`) y [`origin`](./native-properties#desktop-origin): `'center'` o un punto unitario `{ x, y }` desde la esquina superior izquierda (predeterminado `'center'`).
- [`owner.animate(values, transition?)`](./native-properties#desktop-springs) — `opacity`, `x`, `y`, `scale`, `scaleX`, `scaleY` y `rotate` bajo un único control. `transition` es el nombre de un spring, un spring o un tween, con `delay` y `repeat` finito o `repeat: Infinity`. Valores predeterminados: tween de 300 ms con `easeOut` para la opacidad y las listas de keyframes, spring con stiffness 170, damping 26 y mass 1 para traslación, escala y rotación, `delay` 0 y `repeat` 0. `owner.animate(property, to, transition?)` conserva su valor predeterminado de 240 ms con `easeOut`.
- El control tiene `finished`, `paused`, `pause()`, `play()`/`resume()` y `stop()`/`cancel()`. El controlador tiene `configure(options)`, `suspend()`, `resume()`, `stop(properties?)`, `dispose()` y `suspended` de solo lectura.

## Regiones de escritorio

[`/appkit` · `/windows`](./native-properties.md#desktop-regions)

`stagger(owners, values, timing)`, `sequence(cues)`, `animateLayout(owners, measure)`, `layoutFrame`, `viewportEnter(source, owners, values, options)`, `scrollSource`, `scrollValue`, `scrollLinked`, `pointerSource`, `pointerFollow`.

[Valores, presencia y entrada en AppKit](./native-properties.md#appkit-values-presence) · `motionValue`, `springValue`, `bind`, `createPreset`, `presence`, `interactionSurface`, `press`.

[Interacción, tiempo y ciclo de vida de la ventana](./native-properties#appkit-window-interactions) · [AppKit / MapKit / SceneKit](./native-properties#appkit-map-scene) · [AppKit / Core Animation / Core Image](./native-properties#appkit-surfaces)
