# Estado de la versión y límites {#not-there-yet}

## 0.1.0 {#stable-010}

[Laboratorio de rendimiento web](./performance-lab) · [0.1.0](./release-history#stable-010)

Todas las [entradas de panel](./web-native-scrolling#entries) pueden ejecutarse en el núcleo web. Las animaciones en grupo comparten curvas idénticas. Al retirar un elemento, se liberan la reproducción, la observación de geometría y los vínculos. El [compilador](./compile) reutiliza planes estáticos, admite solicitudes hápticas inmediatas con animaciones compatibles e identifica llamadas dinámicas. Usa [inspect](./web-interactions#inspect) para obtener un recuento puntual.

[RC.24 — Movimiento compilado y scroll nativo](./release-history#rc-24). Los plugins de build compilan el movimiento estático de la Web a CSS y los presets nativos a tablas de curva. Los sheets, carruseles y filas deslizables de la Web pueden moverse con el scroll del navegador con el hilo principal bloqueado, y los grafos de interacción ejecutan arrastres y sheets sin JavaScript en cada fotograma.

**RC.23** · Una llamada a `animate()` en la Web ocupa 9,8 KB gzip y una llamada nativa, 18,5 KB en iOS. Las capacidades Web pasan a ser funciones en sus propias entradas, y las capas, trayectorias, la respuesta háptica y las decoraciones en NativeScript necesitan `fullEngine()`. Un stagger de 200 filas empieza en 40 ms en un iPhone 17 Pro. [RC.23](./release-history#rc-23)

Un arrastre lleva la primera de 1.000 filas hasta la última posición en una lista de carga diferida de SwiftUI o en una lista virtualizada de la Web. Los degradados Web pueden girar de forma continua y las filas que salen conservan los controles estáticos, SVG en línea y texto generado. AppKit y Windows XAML pausan la repetición cuando la vista sale de la ventana. [RC.22](./release-history#rc-22)

En AppKit y Windows, los controles pueden entrar en secuencia, animar cambios de disposición y responder al desplazamiento o al puntero. Ambas plataformas admiten bucles continuos. [RC.21](./release-history#rc-21)

La RC.20 indica a los callbacks de la hoja inferior qué la movió o la cerró, en NativeScript, la Web y SwiftUI, y permite que `onBack` mantenga la hoja abierta en Android. El `viewportEnter()` de la Web escalona los objetivos que llegan juntos, como NativeScript. En los owners de AppKit y Windows, una animación iniciada en el mismo turno que un cambio sin reproducción parte del valor colocado. [RC.20](./release-history#rc-20)

La RC.19 lleva la revelación circular a Android, una vista previa del gesto de retroceso a la hoja inferior, repeticiones sin fin al runtime Web y springs a los owners de AppKit y Windows. El entry de NativeScript gana `haptic()` invocable, `viewportEnter` y handles de efecto que se pueden pausar. Shimmer y los indicadores de carga ya dibujan en Android, y los owners de escritorio escalan y giran sobre el centro. [RC.19](./release-history#rc-19)

La RC.18.4 corrige un salto en WebKit al empezar a arrastrar una tarjeta en movimiento. El arrastre comienza en el punto donde se pulsó la tarjeta, incluso si la columna sigue desplazándose. [RC.18.4](./release-history#rc-18-4)

La RC.18.3 permite al panel inferior de la Web terminar de ajustarse tras un toque sin arrastre y al usuario arrastrar tarjetas desde una columna en movimiento. La publicación exige que el catálogo de una revisión fija de Mavis pruebe los dos paquetes candidatos. [RC.18.3](./release-history#rc-18-3)

RC.18.2 combina la retención de dibujos en KeepAlive con correcciones de layout, gestos y reproducción de sensores. `drawBatch` Web admite `unload: 'pause'`; la recarga nativa conserva la pausa y redibuja los renderizadores Android. El layout con `size: false` mantiene los bordes superior e inicial en LTR/RTL. Los arrastres Web interrumpidos por block vuelven al reposo inmediatamente y `dragFromPress` permite deslizar tarjetas interactivas sin clic. `replaySensor` nativo obtiene el handle Web, con reloj manual, parada individual y procedencia de muestras retenidas. [RC.18.2](./release-history#rc-18-2)

RC.18.1 corrige la destrucción síncrona de `zoomable` Web desde `onSettled`, incluso con reset inmediato y movimiento reducido con backdrop/chrome conectados. El visor puede cerrarse directamente en el callback y abrirse de nuevo con un controlador nuevo. [RC.18.1](./release-history#rc-18-1)

RC.18 añade animaciones finitas en AppKit y Windows, diseños de colecciones medidos, transferencias controladas y desplazamiento en el borde del destino. En el iPad, el editor sigue al teclado acoplado y vuelve a la base cuando flota. En Android, el encabezado conserva la posición de la tarjeta al insertar justo después de un desplazamiento programático. [RC.18](./release-history#rc-18)

El 20 de noviembre de 2026, el mantenedor aceptó evidencia emulada para #385, #415 y #494. VoiceOver real en el simulador iOS 27 y TalkBack real en el emulador Android API 36 superan la navegación de salidas y el foco por clave de Core ListView/CollectionView (#498/#499). La corrección de foco se incluye en RC.17; los artefactos RC.16 publicados no cambian. La aceptación de punteros físicos (#492) sigue separada. CollectionView admite una columna vertical; secciones, grids y movimientos entre listas quedan fuera, y la virtualización Web pertenece a la aplicación. Estas pruebas no demuestran precisión, tiempos de frames ni menor CPU/PSS en dispositivos físicos. [Informe](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

RC.14 incorpora [asas de arrastre, posición durante el movimiento, destinos con padding y reanclaje](./interaction-depth) en Web, NativeScript y SwiftUI, y lleva a SwiftUI [rotación 3D y sombras](./swiftui-motion), [shimmer, loaders, reveal, degradados y blur](./swiftui-advanced), [entrada de texto y números rodantes](./swiftui-text) y [actividad por ventana en macOS](./swiftui), del PR #488. El PR #491 corrige un set inmediato que sustituye un path en Android (#479) y cierra los huecos de [puntero](./portable-foundations) y de grupos SwiftUI de #412/#413. SwiftUI sigue siendo experimental. Instale versiones npm coincidentes y recompile apps NativeScript; Swift Package Manager instala desde [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift). Las guías en cuatro idiomas incluyen grabaciones nativas/Web revisadas. Los accesorios de puntero físicos siguen sin verificar (#492): la evidencia de puntero usa simulador, emulador y entrada inyectada.

RC.13 incorpora [SwiftUI independiente para iOS 17+/macOS 14+](./swiftui), [adaptadores Web React/Angular/Svelte/Solid](./web-frameworks), [inspección y replay portátiles](./portable-tools) y [paneles, reorder medido y curvas Bézier tipadas](./swiftui-geometry), del PR #436 (39 tareas). SwiftUI sigue siendo experimental. Instale versiones npm coincidentes y recompile apps NativeScript; use la etiqueta `v0.1.0-rc.13` para Swift Package Manager. Las guías en cuatro idiomas incluyen grabaciones nativas/Web revisadas. Sensores físicos, coste del inspector y comparaciones generales de rendimiento siguen separados.

RC.12.1 añade [recursos Web retenidos y ownership de shapes en Vue, coordinación de comportamientos, texto con degradado, rigs 2D, helpers compartidos y observación de la preferencia efectiva de movimiento reducido](./portable-composition). Los adaptadores de vectores del navegador comparten adquisición y unidades compatibles con el nativo; el campo magnético informa explícitamente que no está disponible. Instala paquetes de la misma versión y recompila las apps nativas.

#385 utiliza aceptación emulada aprobada: Chrome 157 recibe eventos de movimiento de confianza desde los sensores virtuales de Android API 36, con unidades, permisos, pausa/reanudación, background/foreground y destrucción verificados. Este recorrido es distinto del replay sintético DOM. La precisión, frecuencia y entrega físicas siguen sin verificarse.

RC.12 añade [presencia del puntero, propiedades coordinadas, actividad del renderer y dibujo acotado](./portable-foundations), además de [drop targets, audio/cues opcionales, inspección/replay y paths, rotación 3D y sombras Web](./interaction-depth). Recompila las apps nativas con paquetes de la misma versión.

La aceptación con punteros físicos y el interruptor de silencio del iPhone siguen pendientes. #415 ahora utiliza mediciones emuladas aprobadas del coste del inspector; el teléfono antiguo sigue siendo evidencia histórica de compatibilidad. Latencia/PSS (#405, #406) siguen como deuda técnica. Los resultados no demuestran superioridad de rendimiento ni reproducción durante bloqueos de JavaScript.

**Versión actual: 0.1.0.** Incluye [adaptadores nativos](./frameworks), [fuentes adicionales de sensores](./device-sensors#vector-sources), [correcciones del teclado móvil](./mobile-web), [scroll Web relativo al elemento](./web-support#element-range), [entradas de shaders y vídeo local en iOS](./image-effects) y [mejoras de reproducción Android](./android-performance). [Instala paquetes de la misma versión](./install) y recompila las apps nativas.

**Novedades de RC.10:** [degradados, carga y texto Web](./web-effects), [partículas, blur, formas y efectos de imagen](./web-surfaces), [teclado, paneles, navegación, física e iconos](./web-platforms), [gravedad, haptics, sensores, glass y retorno a miniaturas por clave](./web-parity), además de [headers de Core ScrollView nativo](./scroll-header#retained-scrollview) y [reordenación de filas montadas](./reorder#retained-rows). Recompila las aplicaciones nativas. La adopción en Mavis sigue separada.

**Novedades de RC.9:** [gestos Web, zoom, scroll/refresh coordinado y reorder](./web-gestures), además de [canales nativos de pintura retenida y composición de bindings](./live-springs#extended-live-paint). Recompila las aplicaciones nativas tras actualizar.

**Novedades de RC.8:** [orquestación Web y trazado SVG](./web-orchestration), [montaje Vue/Nuxt, identidad de elementos y scroll horizontal](./web-collections) y [reanudación del reemplazo nativo pausado](./motion-controllers#paused-replacement).

**También en RC.7:** [ámbitos, puntero/viewport y configuración continua Vue](./web-lifecycle), además de [geometría de overlays, elementos compartidos, recetas y diagnóstico](./web-interactions). La adopción en Mavis sigue separada.

**Desde RC.7:** [colores, bordes, pintura continua, tamaño real, FLIP y escenas con seek](./web-visual) amplían este runtime. La paridad completa continúa en [#236](https://github.com/rafaelaugustos/jolt/issues/236).

Jolt 0.1.0 inicia la serie estable para Web y NativeScript. Los parches de 0.1.x conservan las API públicas y documentan las retiradas previstas. Los cambios incompatibles requieren una nueva versión menor y una guía de migración. SwiftUI, NitroUI y las entradas Beta conservan sus niveles de madurez.

RC.6 incluye [movimiento continuo Web](./web-dynamic), con valores, followers y drag/snap, además de [mapeos numéricos, geometría y scroll vertical](./web-support).

RC.6 también añade [bindings nativos de color/radio](./live-springs), [escenas con seek](./sequences), [tamaño Flexbox compatible](./size) y [springs entre cuerpos](./physics-attachments). Reconstruye las aplicaciones nativas tras actualizar.

RC.5 añade [playback Web](./web-runtime), [press compuesto](./web-press) y el [adapter Vue DOM](./web-vue), corrige la recuperación tras segundo plano y la eliminación de layers Android, y entrega [pull-to-refresh nativo](./scroll-header#pull-to-refresh) y correcciones de foco de lectores en scroll/galería. Mavis completó la migración inicial de press/reveal y la prueba de animación compartida; la adopción de las capacidades de RC.6 continúa en sus [issues de integración](https://github.com/getcortexlabs/mavis-ui/issues/137).

RC.4 compone las ventanas de capas en nodos nativos, reanuda las formas, gradientes y blur de Android desde el tiempo en que estaban en pausa, coloca la hoja inferior según los insets del área segura del host y ofrece solo las acciones del identificador que un stop puede ejecutar. RC.3 añadió `interactiveModal()` en iOS, keyframes numéricos de Android en una sola llamada nativa, formas creadas antes de que la vista se cargue y refs de componente como objetivos.

La [auditoría de bindings/capas](./motion-values#binding-measurements) incluye preparación/reproducción en iPhone y Android físicos, inicio de respuesta a entradas automáticas y retención en montajes/desmontajes repetidos. Los costes altos de las ventanas de composición, los fallos de contadores aproximados de asignación y la falta de telemetría térmica en Android siguen explícitos en las pruebas. Los resultados orientan los escenarios medidos; no garantizan capacidad universal ni frames presentados. Desde RC.4, las composiciones en ventana se reproducen en compositores nativos sin envíos de frontera; el coste restante es el inicio síncrono de lotes grandes de keyframes, medido en la misma auditoría.

## Disponible en RC.11 {#available-in-rc-1}

- [Playback Web finito](./web-runtime), [press](./web-press) y [lifecycle Vue DOM](./web-vue), con peers nativos/framework opcionales e imports seguros en SSR.
- [Navegación compartida](./shared-navigation), [gestos compartidos](./shared-gestures), [regreso a la celda actual](./return-targets) y [galería conectada](./gallery), para las combinaciones documentadas de Frame/ListView/imágenes estáticas.
- [Composición nativa de gestos](./gestures): desplazamiento, pellizco y rotación, además de la transferencia de gestos compatible con Core ScrollView vertical. Las [restricciones de arrastre](./drag) y el [zoom de fotos](./photo-zoom) tienen sus propios contratos de interacción.
- [Composición de desplazamiento](./scroll-header) con Core ListView y [filas montadas en Core ScrollView](./scroll-header#retained-scrollview), además de [sensores de rotación/gravedad](./device-sensors) que alimentan valores de movimiento nativos.
- [Dimensiones reales](./size), [cambios de diseño](./layout), [valores de movimiento](./motion-values), [progreso observable](./playback) y [controles conjuntos de línea de tiempo](./sequences).
- [Propiedades nativas externas](./native-properties), incluidas [luces/materiales de SceneKit](./scene-lighting), [campo de visión de la cámara](./scene-camera) y [entorno/parámetros de shaders](./scene-shaders), mediante el complemento nativo opcional.
- [Gravedad](./gravity), [física de círculos con anclajes](./physics-attachments), [trazado y transformación de vectores](./shapes), [desenfoque animado](./blur) y [Liquid Glass](./glass), con la compatibilidad y las alternativas por plataforma documentadas.

## Límites actuales {#current-limits}

- Snapshots, coordenadas, disponibilidad de hardware y alternativas del navegador mantienen límites explícitos. Los [adaptadores nativos](./frameworks) están en RC.11; las referencias portátiles estables siguen siendo un trabajo separado.
- `animateSize()` admite StackLayout/GridLayout y hijos directos de FlexboxLayout row/column sin wrap, incluso en ScrollView. El hijo animado en el eje principal necesita `flexGrow=0` y `flexShrink=0`; la asignación del padre y el stretch transversal siguen prevaleciendo. Medición/layout usa JavaScript por frame. Celdas recicladas y elementos compartidos quedan fuera.
- `drag()` no ofrece composición genérica de gestos con varios dedos. Usa [`gestures()`](./gestures) para desplazamiento/pellizco/rotación, o [zoom de fotos](./photo-zoom) para su controlador específico de pellizco, desplazamiento y cierre. Los [adaptadores de transferencia de scroll](./collections-scroll#handoff) admiten Core ScrollView en ambos ejes, Core ListView vertical y CollectionView lineal; otros contenedores requieren adaptadores y validación propios.
- Los adaptadores de propiedades externas requieren `@rafaelaugusto/jolt-native`. Los adaptadores incluidos de cámara, luces y materiales de SceneKit son exclusivos de iOS; no se incluye un adaptador de renderizado 3D para Android. Las unidades de cámara de MapKit y MapLibre son distintas.
- El campo de visión de la cámara SceneKit admite proyección en perspectiva automática en iOS. La escala ortográfica, las matrices de proyección personalizadas y los controles arbitrarios de lente quedan fuera de ese adaptador.
- `seekableTimeline()` permite seek en escenas declarativas finitas de vistas/valores numéricos. Callbacks, haptics, followers continuos y efectos arbitrarios de una sola ejecución quedan fuera; las timelines imperativas conservan controles de participantes.
- La reproducción nativa tiene [rutas de ejecución](./how-it-works) específicas de cada API. Las escrituras de propiedades nativas no aíslan un renderizador del JavaScript en el hilo principal. El diseño, las suscripciones opcionales, la entrada y el ciclo de vida conservan sus costes documentados de JavaScript.

## Versiones estables {#from-rc-to-0-1-0}

Las incidencias de [galería](https://github.com/rafaelaugustos/jolt/issues/117) y [desplazamiento](https://github.com/rafaelaugustos/jolt/issues/116) detallan la cobertura por dispositivo. Se verificaron VoiceOver en iPhone y TalkBack en un emulador Android. El rendimiento puede variar en otros dispositivos.

- **Galería ([#117](https://github.com/rafaelaugustos/jolt/issues/117)):** zoom/regreso interrumpido, destinos reciclados o eliminados, rotación, accesibilidad y navegación repetida sin capas superpuestas retenidas.
- **Composición de desplazamiento ([#116](https://github.com/rafaelaugustos/jolt/issues/116)):** inversión/inercia, cambios tardíos de diseño, conservación del anclaje y limpieza con el adaptador admitido de Core ListView.

La aceptación física inicial de rotación/gravedad está documentada en [#114](https://github.com/rafaelaugustos/jolt/issues/114) y el [informe de sensores](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md). Aceleración, aceleración lineal, giroscopio y campo magnético están en RC.11; [su aceptación en simulador/emulador](./device-sensors#vector-sources) no demuestra precisión ni coste en dispositivos físicos.

En Android, la navegación compartida puede mostrar el destino antes de la transición [#657](https://github.com/rafaelaugustos/jolt/issues/657) o quitar la cubierta demasiado pronto al volver con el gesto predictivo [#658](https://github.com/rafaelaugustos/jolt/issues/658). Los indicadores bajo carga se grabaron en un emulador. Sigue pendiente la medición física en [#679](https://github.com/rafaelaugustos/jolt/issues/679).

## Después de 0.1.0 {#after-0-1-0}

Conserva las importaciones de RC.30. Fija la misma versión de los paquetes npm, recompila las apps nativas y usa el paquete Swift correspondiente. El archivo npm omite los mapas de código y las fuentes TypeScript de Web y del compilador. Conserva las declaraciones públicas y las fuentes de NativeScript. Para depurar las fuentes, compila la etiqueta correspondiente con los mapas activados.

El [proyecto comparativo](https://github.com/rafaelaugustos/jolt/issues/65) es independiente de la entrega del alcance actualmente admitido. Las [issues de funcionalidades más amplias](https://github.com/rafaelaugustos/jolt/issues) no amplían las combinaciones admitidas por la versión estable ni modifican las alternativas por plataforma y los costes de JavaScript documentados.
