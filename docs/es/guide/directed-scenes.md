# Escenas dirigidas

**En el código fuente, aún sin publicar (Beta).** `stageScene()` dirige una [escena muestreada](./sampled-scenes) con cuatro cosas escritas como datos: partes que siguen a otras partes, reglas de espacio, una cámara y valores guiados por el sonido. El resultado sigue siendo una función del tiempo. Cualquier instante, en cualquier orden, da el mismo fotograma, así que una escena dirigida se exporta, se recorre y se reproduce hacia atrás como la escena que tiene debajo. Web, NativeScript, Node y workers comparten una sola entrada, y SwiftUI lee el mismo JSON como `JoltSceneStaging`.

Esta cámara mueve capas planas. No tiene relación con la [cámara de SceneKit](./scene-camera), que mueve una cámara 3D real en iOS.

```ts
import { createScene } from '@rafaelaugusto/jolt/scene'
import { stageScene } from '@rafaelaugusto/jolt/scene/stage'

const staged = stageScene(createScene(document), {
  viewport: { width: 760, height: 300 },
  nodes: {
    lead: { x: 60, y: 130, width: 48, height: 48 },
    tail: { x: 72, y: 142, width: 24, height: 24 },
    label: { x: 130, y: 138, width: 150, height: 32 },
    wall: { x: 330, y: 60, width: 56, height: 130 },
    sun: { x: 560, y: 20, width: 60, height: 60, z: 900 },
  },
  secondary: [
    { type: 'follow', node: 'tail', target: 'lead', stiffness: 140, damping: 14 },
  ],
  constraints: [
    { type: 'distance', node: 'label', target: 'lead', min: 90, max: 130 },
    { type: 'avoid', node: 'label', others: ['wall'], gap: 8 },
    { type: 'inside', node: 'label', padding: 8 },
  ],
  camera: { follow: { node: 'lead', stiffness: 36, damping: 10 }, perspective: 800 },
})

staged.sampleAt(1200).nodes.label // { x: …, y: … }
```

`nodes` indica dónde descansa cada nodo: su caja en el viewport y una profundidad `z` opcional, donde mayor es más lejos. Un fotograma conserva el significado que tiene en una escena muestreada: `x` e `y` son desplazamientos desde esa caja, así que lo que dibuja una escena muestreada dibuja una dirigida. `duration` crece con el tiempo que los resortes tardan en asentarse y con la duración del audio.

Cada instante se construye en un orden fijo: la escena, luego el audio, el movimiento secundario, las reglas y la cámara. Pasa `null` en lugar de la escena para dirigir una interfaz que no tiene animación propia.

## Movimiento secundario {#secondary}

| Tipo      | Qué hace                                                                                                                                                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `follow`  | Copia `properties` de `target` (`x` e `y` por defecto), en la proporción de `amount`. `delay` retrasa en milisegundos. `stiffness` añade un resorte, que se pasa de largo salvo que suba `damping`. `anticipate` retrocede contra el movimiento que llega en `lead` ms. |
| `sway`    | Inclina `property` (`rotate`) en `amount` por unidad de velocidad del objetivo en `axis`, en unidades por segundo, hasta `limit` grados. Es un resorte, así que vuelve cuando el objetivo se detiene.                                                                   |
| `breathe` | Suma a `property` un seno de `amount` cada `period` milisegundos. `phase` desplaza el ciclo, de 0 a 1.                                                                                                                                                                  |

Los seguidores pueden seguir a otros seguidores, lo que forma una cadena. Los resortes se resuelven desde el inicio de la escena en pasos fijos y se guardan en caché, así que el instante 2000 es el mismo si llegaste reproduciendo o saltaste a él.

<Clip name="swiftui-stage-secondary-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: tres seguidores persiguen al líder en cadena, un anillo llega tarde, la etiqueta se balancea con la velocidad, el bloque retrocede antes de moverse y la insignia respira. Después la escena se reproduce hacia atrás y un slider visita instantes fuera de orden. No es una grabación en dispositivo físico." />

## Reglas espaciales {#constraints}

| Tipo       | Qué mantiene                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| `inside`   | El nodo dentro de `bounds`, o del viewport, menos `padding`.                                            |
| `avoid`    | El nodo fuera de `others`, con un `gap`, saliendo por el camino más corto.                              |
| `distance` | La distancia entre los centros del nodo y de `target` entre `min` y `max`.                              |
| `lookAt`   | El lado derecho del nodo apuntando a `target`. `offset` suma grados.                                    |
| `flow`     | `nodes` en filas que saltan en `bounds`, o en el viewport, con un `gap`. `align` es `start` o `center`. |

Las reglas se ejecutan en el orden en que las escribes, cuatro veces seguidas, así que la última gana cuando dos no coinciden. Deja al final la regla que más te importa.

Las reglas también valen fuera de la reproducción. `resolve(frame)` aplica las reglas y la cámara a valores que ya tienes, como un arrastre en curso, y cuando el espacio cambia vuelves a montar con el nuevo viewport:

```ts
const rules = stageScene(null, { viewport, nodes, constraints })
const { nodes: placed } = rules.resolve({
  time: 0,
  nodes: { pointer: { x: dragX, y: dragY } },
})
```

<Clip name="swiftui-stage-constraints-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: un dedo arrastra el puntero. El rótulo mantiene la distancia, se queda dentro del escenario y nunca tapa la pared, la flecha sigue apuntando al puntero y los cuatro chips pasan a dos filas cuando el escenario se estrecha. No es una grabación en dispositivo físico." />

## Cámara {#camera}

| Campo                    | Significado                                                                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `x`, `y`, `zoom`, `roll` | Hacia dónde mira la cámara, qué tan cerca y su inclinación en grados.                                                                                          |
| `follow`                 | Mantiene un nodo en el centro. Con `stiffness` la cámara lo sigue con un resorte.                                                                              |
| `frame`                  | Mantiene `nodes` en cuadro con `padding`, con zoom entre `min` y `max`. Se ajusta al viewport, así que otra proporción de pantalla reencuadra la misma escena. |
| `perspective`            | Distancia del ojo a la profundidad 0. Un nodo en la profundidad `z` se dibuja a `perspective / (perspective + z)` de su tamaño y se mueve en esa medida.       |
| `dolly`                  | Lleva la cámara hacia la profundidad. Un número, o `{ node, property }` para animarlo desde la escena.                                                         |
| `orbit`                  | Gira la cámara alrededor del eje vertical en la profundidad `pivot`, en grados.                                                                                |
| `focus`                  | Profundidad de campo: `node` o `depth` queda nítido y el resto gana `blur` con la distancia, según `aperture`, hasta `max`.                                    |
| `node`                   | Un nodo de control en la escena: `x` e `y` desplazan, `scale` hace zoom, `rotate` inclina y `rotateY` orbita. Así se anima un movimiento de cámara.            |

La cámara escribe el resultado en cada nodo: `x`, `y`, `scaleX`, `scaleY` y `rotate` como antes, más `blur` en píxeles y `zIndex` para el apilado, con los nodos más cercanos encima. Un nodo detrás del ojo recibe `opacity: 0`. El fotograma también trae `camera`, la pose en uso, como `{ x, y, zoom, rotate, orbit, dolly }`.

<Clip name="swiftui-stage-camera-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: tres planos de una misma escena. Follow sigue al sujeto con las capas lejanas fuera de foco, Frame mantiene dos sujetos en cuadro y se reajusta cuando el escenario pasa a vertical, y Orbit gira a su alrededor con desenfoque de profundidad. No es una grabación en dispositivo físico." />

## Audio {#audio}

El audio llega a la escena como números: un `envelope` de volumen y `marks` con tiempo. Un drive convierte uno de ellos en una propiedad.

```ts
import {
  amplitudeEnvelope,
  detectBeats,
  pausesBetween,
} from '@rafaelaugusto/jolt/scene/stage'

const buffer = await context.decodeAudioData(bytes)
const envelope = amplitudeEnvelope(buffer.getChannelData(0), buffer.sampleRate)
const words = [
  { time: 300, type: 'word', value: 'Jolt', duration: 380 },
  { time: 800, type: 'word', value: 'moves', duration: 600 },
]
const audio = {
  envelope,
  marks: [...detectBeats(envelope), ...words, ...pausesBetween(words), ...phonemes],
  drive: [
    { node: 'bar', property: 'scaleY', source: 'envelope', mode: 'set', smooth: 60 },
    { node: 'ring', property: 'scale', source: 'beat', shape: 'pulse', amount: 0.3 },
    { node: 'caption', property: 'opacity', source: 'word', shape: 'gate', mode: 'set' },
    {
      node: 'mouth',
      property: 'scaleY',
      source: 'phoneme',
      values: { AA: 1, M: 0.06 },
      mode: 'set',
    },
  ],
}
```

| Forma   | Nivel a lo largo del tiempo                                                                                       |
| ------- | ----------------------------------------------------------------------------------------------------------------- |
| `pulse` | Salta a la fuerza de la marca y se apaga en `decay` ms. Para golpes.                                              |
| `gate`  | Sube en `attack` ms, se mantiene durante la `duration` de la marca y cae en `release` ms. Para palabras y pausas. |
| `table` | Busca el valor de la marca en `values` y llega a él en `blend` ms; `rest` entre marcas. Para fonemas.             |

`source: 'envelope'` lee el volumen directamente, promediado sobre `smooth` ms. El nivel se multiplica por `amount` y entra en la propiedad según `mode`: `add`, `multiply` o `set`. Sin modo, la escala y la opacidad multiplican y el resto suma.

Jolt mide el volumen, encuentra golpes como saltos de volumen y encuentra pausas como huecos entre marcas. Las palabras y los fonemas los pones tú, por ejemplo con los tiempos que devuelve un servicio de voz: Jolt no reconoce el habla. Aquí tampoco se reproduce sonido. Reproduce el archivo con el reproductor de la plataforma y muestrea la escena en el tiempo del reproductor.

<Clip name="swiftui-stage-audio-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: un fragmento de 3,2 segundos dirige una cara. El volumen mueve la barra, ocho golpes detectados hacen pulsar el anillo, las palabras con tiempo llenan el subtítulo, los fonemas abren la boca y la pausa la relaja. La prueba ejecuta el demo en silencio y el vídeo no tiene sonido. No es una grabación en dispositivo físico." />

## Web {#web}

La misma llamada funciona en el navegador. Dibujar es cosa tuya: este ejemplo escribe cada nodo en CSS.

```ts
for (const [id, element] of elements) {
  const {
    x = 0,
    y = 0,
    rotate = 0,
    scaleX = 1,
    scaleY = 1,
    blur = 0,
    zIndex = 0,
  } = frame.nodes[id] as Record<string, number>
  element.style.transform = `translate(${x}px, ${y}px) rotate(${rotate}deg) scale(${scaleX}, ${scaleY})`
  element.style.filter = blur ? `blur(${blur}px)` : ''
  element.style.zIndex = String(Math.round(zIndex))
}
```

<Clip name="web-orchestration-directed-chromium" caption="Chromium en macOS: una escena con seguidores, una etiqueta que se balancea, un rótulo bajo tres reglas, una flecha que mira al líder y un anillo al compás. Se reproduce y vuelve, después toman el control una cámara que sigue con profundidad de campo y otra que encuadra dos sujetos, y el escenario se estrecha. Imágenes de navegador." />

## SwiftUI {#swiftui}

El staging es el mismo JSON, o los mismos valores construidos en Swift, en iOS 17+ y macOS 14+. `JoltStagedScene` es `Sendable`.

```swift
import JoltSwiftUI

let staged = try JoltScene(JoltMotionDocument(json: document))
    .staged(JoltSceneStaging(json: staging))

struct Stage: View {
    let frame: JoltSceneFrame
    var body: some View {
        ZStack(alignment: .topLeading) {
            Subject().joltFrame(frame["lead"])
            Label().joltFrame(frame["label"])
        }
    }
}

Stage(frame: staged.sample(at: time))
```

`joltFrame(_:)` también aplica el `blur` y el `zIndex` de la cámara. Construido en Swift, un staging se lee como los datos:

```swift
let staging = JoltSceneStaging(
    viewport: .init(width: 340, height: 190),
    nodes: ["pointer": .init(x: 40, y: 60, width: 28, height: 28),
            "label": .init(x: 90, y: 20, width: 96, height: 26)],
    constraints: [
        .distance(node: "label", target: "pointer", min: 60, max: 90),
        .inside(node: "label", padding: 8),
    ])
let rules = try JoltStagedScene(staging: staging)
let placed = rules.resolve(["pointer": ["x": drag.width, "y": drag.height]])
```

`JoltAudioEnvelope(contentsOf:)` mide un archivo de audio con AVFoundation, `envelope.beats()` encuentra golpes y `JoltAudioMark.pauses(between:)` encuentra pausas.

## Límites {#limits}

- Los nodos siguen planos y de cara a quien mira. La cámara los mueve, escala y desenfoca, y una órbita los desplaza según la profundidad sin girarlos.
- Las reglas ven cajas, no formas: la caja recta alrededor de cada nodo después de `x`, `y`, escala y rotación.
- `zIndex` ordena hermanos. Los nodos en contenedores distintos siguen el orden de sus contenedores.
- Un resorte se resuelve como máximo durante diez minutos de escena y mantiene su valor después.
- NativeScript usa la misma entrada y obtiene los mismos números. Aplicarlos a las vistas en cada fotograma desde JavaScript cuesta una llamada nativa por vista, así que allí sirve más para exportar, generar miniaturas y recorrer el tiempo que para reproducir.
- La detección de golpes lee solo el volumen. No sigue el tempo ni el tono.

## Coste {#cost}

La entrada ocupa 5,4 KB en gzip por sí sola y no añade nada a las demás. En Node 26 en un Mac con Apple Silicon, una escena de 24 nodos con 20 resortes en cadena, tres reglas y una cámara que sigue tardó unos 3 ms en montarse, 5 ms en resolver una vez sus 3,4 segundos de resortes y unos 0,01 ms por fotograma después.
