# Sensores del dispositivo {#motion-from-your-phone}

`sensor()` proporciona rotación y gravedad al gráfico de valores nativos existente de Jolt. Una fuente puede inclinar una tarjeta, mover su resaltado y compensar un fondo, con resortes nativos suavizando el resultado. Importe el punto de entrada opcional `@rafaelaugusto/jolt/sensors`. Disponible desde **0.1.0-rc.1**; reconstruir la aplicación nativa.

<Clip name="device-sensors-physical-ios" caption="iPhone 17 Pro físico, iOS 27.2, demo Release: la rotación y la gravedad reales de Core Motion mueven la tarjeta, el reflejo y el paralaje con suavizado mediante springs nativos. Interfaz en inglés, captura de pantalla por USB a velocidad original. Muestra la respuesta al movimiento; no mide la precisión de los ejes ni el rendimiento." />

<Clip name="device-sensors-physical-android" caption="ASUS_Z017DC físico, Android 8 / API 26, diagnóstico en inglés: los sensores reales inclinan la tarjeta nativa. Tiempo original, grabación reutilizada del ensayo manual. Muestra respuesta al movimiento; las etiquetas de las poses no demuestran calibración de ejes ni rendimiento." />

<Clip name="device-sensors-ios" caption="iOS 26.2 simulator: real native views driven by explicitly simulated sensor inputs, with actual taps to pause, resume, recenter and reduce motion. Velocidad original. El simulador no tiene hardware de movimiento; Este no es un sensor de dispositivo físico ni evidencia de rendimiento." />
<Clip name="device-sensors-ios-pt" caption="Simulador iOS, portugués: la misma vista previa de entrada nativa y controles de ciclo de vida. La pantalla identifica la entrada simulada." />
<Clip name="device-sensors-android" caption="Emulador Android 16: la tarjeta nativa, la luz y el paralaje siguen muestras de prueba explícitas. El ADB real toca pausar, reanudar y reducir movimiento el ejercicio. Velocidad original; El hardware emulado y las muestras de prueba no establecen el rendimiento del dispositivo físico." />
<Clip name="device-sensors-android-pt" caption="Emulador Android, portugués: reproducción nativa con entradas simuladas visiblemente etiquetadas y controles traducidos." />

## Segundo plano y reentrada en la pantalla {#background-and-reentry}

La auditoría del ciclo de vida ejecuta cinco ciclos reales de inicio y retorno a la aplicación en tres instancias separadas de **Move the light**. Verifica que los valores y las poses nativas de la tarjeta y su reflejo se conserven al reanudar, que las actualizaciones continúen, que una pausa explícita se mantenga y que los registros de sensores, las fuentes y los nodos de valores nativos vuelvan a cero al liberar cada ruta.

El primer ciclo utiliza la adquisición de la plataforma: el emulador Android elimina sus dos registros de sensores en segundo plano y los restaura al volver; el simulador iOS conserva correctamente la alternativa para hardware no disponible. Los ciclos siguientes utilizan la vista previa nativa con entradas simuladas, identificadas en pantalla. Esto valida el ciclo de vida, sin medir precisión física, latencia ni batería. La auditoría confirmó la implementación existente sin cambiar la API pública de sensores. Consulte el [registro, verificador y procedimiento de reproducción](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md#background-and-reentry-audit-2026-10-29).

<Clip name="sensor-lifecycle-ios" caption="Simulador iOS 26.2, demo en inglés: inicio y retorno reales, pausa explícita y tres entradas en la pantalla con reproducción nativa de entradas de sensores identificadas como simuladas. Tiempo original. Core Motion no está disponible en el simulador; evidencia del ciclo de vida, no del rendimiento físico." />
<Clip name="sensor-lifecycle-android" caption="Emulador Android 16 / API 36, demo en inglés: inicio y retorno reales y navegación repetida. El primer ciclo comprueba las suscripciones a sensores emulados; los ciclos de movimiento usan entradas identificadas como simuladas. Tiempo original; sin afirmar precisión o rendimiento en dispositivos físicos." />

## Intervalos de muestreo en el dispositivo físico {#physical-sampling-intervals}

Una segunda auditoría en el iPhone físico verifica doce ventanas: `auto`, 16/33/100 ms, fuentes con distintas frecuencias solicitadas, eliminación de enlaces individuales y del consumidor más rápido, reconexión y liberación de recursos. La adquisición compartida baja de unas 66 a 10 muestras/s al retirar el consumidor rápido y se detiene al eliminar el último enlace. Todas las ventanas medidas tienen cero callbacks JavaScript. Consulte las [tasas capturadas y el procedimiento de reproducción](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md#physical-sampling-intervals-2026-10-29). Son comprobaciones breves de corrección en un dispositivo; los commits nativos no equivalen a FPS presentados.

<Clip name="sensor-intervals-physical-ios" caption="iPhone 17 Pro físico, iOS 27.2, demo Release con diagnóstico en inglés: doce ventanas reales de muestreo de Core Motion, adquisición compartida, eliminación de enlaces y liberación de recursos. Captura USB con tiempo original; sin entradas simuladas ni necesidad de inclinar el dispositivo. Los contadores muestran muestreo y commits nativos, no FPS presentados." />

## Conectar una fuente {#connect-a-source}

```ts
import { bind, motionScope, springValue } from '@rafaelaugusto/jolt'
import { sensor } from '@rafaelaugusto/jolt/sensors'

const scope = motionScope()
const rotation = sensor('rotation', { scope })
const gravity = sensor('gravity', { scope, interval: 'auto' })
const tilt = scope.add(springValue(rotation.y, { stiffness: 155, damping: 23 }))

// use() recreates bindings after suspension; add(cleanup) would remove them permanently.
scope.use(() => bind(card, { rotateY: tilt.to([-0.6, 0.6], [-20, 20]) }))
scope.use(() => bind(highlight, { x: tilt.to([-0.6, 0.6], [-90, 90]) }))
scope.use(() => bind(background, { x: gravity.x.to([-6, 6], [-35, 35]) }))

// Optional explicit actions:
rotation.recenter()
scope.suspend()
scope.resume()
// When the screen is permanently released:
scope.dispose()
```

Las fuentes permanecen inactivas hasta que un enlace de vista cargado o una suscripción JS explícita las necesite. La demanda se propaga a través de cadenas de resortes nativas; pausar al último seguidor, descargar la última vista vinculada o eliminar su vinculación detiene la suscripción de hardware. Mantenga la fuente en un alcance y deséchela cuando haya terminado. `get()` y `snapshot()` leen el último valor sin iniciar el muestreo.

## Valores y coordenadas {#values-and-coordinates}

| Fuente                | Valores            | Contrato                                                                                                                                                                            |
| --------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rotation`            | `x`, `y`, `z`      | Ángulos de Euler XYZ extrínsecos relativos, radianes; ZYX equivalentemente intrínseco. La identidad es la primera lectura válida. Asigne radianes a los grados de rotación de Jolt. |
| `rotation.quaternion` | `x`, `y`, `z`, `w` | Cuaternión de Hamilton normalizado, con continuidad de signo entre muestras. En relación con la postura inicial del dispositivo, no con el norte magnético.                         |
| `gravity`             | `x`, `y`, `z`      | Aceleración gravitacional hacia abajo en m/s². Un teléfono plano boca arriba tiene z aproximadamente −9,80665. Esto no es aceleración total ni aceleración lineal.                  |

El `coordinates: 'interface'` predeterminado usa x hacia la derecha, y hacia arriba y z fuera de la pantalla visible. El código nativo reasigna los ejes después de la rotación de la pantalla. `'device'` mantiene los ejes hardware del dispositivo, independientemente de la orientación de la interfaz; en Android, siguen la orientación natural del dispositivo, incluidas las tabletas nativas en formato horizontal. La base de rotación se transforma junto con los ejes, por lo que cambiar la orientación de la interfaz no convierte una pose de identidad en una rotación artificial de 90°.

La rotación utiliza una referencia arbitraria y no magnética: Core Motion de `XArbitraryZVertical` en iOS y `TYPE_GAME_ROTATION_VECTOR` en Android. La guiñada puede desviarse. `recenter()` hace que la siguiente pose válida sea la identidad. Reanudar la rotación relativa del reanclaje para preservar su postura anterior; la gravedad reanuda la medición real. Utilice `springValue()` para cambios de gravedad suaves. Los ángulos de Euler tienen límites de envoltura y bloqueo de cardán: use rangos de inclinación modestos para vinculaciones escalares. La interpolación 3D completa necesita una interpolación con reconocimiento de cuaterniones; Hacer surgir de forma independiente cuatro componentes de cuaterniones no es un problema.

## Muestreo y propiedad {#sampling-and-ownership}

`interval` acepta `'auto'` (el intervalo informado de la pantalla) o de 5 a 1000 milisegundos. La solicitud respeta los límites del hardware y no promete una cadencia exacta. Rotación/gravedad en iOS comparten una suscripción Core Motion; las fuentes adicionales descritas abajo usan grupos separados. Android comparte un oyente nativo por tipo de sensor disponible. Los consumidores compatibles utilizan el intervalo solicitado más rápido, y cada fuente fusiona lecturas en su propio intervalo y marcos de visualización. Varios enlaces utilizan los mismos valores retenidos.

La puesta en segundo plano de la aplicación detiene la recopilación de hardware de forma nativa y a través de los enlaces del ciclo de vida de Jolt. `pause()` retiene valores y detiene la recopilación para esa fuente; `play()` reanuda y vuelve a intentar una suscripción fallida. `dispose()` es idempotente, desconecta enlaces, elimina valores nativos y libera suscripciones. Otra fuente activa puede mantener en funcionamiento el hardware compartido.

Reducir los valores predeterminados de movimiento a `reducedMotion: 'pause'`: la recolección del sensor decorativo se detiene y la pose actual permanece quieta. Una aplicación que necesita lecturas para una función no decorativa puede seleccionar explícitamente `'continue'`. La demostración **Mover la luz** utiliza el valor predeterminado y ofrece controles de pausa, centrado y reducción de movimiento en inglés, portugués, español y chino simplificado.

## Disponibilidad y configuración {#availability-and-configuration}

En iOS, agregue un `NSMotionUsageDescription` significativo al Info.plist de la aplicación. Una descripción faltante produce `error: 'missing-motion-usage-description'` antes de iniciar Core Motion. En Android, esta implementación limita las solicitudes a 200 Hz y no requiere permiso de alta frecuencia de muestreo. No existe un retroceso basado en un acelerómetro que se haga pasar por un sensor de gravedad o de rotación.

`available` informa si existe la fuente de hardware necesaria. `status` distingue a `idle`, `starting`, `active`, `paused`, `unavailable`, `error`, `replaying` y `disposed`. `snapshot().error` informa fallas de acceso/inicio o `no-data` si no llega ninguna medición válida durante tres segundos (o tres intervalos solicitados). Se ignoran los valores no válidos y las marcas de tiempo de hardware fuera de servicio. El hardware faltante mantiene un respaldo estático de cero/identidad. La aplicación puede ofrecer un diseño estático normal sin una acción dependiente del movimiento.

`onStatus` es opcional y se ejecuta solo en los límites estatales. `snapshot()` devuelve los últimos valores, la marca de tiempo (milisegundos desde el arranque para el dispositivo o relativos para replay, identificados por `sampleSource`), el recuento de muestras recibidas, el recuento de fotogramas comprometidos, el recuento de devoluciones de llamadas nativas y los milisegundos de procesamiento de confirmación acumulados. Es una lectura de diagnóstico explícita, no una suscripción ni una medición del rendimiento de un extremo a otro. El uso de `.subscribe()` opta explícitamente por la observación JS en el reloj del cuadro; El `bind()` ordinario no necesita una llamada JS por lectura.

## Vista previa reproducible y validación restante {#reproducible-preview-and-remaining-validation}

El botón **Vista previa del movimiento** de la demostración usa `replaySensor()` de `@rafaelaugusto/jolt/testing`. Una secuencia finita de muestras canónicas de cuaterniones/gravedad se pasa al código nativo una vez; La colección de hardware se separa para la reproducción, y las mismas matemáticas, fusión, gráfico de valores y resortes la representan. La pantalla etiqueta la entrada como simulada. Esta es una instalación de prueba, no una disponibilidad de hardware falsa.

La ruta nativa aún necesita el hilo de la interfaz de usuario de la plataforma. Una tarea JavaScript sincrónica en ese subproceso puede detener las actualizaciones de visualización; evitar llamadas JS por muestra no hace que la interfaz de usuario sea inmune al bloqueo.

Las auditorías en iPhone y Android físicos cubren rotación y gravedad reales, adquisición compartida, intervalos solicitados, pausa/reducción de movimiento, retorno del segundo plano y liberación de recursos. Todas las ventanas estables medidas tuvieron cero callbacks JavaScript de sensores. Se confirmó el funcionamiento de la demo manual en Android; las pruebas nativas canónicas cubren unidades y reasignación de ejes de la interfaz. Consulte la [aceptación física, registros y costes medidos del proceso](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md#physical-acceptance-2026-10-30). Los fallos controlados del servicio nativo se recuperan con `play()`; el error de callback inyectado en iPhone no prueba una revocación de permisos del sistema.

Esto completa el alcance inicial de rotación/gravedad de #114 sin cambiar la API de producción. Acelerómetro con gravedad, aceleración lineal, giroscopio y campo magnético continúan en [#256](https://github.com/rafaelaugustos/jolt/issues/256). Los perfiles breves incluyen el coste del diagnóstico y no demuestran calibración de ejes, FPS presentados, latencia entre entrada y pantalla, consumo de batería ni capacidad sostenida.

Contratos de plataforma: [Movimiento del dispositivo Apple](https://developer.apple.com/documentation/coremotion/getting-processed-device-motion-data), [Sensores de movimiento Android](https://developer.android.com/develop/sensors-and-location/sensors/sensors_motion) y [Coordenadas y límites del sensor Android](https://developer.android.com/develop/sensors-and-location/sensors/sensors_overview).

## Fuentes vectoriales adicionales (RC.11) {#vector-sources}

**0.1.0-rc.11** añade cuatro fuentes vectoriales nativas además de rotación y gravedad. Cada fuente expone `x`, `y`, `z` y `unit` de solo lectura y conserva los contratos de demanda, pausa/reanudación, ámbito, movimiento reducido, segundo plano y liberación. La aceptación de esta entrega usa simuladores/emuladores por petición del mantenedor; la precisión y el coste en dispositivos físicos siguen sin verificar.

| Fuente               | Unidad  | Significado                                                                                               |
| -------------------- | ------- | --------------------------------------------------------------------------------------------------------- |
| `acceleration`       | `m/s²`  | Aceleración propia con fuerza de apoyo: un teléfono inmóvil boca arriba tiene Z aproximadamente +9,80665. |
| `linearAcceleration` | `m/s²`  | Traslación física sin gravedad; aproximadamente cero en reposo.                                           |
| `gyroscope`          | `rad/s` | Velocidad angular según la regla de la mano derecha, no un ángulo integrado.                              |
| `magneticField`      | `µT`    | Vector del campo magnético del dispositivo; sin garantía de rumbo o precisión de calibración.             |

La gravedad canónica apunta hacia abajo: `linearAcceleration = acceleration + gravity` para lecturas simultáneas compatibles. No vuelva a restar esa gravedad. Las aceleraciones de Core Motion se convierten desde g con el signo correspondiente. Giroscopio y campo magnético mantienen los ejes nativos de mano derecha. Todos los vectores admiten remapeo dispositivo/interfaz. Rotación, gravedad y aceleración lineal comparten Core Motion procesado; aceleración bruta, giroscopio y campo magnético tienen demanda independiente. Android comparte cada tipo disponible. Disponibilidad y errores siguen siendo explícitos.

```ts
const owner = motionScope()
const rate = sensor('gyroscope', { scope: owner })
owner.use(() => bind(indicator, { x: rate.z.to([-4, 4], [-80, 80]) }))
console.log(rate.unit) // rad/s
owner.dispose()
```

<Clip name="vector-sensors-ios" caption="Simulador iOS 26.2, interfaz en inglés: seis fuentes nativas con muestras de prueba identificadas, toques reales para pausar/reanudar, recrear y mostrar hardware no disponible. Tiempo original; no acredita precisión ni rendimiento de sensores físicos." />
<Clip name="vector-sensors-android" caption="Emulador Android 16 / API 36, interfaz en inglés: toques ADB reales ejercitan seis fuentes, reproducción nativa de entradas de prueba, pausa/reanudación y retorno a servicios emulados. Timestamps originales; no es evidencia de un dispositivo físico." />

## Controles portables de reproducción {#portable-replay-controls}

Disponible en **0.1.0-rc.18.2**.

`replaySensor(source, samples, options?)` ahora devuelve `SensorReplay` en NativeScript con los mismos controles que `@rafaelaugusto/jolt/web/testing`. `finished` resuelve `true` solo después de entregar la última muestra; detener, reemplazar la reproducción o desechar su fuente resuelve `false`. `stop()` y `dispose()` afectan solo a esa reproducción y restauran la entrada del dispositivo cuando la demanda y disponibilidad lo permiten. Los demás consumidores siguen activos.

El handle expone `paused`, `disposed`, `time` y `duration`. La reproducción automática nativa usa el reloj de pantalla nativo, sin temporizadores JS por muestra. `{ manual: true }` habilita `advanceTo(ms)`: el tiempo debe ser finito, creciente y estar dentro de la duración. `pause()`/`play()`, la pausa de la fuente, la falta de consumidores y la suspensión de la aplicación retienen la reproducción. Avanzar exige un consumidor activo y una fuente sin pausa. Mantenga un binding cargado o una suscripción explícita durante la prueba.

```ts
import { sensor } from '@rafaelaugusto/jolt/sensors'
import { bind } from '@rafaelaugusto/jolt'
import { replaySensor, type SensorReplay } from '@rafaelaugusto/jolt/testing'

const source = sensor('acceleration', { coordinates: 'device' })
const off = bind(indicator, { x: source.x })
const replay: SensorReplay = replaySensor(
  source,
  [
    { time: 0, values: [0, 0, 0] },
    { time: 600, values: [60, 0, 0] },
    { time: 1200, values: [120, 0, 0] },
  ],
  { manual: true },
)
replay.advanceTo(0)
replay.advanceTo(600)
replay.pause()
replay.play()
replay.advanceTo(1200)
const completed = await replay.finished
console.log(completed, source.snapshot().sampleSource) // true, 'replay'
off()
source.dispose()
```

`snapshot().sampleSource` es `'none'`, `'replay'` o `'device-event'`. Tras finalizar o detener, los valores retenidos siguen marcados como `'replay'` hasta aplicar una lectura del dispositivo. `timestamp` indica milisegundos relativos en una reproducción y milisegundos desde el arranque para el dispositivo. La entrada sintética nunca cambia la disponibilidad del hardware ni concede permisos.

<Clip name="portable-lifecycle-ios" caption="iPhone 16 Pro, simulador iOS 26.2: toques reales de XCTest verifican tamaño LTR/RTL, movimiento, reproducción manual/automática, pausa, reanudación, reemplazo y descarte. Entradas sintéticas; sin afirmar precisión física. Interfaz en inglés y tiempo original." />

<Clip name="portable-lifecycle-android" caption="Emulador Android API 36: toques reales por ADB verifican los mismos controles y el retorno al sensor del emulador mientras otro consumidor continúa. Entradas sintéticas; sin afirmar precisión física. Interfaz en inglés y tiempo original." />

<Clip name="sensor-replay-web" caption="Chromium: clics reales avanzan una reproducción manual, pausan, reanudan y finalizan conservando la etiqueta replay. Entradas sintéticas, interfaz en inglés y tiempo original." />

## SwiftUI en iOS {#swiftui}

Añade `NSMotionUsageDescription` a la app y explica por qué necesita el movimiento. Inicia la fuente en el ámbito de la vista. Observa `rotation.x/y/z` en radianes relativos y `gravity.x/y/z` en m/s². La suspensión y el paso a segundo plano detienen el sensor. Al reanudar, la primera muestra recalibra la rotación. Reducir movimiento pone los dos vectores a cero. Un Mac o un dispositivo sin el hardware necesario informa `.unavailable`. Para una reproducción determinista, usa `source: .replay` y entrega un `JoltSensorSample` a `replay(_:)`.

```swift
let sensor = try scope.retain(JoltDeviceMotion())
sensor.start()
// sensor.rotation.y, sensor.gravity.x
```

<Clip name="swiftui-sensor-ios" :autoplay="false" caption="Simulador de iPhone 17 Pro, SwiftUI. Las muestras reproducidas inclinan la tarjeta y desplazan el brillo. La pausa mantiene la posición y Reducir movimiento la devuelve al reposo. El mantenedor confirmó por separado la inclinación en un iPhone 17 Pro físico." />
