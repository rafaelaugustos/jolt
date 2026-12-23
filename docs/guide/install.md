# Install

**Jolt 0.1.3 is stable for the Web and NativeScript.** A regular npm install follows `latest`. The `next` tag is for prereleases. To keep this exact version in `package.json`, run

```sh
npm install --save-exact @rafaelaugusto/jolt@0.1.3
```

Upgrading from RC.30? Keep your imports. [See what changed](./release-history#stable-010) and check the [platform limits](./not-there-yet#current-limits).

## Web entries {#experimental-web-candidate}

Use `@rafaelaugusto/jolt/web` for HTML elements. A plain Web app needs only Jolt. For [Vue DOM bindings](./web-vue), use `@rafaelaugusto/jolt/web/vue` and install Vue 3.5 or later in the 3.x line if needed.

```sh
npm install vue@^3.5.0
```

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

// Importing is safe during SSR. Create the context after browser mounting.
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

For native views, import `@rafaelaugusto/jolt` with `@nativescript/core` 8.9 or later. [NativeScript-Vue](./vue) uses `@rafaelaugusto/jolt/vue`. Rebuild the iOS or Android app after installing or upgrading so the binary includes the native helpers.

If you use [external native property adapters](./native-properties), install both packages at the same version before rebuilding.

```sh
npm install --save-exact @rafaelaugusto/jolt@0.1.3 @rafaelaugusto/jolt-native@0.1.3
```

## SwiftUI and NitroUI {#swiftui-nitroui}

For standalone [SwiftUI (Beta)](./swiftui), select `JoltSwiftUI` at `0.1.3` in Swift Package Manager. [NitroUI (Beta)](./nitro) has its own distribution and version.

## Entry points {#entries}

Every entry that `package.json` exports is listed here.

| Import                                           | Runs on                   | Provides and requires                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------ | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@rafaelaugusto/jolt`                            | NativeScript              | The core API; requires `@nativescript/core >=8.9.0`.                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/vue`                        | NativeScript-Vue          | [Directives, composables and transition components](./vue); also requires `nativescript-vue >=3.0.0`.                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/engine`                     | NativeScript              | [`fullEngine`](./install#full-engine): layers, motion paths, the `haptic` option and decorations in `animate()`.                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/gestures`                   | NativeScript              | [Pan, pinch and rotation](./gestures), `gestureRelations` and `scrollHandoff`.                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/interaction`                | NativeScript              | Declarative [interaction graphs](./interaction-graphs) run natively by `interaction`.                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/appkit`                     | macOS AppKit              | [`appKitMotion`](./native-properties#desktop-motion); experimental, loaded through `@nativescript/macos-node-api`.                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/windows`                    | Windows XAML              | [`windowsMotion`](./native-properties#desktop-motion); experimental, loaded through `@nativescript/windows-napi`.                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/native`                     | NativeScript              | [Native property registry and adapters](./native-properties); the compiled adapters come from `@rafaelaugusto/jolt-native`.                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/bottom-sheet`               | NativeScript              | [`bottomSheet`](./bottom-sheet).                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/reorder`                    | NativeScript              | [`reorder`](./reorder) and its list adapters.                                                                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/shared-layout`              | NativeScript              | [`sharedLayout`](./shared-layout).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/testing`                    | NativeScript, tests       | [Interaction traces and replay](./interaction-replay).                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/testing/native`             | NativeScript, tests       | [Controlled driver and native replay adapters](./interaction-replay).                                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/inspector`                  | NativeScript, development | [`createMotionInspector`](./motion-inspector).                                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/shared-navigation`          | NativeScript              | [`sharedNavigation`](./shared-navigation), [`sharedNavigationEntry`](./shared-gestures) and [`resolveListTarget`](./return-targets).                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/interactive-navigation`     | NativeScript              | [`interactiveNavigation`](./interactive-navigation), the iOS edge swipe, and `interactiveModal`.                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/predictive-back`            | NativeScript, Android 14+ | [`predictiveBack`](./predictive-back).                                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/sensors`                    | NativeScript              | [`sensor`](./device-sensors).                                                                                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/physics`                    | NativeScript              | [`physicsWorld`](./circle-physics).                                                                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/shapes`                     | NativeScript              | [`shape` and `drawBatch`](./shapes).                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/rig`                        | NativeScript              | [`rig2d`](./native-composition).                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/blur`                       | NativeScript              | [`blur`](./blur).                                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/glass`                      | NativeScript, iOS 26      | [`GlassContainer` and `GlassView`](./glass).                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web`                        | Browser DOM               | [Imperative runtime](./web-runtime); no NativeScript, Vue or React installation required.                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/blur`                   | Browser DOM               | [`blur`](./web-surfaces)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/bottom-sheet`           | Browser DOM               | [`bottomSheet`](./web-platforms)                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/diagnostics`            | Browser DOM               | [`diagnostics`](./web-interactions), [`inspect`](./web-interactions#inspect)                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/effects`                | Browser DOM               | [`conceal`](./web-effects), [`confetti`](./web-effects), [`gradient`](./web-effects), [`gradientText`](./web-effects), [`imageEffect`](./web-effects), [`liquid`](./web-effects), [`loader`](./web-effects), [`particles`](./web-effects), [`reveal`](./web-effects), [`shimmer`](./web-effects), [`symbolEffect`](./web-effects) |
| `@rafaelaugusto/jolt/web/engine`                 | Browser DOM               | [`fullEngine`](./web-runtime#full-engine)                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/gesture-sheet`          | Browser DOM               | [`bottomSheet`](./web-native-scrolling#entries) on pointer gestures only                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/value-drag`             | Browser DOM               | [`dragValue`](./web-gestures#drag)                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/gestures`               | Browser DOM               | [`drag`](./web-gestures), [`dropZones`](./web-gestures), [`gestures`](./web-gestures), [`pointerFollow`](./web-gestures)                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/interaction`            | Browser DOM               | Declarative [interaction graphs](./interaction-graphs#web) run by `interaction` in the runtime.                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/web/glass`                  | Browser DOM               | [`glass`](./web-parity)                                                                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/haptics`                | Browser DOM               | [`haptic`](./web-parity)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/interactive-navigation` | Browser DOM               | [`interactiveModal`](./web-platforms), [`interactiveNavigation`](./web-platforms)                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/keyboard`               | Browser DOM               | [`followKeyboard`](./web-platforms), [`onKeyboard`](./web-platforms)                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/layout`                 | Browser DOM               | [`animateLayout`](./web-visual), [`animateSize`](./web-visual)                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/web/lists`                  | Browser DOM               | [`animateItems`](./web-collections), [`listChanges`](./web-collections)                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/physics`                | Browser DOM               | [`decay`](./web-orchestration), [`physicsWorld`](./web-orchestration)                                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/press`                  | Browser DOM               | [`press`](./web-press)                                                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/web/property`               | Browser DOM               | [`property`](./portable-foundations), [`propertyGroup`](./portable-foundations), [`renderActivity`](./portable-foundations)                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/reorder`                | Browser DOM               | [`reorder`](./web-gestures)                                                                                                                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/rig`                    | Browser DOM               | [`rig2d`](./portable-composition)                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/scroll`                 | Browser DOM               | [`scrollHeader`](./web-support), [`scrollLinked`](./web-support), [`scrollValue`](./web-support), [`viewportEnter`](./web-support)                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/scroll-sheet`           | Browser DOM               | [`bottomSheet`](./web-native-scrolling#entries) on native scrolling only, without the Web engine                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/scroll-snap`            | Browser DOM               | [`carousel`](./web-native-scrolling#carousel), [`swipeToDismiss`](./web-native-scrolling#swipe)                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/web/sensors`                | Browser DOM               | [`sensor`](./web-parity)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/shapes`                 | Browser DOM               | [`drawBatch`](./portable-foundations), [`shape`](./portable-foundations)                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/shared-layout`          | Browser DOM               | [`sharedLayout`](./web-interactions)                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/shared-navigation`      | Browser DOM               | [`sharedNavigation`](./web-platforms), [`sharedNavigationEntry`](./web-platforms)                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/states`                 | Browser DOM               | [`motionBehaviors`](./portable-composition), [`motionStates`](./portable-composition)                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/stroke`                 | Browser DOM               | [`drawPath`](./web-orchestration)                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/text`                   | Browser DOM               | [`animateText`](./web-effects), [`rollTo`](./web-effects)                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/timeline`               | Browser DOM               | [`seekableTimeline`](./web-visual), [`timeline`](./web-orchestration#groups), [`withTimelineCues`](./web-visual)                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/values`                 | Browser DOM               | [`bind`](./web-dynamic), [`motionValue`](./web-dynamic), [`playbackProgress`](./web-dynamic), [`springValue`](./web-dynamic)                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/zoom`                   | Browser DOM               | [`zoomable`](./web-parity)                                                                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web/vue`                    | Vue 3 DOM                 | [Vue Web motion](./web-vue); requires `vue ^3.5.0`.                                                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/react`                      | React NativeScript        | [`useAnimate` and `usePress`](./frameworks); requires `react`.                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/svelte`                     | Svelte Native             | [`animate` and `press` actions](./frameworks); requires `svelte`.                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/solid`                      | Solid with DOMiNATIVE     | [`animate` and `press` directives](./frameworks); requires `solid-js`.                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/angular`                    | NativeScript Angular      | [Animate, press and presence directives](./frameworks); requires `@angular/core ^22.2.4`.                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/audio`                      | NativeScript              | [`audioCue`](./interaction-depth).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/scene`                      | Web, NativeScript, Node   | Sample a whole motion document at any instant: [`createScene`](./sampled-scenes).                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/scene/stage`                | Web, NativeScript, Node   | Direct a sampled scene with followers, spatial rules, a camera and audio: [`stageScene`](./directed-scenes).                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/scene/record`               | Web, NativeScript, Node   | Turn captured values into an editable motion document: [`createRecorder`](./motion-recording).                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/web/audio`                  | Browser DOM               | [`audioCue`](./interaction-depth).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/record`                 | Browser DOM               | Record what DOM elements do: [`recordElements`](./motion-recording#web).                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/vite`                       | Build (Node)              | [`jolt`](./compile) Vite plugin: `v-motion` to CSS, static `animate()` calls without the runtime.                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/webpack`                    | Build (Node)              | [`JoltWebpackPlugin`](./compile) for the Web and NativeScript.                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/compiler`                   | Build (Node)              | [Compiler functions](./compile) the plugins use, such as `planWebMotion` and `nativeCurveTables`.                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/compiled`                   | NativeScript              | [`registerCurveTables`](./compile), called by the module the webpack plugin generates.                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/web/compiled`               | Browser DOM               | [`play`, `compiledRuntime` and `inViewFallback`](./compile), imported by compiled code.                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/inspector`              | Browser, development      | [`createMotionInspector`](./portable-tools).                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/testing`                | Browser, tests            | [Traces and replay](./portable-tools).                                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/web/react`                  | React DOM                 | [Hooks](./web-frameworks); requires `react`.                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/angular`                | Angular                   | [Directives](./web-frameworks); requires `@angular/core ^22.2.4`.                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/svelte`                 | Svelte                    | [Actions](./web-frameworks); requires `svelte`.                                                                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/web/solid`                  | Solid                     | [Directives](./web-frameworks); requires `solid-js`.                                                                                                                                                                                                                                                                              |

Peer ranges and the tested framework pairs are in [framework version compatibility](#framework-versions).

NativeScript and NativeScript-Vue are optional peers at the package level so the Web consumer does not install them. They remain required when using their respective native entries. Missing peers produce resolver errors naming `@nativescript/core` or `nativescript-vue`; install the named dependency in the native app. A Web app must import `/web`, including during SSR. The root and `/vue` do not automatically switch platforms.

The desktop entries have no peer dependency. `appKitMotion(view, options?)` uses the AppKit and QuartzCore globals of the host, and `windowsMotion(element, Windows, options?)` takes the `Windows` namespace as an argument; the tested runtimes are `@nativescript/macos-node-api 0.5.0-beta.0` and `@nativescript/windows-napi 1.0.0-beta.20`. Both default to `timeScale: 1`, `reducedMotion: 'user'` and `origin: 'center'`; the [API reference](./api#desktop-entries) lists the transition defaults.

The Web API exposes a document-owned runtime with finite playback, continuous motion, scroll and types, without driver registration, internal diagnostics or portable component references. `/core` and deep implementation paths are not exported; every importable entry is in the [table above](#entries). DOM typings are required for the browser API; its reachable declarations do not require native globals. Coordinates use CSS pixels, rotation uses degrees, and scale uses factors. See [finite Web playback](./web-runtime) for capabilities, cleanup and CSS ownership limits.

The [packed consumer checks](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/package-consumers.md) cover Vite development/production, SSR, NodeNext/Bundler types and the existing native entries. The optional Vue Web entry has its own packed consumer, covering declarations, direct/Vite SSR, real enter/leave and press in development and production.

## Core and full engine {#full-engine}

`animate()`, `set()`, `stop()`, presets, springs, sequences and timelines from `@rafaelaugusto/jolt` run on the core: translation, scale, rotation, opacity and colors. [Layers](./layers), [motion paths](./paths), the [`haptic` option](./haptics) and [corners, borders and shadows](./decorations) run on the full engine. Call `fullEngine()` once, before the first animation that uses them:

```ts
import { fullEngine } from '@rafaelaugusto/jolt/engine'

fullEngine()
animate(card, { borderRadius: 24 }, { haptic: 'light' })
```

Without it, those options throw an error that names `fullEngine()`, before anything already playing is interrupted. `haptic()` on request, `press()` and the other entries work without it; a layer, a decoration or the `haptic` option passed to `press()`, and a motion value bound to a decoration, still need it.

One `animate()` call bundles to 18.5 KB gzip on iOS and 17.2 KB on Android, down from 30.2 KB, and the full engine adds about 9 KB. NativeScript bundlers define `__ANDROID__`, which leaves the other platform's driver out of the build. A bundler that doesn't define it keeps both drivers: 21.6 KB.

`press()`, motion values and scroll-linked motion run without the full engine too. The size fixtures in `benchmarks/size/fixtures` measure each usage with `npm run size:check`, in KB gzip for iOS, Android and a build that keeps both drivers. The framework adapters used to reach code for every feature through their private motion scopes, and the value module through a type check, so a component with one press paid for all of it:

| Usage                                       | Fixture                | Now                | Before             |
| ------------------------------------------- | ---------------------- | ------------------ | ------------------ |
| `press(button, { scale: 0.96 })`            | `native-press`         | 20.4 / 19.4 / 23.9 | 20.4 / 19.4 / 23.8 |
| `motionValue`, `springValue` and `bind`     | `native-values`        | 28.9 / 27.9 / 32.3 | 28.8 / 27.9 / 32.2 |
| One `scrollLinked` progress bar             | `native-scroll`        | 33.5 / 32.6 / 37.0 | 33.5 / 32.6 / 36.9 |
| `v-press` from `@rafaelaugusto/jolt/vue`    | `native-vue-press`     | 24.2               | 59.1               |
| `useMotionValue` and `useBinding`           | `native-vue-values`    | 32.6               | 61.7               |
| `useScrollValue` and `useBinding`           | `native-vue-scroll`    | 33.5               | 62.8               |
| `usePress` from `@rafaelaugusto/jolt/react` | `native-react-press`   | 25.0               | 58.5               |
| The Svelte `press` action                   | `native-svelte-press`  | 24.9               | 58.3               |
| The Solid `press` directive                 | `native-solid-press`   | 25.0               | 58.5               |
| `JoltPressDirective`                        | `native-angular-press` | 25.9               | 59.3               |

### Upgrading {#upgrading}

Apps that use layers, `path`, the `haptic` option or decoration properties add the two lines above to their startup, for example `app.ts`. Nothing else changes.

## ProMotion on iOS

On iOS 15 and later, Jolt requests up to 120 Hz for its native animations, capped by the view's screen. To allow rates above 60 Hz on an iPhone, add this inside the root `<dict>` of `App_Resources/iOS/Info.plist` and rebuild the app:

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

This is a preference, not a fixed frame rate. iOS can choose a lower rate for power, thermal, or accessibility reasons. Older iOS versions keep the existing behavior, and 60 Hz screens receive a 60 Hz preference. See [Apple's ProMotion guide](https://developer.apple.com/documentation/quartzcore/optimizing-iphone-and-ipad-apps-to-support-promotion-displays).

Curve samples and display frames are separate: Core Animation interpolates between Jolt's samples at the display's chosen rate. More samples are not required simply to render at 120 Hz.

Slow loops and fades don't need the top rate. [`configure({ frameRate: 'motion' })`](./configure#frame-rate) lets each animation ask for 60 or 30 Hz when its motion allows.

## First animation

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

## The demo app

The repository ships a NativeScript-Vue app in [`demo/`](https://github.com/rafaelaugustos/jolt/tree/main/demo) with every preset, the three springs on a ball you can interrupt, stagger, press effects, loops and a sequence on launch.

With the [NativeScript CLI](https://docs.nativescript.org/setup/) installed:

```sh
npm install
npm run dev        # builds Jolt in watch mode

cd demo
npm install
ns run ios         # or: ns run android
```

## Framework version compatibility {#framework-versions}

The optional peers allow Solid `^1.9.18 || ^2.0.0` and Svelte `^4.2.20 || ^5.0.0`. Choose a binding using the tested combinations below.

| Consumer                             | Tested combination                                                                                                 | Supported entry                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Solid Native 2, imperative API       | Solid 2.0.0, community renderer 2.0.1, DOMiNATIVE 0.1.3, universal/compiler 2.0.0, NativeScript 9.1.3; Node 22.12+ | `@rafaelaugusto/jolt` and native subentries; the component owns disposal                          |
| Stable Svelte Native, imperative API | Svelte 4.2.20, community renderer 1.0.32, NativeScript 8.9.9                                                       | `@rafaelaugusto/jolt` and native subentries                                                       |
| Svelte 4 without the renderer        | Svelte 4.2.20 and NativeScript 9.1.3                                                                               | Normal imperative package installation also passes                                                |
| Native framework bindings            | Solid 1.9.18; Svelte 4.2.20                                                                                        | `/solid` retains the Solid 1 lifecycle; `/svelte` retains its native actions                      |
| Web framework bindings               | Solid 1.9.18; Svelte 5.57.3                                                                                        | `/web/solid` and `/web/svelte`; the broader package peer range does not expand this tested matrix |

Solid 2 changes the effect contract. `/solid` and `/web/solid` reject its runtime before creating binding resources, with guidance to use the imperative native or Web API. This installation fix does not port the Solid bindings. Stable Svelte Native 1.0.32 itself pins Core 8.9.9; its compatibility with Core 9 is a renderer concern, independent of Jolt's peers.

Clean packed fixtures use normal npm resolution, type-check the imperative imports and build iOS/Android production bundles without pulling in unused Jolt framework bindings. They do not establish runtime acceptance for the newer renderers. Existing native binding recordings keep their original version/platform labels. See the [package acceptance report](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/native-peers.md).
