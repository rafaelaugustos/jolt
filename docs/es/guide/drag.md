# Arrastrar, lanzar y ajustar {#drag-fling-and-snap}

Disponible en RC.12: [interacción y profundidad](./interaction-depth) añade drop zones, audio/cues opcionales, inspección y contratos Web de paths, 3D y sombras.

`drag()` sigue un solo dedo, restringe la traducción y lleva la velocidad de liberación a una animación nativa. Agregado en beta.8.

En SwiftUI, usa [`JoltDragModel`](./swiftui-dynamics#drag).

<Clip name="drag-ios" caption="Arrastre real con liberación limitada, banda elástica y tres puntos de ajuste del panel en el simulador iOS." />

```ts
import { drag } from '@rafaelaugusto/jolt'

const panel = drag(sheet, {
  axis: 'y',
  bounds: { top: 0, bottom: 600 },
  snap: [0, 300, 600],
  rubberband: true,
})

panel.dispose()
```

## Coordenadas y liberación {#coordinates-and-release}

`axis` es `'x'`, `'y'` o `'both'` (predeterminado). Los límites y puntos de ajuste son **coordenadas de traslación absolutas en DIPs**, en relación con la posición de diseño de la vista. No son coordenadas de pantalla ni el rectángulo de un contenedor. Configure usted mismo `right` según la distancia de viaje disponible; `drag()` no mide el tamaño de la tarjeta y lo resta. Los bordes omitidos son ilimitados. Los límites deben ser finitos y ordenados; Los bordes iguales bloquean un eje.

Snap acepta una matriz para cada eje habilitado, o `{ x: [...], y: [...] }`. Los puntos deben ser finitos, no vacíos y estar dentro de los límites de ese eje. Gana el punto más cercano al aterrizaje de desintegración proyectado; Los lazos eligen el primero en la lista. Por tanto, la velocidad afecta la selección. Sin ajuste, la vista desacelera con `friction` (`0.998` predeterminado, estrictamente entre 0 y 1, retenido cada milisegundo).

Los límites estrictos son los predeterminados: el seguimiento y la liberación permanecen dentro de los límites. Con `rubberband: true`, arrastrarse más allá de un borde encuentra una resistencia cada vez mayor. Una liberación fuera de los límites vuelve. Un lanzamiento que alcanza un límite transmite su velocidad restante a un resorte de borde. Un chasquido utiliza un resorte críticamente amortiguado que transmite la velocidad de liberación; La banda elástica le permite exceder brevemente los límites. Un eje de ajuste omitido mantiene la descomposición libre.

Una traducción existente se conserva cuando comienza el seguimiento. Un nuevo gesto interrumpe los ejes seleccionados en su presentación actual; otras propiedades siguen animando. Tocar durante una liberación detiene esa liberación inmediatamente. Si el tacto nunca se convierte en una panorámica, la vista permanece en esa posición. Configurar límites/ajuste antes de la creación; Se copian las opciones. Deséchelos y vuelva a crearlos para cambiarlos después de los cambios de diseño.

## Dónde empieza un arrastre {#drag-start}

El punto que agarras se queda bajo el dedo. En iOS, un toque solo se convierte en arrastre cuando UIKit reconoce la panorámica, unos puntos después de empezar el movimiento. La distancia recorrida hasta entonces se suma cuando empieza el arrastre, así que la vista alcanza al dedo en su primer movimiento en lugar de quedarse atrás. Android y la Web ya miden desde el toque inicial, incluidos los arrastres que una [relación de gestos](./motion-contracts#gesture-relationships) o el `dragFromPress` de la Web admiten más tarde. El momento en que un toque se convierte en arrastre, la velocidad de liberación y las relaciones de gestos no cambian.

Hasta la 0.1.0-rc.27, iOS contaba desde el punto en que UIKit reconoció la panorámica, así que la vista se quedaba detrás del dedo esa distancia durante todo el arrastre: unos 10 pt en un arrastre lento en un iPhone 17 Pro, más tras un inicio rápido.

<Clip name="drag-start-ios-simulator" :width="420" caption="Simulador de iOS 27 (iPhone 17 Pro), arrastres lentos de XCTest a 60 pt/s. El anillo marca el dedo y el punto, el lugar que agarró. Primero contando desde el reconocimiento de la panorámica, como hasta la 0.1.0-rc.27: el punto va 10–12 pt detrás del dedo. Después contando desde el toque inicial: 0 pt. Toques sintetizados, no un dedo en un dispositivo." />

## Conducir un valor de movimiento {#driving-a-motion-value}

Con `value`, el gesto mueve un [valor de movimiento](./motion-values#dragging) en lugar de la vista, por lo que una hoja puede mover la página detrás de ella, un fondo y cualquier otra cosa vinculada a ese valor. El eje es `'x'` o `'y'` y los límites y puntos de ajuste están en las unidades del valor:

```ts
const y = motionValue(380)
bind(sheet, { y })
bind(backdrop, { opacity: y.to([0, 380], [0.5, 0]) })
drag(sheet, { axis: 'y', value: y, bounds: { top: 0, bottom: 380 }, snap: [0, 190, 380] })
```

## Predicción del toque {#prediction}

El fotograma que muestra un arrastre llega a la pantalla después del toque que lo movió, así que una vista arrastrada queda detrás de un dedo rápido. Con `predict: true`, Jolt dibuja la vista donde la plataforma predice que va el dedo, en lugar de en el último toque informado:

```ts
drag(card, { predict: true })
```

La predicción solo mueve lo que se dibuja mientras el dedo se mueve. `onMove` informa la posición real. La velocidad de liberación, la elección del snap y la liberación misma parten del toque real, así que una vista liberada nunca conserva un desplazamiento previsto. Los límites y el rubberband se aplican a la posición dibujada, y `controller.position` la lee. La predicción viene desactivada por defecto.

iOS usa el último de `UIEvent.predictedTouches(for:)` en cada evento táctil. Android 6.0 y posteriores usan `MotionEventPredictor` de AndroidX. Jolt no incluye esa biblioteca, así que una aplicación que activa la predicción la añade en `App_Resources/Android/app.gradle`:

```groovy
dependencies {
  implementation 'androidx.input:input-motionprediction:1.0.1'
}
```

Sin ella, `drag()` lanza un error cuando `predict` es true, antes de registrar nada. En Android 5 no hay predictor y la vista sigue el toque real. En un iPhone, los toques sintetizados por XCTest llegaron sin predicción en nuestras pruebas, así que las pruebas de UI ven el toque real. El [arrastre web](./web-gestures#drag) acepta la misma opción.

Una predicción extrapola el movimiento reciente, así que se pasa cuando el dedo gira bruscamente: la vista adelanta al dedo durante uno o dos fotogramas y vuelve. Un dedo quieto ya no envía movimientos, así que, cuando no llega ninguno en 40 ms, Jolt vuelve a dibujar la vista en el toque real.

<Clip name="drag-prediction-android-emulator" :width="420" caption="Emulador de Android 15 (API 35) a 60 Hz: trayectos inyectados en zigzag, círculo, rápido y medio con la predicción desactivada y luego activada. El contorno marca el último toque real. Velocidad original; no es evidencia de un dispositivo físico." />

En ese emulador, con toques inyectados cada 8 ms, la predicción acercó la tarjeta dibujada al dedo unos 2 DIP a 400 DIP/s, 6 DIP en el círculo y 2 DIP en el zigzag, y 1–2 DIP en líneas rectas a 1000 y 2000 DIP/s. Los giros del zigzag se pasaron hasta 5 DIP. Sin el retorno tras 40 ms, la tarjeta quedaba hasta 21 DIP más allá de un dedo detenido durante unos 200 ms; con él, como mucho dos fotogramas. La predicción sigue desactivada por defecto porque esas mejoras vienen de un emulador. En un iPhone 17 Pro físico, UIKit adjuntó una predicción a cerca de un evento de movimiento de cada diez durante un arrastre lento hecho a mano, y a ninguno de los toques de XCTest, así que `predict: true` cambia poco allí, mientras que los giros bruscos aún pueden pasarse. Las pantallas táctiles reales varían, así que mide con tu propio contenido antes de activar la predicción. Las trazas y el método están en [los resultados del benchmark](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-13-touch-prediction.md).

## Eventos {#events}

```ts
drag(card, {
  axis: 'x',
  bounds: { left: -160, right: 160 },
  snap: [-160, 0, 160],
  onStart: ({ x, y }) => highlightCard(),
  onMove: ({ x, y, velocityX, velocityY }) => updateReadout(x, y),
  onRelease: ({ target, animation }) => {
    void animation.finished.then((completed) => {
      if (completed) savePosition(target)
    })
  },
  onCancel: () => clearHighlight(),
  onSettle: ({ x, y }) => clearHighlight(),
})
```

Las posiciones y velocidades utilizan DIPs y DIPs/segundo. Los ejes deshabilitados tienen velocidad cero. Más allá de un borde, la velocidad informada incluye la resistencia de la banda elástica. `onRelease` recibe el proyectado `target` en reposo y el `PlaybackAnimation` que juega hacia él. `onSettle` se activa solo después de completarse exitosamente. Los identificadores de versión reemplazados o cancelados resuelven `false`; efectos de finalización de guardia en consecuencia. Las devoluciones de llamada podrán cancelar o disponer de su propio controlador. Mantenga las devoluciones de llamada de movimiento ligeras.

## Propiedad y ciclo de vida {#ownership-and-lifecycle}

```ts
const motion = motionScope() // or useMotionScope() in Vue setup
const controller = motion.drag(card, { axis: 'x' })

controller.position // current motion position; x and y
controller.dragging
controller.settling
controller.cancel() // freeze current input/release, remain subscribed
controller.pause() // cancel and detach input
controller.play() // accept a fresh gesture
motion.dispose() // remove listeners and cancel owned release
```

`pause()` cancela, en lugar de mantener un gesto o soltar para reproducirlo más tarde. Lo llama suspensión de alcance; El reanudación de alcance acepta nuevos gestos. Un controlador pausado manualmente permanece en pausa durante la suspensión del alcance. La descarga nativa y la suspensión de la aplicación cancelan la entrada/liberación y desconectan los oyentes de gestos. Vuelva a cargar/reanudar la conexión mientras el controlador esté activo y no en pausa manualmente. El `dispose()` explícito es terminal e idempotente. Un segundo `drag()` en la misma vista dispone del primero; Las opciones no válidas dejan la primera intacta. La eliminación solo detiene su propio controlador de liberación, preservando las animaciones más nuevas iniciadas por otros propietarios.

La cancelación congela la posición actual, incluso si está fuera de los límites. No produce una devolución de llamada de aventura, liberación o acuerdo. La cancelación multitáctil y de gestos nativos cancela el gesto. `isEnabled = false` impide el seguimiento. El movimiento reducido mantiene el seguimiento directo de los dedos y aplica inmediatamente el objetivo en reposo después del lanzamiento.

## Comportamiento y alcance de la plataforma {#platform-behavior-and-scope}

El seguimiento utiliza las devoluciones de llamada panorámicas sincrónicas del subproceso principal de NativeScript y las escrituras de propiedades de JavaScript. iOS utiliza la traslación/velocidad de `UIPanGestureRecognizer` en las coordenadas principales, con la traslación contada desde el toque inicial ([dónde empieza un arrastre](#drag-start)). Android estima la velocidad a partir de una ventana reciente de marcas de tiempo y posiciones de eventos de movimiento sin procesar, evitando la retroalimentación a medida que el objetivo se mueve. Las curvas de liberación se muestrean una vez y se reproducen con los controladores de fotogramas clave nativos existentes; no hay ningún bucle por fotograma JavaScript después del lanzamiento. Un hilo JavaScript ocupado aún puede retrasar el seguimiento de los dedos y las devoluciones de llamadas de aplicaciones. Android tiempo de ejecución principal JavaScript comparte el hilo de la interfaz de usuario con Ver animaciones: [la reproducción de la versión nativa también puede detenerse bajo un trabajo intenso en el hilo principal](./android-performance).

Utilice una cadena de padres/ancestros sin transformar para hacer coincidir las coordenadas de traducción Android/iOS. Esta API no coordina desplazamiento anidado, no realiza pruebas de reordenamiento ni proporciona una hoja inferior de producción. Desde **0.1.0-rc.16**, un arrastre es un endpoint de [`gestureRelations`](./motion-contracts#gesture-relationships) y puede esperar, bloquear o actuar junto con otro controlador. Sin una relación, el arbitraje de gestos NativeScript/OS aún se aplica: un desplazamiento principal puede tomar el control y cancelar un arrastre, y los reconocedores iOS pueden ejecutarse simultáneamente. La demostración coloca el panel vertical en una pantalla dedicada sin desplazamiento. Utilice [gestos nativos](./gestures) para reconocimiento y transferencia simultáneos entre un panel y su ScrollView.

Abra **Arrastra, arroja y ajusta** en el patio de juegos, o inicie con `--drag-lab` en iOS / `--es drag-lab true` en Android. La demostración incluye decadencia de tarjeta limitada, un panel con tres paradas, pausar/reanudar, desmontar/remontar y movimiento reducido.

Para contenido que debe permanecer interactivo durante el lanzamiento nativo, registre un [superficie de interacción](./interaction-surface) en su contenedor antes de iniciar la reproducción. Esto está habilitado en la demostración de arrastre.
