# Animation startup

For the separate Android container-opacity measurement, see the [fade-layer benchmark](./android-fade.md).

Measures the synchronous cost of `animate(rows, 'fadeInUp', { stagger: 30 })` on 50 and 200 loaded rows, on iOS and Android. This is the workload from [#11](https://github.com/rafaelaugustos/jolt/issues/11). `fadeInUp` uses two tracks per row: opacity and vertical translation.

The first [device results](./results/2026-10-14-ios-startup.md) show medians of about 21 ms for 50 rows and 53–54 ms for 200 rows on an iPhone 17 Pro. The [0.1.0-rc.22 baseline](./results/2026-12-10-stagger-startup.md) measures 38–40 ms and 76–78 ms on the same iPhone, slower because of repeated curve sampling ([#642](https://github.com/rafaelaugustos/jolt/issues/642)), and 31 ms and 113–114 ms on a POCO M3 Pro 5G. [Shared curve sampling](./results/2026-12-10-shared-sampling.md) then brought 200 rows to 58 ms on the iPhone and 97 ms on the POCO when the call starts from idle.

The [ProMotion sampling comparison](./results/promotion-sampling.md) separately checks how 60 and 120 curve samples per second approximate fast springs.

## Run on an iPhone

Use a Mac with the NativeScript CLI, Xcode, an iPhone with Developer Mode enabled, and a development signing team. The demo tracks its iOS `App_Resources`, including the Jolt icon and launch screen. Configure signing locally for a physical device. Android template resources remain generated separately.

```sh
# Repository root
npm ci
npm run build
npm run benchmark:typecheck
cd demo
npm install
JOLT_BENCHMARK=1 ns build ios --for-device --release --env.production --env.benchmark --no-hmr --team-id YOUR_TEAM_ID
```

The benchmark uses `org.nativescript.jolt.benchmark`, so it can coexist with the demo. Extract the exported development IPA and install its `.app` using `devicectl` (commands below run from `demo/`):

```sh
xcrun devicectl list devices
unzip -o platforms/ios/build/Release-iphoneos/demo.ipa -d /tmp/jolt-startup-app
xcrun devicectl device install app --device YOUR_DEVICE_ID /tmp/jolt-startup-app/Payload/demo.app
xcrun devicectl device process launch --device YOUR_DEVICE_ID --terminate-existing --environment-variables '{"JOLT_BENCHMARK_AUTORUN":"1"}' org.nativescript.jolt.benchmark
```

Alternatively, open the app and tap **Run benchmark**. Leave it in the foreground for about a minute, without a debugger. Disable Low Power Mode and let the phone cool first. A run fails if the device is not in a nominal thermal state, the app is inactive, rows have not loaded, or a full stagger fails to finish.

When the app says **Done**, copy its report:

```sh
xcrun devicectl device copy from --device YOUR_DEVICE_ID \
  --domain-type appDataContainer --domain-identifier org.nativescript.jolt.benchmark \
  --source Documents/jolt-startup.json --destination /tmp/jolt-startup.json
```

## Run on an Android phone

Use the Android SDK with `ANDROID_HOME` set and a phone with USB debugging enabled. Release builds need a signing key; the debug keystore is enough for measuring:

```sh
# demo/, after the same root steps as on iOS
JOLT_BENCHMARK=1 ns build android --release --env.production --env.benchmark --no-hmr \
  --key-store-path ~/.android/debug.keystore --key-store-password android \
  --key-store-alias androiddebugkey --key-store-alias-password android
adb install -r platforms/android/app/build/outputs/apk/release/app-release.apk
adb shell am start -W -S -n org.nativescript.jolt.benchmark/com.tns.NativeScriptActivity \
  --es JOLT_BENCHMARK_AUTORUN 1
```

Keep the screen on and the app in the foreground for about a minute. Turn off Battery Saver. On Android 10 and later a run fails unless the thermal status is `none`; older versions report it as `unavailable`. When the app says **Done**, copy its report:

```sh
adb pull /sdcard/Android/data/org.nativescript.jolt.benchmark/files/jolt-startup.json /tmp/jolt-startup.json
```

## Reports

Reports contain the source commit, dirty state, bundle mode, package versions, platform, device model and OS, refresh rate, thermal state, all samples, and summaries. Check `completed: true`, `dirty: false`, and `simulator: false` on iOS or `emulator: false` on Android before using a result. Run the same build more than once to check variability. Simulator and emulator timings are useful for checking the harness, not for judging device performance.

## What is timed

Each case creates exactly 50 or 200 `Label` rows in a `StackLayout` inside a `ScrollView`, including attached offscreen rows. This is intentionally non-virtualized. View construction, loading, layout, resets, and cancellations are outside the timed interval.

- **Plain:** elapsed time from entering `animate()` to receiving its handle, using `CACurrentMediaTime()` on iOS and `System.nanoTime()` on Android. Five warmups, then 30 retained samples, with 150 ms between starts. This is the primary result.
- **Diagnostic:** the same workload, warmups, and sample count, with an internal driver wrapper timing each `play()` call. On iOS this includes `CAKeyframeAnimation` creation, JS-to-native array conversion, property setters, completion blocks, and layer submission. On Android it includes `KeyframeFactory` calls, array conversion, `ObjectAnimator` setup, and listeners. Every other driver method called during the call (`sync`, `reducedMotion`, `after`, and so on) is timed separately and reported with its call count under `otherDriverCalls`. The untimed cancellation after each sample reports its driver calls (`presented`, `sync`, `stop`, and so on) under `cancellationDriverCalls`. Reports up to the December 10, 2026 runs count both under `otherDriverCalls`. The rest of the outside-driver time includes track preparation and curve sampling, view property writes, promises, scheduling, and wrapper overhead. It is not a pure JavaScript measurement.
- **After CPU work:** the plain measurement again, preceded by 40 ms of busy JavaScript before each sample. Between samples the phone idles for 150 ms and lowers its CPU clock, so the plain result describes a call that starts from idle, like one right after a tap. This phase describes a call that starts while the app is already busy, like one during navigation. The busy time is not included.
- **Workload inspection:** a separate untimed pass counts tracks, values, key times, repeated arrays, and layer submissions. Both drivers construct two native arrays per track; iOS also reports layer submissions and Android reports `KeyframeFactory` calls. Counts describe inputs to the bridge, not measured memory allocations. The same counts are checked without a device by `test/native-cost-*.spec.ts` (see [budgets](./budgets.md)).

Each timed animation is stopped immediately after its handle is returned, then the harness yields before the next sample. One additional stagger per size runs to completion as a correctness check. Logging and file output happen after measurements. The diagnostic wrapper is only bundled into this app; the published driver is unchanged.

The report uses a midpoint median and nearest-rank p95. Compare diagnostic totals with plain totals before interpreting the breakdown: clock calls and the wrapper add overhead, and the two phases can differ due to runtime or device noise. The phases always run plain first, diagnostic second; they are not a randomized A/B test.

These numbers measure a warmed synchronous call, not app startup, the first visible frame, transaction flushing after the call, GPU time, memory usage, or sustained frame rate. A call longer than one refresh interval consumes that much main-thread time; the benchmark does not count dropped frames. Do not generalize one phone's results to other devices.

## Checking changes

```sh
npm run build
npm run benchmark:typecheck
```

CI checks the harness types after building Jolt. Device measurements remain manual. After benchmarking, omit both `JOLT_BENCHMARK` and `--env.benchmark` to build the regular demo again.
