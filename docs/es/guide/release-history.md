# Historial de versiones

## 0.1.3 — Grabación de movimiento y escenas dirigidas {#v0-1-3}

23 de diciembre de 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.3)

[`createRecorder()`](./motion-recording) convierte un movimiento que realizas una vez en un documento editable, que `animate()` y `createScene()` reproducen. En la Web, `recordElements()` lee los elementos por ti.

[`stageScene()`](./directed-scenes) dirige una escena muestreada con movimiento secundario, reglas espaciales, una cámara y valores guiados por el audio. Todo son datos, y cada instante sigue siendo reproducible.

La Beta de SwiftUI tiene ambos a partir del mismo JSON: `JoltRecorder` con `.joltRecord`, y `JoltSceneStaging` con `JoltScene.staged(_:)`.

Las APIs existentes no cambian, y las apps que no importan las nuevas entradas conservan el tamaño de su bundle.

## 0.1.2 — Escenas muestreadas {#v0-1-2}

23 de diciembre de 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.2)

`createScene()` en [`@rafaelaugusto/jolt/scene`](./sampled-scenes) devuelve todos los nodos de un documento de movimiento en cualquier instante, sin vista, reloj ni fotograma de animación. Úsalo para exportar vídeo, mover el cursor de un editor, generar miniaturas, reproducir al revés o renderizar en el servidor. Funciona en la Web, NativeScript, Node y workers.

La Beta de SwiftUI lee el mismo documento con `JoltScene` y dibuja un fotograma con `.joltFrame(_:)`, también dentro de `ImageRenderer`.

Las APIs existentes no cambian, y las apps que no importan la nueva entrada conservan el tamaño de su bundle.

## 0.1.1 — Más movimiento en SwiftUI {#v0-1-1}

22 de diciembre de 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.1)

Los paquetes npm no tienen cambios de API. La [Beta de SwiftUI](./swiftui-dynamics) suma liberaciones que siguen la velocidad del dedo, gravedad, retrasos, `popOut` y nueve presets de atención, física de círculos, pellizco y rotación en los grafos de interacción, reordenación horizontal y en cuadrícula, y un reloj que pide hasta 120 Hz.

El arrastre sigue al dedo en diseños de derecha a izquierda, y soltar después de una pausa ya no lanza la vista. `JoltDragModel` y `JoltReorderModel` ya no hacen fallar el compilador de Xcode 16.4 en el inicializador de una propiedad.

Al actualizar el paquete Swift, revisa dos puntos. `.snap` ahora usa la velocidad al soltar, así que un lanzamiento puede pasar la parada más cercana. Un switch con todos los casos de `JoltTransition.Kind` necesita `gravity` y `segments`.

## 0.1.0 — Primera versión estable {#stable-010}

17 de diciembre de 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0)

Jolt 0.1.0 inicia la serie estable para Web y NativeScript. Los parches de 0.1.x conservan las API públicas y documentan las retiradas previstas. Los cambios incompatibles requieren una nueva versión menor y una guía de migración. SwiftUI, NitroUI y las entradas Beta conservan sus niveles de madurez.

Todas las [entradas de panel](./web-native-scrolling#entries) pueden ejecutarse en el núcleo web. Las animaciones en grupo comparten curvas idénticas. Al retirar un elemento, se liberan la reproducción, la observación de geometría y los vínculos. El [compilador](./compile) reutiliza planes estáticos, admite solicitudes hápticas inmediatas con animaciones compatibles e identifica llamadas dinámicas. Usa [inspect](./web-interactions#inspect) para obtener un recuento puntual.

Respecto a RC.30, el paquete npm pasó de 2.475.497 a 1.529.007 bytes. La entrada del panel con selección automática bajó de 57.197 a 32.852 bytes en gzip. Una animación dinámica aislada aumentó 643 bytes en gzip con la nueva lógica de limpieza. [Mediciones](https://github.com/rafaelaugustos/jolt/blob/v0.1.0/benchmarks/results/2026-12-17-stability.md)

Conserva las importaciones de RC.30. Fija la misma versión de los paquetes npm, recompila las apps nativas y usa el paquete Swift correspondiente. El archivo npm omite los mapas de código y las fuentes TypeScript de Web y del compilador. Conserva las declaraciones públicas y las fuentes de NativeScript. Para depurar las fuentes, compila la etiqueta correspondiente con los mapas activados.

[Instalación](./install) · [Límites por plataforma](./not-there-yet#current-limits) · [Laboratorio de rendimiento web](./performance-lab)

## 0.1.0-rc.30 — Interacciones web más ligeras y cierre del panel en dos pasos {#rc-30}

El núcleo web ejecuta [el arrastre, el pellizco y el zoom opcional con la rueda](./web-gestures#contacts) y [las solicitudes individuales de vibración](./web-parity#haptics). Vite y webpack pueden [compilar grafos de interacción estáticos](./compile#compiled-graphs). Los grafos dinámicos se siguen creando en tiempo de ejecución.

Con [`dragDismiss: 'lowest'`](./bottom-sheet#drag-dismiss) en la Web o en NativeScript, solo un nuevo arrastre desde la altura medida más baja puede cerrar el panel por gesto. El valor predeterminado sigue siendo `'any'`. Vuelve a compilar las aplicaciones nativas para usar los [cambios en los indicadores de carga de Android](./loaders#busy-thread). La prueba con el hilo ocupado se realizó en un emulador.

## 0.1.0-rc.29 — Arrastre en un eje en el núcleo Web {#rc-29}

Vincula una tarjeta y sus acciones al mismo valor. `dragValue` sigue el puntero en un eje y ajusta la posición con un resorte al soltar. El gesto continúa si otra función carga el motor. Usa `drag` para dos ejes o inercia.

[Gestos en la Web](./web-gestures#drag) · [Playground](./web-playground)

## 0.1.0-rc.28 — Grafos controlados y paquetes Web más pequeños {#rc-28}

Controla los destinos de los resortes desde la aplicación y recibe eventos al soltar y al llegar al reposo. La respuesta a la pulsación, los valores y la animación ligada al desplazamiento usan el núcleo Web. Vite y webpack compilan más integraciones, secuencias y líneas de tiempo de desplazamiento. En iOS, el arrastre mide la distancia desde el primer contacto. En la Web, los grafos de interacción ahora miden los arrastres cortos desde el contacto inicial para que la velocidad al soltar conserve la dirección del gesto.

[Grafos de interacción](./interaction-graphs) · [Movimiento compilado](./compile) · [Desplazamiento Web](./web-native-scrolling)

## 0.1.0-rc.27 — Sheets en WebKit {#rc-27}

Un sheet sobre el desplazamiento nativo se mantiene estable en WebKit: el contenido que se encoge ya no provoca un error de bucle del ResizeObserver, soltar justo después de cambiar el tamaño de la ventana ya no se interpreta como un lanzamiento que descarta el sheet, y una fila revelada al abrirse el sheet sigue a la vista. En WebKit, pulsar la superficie de arrastre de un grafo de interacción ya no inicia un arrastre nativo después de que un arrastre anterior dejara texto seleccionado. Lo encontraron las pruebas de navegador de Mavis UI en WebKit.

[Desplazamiento nativo](./web-native-scrolling#sheet)

## 0.1.0-rc.26 — Soltar un sheet después de un cambio de tamaño {#rc-26}

Un sheet sobre el desplazamiento nativo se mide antes de que se suelte un arrastre con el ratón, así que cambiar el tamaño de la ventana justo antes de soltar ya no lo deja casi cerrado. Lo encontró la prueba del sheet a pantalla completa de Mavis UI en Chromium para Linux; 0.1.0-rc.24 y 0.1.0-rc.25 se comportan igual.

[Desplazamiento nativo](./web-native-scrolling#sheet)

## 0.1.0-rc.25 — Correcciones de sheets {#rc-25}

Corrige dos problemas de los sheets web de 0.1.0-rc.24. Un sheet sobre el desplazamiento nativo vuelve a dar a su panel la altura de su parada más alta, así que el contenido limitado por el panel con `max-height: 100%` se desplaza dentro de él; cuando ese contenido crece, llama a `remeasure()` para agrandar una parada `'content'`. Un sheet con gestos de puntero creado en un host oculto, como un `<dialog>` cerrado, se conserva durante los cambios del documento y entra con movimiento cuando el host aparece.

[Desplazamiento nativo](./web-native-scrolling#sheet) · [Sheets web](./web-platforms)

## 0.1.0-rc.24 — Movimiento compilado y scroll nativo {#rc-24}

El movimiento estático puede compilarse durante el build de la app. Los plugins de Vite y webpack convierten las directivas `v-motion` en CSS y las llamadas estáticas a `animate()` en un ejecutor de 2,5 KB, así que una landing page reproduce sus entradas antes de que llegue su JavaScript; en NativeScript, los presets estáticos se publican como tablas de curva y no se muestrea nada al arrancar. El código de las funciones Web ahora se divide por capacidad, así que una página solo empaqueta lo que llama: el chunk de Jolt en una página de guía bajó de 83,6 a 50,7 KB gzip.

Los sheets, carruseles y filas con deslizar para descartar en la Web pueden moverse con el scroll del propio navegador y siguen moviéndose con el hilo principal bloqueado en Chromium y Safari. Los grafos de interacción describen arrastres, pulsaciones, sheets y deslizamientos como datos y los ejecutan en iOS, Android y la Web sin JavaScript en cada fotograma. Los arrastres pueden seguir la predicción táctil de la plataforma, y las animaciones de NativeScript pueden pedir la frecuencia de fotogramas que necesita su movimiento; ambas opciones son opcionales.

Todo lo nuevo es opcional: los sheets conservan los gestos de puntero salvo que pasen `execution: 'auto'`. Las mediciones con el hilo ocupado y de retraso vienen de Chromium, WebKit, un emulador Android y un simulador iOS; la predicción táctil y la frecuencia de fotogramas aún no se han medido en un Android físico.

[Movimiento compilado](./compile) · [Scroll nativo](./web-native-scrolling) · [Grafos de interacción](./interaction-graphs) · [Predicción táctil](./drag#prediction) · [Frecuencia de fotogramas](./configure#frame-rate)

## 0.1.0-rc.23 — Runtimes más pequeños {#rc-23}

Una llamada a `animate()` en la Web ocupa 9,8 KB gzip en lugar de 134 KB, y una llamada nativa ocupa 18,5 KB en iOS y 17,2 KB en Android en lugar de 38,9 KB. `createWebRuntime()` ahora reproduce el movimiento en un núcleo pequeño, a través del motor de animación del navegador, y cada una de las demás capacidades pasa a ser una función en su propia entrada. La primera entrada que usa la página trae el motor completo, y los elementos que ya se mueven continúan desde donde están. En NativeScript, cada build conserva solo el driver de su plataforma.

Un stagger de 200 filas empieza en 40 ms en un iPhone 17 Pro y en 44 ms en un POCO M3 Pro, frente a 77 y 113 ms en la RC.22. Las filas que comparten una trayectoria comparten una curva muestreada y un objeto de curva nativo. El tamaño del paquete y el trabajo que se entrega al código nativo se comprueban en CI.

Esta versión rompe el código que llama a métodos de capacidades en el runtime Web, `runtime.sequence()` o `runtime.timeline()`, o que usa capas, trayectorias, la opción `haptic` o decoraciones en NativeScript sin `fullEngine()`. Los tiempos en los teléfonos se midieron en dispositivos físicos. El resto se ejecutó en CI, en simuladores, emuladores y en Chromium, Firefox y WebKit.

[Núcleo Web y motor completo](./web-runtime#full-engine) · [Actualizar el runtime Web](./web-runtime#upgrading) · [Núcleo nativo y motor completo](./install#full-engine)

## 0.1.0-rc.22 — Pantallas SwiftUI y listas virtualizadas {#rc-22}

SwiftUI incorpora reproducción infinita, escala de tiempo por animación, respuesta háptica, inclinación del dispositivo y un compositor que sigue al teclado en iOS. La cabecera puede actualizar la lista y una transición compartida devuelve el detalle a su fila de origen. El zoom de fotos, las áreas de toque redondeadas, los efectos Metal, los vuelos de cámara de MapKit y las propiedades de SceneKit funcionan en iOS y macOS.

Un arrastre lleva la primera de 1.000 filas hasta la última posición en una lista de carga diferida de SwiftUI o en una lista virtualizada de la Web. Los degradados Web pueden girar de forma continua y las filas que salen conservan los controles estáticos, SVG en línea y texto generado. AppKit y Windows XAML pausan la repetición cuando la vista sale de la ventana.

El mantenedor verificó la inclinación en un iPhone físico y la pinza, la rotación y el zoom de fotos en el trackpad de un Mac. Las pruebas del iPhone y de la foto en el Mac se aceptaron sin grabación. Las guías identifican las grabaciones del simulador, del trackpad físico y del navegador.

[Zoom de fotos en SwiftUI](./photo-zoom#swiftui-photo) · [Reordenación virtual en la Web](./reorder#web-virtual-reorder) · [Reproducción de escritorio](./native-properties#desktop-detachment)

## 0.1.0-rc.21 — Regiones de escritorio y animaciones de AppKit {#rc-21}

En AppKit y Windows, los controles pueden entrar en secuencia, animar cambios de disposición y responder al desplazamiento o al puntero. Ambas plataformas admiten bucles continuos.

En macOS, las vistas pueden seguir un muelle, interrumpir una salida y responder a pulsaciones y gestos del trackpad. La reordenación admite teclado y acciones de accesibilidad. AppKit también incorpora líneas de tiempo con búsqueda, elementos compartidos, paneles y navegación dentro de la ventana, efectos de texto e imagen, respuesta háptica con Force Touch y propiedades de MapKit y SceneKit. Al ocultar la ventana se detienen las animaciones y al volver se conservan las pausas manuales.

[Regiones de escritorio](./native-properties#desktop-regions) · [Grabaciones de AppKit](./native-properties#appkit-values-presence) · [Versión](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.21)

## 0.1.0-rc.20 — Causas en la hoja, rechazo del retroceso, orden de llegada en el viewport Web y poses instantáneas en escritorio {#rc-20}

La RC.20 indica a los callbacks de la hoja inferior por qué se movió la hoja. `onChange(point, cause)` y `onDismiss(cause)` reciben `'drag'`, `'backdrop'`, `'back'`, `'accessibility'` o `'program'` en NativeScript y en la Web, y el `JoltSheetModel` de SwiftUI informa los mismos casos con `JoltSheetCause`. En Android, `onBack` puede devolver `false` para mantener la hoja abierta, y un retroceso predictivo rechazado devuelve el panel a su posición con el spring. El `viewportEnter()` de la Web ahora escalona solo los objetivos que llegan juntos, como NativeScript, así que una tarjeta que entra sola ya no espera su turno en la lista. En los owners de AppKit y Windows, una animación que sigue, en el mismo turno, a un cambio sin reproducción (`reducedMotion: true` o `duration` 0) parte del valor colocado. Antes, AppKit leía el inicio de la presentation layer, que conserva el valor anterior hasta que Core Animation confirma la transacción; el workflow de Windows ejecuta el mismo par.

[Causas de los cambios](./bottom-sheet#change-cause) · [Hoja en la Web](./web-platforms#sheet) · [Hoja en SwiftUI](./swiftui-geometry) · [Entradas en el viewport](./lists#viewport-enter) · [Viewport en la Web](./web-lifecycle#viewport) · [Poses instantáneas en escritorio](./native-properties#desktop-springs) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.20)

## 0.1.0-rc.19 — Reveal en Android, vista previa del retroceso en la hoja, repeticiones sin fin en la Web y springs en escritorio {#rc-19}

La RC.19 cierra doce diferencias encontradas al comparar cada guía con el código. Android ejecuta `reveal()` y `conceal()`, y la hoja inferior sigue el gesto de retroceso de Android antes de confirmarlo. El entry de NativeScript gana `haptic()` invocable, `viewportEnter` para vistas dentro de un `ScrollView`, handles de efecto que se pueden pausar y los métodos de controlador que la Web ya tenía. El `animate()` de la Web acepta `repeat: Infinity`, y los owners de AppKit y Windows reproducen springs, propiedades agrupadas y delays. Shimmer y los indicadores de carga dibujan en Android, y los owners de escritorio escalan y giran alrededor del centro o de un `origin` elegido. El anillo de pull-to-refresh se puede recolorear o sustituir, el texto de accesibilidad integrado de la hoja Web y de los componentes SwiftUI se puede traducir, y el build de la documentación comprueba los entries y las versiones que citan las guías. El runtime Web y su adapter Vue dejan de estar marcados como experimentales; los adaptadores React DOM, Angular, Svelte y Solid y las herramientas de inspección y replay siguen en Beta.

[Reveal en Android](./reveal#android) · [Vista previa del retroceso](./bottom-sheet#android-predictive-back) · [Indicador de refresh](./scroll-header#refresh-indicator) · [Entradas en el viewport](./lists#viewport-enter) · [Repeticiones sin fin](./web-runtime#endless-repeats) · [Springs en escritorio](./native-properties#desktop-springs) · [Shimmer en Android](./shimmer) · [Indicadores de carga en Android](./loaders) · [Pivote en escritorio](./native-properties#desktop-origin) · [Texto de accesibilidad](./accessibility-text) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.19)

## 0.1.0-rc.18.4 — Arrastrar una tarjeta desde su posición visible {#rc-18-4}

La RC.18.4 corrige un salto en WebKit al empezar a arrastrar una tarjeta mientras Jolt desplaza su columna. Cuando el mismo runtime Web anima solo la posición, el arrastre comienza en el punto donde se pulsó la tarjeta. En el Kanban del catálogo de Mavis, la tarjeta permanece bajo el puntero inmóvil hasta el siguiente fotograma y luego se suelta en la columna elegida.

[Demostración de Kanban en WebKit](./interaction-depth#moving-column-drag) · [Pruebas con Mavis](https://github.com/rafaelaugustos/jolt/tree/v0.1.0-rc.18.4/benchmarks/mavis-consumer) · [Versión](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.4)

## 0.1.0-rc.18.3 — Soltar el panel y arrastrar una tarjeta desde una columna en movimiento {#rc-18-3}

En la Web, el panel inferior vuelve al punto de ajuste elegido cuando el usuario levanta el dedo sin arrastrar, incluso si una foto recibe un doble toque. También se puede arrastrar una tarjeta desde su posición visible mientras una animación de Jolt desplaza la columna. Las demás columnas siguen moviéndose y los destinos de arrastre usan sus límites actuales. Antes de la publicación, el catálogo de una revisión fija de Mavis prueba los mismos archivos npm en Chromium, Firefox, WebKit, el simulador de iOS y el emulador de Android.

[Panel inferior](./web-platforms#sheet) · [Arrastrar desde una columna en movimiento](./interaction-depth#moving-column-drag) · [Pruebas con Mavis](https://github.com/rafaelaugustos/jolt/tree/v0.1.0-rc.18.3/benchmarks/mavis-consumer) · [Versión](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.3)

## 0.1.0-rc.18.2 — Continuidad de dibujo, layout, arrastre y reproducción {#rc-18-2}

RC.18.2 combina la retención de dibujos en KeepAlive con correcciones de layout, gestos y reproducción de sensores. `drawBatch` Web admite `unload: 'pause'`; la recarga nativa conserva la pausa y redibuja los renderizadores Android. El layout con `size: false` mantiene los bordes superior e inicial en LTR/RTL. Los arrastres Web interrumpidos por block vuelven al reposo inmediatamente y `dragFromPress` permite deslizar tarjetas interactivas sin clic. `replaySensor` nativo obtiene el handle Web, con reloj manual, parada individual y procedencia de muestras retenidas.

[Retención de dibujos](./portable-foundations#drawing-retention) · [Bordes del layout](./layout#leading-edge-resizing) · [Arrastre sobre botones](./motion-contracts#pressable-drag-surfaces) · [Controles de reproducción](./device-sensors#portable-replay-controls) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.2)

## 0.1.0-rc.18.1 — Destrucción del visor de fotos Web {#rc-18-1}

RC.18.1 corrige la destrucción síncrona de `zoomable` Web desde `onSettled`, incluso con reset inmediato y movimiento reducido con backdrop/chrome conectados. El visor puede cerrarse directamente en el callback y abrirse de nuevo con un controlador nuevo.

[Demostración en el navegador](./web-gestures#zoom) · [#537](https://github.com/rafaelaugustos/jolt/issues/537) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.1)

## 0.1.0-rc.18 — Animación de escritorio, transferencias entre listas y correcciones móviles {#rc-18}

RC.18 añade animaciones finitas en AppKit y Windows, diseños de colecciones medidos, transferencias controladas y desplazamiento en el borde del destino. En el iPad, el editor sigue al teclado acoplado y vuelve a la base cuando flota. En Android, el encabezado conserva la posición de la tarjeta al insertar justo después de un desplazamiento programático.

[AppKit / Windows](./native-properties) · [CollectionView / SwiftUI](./collections-scroll) · [#533](https://github.com/rafaelaugustos/jolt/issues/533) · [#534](https://github.com/rafaelaugustos/jolt/issues/534)

## 0.1.0-rc.17: Foco de lectores nativos e instalación con frameworks {#rc-17}

RC.17 publica las [correcciones de foco por clave en listas nativas](./values-scroll-lists#native-reader-acceptance) del [PR #518](https://github.com/rafaelaugustos/jolt/pull/518) y la [instalación imperativa con Solid 2 y Svelte Native 4](./install#framework-versions) del [PR #520](https://github.com/rafaelaugustos/jolt/pull/520). Instale core/plugin nativo npm en la misma versión `0.1.0-rc.17` y recompile apps NativeScript; Swift Package Manager usa `v0.1.0-rc.17` de [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift). Los bindings Solid siguen en Solid 1; Web y SwiftUI siguen siendo experimentales.

La navegación con VoiceOver y TalkBack reales cubre salidas y actualizaciones por clave de Core ListView/CollectionView, interrupción, foco externo, movimiento reducido y descarte. El mantenedor aprobó aceptación emulada para #385, #415 y #494; la precisión de sensores, los tiempos de frames y el rendimiento en dispositivos físicos siguen sin validar. La aceptación de punteros físicos (#492) sigue separada. [Evidencia y límites](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

<Clip name="collection-focus-voiceover-ios" caption="Simulador iOS 27: interacción real con VoiceOver conserva el foco por clave de CollectionView durante reciclaje, interrupción y limpieza. Grabación sin audio; el informe contiene las aserciones de voz. Sin afirmación de rendimiento físico." />

<Clip name="list-focus-talkback-android" caption="Emulador Android API 36: interacción real con TalkBack cubre foco por clave de Core ListView, actualizaciones interrumpidas, foco externo y descarte. Grabación sin audio; el informe contiene la evidencia de navegación." />

## 0.1.0-rc.16: Continuidad de gestos, colecciones y scroll {#rc-16}

RC.16 reúne [coordinación de gestos, continuidad de velocidad y nuevas funciones SwiftUI](./motion-contracts) con [cambios/reordenación de CollectionView, reordenación horizontal/RTL y transferencia continua de scroll](./collections-scroll), de los [PR #509](https://github.com/rafaelaugustos/jolt/pull/509) y [#514](https://github.com/rafaelaugustos/jolt/pull/514). Instale core/plugin nativo npm en la misma versión `0.1.0-rc.16` y recompile apps NativeScript; use `v0.1.0-rc.16` de [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) para Swift Package Manager. Las nuevas capacidades, Web y SwiftUI siguen siendo experimentales.

Siguen pendientes las mediciones de asignaciones/tiempo por frame en Android físico (#494), los accesorios de puntero físicos (#492) y la navegación/foco completos con VoiceOver/TalkBack nativos (#498/#499). RC.16 completa la matriz documentada horizontal/RTL/bounce/CollectionView y los tiempos solo del productor de #495; esas mediciones excluyen la evaluación posterior del grafo y el renderizado. Cambios/reordenación de CollectionView admiten una columna vertical. Secciones, grids y movimientos entre listas quedan fuera de los adaptadores; la virtualización Web pertenece a la aplicación. La evidencia de simulador/emulador no demuestra rendimiento físico ni menor CPU/PSS.

<Clip name="collection-motion-ios" caption="NativeScript en el simulador iOS: cambios por clave de CollectionView, conservación del ancla y reordenación entre filas recicladas. Interacción a velocidad original; sin afirmación de rendimiento en dispositivo físico." />

<Clip name="horizontal-reorder-web" caption="Chromium en macOS: reordenación horizontal RTL, scroll en los bordes y cancelación tras cambiar las filas realizadas. La virtualización Web sigue bajo responsabilidad de la aplicación." />

## 0.1.0-rc.15: Valores combinados, scroll y listas por clave {#rc-15}

RC.15 incorpora [valores de movimiento combinados, bindings de scroll nativo, salidas de layout, listas por clave y encabezados SwiftUI](./values-scroll-lists), del [PR #506](https://github.com/rafaelaugustos/jolt/pull/506). La documentación organiza sus 109 enlaces en 16 temas. Instale core/plugin nativo en la misma versión y recompile apps NativeScript; use `v0.1.0-rc.15` de [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) para Swift Package Manager. Las nuevas capacidades, Web y SwiftUI siguen siendo experimentales.

Siguen pendientes las mediciones de asignaciones/tiempo por frame en Android físico (#494), la matriz completa de scroll horizontal/RTL/bounce/CollectionView de terceros y el coste comparable por evento (#495), y la navegación y el foco completos con VoiceOver/TalkBack nativos (#498/#499). Esas issues permanecen abiertas. Las transiciones de Core ListView requieren filas planas de altura fija; transiciones de CollectionView, secciones, grids y movimientos entre listas quedan fuera de este primer adaptador. La evidencia de simulador/emulador no demuestra menor CPU/PSS del app ni superioridad sobre Reanimated.

## 0.1.0-rc.14: Drop ordenado y paridad de SwiftUI {#rc-14}

RC.14 incorpora [asas de arrastre, posición durante el movimiento, destinos con padding y reanclaje](./interaction-depth) en Web, NativeScript y SwiftUI, y lleva a SwiftUI [rotación 3D y sombras](./swiftui-motion), [shimmer, loaders, reveal, degradados y blur](./swiftui-advanced), [entrada de texto y números rodantes](./swiftui-text) y [actividad por ventana en macOS](./swiftui), del PR #488. El PR #491 corrige un set inmediato que sustituye un path en Android (#479) y cierra los huecos de [puntero](./portable-foundations) y de grupos SwiftUI de #412/#413. Web y SwiftUI siguen siendo experimentales. Instale versiones npm coincidentes y recompile apps NativeScript; use la etiqueta `v0.1.0-rc.14` de [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) para Swift Package Manager. Las guías en cuatro idiomas incluyen grabaciones nativas/Web revisadas. Los accesorios de puntero físicos siguen sin verificar (#492): la evidencia de puntero usa simulador, emulador y entrada inyectada.

[0.1.0-rc.14](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.14)

## 0.1.0-rc.13: SwiftUI y ciclo de vida de frameworks Web {#rc-13}

RC.13 incorpora [SwiftUI independiente para iOS 17+/macOS 14+](./swiftui), [adaptadores Web React/Angular/Svelte/Solid](./web-frameworks), [inspección y replay portátiles](./portable-tools) y [paneles, reorder medido y curvas Bézier tipadas](./swiftui-geometry), del PR #436 (39 tareas). Web y SwiftUI siguen siendo experimentales. Instale versiones npm coincidentes y recompile apps NativeScript; use la etiqueta `v0.1.0-rc.13` para Swift Package Manager. Las guías en cuatro idiomas incluyen grabaciones nativas/Web revisadas. Sensores físicos, coste del inspector y comparaciones generales de rendimiento siguen separados.

[0.1.0-rc.13](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.13)

## 0.1.0-rc.12.1: Composición portable y preferencias {#release-candidate}

RC.12.1 añade [recursos Web retenidos y ownership de shapes en Vue, coordinación de comportamientos, texto con degradado, rigs 2D, helpers compartidos y observación de la preferencia efectiva de movimiento reducido](./portable-composition). Los adaptadores de vectores del navegador comparten adquisición y unidades compatibles con el nativo; el campo magnético informa explícitamente que no está disponible. Instala paquetes de la misma versión y recompila las apps nativas. Las APIs Web siguen experimentales.

La entrega y precisión de sensores en un navegador físico siguen pendientes en #385. La validación usa simuladores/emuladores y lecturas inyectadas, identificadas como tales. La publicación no demuestra nuevas mejoras de rendimiento ni reproducción durante bloqueos de JavaScript.

<Clip :autoplay="false" name="composition-behaviors-ios" caption="Simulador iOS 26.2, interfaz en inglés: grabaciones revisadas de interrupción, prioridades y regreso al reposo en nativo y navegador. Interacción real con XCTest/Playwright; no representa un dispositivo físico." />

<Clip :autoplay="false" name="composition-behaviors-web" caption="Chromium en macOS, interfaz en inglés: grabaciones revisadas de interrupción, prioridades y regreso al reposo en nativo y navegador. Interacción real con XCTest/Playwright; no representa un dispositivo físico." />

## 0.1.0-rc.12: Interacción, dibujo y profundidad portables {#rc-12}

RC.12 añade [presencia del puntero, propiedades coordinadas, actividad del renderer y dibujo acotado](./portable-foundations), además de [drop targets, audio/cues opcionales, inspección/replay y paths, rotación 3D y sombras Web](./interaction-depth). Recompila las apps nativas con paquetes de la misma versión. Las entradas Web siguen experimentales.

La validación con un accesorio físico de puntero, el modo silencioso del iPhone y nuevas mediciones de inspector/rendimiento en un Android más reciente siguen pendientes. El teléfono antiguo solo aporta evidencia de compatibilidad. Latencia/PSS (#405, #406) siguen como deuda técnica; publicar no demuestra superioridad de rendimiento ni reproducción durante bloqueos de JavaScript.

<Clip :autoplay="false" name="portable-groups-ios" caption="Simulador iOS 26.2, interfaz en inglés: propiedades nativas y uniforms SceneKit coordinados, pausa/reanudación, sustitución y remontaje. Grabación revisada reutilizada; no mide rendimiento de un dispositivo físico." />

<Clip :autoplay="false" name="interaction-drop-android" caption="ASUS ZenFone 3 físico, Android 8, interfaz en inglés: arrastre real con rechazo y aceptación, seguido de remontaje del scope. Grabación revisada de compatibilidad reutilizada." />

<Clip :autoplay="false" name="interaction-tools-web" caption="Chromium, interfaz en inglés: edición de animación de la aplicación y dos replays de una traza numérica, verificando el destino y cero recursos restantes. Interacción real; sin captura de entradas del sistema." />

## 0.1.0-rc.11.1: Ciclo de vida y composición nativa {#rc-11-1}

RC.11.1 añade [recursos retenidos y dibujos con ciclo de vida Vue, prioridades de comportamientos, partes 2D articuladas, texto con degradado y eventos con nombre en timelines](./native-composition). Las APIs nativas incluyen interrupción, movimiento reducido y controles de ciclo de vida para los usos documentados.

[Instala RC.11.1](./install), conserva el paquete nativo opcional en la misma versión y recompila las apps. Las investigaciones de latencia y memoria siguen como deuda técnica (#405, #406); esta versión no afirma nuevas mejoras de rendimiento ni reproducción durante bloqueos del JavaScript de la aplicación.

<Clip name="native-text-android" caption="ASUS ZenFone 3 físico, Android 8, interfaz en inglés: taps nativos reales muestran letras con degradado, luz en movimiento, reemplazo de texto, pausa/reanudación y movimiento reducido. Velocidad original; no es una medición de rendimiento." />

## 0.1.0-rc.11: ajustes Web y reproducción nativa {#rc-11}

RC.11 ajusta el [teclado móvil](./web-platforms), los [rangos de scroll relativos al elemento](./web-support) y los diagnósticos de conflictos entre superficies. Añade adapters nativos opcionales, [sensores](./device-sensors), [shaders controlados por resortes/scroll, máscaras líquidas y vídeo local sin audio en iOS](./image-effects). La [reproducción Android](./android-performance) conserva menos datos al finalizar; el exportador de auditoría procesa informes en un worker. El [estudio en dispositivo físico](./performance-study) documenta CPU, memoria y presentación sin cambiar la configuración predeterminada.

Las APIs Web siguen experimentales. El sitio ya usa el runtime Web para la escultura, el movimiento con scroll y el playground; los cambios de shaders/vídeo nativos no se aplican automáticamente al DOM. [Instala RC.11](./install), conserva el paquete nativo opcional en la misma versión y recompila las apps nativas. [Changelog de la versión](https://github.com/rafaelaugustos/jolt/blob/v0.1.0-rc.11/CHANGELOG.md).

<Clip name="shader-inputs-liquid-mask-ios" caption="Simulador iPhone 17 Pro, iOS 26.2, interfaz en inglés. Taps y scroll reales mediante XCTest muestran entradas nativas, fusión/separación, transparencia, resize y descarte. Velocidad original; no es un dispositivo físico." />
<Clip name="web-element-range-chromium" caption="Chromium de escritorio, interfaz en inglés. Rueda y clics reales muestran entrada/salida de la sección, inserción encima, resize, diagnóstico de geometría y recuperación. Grabación del navegador a velocidad original; no mide rendimiento nativo ni de un dispositivo físico." />

## 0.1.0-rc.10: efectos Web, sensores y retorno completo de la galería {#rc-10}

RC.10 añade [degradados, carga y texto](./web-effects), [partículas, blur, formas y efectos de imagen](./web-surfaces), [teclado, paneles, navegación, física e iconos](./web-platforms) y [gravedad, haptics, sensores, glass y retorno a miniaturas por clave](./web-parity). Las aplicaciones nativas ganan [headers de Core ScrollView](./scroll-header#retained-scrollview) y [reordenación de filas montadas](./reorder#retained-rows).

Las APIs Web siguen experimentales. [Instala RC.10](./install), conserva los adapters nativos opcionales en la misma versión y recompila las aplicaciones nativas. [Notas](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.10). La adopción en Mavis sigue separada.

## 0.1.0-rc.8: orquestación y ciclo de vida Web {#rc-8}

RC.8 añade [reproducción de valores, decay, progreso, secuencias, timelines, estados y trazado SVG](/es/guide/web-orchestration), además de [montaje Vue/Nuxt, entradas por identidad y scroll horizontal](/es/guide/web-collections). Los [estados nativos](/es/guide/motion-controllers#paused-replacement) ahora reanudan la vista sustituta tras retirar la anterior durante la pausa.

Las APIs Web siguen experimentales, con límites documentados de coordenadas/captura; Mavis se integra por separado. [Instala RC.8](/es/guide/install), conserva el paquete nativo opcional en la misma versión y reconstruye las apps nativas. Consulta las [notas](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.8) y la [aceptación pendiente](/es/guide/not-there-yet).

## 0.1.0-rc.7: layout e interacciones completas Web {#rc-7}

RC.7 añade [colores, bordes, tamaño intrínseco, FLIP y escenas con seek](/es/guide/web-visual), [ámbitos, puntero/viewport y configuración continua Vue](/es/guide/web-lifecycle), además de [geometría de overlays, elementos compartidos, recetas y diagnóstico](/es/guide/web-interactions). El [showcase](/es/guide/showcase) presenta ejemplos nativos y envíos de la comunidad.

Las APIs Web siguen experimentales, con límites documentados de coordenadas/captura; Mavis se integra por separado. [Instala RC.7](/es/guide/install), conserva el paquete nativo opcional en la misma versión y reconstruye las apps nativas. Consulta las [notas](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.7) y la [aceptación pendiente](/es/guide/not-there-yet).

## 0.1.0-rc.6: interacción Web y movimiento nativo {#rc-6}

RC.6 añade [valores, springs continuas y drag/snap Web](/es/guide/web-dynamic), además de [mapeos, geometría y scroll](/es/guide/web-support). En native entrega [color/radio con springs](/es/guide/live-springs), [escenas con seek](/es/guide/sequences), [tamaño Flexbox](/es/guide/size) y [springs entre cuerpos](/es/guide/physics-attachments).

Las APIs Web siguen experimentales; Mavis se integra por separado. [Instala RC.6](/es/guide/install), reconstruye las apps nativas y consulta las [notas](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.6) y la [aceptación pendiente](/es/guide/not-there-yet).

## 0.1.0-rc.4: composición nativa, reanudación y hojas {#rc-4}

RC.4 reproduce [capas infinitas sin período común](/es/guide/layers) en compositores nativos en lugar de reconstruir ventanas de cuatro segundos, así que las composiciones de 64 vistas pasan de cientos de milisegundos por frontera a ninguno en los teléfonos medidos. Reanuda [formas, gradientes y blur de Android](/es/guide/shapes) desde el tiempo en que estaban en pausa, coloca la [hoja inferior](/es/guide/bottom-sheet) según los insets del área segura del host y ofrece solo las acciones del identificador que un stop puede ejecutar.

La [vista previa](/es/guide/demo) tiene **74 ejemplos en cuatro idiomas**. [Instala RC.4](/es/guide/install) y reconstruye la aplicación nativa. Consulta las [notas de la versión](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.4) y la [aceptación pendiente en dispositivos físicos](/es/guide/not-there-yet) antes de la versión estable.

## 0.1.0-rc.3: modales, formas y objetivos {#_0-1-0-rc-3-modals-shapes-and-targets}

RC.3 añade [modales interactivos en iOS](/es/guide/interactive-navigation), construye [keyframes numéricos de Android en una sola llamada nativa](/es/guide/motion-values), permite [crear formas antes de que la vista se cargue](/es/guide/shapes) y acepta [refs de componente como objetivos](/es/guide/vue). Ajusta la [galería](/es/guide/gallery) y las [cabeceras de scroll](/es/guide/scroll-header) al texto grande del sistema y completa las auditorías físicas de [sensores](/es/guide/device-sensors) y de [bindings/capas](/es/guide/motion-values).

La [vista previa](/es/guide/demo) tiene **74 ejemplos en cuatro idiomas**. [Instala RC.3](/es/guide/install) y reconstruye la aplicación nativa. Consulta las [notas de la versión](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.3) y la [aceptación pendiente en dispositivos físicos](/es/guide/not-there-yet) antes de la versión estable.

## 0.1.0-rc.2: correcciones del ciclo de vida y la composición {#_0-1-0-rc-2-lifecycle-and-composition-fixes}

RC.2 corrige [las anclas de scroll durante cambios de tamaño y recarga](/es/guide/scroll-header), [los gestos de retorno en iOS tras pasar a segundo plano](/es/guide/interactive-navigation), [la liberación de press en capas](/es/guide/press#layered-press) y [la sincronización de la composición nativa](/es/guide/layers). Incluye [arrastre nativo con resorte en el puntero](/es/guide/physics-attachments) y [validación del ciclo de vida de la galería en Android](/es/guide/gallery#android-rotation-and-resume).

La [vista previa](/es/guide/demo) ya tiene **74 ejemplos en cuatro idiomas**. [Instala RC.2](/es/guide/install) y reconstruye la aplicación nativa. Consulta las [notas de la versión](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.2) y la [aceptación pendiente en dispositivos físicos](/es/guide/not-there-yet) antes de la versión estable.

## 0.1.0-rc.1: la primera versión candidata {#_0-1-0-rc-1-the-first-release-candidate}

El alcance de la característica 0.1.0 está congelado. Este candidato trae [navegación compartida](/es/guide/shared-navigation) y un [galería de fotos conectada](/es/guide/gallery), [iOS gestos hacia atrás](/es/guide/interactive-navigation) y [Android respaldo predictivo](/es/guide/predictive-back) nativos, [composición de desplazamiento](/es/guide/scroll-header), [sensores del dispositivo](/es/guide/device-sensors), [gravedad](/es/guide/gravity) y [física circular con archivos adjuntos](/es/guide/physics-attachments).

[Dibujo vectorial y transformación](/es/guide/shapes), [desenfoque animado](/es/guide/blur) y [Liquid Glass en iOS 26](/es/guide/glass) se unen a un [vista previa](/es/guide/demo) con **73 ejemplos en inglés, portugués, español y chino simplificado**. Reconstruya la aplicación nativa después de la actualización. [Instalar RC.1](/es/guide/install), lea [notas de la versión](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.1) o verifique [trabajo de aceptación restante antes del establo](/es/guide/not-there-yet). La fase RC se centra en correcciones, compatibilidad y validación en dispositivos físicos.

<div class="clips">
<Clip name="gallery-ios" caption="Simulador iOS, inglés: pinch/pan real, zoom interrumpido, descarte cancelado y regreso a la miniatura actual después de reordenar. Velocidad original." />
<Clip name="physics-attachments-android" caption="Emulador Android, inglés: arrastre/liberación real con ataduras, resortes, colisiones y puntos de ajuste nativos. Sincronización original; no es una medida del rendimiento del dispositivo físico." />
<Clip name="shapes-android" caption="Emulador Android, inglés: toques reales dibujan un trazo vectorial, transforman rutas compatibles, interrumpen y pausan la reproducción. Velocidad original." />
<Clip name="glass-ios" caption="Simulador iOS 26.2, inglés: superficies de vidrio nativo se fusionan y dividen, con cambios de material, interrupción, pausa/reanudación y reducción de movimiento. Grifos reales; velocidad original." />
</div>

## Anteriormente en beta.18 {#earlier-in-beta-18}

[Diseños compartidos](/es/guide/shared-layout) mueve elementos estables entre diseños dentro de una página. [Repetición de la interacción](/es/guide/interaction-replay) convierte resortes interrumpidos, arrastres cancelados y transferencias de desplazamiento a hoja en rastros de regresión. [Muestreo adaptativo](/es/guide/transitions) coloca fotogramas clave nativos donde la curva los necesita, mientras que [inspector de movimiento](/es/guide/motion-inspector) muestra propiedad y observaciones nativas, ajusta un resorte y copia TypeScript. Ese lanzamiento amplió la vista previa a 59 ejemplos en inglés y portugués. [Instalar la versión](/es/guide/install) o lea el [notas de la versión](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-beta.18).

<div class="clips">
<Clip name="shared-layout-ios" caption="Indicador de pestaña compartida, portada del álbum en expansión y reversión rápida. Entrada real del sistema operativo en un simulador iOS, en el momento original." />
<Clip name="scroll-handoff-replay-android" caption="Graba un traspaso de desplazamiento a hoja, reprodúcelo y detecta un punto de control intencionalmente incorrecto. Interacción real ADB en un emulador Android; La repetición del contacto retenido no es una prueba del reconocedor del sistema operativo." />
<Clip name="curve-sampling-ios" caption="Curvas adaptativas y de tasa fija mediante reproducción nativa en un simulador iOS. El rápido resorte es deliberadamente cuatro veces más lento; los números describen el error de la curva, no FPS." />
<Clip name="motion-inspector-android" caption="Inspeccione la propiedad, afine y sostenga un resorte, luego copie su TypeScript. Entrada real del emulador Android; Las observaciones de la vista nativa no miden la presentación de la GPU ni el dispositivo físico FPS." />
</div>

## Hoja inferior, listas y SceneKit {#bottom-sheet-lists-and-scenekit}

[Sábana bajera](/es/guide/bottom-sheet) coordina el arrastre, el desplazamiento y el teclado; [reordenamiento de lista](/es/guide/reorder) mueve elementos a través de celdas recicladas con desplazamiento de borde nativo. En iOS, [entorno y sombreadores](/es/guide/scene-shaders) recibe intensidad y uniformes escritos a través de reproducción nativa. La vista previa también admite apariencia clara/oscura/del sistema.

<div class="clips">
<Clip name="bottom-sheet-ios" caption="Arrastre, transferencia de desplazamiento, crecimiento de contenido y seguimiento del teclado. Entrada real de XCTest en un simulador iOS 26." />
<Clip name="reorder-android" caption="Reordene 200 elementos con desplazamiento de borde nativo y celdas recicladas. Real OS toca un emulador Android, a velocidad original." />
<Clip name="scene-shaders-ios" caption="Iluminación ambiental y entradas de sombreado escalar/vectorial a través de la reproducción nativa SceneKit. Grifos reales en un simulador iOS; no es una medida del rendimiento del dispositivo físico." />
<Clip name="showcase-appearance-ios" caption="Vista previa de Jolt con temas claros/oscuros y una transición circular. Grabación real del simulador iOS." />
</div>

## Manantiales vivos y gestos autóctonos {#live-springs-and-native-gestures}

<div class="clips">
<Clip name="live-springs-ios" caption="Seguidores nativos con reversiones y una capa independiente. Interacción real en un simulador iOS; Los eventos táctiles de esta demostración ingresan a JavaScript." />
<Clip name="live-springs-android" caption="La misma cadena de resorte con inversiones y movimiento reducido en un emulador Android. Esta no es una medición del rendimiento del dispositivo físico." />
<Clip name="gesture-composition-ios" caption="Panorámica, pellizco y rotación simultáneos seguidos de toques simples y dobles. Entrada real del sistema operativo en un simulador iOS." />
<Clip name="gesture-handoff-android" caption="Un arrastre expande el panel y desplaza su contenido; el arrastre inverso vuelve al panel sin levantar el dedo. Emulador Android, Core vertical ScrollView." />
</div>

## Dimensiones y cámara {#dimensions-and-camera}

<div class="clips">
<Clip name="size-ios" caption="Ancho/alto real y tamaño automático, con reflujo de texto, interrupción y objetivos táctiles de trabajo. Simulador iPhone 17, iOS 26; la aplicación selecciona una velocidad de 0,25× para el segmento de interrupción." />
<Clip name="scene-camera-ios" caption="SceneKit Zoom en perspectiva coordinado con pintura e iluminación, incluyendo pausa e inversión. Grabación en tiempo real del simulador iPhone 17, iOS 26." />
</div>

## Más movimiento {#more-motion}

<div class="clips">
<Clip name="assistant-flow" caption="El asistente de demostración en iOS. Cada movimiento es una llamada Jolt." />
<Clip name="presets" caption="Presets, resortes y escalonamiento en el patio de recreo." />
</div>
