# Compiled motion

Motion whose values are all literals can be resolved while your app builds. The Jolt build plugins turn it into what the platform plays directly: CSS and `element.animate()` on the Web, curve tables on NativeScript. Dynamic motion keeps using the runtime, so you can adopt the plugins without changing your code.

Available since **0.1.0-rc.24**.

<Clip name="compile-web" caption="A Vue landing page built with the Vite plugin, recorded in Chromium with its JavaScript held back for 2.5 s. Entrances, stagger, hover and press play from CSS while the badge still says the JavaScript is loading; the plans enter on a view timeline while scrolling." />
<Clip name="compile-web-react" caption="The same landing page in React, built with the Vite plugin and recorded in Chromium with its JavaScript held back for 2.5 s. useAnimate, useHover, usePress and useInView compiled to CSS: the entrances, hover and press play while the badge still says the JavaScript is loading, and the plans enter on a view timeline while scrolling." />
<Clip name="compile-native-ios" caption="The startup stagger fixture (fadeInUp, 50 and 200 rows) built with the webpack plugin, in the iPhone 17 Pro simulator on iOS 27.0. Every track plays a curve table registered at startup; none was sampled in the app." />

## Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), vue()] })
```

`jolt()` runs before the framework plugins. It compiles `v-motion` in single-file components, the static bindings of [React, Solid, Svelte and Angular](#react-solid-svelte-and-angular), and rewrites static `animate()` calls in your scripts. Files under `node_modules` are left alone.

| Option            | Default                | Effect                                                                                                                         |
| ----------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `templates`       | `true`                 | Compile `v-motion` in `.vue` files and the framework bindings.                                                                 |
| `callSites`       | `true`                 | Rewrite static `animate()` calls on a Web runtime.                                                                             |
| `inViewRange`     | `'entry 0% cover 30%'` | The `animation-range` of `v-motion:inview` and the in-view bindings.                                                           |
| `runtimeFallback` | `true`                 | In browsers without view timelines, load the runtime for in-view elements. With `false`, those elements appear without motion. |
| `report`          | `undefined`            | Pass an optional callback to receive the [build report](#build-report).                                                        |

## Build report {#build-report}

Use `report` to see which motion the compiler could resolve. Vite and webpack invoke the callback once per build, with separate reports for client and SSR builds. The callback runs in the build process and adds no diagnostics to application code.

```ts
import { defineConfig } from 'vite'
import { jolt, type JoltBuildReport } from '@rafaelaugusto/jolt/vite'

function report({ dynamic, ...counts }: JoltBuildReport) {
  console.table(counts)
  if (dynamic.length) console.table(dynamic)
}

export default defineConfig({ plugins: [jolt({ report })] })
```

Use the same callback with `new JoltWebpackPlugin({ report })`. For a single source file, pass it to `compileModule(source, file, { report })`.

- `css` counts compiled bindings, including hover, press and in-view bindings. `waapi` counts static `animate()` calls and individual sequence steps. `timelines` counts compiled `scrollLinked()` calls. Browsers without the required timelines can still load a fallback.
- `sequences` counts the groups containing those steps. `presets` counts Web preset definitions removed at build time. In the six-step example in `benchmarks/web-compile/repeated.js`, the plugin reports six WAAPI steps, one sequence, one preset and five `reusedPlans`. Steps share the same plan while keeping their own targets and start times.
- `haptics` counts immediate `haptic(motion, 'light')` requests imported from `@rafaelaugusto/jolt/web/haptics` alongside static motion. Literal `light`, `medium` and `heavy` requests stay in the input event and retain visibility, user activation and reduced-motion checks. Computed styles and timed cues keep the runtime. A browser accepting a request does not guarantee vibration.
- `graphs` counts packed Web or NativeScript calls. `nativeTables` counts distinct curves registered at NativeScript startup. A scanned file can contain only preset definitions.
- `dynamic` lists retained Web bindings, calls and graph decisions with the file, operation, reason and source line when available. One dynamic call can keep all calls on that runtime. The list covers recognized sites in enabled transforms. Native curve scanning only reports registered tables.

The compiler accepts parenthesized literals and sequence arrays marked `as const`. Exported runtimes, computed runtime options, a custom `maxKeyframes` or a `timeScale` other than 1 keep the core. Counts describe input modules before tree shaking. To measure bytes, compare the final initial and deferred chunks of the same app.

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

## React, Solid, Svelte and Angular {#react-solid-svelte-and-angular}

Available since **0.1.0-rc.28**.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), react()] })
```

The plugin compiles the bindings of the [Web framework adapters](./web-frameworks) whose values are literals. Without the plugin, the same code runs on those bindings, so you can add it to an existing app.

| Adapter | Entrance                 | Hover                  | Press                                     | In view                 |
| ------- | ------------------------ | ---------------------- | ----------------------------------------- | ----------------------- |
| React   | `useAnimate(ref, value)` | `useHover(ref, value)` | `usePress(ref)` or `usePress(ref, value)` | `useInView(ref, value)` |
| Solid   | `use:animate={value}`    | `use:hover={value}`    | `use:press={value}`                       | `use:inView={value}`    |
| Svelte  | `use:animate={value}`    | `use:hover={value}`    | `use:press` or `use:press={value}`        | `use:inView={value}`    |
| Angular | `[joltAnimate]="value"`  | `[joltHover]="value"`  | `[joltPress]="value"`                     | `[joltInView]="value"`  |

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
      <h1 ref={title}>Launch faster</h1>
      <button ref={cta} className="cta">
        Get started
      </button>
    </header>
  )
}
```

A compiled binding is removed, its element gets a class, and the adapter import goes away when nothing else in the module uses it. The CSS is the one `v-motion` produces: entrances become `@keyframes`, hover and press become transitions, and in-view motion runs on a view timeline with the same runtime fallback. Vite serves the CSS as a virtual stylesheet. With webpack it is a `.css` request that goes through your CSS rules, such as `css-loader` with `style-loader` or `mini-css-extract-plugin`.

A binding whose value is not a literal stays as written. A literal one that cannot compile stays too, and the build prints a warning with its line and the reason:

- Its motion starts from the element's current value, or it sets press options other than `transition`, such as `haptic`, `disabled` or `loading`.
- React: the hook has a third argument, its result is used (`const replay = useAnimate(...)`), or the ref is not on exactly one HTML element of the same component. A component element, spread props or a ref passed elsewhere keep the runtime.
- Solid and Svelte: the element has spread attributes.
- Angular: the element sets `[joltRuntime]`.

Angular templates compile only where the plugin reads the component source: an inline `template` string in a JIT build that Vite or webpack loads as JavaScript, such as an app that imports `@angular/compiler` at startup. The Angular CLI and `@ngtools/webpack` compile templates ahead of time from the files on disk before any plugin runs, and `templateUrl` points to another file, so those bindings keep the runtime.

## Static `animate()` calls

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
export const enter = (rows: HTMLElement[]) =>
  motion.animate(rows, 'fadeInUp', { stagger: 30 })
export const pop = (card: HTMLElement) =>
  motion.animate(card, { scale: [0.9, 1], opacity: [0, 1] }, 'snappy')
```

When every use of a runtime in a module is an `animate()` call with literal arguments and explicit starting values, the plugin replaces the runtime with a compiled one. Each call then plays the captured effects with `element.animate()`, and the module no longer imports the runtime. A runtime with any other use, such as `motion.animate(card, { x: offset })` or passing `motion` elsewhere, keeps the runtime for all its calls. The size fixtures measure both cases: two compiled calls ship 2.4 KB gzip including their keyframes, while the fixtures that play the same calls on the runtime measure 10.1 KB.

A compiled call returns the same handle shape. `finished` resolves to `true` when the motion completes and to `false` when it is stopped or another compiled call takes over one of its properties. `pause()`, `play()`, `progress` and `stop(properties)` behave as on the runtime.

Limits of compiled calls:

- A compiled call that interrupts a moving spring starts from its own keyframes without the incoming velocity, while the runtime hands velocity over. Keep the runtime for motion that is interrupted mid-flight.
- Compiled calls and runtime calls do not coordinate on the same element. Do not animate one element from both.
- Endless repeats, relative values, values that start from the current one, `layer`, and presets defined in another module or from values only known at runtime stay with the runtime.

## Sequences and defined presets {#sequences-and-defined-presets}

Available since **0.1.0-rc.28**.

<Clip name="compile-web-sequence" caption="Two sequence() calls compiled by the build plugins (left) and the same calls on the Web core (right), recorded in Chromium on macOS. Overlap, a staggered step, a step that starts with the previous one, and presets the module defines with createPreset() start together on both sides." />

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

A `sequence(motion, steps)` call counts as a use the plugin can compile when `steps` is an array of `[target, animation, options]` tuples with literal animations and options, `at` included. The build captures each step's effects and the time its motion looks done, the arrival a sequence waits for. A compiled sequence starts each step from timers, as the core does: unpositioned steps and positive offsets after the previous step's arrival, negative offsets before it, `'<'` with the previous step, and numbers from the sequence's start. Later steps keep their current look until they start, as on the core. `finished` resolves once every step has started, arrived and finished, and `stop()` stops the started steps and cancels the rest.

`motion.definePreset(name, preset)` with a literal preset, or with `createPreset()` and literal arguments, resolves during the build: the definition leaves the module and the calls that name the preset play its effects. A name defined twice keeps the runtime.

On NativeScript, the webpack plugin samples the same steps into curve tables:

<Clip name="compile-native-sequence-ios" caption="A sequence() with built-in and defined presets, a staggered step and an absolute position, built with the webpack plugin, in the iPhone 17 Pro simulator on iOS 27.0. The status line counts the tracks that played from curve tables registered at startup and those sampled in the app." />
<Clip name="compile-native-sequence-android" caption="The same fixture on a Pixel 7 emulator (Android 16, API 36): every track of the sequence plays from a curve table." />

What keeps the core for the runtime: a step that is a function, a step or position only known at runtime, a preset defined in another module, and `timeline()`, whose pause and play control the whole scene.

## Scroll-linked motion {#scroll-linked}

Available since **0.1.0-rc.28**.

<Clip name="compile-web-scroll" caption="The same scrollLinked() calls through the Web runtime (blue) and compiled by the build plugins (orange), recorded in Chromium on macOS with real wheel input: a pixel range, keyframe times, two anchor ranges and a scrolling container." />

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

A `scrollLinked(motion, source, target, keyframes, options)` call from `@rafaelaugusto/jolt/web/scroll` counts as a use the plugin can compile when its keyframes and options are literals. The source, the target and the anchor of an element range stay runtime values. The build composes the keyframes the runtime puts on its scroll timeline, with and without reduced motion, and the compiled call plays them on a `ScrollTimeline` with the same pixel range, the script form of `animation-timeline: scroll()`. An element range plays on the anchor's view timeline instead, the script form of `animation-timeline: view()`: an alignment to the viewport's end becomes an `entry-crossing` offset and one to its start an `exit-crossing` offset, so the default `start end` to `end start` runs from `entry-crossing 0%` to `exit-crossing 100%`. The browser follows layout changes itself, so `refresh()` has nothing to remeasure.

Browsers without scroll or view timelines, Firefox among them, load the runtime in a separate chunk and link the original arguments: the motion is the same, played by the runtime's scheduler. The link reports `execution` like the runtime's, and disposing it keeps the current pose, as the runtime does.

What keeps the runtime: keyframes or options only known at runtime, `execution: 'scheduler'`, alignments to the middle of the viewport, which a view timeline range cannot place for every anchor and viewport size, and scales that reach zero, which the runtime keeps on its scheduler because WebKit's scroll timeline cannot interpolate them. A compiled link does not claim its target: it does not check the target's styles, does not coordinate with runtime motion on the same element, and does not release itself when the target or the anchor leaves the document. Dispose it as you would the runtime's link.

## Static interaction graphs {#compiled-graphs}

Install `@babel/parser@^7.24.0` as a dev dependency. In JS and TS modules, Vite and webpack can pack named `interaction` calls from `@rafaelaugusto/jolt/web/interaction`. On iOS and Android, use webpack with `platform: 'nativescript'` and `@rafaelaugusto/jolt/interaction`. Use a literal document inline or in a preceding module-local `const`, a literal graph name and fixed numeric parameters. The plugins share each distinct program within the module. Keep calling `interaction()` in the app. The executor still handles input, springs, reduced motion, cancellation and disposal.

Imports of documents, mutations, measured parameters, accessibility options that add events, and handles that could escape or call `update()` keep the builder. Missing parser support or `callSites: false` leaves these calls intact. A dynamic call elsewhere can still bring the builder into the same bundle.

In the drag fixture, packing took Web JS from 35.2 to 28.7 KiB gzip and NativeScript JS from 22.9 to 15.2 KiB. Native sequence tables trade about 1 KiB of extra gzip for skipping curve sampling at startup.

<Clip name="compile-graphs-chromium" caption="Chromium on macOS. Drag, settle, retarget and press on the runtime (left) and packed graphs (right)." />
<Clip name="compile-graphs-ios" caption="iOS simulator. The webpack program above and the runtime graph below follow five spring targets set by the app." />
<Clip name="compile-graphs-android" caption="Android 16 emulator. Both paths settle at the same five targets with zero JS events. The test uses programmatic targets." />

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

With `platform: 'nativescript'`, the plugin reads the files in `include` (folders or files relative to the webpack context, default `src` and `app`), finds presets and `animate()` calls with literal arguments, including `v-animate`, `v-motion`, `enter` and `leave` in Vue templates, and samples their curves during the build. The steps of `sequence([...])` and `timeline([...])` with literal animations and options are sampled the same way, without their `at`, and so are presets the app defines with `definePreset(name, preset)` from a literal or from `createPreset()` with literal arguments. A small module that runs before your app registers them. When a track's property, keyframes, curve and starting velocity match a table, it plays the stored keyframes instead of sampling. Anything else samples as before, so the result is the same with or without the plugin. Changing a scanned file rebuilds the tables in watch mode.

On the Web, `new JoltWebpackPlugin()` does what the Vite plugin does. It adds a pre-loader for Vue and Svelte components and for script modules, so it sees them before the loaders that transform JSX or TypeScript. The webpack tests cover `vue-loader` and JSX modules.

Native tables cover opacity, translation, scale and rotation with numeric keyframes. Colors, relative and path motion, layers and motion that starts from the current value are sampled at runtime. Apps that never register tables do not include the lookup.

## Browser support

| Feature                             | Needed for                | Without it                                                                                       |
| ----------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------ |
| `linear()` easing                   | Springs in CSS            | The browser ignores the rule's easing and the motion loses its spring shape.                     |
| Individual transform properties     | Hover and press           | Hover and press feedback does not show.                                                          |
| `animation-composition`             | Entrances with transforms | Entrance transforms replace the element's own transform instead of adding to it.                 |
| `animation-timeline: view()`        | In-view motion            | With `runtimeFallback`, the runtime plays the motion once, in time, when the element scrolls in. |
| `ScrollTimeline` and `ViewTimeline` | Compiled `scrollLinked()` | The runtime loads in a separate chunk and links the same motion.                                 |

The browser tests run on the Playwright builds of Chromium 156, Firefox 157 and WebKit 27.2. All three support `linear()` and `animation-composition`; Firefox 157 has no view timelines, so its in-view test covers the fallback.

## Measured

| Check                                  | Result                                                                                                                                                                                                                                                                        |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing page JavaScript for its motion | 0 bytes in the initial chunks. The in-view fallback loads only where view timelines are missing.                                                                                                                                                                              |
| First entrance frame before hydration  | In one run with JavaScript delayed 2.5 s, the heading moved at 432 ms (Chromium), 268 ms (Firefox) and 140 ms (WebKit); hydration finished at 3,025, 2,750 and 2,528 ms.                                                                                                      |
| Compiled CSS against the runtime       | Under 0.01 px and 0.01% of opacity at every sampled time in all three browsers, with and without reduced motion.                                                                                                                                                              |
| Native startup sampling                | In the startup fixture on the iPhone 17 Pro simulator (iOS 27.0) and on a Pixel 7 emulator (Android 16, API 36), none of the 100 and 400 `fadeInUp` tracks came from sampling, and two table lookups served the whole run. Built with `--env.noCurveTables`, all of them did. |

The same landing page, built with Vite 8 for React 19, Solid 1.9, Svelte 5 and Angular 22 (JIT), with the plugin and without it. Sizes are gzip, measured from the build output:

| Framework | Initial JavaScript, compiled | Initial JavaScript, runtime | Motion CSS added |
| --------- | ---------------------------: | --------------------------: | ---------------: |
| React     |                      67.6 KB |                     81.7 KB |           1.9 KB |
| Solid     |                       6.5 KB |                     20.5 KB |           1.9 KB |
| Svelte    |                      15.3 KB |                     28.8 KB |           1.9 KB |
| Angular   |                     319.9 KB |                    334.8 KB |           1.9 KB |

None of the compiled pages loads Jolt in its initial chunks. Where view timelines are missing, the in-view fallback loads a 10.2 KB chunk. The browser tests check that each heading moves before its JavaScript arrives, and compare the compiled classes with `useAnimate`, `useHover`, `usePress` and `useInView`: entrances, hover, press and in-view motion stay under 0.1 px and 0.001 of opacity and scale apart in Chromium, Firefox and WebKit. The size check measures a React component with four hooks at 1.6 KB gzip compiled, JavaScript and CSS together, and 15.8 KB on the runtime.

Sequences and defined presets: the size check measures a two-step `sequence()` at 2.5 KB gzip compiled and 12.1 KB on the core, and a module that defines two presets and plays them at 2.1 KB and 10.7 KB. In Chromium, Firefox and WebKit, five compiled sequences started each step within 14 ms of the core, both driven by timers on a machine with a load average between 450 and 1,000, and each step's effects stayed within 0.009 px, 0.0002 of scale and 0.0003 of opacity of the core's, with and without reduced motion. In the sequence fixture on the iPhone 17 Pro simulator (iOS 27.0) and a Pixel 7 emulator (Android 16), all 16 tracks played from curve tables and none was sampled in the app. With the tables removed, the app sampled the same 16 tracks, and their keyframe values matched the tables within 1.2e-16.

Scroll-linked motion: the size check measures a module with two links, a pixel range and an anchor range, at 0.9 KB gzip compiled and 18.8 KB through the runtime; the fallback chunk is 18.9 KB. In Chromium, Firefox and WebKit, five compiled links (a pixel range, keyframe times, two anchor ranges and a scrolling container) matched the runtime at 11 scroll positions within 0.00002 px, with no difference in scale or opacity, with and without reduced motion and after disposal. Chromium and WebKit played them on timelines, Firefox through the fallback.

Reproduce with `npm run web:compile:test`, `npm run size:check` and `npx vitest run test/compiler-native.spec.ts test/compiler-frameworks.spec.mjs test/compiler-web.spec.mjs`.
