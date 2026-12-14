# Compiled NativeScript builds — #622

`@nstudio/nativescript-compiler` (`ns compile android|ios`) translates an app and the TypeScript its plugins ship into Kotlin and Swift, without a JavaScript runtime. It reads Jolt's `src/`. It translates only the modules an app reaches, and it refuses constructs it cannot translate yet.

## Check

```sh
npm run build
npm run package:ns-compiled:check            # Android, and iOS on macOS
npm run package:ns-compiled:check -- android # one platform
npm run package:ns-compiled:check -- --build # also run Gradle or Xcode
```

The check packs Jolt, installs the tarball into a copy of [`test/fixtures/package-consumers/ns-compiled`](../test/fixtures/package-consumers/ns-compiled) in a temporary directory, copies the blank template's `App_Resources` and runs `ns-compiled . --platform <platform> --all-errors`, the command behind `ns compile <platform> --prepare-only`. It fails when the compiler refuses anything and counts the refusals inside `@rafaelaugusto/jolt`. Set `JOLT_NS_COMPILED_REUSE` to an earlier workspace to skip the install.

The fixture pins compiler 9.2.0-alpha.48, `@nativescript/core` 9.2.0-next.9 (the core that compiler requires), `@nativescript/types-android` 9.1.1, `@nativescript/types-ios` 9.1.3, `@nativescript/webpack` 5.0.43 and TypeScript 5.9.3. Its `.npmrc` sets `legacy-peer-deps`, because Jolt's `@nativescript/core >=8.9.0` peer range does not match a 9.2.0 prerelease. The page in `app/app.ts` uses `press`, `animate`, `motionScope` and `animateLayout`. `app/surface.ts` and `app/entries.ts` call the rest of the main entry and every native subpath, so the check covers the whole native surface.

The install takes a few minutes and each platform about a minute on an M-series Mac. Android needs a JDK and the Android SDK, because the compiler builds Jolt's Java sources; iOS was checked on macOS only. The check is not part of CI yet: the Android half could run on GitHub's Ubuntu image, which ships both, but that has not been tried.

`test/ns-compile-constructs.spec.mjs` runs with `npm test` and rejects the constructs below in native sources, so most regressions fail before anyone runs the compiler.

## What changed in Jolt

| Refused construct                                                                         | Plain form                                                                                |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `nativescriptDependencies.find(...)` at the top level of `include.gradle`                 | Inside `dependencies`, behind `project.hasProperty('nativescriptDependencies')`           |
| A class declared inside a function (`NativeEndpoint`, `PageMotion`, `ModalMotion`)        | A module-level class that receives what it captured                                       |
| `onAnimationStart()` / `onAnimationEnd()` without parameter types on `AnimatorListener`   | `(animation: android.animation.Animator)`, which picks one Java overload                  |
| `(...args) => viewportEnter(...args)` and the other `motionScope` forwarders              | Named parameters                                                                          |
| `new PathInterpolator(...timingCurves.easeInOut)`                                         | The four control points, one by one                                                       |
| `Promise.all([...a, ...b])`, `Promise.all([...pending])`                                  | An array built first, `Array.from(pending)`                                               |
| `Utils.layout`                                                                            | `layout` from `@nativescript/core/utils/layout-helper`                                    |
| `ReorderSession.supportsCollections?.()`, `typeof GestureSession.supportsContactEvents`   | `nativeProbe(() => ...)`, which answers false when an older native build lacks the method |
| `const capture = clipped ? A.captureClipped... : A.capture...; capture.call(A, ...)`      | Two direct calls                                                                          |
| `view.closeModal(...args)`                                                                | `view.closeModal.apply(view, args)`                                                       |
| `delete (view as Partial<View>).layout` and `original.apply(this, args)` in `afterLayout` | `restoreOwnProperty()` and `original.call(view, ...)`                                     |
| `{ width, height }` returned as Core's `Size`                                             | Jolt's own `SizePixels`                                                                   |
| `base.extend(...)` through an alias, then `Delegate.new()`                                | `(NSObject as NativeSubclassing).extend(...)`, called on the native class                 |
| `factories[effect].effect()` over SF Symbol effect classes                                | One branch per effect                                                                     |

Runtime behaviour is unchanged. The issue also listed, against alpha.34, `Application.ios` notification observers outside a constant `isIOS` branch, spreads of a constant tuple (`cubicBezier(...timingCurves.ease)`), spreads into `Math.min`, `Math.max` and `Math.hypot`, and `points.push(...other)`. Alpha.48 accepts them in the fixture, so they stay as they were.

## Keep rules

The NativeScript app build defines `nativescriptDependencies` and applies each plugin's `include.gradle`, so Jolt's `proguard-rules.pro` still reaches R8 there. A release build of the fixture with the JavaScript runtime, NativeScript CLI 9.1.2 and `minifyEnabled true` lists the file in `mapping/release/configuration.txt`, and `ColorTarget` and `KeyframeFactory` keep their names. The compiler skips an `if (project.hasProperty(...))` block inside `dependencies`, and generates keep rules for the plugin classes its Kotlin calls. The NativeScript plugin AAR build also defines the property, with the plugin's own dependencies, where Jolt is absent, so the block adds nothing there.

## Status with alpha.48

`ns compile android` and `ns compile ios` accept the fixture with no refusal. The native builds (`--build`) do not finish yet: kotlinc and swiftc reject parts of the generated code for valid TypeScript. Those are compiler translation bugs, and Jolt keeps its TypeScript as it is for them. Each one below has a standalone repro:

| Report                                                                                                                                 | Build         | Where Jolt hits it                               |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------ |
| [#92](https://github.com/nstudio/nativescript-compiler/issues/92) int fields of a Java object destructured into `Double`               | Kotlin        | `driver/android.ts`                              |
| [#93](https://github.com/nstudio/nativescript-compiler/issues/93) `?.()` on an optional interface method leaves out optional arguments | Kotlin        | `driver.sync?.(view)` in the engine and layout   |
| [#94](https://github.com/nstudio/nativescript-compiler/issues/94) `PromiseLike.then` forwarding optional callbacks                     | Kotlin, Swift | Every animation handle                           |
| [#95](https://github.com/nstudio/nativescript-compiler/issues/95) `promise.catch()` with a void handler                                | Kotlin        | `core/sequence.ts`                               |
| [#96](https://github.com/nstudio/nativescript-compiler/issues/96) arrays in a `satisfies` object                                       | Kotlin        | `core/presets.ts`                                |
| [#97](https://github.com/nstudio/nativescript-compiler/issues/97) a function assigned to an instance method                            | Kotlin        | `layout-exit.ts`, which intercepts `_removeView` |
| [#98](https://github.com/nstudio/nativescript-compiler/issues/98) `map.set(key, (entries = new Map()))`                                | Swift         | Ownership, color and mix registries              |
| [#99](https://github.com/nstudio/nativescript-compiler/issues/99) a native struct or a `{ x, y }` literal                              | Swift         | `drag-input`                                     |
| [#100](https://github.com/nstudio/nativescript-compiler/issues/100) destructuring a value cast with `as`                               | Swift         | `press`                                          |
| [#101](https://github.com/nstudio/nativescript-compiler/issues/101) `constructor.name` on a function                                   | Swift         | `animateSize`'s async callback check             |
| [#102](https://github.com/nstudio/nativescript-compiler/issues/102) a property narrowed with `instanceof` and read again               | Kotlin        | `reorder/list-view.ts`                           |

The full builds report 106 kotlinc errors and 102 swiftc errors in Jolt files. 75 of the Kotlin errors and 47 of the Swift ones carry the signatures above. The other 31 Kotlin errors, at 24 sites, and 55 Swift errors, at 47 sites, have no reduced repro yet and are not reported. Two of the Swift ones, the `flatMap` in `animate.ts` and the forward reference to `unloaded` in `layout.ts`, did not reproduce in a reduced module. `npm run package:ns-compiled:check -- --build` keeps the full compiler output in the workspace and counts the native errors in Jolt files, so the next compiler release can be measured against these.
