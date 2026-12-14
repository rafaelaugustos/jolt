# Physical-phone measurements by hand

Measurements that need what a test runner can't provide, such as a real finger on the glass or a phone on battery. The demo runs each one by itself and writes its files on the phone; the person holding it only follows the instructions on screen.

Build the demo as a release build under its own application ID, so it doesn't replace another build on the phone (`JOLT_APP_ID` overrides the ID in `demo/nativescript.config.ts`):

```sh
npm run build
cd demo
JOLT_BENCHMARK=1 JOLT_APP_ID=org.nativescript.jolt.devicelab \
  ns build ios --for-device --release --env.production --no-hmr --team-id YOUR_TEAM
JOLT_BENCHMARK=1 JOLT_APP_ID=org.nativescript.jolt.devicelab \
  ns build android --release --env.production --no-hmr \
  --key-store-path KEYSTORE --key-store-password PASSWORD \
  --key-store-alias ALIAS --key-store-alias-password PASSWORD
```

Android writes the files to `Documents/jolt-device-lab/<run>` in shared storage, which `adb pull` can read from a release build; iOS writes them to the app's Documents folder, which `xcrun devicectl device copy from --domain-type appDataContainer` reads.

## Touch prediction with a real finger

`--prediction-session` opens a guided session: four exercises (slow passes along a line, quick shakes between two marks, circles, and a fling that stops dead on a mark), 12 passes each. Passes come in blocks of three; the app switches prediction off and on between blocks in ABBA order, starting with the other state on every second exercise, and doesn't show which state a block uses. A pass that is too short or too small is rejected on screen and repeated. Each block is one trace of every real touch sample (with UIKit's prediction, on iOS) and the card's translation on every frame, the same format as the [touch prediction lab](./results/2026-12-13-touch-prediction.md). The last part records the screen while the person makes two passes of shakes and two of circles with prediction off and on and an outline on the real touch: ReplayKit on iOS, `adb shell screenrecord` with the system touch indicator on Android.

```sh
python3 benchmarks/prediction-session.py android SERIAL OUT org.nativescript.jolt.devicelab
python3 benchmarks/prediction-session.py ios UDID OUT org.nativescript.jolt.devicelab
python3 benchmarks/prediction-session-summary.py OUT/prediction-session --json OUT/summary.json
```

The summary pools the passes per exercise and state. For every frame it compares the card with the finger at the earliest vsync that can show the frame (the display link's target time on iOS, the Choreographer frame time plus one frame on Android), on frames where the finger moves faster than 100 DIP/s. It reports the distance, the delay (how long ago the finger was where the card is drawn, on frames faster than 300 DIP/s), the share of frames drawn away from the last real touch the app had received, the overshoot past the finger's furthest point at each reversal, and the overshoot past a finger that stopped dead with the frames spent more than 1 DIP past it. Digitizer and panel latency come on top and are the same in both states.

On Android, `--inject JAR` (built with `benchmarks/gesture-input/build.py`) plays every pass with injected touches instead, to test the session or compare both states over identical paths. Injected touches skip the digitizer. On iOS, `testPredictionSessionFlow` in [`prediction-ios.swift`](./prediction-ios.swift) does the same with XCTest touches, which carry no UIKit prediction (pass `TEST_RUNNER_JOLT_APP_ID` to `xcodebuild` for a build under another application ID). It samples those paths at 30 Hz: on iOS 27, paths of a few seconds sampled at 120 Hz reached the app compressed to a fraction of their duration.

On iOS, a drag counts from where UIKit recognized the pan, so the card stays displaced from the finger by the distance moved before recognition, about 10 pt, in both states. The summary measures that start offset per pass (from frames drawn at the last real touch) and removes it from the other metrics.

## Frame-rate power runs on battery

`--frame-rate-lab --power-run` plays the frame-rate lab's seven loops in eight blocks, ABBA BAAB between `'maximum'` and `'motion'` (`--order`), each block settling for 30 s (`--settle-seconds`) and then measured for 150 s (`--block-seconds`): 24 minutes in all. The run starts when the person taps Start after unplugging the phone; it fixes the window brightness at 50% and keeps the screen on.

- **Android**: the app samples the fuel gauge itself once a second (`BatteryManager` current and charge counter, battery voltage), with the window's drawn frames, the display refresh rate, the battery temperature and the thermal status. Only samples taken on battery count.

  ```sh
  python3 benchmarks/frame-rate-android.py power SERIAL org.nativescript.jolt.devicelab
  # unplug, tap Start, wait for "Power run finished", plug back in
  python3 benchmarks/frame-rate-android.py pull SERIAL OUT
  python3 benchmarks/frame-rate-power-summary.py OUT/jolt-device-lab/power-*/frame-rate-power/power-*.json
  ```

- **iOS**: no working method yet. `testFrameRatePowerRunFlow` in [`prediction-ios.swift`](./prediction-ios.swift) runs a short power run to check the schedule and the saved file. A measured run needs Instruments recording over the network while the phone is on battery, and `xctrace` listed the iPhone 17 Pro under "Devices Offline" over Wi-Fi even though `devicectl` and XCTest reached it. The summary's `--trace` mode reads a trace with Power Profiler and Display over all processes, but it has not been run on one.

`python3 benchmarks/frame-rate-android.py check SERIAL OUT APP [LOOPS]` opens the lab under each policy on a plugged-in Android phone and records what each loop asked for, the vote SurfaceFlinger received for the window, the display mode, the frames the app drew in 10 s and a 10 s screen recording. `--loops=Float,Breathe` keeps only the named loops.
