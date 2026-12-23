# Grafos de interacción

Un grafo de interacción describe un gesto como datos: las entradas alimentan valores, los valores mueven propiedades de las vistas y solo los eventos que declaras llegan a tu código. `interaction()` compila una interacción de un documento de movimiento en un programa compacto y lo entrega a un ejecutor por plataforma. iOS lo ejecuta en Objective-C sobre el display link, Android en Java sobre el Choreographer y la Web en el bucle de fotogramas del runtime. El tacto, los resortes, la velocidad al soltar, los puntos de anclaje, los límites, los mapeos y los bindings permanecen en ese ejecutor; JavaScript no se llama en cada fotograma.

Disponible desde **0.1.0-rc.24**, seguido en #636. Los destinos fijados por la app, los eventos de soltar y de reposo, las entradas de pinch, rotación y puntero, las relaciones entre gestos, `panFromPress` y las acciones de accesibilidad (#671, formato de programa 2) están disponibles desde **0.1.0-rc.28**. Las API `press()`, `drag()`, `gestures()` y `bottomSheet()` existentes no cambian; consulta [migración desde las API de sesión](#migration).

## Describe la interacción {#document}

Una interacción vive en `interactions` dentro de un documento de movimiento de la versión 1. Los slots como `card` nombran vistas; tú proporcionas las vistas al ejecutarla. Las cantidades son números o referencias `{ param, scale }` a `parameters`, y un parámetro cuyo valor por defecto es `null` debe proporcionarse.

```ts
import type { MotionDocument } from '@rafaelaugusto/jolt/interaction'

export const dragSnap: MotionDocument = {
  version: 1,
  parameters: { width: null },
  interactions: {
    card: {
      inputs: { pan: { kind: 'pan', target: 'card', axis: 'x' } },
      values: {
        x: {
          kind: 'drag',
          input: 'pan',
          axis: 'x',
          bounds: [0, { param: 'width' }],
          rubberband: 0.55,
          release: {
            snap: [0, { param: 'width', scale: 0.5 }, { param: 'width' }],
            friction: 0.998,
            spring: 'snappy',
          },
        },
      },
      bindings: [{ target: 'card', property: 'x', value: 'x' }],
    },
  },
}
```

| Parte    | Compatible                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entradas | `pan` (`target`, `handle` opcional, `axis` `x`, `y` o `both`) con `x`, `y`, `velocityX`, `velocityY`, `active`, `pointerX` y `pointerY`; `press` (`target`) con `pressed`, que vale 0 o 1; `pinch` (`target`) con `scale`, `velocity` y `active`; `rotate` (`target`) con `rotation` en grados, `velocity` y `active`. `scroll` es válido en un documento, pero `interaction()` lo rechaza; las hojas y carruseles guiados por scroll usan el [desplazamiento nativo](./web-native-scrolling). |
| Valores  | `drag` sigue un eje del pan, la escala de un pinch o una rotación, con `initial`, `bounds`, `rubberband`, `release` opcionales y, para un pan, `start: 'pointer'`. `spring` sigue otro valor o canal con una curva de resorte con nombre o en línea. `program` evalúa un programa escalar sobre otros valores.                                                                                                                                                                                 |
| Bindings | `x`, `y`, `scale` (se expande a `scaleX` y `scaleY`), `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY` y `opacity`, cada uno opcionalmente a través de un `map` lineal por tramos con `clamp`. Las propiedades de layout no se pueden vincular, así que un grafo nunca provoca layout mientras se ejecuta.                                                                                                                                                                                   |
| Eventos  | `{ value, crosses, direction }` se dispara cuando un valor cruza una cantidad: `up` mientras aumenta, `down` mientras disminuye, `any` en ambos sentidos. `{ value, on: 'release' }` se dispara cuando un dedo suelta un valor de drag, con el punto que eligió su regla de soltar. `{ value, on: 'settle' }` se dispara una vez cuando ese valor queda en reposo. Los handlers reciben el valor.                                                                                              |

Las posiciones son DIP en NativeScript y píxeles CSS en la Web, la rotación usa grados, la escala es un factor, las velocidades son unidades por segundo y `friction` es el decaimiento por milisegundo. El mismo documento compila en todas las plataformas; solo cambia el ejecutor.

## Soltar, interrumpir y cancelar {#release}

Al soltar un drag, el ejecutor proyecta hasta dónde lo llevaría su velocidad, `position + velocity / (1000 × −ln friction)`, y lo anima con un resorte hasta el punto de `snap` más cercano, conservando la velocidad al soltar. Sin `snap`, lo anima con un resorte hasta la posición proyectada, dentro de `bounds`.

`dismiss` sale hacia `to` y emite su `event` cuando el valor ha pasado el punto más externo en la dirección de la soltura por `distance`, o cuando está en ese punto o más allá y se mueve hacia él a `velocity` o más. Un par en `to` es `[hacia valores menores, hacia valores mayores]`. La fila de deslizar para descartar de abajo usa un par; la hoja usa un único borde inferior.

Un nuevo contacto sobre un valor en movimiento lo detiene bajo el dedo y toma el control. Un contacto que termina antes de que el pan se active deja que el valor siga hacia su destino anterior. `cancel()`, una cancelación del sistema y la suspensión de la app terminan todos los contactos: los drags vuelven al punto más cercano a donde empezaron, sin velocidad. Con movimiento reducido, los resortes saltan a su destino; los eventos se siguen disparando.

Un evento `release` se dispara en el momento de soltar, antes de que el valor se mueva, para que la app acepte o rechace el punto mientras el resorte sigue en camino. Un contacto cancelado no envía ninguno. Un evento `settle` se dispara una vez por soltura o [destino fijado por la app](#control), cuando el valor está en reposo y ningún dedo está en su entrada; un nuevo contacto o destino antes de eso lo sustituye. Los cruces se siguen disparando durante el drag. Un valor tiene como máximo un evento `release` y un evento `settle`.

## Contrólalo desde la app {#control}

`to(name, target, { velocity, animated })` mueve un valor de drag a un destino con el propio resorte de soltar del valor. El destino se limita a `bounds`. Un resorte que ya se mueve conserva su velocidad salvo que `velocity` la sustituya, así que cambiar de destino es continuo, y `animated: false` salta directamente. Un valor bajo un dedo deja el dedo; el resto de ese contacto continúa. `to()` es una llamada al ejecutor, que luego ejecuta el resorte como en una soltura: nada de JavaScript por fotograma, ningún evento `release` y un evento `settle` al quedar en reposo. `velocity(name)` lee la velocidad actual de un valor.

Esto convierte un grafo en un componente controlado: las pestañas se mueven con botones y con un drag, la app decide qué punto se acepta, y un cambio rechazado vuelve con un resorte.

```ts
const pager = interaction(
  tabs,
  'tabs',
  { pager: pagerView, track, indicator },
  {
    parameters: { width, tabWidth: width / 4 },
    on: {
      change(value) {
        const chosen = Math.round(-value / width)
        if (!canLeave(index))
          pager.to('x', -index * width) // vuelve con un resorte
        else index = chosen
      },
      settle: (value) => console.log('en reposo en', value),
    },
  },
)
next.on('tap', () => pager.to('x', -++index * width))
```

El documento `tabs` tiene un pan en `pager`, un valor de drag `x` con cuatro puntos de anclaje, bindings para la pista y el indicador, y `change: { value: 'x', on: 'release' }` y `settle: { value: 'x', on: 'settle' }`. La misma llamada existe en la Web.

## Pinch, rotación y el puntero {#inputs}

Una entrada `pinch` o `rotate` alimenta un valor de drag igual que un eje de pan: el valor se multiplica por cada factor de pinch o suma cada paso de rotación, y aplica sus `bounds`, `rubberband` y regla de `release` cuando se levantan los dedos. Un recortador de fotos desplaza, amplía entre 1 y 4 y ancla su ángulo a cuartos de vuelta:

```ts
values: {
  x: { kind: 'drag', input: 'pan', axis: 'x', bounds: [-150, 150], rubberband: 0.4, release: { spring: 'smooth' } },
  scale: { kind: 'drag', input: 'pinch', bounds: [1, 4], rubberband: 0.3, release: { spring: 'smooth' } },
  angle: { kind: 'drag', input: 'turn', release: { snap: [-180, -90, 0, 90, 180], spring: 'smooth' } },
},
events: {
  zoomed: { value: 'scale', on: 'settle' },
  turned: { value: 'angle', on: 'release' },
},
```

Las entradas de la misma vista se reconocen juntas: dos dedos desplazan su punto medio, amplían y giran a la vez. Un pinch empieza cuando la distancia entre los dos primeros contactos cambia 8 puntos, y una rotación cuando recorren 8 puntos alrededor de su punto medio; en iOS, `UIPinchGestureRecognizer` y `UIRotationGestureRecognizer` aplican sus propios umbrales. Ambos terminan cuando se levanta uno de esos dos contactos.

`pointerX` y `pointerY` son la posición del contacto en la vista del pan, desde su esquina superior izquierda y en las unidades de la vista; con varios contactos, su punto medio. Se actualizan desde que el dedo toca, antes de que el pan se active. Un valor de drag con `start: 'pointer'` salta al puntero al tocar y lo sigue, así que un divisor o una barra de búsqueda empieza bajo el dedo. Un toque lo suelta donde cayó, con un evento `release`; un toque cancelado lo devuelve a donde estaba.

## Relaciones entre gestos {#relations}

Las entradas de un grafo son extremos de relación para [`gestureRelations()`](./motion-contracts#gesture-relationships), así que un grafo puede esperar, bloquear o ejecutarse junto con el drag de una hoja, el pinch de `gestures()`, `drag()`, `press()`, `zoomable()` o `reorder()`. Pasa la interacción con un `kind` (`pan`, `pinch`, `rotate` o `tap` para una entrada `press`) cuando tenga una entrada de ese tipo, o `interaction.input(name)` para una entrada concreta:

```ts
gestureRelations([
  { gesture: pager.input('swipe'), other: chipDrag, relation: 'waitFor' },
  { gesture: cropper, kind: 'pinch', other: sheet, relation: 'block' },
])
```

Las relaciones duran hasta que se descartan o se descarta la interacción, y sobreviven a `update()`. En las plataformas nativas conectan los propios reconocedores del grafo.

## Accesibilidad {#accessibility}

`accessibility` convierte la vista de un slot en un control ajustable para un valor de drag. Incrementar y decrementar van al punto siguiente y al anterior, activar va a `activate`, y cada cambio pasa por `to()` y llama al handler de `release` del valor como lo haría un dedo al soltar, así que la lógica de aceptación de la app también se ejecuta para la entrada asistiva. La vista pasa a ser un único elemento de accesibilidad y, en la Web, un `slider`, cuyos hijos son presentacionales, así que las tecnologías de asistencia dejan de alcanzar los controles que contiene. Usa una vista sin hijos interactivos, como el indicador de las pestañas, y no un pager cuyas páginas tienen botones.

```ts
interaction(tabs, 'tabs', views, {
  parameters,
  accessibility: {
    indicator: {
      value: 'x',
      label: 'Mes',
      describe: (_, index) => months[index],
      actions: { next: 'Siguiente', previous: 'Anterior' },
    },
  },
  on: { change },
})
```

`stops` usa por defecto los puntos de anclaje del valor en el orden del documento. `describe(value, index)` da el valor que se lee, por defecto "2 of 4"; también se actualiza después de los drags. En iOS la vista pasa a ser un elemento ajustable: VoiceOver desliza hacia arriba y hacia abajo para ajustar, y en iOS 17 o posterior el doble toque activa. En Android e iOS también recibe las acciones personalizadas Next, Previous y, con `activate`, Activate; `actions: { next, previous, activate }` las nombra en el idioma de tu app. En la Web, el elemento recibe `role="slider"`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` y un `tabindex` si no tenía; las flechas avanzan un punto, Inicio y Fin van a los extremos, y Enter o Espacio activan.

## Ejecútalo de forma nativa {#native}

```ts
import { interaction } from '@rafaelaugusto/jolt/interaction'
import { GestureSurface } from '@rafaelaugusto/jolt/gestures'
import { dragSnap } from './interaction-graphs'

const card = new GestureSurface()
const graph = interaction(
  dragSnap,
  'card',
  { card },
  { parameters: { width: trackWidth } },
)

graph.value('x') // leído del ejecutor nativo
graph.to('x', 0) // resorte nativo hasta un destino
graph.update({ width: newWidth }) // conserva la posición arrastrada
graph.dispose()
```

Proporciona una vista para cada slot. En Android, la vista que recibe un `pan`, `pinch` o `rotate` (el `handle` de un pan o, si no hay, el `target`) debe ser un `GestureSurface`; el destino de un `press` puede ser cualquier vista, y un listener táctil de NativeScript ya existente sigue recibiendo eventos. Un pan empieza sobre los botones de su vista, como los pans nativos; el toque del botón se cancela cuando el pan se activa. La interacción se conecta cuando todos los slots están cargados y tienen una vista nativa, se desconecta cuando uno se descarga y se vuelve a conectar cuando se carga de nuevo, con cada drag donde estaba. Sigue la preferencia de movimiento reducido y la escala de tiempo global de la app. `frames` cuenta los pasos del ejecutor y `events` cuenta las llamadas a JavaScript.

```ts
const sheet = interaction(
  bottomSheet,
  'sheet',
  { panel, handle, backdrop },
  {
    parameters: { height: 220 },
    on: {
      expanded: () => console.log('expanded'),
      dismiss: (y) => console.log('dismissed at', y),
    },
  },
)
```

<Clip name="interaction-graphs-ios" caption="Entrada táctil real mediante XCTest en un simulador de iOS: un drag que se ancla y se lanza entre puntos, un press mantenido que reduce el botón, una fila deslizada más allá de su distancia de descarte y una hoja que se sube y se lanza hacia abajo. El contador llegó a 816 fotogramas nativos y 3 eventos de JavaScript, uno por evento declarado. Grabación en simulador, no es una medición de rendimiento en un dispositivo físico." />

<Clip name="interaction-graphs-android" caption="El mismo laboratorio en un emulador de Android con entrada del sistema desde adb: drag con anclaje, press mantenido, deslizar para descartar y hoja. El contador terminó en 656 fotogramas nativos y 3 eventos de JavaScript. Grabación en emulador, no es una medición de rendimiento en un dispositivo físico." />

<Clip name="controlled-graphs-ios" caption="Entrada táctil real mediante XCTest en un simulador de iOS: Next dos veces mueve el pager de meses con to(), un drag elige agosto y Previous vuelve; con Reject changes activado, un drag se rechaza y vuelve con un resorte a julio; un drag que empieza en un botón Details se convierte en pan sin abrirlo, y luego un toque abre agosto; el chip naranja se arrastra mientras el pager lo espera; dos dedos amplían la foto a 2× mientras la giran a 90°, un dedo la desplaza y un segundo pinch la devuelve; un toque lleva el divisor bajo el dedo y un drag lo mueve. El contador terminó en 1191 fotogramas nativos y 17 eventos de JavaScript, todos eventos declarados de soltar y de reposo. Grabación en simulador, no es una medición de rendimiento en un dispositivo físico." />

<Clip name="controlled-graphs-android" caption="El mismo laboratorio en un emulador de Android con entrada del sistema inyectada desde adb: botones y drags mueven el pager de meses, un drag rechazado vuelve con un resorte, un drag desde un botón Details se convierte en pan sin abrirlo, el chip se arrastra mientras el pager espera, dos dedos amplían y giran la foto y un toque lleva el divisor al dedo. El contador terminó en 1103 fotogramas nativos y 17 eventos de JavaScript. Grabación en emulador sobre un host muy cargado, no es una medición de rendimiento en un dispositivo físico." />

## Ejecútalo en la Web {#web}

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { interaction } from '@rafaelaugusto/jolt/web/interaction'

const motion = createWebRuntime(document)
const graph = interaction(
  motion,
  dragSnap,
  'card',
  { card: element },
  {
    parameters: { width: track.clientWidth - element.offsetWidth },
  },
)
```

Pointer Events alimentan `pan`, `press`, `pinch` y `rotate` con las mismas reglas de activación que las plataformas nativas. Mientras está conectada, una vista con un pan de un eje controla `touch-action` para el otro eje, una vista con un pan de dos ejes, un pinch o una rotación controla `touch-action: none`, y ambas controlan `user-select: none`.

Un pan ignora los contactos que empiezan en botones, enlaces, `[role="button"]` y otros inputs dentro de su elemento, salvo con `panFromPress: true`. Con esa opción, ese contacto pasa a ser un pan al superar el margen de tolerancia, se suprime el clic que el navegador enviaría después y el press pierde su estado pulsado; un press que se queda por debajo del margen sigue haciendo clic. Los campos de texto, los selects y el contenido editable siempre conservan su puntero.

`pointerX` y `pointerY` convierten las coordenadas del cliente con el rectángulo delimitador del elemento, lo que deshace la traslación y la escala del elemento y sus ancestros; un elemento girado da coordenadas en su rectángulo delimitador girado. Los bindings son motion values vinculados a los elementos. `pause()`, `play()`, `cancel()` y `dispose()` siguen el [ciclo de vida de las interacciones](./web-lifecycle) del runtime, y descartar el runtime descarta el grafo.

<Clip name="interaction-graphs-chromium" caption="La fixture web en Chromium, conducida por entrada de ratón de Playwright: drag con anclaje, press mantenido, deslizar para descartar y hoja, todo a partir de los mismos documentos. El contador terminó en 708 fotogramas y 3 eventos. Grabación en navegador; Firefox y WebKit ejecutan la misma suite en CI sin grabación." />

<Clip name="interaction-graphs-short-pan-chromium" caption="Chromium con entrada de ratón de Playwright. Ambos gestos mueven la fila 72 px a la izquierda, por debajo del umbral de 153,6 px. Al soltarla en reposo, la fila vuelve. Un gesto a −1640 px/s supera el umbral de 800 px/s y la descarta una sola vez. La demostración vuelve a mostrar la fila." />

<Clip name="controlled-graphs-chromium" caption="La fixture web en Chromium, conducida por entrada de ratón de Playwright y dos puntos táctiles de DevTools para el pinch: botones y drags mueven el pager, un drag rechazado vuelve con un resorte, un drag desde un botón Details se convierte en pan y su clic se suprime con panFromPress, el chip espera como gesto relacionado, la foto se amplía a 2× y gira 90° y vuelve, y el divisor salta bajo el puntero. El contador terminó en 1142 fotogramas y 17 eventos. Grabación en navegador; Firefox y WebKit ejecutan las mismas pruebas sin grabación." />

## Ejecútalo en SwiftUI {#swiftui}

```swift
import SwiftUI
import JoltSwiftUI

// El mismo documento v1, como JSON o como literal JoltJSON.
let dragSnap = try JoltMotionDocument(json: dragSnapJSON)

struct Track: View {
  @StateObject private var graph = try! JoltInteractionGraph(
    dragSnap, interaction: "card", parameters: ["width": 236])

  var body: some View {
    RoundedRectangle(cornerRadius: 18)
      .frame(width: 64, height: 64)
      .joltInteraction(graph, slot: "card")
  }
}
```

`JoltInteractionGraph` compila el documento en Swift y avanza el programa empaquetado en el ejecutor C del plugin de iOS, sobre el `JoltClock` compartido, en iOS 17+ y macOS 14+. Aplica `joltInteraction(_:slot:)` a la vista de cada slot: sus bindings se convierten en la transformación y la opacidad de la vista, y un `pan`, `press`, `pinch` o `rotate` cuyo destino es el slot recibe sus toques. Los pans se activan tras 8 puntos en su eje y fallan pasados 12 puntos en el eje cruzado, como en la Web; la velocidad al soltar es la velocidad de drag de SwiftUI. Un slot que desaparece, se deshabilita o sale de la ventana activa cancela sus contactos. El grafo sigue Reducir movimiento, `joltReducedMotion` y la escala de tiempo del reloj. `update(parameters:)`, `cancel()`, `pause()`, `play()`, `suspend()`, `resume()`, `dispose()`, `frames` y `events` se comportan como en las otras plataformas, y los handlers pasados en `on:` son las únicas llamadas al código de la aplicación.

En `JoltSwiftUI` 0.1.0, el grafo solo recibe entradas de pan y press. La próxima versión añade [pellizco, rotación, valores que empiezan en el puntero y destinos fijados por la app](./swiftui-dynamics#graphs). Las entradas `scroll` se rechazan. Los eventos de soltar y de reposo llegan por `on:` como los demás.

El compilador Swift es un port del compilador TypeScript. `npm run swiftui:check` mantiene al día las fixtures generadas por el compilador y el ejecutor TypeScript, y `swift test` compara con ellas los programas compilados, los documentos rechazados y trazas completas del ejecutor.

<Clip name="swiftui-graphs-ios" caption="SwiftUI nativo en un simulador iPhone 17 Pro (iOS 27.0), conducido por toques de XCTest: un drag que se ancla y se lanza hasta el final, un press mantenido, una fila descartada con un deslizamiento y una hoja que se sube y se lanza hacia abajo. El contador termina en 383 fotogramas del ejecutor y 3 eventos Swift. Grabación en simulador, no es una medición de rendimiento en dispositivo." />

En macOS, y en iOS desde la versión posterior a 0.1.0, el arrastre del grafo descarta la velocidad de salida tras más de 80 ms sin movimiento en un eje activo. Una pausa selecciona la parada más cercana. Soltar en movimiento conserva la proyección.

<Clip name="swiftui-graphs-mouse-release" :width="572" caption="macOS · ratón de XCTest en la demo SwiftUI. Tras una pausa antes de soltar, la tarjeta se ajusta a 230 pt. Un nuevo gesto rápido la lleva a 460 pt. Siguen la pulsación, el descarte de la fila y el panel. Se grabó solo la ventana de la demo." />

<Clip name="swiftui-graphs-macos" caption="El mismo laboratorio SwiftUI como app de macOS en este Mac, conducido por arrastres de ratón de XCTest. El contador termina en 852 fotogramas del ejecutor y 3 eventos Swift. Solo se graba la ventana de la demo." />

## Ejecútalo en NitroUI {#nitro}

::: code-group

```tsx [React]
import { View } from 'nitro-ui-renderer'
import { useNitroInteraction } from '@rafaelaugusto/jolt-nitro/react'
import { dragSnap } from './interaction-graphs'

function Track() {
  const card = useNitroInteraction(dragSnap, 'card', { parameters: { width: 236 } })
  return (
    <View layout={{ width: 300, height: 64 }}>
      <View ref={card.ref('card')} layout={{ width: 64, height: 64 }} />
    </View>
  )
}
```

```ts [Vue]
import { useTemplateRef } from '@vue/runtime-core'
import type { ViewHandle } from '@getcortexlabs/nitroui-vue'
import { useNitroInteraction } from '@rafaelaugusto/jolt-nitro/vue'
import { dragSnap } from './interaction-graphs'

const card = useTemplateRef<ViewHandle>('card')
const graph = useNitroInteraction(
  dragSnap,
  'card',
  { card },
  { parameters: { width: 236 } },
)
```

:::

`nitroInteraction(document, name, views, options)` compila el documento una vez en JavaScript y entrega el programa al módulo nativo `JoltInteraction`. iOS lo ejecuta en el ejecutor C sobre un display link y Android en el ejecutor Java sobre Choreographer, las mismas fuentes que el plugin de NativeScript. La entrada sigue las sesiones de pan de NativeScript: contacto al tocar, activación tras 8 puntos o dp en el eje, fallo pasados 12 en el eje cruzado y, al soltar, la velocidad del último movimiento en iOS o de `VelocityTracker` en Android. Los bindings escriben transformaciones y opacidad de la capa en iOS, y traslación en dp, escala, rotación y alpha de la View en Android. Los hooks se conectan cuando la vista de cada slot está montada y se descartan cuando una sale; nuevos `parameters` actualizan el grafo en ejecución y mantienen cada valor arrastrado donde está. `nitroInteractionSlots()` lista los slots que necesita un grafo.

NitroUI también alimenta solo entradas de pan y press, y rechaza grafos con pellizco, rotación o inicio en el puntero; los eventos de soltar y de reposo llegan por `on`. NitroUI no tiene callback de layout, así que pasa tamaños medidos desde tus propios valores de layout. La opción `user` de movimiento reducido se lee cuando el grafo se conecta, se actualiza o vuelve a reproducirse. En Android, un slot recibe sus toques mediante `View.OnTouchListener`: un hijo que consume el toque se queda con él, igual que una vista que no es contenedor cuyos reconocedores de gestos de NitroUI reemplazan ese listener.

<Clip name="nitro-graphs-react-ios" caption="NitroUI React en un simulador iPhone 17 Pro (iOS 27.0), conducido por toques de XCTest: drag con anclaje, press mantenido, deslizar para descartar y hoja a partir de los mismos documentos. El contador termina en 802 fotogramas nativos y 3 eventos JavaScript. Grabación en simulador." />

<Clip name="nitro-graphs-react-android" caption="NitroUI React en un emulador Pixel 7 (Android 16), conducido por entrada de adb: drag con anclaje, press mantenido, deslizar para descartar y hoja. El contador termina en 322 fotogramas nativos y 3 eventos JavaScript. Grabación en emulador." />

## Formato del programa {#format}

`interaction()` compila un documento en el formato de programa 2. [`benchmarks/interaction-program.md`](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/interaction-program.md) documenta su estructura, las llamadas del ejecutor y las reglas de los adaptadores para ports a otros runtimes. El formato 2 añade los eventos de soltar y de reposo, las entradas de pinch y rotación, los canales de puntero y `start: 'pointer'`; todo ejecutor rechaza un formato que no conoce.

## Contar el trabajo en JavaScript {#counting}

Cada ejecutor cuenta los fotogramas que avanza y los eventos que entrega. `npm test` conduce el ejecutor TypeScript a través de un drag con anclaje, un press, una hoja, una fila de deslizar para descartar, pestañas controladas, un recortador y un divisor guiado por el puntero, y comprueba que solo se entregan los eventos declarados. La suite de paridad en Python ejecuta las mismas trazas en los ports de C y Java, incluidos destinos fijados por la app que interrumpen un resorte en movimiento, y `npm run web:interaction-graphs:test` las repite en Chromium, Firefox y WebKit con entrada de puntero real. En cada traza, el drag y el press no entregan eventos; los demás entregan solo los suyos, y una llamada a `to()` entrega un evento `settle` al quedar en reposo. El propietario de NitroUI se comprueba igual, `swift test` ejecuta las trazas en el ejecutor C desde Swift, y la prueba de UI de SwiftUI y las fixtures de NitroUI conducen sus laboratorios completos con entrada del sistema y terminan con exactamente tres eventos.

## Migración desde las API de sesión {#migration}

Las API de gestos existentes conservan sus sesiones nativas y su comportamiento en esta versión. Una nueva interacción puede usar un grafo en su lugar:

| API de sesión                        | Equivalente en grafo                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `press(view, { scale })`             | Una entrada `press`, un valor `spring` que sigue `touch.pressed` y un binding `scale` mapeado.          |
| `drag(view, { bounds, snap })`       | Un valor `drag` con `bounds`, `rubberband` y `release.snap`, vinculado a `x` o `y`.                     |
| Deslizar para descartar con `drag()` | Un valor `drag` con `release.dismiss.to` como par y un binding `opacity` a través de un `program`.      |
| Drag y fondo de `bottomSheet()`      | Un `pan` con `handle`, puntos de anclaje, un único borde de `dismiss` y una `opacity` de fondo mapeada. |

`drag()`, `gestures()` y `bottomSheet()` conservan sus sesiones porque ejecutarlas en el ejecutor cambiaría lo que prometen. `drag()` informa cada movimiento a JavaScript (`onMove`, `value`), entrega a `onRelease` una animación de soltar que la app puede detener o esperar y suelta con la curva `drag` (inercia con fricción y rubberband, luego la parada más cercana), mientras que un grafo usa un resorte hasta la parada proyectada, así que una soltura terminaría en otro sitio. `gestures()` informa posición, escala, rotación y velocidades juntas en cada fase y reconoce toques, dobles toques y el traspaso al scroll, mientras que un evento de grafo lleva un número. `bottomSheet()` arrastra con `gestures()` sin `onMove` ni `onSettled`, así que su panel ya sigue el dedo de forma nativa y llama a JavaScript solo al contacto, al soltar y al cancelar. En código nuevo, el grafo de la tabla ejecuta la misma interacción sin JavaScript por fotograma.

Dos partes de `bottomSheet()` no están previstas para los grafos. El seguimiento del teclado redimensiona el panel y desplaza el campo enfocado hasta hacerlo visible, y el traspaso al scroll escribe el desplazamiento de contenido de una scroll view nativa y reparte cada movimiento entre el scroll y el panel. Ambos son bindings de layout y de scroll, y los grafos solo vinculan transformaciones y opacidad para no provocar nunca layout mientras se ejecutan; en la Web el navegador controla el desplazamiento ([desplazamiento nativo](./web-native-scrolling)). Las hojas con contenido desplazable o campos de texto siguen usando `bottomSheet()`.

`reorder()`, `scrollHeader()` y el retroceso predictivo todavía no tienen forma de grafo, y las propiedades que afectan al layout quedan fuera de los grafos por diseño. Sigue usando esas API donde las necesites.
