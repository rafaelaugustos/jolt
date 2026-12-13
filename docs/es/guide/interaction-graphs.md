# Grafos de interacción

Un grafo de interacción describe un gesto como datos: las entradas alimentan valores, los valores mueven propiedades de las vistas y solo los eventos que declaras llegan a tu código. `interaction()` compila una interacción de un documento de movimiento en un programa compacto y lo entrega a un ejecutor por plataforma. iOS lo ejecuta en Objective-C sobre el display link, Android en Java sobre el Choreographer y la Web en el bucle de fotogramas del runtime. El tacto, los resortes, la velocidad al soltar, los puntos de anclaje, los límites, los mapeos y los bindings permanecen en ese ejecutor; JavaScript no se llama en cada fotograma.

Es un candidato de código seguido en #636 y todavía no forma parte de una versión publicada. Las API `press()`, `drag()`, `gestures()` y `bottomSheet()` existentes no cambian; consulta [migración desde las API de sesión](#migration).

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

## Contar el trabajo en JavaScript {#counting}

Cada ejecutor cuenta los fotogramas que avanza y los eventos que entrega. `npm test` conduce el ejecutor TypeScript a través de un drag con anclaje, un press, una hoja y una fila de deslizar para descartar, y comprueba que solo se entregan los eventos declarados. La suite de paridad en Python ejecuta las mismas trazas en los ports de C y Java, y `npm run web:interaction-graphs:test` las repite en Chromium, Firefox y WebKit con entrada de puntero real. En cada traza, el drag y el press no entregan eventos; la hoja y la fila entregan solo los suyos.

## Migración desde las API de sesión {#migration}

Las API de gestos existentes conservan sus sesiones nativas y su comportamiento en esta versión. Una nueva interacción puede usar un grafo en su lugar:

| API de sesión                        | Equivalente en grafo                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `press(view, { scale })`             | Una entrada `press`, un valor `spring` que sigue `touch.pressed` y un binding `scale` mapeado.          |
| `drag(view, { bounds, snap })`       | Un valor `drag` con `bounds`, `rubberband` y `release.snap`, vinculado a `x` o `y`.                     |
| Deslizar para descartar con `drag()` | Un valor `drag` con `release.dismiss.to` como par y un binding `opacity` a través de un `program`.      |
| Drag y fondo de `bottomSheet()`      | Un `pan` con `handle`, puntos de anclaje, un único borde de `dismiss` y una `opacity` de fondo mapeada. |

Estas partes de las API de sesión todavía no tienen forma de grafo: seguimiento del teclado, traspaso al scroll y acciones de accesibilidad en `bottomSheet()`; pinch y rotación de `gestures()`; `reorder()`, `scrollHeader()` y el retroceso predictivo; propiedades que afectan al layout; y ejecutores para SwiftUI y Nitro. Sigue usando esas API donde las necesites.
