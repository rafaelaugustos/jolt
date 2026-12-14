# Grafos de interacción

Un grafo de interacción describe un gesto como datos: las entradas alimentan valores, los valores mueven propiedades de las vistas y solo los eventos que declaras llegan a tu código. `interaction()` compila una interacción de un documento de movimiento en un programa compacto y lo entrega a un ejecutor por plataforma. iOS lo ejecuta en Objective-C sobre el display link, Android en Java sobre el Choreographer y la Web en el bucle de fotogramas del runtime. El tacto, los resortes, la velocidad al soltar, los puntos de anclaje, los límites, los mapeos y los bindings permanecen en ese ejecutor; JavaScript no se llama en cada fotograma.

Disponible desde **0.1.0-rc.24**, seguido en #636. Las API `press()`, `drag()`, `gestures()` y `bottomSheet()` existentes no cambian; consulta [migración desde las API de sesión](#migration).

## Describe la interacción {#document}

Una interacción vive en `interactions` dentro de un documento de movimiento de la versión 1. Los slots como `card` nombran vistas; tú aportas las vistas al ejecutarla. Las cantidades son números o referencias `{ param, scale }` a `parameters`, y un parámetro cuyo valor predeterminado es `null` debe proporcionarse.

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

| Parte    | Compatible                                                                                                                                                                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Entradas | `pan` (`target`, `handle` opcional, `axis` `x`, `y` o `both`) con los canales `x`, `y`, `velocityX`, `velocityY` y `active`; `press` (`target`) con `pressed`, que vale 0 o 1. `pinch`, `rotate` y `scroll` son válidos en un documento, pero se rechazan cuando `interaction()` lo compila.                 |
| Valores  | `drag` sigue un eje del pan, con `initial`, `bounds`, `rubberband` y `release` opcionales. `spring` sigue otro valor o canal con una curva de resorte con nombre o en línea. `program` evalúa un programa escalar sobre otros valores.                                                                       |
| Bindings | `x`, `y`, `scale` (se expande a `scaleX` y `scaleY`), `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY` y `opacity`, cada uno opcionalmente a través de un `map` lineal por tramos con `clamp`. Las propiedades de layout no se pueden vincular, así que un grafo nunca provoca layout mientras se ejecuta. |
| Eventos  | `{ value, crosses, direction }` se dispara cuando un valor cruza una cantidad: `up` mientras aumenta, `down` mientras disminuye, `any` en ambos sentidos. El handler recibe el valor.                                                                                                                        |

Las posiciones son DIP en NativeScript y píxeles CSS en la Web, la rotación usa grados, las velocidades son unidades por segundo y `friction` es el decaimiento por milisegundo. El mismo documento compila en todas las plataformas; solo cambia el ejecutor.

## Soltar, interrumpir y cancelar {#release}

Al soltar un drag, el ejecutor proyecta hasta dónde lo llevaría su velocidad, `position + velocity / (1000 × −ln friction)`, y lo anima con un resorte hasta el punto de `snap` más cercano, conservando la velocidad al soltar. Sin `snap`, vuelve con un resorte a donde empezó el contacto.

`dismiss` sale hacia `to` y emite su `event` cuando el valor ha pasado el punto más externo en la dirección de la soltura por `distance`, o cuando está en ese punto o más allá y se mueve hacia él a `velocity` o más. Un par en `to` es `[hacia valores menores, hacia valores mayores]`. La fila de deslizar para descartar de abajo usa un par; la hoja usa un único borde inferior.

Un nuevo contacto sobre un valor en movimiento lo detiene bajo el dedo y toma el control. Un contacto que termina antes de que el pan se active deja que el valor siga hacia su destino anterior. `cancel()`, una cancelación del sistema y la suspensión de la app terminan todos los contactos: los drags vuelven al punto más cercano a donde empezaron, sin velocidad. Con movimiento reducido, los resortes saltan a su destino; los eventos se siguen disparando.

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
graph.update({ width: newWidth }) // conserva la posición arrastrada
graph.dispose()
```

Proporciona una vista para cada slot. En Android, la vista que recibe un `pan` (su `handle` o, si no hay, su `target`) debe ser un `GestureSurface`; el destino de un `press` puede ser cualquier vista, y un listener táctil de NativeScript ya existente sigue recibiendo eventos. La interacción se conecta cuando todos los slots están cargados y tienen una vista nativa, se desconecta cuando uno se descarga y se vuelve a conectar cuando se carga de nuevo, con cada drag donde estaba. Sigue la preferencia de movimiento reducido y la escala de tiempo global de la app. `frames` cuenta los pasos del ejecutor y `events` cuenta las llamadas a JavaScript.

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

<Clip name="interaction-graphs-ios" caption="Entrada táctil real mediante XCTest en un simulador de iOS: un drag que se ancla y se lanza entre puntos, un press mantenido que reduce el botón, una fila deslizada más allá de su distancia de descarte y una hoja que se sube y se lanza hacia abajo. El contador llegó a 760 fotogramas nativos y 3 eventos de JavaScript, uno por evento declarado. Grabación en simulador, no es una medición de rendimiento en un dispositivo físico." />

<Clip name="interaction-graphs-android" caption="El mismo laboratorio en un emulador de Android con entrada del sistema desde adb: drag con anclaje, press mantenido, deslizar para descartar y hoja. El contador terminó en 656 fotogramas nativos y 3 eventos de JavaScript. Grabación en emulador, no es una medición de rendimiento en un dispositivo físico." />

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

Pointer Events alimentan `pan` y `press` con las mismas reglas de activación que las plataformas nativas. Mientras está conectado, el destino de un pan controla `touch-action` para el otro eje y `user-select: none`. Los bindings son motion values vinculados a los elementos. `pause()`, `play()`, `cancel()` y `dispose()` siguen el [ciclo de vida de las interacciones](./web-lifecycle) del runtime, y descartar el runtime descarta el grafo.

<Clip name="interaction-graphs-chromium" caption="La fixture web en Chromium, conducida por entrada de ratón de Playwright: drag con anclaje, press mantenido, deslizar para descartar y hoja, todo a partir de los mismos documentos. El contador terminó en 708 fotogramas y 3 eventos. Grabación en navegador; Firefox y WebKit ejecutan la misma suite en CI sin grabación." />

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

`JoltInteractionGraph` compila el documento en Swift y avanza el programa empaquetado en el ejecutor C del plugin de iOS, sobre el `JoltClock` compartido, en iOS 17+ y macOS 14+. Aplica `joltInteraction(_:slot:)` a la vista de cada slot: sus bindings se convierten en la transformación y la opacidad de la vista, y un `pan` o `press` cuyo destino es el slot recibe sus toques. Los pans se activan tras 8 puntos en su eje y fallan pasados 12 puntos en el eje cruzado, como en la Web; la velocidad al soltar es la velocidad de drag de SwiftUI. Un slot que desaparece, se deshabilita o sale de la ventana activa cancela sus contactos. El grafo sigue Reducir movimiento, `joltReducedMotion` y la escala de tiempo del reloj. `update(parameters:)`, `cancel()`, `pause()`, `play()`, `suspend()`, `resume()`, `dispose()`, `frames` y `events` se comportan como en las otras plataformas, y los handlers pasados en `on:` son las únicas llamadas al código de la aplicación.

El compilador Swift es un port del compilador TypeScript. `npm run swiftui:check` mantiene al día las fixtures generadas por el compilador y el ejecutor TypeScript, y `swift test` compara con ellas los programas compilados, los documentos rechazados y trazas completas del ejecutor.

<Clip name="swiftui-graphs-ios" caption="SwiftUI nativo en un simulador iPhone 17 Pro (iOS 27.0), conducido por toques de XCTest: un drag que se ancla y se lanza hasta el final, un press mantenido, una fila descartada con un deslizamiento y una hoja que se sube y se lanza hacia abajo. El contador termina en 383 fotogramas del ejecutor y 3 eventos Swift. Grabación en simulador, no es una medición de rendimiento en dispositivo." />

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

NitroUI no tiene callback de layout, así que pasa tamaños medidos desde tus propios valores de layout. La opción `user` de movimiento reducido se lee cuando el grafo se conecta, se actualiza o vuelve a reproducirse. En Android, un slot recibe sus toques mediante `View.OnTouchListener`: un hijo que consume el toque se queda con él, igual que una vista que no es contenedor cuyos reconocedores de gestos de NitroUI reemplazan ese listener.

<Clip name="nitro-graphs-react-ios" caption="NitroUI React en un simulador iPhone 17 Pro (iOS 27.0), conducido por toques de XCTest: drag con anclaje, press mantenido, deslizar para descartar y hoja a partir de los mismos documentos. El contador termina en 802 fotogramas nativos y 3 eventos JavaScript. Grabación en simulador." />

<Clip name="nitro-graphs-react-android" caption="NitroUI React en un emulador Pixel 7 (Android 16), conducido por entrada de adb: drag con anclaje, press mantenido, deslizar para descartar y hoja. El contador termina en 322 fotogramas nativos y 3 eventos JavaScript. Grabación en emulador." />

## Contar el trabajo en JavaScript {#counting}

Cada ejecutor cuenta los fotogramas que avanza y los eventos que entrega. `npm test` conduce el ejecutor TypeScript a través de un drag con anclaje, un press, una hoja y una fila de deslizar para descartar, y comprueba que solo se entregan los eventos declarados, tanto por la entrada de NativeScript como por el propietario de NitroUI. La suite de paridad en Python ejecuta las mismas trazas en los ports de C y Java, `swift test` las ejecuta en el ejecutor C desde Swift, y `npm run web:interaction-graphs:test` las repite en Chromium, Firefox y WebKit con entrada de puntero real. En cada traza, el drag y el press no entregan eventos; la hoja y la fila entregan solo los suyos. La prueba de UI de SwiftUI y las fixtures de NitroUI conducen todo el laboratorio con entrada del sistema y terminan con exactamente tres eventos.

## Migración desde las API de sesión {#migration}

Las API de gestos existentes conservan sus sesiones nativas y su comportamiento en esta versión. Una nueva interacción puede usar un grafo en su lugar:

| API de sesión                        | Equivalente en grafo                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `press(view, { scale })`             | Una entrada `press`, un valor `spring` que sigue `touch.pressed` y un binding `scale` mapeado.          |
| `drag(view, { bounds, snap })`       | Un valor `drag` con `bounds`, `rubberband` y `release.snap`, vinculado a `x` o `y`.                     |
| Deslizar para descartar con `drag()` | Un valor `drag` con `release.dismiss.to` como par y un binding `opacity` a través de un `program`.      |
| Drag y fondo de `bottomSheet()`      | Un `pan` con `handle`, puntos de anclaje, un único borde de `dismiss` y una `opacity` de fondo mapeada. |

Estas partes de las API de sesión todavía no tienen forma de grafo: seguimiento del teclado, traspaso al scroll y acciones de accesibilidad en `bottomSheet()`; pinch y rotación de `gestures()`; `reorder()`, `scrollHeader()` y el retroceso predictivo; y propiedades que afectan al layout. Sigue usando esas API donde las necesites.
