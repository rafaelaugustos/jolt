# Compiled motion

Motion whose values are all literals can be resolved while your app builds. The Jolt build plugins turn it into what the platform plays directly: CSS and `element.animate()` on the Web, curve tables on NativeScript. Dynamic motion keeps using the runtime, so you can adopt the plugins without changing your code.

Available in the source of the next release. It is not in a published package yet.

<Clip name="compile-web" caption="A Vue landing page built with the Vite plugin, recorded in Chromium with its JavaScript held back for 2.5 s. Entrances, stagger, hover and press play from CSS while the badge still says the JavaScript is loading; the plans enter on a view timeline while scrolling." />
<Clip name="compile-native-ios" caption="The startup stagger fixture (fadeInUp, 50 and 200 rows) built with the webpack plugin, in the iPhone 17 Pro simulator on iOS 27.0. Every track plays a curve table registered at startup; none was sampled in the app." />

## Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), vue()] })
```

`jolt()` runs before the Vue plugin. It compiles `v-motion` in single-file components and rewrites static `animate()` calls in your scripts. Files under `node_modules` are left alone.

| Option            | Default                | Effect                                                                                                                                   |
| ----------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `templates`       | `true`                 | Compile `v-motion` in `.vue` files.                                                                                                      |
| `callSites`       | `true`                 | Rewrite static `animate()` calls on a Web runtime.                                                                                       |
| `inViewRange`     | `'entry 0% cover 30%'` | The `animation-range` of `v-motion:inview`.                                                                                              |
| `runtimeFallback` | `true`                 | In browsers without view timelines, load the runtime for `v-motion:inview` elements. With `false`, those elements appear without motion. |

## Templates

```vue
<template>
  <h1 v-motion="'fadeInUp'">Launch faster</h1>
  <li
    v-for="(item, i) in items"
    :key="item.id"
    :style="{ '--i': i }"
    v-motion="['fadeInUp', { stagger: 40 }]"
  >
    {{ item.title }}
  </li>
  <button v-motion:hover="{ scale: 1.05, y: -2 }" v-motion:press>Get started</button>
  <section v-motion:inview="'zoomIn'">Plans</section>
</template>
```

| Directive                 | Value                                          | Output                                                                                      |
| ------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `v-motion`                | A preset, keyframes, or `[animation, options]` | `@keyframes` that play when the element renders.                                            |
| `v-motion` with `stagger` | The same, with `stagger` in the options        | Each element's delay reads `--i` (and `--n` for `last`, `center` or an index).              |
| `v-motion:hover`          | Values, or `{ values, transition }`            | Transitions inside `@media (hover: hover)`.                                                 |
| `v-motion:press`          | Values, or nothing for `{ scale: 0.96 }`       | Transitions on `:active`. The default transition is `'snappy'`, as with Web press feedback. |
| `v-motion:inview`         | A preset, keyframes, or `[animation, options]` | The motion follows the element into the viewport with `animation-timeline: view()`.         |

Each directive becomes a class with a hashed name, and the CSS is added to the component as a `<style>` block. Identical motion shares one rule. Springs become `linear()` easings that keep only the stops needed to stay within 0.05% of the runtime's curve, `prefers-reduced-motion: reduce` gets the same reduced variant the runtime plays, and final values stay applied as the runtime leaves them. A directive whose value is not a literal, or whose motion starts from the element's current value, stays as written and the build prints a warning with its line.

The keyframes are not reimplemented by the compiler. It runs the Web runtime's own player against a recording document and writes the effects it creates. In Chromium, Firefox and WebKit, compiled CSS and the runtime render the same transform, opacity, color and radius at every sampled time.

Hover and press use the individual `translate`, `scale` and `rotate` properties, so they combine with an entrance on the same element. Pressing wins over hovering. In-view motion follows the scroll position: scrolling back reverses it, as a view timeline does. The runtime fallback plays it once instead.

## Static `animate()` calls

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
export const enter = (rows: HTMLElement[]) =>
  motion.animate(rows, 'fadeInUp', { stagger: 30 })
export const pop = (card: HTMLElement) =>
  motion.animate(card, { scale: [0.9, 1], opacity: [0, 1] }, 'snappy')
```

When every use of a runtime in a module is an `animate()` call with literal arguments and explicit starting values, the plugin replaces the runtime with a compiled one. Each call then plays the captured effects with `element.animate()`, and the module no longer imports the runtime. A runtime with any other use, such as `motion.animate(card, { x: offset })` or passing `motion` elsewhere, keeps the runtime for all its calls. The size fixtures measure both cases: two compiled calls ship 2.4 KB gzip including their keyframes, while the fixtures that play the same calls on the runtime measure 9.8 KB.

A compiled call returns the same handle shape. `finished` resolves to `true` when the motion completes and to `false` when it is stopped or another compiled call takes over one of its properties. `pause()`, `play()`, `progress` and `stop(properties)` behave as on the runtime.

Limits of compiled calls:

- A compiled call that interrupts a moving spring starts from its own keyframes without the incoming velocity, while the runtime hands velocity over. Keep the runtime for motion that is interrupted mid-flight.
- Compiled calls and runtime calls do not coordinate on the same element. Do not animate one element from both.
- Endless repeats, relative values, values that start from the current one, `layer`, and custom presets stay with the runtime.

## webpack and NativeScript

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

With `platform: 'nativescript'`, the plugin reads the files in `include` (folders or files relative to the webpack context, default `src` and `app`), finds presets and `animate()` calls with literal arguments, including `v-animate`, `v-motion`, `enter` and `leave` in Vue templates, and samples their curves during the build. A small module that runs before your app registers them. When a track's property, keyframes, curve and starting velocity match a table, it plays the stored keyframes instead of sampling. Anything else samples as before, so the result is the same with or without the plugin. Changing a scanned file rebuilds the tables in watch mode.

On the Web, `new JoltWebpackPlugin()` does what the Vite plugin does, for `vue-loader` and script modules.

Native tables cover opacity, translation, scale and rotation with numeric keyframes. Colors, relative and path motion, layers and motion that starts from the current value are sampled at runtime. Apps that never register tables do not include the lookup.

## Browser support

| Feature                         | Needed for                | Without it                                                                                       |
| ------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------ |
| `linear()` easing               | Springs in CSS            | The browser ignores the rule's easing and the motion loses its spring shape.                     |
| Individual transform properties | Hover and press           | Hover and press feedback does not show.                                                          |
| `animation-composition`         | Entrances with transforms | Entrance transforms replace the element's own transform instead of adding to it.                 |
| `animation-timeline: view()`    | `v-motion:inview`         | With `runtimeFallback`, the runtime plays the motion once, in time, when the element scrolls in. |

The browser tests run on the Playwright builds of Chromium 156, Firefox 157 and WebKit 27.2. All three support `linear()` and `animation-composition`; Firefox 157 has no view timelines, so its in-view test covers the fallback.

## Measured

| Check                                  | Result                                                                                                                                                                                                                                                                        |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing page JavaScript for its motion | 0 bytes in the initial chunks. The in-view fallback loads only where view timelines are missing.                                                                                                                                                                              |
| First entrance frame before hydration  | In one run with JavaScript delayed 2.5 s, the heading moved at 432 ms (Chromium), 268 ms (Firefox) and 140 ms (WebKit); hydration finished at 3,025, 2,750 and 2,528 ms.                                                                                                      |
| Compiled CSS against the runtime       | Under 0.01 px and 0.01% of opacity at every sampled time in all three browsers, with and without reduced motion.                                                                                                                                                              |
| Native startup sampling                | In the startup fixture on the iPhone 17 Pro simulator (iOS 27.0) and on a Pixel 7 emulator (Android 16, API 36), none of the 100 and 400 `fadeInUp` tracks came from sampling, and two table lookups served the whole run. Built with `--env.noCurveTables`, all of them did. |

Reproduce with `npm run web:compile:test` and `npx vitest run test/compiler-native.spec.ts`.
