# Grabación de movimiento

**En el código fuente, aún sin publicar (Beta).** Realiza un movimiento una vez, con un arrastre, un resorte o una animación que ejecuta otra herramienta, y guárdalo como un documento de movimiento. Puedes editar ese documento, reproducirlo con `animate()` y muestrearlo con [`createScene()`](./sampled-scenes). Web, NativeScript, Node y SwiftUI comparten el grabador y escriben el mismo JSON.

```ts
import { createRecorder } from '@rafaelaugusto/jolt/scene/record'

const recorder = createRecorder()
recorder.capture(0, { card: { x: 0, y: 0, opacity: 1 } })
recorder.capture(16.7, { card: { x: 4, y: -1, opacity: 1 } })
// una llamada por fotograma
recorder.cue('release', 420)
const document = recorder.finish()
```

`capture(time, nodes)` recibe milisegundos de cualquier reloj y números por nodo, en las unidades de `animate()`. `cue(name, time)` marca un instante. `finish()` devuelve el documento.

## Qué obtienes {#document}

```json
{
  "version": 1,
  "motions": {
    "card": {
      "keyframes": { "x": [0, 180, 0], "rotate": [0, 36, 0] },
      "transition": { "duration": 1900, "ease": "linear", "times": [0, 0.21, 1] }
    }
  },
  "sequences": {
    "recording": {
      "steps": [
        { "target": "card", "motion": "card", "at": 0 },
        { "cue": "release", "at": 420 }
      ]
    }
  }
}
```

- Un movimiento por nodo, con el nombre del nodo. El tiempo empieza en la primera captura.
- Solo los keyframes que el movimiento necesita. Un movimiento recto se queda con dos; una curva, con los que hagan falta para entrar en la tolerancia. Entre keyframes el valor avanza en línea recta.
- Una propiedad que nunca sale de su valor neutro queda fuera.
- Los números se redondean a dos decimales, cuatro para opacidad y escala.

| Opción      | Significado                                                                                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tolerance` | El mayor error que puede dejar una muestra descartada. Un número para todas las propiedades, o uno por propiedad. Por defecto: 0,5 para posiciones y ángulos, 0,01 para opacidad, 0,005 para escala. |
| `sequence`  | Nombre de la secuencia en el documento. `recording` por defecto.                                                                                                                                     |

## Reproducción {#replay}

Un movimiento grabado contiene los argumentos de `animate()`, y el documento entero es una escena:

```ts
const { keyframes, transition } = document.motions.card
motion.animate(view, keyframes, transition)

const scene = createScene(document)
scene.sampleAt(scene.duration / 2).nodes.card
```

Como el documento son datos, editarlo es editar JSON: recorta keyframes, cambia una duración, o lleva el movimiento a otra secuencia y dale otra curva.

## Web {#web}

`recordElements()` lee los elementos por ti. En cada fotograma de animación toma la traslación, la escala, la rotación y la opacidad que el navegador calculó para cada elemento, lo mueva quien lo mueva: Jolt, CSS, otra biblioteca o un puntero.

```ts
import { recordElements } from '@rafaelaugusto/jolt/web/record'

const recording = recordElements({ card, badge })
// realiza el movimiento
recording.cue('release')
const document = recording.stop()
```

`cue(name)` marca el instante y toma una muestra, así que un pico entre dos fotogramas no se pierde. `stop()` toma una última muestra y devuelve el documento. `cancel()` lo descarta. Las opciones son las de `createRecorder()`.

<Clip name="web-orchestration-record-chromium" caption="Chromium en macOS: se graba un arrastre real del puntero, con el resorte que devuelve la tarjeta. Después la segunda tarjeta reproduce el documento, muestreado hacia delante y hacia atrás, reproducido por animate() y recorrido con el slider. Imágenes de navegador." />

## SwiftUI {#swiftui}

`joltRecord` captura los valores con los que se dibuja una vista mientras hay un grabador, en iOS 17+ y macOS 14+. Eso incluye cada fotograma de una animación de SwiftUI y un gesto en curso.

```swift
import JoltSwiftUI

@State private var recorder: JoltRecorder?
@State private var offset = CGSize.zero

Card()
    .offset(offset)
    .rotationEffect(.degrees(offset.width / 5))
    .joltRecord("card", in: recorder, x: offset.width, y: offset.height, rotate: offset.width / 5)

Button("Record") { recorder = try? JoltRecorder() }
Button("Stop") {
    let document = try? recorder?.finish()
    recorder = nil
}
```

Pasa a `joltRecord` los mismos valores que das a `offset`, `scaleEffect`, `rotationEffect` y `opacity`. `document.json.text(pretty: true)` da el JSON, y `JoltScene(document)` lo reproduce con [`joltFrame`](./sampled-scenes#swiftui). Para valores que SwiftUI no anima, llama tú a `recorder.capture(_:at:)`.

<Clip name="swiftui-record-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: un dedo arrastra la tarjeta y la suelta mientras se graba. Las 147 muestras se convierten en 39 keyframes de JSON, y una segunda tarjeta los reproduce hacia delante, hacia atrás y en instantes elegidos con un slider. No es una grabación en dispositivo físico." />

## Límites {#limits}

- `recordElements()` lee transformaciones 2D y opacidad. No lee una rotación 3D ni el movimiento que viene del layout, como un cambio de `width` o `left`.
- Entre dos muestras la rotación se lee por el camino más corto, así que más de media vuelta dentro de un fotograma se lee al revés.
- Es una herramienta de autoría. Leer el estilo calculado en cada fotograma obliga al navegador a resolver estilos, así que déjala fuera de lo que publicas.
- SwiftUI no expone los valores con los que se dibuja una vista, así que `joltRecord` graba lo que le pasas.
- NativeScript no tiene lector de vistas. Sus animaciones se ejecutan en la plataforma, y preguntar la posición de una vista en cada fotograma costaría una llamada nativa por vista y fotograma. Alimenta `createRecorder()` con valores que ya tienes, como los de un gesto de pan.
- No se graban colores, texto ni paths.

## Coste {#cost}

`/scene/record` ocupa 1,5 KB en gzip y `/web/record` 2,0 KB, y ninguna de las dos se carga desde otras entradas. En Node 26 en un Mac con Apple Silicon, diez segundos a 60 fps para dos nodos tardaron 0,8 ms en capturarse y 1,3 ms en reducirse.
