# API

Escolha o import da sua plataforma. Na Web, passe o runtime ou o escopo à função da [entrada do recurso](./web-runtime#feature-entries). Use [`inspect`](./web-interactions#inspect) para consultar o estado atual ou o [relatório de build](./compile#build-report) para ver quais chamadas foram compiladas.

- [**createMotionInspector**](./motion-inspector) — inspeção opcional de desenvolvimento, lotes nativos, donos, grafo de vínculos e ajustes reproduzíveis de springs.

## Pontos de entrada {#entries}

Todos os entries públicos do pacote e o que cada um exporta em runtime. Plataformas e dependências peer estão na [tabela de instalação](./install#entries).

- [`@rafaelaugusto/jolt`](./animating) — NativeScript
  - Movimento — `animate`, `createPreset`, `cubicBezier`, `decay`, `definePreset`, `origamiSpring`, `playbackProgress`, `presets`, `seekableTimeline`, `sequence`, `set`, `springs`, `stop`, `timeline`, `toView`, `withTimelineCues`.
  - Valores e ciclo de vida — `bind`, `configure`, `motionBehaviors`, `motionScope`, `motionStates`, `motionValue`, `onReducedMotion`, `reducedMotion`, `renderActivity`, `springValue`.
  - Layout e rolagem — `ScrollHeaderSurface`, `animateItems`, `animateLayout`, `animateSize`, `collectionViewListAdapter`, `currentKeyboard`, `followKeyboard`, `listChanges`, `listTransferOptions`, `listTransferScroll`, `onKeyboard`, `scrollHeader`, `scrollLinked`, `scrollValue`, `viewportEnter`.
  - Entrada e gestos — `drag`, `dropZones`, `gestureRelations`, `haptic`, `interactionSurface`, `nativeGestureRecognizer`, `pointerFollow`, `press`, `zoomable`.
  - Desenho e efeitos — `animateText`, `conceal`, `confetti`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `rollTo`, `shimmer`, `symbolEffect`.
- [`@rafaelaugusto/jolt/vue`](./vue) — Plugin Vue (`default`) · `JoltTransition`, `JoltTransitionGroup`, `install`, `transitionHooks`, `useBinding`, `useKeyboard`, `useMotionScope`, `useMotionValue`, `useReducedMotion`, `useScrollValue`, `useShape`, `vAnimate`, `vGradient`, `vPress`.
- [`@rafaelaugusto/jolt/engine`](./install#full-engine) — `fullEngine`.
- [`@rafaelaugusto/jolt/gestures`](./gestures) — `GestureSurface`, `gestureRelations`, `gestures`, `scrollHandoff`.
- [`@rafaelaugusto/jolt/interaction`](./interaction-graphs) — `interaction`, `packedInteraction`.
- [`@rafaelaugusto/jolt/appkit`](./native-properties#desktop-motion) — API experimental de desktop
  - Movimento — `appKitMotion`, `configure`, `createPreset`, `seekableTimeline`, `sequence`, `stagger`, `withTimelineCues`.
  - Valores e ciclo de vida — `bind`, `motionBehaviors`, `motionScope`, `motionStates`, `motionValue`, `onReducedMotion`, `presence`, `propertyGroup`, `reducedMotion`, `registerNativeProperty`, `springValue`.
  - Layout e rolagem — `animateLayout`, `animateSize`, `bottomSheet`, `collectionChanges`, `interactiveNavigation`, `layoutFrame`, `reorder`, `scrollHeader`, `scrollLinked`, `scrollSource`, `scrollValue`, `sharedElement`, `tableChanges`, `viewportEnter`.
  - Entrada e gestos — `drag`, `dropZones`, `haptic`, `interactionSurface`, `pan`, `pinch`, `pointerFollow`, `pointerSource`, `press`, `rotate`.
  - Desenho e efeitos — `animateText`, `blur`, `conceal`, `confetti`, `drawBatch`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `rollTo`, `shape`, `shimmer`.
  - MapKit / SceneKit — `mapKitCamera`, `mapKitCoordinate`, `sceneKitFieldOfView`, `sceneKitLightColor`, `sceneKitLightIntensity`, `sceneKitMaterialDiffuse`, `sceneKitMaterialEmission`, `sceneKitMaterialTransparency`, `sceneKitPose`.
- [`@rafaelaugusto/jolt/windows`](./native-properties#desktop-motion) — API experimental de desktop · `animateLayout`, `layoutFrame`, `pointerFollow`, `pointerSource`, `scrollLinked`, `scrollSource`, `scrollValue`, `sequence`, `stagger`, `viewportEnter`, `windowsMotion`.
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
- [`@rafaelaugusto/jolt/web`](./web-runtime) — `createPreset`, `createWebRuntime`, `cubicBezier`, `drawingLimits`, `gestureRelations`, `listTransferOptions`, `listTransferScroll`, `origamiSpring`, `presets`, `resolveListTarget`, `sequence`, `springs`. O runtime traz o núcleo (`animate`, `set`, `stop`, `scope`, `configure`, `observeGeometry`); cada outro recurso é uma função das entradas abaixo que recebe primeiro o runtime ou um escopo. Camadas, caminhos de movimento, gravidade, sombras e `repeatDelay` precisam do [motor completo](./web-runtime#full-engine).
- [`@rafaelaugusto/jolt/web/blur`](./web-surfaces) — `blur`.
- [`@rafaelaugusto/jolt/web/bottom-sheet`](./web-platforms) — `bottomSheet` com todas as execuções.
- [`@rafaelaugusto/jolt/web/diagnostics`](./web-interactions) — `diagnostics`, [`inspect`](./web-interactions#inspect).
- [`@rafaelaugusto/jolt/web/effects`](./web-effects) — `conceal`, `confetti`, `gradient`, `gradientText`, `imageEffect`, `liquid`, `loader`, `particles`, `reveal`, `shimmer`, `symbolEffect`.
- [`@rafaelaugusto/jolt/web/engine`](./web-runtime#full-engine) — `fullEngine`.
- [`@rafaelaugusto/jolt/web/gesture-sheet`](./web-native-scrolling#entries) — `bottomSheet`, só gestos de ponteiro.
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
- [`@rafaelaugusto/jolt/web/scroll-sheet`](./web-native-scrolling#entries) — `bottomSheet`, só rolagem nativa, sem o engine.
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
- [`@rafaelaugusto/jolt/vite`](./compile) — plugin `jolt` do Vite.
- [`@rafaelaugusto/jolt/webpack`](./compile) — `JoltWebpackPlugin`.
- [`@rafaelaugusto/jolt/compiler`](./compile) — Ferramentas de build
  - Vite / webpack — `jolt`, `JoltWebpackPlugin`.
  - Web — `planElement`, `planWebMotion`, `defaultViewRange`, `entranceCss`, `inViewCss`, `interactionCss`.
  - Frameworks — `compileAngularMotion`, `compileReactMotion`, `compileSolidMotion`, `compileSvelteMotion`, `compileVueMotion`.
  - Análise do código — `compileCallSites`, `compileGraphs`, `compileModule`, `parseLiteral`, `sourceFiles`, `staticCallsIn`.
  - NativeScript — `nativeCurveTables`, `curveTableModule`, `curveTablesFor`.
- [`@rafaelaugusto/jolt/compiled`](./compile) — `registerCurveTables`, `curveTableUse`, `forgetCurveTables`.
- [`@rafaelaugusto/jolt/web/compiled`](./compile) — Saída do compilador · `compiledHaptic`, `compiledRuntime`, `inViewFallback`, `play`, `scrollLinked`, `sequence`.
- [`@rafaelaugusto/jolt/web/inspector`](./portable-tools) — `createMotionInspector`, `inspectorPlot`, `inspectorSpring`, `springCode`.
- [`@rafaelaugusto/jolt/web/testing`](./portable-tools) — `parseTrace`, `recordInteraction`, `replayInteraction`, `replayPlot`, `replaySensor`, `traceRandom`.
- [`@rafaelaugusto/jolt/web/react`](./web-frameworks) — `useAnimate`, `useHover`, `useInView`, `useMotion`, `usePresence`, `usePress`.
- [`@rafaelaugusto/jolt/web/angular`](./web-frameworks) — `JoltAnimateDirective`, `JoltHoverDirective`, `JoltIfDirective`, `JoltInViewDirective`, `JoltMotionDirective`, `JoltPressDirective`.
- [`@rafaelaugusto/jolt/web/svelte`](./web-frameworks) — `animate`, `createActions`, `createPresence`, `hover`, `inView`, `motion`, `press`.
- [`@rafaelaugusto/jolt/web/solid`](./web-frameworks) — `animate`, `createDirectives`, `createPresence`, `hover`, `inView`, `motion`, `press`.

## Animando

- [**recordInteraction / replayInteraction**](./interaction-replay) — traces opcionais de desenvolvimento, replay com relógio controlado e probes nativos de regressão. Disponível desde a beta.18.
- [**sharedLayout(container, options)**](./shared-layout) — identidades compartilhadas na mesma página, snapshots nativos, crossfade e interrupção. Disponível desde a beta.18.
- [**sharedNavigationEntry(frame, options)**](./shared-gestures) — imagem/cartão durante a volta interativa nativa em páginas estáveis de iOS e Android 14+. Disponível desde a rc.1.
- [**resolveListTarget(context, options)**](./return-targets) — resolução limitada da célula atual por chave estável após reciclagem, rolagem ou reordenação. Disponível desde a rc.1.
- [**entry.returnToSource(options?)**](./gallery) — retorna da posição mantida da foto à célula atual, com velocidade de translação e recorte do viewport na transição nativa.
- [**sharedNavigation(frame, options)**](./shared-navigation) — movimento nativo de imagem/card entre rotas programáticas, tags por Frame e fallback com prazo. Disponível desde a rc.1.
- [**interactiveNavigation(frame, options)**](./interactive-navigation) — volta de página pela borda no iOS, com cancelamento, spring com velocidade e histórico do Core/router. Disponível desde a rc.1.
- [**predictiveBack(view, values, options)**](./predictive-back) — progresso nativo do gesto de voltar no Android 14+, cancelamento com spring e um commit com guard. Disponível desde a rc.1.
- `animate(target, keyframes | preset, transition?)` — [paths](./paths), [cores](./colors), [cantos, bordas e sombras](./decorations)
- [`interactionSurface(target)`](./interaction-surface) — alinha a geometria nativa de toque de uma subárvore animada.
- [`animateLayout(container, change?, options?)`](./layout) — anima o próximo layout dos filhos diretos de um container.
- [`animateSize(view, dimensions, change?, options?)`](./size) — anima width/height/auto reais com reorganização de texto, pausa/retomada e ownership pelo scope; executa layout em JS por frame.
- [`motionScope()`](./motion-controllers) — agrupa animações, subscriptions e ciclo de vida.
- [`motionStates(targets, definitions, options?)`](./motion-controllers#estados-nomeados) — estados visuais nomeados com interrupção; [`attach()` e `ref()`](./motion-controllers#views-que-voltam) mantêm o estado em views recriadas, e uma transição pode [separar alvos](./motion-controllers#uma-transicao-por-alvo).
- [`motionValue(initial)`, `bind(target, bindings)`](./motion-values) — um valor controlando várias propriedades e views; `animate()`, `set()` e `stop()` também aceitam um valor. [`scrollValue(scrollView, { axis? })`](./motion-values#offsets-de-rolagem) é um offset de rolagem como valor.
- [`springValue(source, options?)`](./live-springs) — seguidores nativos com continuidade de posição/velocidade, cadeias, mapeamentos numéricos e camadas de transformação/opacidade. Descarte a assinatura com seu escopo.
- [`gestures(surface, options?)`](./gestures) e `GestureSurface` — pan/pinch/rotação nativos, relações entre taps e transferência para ScrollView do core, no entry point opcional `@rafaelaugusto/jolt/gestures`.
- [`bottomSheet(panel, options)`](./bottom-sheet) — sheet opcional dentro da página, com transferência nativa para scroll, snaps dinâmicos, teclado, ações acessíveis, prévia do voltar preditivo do Android, causas das mudanças e um `onBack` que pode manter o sheet aberto.
- [`reorder(list, options)`](./reorder) — reordenação opcional de ListView do Core com chaves estáveis, alturas variáveis, rolagem nativa nas bordas e movimentos por teclado/acessibilidade.
- [`value.subscribe(listener, { immediate? })`](./motion-values#observando-fora-das-views) — observa números, cores derivadas e valores de scroll em JavaScript; retorna a função para cancelar a assinatura.
- [`animate(value, target, { layer })`, `stop(value, { layer })`](./motion-values#camadas-em-um-valor) — camadas escalares aditivas antes dos mapeamentos.
- [`animate(target, { y }, { type: 'gravity' })`](./gravity) — queda e quique até uma posição fixa de pouso.
- [`decay(target, velocity, options?)`](./decay)
- [`gradient(target, options)`](./gradients) — gradientes nativos lineares, radiais e cônicos com componentes estáticos e motion values (`GradientBindings`); retorna um `Gradient` com `bind()`, `animate()`, `set()`, `stop()`, `suspend()`, `resume()`, `suspended` e `remove()`. [`motionScope().gradient()` e `v-gradient`](./gradients#escopos-e-vue) cuidam dele por um escopo ou um template.
- `stop(target, properties?)`
- [`set(target, values)`](./interrupting#aplicar-valores-sem-animar) — aplica valores na hora e para o que estiver animando essas propriedades.
- [`playbackProgress(animation)`](./playback) — progresso observável somente para leitura no relógio da animação existente.
- [`timeline(steps)`](./sequences) — pausa e retoma juntos os passos ativos e pendentes.
- [`seekableTimeline(steps, { paused? })`](./sequences#seekable-scenes) — seek de cenas nativas finitas com tracks explícitas de views/valores.
- [`@rafaelaugusto/jolt/native`](./native-properties) — registro opcional de propriedades, mapas nativos e câmeras, [luzes e materiais SceneKit](./scene-lighting) e [FOV da câmera](./scene-camera).
- [`sequence(steps)`](./sequences) — passos sobrepostos e posições fixas.
- `press(target, pressed?, transition?)`
- [`drag(target, options?)`](./drag) — com `value`, o gesto controla um [valor de movimento](./motion-values#arrastando) em vez da view.
- [`physicsWorld(container, bodies, options)`](./circle-physics) — círculos nativos com colisões, arraste/soltura e ciclo de vida.
- [`motionBehaviors()`, `gradientText()`, `withTimelineCues()`, `/rig` / `rig2d()`](./native-composition) — Cenas nativas e recursos retidos.
- [`shape()`](./shapes) — desenho nativo de traços SVG e morph entre caminhos compatíveis.
- [`blur()`](./blur) — anime a intensidade de um desfoque nativo.
- [`GlassContainer` / `GlassView`](./glass) — união nativa com Liquid Glass no iOS 26 usando a animação de transforms existente.
- [`world.attach()` / `world.snapTo()`](./physics-attachments) — molas para âncoras e encaixe nativo na soltura.
- [`world.spring(id, options | null)`](./physics-attachments#body-springs) — molas entre os centros de círculos.
- [`sensor(kind, options)`](./device-sensors) — fontes nativas opcionais de rotação/gravidade para valores, bindings e springs.
- [`scrollHeader(list, options)`](./scroll-header) — composição nativa para ListView do Core: capa medida, paralaxe, troca de título, seção fixa e preservação da posição dos itens. Pull-to-refresh nativo opcional com `onRefresh` e `ScrollHeaderSurface`; `refreshIndicator` define as cores do anel ou o oculta.
- [`scrollLinked(scrollView, target, keyframes, { range, axis? })`](./scroll-linked) — retorna uma função de limpeza.
- [`animateItems(list, keyframes | preset, options?)`](./lists) — linhas conforme aparecem, com `once`; retorna uma função de limpeza.
- [`viewportEnter(targets, keyframes | preset, options?)`](./lists#viewport-enter) — entradas para views que aparecem na rolagem de um `ScrollView`; retorna um handle com `refresh()` e `dispose()`.
- [`followKeyboard(target, options?)`](./keyboard) — move uma view junto com o teclado no iOS e no Android 7+; retorna uma função de limpeza.
- [`onKeyboard(callback)`](./keyboard#estado-do-teclado) — quanto da janela o teclado cobre, com o timing dele; retorna uma função de limpeza.
- [`currentKeyboard()`](./keyboard#current-keyboard) — o último estado informado por `onKeyboard()`.
- [`symbolEffect(image, effect, options?)`](./symbol-effects) — SF Symbols no iOS.
- [`shimmer(target, options?)`](./shimmer) — placeholders de carregamento no iOS e no Android; retorna uma função de limpeza.
- [`liquid(image, options?)`](./liquid) — deformação de textura no iOS; retorna um `LiquidEffect` com `pause()`, `resume()` e `stop()`.
- [`imageEffect(image, name, options?)`](./image-effects) — ripple, distorção por toque e dissolve determinístico, com controles e fallback explícito.
- [`zoomable(image, options?)`](./photo-zoom) — pinch, zoom por toque duplo, pan com limites e intenções de fechamento nativos.
- [`loader(target, options?)`](./loaders) — indicadores de bolinhas, barras e anel no iOS e no Android; retorna uma função de limpeza.
- [`reveal(target, options?)`, `conceal(target, options?)`](./reveal) — transições circulares de visibilidade no iOS e no Android; retornam uma `Animation`.
- [`animateText(label, options?)`](./text) — entrada de texto por letra ou palavra no iOS e no Android; retorna uma `Animation`.
- [`rollTo(label, value, options?)`](./rolling) — dígitos rolando no iOS e no Android; retorna uma `Animation`.
- [`confetti(target, options?)`, `particles(target, options?)`](./particles) — efeitos nativos de partículas no iOS e Android; retornam funções de limpeza.

`target` é uma view ou qualquer coisa que contenha uma (um template ref em um elemento ou em um componente, um `ElementRef`). `animate()`, `decay()`, `stop()`, `set()` e os passos de uma sequência também aceitam arrays de alvos.

As opções de `animate()` também aceitam [`haptic`](./haptics): `light`, `medium`, `heavy`, `{ style, times }` ou `false`. O feedback funciona no iOS e no Android, respeitando as configurações do aparelho.

[`haptic(style, { view? })`](./haptics#on-request) pede um impacto sem animação e retorna `{ backend, status }`.

## Animações

O que `animate()`, `decay()`, `sequence()` e os passos de uma sequência retornam: espere com `await`, leia `finished`, ou chame `stop()`. Resolve com `true` quando tocou até o fim e `false` quando foi parada ou substituída, e o cancelamento não rejeita. Erros de configuração ou de callback de uma sequência podem rejeitar `finished` depois de cancelar o restante.

`animate()` e `decay()` retornam [`PlaybackAnimation`](./playback): o ciclo de vida básico mais `pause()`, `play()`, `progress` gravável e `paused`/`duration` somente para leitura. Sequências e efeitos mantêm o contrato básico de `Animation`.

## Transições

- **Springs**: `'smooth' | 'snappy' | 'bouncy'`, `{ bounce, duration, velocity }` ou `{ stiffness, damping, mass, velocity }`.
- **Tweens**: `{ duration, ease, times, easeTrack }`.
- **Tempo**: `delay`, `repeat`, `repeatType: 'loop' | 'reverse'`, `repeatDelay`, `stagger: number | { each, from }`.
- **Camadas**: [`layer: 'nome'`](./layers) toca por cima das outras animações da propriedade; `stop(target, properties, { layer })` para uma camada.
- **Por propriedade**: qualquer nome de propriedade mapeado para a própria transição.
- **Keyframes relativos**: `{ relative: true }` soma deslocamentos de translação/rotação e multiplica escala/opacidade pelos valores iniciais.

## Helpers

`definePreset(name, preset)`, `presets`, `springs`, [`origamiSpring({ friction, tension })`](./react-native#molas), `cubicBezier`, `toView(target)`. `toView()` devolve a view NativeScript por trás de qualquer alvo aceito, para helpers que recebem os mesmos alvos de `animate()`. Veja como registrar [presets personalizados](./presets#presets-personalizados) com nomes tipados.

[`configure({ timeScale, reducedMotion })`](./configure) define a velocidade global e a preferência de redução de movimento (`'user'`, `'always'` ou `'never'`) das animações iniciadas depois da chamada. [`reducedMotion()` e `onReducedMotion(callback)`](./configure#lendo-a-preferencia) leem e acompanham essa preferência.

## Vue

`@rafaelaugusto/jolt/vue` é um ponto de entrada separado para o NativeScript-Vue 3: `vAnimate` (`v-animate`), `vPress` (`v-press`), `JoltTransition`, `transitionHooks(props)`, `useMotionScope()`, `useReducedMotion()`, `useKeyboard()`, `useMotionValue()`, `useBinding()`, `useScrollValue()` e `install(app)`, também a exportação padrão para `app.use()`. Tipos: `AnimateValue`, `PressValue`, `TransitionProps`. Veja o [guia do Vue](./vue).

## Tipos

`Step`, `SequenceOptions`, `SequencePosition`, `JoltConfig`, `KeyframeProperty`, `ScrollLinkedOptions`, `KeyboardOptions`, `ItemsOptions`, `ColorValue`, `ColorKeyframes`, `Keyframes`, `Transition`, `Spring`, `Tween`, `Preset`, `Presets`, `PresetName`, `SpringName`, `Easing`, `Animation`, `Target`, `DecayVelocity`, `DecayOptions`, `SymbolEffect`, `SymbolEffectName`, `SymbolEffectOptions`, `ShimmerOptions`, `LiquidOptions`, `LiquidEffect`, `LoaderOptions`, `LoaderStyle`, `TextOptions`, `RollOptions`, `RevealOptions`, `ConcealOptions`, `Haptic`, `HapticOptions`, `HapticStyle`, `ConfettiOptions`, `ParticleOptions` e o resto exportado pelo pacote.

- [Ambiente e parâmetros de shader SceneKit](./scene-shaders) — iluminação nativa e uniforms escalares/vetoriais tipados.

## Bases portáveis (trabalho da RC.12)

[Bases portáveis (trabalho da RC.12)](./portable-foundations): Presença do ponteiro, grupos de propriedades, atividade do renderer, desenhos com limites e correções nativas de press/shape.

## Entradas de desktop {#desktop-entries}

- [`appKitMotion(view, options?)`](./native-properties#desktop-motion) de `@rafaelaugusto/jolt/appkit` e [`windowsMotion(element, Windows, options?)`](./native-properties#desktop-motion) de `@rafaelaugusto/jolt/windows` — experimentais; um controlador por `NSView` com layer ou `UIElement` XAML. Opções: `timeScale` (padrão `1`), `reducedMotion: 'user' | 'always' | 'never'` (padrão `'user'`) e [`origin`](./native-properties#desktop-origin): `'center'` ou um ponto unitário `{ x, y }` a partir do canto superior esquerdo (padrão `'center'`).
- [`owner.animate(values, transition?)`](./native-properties#desktop-springs) — `opacity`, `x`, `y`, `scale`, `scaleX`, `scaleY` e `rotate` sob um único controle. `transition` é o nome de uma spring, uma spring ou um tween, com `delay` e `repeat` finito ou `repeat: Infinity`. Padrões: tween de 300 ms com `easeOut` para opacidade e listas de keyframes, spring com stiffness 170, damping 26 e mass 1 para translação, escala e rotação, `delay` 0 e `repeat` 0. `owner.animate(property, to, transition?)` mantém o padrão de 240 ms com `easeOut`.
- O controle tem `finished`, `paused`, `pause()`, `play()`/`resume()` e `stop()`/`cancel()`. O controlador tem `configure(options)`, `suspend()`, `resume()`, `stop(properties?)`, `dispose()` e `suspended` somente leitura.

## Regiões no desktop

[`/appkit` · `/windows`](./native-properties.md#desktop-regions)

`stagger(owners, values, timing)`, `sequence(cues)`, `animateLayout(owners, measure)`, `layoutFrame`, `viewportEnter(source, owners, values, options)`, `scrollSource`, `scrollValue`, `scrollLinked`, `pointerSource`, `pointerFollow`.

[Valores, presença e entrada no AppKit](./native-properties.md#appkit-values-presence) · `motionValue`, `springValue`, `bind`, `createPreset`, `presence`, `interactionSurface`, `press`.

[Interação, tempo e ciclo de vida da janela](./native-properties#appkit-window-interactions) · [AppKit / MapKit / SceneKit](./native-properties#appkit-map-scene) · [AppKit / Core Animation / Core Image](./native-properties#appkit-surfaces)
