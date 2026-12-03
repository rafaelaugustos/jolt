# Propiedades nativas {#external-native-properties}

Consulte [entradas de entorno y sombreador](./scene-shaders) para conocer la iluminación beta.17 y los adaptadores uniformes tipificados.

Animar una coordenada de mapa, una cámara SceneKit, un material claro o de color sólido sin escribir un bucle de fotograma JavaScript. La entrada opcional `@rafaelaugusto/jolt/native` proporciona un registro de propiedades, reproducción nativa compilada y adaptadores de referencia. La importación de la entrada principal JavaScript no inicializa este registro ni carga un SDK de mapas.

<Clip name="native-map-ios" caption="Anotación MapKit y cámara, pausadas y reanudadas juntas en un simulador iOS. Escrituras de propiedad nativa; reproducción en tiempo real." />
<Clip name="native-map-android" caption="Marcador y cámara MapLibre 11.8.0 en un emulador Android. El SDK de mapas es una dependencia de demostración; escrituras de propiedades nativas, reproducción en tiempo real." />
<Clip name="native-camera-ios" caption="Una cámara SceneKit real cambia de posición y orientación, se detiene y continúa en un simulador iOS. Este adaptador es solo para iOS." />

Consulte [SceneKit luces y materiales](./scene-lighting) para adaptadores escritos de intensidad, color, transparencia, difusión y emisión, incluida una demostración nativa y la migración desde un bucle de marco JS.

## Instalación opcional {#optional-installation}

Los adaptadores de registro, mapa y pose de cámara están disponibles desde Jolt **0.1.0-beta.13**. [SceneKit luces y materiales](./scene-lighting) requiere **0.1.0-beta.14** o más reciente. Utilice versiones de tiempo de ejecución nativas principales y opcionales coincidentes.

Instale `@rafaelaugusto/jolt-native` junto con Jolt y reconstruya la aplicación nativa. El registro JavaScript se encuentra en la entrada `/native`; Las fuentes compiladas y el enlace del marco MapKit/SceneKit se encuentran exclusivamente en este complemento opcional. Las aplicaciones que solo tienen el paquete principal no incluyen esos ayudantes. La creación de una propiedad sin el complemento informa un error explícito.

```sh
npm install @rafaelaugusto/jolt @rafaelaugusto/jolt-native
```

MapLibre sigue siendo una dependencia de la aplicación Android separada. La demostración utiliza un complemento de desarrollo local para fijar el SDK 11.8.0; `npm install` en `demo` instala ambos complementos locales.

## Usando un adaptador {#using-an-adapter}

```ts
import { timeline } from '@rafaelaugusto/jolt'
import { mapKitCoordinate, mapKitCamera } from '@rafaelaugusto/jolt/native'

const marker = mapKitCoordinate(annotation) // MKAnnotation with a writable coordinate
const camera = mapKitCamera(mapView) // MKMapView
const scene = timeline([
  {
    at: 0,
    run: () =>
      marker.animate(
        { latitude: 37.78, longitude: -122.415 },
        { duration: 4000, ease: 'linear' },
      ),
  },
  {
    at: 0,
    run: () =>
      camera.animate(
        {
          latitude: 37.78,
          longitude: -122.415,
          altitude: 1300,
          pitch: 45,
          heading: 50,
        },
        { duration: 4000, ease: 'sineInOut' },
      ),
  },
])
scene.pause()
scene.play()
// Before destroying/replacing the native targets:
scene.stop()
marker.dispose()
camera.dispose()
```

Cada propiedad tiene `get()`, `set(value)`, `animate(to, transition)`, `bind(value, map)`, `stop()` y `dispose()`. `animate()` devuelve un `PlaybackAnimation`, que incluye pausa, reproducción, progreso finito y finalización. Los envoltorios de un mismo objeto nativo y la propiedad registrada comparten la interrupción de la propiedad. Detener o desechar un envoltorio viejo no detiene el trabajo de un envoltorio más nuevo. La eliminación de un contenedor es terminal y debe realizarse antes de que se destruya su destino SDK.

```ts
const release = marker.bind(progress, (p) => ({
  latitude: 37.772 + p * 0.008,
  longitude: -122.423 + p * 0.008,
}))
// progress can be a motion value or playbackProgress(animation).
// map runs while sampling a track, not on every native frame.
release()
```

Los mapeos deben ser puros: no realizar efectos secundarios ni leer cambios de estado de la aplicación dentro de ellos. Jolt los muestrea durante los cambios de configuración y fuente, utilizando hasta 60 muestras por segundo (con un límite de 6000 intervalos uniformes, más fotogramas clave existentes). Los cambios en el código fuente reconstruyen su enlace nativo. Los eventos de gestos y las reconstrucciones de ventanas de composición conservan el [límites de ejecución del valor de movimiento](./motion-values); esto no convierte una entrada arbitraria de JavaScript en una fuente nativa.

## Objetivos y unidades soportados {#supported-targets-and-units}

| Adaptador            | Objetivo                              | Valor                                                         | Plataforma |
| -------------------- | ------------------------------------- | ------------------------------------------------------------- | ---------- |
| `mapKitCoordinate`   | `MKAnnotation` grabable               | `{ latitude, longitude }`, grados                             | iOS        |
| `mapKitCamera`       | `MKMapView`                           | Coordenada, `altitude` en metros, `pitch`/`heading` en grados | iOS        |
| `mapLibreCoordinate` | MapLibre `Marker`                     | `{ latitude, longitude }`, grados                             | Android    |
| `mapLibreCamera`     | MapLibre `MapLibreMap`                | Coordenada, nivel `zoom`, `tilt`/`bearing` en grados          | Android    |
| `sceneKitPose`       | `SCNNode`, incluido un nodo de cámara | `{ position: [x,y,z], orientation: [x,y,z,w] }`               | iOS        |

Para el zoom de la cámara en perspectiva, utilice [`sceneKitFieldOfView(camera)`](./scene-camera): un ángulo `SCNCamera` de 1 a 179 grados, con reproducción nativa y vinculación de valores de movimiento. Este adaptador requiere versiones centrales/nativas compatibles **0.1.0-beta.15** o más recientes y una reconstrucción nativa.

Los cinco [Adaptadores de apariencia SceneKit](./scene-lighting#properties-and-units) aceptan `SCNLight` o `SCNMaterial`: `sceneKitLightIntensity`, `sceneKitLightColor`, `sceneKitMaterialTransparency`, `sceneKitMaterialDiffuse` y `sceneKitMaterialEmission`. Todos son solo iOS.

El paquete principal conserva su mínimo NativeScript 8.9+; Las demostraciones de referencia se verifican con NativeScript 9.1 en iOS 26 y Android 16. MapLibre es opcional y debe agregarse a la aplicación por separado; los pines de demostración `org.maplibre.gl:android-sdk:11.8.0`. Esto no es un reclamo de soporte para cada versión o complemento de mapa. SceneKit no tiene adaptador Android. Una integración de renderizador Android compilada puede implementar el mismo contrato de propiedad.

Las coordenadas utilizan latitud lineal y interpolación de longitud más corta, incluido el cruce de ±180°. Esta es una aproximación de ruta local, no una velocidad geodésica o de avance constante. Los rumbos toman el ángulo más corto. La altitud de MapKit y el zoom de MapLibre son unidades diferentes. La inclinación de MapKit es de 0 a 80°, la inclinación de MapLibre de 0 a 60° y el zoom de 0 a 24; el SDK puede limitar aún más la cámara. MapLibre limita la latitud a su límite de proyección de Mercator. Las coordenadas compuestas y el estado de la cámara se escriben juntos.

Las poses de escena utilizan la interpolación de ruta más corta del cuaternión unitario y la normalización nativa entre fotogramas clave muestreados. La posición utiliza unidades de escena. El adaptador lee el [nodo de presentación](https://developer.apple.com/documentation/scenekit/scnnode/presentation) cuando se interrumpe y escribe con acciones implícitas deshabilitadas. Elimine las restricciones/acciones competitivas de SceneKit de las propiedades que posee Jolt. MapKit usa [`setCamera(..., animated: false)`](<https://developer.apple.com/documentation/mapkit/mkmapview/setcamera(_:animated:)>) y MapLibre usa una actualización inmediata de la cámara, evitando una segunda curva de flexibilización del SDK. Detenga la propiedad al devolver el control al gesto del mapa de un usuario u otro controlador de renderizado.

## Registrar una propiedad {#registering-a-property}

```ts
const reveal = registerNativeProperty<number>({
  name: 'acme.chart/reveal',
  units: ['fraction'],
  platforms: ['ios', 'android'],
  encode: (n) => [n],
  decode: (components) => components[0],
  create: (chart) => createCompiledChartSink(chart),
})
const amount = reveal(nativeChart)
amount.animate(1, 'snappy')
```

`createCompiledChartSink` lo proporciona el complemento. Implemente `JoltPropertySink` en Objective-C/Swift o `org.rafaelaugusto.jolt.PropertySink` en Java/Kotlin. Su `read()`/`write()` nativo utiliza vectores numéricos finitos que coinciden con `units`; el sumidero posee un objetivo débil e informa si está vivo. Implementar escritura compuesta de forma atómica. Las fábricas escalares incluidas admiten una ruta de clave numérica Objective-C o un captador/definidor de JavaBean flotante/doble. El registro rechaza nombres duplicados, plataformas no compatibles, vectores no válidos e implementaciones de receptores generados por JavaScript. Las funciones personalizadas `validate` y `interpolate` se ejecutan mientras se preparan muestras.

El reproductor proporcionado escribe en el hilo principal/UI nativo. Un renderizador que requiera una cola diferente debe agruparse de forma segura en su receptor compilado y definir cómo se sincronizan las lecturas de la presentación; no debe enviar un configurador JavaScript por cuadro. Esta API no ofrece ningún respaldo implícito para JavaScript. Las fuentes de ayuda nativas se empaquetan por separado en `@rafaelaugusto/jolt-native`; Las dependencias del SDK de la aplicación siguen siendo opcionales.

Los adaptadores espaciales declaran `spatial: true` y saltan al destino en movimiento reducido. Las propiedades escalares genéricas conservan la sincronización. No se admiten capas de adaptadores adicionales; vincular un [valor de movimiento escalar en capas](./motion-values#layers-on-a-value) cuando sea apropiado. Una pose de cuaternión no adquiere semántica aditiva escalar.

## Validación y limpieza {#validation-and-cleanup}

El **Ejecutar comprobaciones nativas** de la demostración nativa ejecuta el dispositivo de vista personalizada `reveal` compilado a través de interpolación, resorte, pausa/búsqueda/reanudación, enlaces de valor compartido, capas, observación de progreso, programación de línea de tiempo, interrupción y eliminación en ambas plataformas. Comprueba el recuento de jugadores nativos y verifica que los enlaces nativos no soliciten marcos de observación JavaScript. Las pruebas unitarias cubren la validación de registros, muestreo de compuestos, ángulos y comportamiento de cuaterniones. Los autores de complementos deben ejecutar los mismos escenarios en su propio receptor y SDK, incluida la destrucción del SDK y el fondo/primer plano de la aplicación.

Utilice `scope.add(property.animate(...))` y `scope.use(() => property.bind(...))` para propiedad. Disponer la propiedad en el límite de destrucción real del objetivo. Las devoluciones de llamada de escena entregadas por `subscribe()` aún se ejecutan en JavaScript. Las escrituras de propiedades nativas se ejecutan en el subproceso de la interfaz de usuario, por lo que el subproceso principal JavaScript puede retrasarlas; ver [Rendimiento de Android](./android-performance). La reproducción nativa no es una promesa de aislamiento de un hilo de interfaz de usuario ocupado.

El ejemplo compilado se encuentra en `demo/native-fixture` y su suite reutilizable en `benchmarks/playback-adapters.ts`. También verifica la propiedad del alcance, la invalidación del objetivo, la cámara lenta y el muestreo mientras JavaScript está ocupado.

Para migrar desde `value.subscribe(n => nativeTarget.setValue(n))`, registre un receptor compilado y use `property.bind(value, n => n)`. Mantenga y llame a la función de lanzamiento en el mismo límite del ciclo de vida que la cancelación de suscripción anterior.

El contenedor conserva la identidad del objetivo hasta `dispose()`, que también publica su referencia JavaScript. El sumidero nativo utiliza una referencia débil. Deseche antes de destruir el objeto SDK; la recolección de basura no reemplaza la propiedad explícita del ciclo de vida.

## Bases portables (trabajo de RC.12)

[Bases portables (trabajo de RC.12)](./portable-foundations): Presencia del puntero, grupos de propiedades, actividad del renderer, dibujos acotados y correcciones nativas de press/shape.

## Animación experimental de escritorio {#desktop-motion}

Use la entrada AppKit con una NSView respaldada por una capa y la entrada Windows con un UIElement de XAML. Admiten opacidad (0–1) y desplazamiento x/y (puntos en macOS, DIPs en Windows). Core Animation y XAML Storyboard reproducen los fotogramas. La duración se expresa en milisegundos.

Cargue AppKit y QuartzCore con @nativescript/macos-node-api 0.5.0-beta.0. El ejemplo Windows usa @nativescript/windows-napi 1.0.0-beta.20, un TranslateTransform dedicado y Node 22 con el manifiesto de XAML Islands. XAML Islands requiere Windows 10 versión 1903 o posterior. La prueba se grabó en Windows Server 2025. [Microsoft Learn](https://learn.microsoft.com/es-es/windows/uwp/xaml-islands/xaml-islands)

```ts
import { appKitMotion } from '@rafaelaugusto/jolt/appkit'
import { windowsMotion } from '@rafaelaugusto/jolt/windows'

const owner = appKitMotion(nsView)
// Windows: const owner = windowsMotion(xamlElement, Windows)
const move = owner.animate('x', 80, { duration: 350, ease: 'easeOut' })
const completed = await move.finished
```

Cree un controlador por elemento. Una sustitución parte del valor visible. Cancelar mantiene ese valor. La promesa finished devuelve false al interrumpirse y true al terminar. El controlador sigue la preferencia del sistema de reducir movimiento; `reducedMotion: true` en una llamada aplica sus valores sin reproducción. Llame a `suspend()` al suspender el host, a `resume()` cuando la ventana vuelva y a `dispose()` al retirar la vista o cerrar la ventana.

<Clip name="appkit-desktop-motion" caption="Ventana AppKit en macOS. El botón cambia de destino, conserva la opacidad interrumpida y recupera la opacidad total." />

<Clip name="windows-xaml-motion" caption="Ventana XAML en Windows Server 2025. El botón cambia de destino, mantiene el valor de opacidad y vuelve a ser opaco." />

## Escala, rotación y controles de reproducción

AppKit y Windows XAML también animan `scaleX`, `scaleY` (factores positivos, con 1 para el tamaño original) y `rotate` (grados). Cada propiedad tiene su canal. Reemplazar la rotación conserva la traslación y ambas escalas. Llama a `pause()` en el control devuelto para mantener el valor mostrado y a `resume()` para continuar por la duración y curva restantes. La misma promesa `finished` se resuelve al terminar o interrumpir. `owner.suspend()` mantiene todos los canales en ejecución y `owner.resume()` continúa cada uno; un control pausado con `pause()` sigue pausado después de `resume()`.

<Clip :autoplay="false" name="desktop-transforms-appkit" caption="macOS · AppKit — transformaciones independientes, pausa y reproducción restante." />

<Clip :autoplay="false" name="desktop-transforms-windows" caption="Windows Server 2025 · XAML — transformaciones independientes, pausa y reproducción restante." />

## Pivote {#desktop-origin}

La escala y la rotación giran alrededor del centro de la vista o del elemento, como `transformOrigin` en las demás superficies. La opción `origin` mueve el pivote: `'center'` (el valor predeterminado) o un punto `{ x, y }` en fracciones del ancho y del alto, medidas desde la esquina superior izquierda, las mismas coordenadas unitarias que `originX` y `originY` en NativeScript. Los valores fuera de 0–1 sitúan el pivote fuera de los límites.

```ts
const owner = appKitMotion(nsView) // origin: 'center'
owner.animate('scaleX', 0.5) // se estrecha hacia el centro

// Pivote en la esquina superior izquierda. También se puede pasar a appKitMotion() o windowsMotion().
owner.configure({ origin: { x: 0, y: 0 } })
```

Cambiar el origen no mueve la vista; la siguiente escala o rotación gira alrededor del nuevo punto.

- **AppKit** mueve el `anchorPoint` de la layer y desplaza `position` en la misma medida, de modo que el frame queda donde estaba. AppKit devuelve el ancla al origen del frame y borra el transform de la layer cuando cambia el frame de una vista con layer; por eso el controlador observa `NSViewFrameDidChangeNotification` y restaura el ancla y el último transform que aplicó. Una vista redimensionada con escala aplicada conserva la escala y gira alrededor de su nuevo centro; un canal en ejecución sigue reproduciéndose. El controlador activa `postsFrameChangedNotifications` en la vista. Si algo restablece el ancla sin cambiar el frame, el siguiente `animate()` la restaura. La fracción vertical se convierte para supervistas con y sin flip.
- **Windows** define el `RenderTransformOrigin` del elemento, que es relativo a su tamaño renderizado y sigue un redimensionado sin evento. El controlador restaura el valor anterior en `dispose()` y no modifica `CenterX` ni `CenterY` de un `CompositeTransform` del host.

<Clip name="desktop-origin-appkit" caption="macOS 26.6, AppKit, ventana real: scaleX, scale y una rotación de 90° alrededor del punto central, un redimensionado a 300 × 120 con escala aplicada que conserva el nuevo centro y, por último, el origen en la esquina superior izquierda. Windows se cubre con pruebas unitarias y su workflow de CI, no con esta grabación." />

Los casos de AppKit se ejecutaron en una ventana real en macOS 26.6 con `benchmarks/desktop-motion/appkit-origin.mjs`, que lee el frame presentado de la layer cada 12 ms durante la reproducción. Una vista de 200 × 80 en (100, 100) mide [150, 100, 100, 80] tras `scaleX` 0,5, [150, 120, 100, 40] tras `scale` 0,5 y [160, 40, 80, 200] tras `rotate` 90; redimensionada a 300 × 120 con escala 0,5, mide [175, 130, 150, 60]. El pivote en Windows se cubre con pruebas unitarias con un host XAML falso y con `windows-origin.mjs` en el workflow de Windows Server 2025; no se ejecutó en un host Windows local. En la Web, el pivote es el `transform-origin` CSS del elemento, cuyo valor inicial es el centro.

## Springs, grupos y tiempo {#desktop-springs}

Pasa un objeto para mover varias propiedades bajo un único control, con un único `finished`. El segundo argumento es una transición o el nombre de un spring, como en `animate()` en las demás superficies. Las curvas vienen del compilador compartido, así que una receta escrita para móvil o Web genera los mismos keyframes aquí.

```ts
const owner = appKitMotion(nsView, { timeScale: 1, reducedMotion: 'user' })

// Un reveal: opacity e y juntos, después de un delay.
const reveal = owner.animate(
  { opacity: 1, y: 0 },
  { duration: 300, delay: 80, ease: [0.2, 0, 0, 1] },
)
await reveal.finished

// Un press que se suelta con un spring. scale define scaleX y scaleY.
owner.animate({ scale: 1 }, { duration: 350, bounce: 0.35 })
owner.animate({ x: 240 }, 'bouncy')
```

<Clip name="desktop-springs-appkit" caption="macOS 26.6, AppKit, ventana real: revelación agrupada tras un delay, spring por nombre, spring que toma un botón en movimiento, scale, suspend y resume del owner, el cambio de reduced motion y medio time scale. El owner de Windows no aparece." />

- **Springs**: `'smooth'`, `'snappy'`, `'bouncy'`, `{ duration, bounce }` o `{ stiffness, damping, mass }`. Un spring que reemplaza un canal en ejecución parte del valor y la velocidad mostrados.
- **Tweens**: `duration` en milisegundos, con `ease` como cualquier nombre de [easing del core](./transitions#tweens) o una tupla cubic-bezier `[x1, y1, x2, y2]`.
- **Tiempo**: `delay`, y `repeat` de 0 a 1.000 con `repeatType` y `repeatDelay`. Desde RC.21, `repeat: Infinity` reproduce un bucle nativo. Los controladores de escritorio rechazan `type: 'gravity'`.
- **Valores**: un número, o keyframes donde `null` representa el valor mostrado. `scale` define ambos ejes; un `scaleX` o `scaleY` explícito en la misma llamada prevalece.

| Ajuste                       | Valor predeterminado                                                                                                                                                       |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Llamada agrupada sin curva   | `opacity`: tween de 300 ms con `easeOut`. Traslación, escala y rotación: spring con stiffness 170, damping 26, mass 1. Listas de keyframes: tween de 300 ms con `easeOut`. |
| Llamada posicional sin curva | Tween de 240 ms con `easeOut`, sin cambios.                                                                                                                                |
| `delay`, `repeat`            | 0                                                                                                                                                                          |
| `timeScale`                  | 1                                                                                                                                                                          |
| `reducedMotion`              | `'user'`                                                                                                                                                                   |
| `origin`                     | `'center'`                                                                                                                                                                 |

Con movimiento reducido, la traslación, la escala y la rotación saltan a sus valores finales y la opacidad conserva su duración, como en [móvil y Web](./configure#reduced-motion). `reducedMotion: 'user'` sigue el ajuste del sistema y lo observa mientras el controlador existe: AppKit escucha la notificación de accesibilidad del workspace y Windows escucha `UISettings.AnimationsEnabledChanged`, y ambos vuelven a leer el ajuste en cada `animate()`, `play()` y `resume()`. Un cambio durante la reproducción termina los canales espaciales en ejecución en sus valores finales; la opacidad continúa. `'always'` y `'never'` reemplazan el ajuste. `reducedMotion: true` en una llamada aplica todos sus valores, incluida la opacidad, sin reproducción.

Desde 0.1.0-rc.20, un cambio sin reproducción, por `reducedMotion: true` en una llamada o `duration` 0, puede ir seguido de una animación en el mismo turno. La animación parte del valor colocado, así que una vista que ya está en pantalla puede recolocarse y entrar en movimiento sin esperar un fotograma.

```ts
label.stringValue = '2'
owner.animate({ y: -36, opacity: 0 }, { reducedMotion: true })
owner.animate({ y: 0, opacity: 1 }, { duration: 420, ease: 'easeOut' })
```

Core Animation solo muestra un cambio del modelo en la capa de presentación después de confirmar la transacción. Mientras ninguna animación corre en una propiedad, AppKit lee el inicio en la capa de modelo. Mientras corre una animación de Jolt o del host en la capa, lee la capa de presentación, y los springs siguen tomando el valor y la velocidad presentados. Windows no lo necesita: lee la propiedad XAML, que guarda el nuevo valor en cuanto se asigna, y pasa el inicio al storyboard como primer fotograma clave.

<Clip name="desktop-instant-pose-appkit" caption="macOS 26.6, AppKit, ventana real: cinco veces, un número se coloca debajo de su lugar y transparente y una palabra a la izquierda, y los dos vuelven en el mismo turno. El owner de Windows no aparece." />

`benchmarks/desktop-motion/appkit-instant.mjs` repite el caso reportado en una ventana fuera de pantalla en macOS 26.6, después de un cambio de frame. `animate('x', 40, { reducedMotion: true })` seguido de `animate('x', 0, { duration: 400 })` genera los fotogramas clave 40, 32,06, 24,87… en lugar de 0, 0. Una prueba unitaria del driver cubre las dos entradas. `windows-recipes.mjs` ejecuta el mismo par en el workflow de Windows Server 2025; no se ejecutó en un host Windows local.

`timeScale` es una opción del controlador: `0.5` reproduce los canales a la mitad de velocidad. `owner.configure({ timeScale, reducedMotion })` cambia cualquiera de las dos; una nueva escala de tiempo se aplica a los canales creados después. El `configure()` de móvil no se comparte con las entradas de escritorio.

`owner.suspend()` mantiene cada canal en ejecución en su valor mostrado y `owner.resume()` reproduce el tiempo restante de cada uno. Los canales creados durante la suspensión esperan a `resume()`. Un control pausado con `pause()` sigue pausado. `finished` sigue pendiente mientras un canal está retenido. `owner.stop()` cancela todos los canales, `owner.stop(['x', 'scale'])` cancela los indicados, y `dispose()` cancela todo y retira el observador del sistema.

Los casos de AppKit anteriores se ejecutaron en una ventana real en macOS 26.6 con `benchmarks/desktop-motion/appkit-recipes.mjs`, leyendo la capa de presentación durante la reproducción. La reducción durante la reproducción se activó con `configure({ reducedMotion: 'always' })`; el cambio del ajuste del sistema en sí no se automatizó. Los casos de Windows están cubiertos por pruebas unitarias del driver y se ejecutan en el workflow de Windows Server 2025 con `windows-recipes.mjs`; no se ejecutaron en un host Windows local. Valores, gestos, layout y presencia no forman parte de las entradas de escritorio.

## SwiftUI {#swiftui-atlas}

Controla un Map de SwiftUI con `JoltMapCamera`. Latitud, longitud, rumbo e inclinación usan grados y la distancia usa metros. `JoltMap` informa la cámara presentada y acepta valores para la anotación. Un vuelo nuevo parte de la posición visible. Para escenas SceneKit existentes, `JoltSceneBinding` toma prestados nodo, cámara, luz y material. La posición usa unidades de escena, los ángulos de Euler usan radianes, el campo de visión usa grados y la rugosidad va de cero a uno. Conserva el binding y sus valores en el ámbito. Apple desaconseja SceneKit y recomienda RealityKit en proyectos nuevos. Este adaptador sirve a apps con objetos SCNNode. En Web pueden exponerse canales con propiedades y grupos del ámbito. [Documentación de Apple](https://developer.apple.com/documentation/scenekit).

```swift
let camera = try scope.retain(JoltMapCamera(initialPose))
try camera.fly(to: destination)
let binding = try scope.retain(JoltSceneBinding(node: node, camera: lens, light: light,
    material: material, values: [.yaw: angle, .intensity: intensity, .roughness: roughness]))
```

<Clip name="swiftui-atlas-ios" :autoplay="false" caption="Simulador de iOS · entrada táctil. Vuelo MapKit interrumpido, anotación móvil y objeto SceneKit con cambios de cámara y luz." />

<Clip name="swiftui-atlas-macos" :autoplay="false" caption="macOS · ratón. Vuelo MapKit interrumpido, anotación móvil y objeto SceneKit con cambios de cámara y luz." />

## Regiones de escritorio en RC.21 {#desktop-regions}

Las entradas AppKit y Windows agrupan los propietarios de los controles. Los intervalos de stagger y los tiempos de la secuencia se expresan en milisegundos. El grupo ofrece `suspend()`, `resume()`, `stop()` y `finished`. Libera cada propietario al retirar su control.

```ts
const arrival = stagger(cards, { opacity: [0, 1], y: [12, 0] }, { stagger: 60 })
const source = scrollSource(scrollView)
const enter = viewportEnter(source, cards, { opacity: [0, 1] }, { amount: 0.5 })
const unlink = scrollLinked(source, title, { opacity: [1, 0] }, { range: [0, 160] })
const unfollow = pointerFollow(pointerSource(panel), artwork, { x: 12, y: 8 })
```

Captura la disposición antes de cambiar los hijos y vuelve a medir después del diseño nativo. Mantén las vistas salientes hasta `onExit`. Una segunda captura lee la traslación visible. Para hijos del mismo contenedor, usa `layoutFrame(view)` en AppKit y `layoutFrame(element, Windows)` en Windows.

Pasa un NSScrollView o ScrollViewer a `scrollSource`. El desplazamiento y los márgenes usan puntos en macOS y DIPs en Windows. La entrada se evalúa al desplazarse o llamar a `refresh()`. La fracción visible (`amount`) y los márgenes se aplican a cada hijo. Con `once: false`, salir y volver a entrar repite la entrada. Solo los hijos que entran juntos comparten el stagger. El enlace al desplazamiento escucha eventos sin ejecutar trabajo por fotograma en reposo.

Con Reducir movimiento, una repetición infinita se queda en el primer fotograma clave. Ocultar la ventana o suspender el propietario pausa la repetición. El seguidor acompaña al puntero y vuelve al reposo cuando sale. Llama a las funciones de limpieza al retirar la región.

<Clip name="desktop-region-appkit" caption="macOS 26.6.2, AppKit. Los elementos entran en secuencia, cambian de orden, se desplazan, flotan y siguen un ratón controlado por script. Windows tiene una prueba XAML aparte." />

<Clip name="desktop-region-windows" caption="Windows Server 2025, XAML Islands. El CI desplaza y reordena la lista, pausa un bucle nativo e inyecta eventos de lápiz sobre la región azul." />

## Valores, presencia y entrada en AppKit {#appkit-values-presence}

Un valor controla una o más propiedades. Vincularlo interrumpe la animación anterior en la propiedad. Una animación nueva elimina ese vínculo. `springValue` sigue la fuente conservando la velocidad y `to(input, output)` transforma intervalos numéricos. Pasa una vista para seguir su ventana. Los muelles y la inercia con límites comparten un display link de macOS 14 o posterior mientras hay movimiento. Reducir movimiento coloca el valor en su destino. Libera los valores y seguidores al retirar la vista.

```ts
const source = motionValue(0, { view })
const follower = springValue(source, { view, duration: 420, bounce: 0.2 })
const off = bind(owner, { x: follower, opacity: follower.to([0, 100], [0.5, 1]) })
source.set(100)
const coast = source.decay(260, { bounds: [0, 160] })
```

Usa `presence(owner, { enter, exit, onRemove })` para mostrar u ocultar una vista. Mostrarla durante la salida cancela la eliminación pendiente. Pasa un preset o una receta de `createPreset` a `owner.animate`. Las propiedades incompatibles se rechazan antes de reproducirse.

<Clip name="appkit-values-presence" caption="macOS 26.6.2, AppKit. Cambios programados mueven un seguidor y activan la inercia acotada. El botón reaparece durante la salida y se oculta al completar otra salida." />

Usa `interactionSurface(owner, { pressed, hover })` para animar un NSControl y llama a `dispose()` al retirar la vista. `press(owner, values)` devuelve una función de limpieza. Con Reducir movimiento el control conserva la acción nativa y omite el cambio de escala.

<Clip name="appkit-press-hover" caption="macOS 26.6.2, NSButton. El ratón y la barra espaciadora activan el botón. Desactivarlo impide la acción y retirarlo cancela el efecto del puntero." />

### Gestos del trackpad y respuesta háptica {#appkit-trackpad}

Usa `drag(owner, { axis, bounds, snap })`, `pinch(owner, [minScale, maxScale])` y `rotate(owner)` en la vista. La traslación usa puntos y la rotación usa grados. Cada llamada devuelve una función de limpieza. Durante un evento de presión, `haptic('medium', { view, event })` solicita el pulso y devuelve su estado.

<Clip name="appkit-trackpad-gestures" caption="macOS 26.6.2. Pinza y rotación en un trackpad Force Touch físico. La aplicación recibió la presión y solicitó la respuesta. El participante confirmó la prueba en el Mac. El vídeo no reproduce la sensación del pulso." />

<Clip name="appkit-drag" caption="macOS 26.6.2, AppKit. Un ratón controlado por script arrastra la tarjeta hasta ambos límites. Se ajusta al soltarla y el botón interior recibe el clic." />

### Texto, carga y superficies {#appkit-surfaces}

`animateText(field, { by: 'word' })` anima segmentos de texto. Usa `pause()`, `play()` y `replay()` para controlar la entrada. `rollTo(field, value)` usa dígitos de ancho fijo. `gradientText(field, { colors })` permite mover un brillo por los glifos. Los colores admiten ARGB y hexadecimal CSS. Las capas animan bordes, esquinas, sombras, colores y rotaciones en perspectiva, en grados.

<Clip name="appkit-type-and-style" caption="macOS 26.6.2, AppKit. Entrada de palabras y letras, contador interrumpido y brillo en los glifos. La tarjeta pausa su transición. La ventana cambia de apariencia clara a oscura." />

`shimmer(view)`, `loader(view, { style })`, `particles(view)` y `confetti(view)` devuelven funciones de limpieza con pausa y suspensión independientes. `reveal` y `conceal` usan una máscara circular. Los efectos observan la ventana y Reducir Movimiento.

<Clip name="appkit-loading" caption="macOS 26.6.2, AppKit. Marcador de carga, puntos, barras, anillo, indicadores estáticos con movimiento reducido, máscara circular, partículas y confeti." />

`gradient` anima el ángulo y los colores. `blur` recibe un radio en puntos. `shape` dibuja rutas SVG e interpola comandos compatibles. `imageEffect` recibe una NSImageView cargada y ofrece ondulación, distorsión y disolución. Pasa una segunda imagen para la disolución. `liquid` deforma la imagen actual. Llama a `dispose()` para restaurar la superficie.

<Clip name="appkit-surfaces" caption="macOS 26.6.2, AppKit. Gradiente, radio de desenfoque, trazado y transformación de curvas, y filtros Core Image sobre imágenes cargadas. Reproducción por script." />

### MapKit y SceneKit {#appkit-map-scene}

Usa `propertyGroup({ camera, pose })` para validar ambas propiedades antes de aplicar el cambio. Proporciona todos los miembros a `set` o `animate`.

`mapKitCamera(map)` usa latitud, longitud, altitud en metros, inclinación y rumbo. `sceneKitPose(node, scnView)` controla posición y orientación por cuaterniones. Pasa la NSView contenedora cuando el objeto carezca de ventana. Libera las propiedades al retirar los objetos. Apple mantiene SceneKit para aplicaciones existentes. [WWDC25](https://developer.apple.com/videos/play/wwdc2025/288/)

<Clip name="appkit-map-scene" caption="macOS 26.6.2, AppKit. El mapa se acerca a San Francisco mientras una caja cambia de orientación, material y encuadre. Animación por script en una ventana real." />

### Interacción, tiempo y ciclo de vida de la ventana {#appkit-window-interactions}

Instala `reorder(owner, { key, rows, onCommit, scrollView })` en una fila. Devuelve el orden actual en `rows()` y modifica el modelo una vez en `onCommit`. La fila ofrece acciones accesibles para subir y bajar. `dropZones(owner, { targets, onDrop })` compara vistas de una misma ventana y devuelve a su origen un elemento rechazado. `request(id)` ofrece una alternativa de teclado.

<Clip name="appkit-lists" caption="macOS 26.6.2, AppKit. Un ratón controlado por script reordena una fila y prueba una entrega rechazada y otra aceptada. La demo también invoca la acción de subir." />

`seekableTimeline(steps, { paused: true })` acepta pasos finitos. Define `progress` entre 0 y 1 y llama a `play()`. `withTimelineCues` sincroniza los efectos. `animateSize` cambia el marco real. `sharedElement(source, destination)` usa una copia visual en la misma ventana para `present()` y `dismiss()`. Usa `seek(ms)` para ir a un instante en milisegundos. Suscríbete a `progressValue` para seguir la reproducción y los cambios de posición.

<Clip name="appkit-timeline-layout" caption="macOS 26.6.2, AppKit. Dos pistas avanzan juntas. Una señal marca el segundo elemento, su marco crece, la transición compartida invierte el sentido y el estado se pausa y se reanuda." />

Pasa el cambio del modelo a `tableChanges` o `collectionChanges` para sincronizar el lote nativo y los datos. La aplicación configura las celdas reutilizadas y sus recursos.

<Clip name="appkit-table-collection" caption="macOS 26.6.2, AppKit. Inserción, movimiento y eliminación de filas y elementos de colección por script." />

`scrollHeader` lee la posición en puntos. Llama a `remeasure` al cambiar la geometría. `bottomSheet` comparte el movimiento con su vista de desplazamiento y admite puntos, porcentajes y altura del contenido. `interactiveNavigation` recibe eventos horizontales con fase y confirma el historial al terminar. Usa `scrollToTop()` para expandir la cabecera. Pasa el controlador `incoming` a `interactiveNavigation` para animar la vista de destino junto a la que sale.

<Clip name="appkit-containers" caption="macOS 26.6.2, AppKit. Los eventos de desplazamiento y arrastre contraen el encabezado, mueven el panel y lo cierran con Escape. La navegación se cancela y después se completa." />

Un controlador AppKit independiente detiene las animaciones finitas y repetidas cuando la ventana se minimiza o queda oculta, o cuando se oculta la aplicación. Al volver conserva la pausa manual.

`motionScope(view).own(resource)` controla actividad y liberación de recursos. Usa `configure({ timeScale, reducedMotion })` para los ajustes de AppKit y `motionBehaviors` para comportamientos exclusivos. Pasa `haptic: 'light'` en la transición para solicitar respuesta al llegar. Se requiere contacto con presión, ventana activa y movimiento habilitado. Los estilos light, medium y heavy corresponden a generic, alignment y level change.

<Clip name="appkit-window-activity" caption="macOS 26.6.2, AppKit. Un script minimiza y restaura la ventana. La grabación se oscurece mientras queda fuera de pantalla. El botón superior se reanuda; el inferior conserva su pausa manual hasta invocar play." />

## Repetición cuando la vista sale de la ventana {#desktop-detachment}

Desde RC.21, AppKit y XAML aceptan `repeat: Infinity`. El cambio de RC.22 detiene la animación nativa también cuando la vista sale de una ventana que sigue visible. Volver a insertarla reanuda la pasada actual. La pausa manual se conserva. Cancelar en pausa resuelve `finished` como false. Reducir movimiento detiene el ciclo y libera la reproducción nativa.

<Clip name="desktop-repeat-appkit" :autoplay="false" caption="macOS · AppKit. Una fila repite, pausa, sale de la ventana durante un resorte y vuelve. La demo cancela entonces el control pausado." />

<Clip name="desktop-repeat-windows" :autoplay="false" caption="Windows · XAML. Una fila repite, pausa, sale de la ventana durante un resorte y vuelve. La demo cancela entonces el control pausado." />
