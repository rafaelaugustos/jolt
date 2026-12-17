# Movimiento compilado

El movimiento cuyos valores son todos literales puede resolverse mientras se compila tu app. Los plugins de build de Jolt lo convierten en lo que la plataforma reproduce directamente: CSS y `element.animate()` en la Web, tablas de curvas en NativeScript. El movimiento dinámico sigue usando el runtime, así que puedes adoptar los plugins sin cambiar tu código.

Disponible desde **0.1.0-rc.24**.

<Clip name="compile-web" caption="Una landing page Vue compilada con el plugin de Vite, grabada en Chromium con su JavaScript retrasado 2,5 s. Las entradas, el stagger, el hover y el press se reproducen desde CSS mientras la etiqueta aún dice que el JavaScript se está cargando; los planes entran con una view timeline al hacer scroll." />
<Clip name="compile-web-react" caption="La misma landing page en React, compilada con el plugin de Vite y grabada en Chromium con su JavaScript retrasado 2,5 s. useAnimate, useHover, usePress y useInView pasaron a CSS: las entradas, el hover y el press se reproducen mientras la etiqueta aún dice que el JavaScript se está cargando, y los planes entran con una view timeline al hacer scroll." />
<Clip name="compile-native-ios" caption="La fixture de stagger al arrancar (fadeInUp, 50 y 200 filas) compilada con el plugin de webpack, en el simulador del iPhone 17 Pro con iOS 27.0. Cada track reproduce una tabla de curva registrada al arrancar; ninguna se muestreó en la app." />

## Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), vue()] })
```

`jolt()` se ejecuta antes de los plugins de los frameworks. Compila `v-motion` en los single-file components y los bindings estáticos de [React, Solid, Svelte y Angular](#react-solid-svelte-and-angular), y reescribe las llamadas estáticas a `animate()` en tus scripts. Los archivos de `node_modules` no se tocan.

| Opción            | Predeterminado         | Efecto                                                                                                                               |
| ----------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `templates`       | `true`                 | Compila `v-motion` en archivos `.vue` y los bindings de los frameworks.                                                              |
| `callSites`       | `true`                 | Reescribe las llamadas estáticas a `animate()` sobre un runtime Web.                                                                 |
| `inViewRange`     | `'entry 0% cover 30%'` | El `animation-range` de `v-motion:inview` y de los bindings in-view.                                                                 |
| `runtimeFallback` | `true`                 | En navegadores sin view timelines, carga el runtime para los elementos in-view. Con `false`, esos elementos aparecen sin movimiento. |
| `report`          | `undefined`            | Recibe una función para leer el [informe de compilación](#build-report).                                                             |

## Informe de compilación {#build-report}

Usa `report` para ver qué animaciones resolvió el compilador. Vite y webpack llaman a la función una vez por compilación. El cliente y el SSR generan informes separados. La función se ejecuta durante la compilación y no añade diagnósticos al código de la aplicación.

```ts
import { defineConfig } from 'vite'
import { jolt, type JoltBuildReport } from '@rafaelaugusto/jolt/vite'

function report({ dynamic, ...counts }: JoltBuildReport) {
  console.table(counts)
  if (dynamic.length) console.table(dynamic)
}

export default defineConfig({ plugins: [jolt({ report })] })
```

Usa la misma función con `new JoltWebpackPlugin({ report })`. Para analizar un archivo, pásala a `compileModule(source, file, { report })`.

- `css` cuenta los bindings compilados, incluidos hover, press y la entrada en el área visible. `waapi` cuenta las llamadas estáticas a `animate()` y cada paso de las secuencias. `timelines` cuenta las llamadas compiladas a `scrollLinked()`. Los navegadores sin las timelines necesarias aún pueden cargar el fallback.
- `sequences` cuenta las secuencias que agrupan esos pasos. `presets` cuenta las definiciones de presets Web eliminadas al compilar. En el ejemplo de seis pasos de `benchmarks/web-compile/repeated.js`, el plugin registra seis pasos WAAPI, una secuencia, un preset y cinco reutilizaciones en `reusedPlans`. Los pasos comparten el mismo plan y conservan sus propios destinos y tiempos de inicio.
- `haptics` cuenta las solicitudes inmediatas como `haptic(motion, 'light')` importadas de `@rafaelaugusto/jolt/web/haptics` junto a animaciones estáticas. Los estilos literales `light`, `medium` y `heavy` permanecen en el evento de entrada con las mismas comprobaciones de visibilidad, activación del usuario y movimiento reducido. Los estilos calculados y las señales temporizadas conservan el runtime. Que el navegador acepte una solicitud no garantiza que se produzca una vibración.
- `graphs` cuenta las llamadas a grafos empaquetadas para Web o NativeScript. `nativeTables` cuenta las curvas distintas registradas al iniciar NativeScript. Un archivo analizado puede contener solo definiciones de presets.
- `dynamic` enumera los bindings y las llamadas Web que se mantienen en el runtime, además de las decisiones sobre grafos. Cada elemento indica archivo, operación, motivo y línea del código cuando está disponible. Una llamada dinámica puede mantener todas las llamadas de ese runtime. La lista cubre los casos reconocidos por las transformaciones habilitadas. El análisis de curvas nativas solo informa de las tablas registradas.

El compilador acepta literales entre paréntesis y arrays de secuencias con `as const`. Los runtimes exportados, las opciones calculadas en tiempo de ejecución, un `maxKeyframes` personalizado o un `timeScale` distinto de 1 conservan el núcleo. Los recuentos describen los módulos de entrada antes del tree shaking. Para medir los bytes, compara los archivos iniciales y los que se cargan bajo demanda en la misma aplicación.

## Plantillas

```vue
<template>
  <h1 v-motion="'fadeInUp'">Lanza más rápido</h1>
  <li
    v-for="(item, i) in items"
    :key="item.id"
    :style="{ '--i': i }"
    v-motion="['fadeInUp', { stagger: 40 }]"
  >
    {{ item.title }}
  </li>
  <button v-motion:hover="{ scale: 1.05, y: -2 }" v-motion:press>Empezar</button>
  <section v-motion:inview="'zoomIn'">Planes</section>
</template>
```

| Directiva                | Valor                                         | Resultado                                                                                        |
| ------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `v-motion`               | Un preset, keyframes o `[animation, options]` | `@keyframes` que se reproducen cuando el elemento se renderiza.                                  |
| `v-motion` con `stagger` | Lo mismo, con `stagger` en las opciones       | El retraso de cada elemento lee `--i` (y `--n` para `last`, `center` o un índice).               |
| `v-motion:hover`         | Valores, o `{ values, transition }`           | Transiciones dentro de `@media (hover: hover)`.                                                  |
| `v-motion:press`         | Valores, o nada para `{ scale: 0.96 }`        | Transiciones en `:active`. La transición predeterminada es `'snappy'`, como en la pulsación Web. |
| `v-motion:inview`        | Un preset, keyframes o `[animation, options]` | El movimiento sigue al elemento al entrar en el viewport con `animation-timeline: view()`.       |

Cada directiva se convierte en una clase con nombre en hash, y el CSS se añade al componente como un bloque `<style>`. El movimiento idéntico comparte una regla. Los springs se convierten en easings `linear()` con solo los puntos necesarios para quedar a menos de un 0,05 % de la curva del runtime, `prefers-reduced-motion: reduce` recibe la misma variante reducida que reproduce el runtime, y los valores finales quedan aplicados como los deja el runtime. Una directiva cuyo valor no es literal, o cuyo movimiento empieza en el valor actual del elemento, se queda como está y el build muestra un aviso con su línea.

El compilador no reimplementa los keyframes. Ejecuta el propio reproductor del runtime Web contra un documento que graba, y escribe los efectos que crea. En Chromium, Firefox y WebKit, el CSS compilado y el runtime renderizan el mismo transform, opacidad, color y radio en cada instante muestreado.

El hover y el press usan las propiedades individuales `translate`, `scale` y `rotate`, así que se combinan con una entrada en el mismo elemento. El press gana al hover. El movimiento in-view sigue la posición del scroll: al volver atrás se invierte, como hace una view timeline. El fallback del runtime lo reproduce una vez.

## React, Solid, Svelte y Angular {#react-solid-svelte-and-angular}

Disponible desde **0.1.0-rc.28**.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), react()] })
```

El plugin compila los bindings de los [adaptadores de frameworks Web](./web-frameworks) cuyos valores son literales. Sin el plugin, el mismo código se ejecuta en esos bindings, así que puedes añadirlo a una app existente.

| Adaptador | Entrada                  | Hover                  | Press                                    | In view                 |
| --------- | ------------------------ | ---------------------- | ---------------------------------------- | ----------------------- |
| React     | `useAnimate(ref, value)` | `useHover(ref, value)` | `usePress(ref)` o `usePress(ref, value)` | `useInView(ref, value)` |
| Solid     | `use:animate={value}`    | `use:hover={value}`    | `use:press={value}`                      | `use:inView={value}`    |
| Svelte    | `use:animate={value}`    | `use:hover={value}`    | `use:press` o `use:press={value}`        | `use:inView={value}`    |
| Angular   | `[joltAnimate]="value"`  | `[joltHover]="value"`  | `[joltPress]="value"`                    | `[joltInView]="value"`  |

```tsx
import { useRef } from 'react'
import { useAnimate, useHover, usePress } from '@rafaelaugusto/jolt/web/react'

export function Hero() {
  const title = useRef(null)
  const cta = useRef(null)
  useAnimate(title, 'fadeInUp')
  useHover(cta, { scale: 1.05, y: -2 })
  usePress(cta, { scale: 0.94 })
  return (
    <header>
      <h1 ref={title}>Lanza más rápido</h1>
      <button ref={cta} className="cta">
        Empezar
      </button>
    </header>
  )
}
```

Un binding compilado se elimina, su elemento recibe una clase, y el import del adaptador desaparece cuando nada más en el módulo lo usa. El CSS es el mismo que genera `v-motion`: las entradas pasan a `@keyframes`, el hover y el press a transiciones, y el movimiento in-view corre en una view timeline con el mismo fallback del runtime. Vite sirve el CSS como una hoja de estilos virtual. Con webpack es una petición `.css` que pasa por tus reglas de CSS, como `css-loader` con `style-loader` o `mini-css-extract-plugin`.

Un binding cuyo valor no es literal se queda como está. Uno literal que no se puede compilar también se queda, y el build muestra un aviso con su línea y el motivo:

- Su movimiento parte del valor actual del elemento, o el press usa opciones además de `transition`, como `haptic`, `disabled` o `loading`.
- React: el hook tiene un tercer argumento, se usa su resultado (`const replay = useAnimate(...)`), o la ref no está en exactamente un elemento HTML del mismo componente. Un elemento de componente, props propagadas o una ref pasada a otro sitio mantienen el runtime.
- Solid y Svelte: el elemento tiene atributos propagados.
- Angular: el elemento define `[joltRuntime]`.

Las plantillas de Angular solo se compilan donde el plugin lee el código del componente: una cadena `template` inline en un build JIT que Vite o webpack cargan como JavaScript, como una app que importa `@angular/compiler` al arrancar. Angular CLI y `@ngtools/webpack` compilan las plantillas ahead of time desde los archivos en disco antes de que se ejecute cualquier plugin, y `templateUrl` apunta a otro archivo, así que esos bindings mantienen el runtime.

## Llamadas estáticas a `animate()`

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
export const enter = (rows: HTMLElement[]) =>
  motion.animate(rows, 'fadeInUp', { stagger: 30 })
export const pop = (card: HTMLElement) =>
  motion.animate(card, { scale: [0.9, 1], opacity: [0, 1] }, 'snappy')
```

Cuando todos los usos de un runtime en un módulo son llamadas a `animate()` con argumentos literales y valores iniciales explícitos, el plugin sustituye el runtime por uno compilado. Cada llamada reproduce entonces los efectos capturados con `element.animate()`, y el módulo deja de importar el runtime. Un runtime con cualquier otro uso, como `motion.animate(card, { x: offset })` o pasar `motion` a otro sitio, mantiene el runtime para todas sus llamadas. Las fixtures de tamaño miden ambos casos: dos llamadas compiladas ocupan 2,4 KB gzip incluidos sus keyframes, mientras que las fixtures que reproducen las mismas llamadas en el runtime miden 10,1 KB.

Una llamada compilada devuelve el mismo tipo de handle. `finished` se resuelve en `true` cuando el movimiento termina y en `false` cuando se detiene u otra llamada compilada toma una de sus propiedades. `pause()`, `play()`, `progress` y `stop(properties)` se comportan como en el runtime.

Límites de las llamadas compiladas:

- Una llamada compilada que interrumpe un spring en movimiento empieza desde sus propios keyframes sin la velocidad entrante, mientras que el runtime la transfiere. Mantén el runtime para movimiento que se interrumpe a mitad.
- Las llamadas compiladas y las del runtime no se coordinan sobre el mismo elemento. No animes un elemento desde ambos.
- Las repeticiones infinitas, los valores relativos, los valores que parten del actual, `layer` y los presets definidos en otro módulo o a partir de valores que solo se conocen en tiempo de ejecución se quedan en el runtime.

## Secuencias y presets definidos {#sequences-and-defined-presets}

Disponible desde **0.1.0-rc.28**.

<Clip name="compile-web-sequence" caption="Dos llamadas a sequence() compiladas por los plugins de build (a la izquierda) y las mismas llamadas en el núcleo Web (a la derecha), grabadas en Chromium en macOS. Solapamiento, un paso con stagger, un paso que empieza junto con el anterior y presets que el módulo define con createPreset() empiezan a la vez en ambos lados." />

```ts
import { createPreset, createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
motion.definePreset('rise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
export const intro = (logo: HTMLElement, rows: HTMLElement[], badge: HTMLElement) =>
  sequence(motion, [
    [logo, 'popIn'],
    [rows, 'rise', { stagger: 40, at: '-150' }],
    [badge, { opacity: [0, 1] }, { duration: 200, at: '<' }],
  ])
```

Una llamada `sequence(motion, steps)` cuenta como un uso que el plugin puede compilar cuando `steps` es un array de tuplas `[target, animation, options]` con animaciones y opciones literales, `at` incluido. El build captura los efectos de cada paso y el momento en que su movimiento parece terminado, la llegada que espera una secuencia. Una secuencia compilada inicia cada paso con temporizadores, como hace el núcleo: los pasos sin posición y los desplazamientos positivos tras la llegada del paso anterior, los negativos antes de ella, `'<'` junto con el paso anterior y los números desde el inicio de la secuencia. Los pasos posteriores conservan su aspecto actual hasta empezar, como en el núcleo. `finished` se resuelve cuando todos los pasos han empezado, llegado y terminado, y `stop()` detiene los pasos iniciados y cancela el resto.

`motion.definePreset(name, preset)` con un preset literal, o con `createPreset()` y argumentos literales, se resuelve durante el build: la definición sale del módulo y las llamadas que nombran el preset reproducen sus efectos. Un nombre definido dos veces mantiene el runtime.

En NativeScript, el plugin de webpack muestrea los mismos pasos en tablas de curva:

<Clip name="compile-native-sequence-ios" caption="Una sequence() con presets integrados y definidos, un paso con stagger y una posición absoluta, generada con el plugin de webpack, en el simulador del iPhone 17 Pro con iOS 27.0. La línea de estado cuenta los tracks reproducidos desde las tablas de curva registradas al inicio y los muestreados en la app." />
<Clip name="compile-native-sequence-android" caption="La misma fixture en un emulador Pixel 7 (Android 16, API 36): cada track de la secuencia se reproduce desde una tabla de curva." />

Lo que mantiene el núcleo para el runtime: un paso que es una función, un paso o una posición que solo se conoce en tiempo de ejecución, un preset definido en otro módulo y `timeline()`, cuyos pause y play controlan toda la escena.

## Movimiento ligado al scroll {#scroll-linked}

Disponible desde **0.1.0-rc.28**.

<Clip name="compile-web-scroll" caption="Las mismas llamadas a scrollLinked() por el runtime Web (azul) y compiladas por los plugins de build (naranja), grabadas en Chromium en macOS con la rueda del ratón real: un rango en píxeles, tiempos de keyframes, dos rangos de ancla y un contenedor con scroll." />

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'

const motion = createWebRuntime(document)
export const link = (header: HTMLElement, section: HTMLElement, ribbon: HTMLElement) => [
  scrollLinked(
    motion,
    document,
    header,
    { y: [0, -60], opacity: [1, 0.4] },
    { range: [0, 400] },
  ),
  scrollLinked(
    motion,
    document,
    ribbon,
    { x: [0, -220] },
    { range: { element: section } },
  ),
]
```

Una llamada `scrollLinked(motion, source, target, keyframes, options)` de `@rafaelaugusto/jolt/web/scroll` cuenta como un uso que el plugin puede compilar cuando sus keyframes y opciones son literales. El origen, el objetivo y el ancla de un rango de elemento siguen siendo valores de runtime. El build compone los keyframes que el runtime pone en su scroll timeline, con y sin movimiento reducido, y la llamada compilada los reproduce en una `ScrollTimeline` con el mismo rango en píxeles, la forma en script de `animation-timeline: scroll()`. Un rango de elemento se reproduce en la view timeline del ancla, la forma en script de `animation-timeline: view()`: una alineación al final del viewport se convierte en un desplazamiento `entry-crossing` y una al inicio en `exit-crossing`, así que el valor por defecto `start end` a `end start` va de `entry-crossing 0%` a `exit-crossing 100%`. El navegador sigue los cambios de layout por sí mismo, así que `refresh()` no tiene nada que volver a medir.

Los navegadores sin scroll ni view timelines, Firefox entre ellos, cargan el runtime en un chunk aparte y enlazan los argumentos originales: el movimiento es el mismo, reproducido por el scheduler del runtime. El enlace informa `execution` como el del runtime, y descartarlo mantiene la pose actual, como hace el runtime.

Lo que mantiene el runtime: keyframes u opciones que solo se conocen en runtime, `execution: 'scheduler'`, alineaciones al centro del viewport, que un rango de view timeline no puede situar para cualquier tamaño de ancla y de viewport, y escalas que llegan a cero, que el runtime mantiene en su scheduler porque la scroll timeline de WebKit no puede interpolarlas. Un enlace compilado no reclama su objetivo: no comprueba los estilos del objetivo, no se coordina con movimiento de runtime en el mismo elemento y no se libera cuando el objetivo o el ancla salen del documento. Descártalo como harías con el enlace del runtime.

## Grafos de interacción estáticos {#compiled-graphs}

Instala `@babel/parser@^7.24.0` como dependencia de desarrollo. En módulos JS y TS, Vite y webpack pueden compilar llamadas a la función `interaction` importada por nombre de `@rafaelaugusto/jolt/web/interaction`. En iOS y Android usa webpack con `platform: 'nativescript'` y `@rafaelaugusto/jolt/interaction`. Usa un documento literal en la llamada o en una `const` local anterior del módulo, un nombre literal y parámetros numéricos fijos. Los plugins comparten cada programa distinto dentro del módulo. Sigue llamando a `interaction()`. El ejecutor gestiona gestos, resortes, movimiento reducido, cancelación y liberación de recursos.

Los documentos importados o modificados, los parámetros medidos, las opciones de accesibilidad que añaden eventos y los controles que pueden escapar o llamar a `update()` conservan el constructor. Sin el analizador o con `callSites: false`, las llamadas permanecen intactas. Otra llamada dinámica puede incluir el constructor en el mismo paquete.

En el ejemplo de arrastre, el JS Web bajó de 35,2 a 28,7 KiB gzip y el de NativeScript de 22,9 a 15,2 KiB. Las tablas de secuencias nativas sumaron cerca de 1 KiB gzip para evitar muestrear las curvas al arrancar.

<Clip name="compile-graphs-chromium" caption="Chromium en macOS. Arrastre, ajuste, cambio de destino y pulsación con el grafo creado en ejecución a la izquierda y el compilado a la derecha." />
<Clip name="compile-graphs-ios" caption="Simulador de iOS. El programa de webpack arriba y el grafo creado en la app abajo siguen cinco destinos fijados por la app." />
<Clip name="compile-graphs-android" caption="Emulador Android 16. Ambos grafos alcanzan los mismos cinco destinos programáticos sin eventos JS." />

## webpack y NativeScript

```js
// webpack.config.js (NativeScript)
const webpack = require('@nativescript/webpack')
const { JoltWebpackPlugin } = require('@rafaelaugusto/jolt/webpack')

module.exports = (env) => {
  webpack.init(env)
  webpack.chainWebpack((config) => {
    config.plugin('jolt').use(JoltWebpackPlugin, [{ platform: 'nativescript' }])
  })
  return webpack.resolveConfig()
}
```

Con `platform: 'nativescript'`, el plugin lee los archivos de `include` (carpetas o archivos relativos al contexto de webpack, por defecto `src` y `app`), encuentra presets y llamadas a `animate()` con argumentos literales, incluidos `v-animate`, `v-motion`, `enter` y `leave` en plantillas Vue, y muestrea sus curvas durante el build. Los pasos de `sequence([...])` y `timeline([...])` con animaciones y opciones literales se muestrean igual, sin su `at`, y también los presets que la app define con `definePreset(name, preset)` a partir de un literal o de `createPreset()` con argumentos literales. Un pequeño módulo que se ejecuta antes de tu app las registra. Cuando la propiedad, los keyframes, la curva y la velocidad inicial de un track coinciden con una tabla, reproduce los keyframes guardados en lugar de muestrear. Lo demás se muestrea como antes, así que el resultado es el mismo con o sin el plugin. Cambiar un archivo leído reconstruye las tablas en modo watch.

En la Web, `new JoltWebpackPlugin()` hace lo mismo que el plugin de Vite. Añade un pre-loader para componentes Vue y Svelte y para módulos de script, así que los ve antes de los loaders que transforman JSX o TypeScript. Las pruebas de webpack cubren `vue-loader` y módulos JSX.

Las tablas nativas cubren opacidad, traslación, escala y rotación con keyframes numéricos. Los colores, el movimiento relativo y por trayectoria, las capas y el movimiento que parte del valor actual se muestrean en tiempo de ejecución. Las apps que nunca registran tablas no incluyen la búsqueda.

## Soporte de navegadores

| Recurso                               | Necesario para             | Sin él                                                                                                     |
| ------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Easing `linear()`                     | Springs en CSS             | El navegador ignora el easing de la regla y el movimiento pierde su forma de spring.                       |
| Propiedades individuales de transform | Hover y press              | El feedback de hover y press no aparece.                                                                   |
| `animation-composition`               | Entradas con transforms    | Los transforms de la entrada sustituyen el transform propio del elemento en vez de sumarse.                |
| `animation-timeline: view()`          | Movimiento in-view         | Con `runtimeFallback`, el runtime reproduce el movimiento una vez, en el tiempo, cuando el elemento entra. |
| `ScrollTimeline` y `ViewTimeline`     | `scrollLinked()` compilado | El runtime se carga en un chunk aparte y enlaza el mismo movimiento.                                       |

Las pruebas de navegador se ejecutan en los builds de Playwright de Chromium 156, Firefox 157 y WebKit 27.2. Los tres soportan `linear()` y `animation-composition`; Firefox 157 no tiene view timelines, así que su prueba in-view cubre el fallback.

## Mediciones

| Comprobación                                     | Resultado                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JavaScript de la landing para su movimiento      | 0 bytes en los chunks iniciales. El fallback in-view solo se carga donde faltan view timelines.                                                                                                                                                                                                      |
| Primer fotograma de la entrada antes de hidratar | En una ejecución con el JavaScript retrasado 2,5 s, el título se movió a los 432 ms (Chromium), 268 ms (Firefox) y 140 ms (WebKit); la hidratación terminó a los 3.025, 2.750 y 2.528 ms.                                                                                                            |
| CSS compilado frente al runtime                  | Menos de 0,01 px y 0,01 % de opacidad en cada instante muestreado en los tres navegadores, con y sin movimiento reducido.                                                                                                                                                                            |
| Muestreo nativo al arrancar                      | En la fixture de arranque en el simulador del iPhone 17 Pro (iOS 27.0) y en un emulador Pixel 7 (Android 16, API 36), ninguno de los 100 y 400 tracks de `fadeInUp` vino de un muestreo, y dos búsquedas en tablas sirvieron toda la ejecución. Compilada con `--env.noCurveTables`, todos vinieron. |

La misma landing page, compilada con Vite 8 para React 19, Solid 1.9, Svelte 5 y Angular 22 (JIT), con el plugin y sin él. Los tamaños son gzip, medidos en la salida del build:

| Framework | JavaScript inicial, compilado | JavaScript inicial, runtime | CSS de movimiento añadido |
| --------- | ----------------------------: | --------------------------: | ------------------------: |
| React     |                       67,6 KB |                     81,7 KB |                    1,9 KB |
| Solid     |                        6,5 KB |                     20,5 KB |                    1,9 KB |
| Svelte    |                       15,3 KB |                     28,8 KB |                    1,9 KB |
| Angular   |                      319,9 KB |                    334,8 KB |                    1,9 KB |

Ninguna de las páginas compiladas carga Jolt en sus chunks iniciales. Donde faltan view timelines, el fallback in-view carga un chunk de 10,2 KB. Las pruebas de navegador comprueban que cada título se mueve antes de que llegue su JavaScript y comparan las clases compiladas con `useAnimate`, `useHover`, `usePress` y `useInView`: entradas, hover, press y movimiento in-view quedan a menos de 0,1 px y 0,001 de opacidad y escala de distancia en Chromium, Firefox y WebKit. La comprobación de tamaño mide un componente React con cuatro hooks en 1,6 KB gzip compilado, JavaScript y CSS juntos, y 15,8 KB en el runtime.

Secuencias y presets definidos: la comprobación de tamaño mide una `sequence()` de dos pasos en 2,5 KB gzip compilada y 12,1 KB en el núcleo, y un módulo que define dos presets y los reproduce en 2,1 KB y 10,7 KB. En Chromium, Firefox y WebKit, cinco secuencias compiladas iniciaron cada paso a menos de 14 ms del núcleo, ambos con temporizadores en una máquina con un load average entre 450 y 1.000, y los efectos de cada paso quedaron a menos de 0,009 px, 0,0002 de escala y 0,0003 de opacidad de los del núcleo, con y sin movimiento reducido. En la fixture de secuencias en el simulador del iPhone 17 Pro (iOS 27.0) y en un emulador Pixel 7 (Android 16), los 16 tracks se reprodujeron desde tablas de curva y ninguno se muestreó en la app. Sin las tablas, la app muestreó los mismos 16 tracks, y sus valores de keyframe coincidieron con las tablas a menos de 1,2e-16.

Movimiento ligado al scroll: la comprobación de tamaño mide un módulo con dos enlaces, un rango en píxeles y uno de ancla, en 0,9 KB gzip compilado y 18,8 KB por el runtime; el chunk de fallback ocupa 18,9 KB. En Chromium, Firefox y WebKit, cinco enlaces compilados (un rango en píxeles, tiempos de keyframes, dos rangos de ancla y un contenedor con scroll) coincidieron con el runtime en 11 posiciones de scroll a menos de 0,00002 px, sin diferencia de escala ni de opacidad, con y sin movimiento reducido y después de descartarlos. Chromium y WebKit los reprodujeron en timelines, Firefox mediante el fallback.

Reprodúcelo con `npm run web:compile:test`, `npm run size:check` y `npx vitest run test/compiler-native.spec.ts test/compiler-frameworks.spec.mjs test/compiler-web.spec.mjs`.
