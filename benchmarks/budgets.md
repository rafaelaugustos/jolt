# Size and native cost budgets

Two checks keep the weight of the package and the work handed to native code from growing unnoticed. They give every step of the [performance roadmap](https://github.com/rafaelaugustos/jolt/issues/628) a baseline to measure against.

## Package size

`npm run size:check` bundles every entry in `package.json` exports and every usage fixture in [`size/fixtures`](./size/fixtures) from the built `dist/`, the way an app bundler would: esbuild, minified ESM, ES2022, `process.env.NODE_ENV` set to `production`, and framework or NativeScript peers left external. It reports minified, gzip (level 9) and Brotli (quality 11) bytes. CI fails when an entry or fixture is over its gzip budget in [`budgets/size.json`](./budgets/size.json), has no budget, or has a budget but no longer exists.

An entry is measured with all of its exports kept. A fixture is the import a typical app writes for one use: a single `animate()` call, a preset with stagger, a press, a sheet, the Vue composable. Fixtures show what tree shaking leaves; entries show the ceiling.

The app in [`size/split`](./size/split) is built with esbuild code splitting: the main chunk animates with the core, and two pages load `scrollLinked` and `drag` with dynamic imports. Each chunk is measured with the chunks it imports statically, which is what a browser downloads before that page runs, and has a budget in the `chunks` group. The check also fails when the `scrollLinked` chunk statically loads drag's modules, which means feature code reached a chunk that both pages share.

When growth is intended, run `npm run size:update` and commit the new budgets with the change. It rounds each measurement up to the next 100 bytes. The check suggests the same command when something is more than 1 KB under its budget, so savings become the new limit.

## Native cost per call

`test/native-cost-ios.spec.ts` and `test/native-cost-android.spec.ts` run `animate(rows, 'fadeInUp', { stagger: 30 })` on 50 and 200 rows through the real iOS and Android drivers with recording fakes in place of the platform classes. They count what crosses into native code:

- iOS: `CAKeyframeAnimation` instances, `NSArray`s built and their entries, distinct arrays, layer submissions and transactions;
- Android: `KeyframeFactory.createCompact` calls, arrays and their entries, distinct arrays.

The counts are deterministic, so `npm test` fails when any of them grows past [`budgets/native-ios.json`](./budgets/native-ios.json) or [`budgets/native-android.json`](./budgets/native-android.json). After an intended change, run `npm run cost:update` and commit the result. These are inputs to the bridge, not timings: time on a device is measured separately below.

## Baseline

Measured on main `d04a3741` (0.1.0-rc.22) with esbuild 0.28.2.

| Usage                                    |       Minified |     gzip |         Brotli |
| ---------------------------------------- | -------------: | -------: | -------------: |
| Web, one `animate()` call                |       403.5 KB | 133.7 KB |       111.5 KB |
| Web, preset with stagger, press or sheet | 403.5–403.6 KB | 133.7 KB | 111.5–111.7 KB |
| Web, `useWebMotion` from `/web/vue`      |       409.3 KB | 135.8 KB |       113.1 KB |
| NativeScript, one `animate()` call       |       115.0 KB |  38.9 KB |        33.9 KB |
| NativeScript, `press`                    |       118.8 KB |  40.2 KB |        35.0 KB |
| NativeScript, `bottomSheet`              |       132.2 KB |  43.4 KB |        38.4 KB |
| Entry `@rafaelaugusto/jolt`              |       345.3 KB | 111.7 KB |        94.5 KB |
| Entry `@rafaelaugusto/jolt/web`          |       410.7 KB | 136.5 KB |       113.8 KB |

Every Web fixture costs the same because `createWebRuntime()` returns one object whose class imports every feature module. The full list of entries is printed by `npm run size:check`.

[#631](https://github.com/rafaelaugustos/jolt/issues/631) split the Web runtime into a core and one entry per feature, moved motion values out of the native `animate()` path, and keeps validation messages in development builds only. Measured on this branch with the same setup:

| Usage                                       | Minified |    gzip |  Brotli |
| ------------------------------------------- | -------: | ------: | ------: |
| Web, one `animate()` call                   |  89.8 KB | 30.8 KB | 27.8 KB |
| Web, `useWebMotion` from `/web/vue`         |  94.5 KB | 32.4 KB | 29.3 KB |
| Web, `press` from `/web/press`              |  97.4 KB | 33.4 KB | 30.0 KB |
| Web, `bottomSheet` from `/web/bottom-sheet` | 133.7 KB | 45.5 KB | 40.2 KB |
| NativeScript, one `animate()` call          |  86.1 KB | 30.2 KB | 26.7 KB |

The issue's target was 10 KB gzip for one Web `animate()` call. The spike stopped at 30.8 KB: what remains is the finite runtime itself (springs, interruption with velocity, stagger, sequences, ownership, colors, paths and the composed surface), and reaching 10 KB would need a smaller runtime, not a smaller entry graph. The budget is the measured size, so it can only shrink from here. `test/web-entries.spec.mjs` fails when the core bundles a feature module or an entry pulls in another entry.

The Web core then replaced the engine behind `createWebRuntime()`. It interprets each call's portable motion description ([#630](https://github.com/rafaelaugustos/jolt/issues/630)) with WAAPI, and the first feature entry a page uses brings in the full engine. Same setup:

| Usage                                       | Minified |    gzip |  Brotli |
| ------------------------------------------- | -------: | ------: | ------: |
| Web, one `animate()` call                   |  25.1 KB |  9.8 KB |  9.0 KB |
| Web, `sequence()` with two presets          |  30.3 KB | 11.8 KB | 10.8 KB |
| Web, `useAnimate` from `/web/react`         |  28.1 KB | 11.0 KB | 10.1 KB |
| Web, `useWebMotion` from `/web/vue`         |  29.8 KB | 11.5 KB | 10.5 KB |
| Web, `press` from `/web/press`              | 115.3 KB | 40.2 KB | 35.5 KB |
| Web, `bottomSheet` from `/web/bottom-sheet` | 151.7 KB | 52.1 KB | 45.7 KB |

A page that only animates, sequences or uses a framework binding's `animate` ships the core alone. A page that uses a feature entry ships the core and the engine, about 6.7 KB gzip more than before. Entry budgets now include the engine, which an entry brings in on its own. `test/web-entries.spec.mjs` fails when the core bundles the engine.

The NativeScript entry went through the same split. `animate()` from `@rafaelaugusto/jolt` keeps translations, scale, rotation, opacity and colors; layers, motion paths, the `haptic` option and decorations need `fullEngine()` from `@rafaelaugusto/jolt/engine`. Both drivers check `__ANDROID__`, which NativeScript bundlers define, so a build carries only its own platform. The `-ios` and `-android` fixtures are measured with that definition; the others keep both drivers, as a bundler without it would. Same setup:

| Usage                                                        | Minified |    gzip |  Brotli |
| ------------------------------------------------------------ | -------: | ------: | ------: |
| NativeScript, one `animate()` call, iOS build                |  51.2 KB | 18.5 KB | 16.8 KB |
| NativeScript, one `animate()` call, Android build            |  47.4 KB | 17.2 KB | 15.6 KB |
| NativeScript, one `animate()` call, both drivers             |  60.3 KB | 21.6 KB | 19.4 KB |
| NativeScript, `animate()` after `fullEngine()`, both drivers |  87.0 KB | 30.7 KB | 27.0 KB |
| NativeScript, `press`                                        |  63.8 KB | 22.8 KB | 20.5 KB |
| NativeScript, `bottomSheet` from `/bottom-sheet`             | 118.5 KB | 39.9 KB | 35.5 KB |

One `animate()` call drops from 30.2 KB to 18.5 KB on iOS and 17.2 KB on Android. An app that calls `fullEngine()` pays about 9 KB for it, roughly what it carried before minus the other platform's driver.

[#652](https://github.com/rafaelaugustos/jolt/issues/652) kept feature code out of the chunk that code-split pages share. The Web engine imported the drag, press, motion value, scroll, layout, size, stroke and diagnostics modules for their types, and several features shared one module, so esbuild put drag, gestures, layout and motion values in the chunk that every page with a feature loads. The engine now imports only types from those modules, each feature has its own module, and an entry with several features re-exports them with `export *`, which esbuild and Rollup both split per module. `test/web-entries.spec.mjs` fails when the engine's import graph reaches a feature module. The [`size/split`](./size/split) app with the same setup, before on main `ab630bb4`:

| Chunk with its static imports | Minified         | gzip           | Brotli         |
| ----------------------------- | ---------------- | -------------- | -------------- |
| main, core `animate()`        | 38.2 → 33.4 KB   | 14.7 → 13.0 KB | 13.4 → 11.7 KB |
| `scrollLinked` page           | 151.4 → 137.3 KB | 52.0 → 47.0 KB | 45.2 → 41.0 KB |
| `drag` page                   | 145.5 → 140.3 KB | 49.9 → 48.5 KB | 43.6 → 42.4 KB |

Before, the `scrollLinked` page also loaded `dist/web/drag.js`. The documentation site has the same shape: guide pages load `scrollLinked` in a dynamic chunk, and other pages use more features. Built with VitePress 1.6.4 (Vite 6.4.6, Rollup 4.64.6), the Jolt chunk on a guide page went from 81.6 KB to 49.5 KB gzip, and the page's JavaScript from 167.1 KB to 134.9 KB. A single Vite bundle of `createWebRuntime`, `animate` and `scrollLinked` for the same target is 48.9 KB; the rest of the chunk is its export list, the site's own motion helper, and exports that other pages use from modules in the chunk.

Entries measured whole kept their minified size within 5 bytes. Their gzip moved between −575 and +443 bytes because modules are now bundled in a different order, and their budgets follow the new measurements.

[#681](https://github.com/rafaelaugustos/jolt/issues/681) split the Web bottom sheet by execution. `./web/bottom-sheet` keeps `'gestures'`, `'scroll'` and `'auto'`. `./web/gesture-sheet` and `./web/scroll-sheet` export the same `bottomSheet()` with one execution each, and the native-scrolling sheet runs on the core until another feature attaches the engine. Measured against main `852b4500` with the same setup, in bytes:

| gzip                                                       | `main` | This change |
| ---------------------------------------------------------- | -----: | ----------: |
| Page with a sheet from `./web/bottom-sheet` (`web-sheet`)  | 62,281 |      62,301 |
| Page with a sheet from `./web/gesture-sheet`               |      — |      54,016 |
| Page with a sheet from `./web/scroll-sheet`                |      — |      22,818 |
| Page with a carousel from `./web/scroll-snap`, a reference | 18,252 |      18,266 |
| Page with one `animate()` call (`web-animate`)             | 10,119 |      10,125 |
| Entry `./web/bottom-sheet`                                 | 55,923 |      55,929 |
| Entry `./web/gesture-sheet`                                |      — |      47,671 |
| Entry `./web/scroll-sheet`                                 |      — |      13,324 |
| Entry `./web/scroll-snap`                                  | 10,467 |      10,467 |

The gesture-only page is 8.1 KB smaller: it leaves out the native-scrolling sheet, the scroll-snap helpers and the scroll plan, and keeps the engine that the recognizers and spring bindings need. The scroll-only page is 63% smaller. Its entry is 2.8 KB more than `./web/scroll-snap` and its page 4.4 KB more than the carousel page, which is the sheet itself: the native-scrolling sheet (9.1 KB minified), keyboard coverage (2.9 KB), option checks shared with the gesture sheet (2.1 KB), snap geometry, and the host that registers it with the core (1.1 KB). The core grows by 6 bytes so that `release(target)` also ends a sheet that runs without the engine. `'auto'` keeps both executions because it chooses while `bottomSheet()` runs and returns a controller that has to work at once; loading the other execution afterwards would make that call asynchronous.

`test/web-entries.spec.mjs` fails when the scroll-only sheet reaches the engine or the recognizers, or the gesture-only sheet reaches the native-scrolling sheet. Both were confirmed by adding such an import.

The same setup applied to other motion libraries, pinned in [`size/references`](./size/references) and measured with `npm ci --prefix benchmarks/size/references && npm run size:references`:

| Library                             | Minified |    gzip |  Brotli |
| ----------------------------------- | -------: | ------: | ------: |
| `animate` from `motion/mini` 15.0.2 |   8.5 KB |  3.2 KB |  3.0 KB |
| `animate` from `motion` 15.0.2      |  78.0 KB | 29.7 KB | 27.1 KB |
| `gsap` 3.15.1                       |  69.5 KB | 27.2 KB | 24.6 KB |

Native cost of one `fadeInUp` stagger call:

| Rows | Platform | Native animations | Arrays | Entries | Distinct arrays | Sampled curves |
| ---: | -------- | ----------------: | -----: | ------: | --------------: | -------------: |
|   50 | iOS      |               100 |    200 |   3,800 |               4 |              2 |
|  200 | iOS      |               400 |    800 |  15,200 |               4 |              2 |
|   50 | Android  |               100 |    200 |   3,800 |               4 |              2 |
|  200 | Android  |               400 |    800 |  15,200 |               4 |              2 |

Since [#632](https://github.com/rafaelaugustos/jolt/issues/632) and [#644](https://github.com/rafaelaugustos/jolt/issues/644), both drivers create each shared curve once and play it by reference, so the same call sends 4 arrays with 76 values whatever the row count. The [native playback results](./results/2026-12-10-native-playback.md) bring 200 rows on the iPhone to 40 ms from idle and 22 ms during CPU work, and on the POCO to 44 and 40 ms.

Sampled curves counts distinct trajectories handed to the driver; rows of one stagger share them. Both drivers still send every row its own copy of the same four arrays. The [2026-10-14 iPhone 17 Pro run](./results/2026-10-14-ios-startup.md) counted 21,200 entries for 200 rows on 0.1.0-beta.1; adaptive sampling has since reduced the curves, not the repetition.

The [rc.22 device baseline](./results/2026-12-10-stagger-startup.md) found the same counts on an iPhone 17 Pro and a POCO M3 Pro 5G, and timed the call itself:

| Rows | Device                 | Median call | Driver median | Outside driver median |
| ---: | ---------------------- | ----------: | ------------: | --------------------: |
|   50 | iPhone 17 Pro (beta.1) |       21 ms |         14 ms |                  7 ms |
|  200 | iPhone 17 Pro (beta.1) |    53–54 ms |         36 ms |                 17 ms |
|   50 | iPhone 17 Pro (rc.22)  |    38–40 ms |         13 ms |                 26 ms |
|  200 | iPhone 17 Pro (rc.22)  |    76–78 ms |         24 ms |              52–55 ms |
|   50 | POCO M3 Pro 5G (rc.22) |       31 ms |         13 ms |                 16 ms |
|  200 | POCO M3 Pro 5G (rc.22) |  113–114 ms |         51 ms |              63–65 ms |

From #213 until [#642](https://github.com/rafaelaugustos/jolt/issues/642), every row sampled its curves again, which cost more than the smaller bridge saved on iOS. Rows now share them: the [shared sampling results](./results/2026-12-10-shared-sampling.md) bring 200 rows on the iPhone to 58 ms from idle and 29 ms during CPU work, and on the POCO to 97 and 90 ms. At 90 Hz, 200 rows block the POCO's main thread for about ten frames before the first row moves. Device timings are refreshed with the [startup harness](./README.md) at each roadmap milestone.
