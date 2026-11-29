# Portable layout, drag and replay controls

Acceptance for Jolt #540, #541, #542 and #544. The branch contains source changes awaiting the next release; RC18.1 does not contain them.

- #540: Web top/inline-start sampling in LTR and RTL, move-only motion, plus native LTR/RTL resize and movement. `size: 'scale'` retains its existing inversion.
- #541: both nested `block` directions restore the losing drag during contact. Explicit `cancel()` still freezes at its current position.
- #544: opt-in `dragFromPress` admits descendant buttons after 8 px, cancels press feedback and suppresses the pointer click. Taps, keyboard activation and editable controls retain their input. All three browser engines run the mouse cases; Chromium additionally exercises actual touch/implicit pointer-capture transfer.
- #542: native automatic and manual replay, pause/play, source pause, successful completion, replacement, stop, retained provenance and source disposal. The TypeScript bridge has no polling timer. Native automatic replay remains on CADisplayLink/Choreographer.

## Recorded acceptance

On 2026-11-29, the production native fixture passed all 12 steps on a dedicated **iPhone 16 Pro / iOS 26.2 simulator** and **Android API 36 emulator**. Real XCTest/ADB taps drive the installed application. No physical-device accuracy, latency, battery or performance claim is made. The sensor samples are explicitly synthetic. Android additionally verifies that emulator device readings resume while an independent source continues; the iOS simulator correctly reports unavailable hardware while retaining replay provenance.

[The iOS report](../results/portable-lifecycle/2026-11-29-ios.json) and [Android report](../results/portable-lifecycle/2026-11-29-android.json) retain every assertion boundary and sampled layout coordinates. Measured leading-edge drift is zero on both platforms, with multiple observed frames even when a resize needs no positional animation. The final state has zero native sensor sources.

The reviewed recordings are `portable-lifecycle-ios`, `portable-lifecycle-android`, `layout-anchors-web`, `drag-preemption-web`, `pressable-drag-web` and `sensor-replay-web`. They preserve real playback timing, decode successfully, and their interaction states were inspected across the full duration. Documentation embeds them with translated captions in English, Portuguese, Spanish and Simplified Chinese. Existing native gesture-relations recordings remain applicable to the unchanged native press/pan recognizer behavior.

## Reproduce

Install the pinned dependencies described in CONTRIBUTING. Use Node 22.22.3 or newer. Build the two native platforms sequentially because NativeScript shares generated assets.

```sh
npm run build
node benchmarks/native-app/prepare.mjs
benchmarks/native-app/node_modules/.bin/ns build ios --path benchmarks/native-app --env.production --env.portableLifecycle --no-hmr --for-device false --release
# Install the resulting nativeapp.app on your dedicated simulator, then:
python3 benchmarks/portable-lifecycle/capture-ios.py SIMULATOR_UUID /tmp/JoltPortableIOS

benchmarks/native-app/node_modules/.bin/ns build android --path benchmarks/native-app --env.production --env.portableLifecycle --no-hmr
# Install the resulting APK on your dedicated emulator, then:
python3 benchmarks/portable-lifecycle/capture-android.py EMULATOR_SERIAL /tmp/JoltPortableAndroid

npm run web:motion-contracts:typecheck
npm run web:motion-contracts:test
node benchmarks/web-motion-contracts/record-portable.mjs
node_modules/.bin/playwright test -c benchmarks/web-frameworks/playwright.config.mjs tools.spec.ts
```

The iOS capture requires the CocoaPods Ruby `xcodeproj` gem. Both scripts retain native reports and decode the normalized H.264 output; Android preserves the original elapsed duration and restores the touch-indicator setting. Record only on explicitly assigned devices. Capture failures are not acceptance evidence.

The full Web motion-contract suite passed **66 tests**, with **six non-Chromium touch cases skipped** because their OS touch injection uses CDP. All mouse cases run in Chromium, Firefox and WebKit. The existing Web replay/inspector suite passed **24 tests**. Native handle unit tests cover cancellation, source disposal, replacement, callback reentrancy and final delivery notification.

The Mavis implementation remains a separate workstream: its native adapter still emulates replay completion with a timer and rejects manual clocks, and its shared carousel needs to opt into descendant presses. Track adoption in the existing layout #193, gesture #235 and sensor #256 issues after the containing version is published.
