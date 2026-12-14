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

Disponible en el código fuente de la próxima versión. Todavía no está en un paquete publicado.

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

Cuando todos los usos de un runtime en un módulo son llamadas a `animate()` con argumentos literales y valores iniciales explícitos, el plugin sustituye el runtime por uno compilado. Cada llamada reproduce entonces los efectos capturados con `element.animate()`, y el módulo deja de importar el runtime. Un runtime con cualquier otro uso, como `motion.animate(card, { x: offset })` o pasar `motion` a otro sitio, mantiene el runtime para todas sus llamadas. Las fixtures de tamaño miden ambos casos: dos llamadas compiladas ocupan 2,4 KB gzip incluidos sus keyframes, mientras que las fixtures que reproducen las mismas llamadas en el runtime miden 9,8 KB.

Una llamada compilada devuelve el mismo tipo de handle. `finished` se resuelve en `true` cuando el movimiento termina y en `false` cuando se detiene u otra llamada compilada toma una de sus propiedades. `pause()`, `play()`, `progress` y `stop(properties)` se comportan como en el runtime.

Límites de las llamadas compiladas:

- Una llamada compilada que interrumpe un spring en movimiento empieza desde sus propios keyframes sin la velocidad entrante, mientras que el runtime la transfiere. Mantén el runtime para movimiento que se interrumpe a mitad.
- Las llamadas compiladas y las del runtime no se coordinan sobre el mismo elemento. No animes un elemento desde ambos.
- Las repeticiones infinitas, los valores relativos, los valores que parten del actual, `layer` y los presets propios se quedan en el runtime.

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

Con `platform: 'nativescript'`, el plugin lee los archivos de `include` (carpetas o archivos relativos al contexto de webpack, por defecto `src` y `app`), encuentra presets y llamadas a `animate()` con argumentos literales, incluidos `v-animate`, `v-motion`, `enter` y `leave` en plantillas Vue, y muestrea sus curvas durante el build. Un pequeño módulo que se ejecuta antes de tu app las registra. Cuando la propiedad, los keyframes, la curva y la velocidad inicial de un track coinciden con una tabla, reproduce los keyframes guardados en lugar de muestrear. Lo demás se muestrea como antes, así que el resultado es el mismo con o sin el plugin. Cambiar un archivo leído reconstruye las tablas en modo watch.

En la Web, `new JoltWebpackPlugin()` hace lo mismo que el plugin de Vite. Añade un pre-loader para componentes Vue y Svelte y para módulos de script, así que los ve antes de los loaders que transforman JSX o TypeScript. Las pruebas de webpack cubren `vue-loader` y módulos JSX.

Las tablas nativas cubren opacidad, traslación, escala y rotación con keyframes numéricos. Los colores, el movimiento relativo y por trayectoria, las capas y el movimiento que parte del valor actual se muestrean en tiempo de ejecución. Las apps que nunca registran tablas no incluyen la búsqueda.

## Soporte de navegadores

| Recurso                               | Necesario para          | Sin él                                                                                                     |
| ------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| Easing `linear()`                     | Springs en CSS          | El navegador ignora el easing de la regla y el movimiento pierde su forma de spring.                       |
| Propiedades individuales de transform | Hover y press           | El feedback de hover y press no aparece.                                                                   |
| `animation-composition`               | Entradas con transforms | Los transforms de la entrada sustituyen el transform propio del elemento en vez de sumarse.                |
| `animation-timeline: view()`          | Movimiento in-view      | Con `runtimeFallback`, el runtime reproduce el movimiento una vez, en el tiempo, cuando el elemento entra. |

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
| React     |                       69,2 KB |                    111,3 KB |                    1,9 KB |
| Solid     |                        6,6 KB |                     48,7 KB |                    1,9 KB |
| Svelte    |                       15,7 KB |                     57,2 KB |                    1,9 KB |
| Angular   |                      326,9 KB |                    369,9 KB |                    1,9 KB |

Ninguna de las páginas compiladas carga Jolt en sus chunks iniciales. Donde faltan view timelines, el fallback in-view carga un chunk de 10,2 KB. Las pruebas de navegador comprueban que cada título se mueve antes de que llegue su JavaScript y comparan las clases compiladas con `useAnimate`, `useHover`, `usePress` y `useInView`: entradas, hover, press y movimiento in-view quedan a menos de 0,1 px y 0,001 de opacidad y escala de distancia en Chromium, Firefox y WebKit en los tiempos y posiciones de desplazamiento muestreados. En las landing pages, desplazadas a posiciones arbitrarias, la view timeline y `useInView` midieron hasta 0,0012 de diferencia en la escala. La comprobación de tamaño mide un componente React con cuatro hooks en 1,6 KB gzip compilado, JavaScript y CSS juntos, y 43,0 KB en el runtime.

Reprodúcelo con `npm run web:compile:test`, `npm run size:check` y `npx vitest run test/compiler-native.spec.ts test/compiler-frameworks.spec.mjs`.
