# SwiftUI: liberaciones, física y gestos {#swiftui-releases-physics-and-gestures}

**No está en 0.1.0 (Beta).** Estas API llegan en la próxima versión de `JoltSwiftUI`, para iOS 17+ y macOS 14+. Llevan a SwiftUI lo que [drag](./drag), [gravedad](./gravity), [física de círculos](./circle-physics), [grafos de interacción](./interaction-graphs), [reordenación](./reorder) y [presets](./presets) ya hacen en NativeScript y en la Web. Consulta [instalación](./swiftui) y [propiedad de los recursos](./swiftui-motion).

## Liberación del arrastre {#drag}

`JoltDragModel` usa la velocidad al soltar. Con `.snap`, un resorte lleva la vista a la parada más cercana al punto donde llegaría por inercia, así que un lanzamiento corto puede pasar varias paradas. Sin paradas, la vista se queda donde la dejas.

```swift
@StateObject private var drag = try! JoltDragModel(
    bounds: .init(x: 0...240, y: 0...0),
    snaps: [0, 80, 160, 240].map { CGPoint(x: $0, y: 0) },
    axis: .x, rubberband: true)

Card().joltDrag(drag)
```

- `axis: .x` o `.y` bloquea la otra dirección.
- `rubberband: true` deja que la vista pase el límite con resistencia creciente y vuelva con un resorte. Sin él, el límite es rígido: la vista nunca lo pasa, ni siquiera mientras el resorte se asienta.
- `release: .inertia(friction: 0.998)` se desliza hasta detenerse dentro de los límites, o hasta una parada si el modelo tiene alguna.
- Un dedo o ratón quieto durante más de 80 ms antes de soltar no lanza nada.
- x crece desde el borde inicial. En diseños de derecha a izquierda la vista ahora sigue al dedo; antes iba hacia el lado contrario.

Con Reducir movimiento, la vista va directamente a su destino.

## Gravedad y retraso {#gravity}

```swift
Ball().joltMotion(
    to: dropped ? try! JoltPose(y: 120) : .identity,
    transition: try! .gravity(acceleration: 1800, restitution: 0.55).delay(90))
```

`.gravity` cae hacia el destino en puntos por segundo al cuadrado y rebota en él sin pasarlo. `restitution` es la parte de la velocidad que conserva cada rebote, de 0 a menos de 1; un valor que necesitaría más de 512 rebotes o 60 segundos se rechaza al empezar el movimiento. En `joltMotion`, una pose cae en línea recta a lo largo de su cambio y SwiftUI mezcla una interrupción. En cambio, un `JoltMotionValue` transmite su velocidad.

`.delay(_:)` funciona con todas las transiciones y `JoltPresetParameters(delay:)` con todos los presets. Una animación repetida solo espera antes de la primera pasada.

`JoltTransition.Kind` tiene dos casos nuevos, `gravity` y `segments`. Añádelos si tu código recorre todos los casos en un switch.

## popOut y presets de atención {#attention}

`JoltPreset.popOut` crece un poco antes de salir, como la receta compartida. Nueve presets de atención se reproducen sobre la pose de la propia vista y vuelven a ella: `pulse`, `bounce`, `shake`, `wiggle`, `heartbeat`, `jelly`, `flash`, `tada` y `spin`.

```swift
Bell().joltAttention(.shake, trigger: unread)
Dot().joltAttention(.pulse, while: recording)
```

`milliseconds:` estira la receta completa. Para controlarlos desde un modelo, conserva un `JoltAttentionPlayer` con `play`, `finish`, `cancel` y `pause`. Reducir movimiento omite los presets que mueven la vista y mantiene `flash`.

<Clip name="swiftui-release-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: una liberación lenta queda en la parada cercana, un lanzamiento llega a la última, el borde elástico vuelve, cuatro bolas caen con retrasos escalonados, unas tarjetas salen con popOut y se reproducen cinco presets de atención. No es una grabación en dispositivo físico." />

## Física de círculos {#physics}

`JoltPhysicsWorld` ejecuta el mismo kernel C del plugin iOS de NativeScript: círculos que caen, chocan, cuelgan de resortes y se detienen en puntos de ajuste. `JoltPhysicsBoard` los dibuja con tus vistas.

```swift
@StateObject private var world = try! JoltPhysicsWorld(
    size: CGSize(width: 340, height: 440),
    bodies: [
        .init("swing", radius: 30, x: 80, y: 120,
              attachment: .init(anchor: CGPoint(x: 110, y: 0), length: 110, line: .init())),
        .init("ball", radius: 40, x: 170, y: 220, mass: 2),
    ])

JoltPhysicsBoard(world) { id in Circle().fill(id == "ball" ? .indigo : .cyan) }
    .frame(width: 340, height: 440)
```

Las posiciones son centros en puntos, con x hacia la derecha en todos los idiomas. Un tablero de otro tamaño escala posiciones, anclas y puntos de ajuste; los radios y las longitudes de los resortes no cambian. La vista de un cuerpo se construye una vez, no en cada fotograma.

|                        | Límite                                                       |
| ---------------------- | ------------------------------------------------------------ |
| Cuerpos                | 1–16, radio 12–256 pt, masa 0,1–100, sin solaparse al inicio |
| Velocidad              | 1.200 pt/s, también mientras un dedo sujeta el cuerpo        |
| Resortes entre cuerpos | 32, como máximo 4 por cuerpo                                 |
| Puntos de ajuste       | 1–8 por cuerpo; no se combinan con un ancla ni con un enlace |

`impulse`, `attach`, `link`, `unlink`, `snap(_:to:)`, `reset`, `cancel`, `pause`, `play` y `snapshot()` controlan el mundo. El reloj se detiene cuando todos los cuerpos están en reposo. `status` indica `running`, `sleeping`, `paused`, `invalidBounds` o `disposed`. Un bloqueo de más de 100 ms se descarta, no se recupera. Reducir movimiento pausa el mundo; usa `reducedMotion: .ignore` solo cuando el movimiento sea el contenido.

Un cuerpo no tiene acción de accesibilidad propia. Ofrece botones que llamen a `snap(_:to:)` o `impulse` para todo lo que la persona deba hacer.

<Clip name="swiftui-physics-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: se lanza un círculo, otro se detiene en un punto de ajuste, un resorte tira del tercero hacia el dedo, y luego impulso, pausa y reinicio. No es una grabación en dispositivo físico." />

## Pellizco, rotación y destinos de la app en los grafos {#graphs}

`JoltInteractionGraph` ahora acepta entradas `pinch` y `rotate`, valores de drag con `start: 'pointer'` y destinos desde tu código. Los documentos son los mismos que ejecutan las [otras plataformas](./interaction-graphs#inputs).

```swift
try graph.move("scale", to: 1)                  // with the value's own spring
try graph.move("split", to: 160, animated: false)
let speed = try graph.velocity("x")
```

`move` mantiene el valor dentro de sus límites, ignora sus puntos de ajuste y lanza un error si el nombre no es de un valor de drag. El pellizco y la rotación usan `MagnifyGesture` y `RotateGesture` de SwiftUI, así que el umbral de inicio es el de Apple. Las entradas `scroll` se siguen rechazando.

<Clip name="swiftui-graph-gestures-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: dos dedos amplían la foto a 2× y la giran a 90°, un dedo la mueve y la app la restablece; después un toque coloca el divisor, un arrastre lo mueve y la app lo centra. No es una grabación en dispositivo físico." />

## Reordenación horizontal y en cuadrícula {#reorder}

`JoltReorderCollection` arrastra elementos completos: tras pulsar 350 ms en iOS, y al instante con el ratón en macOS. El `layout` del modelo los coloca.

```swift
@StateObject private var photos = try! JoltReorderModel(
    ids, rowHeight: 84, spacing: 10, layout: .grid(columns: 3)) { move in
        save(move.key, before: move.beforeKey)
    }

JoltReorderCollection(photos) { id in Photo(id) }
```

- `.horizontal`: `rowHeight` es el ancho del elemento. `measuresRows: true` mide cada ancho.
- `.grid(columns:)`: celdas iguales que comparten el ancho; `rowHeight` es su altura.
- Mantener un elemento cerca del borde desplaza la lista. El orden horizontal y las columnas siguen la dirección del diseño.
- VoiceOver recibe "Move back" y "Move forward", que puedes [traducir](./accessibility-text#swiftui). En macOS, las flechas mueven el elemento enfocado.
- Con Reducir movimiento, se reordena sin animación.

`JoltReorderList` y `JoltLazyReorderList` no cambian.

<Clip name="swiftui-reorder-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reales de XCTest: un elemento avanza dos lugares en la lista horizontal, otro se desplaza hasta el final desde el borde y luego se mueven dos celdas de la cuadrícula, una de ellas mientras esta se desplaza. No es una grabación en dispositivo físico." />

## Frecuencia de fotogramas {#frame-rate}

`JoltClock` pide la frecuencia máxima de la pantalla, hasta 120 Hz. Un iPhone con ProMotion también necesita esta clave en el Info.plist de la app; sin ella, iOS mantiene el reloj en 60 Hz. Xcode no la añade desde un ajuste de compilación, así que ponla en un archivo Info.plist.

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

`try JoltClock.shared.setFrameRate(.upTo(60))` fija un límite menor, de 10 a 240, para ahorrar energía. En un Mac con pantalla de 120 Hz, el reloj midió 120 actualizaciones por segundo antes y después de este cambio, y 29,7 con `.upTo(30)`. No se midió ProMotion en un iPhone.

## Evidencia y límites {#limits}

Fixtures generadas comparan la gravedad, las liberaciones de arrastre, los retrasos, popOut, los presets de atención y sesiones completas de física con los cálculos TypeScript compartidos. Las pruebas de interfaz manejan los cuatro labs con toques reales en el simulador de iOS, también en un diseño de derecha a izquierda. Las grabaciones son del simulador de iOS; muestran el comportamiento, no el rendimiento en dispositivos.
