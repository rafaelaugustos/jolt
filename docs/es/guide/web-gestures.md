# Gestos, zoom y scroll Web

Disponible en **0.1.0-rc.16**. Consulte [contratos de movimiento](./motion-contracts) para gestos/velocidad y novedades SwiftUI, y [colecciones y scroll](./collections-scroll) para transferencia continua, CollectionView y reordenación horizontal/RTL.

Funciones disponibles desde **0.1.0-rc.9**, seguidas en #340–#345. Las seis capacidades comparten el runtime del documento y sus ámbitos. La entrada Web no depende de NativeScript ni de frameworks. Los vídeos nativos son referencias conservadas, no grabaciones de esta implementación Web.

Crea el runtime después del montaje. Las coordenadas usan píxeles CSS, la rotación grados y la velocidad unidades por segundo. Mantén la superficie de entrada sin transforms y anima un hijo; se conserva la frontera de coordenadas renderizadas/top-layer. La aplicación controla marcado, semántica, datos y navegación.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { motionValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
const scope = motion.scope()
const x = motionValue(scope, 0)
```

## Arrastre inercial y valores {#drag}

Activa `release: "decay"` para reutilizar el solver nativo: fricción, snap proyectado y recuperación en los límites. `rubberband` añade resistencia fuera de ellos. El comportamiento predeterminado existente sigue regresando con spring a la posición inicial o al snap. `value` con un eje controla un valor prestado; sin él, mueve el elemento de entrada. dragging/settling/position/animation/paused/disposed y los callbacks de inicio, movimiento, liberación, cancelación y reposo describen su ciclo de vida. Cancelar congela el movimiento propio; dispose conserva el valor prestado. La reproducción finita de elementos usa WAAPI.

```ts
const dragging = drag(scope, handle, {
  axis: 'x',
  value: x,
  release: 'decay',
  bounds: { left: -200, right: 200 },
  rubberband: true,
  friction: 0.998,
  snap: [-200, 0, 200],
  onRelease: ({ animation }) => animation.finished.then(onFinished),
})
dragging.pause()
dragging.play()
dragging.cancel()
```

<Clip name="web-gestures-drag-chromium" :width="760" caption="Chromium en macOS: arrastre y liberación reales, inercia limitada y valor prestado. Velocidad original." />

`predict: true` dibuja el elemento en la posición prevista por el navegador, la última entrada de `getPredictedEvents()`, mientras el puntero se mueve. `onMove`, la velocidad de liberación, el snap y la liberación usan el puntero real, como en el [arrastre nativo](./drag#prediction). Chromium devolvió predicciones para el ratón en nuestras pruebas. Las versiones de Firefox y WebKit que incluye Playwright 1.64 tienen el método pero no devolvieron eventos previstos, así que el elemento sigue el puntero real en ellas; un navegador sin el método se comporta igual. La predicción viene desactivada por defecto.

<Clip name="web-gestures-predict-chromium" :width="760" caption="Chromium en macOS, ratón real mediante Playwright: el mismo círculo y zigzag con la predicción desactivada y luego activada. El anillo es el puntero real. Velocidad original; grabación web." />

<Clip name="drag-ios" caption="Referencia del simulador iOS: drag nativo existente con límites, resistencia y snap. Entrada nativa real; reproducción conservada." />

### Un eje con resorte en el núcleo Web

Disponible desde la versión 0.1.0-rc.29. El arrastre mueve un valor numérico compartido. El controlador usa píxeles CSS y respeta la preferencia de movimiento reducido al soltar. El motor completo puede cargarse durante el gesto. Use `input.cancel()` para interrumpirlo y `input.dispose()` para liberar el controlador. El valor conserva su propietario. Para la inercia o dos ejes, use `drag` de `/web/gestures`.

```ts
import { dragValue } from '@rafaelaugusto/jolt/web/value-drag'
import { bind } from '@rafaelaugusto/jolt/web/values'

bind(scope, card, { x })
const input = dragValue(scope, card, { axis: 'x', value: x, snap: [0, 160] })
```

<Clip name="value-drag-web" :width="568" caption="Chromium en macOS. Un ratón automatizado lleva el bloque a cada extremo. El teclado lo mueve a la derecha y al centro." />

## Contactos compuestos {#contacts}

En el núcleo Web, importa solo `gestures` desde `@rafaelaugusto/jolt/web/gestures`. El controlador conserva los contactos y las relaciones cuando una función como el arrastre activa el motor. Mantén fija el área de entrada y mueve el elemento hijo centrado. Ofrece zoom con botones o teclado.

Pan, pinch y rotación se reconocen juntos. Añadir o retirar contactos reajusta las medidas sin saltos del centroide. Los valores se observan sin renders del framework; settleTo/jumpTo/updateBounds y pause/play/cancel/dispose controlan la interacción. Pan acepta eje, threshold, failOffset y límites, incluso una función de la posición. Un tap espera cuando hay doble tap. El foco usa coordenadas CSS de la viewport. Solo se programan frames con entrada o movimiento activo.

```ts
const gesture = gestures(scope, inputSurface, {
  pan: true,
  pinch: { min: 0.5, max: 4 },
  rotate: true,
  onTap: select,
  onDoubleTap: reset,
})
bind(scope, card, {
  x: gesture.x,
  y: gesture.y,
  scale: gesture.scale,
  rotate: gesture.rotate,
})
gesture.settleTo({ x: 0, y: 0, scale: 1, rotate: 0 })
```

El zoom con la rueda viene desactivado y requiere la pinza. `wheel: true` acepta desplazamientos verticales sobre el área. `wheel: 'ctrl'` solo acepta Ctrl+rueda, incluida la pinza del panel táctil cuando el navegador la envía así. Solo se consume un evento cancelable que cambie la escala. Fuera del área, sobre controles excluidos o al alcanzar el límite, el navegador conserva el desplazamiento. El cursor ancla los ejes activos. La secuencia termina tras 120 ms sin eventos e indica cero contactos físicos. Una línea equivale a 16 píxeles CSS y una página a la altura del área.

`pan.resistance` va de 0 (límite rígido) a 1 y suaviza el exceso antes del retorno por resorte. Úsalo sin transferencia al desplazamiento anidado. La velocidad al soltar se expresa en píxeles CSS por segundo. Un nuevo contacto interrumpe el retorno. Con movimiento reducido el ajuste es inmediato. Redimensionar, desactivar o cancelar termina el gesto. Libera el ámbito para quitar los escuchadores y temporizadores.

```ts
import { gestures } from '@rafaelaugusto/jolt/web/gestures'

const crop = gestures(scope, viewport, {
  pan: {
    resistance: 0.45,
    bounds: ({ scale }) => {
      const dx = (viewport.clientWidth * (scale - 1)) / 2
      const dy = (viewport.clientHeight * (scale - 1)) / 2
      return { left: -dx, right: dx, top: -dy, bottom: dy }
    },
  },
  pinch: { min: 1, max: 4 },
  wheel: 'ctrl',
})
```

<Clip name="web-core-gestures" :width="840" caption="Chromium en macOS con entrada automatizada. Una hora inválida hace temblar el campo y solicita vibración. Siguen la pinza con dos contactos, el arrastre con resistencia, el zoom con rueda y la corrección de la hora. El vídeo de escritorio no demuestra vibración física." />

<Clip name="web-gestures-gesture-chromium" :width="760" caption="Chromium en macOS: dos contactos confiables mediante CDP, pinch/rotación, continuación con un dedo y doble tap. Automatización del navegador, no hardware táctil físico." />

<Clip name="gesture-composition-ios" caption="Referencia del simulador iOS: composición nativa simultánea de contactos y taps. No mide un dispositivo físico." />

## Panel y scroll anidado {#scroll}

Declara un pan limitado de un solo eje y su descendiente de scroll. Primero se expande el panel y después se desplaza el contenido; al invertir, se vacía el scroll anidado antes de colapsar. Cada delta se consume una sola vez y la liberación usa decay. El eje horizontal contempla offsets RTL. Rueda, teclado y foco conservan el scroll del navegador. El eje táctil coordinado lo controla Jolt: Pointer Events decide touch-action antes del contacto; cambiar CSS durante el gesto no devuelve el pan al navegador. Los campos mantienen sus interacciones.

```ts
const gesture = gestures(scope, inputSurface, {
  pan: { axis: 'y', bounds: { top: 0, bottom: 240 } },
  initial: { y: 240 },
  scroll: { element: content },
})
bind(scope, panel, { y: gesture.y })
```

<Clip name="web-gestures-scroll-chromium" :width="760" caption="Chromium en macOS: un contacto expande, desplaza e invierte sin levantar; después se usa la rueda del navegador." />

<Clip name="gesture-handoff-ios" caption="Referencia del simulador iOS: transferencia nativa entre panel y contenido en un contacto." />

## Zoom y cierre de imágenes {#zoom}

Usa una caja de imagen centrada en su padre directo, normalmente `width:100%; height:100%; object-fit:contain`. Su contribución de transform es independiente. Pinch focal, pan limitado, doble tap, rueda, teclas +/−/0/flechas y Escape comparten controlador; los atajos de zoom de página siguen en el navegador. ready/error/state describen carga, geometría y estado. Backdrop/chrome opcionales usan opacidad independiente. El cierre es una intención protegida: la aplicación navega y los cancel/complete obsoletos devuelven false.

Una foto en un host oculto, como un `<dialog>` cerrado o una pestaña con `display: none`, conserva su controlador, su pose y las contribuciones de backdrop/chrome. Mientras la viewport no tiene tamaño, `ready` es false, `zoomTo()` y `reset()` no hacen nada y una animación en curso se detiene donde está; el controlador vuelve a medir cuando la viewport tiene tamaño. Una foto creada en un dialog cerrado se configura cuando el dialog se abre. Quitar la imagen o la viewport sigue desechándola. El paquete publicado 0.1.0-rc.27 la desecha en el siguiente cambio del documento después de que el host se oculta ([#662](https://github.com/rafaelaugustos/jolt/issues/662)).

```ts
const photo = zoomable(scope, image, {
  viewport,
  scale: [1, 5],
  doubleTap: 2.5,
  backdrop,
  chrome,
  onDismiss(intent) {
    closeRoute().then(
      (closed) => (closed ? intent.complete() : intent.cancel()),
      () => intent.cancel(),
    )
  },
})
photo.zoomTo(2, { x: 180, y: 120 })
photo.reset()
```

**Corregido en 0.1.0-rc.18.1 (#537):** `onSettled` puede destruir el controlador de la foto de forma síncrona, incluso con `backdrop` y `chrome` conectados. Es seguro después de `reset(false)`, al terminar la animación normal y al finalizar con movimiento reducido. El controlador detiene el trabajo restante cuando el callback lo destruye; con esta corrección no hace falta aplazarlo mediante una microtarea. La aplicación sigue siendo responsable de cerrar el visor y puede crear un controlador nuevo al abrirlo otra vez.

<Clip name="web-gestures-zoom-close-chromium" :width="760" caption="Chromium 156 en macOS: clics reales amplían la foto, cierran directamente desde onSettled tras un reset instantáneo, animado y con movimiento reducido, y vuelven a abrirla. Backdrop y chrome conectados. Velocidad original; grabación del navegador, no es evidencia nativa ni de un dispositivo físico." />

<Clip name="web-gestures-zoom-chromium" :width="760" caption="Chromium en macOS: doble tap, pan, pinch confiable, reset, cierre cancelado y teclado." />

<Clip name="photo-zoom-ios" caption="Referencia del simulador iOS: pinch, pan, reset y cierre cancelado de la imagen nativa." />

## Cabecera, anclas y actualización {#header}

Declara portada, imagen/títulos/sección fija opcionales y el contenedor real de scroll. Jolt controla un espaciador desmontable y contribuciones de movimiento. La altura mínima puede medirse dinámicamente. preserveAnchor conserva una fila visible por clave durante cambios síncronos o asíncronos; si desaparece, usa una posición superviviente. scrollToItem/scrollToTop/remeasure y los controles comparten fuente. Los títulos transfieren visibilidad y foco. El refresh opcional tiene una única promise, umbral, cancelación y error/reintento. commit comprueba la solicitud antes del cambio y de restaurar el ancla. Un cambio asíncrono debe comprobar cancelled antes de escribir después de un await. Cancelar resuelve inmediatamente el resultado.

En las versiones posteriores a 0.1.0-rc.27, el plegado, el parallax y los fundidos de los títulos se ejecutan en una scroll timeline donde el navegador la tiene, así que siguen a la lista mientras el hilo principal está ocupado. `execution: 'scheduler'` mantiene la implementación por fotogramas, y `header.execution` indica `'scroll-timeline'` o `'scheduler'`. Con `onRefresh`, la lista recibe `overscroll-behavior-y: none`. Consulta [desplazamiento nativo](./web-native-scrolling#headers).

Una cabecera en un host oculto, como un `<dialog>` cerrado o una pestaña con `display: none`, conserva sus bindings y su última geometría, y vuelve a seguir la fuente de desplazamiento cuando el host aparece. Su entrada no está disponible mientras está oculta, así que el siguiente cambio del documento cancela un tirón o una actualización en curso. Una cabecera creada en un host oculto necesita un `expanded` explícito, porque la portada no tiene altura medida allí. Quitar la fuente o una superficie sigue desechándola. El paquete publicado 0.1.0-rc.27 libera los bindings de la cabecera en el siguiente cambio del documento después de que el host se oculta, así que deja de seguir el desplazamiento sin desecharse ([#662](https://github.com/rafaelaugustos/jolt/issues/662)).

```ts
const header = scrollHeader(scope, scroller, {
  header: cover,
  artwork,
  title,
  toolbarTitle,
  section,
  expanded: () => cover.offsetHeight,
  minimum: () => toolbar.offsetHeight,
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  async onRefresh(context) {
    const next = await fetchRows()
    await context.commit(() => replaceRows(next))
  },
  onRefreshError: showRetry,
})
await header.preserveAnchor(() => insertRows())
header.scrollToItem('album-6')
header.cancelRefresh()
```

<Clip name="web-gestures-header-chromium" :width="760" caption="Chromium en macOS: colapso, inserción anclada, pull/release, error/reintento y finalización. Vídeo revisado tras corregir las unidades de velocidad." />

<Clip name="scroll-header-refresh-ios" caption="Referencia de iPhone 17 Pro físico / iOS 27.2: actualización nativa, fallo/reintento y anclas. Grabación original conservada; no muestra el backend Web." />

## Reordenación interactiva por identidad {#reorder}

La aplicación aporta claves string/number estables y elementos DOM realizados, y confirma el movimiento por identidad. Jolt previsualiza vecinos de distinta altura en layers privados y usa FLIP para reconciliar el renderer. Se conservan transforms y press externos. Hay mouse, pulsación larga, scroll de borde y controles de teclado. Prefiere handles dedicados para preservar el scroll normal del contenido. Espacio/Enter inicia o confirma; flechas/Home/End mueven; Escape cancela. move/moveTo/moveUp/moveDown comparten commit. Cambios de datos, identidad, geometría y lifecycle cancelan trabajo obsoleto. El controlador no implementa renderizado de datos ni virtualización.

```ts
const ordering = reorder(scope, list, {
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  handle: '[data-reorder-handle]',
  onCommit: ({ key, beforeKey }) => moveItemBefore(key, beforeKey),
  edge: { size: 72, speed: 640 },
})
ordering.moveDown('album-1')
ordering.move('album-1', null)
ordering.refresh()
```

<Clip name="web-gestures-reorder-chromium" :width="760" caption="Chromium en macOS: reordenación con mouse, teclado, scroll de borde y movimiento programático mediante controles reales." />

<Clip name="reorder-ios" caption="Referencia del simulador iOS: reordenación nativa con distintas alturas, botones y scroll de borde. Grabación conservada." />

## Ciclo de vida y evidencias {#lifecycle}

Los controladores admiten dispose y pausa/reanudación por ámbito. En Vue, usa `useWebMotion(ref).use((scope, element) => ...)` para sustitución de refs, KeepAlive y desmontaje, separando la entrada del elemento animado. Movimiento reducido conserva el destino evitando springs opcionales. El scheduler queda inactivo cuando no hay trabajo; esto no promete FPS ni sustituye la semántica de la aplicación.

Ejecuta `npm run web:gestures:typecheck`, `npm run web:gestures:test` y `npm run web:gestures`. Las pruebas separan reconocimiento sintético y multitouch confiable de Chromium. Consulta el [informe](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/web-gestures.md). La adopción Mavis sigue en [#234](https://github.com/getcortexlabs/mavis-ui/issues/234), [#235](https://github.com/getcortexlabs/mavis-ui/issues/235), [#236](https://github.com/getcortexlabs/mavis-ui/issues/236) y [#237](https://github.com/getcortexlabs/mavis-ui/issues/237).
