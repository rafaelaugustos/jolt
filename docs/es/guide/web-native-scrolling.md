# Desplazamiento nativo en la Web

Disponible desde **0.1.0-rc.24**. Issue [#635](https://github.com/rafaelaugustos/jolt/issues/635), parte de la [hoja de ruta de rendimiento](https://github.com/rafaelaugustos/jolt/issues/628). Los sheets, los carruseles y las filas con deslizar para descartar pueden moverse con el propio desplazamiento del navegador, y las cabeceras plegables pueden seguirlo. El navegador los desplaza en su compositor (Chromium) o en su hilo de desplazamiento (Safari y WebKit), con la inercia, los límites de borde, la rueda, el trackpad y el desplazamiento por teclado de la plataforma. Los valores ligados a la posición, como el fundido del backdrop o la escala de una diapositiva, se ejecutan como animaciones guiadas por desplazamiento. JavaScript solo lee el estado cuando el desplazamiento se asienta, así que un hilo principal ocupado no detiene el movimiento.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/bottom-sheet'
import { carousel, swipeToDismiss } from '@rafaelaugusto/jolt/web/scroll-snap'

const motion = createWebRuntime(document)
const sheet = bottomSheet(motion, panel, {
  host,
  handle,
  backdrop,
  snap: [160, '75%'],
  execution: 'auto',
})
sheet.execution // 'scroll' en Chromium y Safari, 'gestures' en Firefox
const slides = carousel(motion, track, {
  label: 'Álbumes destacados',
  effect: { scale: [0.86, 1], opacity: [0.6, 1] },
  onChange: (index, cause) => console.log(index, cause),
})
const row = swipeToDismiss(motion, message, {
  direction: 'left',
  onDismiss: () => message.parentElement!.remove(),
})
```

<Clip name="web-native-scrolling-chromium" :width="920" caption="Chromium 156 en macOS, a velocidad original, con toques sintetizados por el protocolo de DevTools. Un toque abre el sheet; arrastres y lanzamientos lo expanden, desplazan su lista, lo pliegan y lo cierran, pasan el carrusel y descartan dos filas. El punto blanco marca el toque. No es una grabación en un teléfono." />

<Clip name="web-native-scrolling-busy-chromium" :width="920" caption="Chromium 156 en macOS, a velocidad original. Los dos sheets reciben la misma llamada, el hilo principal queda bloqueado 2 s y el reloj del script se detiene. El sheet con gestos de puntero espera a que termine el bloqueo; el sheet con desplazamiento nativo sigue moviéndose. Lanzamientos táctiles sintetizados repiten la comparación en cada sheet, con un nuevo bloqueo que empieza 60 ms después de cada toque." />

<Clip name="web-native-scrolling-webkit" :width="920" caption="WebKit 27.2, el motor que usa Safari, en macOS a velocidad original. Rueda, teclado y ratón enviados por Playwright mueven el sheet, el carrusel y las filas; un giro corto de la rueda hacia la parada cerrada baja el sheet, que vuelve a su parada. Al final, el hilo principal queda bloqueado 2 s dos veces: el sheet con desplazamiento nativo sigue moviéndose en el hilo de desplazamiento de WebKit mientras el sheet con gestos de puntero espera." />

## Cómo funciona {#how}

Cada superficie está en un contenedor de desplazamiento con [scroll snapping](https://developer.mozilla.org/docs/Web/CSS/CSS_scroll_snap) obligatorio. Jolt añade un marcador de ajuste oculto de 1 px por parada y deja el movimiento al navegador. Las paradas y los valores que siguen a la posición salen de la misma [descripción de interacción](./portable-foundations) que usan los backends nativos: un valor de arrastre con paradas de ajuste y de descarte, y vínculos derivados de él. Cada vínculo se convierte en un efecto de keyframes sobre una `ScrollTimeline` con un rango en píxeles, y el navegador lo evalúa mientras desplaza.

JavaScript se ejecuta cuando el desplazamiento se asienta: en `scrollsnapchange` si el navegador lo tiene (Chromium) y, si no, en `scrollend`. Llamadas como `open()`, `expand()`, `goTo()` y `dismiss()` inician un `scrollTo` suave, que el navegador también anima fuera del hilo principal. Ratones y lápices no desplazan arrastrando en los navegadores, así que sus arrastres mueven la posición desde el script y sueltan en la parada más cercana con su velocidad. Toque, rueda, trackpad y teclado quedan en manos del navegador.

## Bottom sheet {#sheet}

[`bottomSheet()`](./web-platforms#sheet) acepta `execution: 'auto' | 'scroll' | 'gestures'`. El valor por defecto es `'gestures'`, así que los sheets existentes, sus relaciones de gestos y su resorte siguen funcionando. `'auto'` usa el desplazamiento nativo cuando el navegador tiene scroll snapping, `scrollend` y animaciones guiadas por desplazamiento, y el host contiene solo el panel y el backdrop opcional. En Safari y los demás navegadores WebKit de iPhone y iPad, también necesita un backdrop (consulta los [límites](#limits)). Si no, mantiene los gestos de puntero. `sheet.execution` informa el resultado: con `'auto'`, `'scroll'` en Chromium y Safari y `'gestures'` en Firefox, que no tiene `ScrollTimeline`. `'scroll'` solo exige scroll snapping y `scrollend`; sin scroll timelines, el backdrop sigue desde el script. `'gestures'` mantiene la implementación de puntero en todos los navegadores.

Usa `dragDismiss: 'lowest'` para exigir un nuevo arrastre después de bajar desde otra parada. El valor predeterminado es `'any'`. Ambos modos comparan la parada seleccionada con la altura mínima en píxeles CSS al iniciar el contacto. Los empates cuentan. Los cambios en `'content'` o en el contenedor pueden cambiar la parada más baja para el contacto siguiente. `dismissible: false` sigue impidiendo el cierre por el usuario. Escape, el fondo, las teclas del control y las llamadas programáticas conservan su comportamiento.

El desplazamiento nativo excluye el destino de cierre durante el arrastre o giro de rueda protegido. Los gestos de puntero dirigen el toque vertical al `scrollView` indicado y restauran su estilo al liberar el controlador. La opción no añade un bucle por fotograma. Consulta los [ejemplos de NativeScript](./bottom-sheet#drag-dismiss).

<Clip name="sheet-lowest-web" :width="920" caption="Chromium con gestos automatizados. Primero se usa desplazamiento nativo y después gestos de puntero. Un arrastre rápido en la lista baja el panel a 160 píxeles CSS. Otro desde el tirador lo cierra." />

La API, la geometría de los ajustes, las causas de cambio, las acciones de teclado, la devolución del foco, las áreas seguras, la cobertura del teclado virtual y el ciclo de vida son iguales en ambas ejecuciones. Ambas conservan un sheet creado dentro de un host oculto, como un `<dialog>` cerrado: se mide cuando el host aparece y entra con movimiento si se abre mientras está oculto o cuando el host aparece ([hosts ocultos](./web-platforms#sheet)). Con desplazamiento nativo:

- El host se convierte en el contenedor de desplazamiento mientras el sheet está abierto, con barras ocultas. Un host con backdrop recibe la entrada de puntero mientras el sheet está abierto, que el backdrop cubre de todos modos, y la deja pasar mientras el sheet está cerrado. Un host sin backdrop siempre la deja pasar, para que la página alrededor del panel siga siendo usable; el panel sigue recibiéndola. El panel se coloca bajo el host y toma la altura de la parada mayor, así que un contenido limitado por él, como un cuerpo con `overflow: auto`, se desplaza dentro del sheet. Una parada `'content'` sigue midiendo el contenido por su propia altura; un contenido sujeto a la altura del panel no puede avisar de que creció, así que llama a `sheet.remeasure()` después de ese cambio. Al desechar se restauran todos los estilos y atributos.
- Las curvas de ajuste y de desplazamiento suave del navegador asientan el sheet. `spring` no se usa.
- `onChange(point, 'drag')` informa la entrada de desplazamiento cuando se asienta, no mientras se mueve el dedo.
- Un `scrollView` dentro del panel se desplaza primero. Al llegar a su borde, el gesto siguiente mueve el sheet, porque los navegadores mantienen un solo contenedor por gesto. Con gestos de puntero, el resto del mismo contacto pasa al sheet.
- La rueda y el trackpad sobre el panel mueven el sheet. Un giro de rueda se asienta en la parada más cercana a donde llevó el sheet, como una liberación sin velocidad, así que un giro corto hacia la parada cerrada vuelve a la parada abierta. WebKit lleva la rueda a la siguiente parada en su dirección; Jolt redirige ese ajuste cuando empieza, y el sheet puede bajar unos píxeles antes.
- Una entrada justo después de una llamada solo la cancela si mueve el sheet. Un sheet que se abre permanece cerrado hasta que empieza su desplazamiento suave, aunque el navegador desplace para mostrar un elemento que acaba de recibir el foco, como el primer elemento enfocable tras `showModal()`, así que siempre entra con movimiento. Un sheet con `dismissible: false` que se asienta cerrado mientras se abre vuelve a la parada hacia la que se abría.
- Un cambio de tamaño o de contenido vuelve a medir el sheet. Conserva su parada, una llamada en curso va a la nueva posición de la parada y un arrastre de ratón continúa desde ella; la velocidad al soltar solo cuenta el movimiento posterior al cambio.
- Mientras el host no tiene caja, como un `<dialog>` cerrado o una pestaña con `display: none`, no puede desplazarse, así que las llamadas surten efecto de inmediato, como con gestos de puntero: `onDismiss` se ejecuta sin esperar al host, un sheet abierto conserva su parada y su `visibleHeight`, y un sheet abierto mientras está oculto entra con movimiento cuando el host aparece. Los navegadores restauran o reajustan el desplazamiento de un contenedor de desplazamiento cuando aparece; el sheet escribe su propio desplazamiento antes de ese primer frame, así que una entrada empieza en la posición cerrada y un sheet descartado mientras estaba oculto sigue cerrado, sin `onChange`. El paquete publicado 0.1.0-rc.27 puede pintar la parada abierta durante un frame antes de esa entrada y puede devolver un sheet descartado mientras el host estaba oculto ([#661](https://github.com/rafaelaugustos/jolt/issues/661)).
- `gestureRelations()` necesita reconocedores: relacionar un sheet con desplazamiento nativo lanza un error que indica `execution: 'gestures'`.
- Con movimiento reducido, las llamadas y las teclas saltan a la parada y el backdrop sigue la posición. El desplazamiento del usuario conserva el ajuste del propio navegador.

<Clip name="web-native-scrolling-hidden-host-chromium" :width="920" caption="Chromium 156 en macOS, clics de ratón mediante Playwright. A la izquierda, el código de 0.1.0-rc.27; a la derecha, esta versión. Un sheet con desplazamiento nativo en un dialog: la primera apertura, un cierre seguido de reabrir el dialog cerrado en la misma tarea y después cerrar, descartar y reabrir. Antes, el primer frame muestra la parada abierta, el cierre informa un arrastre hasta la parada abierta y de vuelta, y el último sheet vuelve abierto. El final repite la primera apertura a 1/8 de velocidad; el resto se reproduce a velocidad original." />

## Sheet más pequeño {#entries}

`@rafaelaugusto/jolt/web/bottom-sheet` incluye las dos ejecuciones, porque `'auto'` elige una al crear el sheet. Un sheet que siempre usa la misma ejecución puede importar `bottomSheet` desde una entrada que solo incluye esa. La función, sus opciones y su controlador son los mismos; `execution` puede omitirse o tomar el valor de la propia entrada, y cualquier otro valor lanza un `TypeError` que indica `./web/bottom-sheet`.

| Entrada                                 | `execution`                                      | Página con `createWebRuntime()` y un sheet |
| --------------------------------------- | ------------------------------------------------ | -----------------------------------------: |
| `@rafaelaugusto/jolt/web/bottom-sheet`  | `'gestures'` (por defecto), `'scroll'`, `'auto'` |                               60.8 KB gzip |
| `@rafaelaugusto/jolt/web/gesture-sheet` | `'gestures'` (por defecto)                       |                               52.8 KB gzip |
| `@rafaelaugusto/jolt/web/scroll-sheet`  | `'scroll'` (por defecto)                         |                               22.3 KB gzip |

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/scroll-sheet'

const sheet = bottomSheet(createWebRuntime(document), panel, {
  host,
  handle,
  backdrop,
  snap: [160, '75%'],
})
sheet.execution // 'scroll'
```

- `./web/scroll-sheet` no carga el motor Web ni los reconocedores de puntero. El sheet se ejecuta en el núcleo que devuelve `createWebRuntime()`, como `carousel()` y `swipeToDismiss()`; la misma página con un carrusel en lugar del sheet ocupa 17.8 KB. Cuando otra función ya cargó el motor, un sheet nuevo se ejecuta en el motor, como uno de `./web/bottom-sheet`. En ambos casos lo terminan `release(panel)`, su ámbito, quitar el panel o el host y `dispose()` del runtime. Como un carrusel, un sheet en el núcleo no aparece en `diagnostics()`. Como `execution: 'scroll'`, necesita scroll snapping y `scrollend` y lanza un error sin ellos; `'auto'` de `./web/bottom-sheet` vuelve a los gestos. Sin scroll timelines, como en Firefox, el backdrop sigue desde el script.
- `./web/gesture-sheet` deja fuera el sheet con desplazamiento nativo, los auxiliares de scroll snap y el plan de desplazamiento. Las relaciones de gestos y `spring` funcionan como con `./web/bottom-sheet`.
- `'auto'` sigue en `./web/bottom-sheet`. Elige mientras se ejecuta `bottomSheet()`, y el controlador que devuelve abre, informa `execution` y acepta relaciones de gestos al instante, así que la ejecución no elegida no puede cargarse después sin volver asíncrona la llamada.
- Nada cambió de lugar. Los imports de `./web/bottom-sheet` conservan su comportamiento y sus opciones; para incluir una sola ejecución, cambia solo el import. El paquete publicado 0.1.0-rc.27 solo tiene `./web/bottom-sheet` ([#681](https://github.com/rafaelaugustos/jolt/issues/681)).

## Carrusel {#carousel}

`carousel(motion, scroller, options)` convierte un contenedor horizontal en un carrusel con ajuste. Sus elementos hijos son las diapositivas, salvo que `items` las indique. Deje espacio al inicio y al final del contenedor, como un margen en la primera y la última diapositiva, para que las diapositivas de los bordes alcancen su alineación.

| Opción     | Por defecto | Significado                                                                                      |
| ---------- | ----------- | ------------------------------------------------------------------------------------------------ |
| `align`    | `'center'`  | Dónde queda la diapositiva en reposo: `'start'`, `'center'` o `'end'`.                           |
| `stop`     | `'normal'`  | `'always'` detiene un lanzamiento en la diapositiva siguiente.                                   |
| `effect`   | ninguno     | Por propiedad, valores `[away, rest]` o `[start, rest, end]` según la distancia hasta el reposo. |
| `label`    | ninguno     | Nombre accesible del carrusel.                                                                   |
| `keyboard` | `true`      | Las flechas siguen la dirección de lectura; Home y End van a la primera y la última diapositiva. |
| `onChange` | ninguno     | `(index, cause)`, con `cause` igual a `'drag'`, `'accessibility'` o `'program'`.                 |

`effect` acepta `opacity`, `x`, `y`, `scale`, `scaleX`, `scaleY`, `rotate`, `rotateX` y `rotateY`; los valores entre diapositivas vecinas se interpolan. El controlador expone `index`, `count`, `execution`, `goTo(index, { behavior })`, `next()`, `previous()`, `remeasure()`, `pause()`, `play()`, `cancel()` y `dispose()`. `execution` es `'scroll-timeline'`, o `'scheduler'` cuando los efectos siguen desde el script.

El contenedor recibe `aria-roledescription="carousel"`, la etiqueta opcional y una parada de tabulación. Las diapositivas siguen en el documento y en el orden de lectura; la aplicación define sus etiquetas, como "2 de 7". Los contenedores de derecha a izquierda se desplazan y paginan en su propia dirección. Con movimiento reducido, las llamadas saltan y los efectos espaciales se detienen; los de opacidad se mantienen.

## Deslizar para descartar {#swipe}

`swipeToDismiss(motion, row, options)` permite que una fila salga de lado. Su padre se convierte en el contenedor de desplazamiento y debe contener solo esa fila. La fila conserva su propia dirección de texto.

`direction` es `'left'`, `'right'` o `'both'` (por defecto). `fade` (por defecto `true`) desvanece la fila según la distancia. `onDismiss(direction)` se ejecuta cuando la fila se asienta fuera; elimine la fila ahí o llame a `reset()` para devolverla. El controlador también expone `dismissed`, `dismiss(direction?)`, `remeasure()`, `execution`, `pause()`, `play()`, `cancel()` y `dispose()`. Deslizar no debería ser la única forma de eliminar un elemento: dé a la fila una acción visible que llame a `dismiss()`.

## Cabeceras plegables {#headers}

En las versiones posteriores a 0.1.0-rc.27, [`scrollHeader`](./web-gestures#header) reproduce su plegado a partir de la posición de desplazamiento de la lista. La traslación de la portada, el parallax de la ilustración y los fundidos de los títulos grande y compacto pasan a ser efectos de keyframes en una `ScrollTimeline` sobre el rango de plegado. Siguen a la lista mientras el hilo principal está ocupado, y no se ejecuta script por fotograma mientras la lista se desplaza.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt/web/scroll'

const header = scrollHeader(motion, list, {
  header: cover,
  artwork,
  title,
  toolbarTitle,
  section,
  minimum: 64,
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  onRefresh: reload,
})
header.execution // 'scroll-timeline' en Chromium y Safari, 'scheduler' en Firefox
```

`execution` acepta `'auto'`, el valor por defecto, o `'scheduler'`. `'auto'` usa una scroll timeline donde el navegador la tiene. `'scheduler'` mantiene la implementación por fotogramas, que lee el desplazamiento en cada scroll y escribe los valores desde script. `header.execution` indica cuál se ejecuta. Las opciones, la geometría, `state`, las anclas, la actualización, el relevo del título y el ciclo de vida son iguales en ambas. En una scroll timeline:

- El título compacto toma el relevo en el mismo desplazamiento. Un `IntersectionObserver` avisa cuando el título grande llega al punto de relevo, así que la visibilidad de los títulos y el traspaso del foco no necesitan script mientras la lista se desplaza.
- Tirar para actualizar sigue ejecutándose desde script, porque una scroll timeline se detiene en el borde superior. Jolt enlaza el tirón con la cabecera solo mientras está fuera del reposo. El desplazamiento táctil queda en manos del navegador: la lista conserva `touch-action: auto`, y un toque que empieza con la lista arriba del todo y baja tira. Los ratones y los lápices tiran con el reconocedor de gestos, como antes.
- Con `onRefresh`, la cabecera define `overscroll-behavior-y: none` en la lista, para que ni la página ni el propio tirar para actualizar del navegador se queden con el tirón. Las ruedas y los toques en los bordes de la lista se detienen entonces en la lista en lugar de desplazar la página. Sin `onRefresh`, el encadenamiento del desplazamiento no cambia. Al desechar se restaura el estilo.
- `pause()` retiene la cabecera donde está mientras la lista sigue desplazándose, y `play()` la devuelve a la posición de desplazamiento.
- Con movimiento reducido, el parallax se detiene, y el plegado y los fundidos siguen a la lista, como antes.
- `preserveAnchor()`, `scrollToItem()` y `scrollToTop()` se ejecutan una vez desde script, como antes, y el navegador hace el desplazamiento.

<Clip name="web-native-scrolling-header-chromium" :width="920" caption="Chromium 156 en macOS, a velocidad original, con toque sintetizado por el protocolo de DevTools. Los desplazamientos táctiles pliegan y despliegan la cabecera, un tirón arriba actualiza, y las llamadas desplazan hasta una fila y de vuelta arriba. Después, dos cabeceras se desplazan hacia sus filas siguientes y el hilo principal se bloquea 2 s: la cabecera por fotogramas espera a que termine el bloqueo, y la cabecera en scroll timeline sigue a su lista durante él. No es una grabación de teléfono." />

<Clip name="web-native-scrolling-header-webkit" :width="920" caption="WebKit 27.2, el motor que usa Safari, en macOS a velocidad original. La rueda y el teclado pliegan y despliegan la cabecera, un tirón con el ratón actualiza, y sigue el mismo bloqueo de 2 s: la cabecera en scroll timeline sigue a su lista en el hilo de desplazamiento de WebKit." />

## Con el hilo principal ocupado {#measurements}

El [benchmark de fotogramas](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-14-native-scrolling.md) inicia un movimiento, bloquea el hilo principal 2 s y lee los fotogramas pintados con el screencast del navegador. Son tres ejecuciones por fila en un Apple M4 Max con Chromium 156 y WebKit 27.2 sin interfaz, y con toques reales en Chrome 133 de un emulador de Android 16 y en Safari de un simulador de iOS 27.0. El porcentaje es la parte del movimiento que ocurrió durante el bloqueo. El control es la implementación actual: gestos de puntero para el sheet y el carrusel, y la cabecera actualizada en cada fotograma (`execution: 'scheduler'`) para la cabecera.

| Movimiento                                  | Control | Desplazamiento nativo | Motion 15.0.2 | GSAP 3.15.1 |
| ------------------------------------------- | ------: | --------------------: | ------------: | ----------: |
| Llamada al sheet, Chromium                  |      0% |                  100% |        97–98% |          0% |
| Llamada al sheet, WebKit                    |    0–2% |               98–100% |          100% |       0–18% |
| Llamada al carrusel, Chromium               |     99% |                  100% |        97–98% |          0% |
| Llamada al carrusel, WebKit                 |    100% |               98–100% |          100% |       0–19% |
| Llamada a la cabecera, Chromium             |      0% |                  100% |          100% |          0% |
| Llamada a la cabecera, WebKit               |      0% |                  100% |       94–100% |          0% |
| Lanzamiento táctil del sheet, Chromium      |   6–12% |                80–84% |            6% |          6% |
| Lanzamiento táctil del carrusel, Chromium   |      4% |                89–90% |            4% |        4–6% |
| Lanzamiento táctil de la cabecera, Chromium |  37–63% |                54–56% |        35–57% |         37% |
| Toque en el sheet, Chrome en Android        |   0–10% |                15–51% |            0% |          0% |
| Toque en el carrusel, Chrome en Android     |      0% |                41–64% |            0% |       0–17% |
| Toque en el sheet, Safari en iOS            |      0% |                 0–66% |            0% |          0% |
| Toque en el carrusel, Safari en iOS         |      0% |                 1–69% |            0% |          0% |

Todas las ejecuciones con desplazamiento nativo y scroll timeline en Chromium y WebKit llegaron a su parada antes de que terminara el bloqueo; el resto del recorrido de un lanzamiento táctil ocurrió antes de que empezara. En el lanzamiento táctil de la cabecera, la cabecera actualizada en cada fotograma y GSAP se movieron en los dos primeros fotogramas del bloqueo y luego se quedaron quietas unos 1.975 ms mientras la lista seguía desplazándose; la cabecera con scroll timeline y Motion llegaron a la cabecera plegada dentro del bloqueo. La llamada del carrusel con gestos de puntero usa `animate()`, que el navegador también ejecuta fuera del hilo principal, igual que las llamadas de Motion. Los arrastres con eventos de puntero esperan al hilo principal en todas las bibliotecas, también en los teléfonos. La máquina estaba muy cargada (medias de carga entre 700 y 1.010), lo que hace ruidosas las filas de los teléfonos; un 0% allí, con el movimiento parando después del bloqueo, significa que el movimiento lo esperó. La página del benchmark describe el método, los resultados de rueda y de Firefox, las ejecuciones en teléfonos y los límites.

## Toque en teléfonos {#touch}

Playwright no controla navegadores de teléfono, así que `benchmarks/native-scrolling/devices.py check` maneja la fixture de prueba con la entrada táctil del propio sistema operativo: arrastres y toques de XCUITest en Safari de un simulador de iOS, y entrada de `adb` en Chrome de un emulador de Android. Cada paso comprueba el estado que deja su gesto:

- Sheet: un toque lo abre; un arrastre en su lista desplaza la lista y mantiene la parada, y luego la devuelve arriba; un arrastre en el asa expande el sheet; un lanzamiento hacia abajo desde el principio de la lista mueve el sheet hacia abajo; un toque en el backdrop lo cierra. Un sheet sin backdrop usa gestos de puntero en Safari y desplazamiento nativo en Chrome, y un lanzamiento en su asa lo cierra.
- Carrusel: un deslizamiento lento de más de medio slide avanza uno, un lanzamiento avanza más, un deslizamiento lento hacia atrás retrocede uno, uno más corto vuelve a su slide, y un arrastre vertical lo deja en su sitio.
- Deslizar para descartar: las filas en reposo son totalmente opacas; los lanzamientos a izquierda y derecha descartan filas; un deslizamiento corto y lento y un arrastre vertical dejan la fila en su sitio.
- Cabecera: un arrastre lento mueve la portada con la lista, un lanzamiento táctil la pliega en su scroll timeline, los lanzamientos hacia abajo la devuelven arriba sin actualizar, un tirón corto arriba no hace nada y uno más largo actualiza una vez.

| Navegador                                         | Comprobaciones superadas |
| ------------------------------------------------- | -----------------------: |
| Safari en un simulador de iOS 27.0, iPhone 17 Pro |                  27 / 27 |
| Chrome 133 en un emulador de Android 16, Pixel 7  |                  27 / 27 |

<Clip name="web-native-scrolling-touch-ios" caption="Safari en un simulador de iPhone 17 Pro, iOS 27.0, velocidad original, una toma con toques de XCUITest. Un toque abre el sheet; los arrastres lo expanden, desplazan su lista y lo bajan, y un toque en el backdrop lo cierra. Después ambos sheets reciben la misma llamada y el hilo principal se bloquea 2 s: el sheet con desplazamiento nativo se mueve durante el bloqueo. Un carrusel cambia de slide, dos filas se deslizan fuera, la cabecera se pliega, vuelve y se actualiza, y dos cabeceras se desplazan durante un bloqueo. Grabación en el simulador, no en un iPhone físico." />

<Clip name="web-native-scrolling-touch-android" caption="Chrome 133 en un emulador de Pixel 7, Android 16, velocidad original, con entrada táctil de adb y el indicador de toques activado. Las mismas escenas, cada una grabada desde el host del emulador como su propia toma y unidas en orden. Grabación en el emulador, no en un teléfono físico." />

La primera ejecución en Safari mostró que un arrastre en el asa de un sheet desplazaba la página en lugar del sheet. Un sheet con backdrop ahora da la entrada de puntero a su host mientras está abierto, y `'auto'` mantiene los gestos de puntero para un sheet sin backdrop en ese navegador ([límites](#limits)). La primera grabación en Chrome mostró filas de deslizar invisibles, que las comprobaciones habían aprobado: Chrome 133 en Android leía el rango en píxeles de una scroll timeline en píxeles del dispositivo, lo que también plegaba la cabecera demasiado pronto. Jolt ahora escribe esos rangos con `calc()`, que Chrome lee en píxeles CSS, y las comprobaciones cubren la opacidad de las filas y la posición de la portada durante un arrastre lento. Son un simulador y un emulador en un Mac compartido, no teléfonos físicos; la imagen del emulador trae Chrome 133.

## Límites {#limits}

- El navegador elige las curvas de ajuste y de desplazamiento suave; varían entre motores y difieren de los resortes nativos. Jolt no promete píxeles idénticos.
- WebKit en Linux (WebKitGTK y WPE, el motor que usa el WebKit de Playwright en Linux) no desplaza el host de un sheet sin backdrop con la rueda sobre el panel, porque ese host mantiene `pointer-events: none`. El tacto, el teclado y las llamadas siguen moviéndolo, y Safari en macOS e iOS lo desplaza. Un sheet con backdrop da la entrada de puntero a su host mientras está abierto, así que la rueda también lo desplaza allí. Usa `'gestures'` en un sheet sin backdrop si te importa un navegador WebKit en Linux.
- Firefox 157 no tiene `ScrollTimeline`. Con `'auto'`, los sheets mantienen los gestos de puntero, los efectos del carrusel y del deslizar siguen desde el script mientras Firefox desplaza en su propio hilo, y una cabecera plegable sigue a su lista desde script en cada fotograma.
- Safari y los demás navegadores WebKit de iPhone y iPad no inician un desplazamiento táctil en un contenedor con `pointer-events: none`, ni siquiera desde un hijo que recibe la entrada de puntero. Un sheet con backdrop da la entrada de puntero a su host mientras está abierto, así que su panel desplaza el sheet en esos navegadores. Un sheet sin backdrop mantiene los gestos de puntero con `'auto'` en ellos. Con `'scroll'` y sin backdrop, su panel no lo mueve al tacto allí, mientras que un `scrollView` dentro de él sigue desplazándose y pasa el desplazamiento al llegar a su borde.
- Solo Chromium tiene `scrollsnapchange`; los demás navegadores informan en `scrollend`.
- Los navegadores vuelven a ajustar la posición tras cambios de diseño. Jolt inicia el desplazamiento suave de una llamada un fotograma después de cambiar su propia geometría, y el de un sheet que se abre dos fotogramas después de la llamada, cuando el navegador ya mostró un elemento que acaba de recibir el foco. Reanuda uno que se detiene antes de tiempo y devuelve la posición al usuario ante una entrada de puntero, rueda o tecla que mueva el contenedor.
- WebKit decide el ajuste de la rueda en su hilo de desplazamiento. Jolt lo redirige desde el hilo principal, así que una tarea larga retrasa la corrección. El sheet solo se cierra cuando la propia rueda pasó la mitad del camino hacia la parada cerrada.
- Los arrastres de ratón y lápiz se ejecutan en el hilo principal, igual que tirar para actualizar en una cabecera plegable. El plegado, el parallax y los fundidos de la cabecera no.
