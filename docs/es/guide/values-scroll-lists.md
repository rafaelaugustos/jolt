# Valores combinados, scroll y listas por clave

RC.18 también admite alturas medidas en ListView de Core y otros diseños de colección. [CollectionView / ListView](./collections-scroll#collection-layouts)

**Disponible en 0.1.0-rc.15 (Beta).** Recompile las aplicaciones nativas tras actualizar. Los vídeos muestran interacción real en las plataformas indicadas; simuladores/emuladores no prueban rendimiento en un dispositivo físico.

El 20 de noviembre de 2026, el mantenedor aceptó evidencia emulada para #385, #415 y #494. VoiceOver real en el simulador iOS 27 y TalkBack real en el emulador Android API 36 superan la navegación de salidas y el foco por clave de Core ListView/CollectionView (#498/#499). La corrección de foco se incluye en RC.17; los artefactos RC.16 publicados no cambian. La aceptación de punteros físicos (#492) sigue separada. CollectionView admite una columna vertical; secciones, grids y movimientos entre listas quedan fuera, y la virtualización Web pertenece a la aplicación. Estas pruebas no demuestran precisión, tiempos de frames ni menor CPU/PSS en dispositivos físicos. [Informe](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

## Valores numéricos

```ts
const a = motionValue(0)
const b = motionValue(0)
const x = a.add(b).mul(0.65).clamp(0, 300)
const detach = bind(card, { x })
animate(a, 180, 'snappy')
animate(b, 90, 'smooth')
// Al desmontar: detach(); x.dispose(); a.dispose(); b.dispose()
```

Importe estas funciones de `@rafaelaugusto/jolt`. En Web, use `runtime.motionValue`, `runtime.bind` y `runtime.animate` del mismo runtime; el binding Web se libera con `dispose()`. Los mapeos `.to()` y seguidores existentes se mantienen.

`add`, `sub`, `mul`, `div`, `min` y `max` aceptan otro valor numérico o una constante finita. También hay `abs`, `clamp`, `sin`, `cos` y `velocity`. Los ángulos trigonométricos usan radianes y la velocidad unidades de entrada por segundo. División por cero o resultado no finito produce cero. Empates y extremos limitados tienen velocidad cero; la derivada del nodo de velocidad es cero, sin estimación de aceleración. Los grafos inmutables no admiten ciclos; máximo 32 niveles y 1.024 nodos en el programa nativo. Los colores quedan fuera de esta álgebra.

Las entradas temporales finitas compilan tracks nativas; las entradas vivas usan evaluación nativa. Web comparte muestras en su scheduler. El grafo nativo no ejecuta callbacks arbitrarios por frame. Descartar una salida conserva sus fuentes prestadas; descartar una fuente termina los grafos dependientes. Libere bindings, salidas y fuentes con su propietario. Esto no cambia la thread principal compartida por UI y JavaScript en NativeScript.

<Clip name="values-scroll-ios" caption="Simulador iOS: dos entradas combinadas, interrupción y scroll real conectado a una barra nativa." />
<Clip name="values-scroll-android" caption="Emulador Android: valores combinados y scroll nativo. La auditoría cuenta callbacks de Jolt; Core puede emitir sus propios eventos JavaScript." />
<Clip name="combined-values-web" caption="Chromium: entradas animadas, interrupción y barra conectada al scroll real del navegador." />

## Scroll nativo {#native-scroll-sources}

```ts
const offset = scrollValue(scrollView, { axis: 'y', execution: 'native' })
const detach = bind(meter, { scaleX: offset.to([0, 500], [0, 1]) })
// detach(); offset.dispose()
```

`execution` acepta `auto`, `native` y `javascript`; el resultado informa el modo elegido. El fallback JavaScript admite Core ScrollView. Forzar nativo sin bridge produce error. `refresh()` actualiza geometría y `ref(next)` cambia la fuente. Unload, background y descarte eliminan observers. `subscribe()` habilita notificaciones explícitas; bindings nativos solos no añaden callbacks Jolt por evento. Core puede seguir emitiendo eventos JavaScript.

Offsets en DIPs Android y puntos iOS. iOS normaliza el inset inicial ajustado y conserva bounce negativo. Android ListView necesita filas fijas y considera divisores; RecyclerView exige layout lineal y stride fijo, sin orden invertido, stack-from-end, secciones o grids. iOS admite subclases UIScrollView, tablas y colecciones. `scrollLinked()` compila keyframes elegibles de transform, opacidad y pintura; las otras propiedades conservan scrub.

Web reutiliza `runtime.scrollValue()` y `scrollLinked()`. Mapeos `.to()` directos, numéricos y limitados con un intervalo no negativo común pueden usar ScrollTimeline. Álgebra, intervalos distintos, falta de soporte y escalas con extremos no positivos usan el scheduler. No se promete igualdad de píxeles, overscroll ni threads.

## Salidas y grupos Vue {#exits-and-vue-groups}

```ts
animateLayout(container, () => container.removeChild(card), {
  duration: 500,
  exit: { opacity: 0, y: 16, scale: 0.92 },
})
// Web: runtime.animateLayout(container, () => card.remove(), opciones)
```

La eliminación inmediata sigue siendo el valor predeterminado. `exit` acepta `'fadeOut'`, `false` u objeto con `opacity`, `x`, `y` y `scale` uniforme positivo. La transición finita dirige movimientos y salidas; `finished` espera ambos. `maxSnapshotPixels` limita las copias de una operación: 8 millones por defecto, de 1 a 32 millones. Solo se capturan hijos realmente eliminados durante la mutación/próximo layout, nunca todos los supervivientes.

NativeScript destruye la view nativa al retirarla; usamos copias estáticas sin entrada ni accesibilidad. Interrupción, reinserción, unload, background, movimiento reducido y descarte las eliminan. Contenido no compatible o sobre presupuesto sale inmediatamente. Captura nativa: contenido 2D completamente visible, sin rotación, escala uniforme y ancestros opacos. Vídeo, texturas, WebView y scroll anidado quedan fuera. No se conservan editores vivos ni se transfiere foco a la copia.

En Web, la salida conserva el estado actual de controles de formulario habituales, formas SVG sencillas y texto literal de `::before` y `::after`. La copia es inerte, ignora el puntero y queda fuera del árbol de accesibilidad. Los campos de contraseña y archivo, medios activos, elementos personalizados, referencias SVG y ancestros con rotación o 3D se eliminan de inmediato. Se aplican el presupuesto de píxeles existente y un límite de 512 nodos copiados. Hooks locales cubren `removeChild`, `remove`, sustituciones y cambios de texto/HTML. Métodos de prototipo almacenados o movimientos implícitos a otro padre no se capturan. Sin popovers se elimina inmediatamente. Use mutaciones síncronas e hijos directos.

<Clip name="web-layout-rich-exit" :autoplay="false" caption="Chromium en macOS. La fila conserva la casilla marcada, el icono SVG y el glifo mientras se desvanece. Las otras filas ocupan su lugar." />

```vue
<JoltTransitionGroup :enter="true" leave="fadeOut" move="snappy">
  <Label v-for="item in items" :key="item.id" :text="item.title" />
</JoltTransitionGroup>
```

Importe de `/vue` (por defecto `StackLayout`) o `/web/vue` (`div`, runtime prestado opcional). `tag` elige container, `enter` controla fade, `leave` sigue el contrato de salida y `move` configura transición. Desactivación/unmount termina la operación. SwiftUI ya dispone de `ForEach` y transitions; no añadimos otra API de grupos.

<Clip name="layout-exits-ios" caption="Simulador iOS: eliminación, inserción y reordenación simultáneas, interrupción, reinserción y movimiento reducido." />
<Clip name="layout-exits-android" caption="Emulador Android: copias de salida nativas y movimiento de vecinos, cancelación y reinserción." />
<Clip name="layout-exits-web" caption="Chromium: cambios DOM y cancelación, seguidos por el grupo Vue real. Copias inert y aria-hidden." />

## Listas recicladas

```ts
const changes = listChanges(listView, {
  key: (item) => item.id,
  rowHeight: 60,
  exit: 'fadeOut',
  move: 'snappy',
})
changes.update(nextItems)
// scope.add(changes), o changes.dispose() con su propietario
```

El adaptador nativo integrado atiende un Core ListView plano. `rowHeight` define una altura fija en DIPs o, desde **0.1.0-rc.18**, `'auto'` para filas medidas; sin la opción, la lista conserva su propio dimensionamiento. Un `adapter` sustituye al integrado en otras listas nativas, como [`collectionViewListAdapter`](./collections-scroll#collections). Actualice una lista cargada, usando arrays inmutables y claves únicas string/número finito. El diff cubre todos los datos, anima solo filas realizadas visibles y conserva clave/offset interno de la primera visible. Si desaparece, elige el índice restante más cercano. Una actualización interrumpida parte de la presentación actual. Reciclar limpia solo propiedades propias; filas existentes que llegan desde fuera de pantalla no reciben entradas. Secciones y movimientos entre listas quedan fuera de este adaptador; grids y carruseles pasan por el [adaptador de CollectionView](./collections-scroll).

`stop()` cancela movimiento manteniendo datos; `pause()` vuelve inmediatas las siguientes actualizaciones hasta `play()`. Unload descarta el controlador nativo: cree otro al cargar. Background y movimiento reducido cancelan decoración. El foco sigue una clave visible superviviente y el camino de descendientes si el template es compatible; elementos eliminados/fuera de pantalla no fuerzan foco.

Web usa `runtime.listChanges(container, { key, scroll, exit, move, adapter })`. El adaptador implementa `items()`, `render(next)` síncrono reteniendo nodos por clave y `rows()` con `{ key, target }`. No virtualiza datos ni renderiza el framework. Un virtualizador declara `virtualized: true`, devuelve filas realizadas, implementa `observeRecycling(recycle)` notificando antes de reutilizar cada elemento y `anchor(keys)` que devuelve la función de restauración de clave/índice y offset. Descarte con el propietario; retirar el container también descarta. No mezcle dos propietarios de layout en las mismas filas.

<Clip name="list-changes-ios" caption="Simulador iOS, 200 filas Core ListView: scroll, inserción conservando posición, eliminación, reverse/filter interrumpidos y movimiento reducido." />
<Clip name="list-changes-android" caption="Emulador Android, 200 filas fijas: reciclaje nativo, cambios por clave e interrupción, con auditoría del scroll." />
<Clip name="list-changes-web" caption="Chromium, 200 filas DOM por clave: inserción por encima del viewport, eliminación, reverse/filter e interrupción. No es un virtualizador." />

## SwiftUI: scroll estructural y encabezados

```swift
let combined = try a.add(b).mul(0.65)
card.joltBind(.x, to: combined)
let controller = try JoltScrollHeaderController(
  geometry: .init(expanded: 180, minimum: 48, section: 32, parallax: 50)
)
```

`JoltComputedValue` comparte clock y participa en `JoltScope`. La fuente de velocidad se llama `velocityValue()` porque `JoltMotionValue.velocity` ya lee un número. SwiftUI sigue invalidando views.

`JoltScrollHeader(controller:artwork:title:toolbar:compactTitle:section:content:)` mantiene spacer, toolbar/sección fijos, cambio de título y parallax. Marque filas `.joltScrollAnchor(id)` antes de `await controller.preserveAnchor { ... }`. `scrollTo`, `scrollToTop` y `remeasure` asíncrono operan sobre el scroll iOS/macOS. Entrada del usuario, pausa y descarte cancelan movimiento programático. Cambios geométricos conservan posición salvo que una operación más reciente tome control.

`JoltScrollProgress.subrange()` crea intervalos independientes prestados; `setRange()` reemplaza límites. `joltScrollLinked(..., role: .structuralTranslation)` conserva x/y bajo movimiento reducido y elimina decoración; `.structuralPose` conserva la pose completa explícitamente. El modo predeterminado `.decorative` suprime decoración espacial. `@Environment(\.joltEffectiveReduceMotion)` expone app o sistema. El encabezado mantiene colapso/fijación, elimina parallax y cambia título en un paso; el scroll permanece disponible.

<Clip name="swiftui-values-scroll-ios" caption="SwiftUI independiente en simulador iOS 27: valores, scroll programático, inserción con ancla, encabezado y movimiento reducido, sin NativeScript." />
<Clip name="swiftui-values-scroll-macos" caption="Aplicación SwiftUI real en macOS: valores, encabezado, ancla y movimiento reducido mediante NSScrollView." />

El [informe posterior](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure) registra cinco repeticiones medidas de un grafo compartido ligado a 16 vistas nativas, con todos los valores finales verificados. El mantenedor aceptó evidencia emulada para #494; no se demuestra tiempo por frame físico, coste total de asignación ni ventaja de CPU/PSS frente a Reanimated.

<Clip name="list-changes-playground-web" caption="Chromium, playground real de la documentación: scroll por clave, inserción conservando el ancla, eliminación, inversión e interrupción." />

## Aceptación con lectores de pantalla nativos {#native-reader-acceptance}

La corrección conserva la clave lógica de la fila y el foco del descendiente durante actualizaciones interrumpidas. iOS restaura el foco de accesibilidad después del movimiento y la limpieza; Android lo restaura después del layout. El foco de teclado conserva su timing. Eliminar la clave enfocada o mover el foco fuera de la lista no fuerza un salto. Unload, suspensión y destrucción invalidan restauraciones pendientes. Las fixtures de 200 filas verifican movimiento, inserción, interrupción, foco externo, movimiento reducido y destrucción; la navegación de salidas también comprueba copias inaccesibles, cancelación y reinserción. El equivalente Web supera sus pruebas de ciclo de vida/foco en tres motores.

[Informe](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

<Clip :autoplay="false" name="layout-exits-voiceover-ios" caption="Simulador iOS 27 con VoiceOver real e interacción XCTest. Foco visible y aserciones de navegación; grabación sin audio. No demuestra comportamiento en dispositivos físicos. Copias de salida, cancelación, reinserción y limpieza." />

<Clip :autoplay="false" name="layout-exits-talkback-android" caption="Emulador Android API 36 con TalkBack real e interacción táctil nativa. Foco visible y aserciones de navegación; grabación sin audio. No demuestra comportamiento en dispositivos físicos. Copias de salida, cancelación, reinserción y limpieza." />

<Clip :autoplay="false" name="list-focus-voiceover-ios" caption="Simulador iOS 27 con VoiceOver real e interacción XCTest. Foco visible y aserciones de navegación; grabación sin audio. No demuestra comportamiento en dispositivos físicos. Foco por clave de Core ListView durante actualizaciones." />

<Clip :autoplay="false" name="list-focus-talkback-android" caption="Emulador Android API 36 con TalkBack real e interacción táctil nativa. Foco visible y aserciones de navegación; grabación sin audio. No demuestra comportamiento en dispositivos físicos. Foco por clave de Core ListView durante actualizaciones." />
