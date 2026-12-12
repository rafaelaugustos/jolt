# Cabeceras plegables {#one-scroll-a-complete-page}

`scrollHeader()` conecta un Core ListView a un héroe medido, ilustraciones de paralaje, una barra de herramientas compacta y una sección fijada. Abra **Hecho para desplazarse** en la vista previa bilingüe: ochenta pistas recicladas, una portada cargada de forma asíncrona con un título más alto, inserción encima de la ventana gráfica y controles nativos de desplazamiento a elementos.

Disponible desde **0.1.0-rc.1**. Reconstruya la aplicación nativa.

<Clip :autoplay="false" name="android-same-turn-anchor" caption="Emulador Android API 36. La tarjeta resaltada conserva su posición con una inserción directa y durante una actualización protegida." />

<Clip name="scroll-header-ios" caption="Simulador iOS 26.2, inglés: arrastre real, estiramiento de overscroll, reversión, lanzamiento, una portada/título más alto, inserción y retorno programático. Velocidad original; corrección del simulador, no el rendimiento del dispositivo físico." />
<Clip name="scroll-header-ios-pt" caption="Simulador iOS, portugués: la misma composición nativa con entrada real del sistema operativo y controles traducidos." />
<Clip name="scroll-header-android" caption="Emulador Android 16, inglés: desplazamiento real a través de filas recicladas, cambios de diseño anclados y desplazamiento nativo al elemento. Este adaptador utiliza un desplazamiento normal Android sin estiramiento de héroe decorativo." />
<Clip name="scroll-header-android-pt" caption="Emulador Android, portugués: entrada real y la misma página en portugués. Los indicadores táctiles muestran gestos reales; El metraje no se acelera." />
<Clip name="scroll-header-lifecycle-ios" caption="Simulador iOS 26.2, inglés: portada más alta, descarga y recarga nativas, rotación, salida durante la inercia y reapertura de la página. Entrada real a velocidad original; no mide rendimiento en dispositivos físicos." />
<Clip name="scroll-header-lifecycle-android" caption="Emulador Android 16, inglés: cambio de tamaño con posición estable, descarga y recarga, rotación, salida tras un desplazamiento rápido y nueva interacción al volver. Entrada real mediante ADB a velocidad original; validación en emulador." />

## Construya el diseño compatible {#build-the-supported-layout}

Utilice un único **Núcleo ListView** plano, con un espaciador no accesible como fila cero y filas de datos de altura fija después. La lista llena un GridLayout acotado. Dibuja el héroe retenido, la sección y la barra de herramientas encima como hermanos, en ese orden. La obra de arte y el título ampliado pertenecen al héroe; el título compacto pertenece a la barra de herramientas. No envuelva esta lista en un ScrollView vertical.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt'

const page = scrollHeader(list, {
  header,
  artwork,
  title,
  toolbar,
  toolbarTitle,
  section,
  rowHeight: 76, // DIPs; every data row has this height
  setSpacerHeight(height) {
    spacerHeight = height
    list.refresh()
  },
  keys: () => tracks.map((track) => track.id), // excludes the spacer
  parallax: 48,
  titleFade: [0, 0.7], // fractions of the measured collapse range
  toolbarFade: [0.55, 0.95],
  stretch: true, // iOS; Android has a no-stretch fallback
  onState(state) {
    // Phase/layout boundaries, never an animation-frame driver.
    console.log(state.phase)
  },
})

await page.remeasure()
await page.preserveAnchor(() => {
  tracks.unshift(newTrack)
  list.refresh()
})
page.scrollToItem(35, true) // data index, excluding the spacer
page.scrollToTop(true)
// When the screen is no longer owned:
page.dispose()
```

La plantilla de fila debe exigir su tamaño. Core 9.1.3 Android restablece el `height` de una celda raíz cuando la lista tiene un tamaño de fila automático: establezca el **minHeight y maxHeight** de la raíz en la altura de fila fija y el mínimo/máximo del espaciador en `spacerHeight`. Mantenga el propio `rowHeight` automático del ListView para que la fila cero pueda tener una altura diferente. No agregue márgenes de fila verticales. El adaptador incluye píxeles divisores Android y redondeo de píxeles físicos en su cálculo de compensación.

Ver los [Pantalla Vue](https://github.com/rafaelaugustos/jolt/blob/main/demo/src/components/ScrollHeaderLab.vue) y [plantillas de células recicladas](https://github.com/rafaelaugustos/jolt/blob/main/demo/src/showcase/scroll-header-cells.ts) completos. La composición aporta movimiento y geometría de desplazamiento; la aplicación posee datos, plantillas, imágenes y rutas. Los fondos superpuestos deben pasar toques excepto sus controles; la referencia utiliza `isPassThroughParentEnabled` y etiquetas decorativas no interactivas.

## Deslizar para actualizar

Añade `onRefresh` y usa **ScrollHeaderSurface** como padre existente de la lista y las capas. Extiende GridLayout de Core; Android lo necesita para coordinar el gesto superior sin sustituir los listeners de Core. No requiere otro ScrollView ni un wrapper externo. Mantén `keys()` únicas y estables.

```ts
import { ScrollHeaderSurface, scrollHeader } from '@rafaelaugusto/jolt'

// Vue: registerElement('ScrollHeaderSurface', () => ScrollHeaderSurface)
// Use this GridLayout subclass as the existing list/overlay parent.
const page = scrollHeader(list, {
  // ...the measured header, toolbar, section and spacer options above
  keys: () => tracks.map((track) => track.id),
  async onRefresh(refresh) {
    const latest = await loadTracks()
    await refresh.commit(async () => {
      tracks = latest
      list.refresh()
      // Vue: await nextTick() after changing reactive data.
    })
  },
  onRefreshError(error) {
    showRetryMessage(error)
  },
  refreshThreshold: 80, // DIPs
})

await page.refresh() // the same action from a button
page.cancelRefresh()
```

Desliza más allá del umbral y suelta para actualizar; soltar antes cancela el gesto. El anillo nativo muestra carga y se mantiene estático con Reducir movimiento. iOS observa el pan y el rebote existentes; Android intercepta solo el arrastre descendente desde arriba. La lista conserva el desplazamiento y la activación de filas. Se rechaza un `refreshControl` de iOS existente; otros wrappers no están cubiertos.

Las llamadas simultáneas a `refresh()` comparten una promesa: `true` al completar; `false` por error, cancelación o indisponibilidad. `onRefreshError` permite mostrar el error y reintentar. La muestra carga datos locales con demora, sin red.

Carga antes de `refresh.commit()`: captura el ancla por clave actual, incluso si se desplaza durante la carga. En el inicio muestra la primera fila nueva. Espera el commit y la actualización reactiva dentro de él; serializa con `preserveAnchor()`. Modifica los datos sincrónicamente antes de esperar el render. Cancelar no revierte cambios ni interrumpe I/O de la aplicación.

Pausar, pasar a segundo plano, descargar la lista, reemplazar, desechar o llamar `cancelRefresh()` invalida la petición y detiene el indicador. `refresh.cancelled` informa la cancelación; un commit tardío devuelve `false` sin ejecutar el callback. Una nueva petición puede empezar al reactivarse. `state.refresh` ofrece `idle`, `pulling`, `armed` y `refreshing`, sin callbacks JS por frame.

<Clip name="scroll-header-refresh-ios" caption="iPhone 17 Pro físico, iOS 27.2, interfaz en inglés: gesto real, indicador nativo, error y reintento, desplazamiento durante la carga con posición conservada, Reducir movimiento y listas cortas/vacías. Grabación nativa de XCTest a velocidad original, datos locales; sin medición de FPS." />
<Clip name="scroll-header-refresh-android" caption="Emulador Android 16 / API 36, interfaz en inglés: gestos ADB reales, una actualización activa, error/reintento, posición estable durante la carga, Reducir movimiento y listas cortas/vacías. Velocidad original; indicadores de toque reales. Validación funcional en emulador." />

### Colores, indicador propio y anuncios {#refresh-indicator}

**Desde 0.1.0-rc.19.** Los colores del anillo son opciones y pueden cambiar sin recrear el controlador:

```ts
const page = scrollHeader(list, {
  // ...
  refreshIndicator: { color: '#D7EDA8', backgroundColor: '#10261F' },
  refreshAnnouncements: {
    started: 'Actualizando',
    succeeded: 'Lista actualizada',
    failed: 'No se pudo actualizar',
  },
})

// Al cambiar de tema. Los colores omitidos conservan su valor.
page.setRefreshIndicator({ color: '#193D34', backgroundColor: '#F4F0E7' })
```

`color` pinta el anillo y `backgroundColor` el disco que hay detrás. Ambos aceptan una cadena de color CSS o un `Color` de Core; los valores predeterminados siguen siendo `#193D34` sobre `#F4F0E7`. `setRefreshIndicator()` repinta el anillo existente, sin recrear el controlador ni interrumpir una actualización en curso.

`refreshIndicator: false`, o `setRefreshIndicator(false)`, oculta el anillo nativo y conserva el gesto, el umbral y el ciclo de actualización. `state.pull` es la distancia actual del arrastre en DIPs. Con el anillo oculto, `onState` también se llama en cada cambio de ese valor, para que la app dibuje su propio indicador con `state.pull`, `refreshThreshold` y `state.refresh`:

```ts
scrollHeader(list, {
  // ...
  refreshIndicator: false,
  refreshThreshold: 80,
  onState(state) {
    mark.text =
      state.refresh === 'refreshing'
        ? 'Actualizando…'
        : state.refresh === 'armed'
          ? 'Suelta para actualizar'
          : state.pull > 0
            ? `Desliza ${Math.round((state.pull / 80) * 100)}%`
            : ''
  },
})
```

Esos callbacks se ejecutan en el hilo de JavaScript, uno por muestra del arrastre. Con el anillo nativo visible, `onState` sigue informando solo de las transiciones de estado.

<Clip name="scroll-header-indicator-android" caption="Emulador Android 16 (API 36): el anillo predeterminado, el anillo recoloreado sin recrear el controlador y luego refreshIndicator: false con la marca dibujada por la app. Entrada real por ADB, velocidad original." />

<Clip name="scroll-header-indicator-ios" caption="Simulador de iPhone 17 Pro, iOS 26.2: los mismos tres estados, cada uno iniciado con owner.refresh() mediante los argumentos de inicio de la demo. Sin gesto de arrastre ni dedo." />

#### Qué oye un lector de pantalla {#refresh-announcements}

El anillo es decorativo y queda oculto para las tecnologías de asistencia, y Jolt no elige las palabras por la app. Sin `refreshAnnouncements`, VoiceOver y TalkBack no dicen nada cuando una actualización empieza o termina. Cada texto presente se publica como anuncio nativo:

| Texto       | Se pronuncia cuando                                                           |
| ----------- | ----------------------------------------------------------------------------- |
| `started`   | Se suelta un arrastre más allá del umbral, o `refresh()` inicia una petición. |
| `succeeded` | `onRefresh` terminó sin error.                                                |
| `failed`    | `onRefresh` lanzó o rechazó, después de `onRefreshError`.                     |

La cancelación es silenciosa. Los anuncios usan `UIAccessibilityAnnouncementNotification` en iOS y `announceForAccessibility` en Android, y solo se pronuncian con un lector de pantalla activo. Una app que prefiera anunciarlo por su cuenta llama a `view.accessibilityAnnouncement(texto)` de Core en los mismos momentos: al inicio de `onRefresh`, después de `commit()` y en `onRefreshError`. Deslizar requiere un gesto que no siempre está disponible con un lector de pantalla, así que conserva un botón que llame a `refresh()`.

#### Web {#refresh-web}

El [`scrollHeader`](./web-gestures#header) de Web no dibuja ningún indicador, así que no hay nada que recolorear ni ocultar. `header.state.pull`, en píxeles CSS, y `header.state.refreshing` describen el arrastre; la página dibuja su propio indicador y le da estilo con CSS. El anuncio sale de una región viva de la propia página:

```html
<p id="refresh-status" role="status" aria-live="polite"></p>
```

```ts
scrollHeader(scope, scroller, {
  // ...
  async onRefresh(context) {
    status.textContent = 'Actualizando'
    const next = await fetchRows()
    const done = await context.commit(() => replaceRows(next))
    if (done) status.textContent = 'Lista actualizada'
  },
  onRefreshError() {
    status.textContent = 'No se pudo actualizar'
  },
})
```

## Offset, geometría y anclajes {#offset-geometry-and-anchors}

La altura del héroe se mide después del diseño; la barra de herramientas proporciona su altura mínima. Los `expandedHeight` y `minimumHeight` explícitos anulan estas mediciones. El rango de colapso es `expanded − minimum` y la fila cero ocupa `expanded + section`. La sección se mueve desde la parte inferior del héroe hasta la parte inferior de la barra de herramientas. Una vez fijado, el desplazamiento continúa a través de la lista virtualizada sin un segundo propietario de desplazamiento.

El desplazamiento canónico está en DIPs. iOS utiliza `contentOffset.y + adjustedContentInset.top`, incluido el rebote negativo. Android lo deriva del índice y la parte superior, el relleno, la altura del espaciador y la zancada de la fila/divisor de la primera fila visible. Mantenga las superposiciones de hermanos en el mismo padre ajustado al área segura que la lista. Este primer adaptador no espera ningún inserto/relleno adicional de contenido superior propiedad de la aplicación dentro de esa ventana gráfica; no toma posesión de las barras del sistema ni cambia las inserciones de la lista.

Cuando el encabezado está contraído, el desplazamiento sigue el cambio del rango (`expanded − minimum`), conservando la misma fila a la misma distancia bajo la barra y sección fijas. Un título compacto más alto no tapa esa fila. Durante la expansión parcial, la diferencia de altura del espaciador mantiene la posición de las filas en pantalla. En el extremo superior, el desplazamiento permanece en cero. `preserveAnchor()` sigue además la clave estable de la primera fila debajo de la sección fijada. Si esa clave desaparece, utiliza el índice de datos superviviente más cercano. Las compensaciones se ajustan a los límites del contenido real; Por lo tanto, el contenido corto/vacío puede volver a la parte superior. Los cambios se serializan; Espere una actualización antes de iniciar otra. Para datos reactivos, espere la actualización del marco dentro de la devolución de llamada. Una inserción en la parte superior de la página muestra intencionalmente el nuevo primer elemento.

`remeasure()` también se ejecuta en eventos de diseño relevantes, incluidos el ajuste y la rotación. `pause()` desconecta la fuente de desplazamiento; `play()` muestra su posición actual. La descarga de listas libera a los oyentes nativos y el gráfico, y la recarga adjunta un nuevo propietario. `dispose()` restaura transformaciones propias, recorte, accesibilidad y propiedad delegada, además de `originalSpacerHeight` (cero de forma predeterminada). No anime estas mismas propiedades de superposición desde otro controlador mientras la composición las posea.

La promesa de `remeasure()` incluye los cambios de diseño solicitados mientras una medición está pendiente. Si la lista se descarga, la promesa se rechaza; al cargarse de nuevo, la conexión se restablece automáticamente. `ready` solo es verdadero cuando termina la restauración nativa de la posición. En iOS, el adaptador también desactiva las estimaciones automáticas de encabezados y pies de sección para esta lista plana y restaura los valores anteriores al liberarse, salvo que la aplicación los haya cambiado.

## Texto del sistema ampliado y títulos largos {#large-system-text-and-long-titles}

El ejemplo habilita Dynamic Type en iOS con `iosAccessibilityAdjustsFontSize`. En Android, la Activity gestiona cambios `fontScale`; la pantalla vuelve a aplicar los tamaños SP de los Labels después de actualizar los recursos de la Activity, también al reciclar celdas. Se conserva la escala no lineal de Android. Al desmontar se eliminan el listener y la actualización pendiente. Son decisiones de la aplicación; `scrollHeader()` no cambia la configuración global.

El encabezado mide todo su contenido, aunque supere la altura visible. Su contenedor delimitado recorta el contenido nativo y el espaciador del ListView proporciona la extensión de desplazamiento. Los descendientes ignoran la expansión adicional del área segura de iOS porque el contenedor ya la contempla. Los títulos compactos admiten varias líneas, los controles ajustan su altura y las columnas de número/duración crecen con el texto. Las filas siguen midiendo 76 DIPs: los nombres largos usan puntos suspensivos en una línea y conservan el nombre completo en la etiqueta accesible. Las filas de altura variable siguen sin estar soportadas.

Los checks Release cambian la fuente real del sistema y la restauran mientras la pista 36 permanece bajo la sección fija. También cambian portada/título, vuelven arriba, arrastran, saltan, pulsan la fila reciclada y salen sin fuentes ni nodos nativos activos. iOS usa `large` → `accessibility-medium`; Android, `font_scale` 1 → 2. No valida todos los tamaños ni la navegación con VoiceOver/TalkBack.

<Clip name="scroll-header-large-text-ios" caption="iOS 26.2, simulador iPhone 17, interfaz en inglés: ampliación real de la fuente, título largo, pista anclada, arrastre, salto/toque nativo y restauración. Velocidad original; validación en simulador." />
<Clip name="scroll-header-large-text-android" caption="Emulador Android 16 / API 36, interfaz en inglés: font_scale real 1 → 2 → 1, título compacto multilínea, fila reciclada anclada, arrastre y salto nativo exacto. Entrada ADB real a velocidad original; sin mediciones en dispositivo físico." />

## Desplazarse hasta un elemento {#scroll-to-item}

```ts
header.scrollToItem('message-42', true)
header.scrollToItem(3)
```

`scrollToItem(item, animated?)` acepta un índice de datos o, como en la Web, la clave estable del elemento que devuelve `keys()`. Devuelve `true` cuando se solicitó el desplazamiento y `false` cuando la clave es desconocida o la composición aún no está lista. Un índice inválido sigue lanzando un `RangeError`, y una clave en una composición sin claves lanza un `TypeError`. El elemento queda debajo de la barra y la sección fijadas. El desplazamiento animado pasa a ser inmediato con movimiento reducido.

## Lectores de pantalla {#screen-readers}

El adaptador nativo transfiere el foco entre los títulos expandido y compacto solo cuando el título o la barra que desaparece lo tiene. Desplazar la lista mientras otro control está seleccionado no devuelve el foco al título. La portada cubierta, el título y los controles inactivos salen del árbol accesible; las filas realizadas totalmente cubiertas se excluyen hasta volver a estar expuestas. Al liberar el adaptador se restauran los atributos que controla.

La demo habilita explícitamente la semántica de encabezados y botones, oculta imágenes decorativas y diagnósticos y activa las filas recicladas mediante `itemTap` de Core ListView. En iOS, la celda nativa recibe la etiqueta y el identificador de la pista actual. El contenedor de las superposiciones ofrece desplazamiento con tres dedos y un orden de lectura explícito. Jump lleva VoiceOver a la pista solicitada. `accessibilityHidden="false"` evita guardar como permanente el estado oculto heredado de la pantalla inicial; un ancestro inaccesible sigue ocultando toda la pantalla durante la entrada.

Mantenga superpuestos los intervalos personalizados de fade del título y la barra para que un encabezado visible pueda recibir el foco durante toda la transición.

<Clip name="scroll-header-voiceover-ios" caption="iPhone 17 Pro físico, iOS 27.2, interfaz en inglés: foco real de VoiceOver, desplazamiento con tres dedos, cambio de título, navegación/activación de pista y regreso. Grabación nativa de XCTest a velocidad original, sin audio de voz; la salida hablada y el foco nativo se comprueban por separado. Validación funcional, no medición de FPS." />
<Clip name="scroll-header-talkback-android" caption="Emulador Android 16 / API 36, interfaz en inglés: TalkBack real, desplazamiento con dos dedos, cambio de título, activación de la pista reciclada 36 con doble toque, exploración táctil y regreso a la portada. Grabación nativa a velocidad original, sin audio de voz; sin mediciones en Android físico." />

Las pruebas cubren la lista plana de referencia con el tamaño de texto registrado, no todas las configuraciones del lector, modos del rotor, tamaños de fuente o adaptadores externos. Consulte la reproducción y las evidencias nativas en las [notas de validación](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/scroll-header.md#screen-readers-2026-10-31).

## Entradas y límites nativos {#native-inputs-and-limits}

En iOS, KVO observa la geometría de desplazamiento. Un proxy delegado por lista proporciona alturas exactas de espaciador/datos y reenvía otros métodos de delegado de Core, evitando que las correcciones de altura estimada muevan un ancla durante la actualización. La eliminación restaura al delegado anterior si el apoderado todavía lo posee. Android observa cambios nativos de desplazamiento/diseño sin reemplazar el adaptador de Core, el detector de desplazamiento o las devoluciones de llamadas de elementos. Ninguna plataforma agrega un controlador de desplazamiento JS. Ambos actualizan el gráfico nativo de valor en vivo existente; JS se utiliza para configuración, cambios de diseño/datos, ciclo de vida y devoluciones de llamadas de estado aproximado. La realización/unión de células sigue siendo el trabajo normal del Core ListView y puede ingresar a JS.

`state` es una instantánea bajo demanda con `offset`, `phase`, `updates` nativo, `callbacks` semántico y recuentos de filas visibles/totales. Una etiqueta `diagnostic` opcional muestra esos recuentos nativos sin actualizaciones de marcos JS. Se trata de instrumentos de diagnóstico, no de garantía de rendimiento. En particular, el JS de Android y el trabajo de visualización comparten el hilo de la interfaz de usuario: esta API no puede hacer que el desplazamiento sea inmune al bloqueo del hilo de la interfaz de usuario.

Reduce Motion sigue fijando y desplazándose, desactiva el paralaje/estiramiento decorativo, utiliza una transferencia de título inmediata y desactiva el desplazamiento programático animado. Sólo un título participa en la accesibilidad a la vez. Las plantillas de datos de altura fija deben tener el tamaño adecuado para la escala de texto grande elegida por la aplicación; este primer adaptador no admite filas de datos de altura variable.

| Combinación                                                                                                 | Primer contrato de adaptador                                                                      |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Core 9.1.3 ListView plano, un espaciador y filas de datos fijas                                             | Referencia soportada en ambas plataformas                                                         |
| Datos cortos/vacíos                                                                                         | Extensión del contenido real; sin espacio de desplazamiento fantasma forzado                      |
| iOS rebote                                                                                                  | Extensión de obra de arte opcional; lista nativa posee el gesto                                   |
| Android sobredesplazamiento                                                                                 | Comportamiento del borde de la plataforma, sin estiramiento del héroe decorativo                  |
| Pull-to-refresh                                                                                             | `onRefresh` integrado con ScrollHeaderSurface; otros wrappers de actualización siguen sin soporte |
| Modos principales seccionados/encabezado fijo/búsqueda                                                      | Rechazado; esta composición posee la geometría fijada                                             |
| Otros complementos de listas, filas de datos variables, desplazamiento vertical anidado, pestañas paginadas | No compatible; sin respaldo JS silencioso                                                         |

Las [notas de validación y reproducción](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/scroll-header.md) describen las comprobaciones registradas. Las mediciones de rendimiento en dispositivos físicos, otras configuraciones de lector/fuente y otros adaptadores de actualización quedan fuera de esta entrega; #116 mantiene el alcance restante.

## Core ScrollView con vistas montadas {#retained-scrollview}

**Disponible desde 0.1.0-rc.10.** La nueva sobrecarga acepta un Core `ScrollView` vertical existente, incluidas sus subclases, con contenido `LayoutBase`. Header, imagen, título, toolbar/título compacto y sección fija conservan los hermanos/descendientes de la composición anterior. `items()` entrega claves string estables y vistas reales; las filas pueden tener distintas alturas. No se necesita una fila espaciadora de ListView ni otro motor de scroll.

El contenido requiere `paddingTop` numérico no negativo, en DIPs. Jolt añade el espacio medido del header/sección y restaura el valor original al liberar si todavía posee esa escritura. Admite hasta 1000 filas montadas distintas, ordenadas, sin solapamiento y descendientes del contenido. No es virtualización.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt'
const headerMotion = scrollHeader(scrollView, {
  header,
  artwork,
  title,
  toolbar,
  toolbarTitle,
  section,
  items: () =>
    tracks.map((track) => ({ key: track.id, target: rowViews.get(track.id)! })),
  async onRefresh(context) {
    const incoming = await loadTracks()
    if (context.cancelled) return
    await context.commit(async () => {
      tracks = incoming
      await nextTick()
    })
  },
})
await headerMotion.preserveAnchor(async () => {
  tracks = [newTrack, ...tracks]
  await nextTick()
})
// headerMotion.scrollToItem(7); headerMotion.dispose()
```

Conecta después de cargar las vistas y completar su layout. Espera la reconciliación del renderer dentro de `preserveAnchor`/`commit`; si se elimina el ancla se usa la posición superviviente. Se mantienen las reglas de cancelación, error/reintento, pausa, suspensión, unload y movimiento reducido. La observación del scroll, el reconocimiento del pull y las actualizaciones por frame quedan en Jolt nativo. La app presenta carga/error y comprueba `cancelled` antes de escribir tras cualquier await adicional. El ejemplo comparte ScrollView con la [reordenación de filas montadas](./reorder#retained-rows).

<Clip name="retained-scroll-ios" caption="Simulador de iPhone 17, iOS 26, demo Vue en inglés: scroll real con XCTest, inserción con claves y alturas distintas, arrastre/drop nativo y pull-to-refresh protegido. Velocidad original; validación solo en simulador." />

<Clip name="retained-scroll-android" caption="Emulador Android 16 / API 36, demo Vue en inglés: toques reales del sistema muestran colapso, inserción anclada, reordenación de filas montadas y pull-to-refresh nativo. App debug con JavaScript de producción, velocidad original; sin medición de rendimiento físico." />

## Aceptación actual en emuladores {#current-emulator-acceptance}

El candidato del 2026-11-03 repite interrupción, retorno, rotación, texto ampliado y limpieza en iOS Simulator y Android Emulator, según lo solicitado. Las interacciones nativas repetidas incluyen muestras de memoria del proceso. Los 30 ciclos de scroll muestran asignación y recolección, sin crecimiento monótono; estas muestras no demuestran ausencia de fugas. [Resultados y límites](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/acceptance-2026-11-03/README.md). La validación física de este candidato sigue sin verificarse.

## SwiftUI {#swiftui-refresh}

Pasa un `JoltHeaderRefresh` al controlador. En iOS, el umbral mide el exceso de desplazamiento en puntos. Soltar tras superarlo inicia una sola acción asíncrona. Volver antes de soltar cancela el gesto. En macOS usa un botón que llame a `start()`. Cambia `tint` durante la actualización o usa nil para ocultar el anillo. Proporciona anuncios de inicio y fin para VoiceOver. Reducir movimiento deja el anillo estático. Suspender o desmontar cancela la tarea. El encabezado Web conserva su contrato de actualización.

```swift
let refresh = try JoltHeaderRefresh(threshold: 64, tint: .teal,
    announcements: ("Refreshing trails", "Trails updated")) { await reload() }
let header = try scope.retain(JoltScrollHeaderController(geometry: geometry, refresh: refresh))
```

<Clip name="swiftui-refresh-ios" :autoplay="false" caption="Simulador de iOS · entrada táctil. La lista se actualiza, el contador avanza y los controles cambian y ocultan el anillo. La grabación no incluye voz." />

<Clip name="swiftui-refresh-macos" :autoplay="false" caption="macOS · ratón. La lista se actualiza, el contador avanza y los controles cambian y ocultan el anillo. La grabación no incluye voz." />
