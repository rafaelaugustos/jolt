# Instalación {#install}

**Jolt 0.1.3 es estable para Web y NativeScript.** npm usa `latest` por defecto. La etiqueta `next` se reserva para versiones preliminares. Para fijar esta versión en `package.json`, ejecuta

```sh
npm install --save-exact @rafaelaugusto/jolt@0.1.3
```

Si usas RC.30, conserva los imports. Consulta [los cambios](./release-history#stable-010) y los [límites por plataforma](./not-there-yet#current-limits).

## Entradas Web {#experimental-web-candidate}

Usa `@rafaelaugusto/jolt/web` para elementos HTML. Una aplicación Web sin framework solo necesita Jolt. Para la [integración de Vue con el DOM](./web-vue), usa `@rafaelaugusto/jolt/web/vue` e instala Vue 3.5 o una versión posterior de la serie 3.x si hace falta.

```sh
npm install vue@^3.5.0
```

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

// Importar es seguro en SSR. Crea el contexto después del montaje en el navegador.
const card = document.querySelector<HTMLElement>('.card')
if (card) {
  const motion = createWebRuntime(document)
  try {
    await motion.animate(card, { x: 120, opacity: 1 }, 'snappy').finished
  } finally {
    motion.dispose()
  }
}
```

## NativeScript {#nativescript}

Para vistas nativas, importa `@rafaelaugusto/jolt` con `@nativescript/core` 8.9 o posterior. [NativeScript-Vue](./vue) usa `@rafaelaugusto/jolt/vue`. Vuelve a compilar la aplicación de iOS o Android al instalar o actualizar para incluir los componentes nativos en el binario.

Si usas [adaptadores de propiedades nativas externas](./native-properties), instala ambos paquetes en la misma versión antes de recompilar.

```sh
npm install --save-exact @rafaelaugusto/jolt@0.1.3 @rafaelaugusto/jolt-native@0.1.3
```

## SwiftUI y NitroUI {#swiftui-nitroui}

Para [SwiftUI (Beta)](./swiftui) independiente, selecciona `JoltSwiftUI` en la versión `0.1.3` en Swift Package Manager. [NitroUI (Beta)](./nitro) tiene su propia distribución y versión.

## Puntos de entrada {#entries}

Aquí están todas las entradas que exporta `package.json`.

| Import                                           | Dónde se ejecuta          | Qué ofrece y requiere                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------ | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@rafaelaugusto/jolt`                            | NativeScript              | La API principal; requiere `@nativescript/core >=8.9.0`.                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/vue`                        | NativeScript-Vue          | [Directivas, composables y componentes de transición](./vue); también requiere `nativescript-vue >=3.0.0`.                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/engine`                     | NativeScript              | [`fullEngine`](./install#full-engine): capas, trayectorias, la opción `haptic` y decoraciones en `animate()`.                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/gestures`                   | NativeScript              | [Pan, pellizco y rotación](./gestures), `gestureRelations` y `scrollHandoff`.                                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/interaction`                | NativeScript              | [Grafos de interacción](./interaction-graphs) declarativos ejecutados de forma nativa por `interaction`.                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/appkit`                     | macOS AppKit              | [`appKitMotion`](./native-properties#desktop-motion); experimental, cargado mediante `@nativescript/macos-node-api`.                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/windows`                    | Windows XAML              | [`windowsMotion`](./native-properties#desktop-motion); experimental, cargado mediante `@nativescript/windows-napi`.                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/native`                     | NativeScript              | [Registro y adapters de propiedades nativas](./native-properties); los adapters compilados vienen de `@rafaelaugusto/jolt-native`.                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/bottom-sheet`               | NativeScript              | [`bottomSheet`](./bottom-sheet).                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/reorder`                    | NativeScript              | [`reorder`](./reorder) y sus adapters de lista.                                                                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/shared-layout`              | NativeScript              | [`sharedLayout`](./shared-layout).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/testing`                    | NativeScript, pruebas     | [Trazas de interacción y replay](./interaction-replay).                                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/testing/native`             | NativeScript, pruebas     | [Driver controlado y adapters nativos de replay](./interaction-replay).                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/inspector`                  | NativeScript, desarrollo  | [`createMotionInspector`](./motion-inspector).                                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/shared-navigation`          | NativeScript              | [`sharedNavigation`](./shared-navigation), [`sharedNavigationEntry`](./shared-gestures) y [`resolveListTarget`](./return-targets).                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/interactive-navigation`     | NativeScript              | [`interactiveNavigation`](./interactive-navigation), el deslizamiento de borde de iOS, e `interactiveModal`.                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/predictive-back`            | NativeScript, Android 14+ | [`predictiveBack`](./predictive-back).                                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/sensors`                    | NativeScript              | [`sensor`](./device-sensors).                                                                                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/physics`                    | NativeScript              | [`physicsWorld`](./circle-physics).                                                                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/shapes`                     | NativeScript              | [`shape` y `drawBatch`](./shapes).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/rig`                        | NativeScript              | [`rig2d`](./native-composition).                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/blur`                       | NativeScript              | [`blur`](./blur).                                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/glass`                      | NativeScript, iOS 26      | [`GlassContainer` y `GlassView`](./glass).                                                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web`                        | DOM del navegador         | [Runtime imperativo](./web-runtime); no requiere instalar NativeScript, Vue ni React.                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/blur`                   | DOM del navegador         | [`blur`](./web-surfaces)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/bottom-sheet`           | DOM del navegador         | [`bottomSheet`](./web-platforms)                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/diagnostics`            | DOM del navegador         | [`diagnostics`](./web-interactions), [`inspect`](./web-interactions#inspect)                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/effects`                | DOM del navegador         | [`conceal`](./web-effects), [`confetti`](./web-effects), [`gradient`](./web-effects), [`gradientText`](./web-effects), [`imageEffect`](./web-effects), [`liquid`](./web-effects), [`loader`](./web-effects), [`particles`](./web-effects), [`reveal`](./web-effects), [`shimmer`](./web-effects), [`symbolEffect`](./web-effects) |
| `@rafaelaugusto/jolt/web/engine`                 | DOM del navegador         | [`fullEngine`](./web-runtime#full-engine)                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/gesture-sheet`          | DOM del navegador         | [`bottomSheet`](./web-native-scrolling#entries) solo con gestos de puntero                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web/value-drag`             | DOM del navegador         | [`dragValue`](./web-gestures#drag)                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/gestures`               | DOM del navegador         | [`drag`](./web-gestures), [`dropZones`](./web-gestures), [`gestures`](./web-gestures), [`pointerFollow`](./web-gestures)                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/interaction`            | DOM del navegador         | [Grafos de interacción](./interaction-graphs#web) declarativos ejecutados por `interaction` en el runtime.                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web/glass`                  | DOM del navegador         | [`glass`](./web-parity)                                                                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/haptics`                | DOM del navegador         | [`haptic`](./web-parity)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/interactive-navigation` | DOM del navegador         | [`interactiveModal`](./web-platforms), [`interactiveNavigation`](./web-platforms)                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/keyboard`               | DOM del navegador         | [`followKeyboard`](./web-platforms), [`onKeyboard`](./web-platforms)                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/layout`                 | DOM del navegador         | [`animateLayout`](./web-visual), [`animateSize`](./web-visual)                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/web/lists`                  | DOM del navegador         | [`animateItems`](./web-collections), [`listChanges`](./web-collections)                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/physics`                | DOM del navegador         | [`decay`](./web-orchestration), [`physicsWorld`](./web-orchestration)                                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/press`                  | DOM del navegador         | [`press`](./web-press)                                                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/web/property`               | DOM del navegador         | [`property`](./portable-foundations), [`propertyGroup`](./portable-foundations), [`renderActivity`](./portable-foundations)                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/reorder`                | DOM del navegador         | [`reorder`](./web-gestures)                                                                                                                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/rig`                    | DOM del navegador         | [`rig2d`](./portable-composition)                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/scroll`                 | DOM del navegador         | [`scrollHeader`](./web-support), [`scrollLinked`](./web-support), [`scrollValue`](./web-support), [`viewportEnter`](./web-support)                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/scroll-sheet`           | DOM del navegador         | [`bottomSheet`](./web-native-scrolling#entries) solo con desplazamiento nativo, sin el motor Web                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/scroll-snap`            | DOM del navegador         | [`carousel`](./web-native-scrolling#carousel), [`swipeToDismiss`](./web-native-scrolling#swipe)                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/web/sensors`                | DOM del navegador         | [`sensor`](./web-parity)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/shapes`                 | DOM del navegador         | [`drawBatch`](./portable-foundations), [`shape`](./portable-foundations)                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/shared-layout`          | DOM del navegador         | [`sharedLayout`](./web-interactions)                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/shared-navigation`      | DOM del navegador         | [`sharedNavigation`](./web-platforms), [`sharedNavigationEntry`](./web-platforms)                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/states`                 | DOM del navegador         | [`motionBehaviors`](./portable-composition), [`motionStates`](./portable-composition)                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/stroke`                 | DOM del navegador         | [`drawPath`](./web-orchestration)                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/text`                   | DOM del navegador         | [`animateText`](./web-effects), [`rollTo`](./web-effects)                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/timeline`               | DOM del navegador         | [`seekableTimeline`](./web-visual), [`timeline`](./web-orchestration#groups), [`withTimelineCues`](./web-visual)                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/values`                 | DOM del navegador         | [`bind`](./web-dynamic), [`motionValue`](./web-dynamic), [`playbackProgress`](./web-dynamic), [`springValue`](./web-dynamic)                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/zoom`                   | DOM del navegador         | [`zoomable`](./web-parity)                                                                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web/vue`                    | Vue 3 DOM                 | [Vue Web](./web-vue); requiere `vue ^3.5.0`.                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/react`                      | React NativeScript        | [`useAnimate` y `usePress`](./frameworks); requiere `react`.                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/svelte`                     | Svelte Native             | [Acciones `animate` y `press`](./frameworks); requiere `svelte`.                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/solid`                      | Solid con DOMiNATIVE      | [Directivas `animate` y `press`](./frameworks); requiere `solid-js`.                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/angular`                    | NativeScript Angular      | [Directivas de animación, press y presencia](./frameworks); requiere `@angular/core ^22.2.4`.                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/audio`                      | NativeScript              | [`audioCue`](./interaction-depth).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/scene`                      | Web, NativeScript, Node   | Muestrea un documento de movimiento completo en cualquier instante: [`createScene`](./sampled-scenes).                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/scene/stage`                | Web, NativeScript, Node   | Dirige una escena muestreada con seguidores, reglas espaciales, cámara y audio: [`stageScene`](./directed-scenes).                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/scene/record`               | Web, NativeScript, Node   | Convierte valores capturados en un documento de movimiento editable: [`createRecorder`](./motion-recording).                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/audio`                  | DOM del navegador         | [`audioCue`](./interaction-depth).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/record`                 | DOM del navegador         | Graba lo que hacen los elementos del DOM: [`recordElements`](./motion-recording#web).                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/vite`                       | Build (Node)              | Plugin [`jolt`](./compile) de Vite: `v-motion` a CSS, llamadas estáticas a `animate()` sin el runtime.                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/webpack`                    | Build (Node)              | [`JoltWebpackPlugin`](./compile) para Web y NativeScript.                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/compiler`                   | Build (Node)              | [Funciones del compilador](./compile) que usan los plugins, como `planWebMotion` y `nativeCurveTables`.                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/compiled`                   | NativeScript              | [`registerCurveTables`](./compile), llamada por el módulo que genera el plugin de webpack.                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web/compiled`               | DOM del navegador         | [`play`, `compiledRuntime` e `inViewFallback`](./compile), importados por el código compilado.                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/web/inspector`              | Navegador, desarrollo     | [`createMotionInspector`](./portable-tools).                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/testing`                | Navegador, pruebas        | [Trazas y replay](./portable-tools).                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/react`                  | React DOM                 | [Hooks](./web-frameworks); requiere `react`.                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/angular`                | Angular                   | [Directivas](./web-frameworks); requiere `@angular/core ^22.2.4`.                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/svelte`                 | Svelte                    | [Acciones](./web-frameworks); requiere `svelte`.                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/solid`                  | Solid                     | [Directivas](./web-frameworks); requiere `solid-js`.                                                                                                                                                                                                                                                                              |

Los rangos de peers y los pares de frameworks probados están en [compatibilidad de versiones de frameworks](#framework-versions).

NativeScript y NativeScript-Vue son peers opcionales del paquete para evitar su instalación en consumidores Web. Siguen siendo obligatorios para las entradas nativas correspondientes. Los peers ausentes producen errores de resolución que nombran `@nativescript/core` o `nativescript-vue`; instala esa dependencia en la aplicación nativa. La aplicación Web debe importar `/web`, también durante SSR. La raíz y `/vue` no cambian de plataforma automáticamente.

Las entradas de escritorio no tienen peer dependency. `appKitMotion(view, options?)` usa los globales de AppKit y QuartzCore del host, y `windowsMotion(element, Windows, options?)` recibe el namespace `Windows` como argumento; los runtimes probados son `@nativescript/macos-node-api 0.5.0-beta.0` y `@nativescript/windows-napi 1.0.0-beta.20`. Ambas usan `timeScale: 1`, `reducedMotion: 'user'` y `origin: 'center'` de forma predeterminada; la [referencia de la API](./api#desktop-entries) indica los valores predeterminados de las transiciones.

La API Web expone un runtime por documento con reproducción finita, movimiento continuo, scroll y tipos, sin registro de drivers, diagnósticos internos ni referencias portátiles de componentes. No exporta `/core` ni rutas internas; cada entrada importable está en la [tabla anterior](#entries). La API del navegador requiere tipos DOM; sus declaraciones no requieren globals nativos. Las coordenadas usan píxeles CSS, la rotación usa grados y la escala usa factores. Consulta [reproducción Web finita](./web-runtime) para capacidades, limpieza y límites del control de CSS.

Los [checks del paquete instalado](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/package-consumers.md) cubren Vite en desarrollo/producción, SSR, tipos NodeNext/Bundler y las entradas nativas existentes. La entrada Vue Web opcional tiene su propio consumidor del tarball, con tipos, SSR directo/Vite, entrada/salida y pulsación reales en desarrollo y producción.

## Núcleo y motor completo {#full-engine}

`animate()`, `set()`, `stop()`, presets, resortes, secuencias y timelines de `@rafaelaugusto/jolt` se ejecutan en el núcleo: traslación, escala, rotación, opacidad y colores. Las [capas](./layers), las [trayectorias](./paths), la [opción `haptic`](./haptics) y las [esquinas, bordes y sombras](./decorations) se ejecutan en el motor completo. Llama a `fullEngine()` una vez, antes de la primera animación que las use:

```ts
import { fullEngine } from '@rafaelaugusto/jolt/engine'

fullEngine()
animate(card, { borderRadius: 24 }, { haptic: 'light' })
```

Sin él, esas opciones lanzan un error que nombra `fullEngine()`, antes de interrumpir lo que ya se está reproduciendo. `haptic()` a petición, `press()` y las demás entradas funcionan sin él; una capa, una decoración o la opción `haptic` pasadas a `press()`, y un motion value enlazado a una decoración, todavía lo necesitan.

Una llamada a `animate()` ocupa 18,5 KB gzip en iOS y 17,2 KB en Android, antes 30,2 KB, y el motor completo añade unos 9 KB. Los bundlers de NativeScript definen `__ANDROID__`, lo que deja fuera del build el driver de la otra plataforma. Un bundler que no lo define conserva los dos drivers: 21,6 KB.

`press()`, los motion values y el movimiento ligado al scroll también se ejecutan sin el motor completo. Las fixtures de tamaño en `benchmarks/size/fixtures` miden cada uso con `npm run size:check`, en KB gzip para iOS, Android y un build que conserva los dos drivers. Los adaptadores de framework alcanzaban el código de todas las capacidades a través de sus scopes de motion privados, y el módulo de valores a través de una comprobación de tipo, así que un componente con un solo press pagaba por todo:

| Uso                                       | Fixture                |              Ahora |              Antes |
| ----------------------------------------- | ---------------------- | -----------------: | -----------------: |
| `press(button, { scale: 0.96 })`          | `native-press`         | 20,4 / 19,4 / 23,9 | 20,4 / 19,4 / 23,8 |
| `motionValue`, `springValue` y `bind`     | `native-values`        | 28,9 / 27,9 / 32,3 | 28,8 / 27,9 / 32,2 |
| Una barra de progreso con `scrollLinked`  | `native-scroll`        | 33,5 / 32,6 / 37,0 | 33,5 / 32,6 / 36,9 |
| `v-press` de `@rafaelaugusto/jolt/vue`    | `native-vue-press`     |               24,2 |               59,1 |
| `useMotionValue` y `useBinding`           | `native-vue-values`    |               32,6 |               61,7 |
| `useScrollValue` y `useBinding`           | `native-vue-scroll`    |               33,5 |               62,8 |
| `usePress` de `@rafaelaugusto/jolt/react` | `native-react-press`   |               25,0 |               58,5 |
| La action `press` de Svelte               | `native-svelte-press`  |               24,9 |               58,3 |
| La directiva `press` de Solid             | `native-solid-press`   |               25,0 |               58,5 |
| `JoltPressDirective`                      | `native-angular-press` |               25,9 |               59,3 |

### Actualización {#upgrading}

Las apps que usan capas, `path`, la opción `haptic` o propiedades de decoración añaden las dos líneas de arriba a su arranque, por ejemplo en `app.ts`. Nada más cambia.

## ProMotion en iOS {#promotion-on-ios}

En iOS 15 y posteriores, Jolt solicita hasta 120 Hz para sus animaciones nativas, limitadas por la pantalla de vista. Para permitir velocidades superiores a 60 Hz en un iPhone, agregue esto dentro de la raíz `<dict>` de `App_Resources/iOS/Info.plist` y reconstruya la aplicación:

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

Es una preferencia, no una frecuencia fija. iOS puede elegir una frecuencia menor por consumo energético, temperatura o accesibilidad. Las versiones anteriores de iOS mantienen su comportamiento, y las pantallas de 60 Hz reciben una preferencia de 60 Hz. Consulta la [guía ProMotion de Apple](https://developer.apple.com/documentation/quartzcore/optimizing-iphone-and-ipad-apps-to-support-promotion-displays).

Las muestras de la curva y los fotogramas de pantalla son conceptos distintos: Core Animation interpola las muestras de Jolt a la frecuencia que elija la pantalla. No hacen falta más muestras solo para renderizar a 120 Hz.

Los bucles lentos y los fundidos no necesitan la frecuencia máxima. [`configure({ frameRate: 'motion' })`](./configure#frame-rate) hace que cada animación pida 60 o 30 Hz cuando su movimiento lo permite.

## Primera animación {#first-animation}

```vue
<script setup lang="ts">
import { ref } from 'nativescript-vue'
import { animate } from '@rafaelaugusto/jolt'

const card = ref()
const open = () => animate(card.value, 'popIn')
</script>

<template>
  <GridLayout ref="card" @tap="open" />
</template>
```

## La aplicación de demostración {#the-demo-app}

El repositorio incluye una aplicación NativeScript-Vue en [`demo/`](https://github.com/rafaelaugustos/jolt/tree/main/demo) con cada ajuste preestablecido, los tres resortes en una bola que puedes interrumpir, escalonar, presionar efectos, bucles y una secuencia en el lanzamiento.

Con el [CLI NativeScript](https://docs.nativescript.org/setup/) instalado:

```sh
npm install
npm run dev        # builds Jolt in watch mode

cd demo
npm install
ns run ios         # or: ns run android
```

## Compatibilidad de versiones de frameworks {#framework-versions}

Las dependencias opcionales admiten Solid `^1.9.18 || ^2.0.0` y Svelte `^4.2.20 || ^5.0.0`. Elige la integración según las combinaciones probadas a continuación.

| Consumidor                            | Combinación probada                                                                                                | Entrada compatible                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Solid Native 2, API imperativa        | Solid 2.0.0, renderer community 2.0.1, DOMiNATIVE 0.1.3, universal/compiler 2.0.0, NativeScript 9.1.3; Node 22.12+ | `@rafaelaugusto/jolt` y subentradas nativas; el componente posee la destrucción       |
| Svelte Native estable, API imperativa | Svelte 4.2.20, renderer community 1.0.32, NativeScript 8.9.9                                                       | `@rafaelaugusto/jolt` y subentradas nativas                                           |
| Svelte 4 sin renderer                 | Svelte 4.2.20 y NativeScript 9.1.3                                                                                 | La instalación imperativa normal también pasa                                         |
| Bindings nativos                      | Solid 1.9.18; Svelte 4.2.20                                                                                        | `/solid` conserva el ciclo de vida de Solid 1; `/svelte` conserva sus actions nativas |
| Bindings Web                          | Solid 1.9.18; Svelte 5.57.3                                                                                        | `/web/solid` y `/web/svelte`; el rango del paquete no amplía esta matriz probada      |

Solid 2 cambia el contrato de efectos. `/solid` y `/web/solid` rechazan ese runtime antes de crear recursos, indicando la API imperativa nativa o Web. Esta corrección no porta los bindings Solid. Svelte Native 1.0.32 fija Core 8.9.9; la compatibilidad con Core 9 pertenece al renderer, separada de los peers de Jolt.

Las fixtures empaquetadas usan resolución npm normal, verifican los tipos imperativos y generan bundles de producción iOS/Android sin bindings Jolt no utilizados. No establecen aceptación de runtime de los nuevos renderers. Las grabaciones existentes conservan sus versiones y plataformas originales. Consulta el [informe del paquete](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/native-peers.md).
