# Drawing retention (#543)

Validated on 2026-11-29 against the changes in this branch, based on main
`92f4ce94d75d829224b000c1db4dd7ba00ae4ece` (0.1.0-rc.18.1). These fixes ship in
0.1.0-rc.18.2. The published RC.18.1 package does not expose the Web `unload` option.

Web `unload: 'pause'` preserves the host's SVG and unchanged item nodes through
Vue KeepAlive. Cached updates validate and coalesce without DOM writes; return
paints the latest state after manual/visibility holds end. Default `stop` still
disposes on detach. Permanent unmount must dispose the owner: bare DOM removal
cannot distinguish a cache from permanent removal. Runtime/scope disposal and
explicit target release also clean a cached drawing once.

Native unload retains the drawing data but releases its painter. Load recreates
one painter unless manually paused or backgrounded; resume paints current data.
Native has no new `unload` option and does not preserve painter object identity.
An Android painter created after layout must invalidate its new bounds: merely
setting bounds invalidates the old empty rectangle and can leave it invisible.

## Regression evidence

- The actual Vue KeepAlive browser test failed against the previous Web drawing
  implementation: deactivation disposed its drawing and removed the SVG.
- The three new native lifecycle cases failed against the previous native
  implementation: unload did not report suspension, and loading while manually
  paused or backgrounded created a painter immediately.
- After fixing those cases, actual Android capture exposed an additional blank
  resume. `verify-pixels.py` rejected that recording because the purple revision
  never appeared, despite a live painter count of one. Invalidating after bounds
  assignment fixes the visible redraw; the same pixel assertion now passes.
- 30 drawing browser cases pass across Chromium, Firefox and WebKit. They cover
  actual KeepAlive node identity, deferred edits and invalid transactions, default
  stop, manual/visibility holds, closed shadow roots, owner cleanup, corrupted
  surfaces and invalid options. The full portable composition suite has 74
  passing cases and one existing skip.
- All 1,917 TypeScript unit tests pass, including seven native drawing cases.
- Actual iOS XCTest taps and Android ADB taps exercise unload, cached edits,
  restore, pause, unload/edit/load while paused, resume and idempotent disposal.
  Both keep one drawing owner, release the painter while unloaded, keep three
  items through caching and end with zero items and zero native surfaces.

The native runs used iPhone 16 Pro / iOS 26.2 Simulator and Android 16 / API 36
emulator. The Web recording uses Chromium on macOS with real Vue KeepAlive.
English recordings are embedded in all four documentation locales. All clips
preserve elapsed time and were visually reviewed and decoded. Native pixel
sampling checks green → orange → purple revisions, blank paused reload and final
removal. These are functional checks, not physical-device, performance or
accessibility acceptance.

## Reproduce

Use Node 22, installed root dependencies, Xcode, Android SDK, Java 21, Ruby
`xcodeproj`, Python 3 and ffmpeg. Use dedicated devices; replace identifiers below.

```sh
npm test -- test/drawing.spec.ts
npm run web:composition-portable:test -- drawing-retention.spec.ts
npm run web:composition-portable:test
node benchmarks/web-composition-portable/record.mjs .local/drawing-retention-web drawing

npm run build
npm ci --prefix benchmarks/native-app
node benchmarks/native-app/prepare.mjs
benchmarks/native-app/node_modules/.bin/ns build ios --path benchmarks/native-app \
  --env.production --env.drawingRetention --no-hmr --for-device false --release
xcrun simctl install YOUR_SIMULATOR_UUID \
  benchmarks/native-app/platforms/ios/build/Release-iphonesimulator/nativeapp.app
python3 benchmarks/drawing-retention/capture-ios.py YOUR_SIMULATOR_UUID .local/retention-ios

benchmarks/native-app/node_modules/.bin/ns build android --path benchmarks/native-app \
  --env.production --env.drawingRetention --no-hmr
adb -s YOUR_SERIAL install -r \
  benchmarks/native-app/platforms/android/app/build/outputs/apk/debug/app-debug.apk
python3 benchmarks/drawing-retention/capture-android.py YOUR_SERIAL .local/retention-android
```

Build platforms sequentially because NativeScript shares generated assets.
The installed application ID is `dev.jolt.nativeci`. Use a fresh output directory
for each iOS run because XCTest does not overwrite result bundles. iOS capture
uses a per-device host handshake; Android restores the original touch indicator
setting. Both scripts save native event reports, decode the result and run pixel
verification. Review the recordings before publishing them.

The drawing fixture is independent of ordinary native CI's entry point. Web
regression cases run in the existing portable composition CI suite. The native
TypeScript regression cases run in the ordinary unit suite; real device capture
remains the explicit workflow above.
