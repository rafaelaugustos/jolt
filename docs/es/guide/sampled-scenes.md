# Escenas muestreadas

**En el código fuente, aún sin publicar (Beta).** `createScene()` responde a una pregunta: ¿cómo está la escena completa en este instante? No necesita vista, reloj ni fotograma de animación, así que el mismo documento de movimiento sirve para exportar vídeo, mover el cursor de un editor, generar miniaturas, reproducir al revés o renderizar en el servidor. Web, NativeScript, Node y workers comparten una entrada, y SwiftUI tiene la misma API en `JoltScene`.

```ts
import { createScene } from '@rafaelaugusto/jolt/scene'

const scene = createScene(
  {
    version: 1,
    curves: { enter: { type: 'spring', duration: 620, bounce: 0.32 } },
    sequences: {
      intro: {
        steps: [
          {
            target: 'card',
            motion: { keyframes: { x: [-150, 0], opacity: [0, 1] }, transition: 'enter' },
          },
          {
            target: 'chips',
            at: '-220',
            motion: { keyframes: { y: [46, 0] }, transition: 'enter', stagger: 110 },
          },
          { cue: 'ready' },
        ],
      },
    },
  },
  { targets: { chips: ['chip-0', 'chip-1', 'chip-2'] } },
)

const frame = scene.sampleAt(617)
frame.nodes.card // { x: …, opacity: … }
```

Los tiempos son milisegundos, como en el resto de Jolt. Las llamadas son independientes: en cualquier orden, dirección o cantidad, el fotograma es el mismo.

## Qué recibes {#frames}

- `sampleAt(ms)` devuelve `{ time, nodes }`. Los números usan las unidades de `animate()`, `scale` se divide en `scaleX` y `scaleY`, y los colores vuelven como `rgba()`. El tiempo se limita a la escena.
- `duration` es cuando todo se asentó. Un paso que se repite para siempre la hace `Infinity`; `sampleAt()` sigue funcionando.
- `cues` lista cada marca con su tiempo, para sonido o subtítulos.
- `frames(fps)` entrega todos los fotogramas, desde el inicio hasta que la escena se asienta.

El renderizado sigue siendo tuyo. Por ejemplo, un fotograma en CSS:

```ts
for (const { nodes } of scene.frames(60)) {
  const { x = 0, opacity = 1 } = nodes.card as Record<string, number>
  await draw(`transform: translate(${x}px); opacity: ${opacity}`)
}
```

## Opciones {#options}

| Opción          | Significado                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `sequence`      | Qué secuencia planificar. Opcional cuando el documento tiene una sola.                                                                       |
| `nodes`         | Valores antes del primer paso, como `{ card: { x: 40, backgroundColor: '#fff' } }`. Los nodos que nada anima siguen en todos los fotogramas. |
| `targets`       | Los nodos detrás de un destino, en orden de stagger. Por defecto, un destino es un nodo con su nombre.                                       |
| `parameters`    | Números para los parámetros del documento.                                                                                                   |
| `reducedMotion` | El movimiento espacial queda en su final; opacidad y colores conservan su tiempo.                                                            |
| `seed`          | Fija las pausas sorteadas de un rango de `repeatDelay`.                                                                                      |

## SwiftUI {#swiftui}

El mismo documento da los mismos fotogramas en Swift, en iOS 17+ y macOS 14+. `JoltScene` es `Sendable`: puedes planificarla y muestrearla fuera del main actor.

```swift
import JoltSwiftUI

let scene = try JoltScene(
    JoltMotionDocument(json: data),
    targets: ["chips": ["chip-0", "chip-1", "chip-2"]])

struct Stage: View {
    let frame: JoltSceneFrame
    var body: some View {
        Card().joltFrame(frame["card"])
    }
}

for frame in try scene.frames(fps: 60) {
    let image = ImageRenderer(content: Stage(frame: frame)).cgImage
}
```

`joltFrame(_:)` aplica transformaciones, opacidad y sombra sin animar hacia ellas. La pintura está en `colors` del nodo: `Color(frame["card"]!.colors["backgroundColor"]!)`.

<Clip name="swiftui-scene-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, interfaz en inglés, toques reales de XCTest: una escena se reproduce, se reproduce al revés y luego un slider visita tres instantes sin orden. Los seis cuadros de abajo son muestras de la misma escena. No es una grabación en dispositivo físico." />

## Reglas útiles {#rules}

- El plan sigue las [secuencias](./sequences): un paso sin `at` espera a que llegue el anterior, que en un resorte ocurre antes de asentarse. Un paso que interrumpe otro continúa desde su valor y su velocidad.
- Un paso solo toca su nodo cuando empieza. Para ocultar una tarjeta hasta su entrada, dale `opacity: 0` en `nodes`. `seekableTimeline()` es distinto: mantiene el primer fotograma desde cero.
- Una escena no tiene layout. Se rechazan los porcentajes y otros valores que dependen de una medida, y también los colores CSS por nombre. Escribe los colores en hex o `rgb()`.
- Se ignoran los haptics. Interacciones, callbacks y animación de layout quedan fuera.
- Los arcos SVG se miden de forma exacta en TypeScript y mediante curvas cúbicas en Swift, ambos dentro de las 0,025 unidades que ya permiten las rutas muestreadas.

## Coste {#cost}

La entrada no añade nada a las demás y ocupa 18,3 KB gzip por sí sola, casi todo el validador del documento y las curvas. En Node 26 sobre un Mac Apple Silicon, planificar 200 pasos tardó unos 5 ms, y cada fotograma, con hasta 200 nodos, unos 0,07 ms.
