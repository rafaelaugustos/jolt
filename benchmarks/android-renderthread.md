# Android RenderThread paths during busy JavaScript

Research for [#639](https://github.com/rafaelaugustos/jolt/issues/639). The [2026-12-13 emulator results](./results/2026-12-13-android-renderthread.md) record the outcome and the decision.

NativeScript runs application JavaScript on the Android main thread, so a blocked runtime also stops `ObjectAnimator` ([#9](https://github.com/rafaelaugustos/jolt/issues/9), [busy diagnostic](./android-busy.md)). This entry checks which other Android mechanisms keep drawing while the same 300 ms CPU loop (`demo/src/busy-work.ts`) runs on the main thread.

One screen shows nine tiles, started together and played for 1800 ms:

| Tile                               | Mechanism                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| Jolt spin · main thread            | Jolt's normal Android driver (`ObjectAnimator`). The reference: it stops while JavaScript blocks. |
| Circular reveal · public control   | `ViewAnimationUtils.createCircularReveal`, the public RenderThread animator Jolt's reveal uses.   |
| RenderNodeAnimator · reflection    | `android.view.RenderNodeAnimator` rotation through plain reflection, no restriction bypass.       |
| AnimatedVectorDrawable             | A compiled `animated-vector` resource rotating a group (API 25+ plays it on the RenderThread).    |
| TextureView · producer thread      | A `HandlerThread` draws with `Surface.lockHardwareCanvas()` into the view's `SurfaceTexture`.     |
| SurfaceView · producer thread      | A `HandlerThread` draws with `SurfaceHolder.lockHardwareCanvas()` at its own vsync.               |
| RuntimeShader · View               | An AGSL shader on a normal View, invalidated every frame (API 33+).                               |
| RuntimeShader · SurfaceView thread | The same shader drawn by the SurfaceView producer thread (API 33+).                               |
| AnimatedImageDrawable              | A 30-frame looping GIF decoded with `ImageDecoder` (API 28+).                                     |

At 400 ms the app waits (`idle`) or runs the CPU loop on the main thread (`main`). The probe classes live in the demo's native fixture (`RenderThreadLab.java`, `res/drawable/jolt_rt_vector.xml`, `res/raw/jolt_rt_loop.gif`); nothing here ships in the plugin.

## Run

On an emulator the collector records through the emulator console (`adb emu screenrecord`), which does not load the guest CPU and works on every API level, unlike `adb shell screenrecord` on older images. On a physical phone it uses `adb shell screenrecord` at the screen's resolution; `JOLT_RT_RECORDER=device` forces that path on an emulator as well. Use the demo's `App_Resources/Android/app.gradle` (target SDK 36) and Java 17:

```sh
npm ci
npm ci --prefix benchmarks/angular-tools
npm run build
cd demo
npm install

# Test signing key only; never use this key to publish an app.
keytool -genkeypair -keystore /tmp/jolt-rt.keystore -alias jolt-benchmark \
  -storepass benchmark -keypass benchmark -dname 'CN=Jolt Benchmark' \
  -keyalg RSA -keysize 2048 -validity 7

JOLT_BENCHMARK=1 ns build android --release --env.production --env.renderThreadBenchmark --no-hmr \
  --key-store-path /tmp/jolt-rt.keystore --key-store-password benchmark \
  --key-store-alias jolt-benchmark --key-store-alias-password benchmark
cd ..
node benchmarks/android-renderthread.mjs emulator-5562 /tmp/jolt-rt/api26 \
  demo/platforms/android/app/build/outputs/apk/release/app-release.apk
```

The collector installs the APK, sets the Animator duration scale to 1x, restarts the app and reads its reports from logcat (shell cannot read app storage on API 30). It runs six trials (`idle, main, main, idle, main, idle`); emulator trials are recorded at 540×1200 and 24 Mbit/s. It keeps the recordings, per-frame change counts, the app reports, hidden-API logcat lines and `summary.json`.

On a phone that already has a benchmark build, build this one under another application ID so it doesn't replace it: `JOLT_APP_ID=org.nativescript.jolt.devicelab` before `ns build`, and the same variable for the collector. The collector leaves the Animator duration scale at 1x; restore the phone's setting afterwards (`adb shell settings delete global animator_duration_scale` if it had none). Run it several times into separate folders and pool the passes:

```sh
python3 benchmarks/android-renderthread-summary.py /tmp/jolt-rt/phone-1 /tmp/jolt-rt/phone-2 \
  --json phone.json --csv phone.csv
```

## Interpret

For each decoded frame interval and tile, the analysis counts pixels whose gray level changed by more than 24 inside the tile, inset by 6 px. A tile moved when more than 30 pixels, or 0.2% of its area, changed. The reference tile's first sustained movement marks the start. In `main` trials, its longest pause after that is the blocked window; `idle` trials use the scheduled 400–700 ms window instead.

`longestStillMs` is the longest span in that window without a visible change. A tile keeps updating when it changed and that span is at most half the window. The recording itself runs at about 50 frames per second and occasionally drops a frame, so idle tiles show still spans of 20–100 ms; a stopped tile shows the whole window, about 300 ms.

This is a visual check of the composed screen. It does not measure RenderThread frame rate, presentation latency or power. Emulator results are not physical-device evidence; the [physical-phone run](./results/2026-12-13-android-renderthread.md#physical-phone) is the reference for each path, and a path that ships needs its own run on a phone.
