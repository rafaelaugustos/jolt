# Finite Web runtime

RC.15 (Beta): see [combined values, native scroll, layout exits and keyed lists](./values-scroll-lists) for the additions and platform limits.

Web equivalent: see [Web particles, surfaces and images](./web-surfaces). Available since RC.10.

**Web support since RC.10:** these effects are also available through runtime/scoped methods in [`/web`](./web-effects). These APIs are included in RC.10.

Available since RC.9: [gestures, image zoom, coordinated scroll, refresh and reorder](./web-gestures).

Since RC.8: [Vue/Nuxt attachment, keyed item entrances and horizontal LTR/RTL scroll](./web-collections).

**Also in RC.7:** [resource scopes, pointer/viewport helpers and continuous Vue setup](./web-lifecycle), plus [overlay geometry, shared elements, complete recipes and diagnostics](./web-interactions). Mavis adoption remains separate.

**Since RC.7:** [colors, borders, continuous paint, real size, FLIP and seekable scenes](./web-visual) extend this runtime. Full parity is tracked in [#236](https://github.com/rafaelaugustos/jolt/issues/236).

Since **0.1.0-rc.5**, the `@rafaelaugusto/jolt/web` entry uses Jolt’s portable compiler and WAAPI directly on HTML elements, independently of Vue, React or NativeScript. See [installation](./install#experimental-web-candidate). Mavis completed its initial press/reveal migration and shared application example; adoption of newer Web capabilities continues [in Mavis](https://github.com/getcortexlabs/mavis-ui/issues/191).

RC.6 includes [continuous Web motion](./web-dynamic), with values, followers and drag/snap, plus [numeric mappings, geometry refresh and vertical scroll](./web-support).

Pointer and keyboard input are now covered by [Web press feedback](./web-press); the recording below remains the finite-runtime reference.

<Clip name="web-runtime-chromium" :width="720" caption="Chromium 156 on macOS arm64, real browser playback and clicks at real-time speed: movement with opacity, partial interruption, application scale plus a press contribution, reverse repeat, pause, seek, resume and reduced motion. Buttons exercise the contribution; full pointer/keyboard press recognition is separate work (#283)." />

## Supported motion {#supported-motion}

`x` and `y` use CSS pixels, `rotate` uses degrees, `scaleX`/`scaleY` use factors and `opacity` is clamped to 0–1. `scale` expands to both axes; an explicit axis overrides the shorthand. The core also animates `color`, `backgroundColor`, border colors and widths, and corner radii. Fixed-target springs, tweens, keyframes with `times` and per-segment `ease`, built-in/custom presets, per-property transitions, delay, stagger and repeats play on the core, from the portable motion description of each call. The native numeric recipes are shared without importing the native runtime.

A runtime belongs to one document. Configuration, presets, ownership tokens, effects and cleanup belong to that context. Two contexts cannot simultaneously claim the same element. Importing the Web entry is safe without a DOM; creating a runtime requires a live document with WAAPI. There is no global driver installation.

```ts
// Published Web entry.
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'

const motion = createWebRuntime(document)
// Layers run on the full engine.
fullEngine(motion)
motion.set(card, { scale: 1.1 })
const move = motion.animate(card, { x: 240, opacity: 1 }, 'snappy')
motion.animate(card, { scale: 0.96 }, { layer: 'press', duration: 120 })
// Visual scale is 1.056. Releasing only press preserves the application scale.
motion.animate(card, { scale: 1 }, { layer: 'press', duration: 120 })
move.pause()
move.progress = 0.5
move.play()
const completed = await move.finished
motion.release(card)
motion.dispose()
```

## Core and feature entries {#feature-entries}

`createWebRuntime()` returns the core: `animate`, `set`, `stop`, `scope`, `configure`, `definePreset`, `release`, `dispose`, `refresh`, `observeGeometry`, `reducedMotion` and `onReducedMotion`. The same entry exports `sequence(motion, steps)`. The core turns each call into a portable motion description and plays it with WAAPI and `linear()` easings, with no frame loop. One `animate()` call bundles to 10.8 KiB gzip, down from 30.8 KiB on the full engine and 134 KiB when the runtime carried every capability. Every other capability is a function in its own entry, listed in the [API reference](./api#entries), and takes the runtime or a scope as its first argument. Each function also sits in its own module, so a code-split page that calls only `scrollLinked` doesn't load `drag` or the other gesture functions, even when another page uses them. A scope owns what it creates, as before.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { press } from '@rafaelaugusto/jolt/web/press'
import { bind, motionValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
motion.animate(card, { opacity: [0, 1], y: [12, 0] }, 'smooth')
press(motion, button, { scale: 0.96 })
motion.scope((scope) => {
  const x = motionValue(scope, 0)
  bind(scope, card, { x })
})
```

Press feedback, motion values, bindings and scroll-linked motion also run on the core: `press`, `motionValue`, `springValue`, `bind`, `scrollValue`, `scrollLinked` and `animate()` on a motion value don't bring in the full engine. Bindings write through the same player, and a scroll-linked binding plays on a CSS scroll timeline where the browser supports one. The fixtures under `benchmarks/size/fixtures` compare production JavaScript in KiB gzip, including the runtime. Run `npm run size:check` to measure the current checkout.

| Usage                                                   | Fixture                |    0.1.0 |    RC.30 |
| ------------------------------------------------------- | ---------------------- | -------: | -------: |
| One `animate()` call                                    | `web-animate`          | 10.8 KiB | 10.1 KiB |
| `press(motion, button, { scale: 0.96 })`                | `web-press`            | 13.8 KiB | 13.3 KiB |
| `motionValue`, `springValue` and `bind`                 | `web-values`           | 20.6 KiB | 20.4 KiB |
| One `scrollLinked` progress bar                         | `web-scroll`           | 19.5 KiB | 18.8 KiB |
| A code-split page with one `scrollLinked` bar           | `scroll-linked` chunk  | 25.6 KiB | 25.0 KiB |
| Press, values and scroll through `usePress`/`useMotion` | `web-react-features`   | 29.0 KiB | 28.5 KiB |
| The same through `useWebMotion().use()`                 | `web-vue-features`     | 29.5 KiB | 28.9 KiB |
| The same through the Svelte actions                     | `web-svelte-features`  | 28.9 KiB | 28.4 KiB |
| The same through the Solid directives                   | `web-solid-features`   | 29.0 KiB | 28.5 KiB |
| The same through `joltPress` and `joltMotion`           | `web-angular-features` | 31.2 KiB | 30.7 KiB |

A single dynamic animation costs 643 more gzip bytes than in RC.30. The core now observes removal, preserves external inline styles during cleanup and carries partial cancellation across engine attachment. For eligible static calls, [compile at build time](./compile).

### The full engine {#full-engine}

The named `gestures` and `haptic` functions now run on the core alongside `press`, values and scroll links. `drag`, `timeline`, `scrollHeader`, `playbackProgress` and layout still load the full engine. Elements already moving carry on from their current values: springs keep their velocity, tweens ease out over their remaining time, loops start a new cycle and pending delays keep what is left. Handles, presets, scopes and geometry observers carry over, so code written against the core keeps working. Press feedback, bindings and scroll links move to the engine with their elements. Motion values keep playing on the core until the engine installs its value playback, with `fullEngine()` or a feature that animates values itself, and then continue there with their velocity.

The engine also plays what the core leaves out: [layers](./layers), motion paths and path morphing, gravity, shadows, elliptical corner radii, `repeatDelay` and haptics on elements, and gravity, `repeatDelay`, `easeTrack`, `acceleration` and `restitution` on motion values. On the core these options throw an error that names `fullEngine()`, also after `press()`, values or scroll links, which don't bring the engine in. Bring the engine in yourself when no other entry does:

```ts
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'

fullEngine(motion)
motion.animate(card, { scale: 0.96 }, { layer: 'press', duration: 120 })
```

A page that uses an entry that needs the engine ships both: the core adds about 7 KB gzip to the engine. `fullEngine()` also installs value playback, so `@rafaelaugusto/jolt/web/engine` bundles to 33.1 KB, up from 31.6 KB.

### Upgrading {#upgrading}

Move each method call to its function: `motion.reorder(list, options)` becomes `reorder(motion, list, options)`, and `scope.drag(card)` becomes `drag(scope, card)`. Framework adapters keep `animate`, `press` and their directives. The Vue `useWebMotion()` helper drops `press`, `animateSize` and `animateLayout`; pass `motion.scope()` to the functions instead: `press(motion.scope(), el, { scale: 0.96 })`.

`motion.sequence(steps)` becomes `sequence(motion, steps)` from `@rafaelaugusto/jolt/web`, and `motion.timeline(steps)` becomes `timeline(motion, steps)` from `@rafaelaugusto/jolt/web/timeline`; pass a scope the same way. Calls that use layers, motion paths, gravity, shadows or `repeatDelay` need `fullEngine(motion)` first, unless an entry that needs the engine already brought it in. `press()`, values and scroll links no longer do: a page that relied on them for layers or paths calls `fullEngine(motion)`.

Production builds also drop the validation messages and throw a short [error code](./errors) when the bundler defines `process.env.NODE_ENV` as `"production"`.

## Controls, composition and cleanup {#controls-and-cleanup}

Each call owns its logical channels and one source clock. Translation/rotation contributions add; scale/opacity contributions multiply. One composed visual effect per surface plays the result. Replacing `x` preserves other channels and private contributions. The old handle cannot reclaim replacements, including when it seeks or completes later. A failed preparation or keyframe-budget check leaves existing playback intact.

`progress` covers the entire finite timeline, including delays and repeats. A paused seek to `1` stays paused and can seek backward; playback completes when resumed. `stop()` holds the current sampled values and resolves `finished` to `false`. Natural completion retains final values and resolves to `true`; partial replacement makes the old call resolve to `false` when its remaining channels finish. Terminal handles stay terminal. Effects and source clocks are removed at completion; retained final values remain until `release()` restores the original inline styles. External inline changes are preserved during release.

Both the core and the engine observe DOM removals, including targets in shadow roots. Removed targets are released without waiting for another call. Framework adapters must still release surfaces when their lifecycle ends. `dispose()` also removes observers, preference listeners and pending frames. On the engine, an unresolved document timeline holds the pose until activation and `ready` resolves on activation or disposal; on the core, `ready` is already resolved. Normal finite playback has no library frame loop or JavaScript style writes per frame.

## Timing and reduced motion {#timing-and-reduced-motion}

Interruption projects the resolved source start time onto the document's performance clock at the command, then uses that same timestamp for composition and new playback. Position and velocity come from the source model. Paused or pending motion transfers zero velocity. This avoids using a stale rendering tick during a long input task. Browser presentation and numerical curve accuracy are tested separately, including a 2,000 px/s interruption after a busy JavaScript task in WebKit.

`reducedMotion: 'user'` follows the live browser preference. Enabling reduction finishes active transform channels at their final values; opacity continues. Disabling it allows future motion without replaying finished channels. `'always'` and `'never'` override the preference per context. `timeScale` affects future tracks. Loop/reverse repeats support 0–1,000 repetitions, and `animate()` also takes `repeat: Infinity` ([endless repeats](#endless-repeats)). The default prepared-keyframe budget is 6,001 per track/composed surface, configurable from 2 to 60,001; exceeding it rejects the transaction. This budget applies on the engine; the core samples at most 600 keyframes per effect.

## Endless repeats {#endless-repeats}

`runtime.animate()` and a scope's `animate()` accept `repeat: Infinity`, with `repeatType`, and with `repeatDelay` on the [full engine](#full-engine). Custom presets and a numeric `motionValue()` take it too.

```ts
const pulse = motion.animate(
  badge,
  { scale: [1, 1.12], opacity: [1, 0.7] },
  { duration: 800, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
)
pulse.pause() // holds the phase
pulse.play() // continues from it
pulse.stop() // ends the loop; finished resolves to false
```

<Clip name="web-endless-repeat-chromium" caption="Chromium on macOS, real browser playback: a reversing pulse, a reversing float and a looping marquee. Pause holds every loop, Play continues from the held phase and Stop restores the original styles." />

The loop runs until `stop()`, a takeover of its channels by another animation, `release()` or disposal. None of them leaves an effect, a timer or an inline style of the loop behind: `stop()` holds the sampled values like any other playback and `release()` restores the original inline styles. As on native, `duration` is `Infinity`, reading or setting `progress` throws a `RangeError`, and `finished` stays pending while the loop runs.

The browser plays the loop. On the core, a loop whose channels share one timing becomes one effect with endless iterations; other loops are sampled in two-second windows, renewed as each one ends. The engine prepares whole cycles ahead of the clock, up to 30 seconds or about 256 keyframes and never fewer than two cycles, and renews them with one timer before they run out. Either way there is no frame loop and no style write per frame. On the engine those cycles count against the prepared-keyframe budget, a loop without room for two cycles is rejected, and while the document is hidden the effect is held at the pose of that moment with no timer scheduled. When the document is visible again the loop continues at the phase its clock reached in the meantime. A suspended scope holds its loops at their phase until `resume()`.

Under reduced motion, transforms rest at their first keyframe and `finished` resolves to `true`. Opacity keeps looping, as on native. Turning the preference on during a loop settles its transform channels the same way.

`sequence()`, `timeline()`, `press()` and `viewportEnter()` stay finite and reject `repeat: Infinity`. The browser suite covers transforms, opacity, a color and a numeric value in Chromium, Firefox and WebKit on macOS. It does not measure battery use or compositor behaviour over hours of playback.

## Surface policy and limits {#surface-policy-and-limits}

The runtime owns `transform` and `opacity` on a mounted, transformable HTML box. Transform order is `static 2D baseline × translate × rotate × scale`; the original `transform-origin` stays in effect. Individual CSS transforms, 3D baselines, existing animations/transitions and inline `!important` motion styles are unsupported. Release and recreate before external CSS changes; arbitrary stylesheet/CSS-variable mutations are not monitored. Use a dedicated inner surface when other code owns the outer element's styles.

Supported size and 2D pivot changes can preserve this ownership using the RC.6 [geometry refresh API](./web-support#geometry); other external-style changes retain the release/recreate rule.

This guide covers finite playback and endless repeats. See [continuous motion](./web-dynamic) for values, springs and drag/snap, and [Web support](./web-support) for mappings, geometry and vertical scroll. Pan/pinch/rotation, image zoom, scroll coordination, headers/refresh and interactive reorder are documented in [Web gestures and scroll](./web-gestures). Native-only properties and other framework adapters remain outside this guide. It does not establish a stable portable-reference API or complete Mavis integration. WAAPI playback alone does not establish compositor acceleration or an FPS guarantee.

## Native reference and validation {#native-reference-and-validation}

Native playback behavior is unchanged. These reviewed English native recordings illustrate composition; they do not show the Web fixture or a shared Mavis screen running natively.

<Clip name="layers-ios" caption="iOS simulator, existing native Layers demo: movement and feedback layers coexist. Preserved native reference, not a physical-device recording or the new Web runtime." />

<Clip name="layers-android" caption="Android emulator, existing native Layers demo: movement and feedback layers coexist. Preserved native reference, not a physical-device recording or the new Web runtime." />

Using Node 22, run `npm run web:runtime:typecheck`, `npm run web:runtime:test` and `npm run web:runtime` after installing dependencies and Playwright's Chromium/Firefox/WebKit. The fixture opens at `http://127.0.0.1:4282`; stop it before running tests. The [evidence report](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/web-runtime.md) describes clock tests, shared native baselines, rollback, cleanup and reproducible recording commands.

The optional [Vue DOM adapter](./web-vue) now supplies declared refs and enter/leave lifecycle.
