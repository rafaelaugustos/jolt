# Touch prediction — December 13, 2026

[#637](https://github.com/rafaelaugustos/jolt/issues/637): a dragged view is drawn one or more frames after the touch that moved it. `drag(view, { predict: true })` draws it where the platform predicts the finger is heading: `UIEvent.predictedTouches(for:)` on iOS, `MotionEventPredictor` from androidx.input on Android 6.0+, `PointerEvent.getPredictedEvents()` on the Web. Events, release velocity and snapping keep the real touch.

No finger-to-card distance with and without prediction has been measured on a physical phone yet, so prediction stays off by default. The Android 15 emulator shows a gain of 1–6 DIP. On a physical iPhone 17 Pro, the synthesized touches the test runner can produce carry no UIKit predictions at all. The physical Android run had to stop when the phone disconnected (see [Not measured](#not-measured)).

| Path, Android 15 emulator, DIP | Mean lag off | Mean lag on | p95 off | p95 on | Overshoot on |
| ------------------------------ | -----------: | ----------: | ------: | -----: | -----------: |
| Line, 400 DIP/s                |          8.9 |         6.4 |     8.7 |    7.2 |          2.0 |
| Line, 1000 DIP/s               |         21.1 |        19.8 |    21.3 |   21.2 |            0 |
| Line, 2000 DIP/s               |         40.8 |        38.6 |    43.0 |   46.4 |            0 |
| Zigzag, 1000 DIP/s legs        |         22.3 |        20.2 |    39.7 |   24.0 |          5.1 |
| Circle, 80 DIP radius          |         19.1 |        13.0 |    44.9 |   15.8 |          1.6 |
| Settle (easing to a stop)      |         15.5 |        11.9 |    32.6 |   30.4 |            0 |

## Setup

- **Device**: Android 15 (API 35) `google_apis` arm64 emulator, `pixel_7` profile, 60 Hz, density 2.625, on a heavily loaded Mac (load average above 200). Emulator timing is not physical-device evidence: injected events carry no digitizer noise and the host stalls frames.
- **Build**: the demo app with `JOLT_BENCHMARK=1 ns build android --env.production --no-hmr`, which adds `androidx.input:input-motionprediction:1.0.1`.
- **Input**: [`prediction-android.py`](../prediction-android.py) injects one contact per path through `InputManager.injectInputEvent` without waiting for the app, one sample every 8 ms (125 Hz), with a 250 ms hold before lifting. Paths come from the `prediction` mode of [`NativeGestureInput.java`](../gesture-input/NativeGestureInput.java). Two rounds alternate prediction off and on.
- **Trace**: the demo's prediction lab records every real touch sample (`MotionEvent` event and historical times) and the card's translation at every Choreographer frame.
- **Summary**: [`prediction-summary.py`](../prediction-summary.py) compares each frame with where the finger was at the vsync that can show it (the Choreographer frame time plus one refresh period), counting only frames where the finger moves faster than 50 DIP/s. Lag and overshoot are in DIPs. Digitizer and panel latency are not included.

Overshoot is how far the card goes past the finger at a reversal or at the stop. "Frames past the stop" counts frames where the card stays more than 1 DIP beyond a stopped finger.

## A stopped finger

The first version kept the last predicted offset until the next move. A finger that stops sends no more moves, so the card stayed ahead of it until the finger moved again or lifted:

| Path, prediction on | Overshoot, before | Frames past the stop, before | Overshoot, after | Frames past the stop, after |
| ------------------- | ----------------: | ---------------------------: | ---------------: | --------------------------: |
| Line, 400 DIP/s     |               2.2 |                           12 |              2.0 |                           2 |
| Line, 1000 DIP/s    |               4.0 |                           12 |                0 |                           0 |
| Line, 2000 DIP/s    |              21.5 |                           12 |                0 |                           0 |
| Circle              |               3.8 |                           12 |              1.6 |                           0 |

Twelve frames is the whole 200 ms hold at 60 Hz. The drag now draws the real touch again when no move arrives for 40 ms (`PREDICTION_TIMEOUT` in `src/core/drag-physics.ts`), natively and on the Web. Reversals still overshoot by up to 5 DIP because the finger keeps sending moves through them.

Raw traces: [before](./touch-prediction/android-emulator-api35-before-expiry/) and [after](./touch-prediction/android-emulator-api35/), each with `summary.json` and `summary.txt`.

## Physical iPhone 17 Pro

[`prediction-ios.swift`](../prediction-ios.swift) (`testPredictionTrace`) drove the same six paths on an iPhone 17 Pro (iOS 27.3, ProMotion, Release build) with `XCPointerEventPath` touches sampled every 8.3 ms, two rounds alternating prediction off and on. The lab's `CADisplayLink` ran at 120 Hz throughout.

UIKit returned no predicted touches for these synthesized events: `predictedTouches(for:)` was empty for all 1,293 move events in the four traces (the trace records the prediction next to each real sample). With nothing to draw ahead, "on" ran exactly like "off", and the two columns show only run-to-run variation:

| Path, iPhone 17 Pro, DIP  | Mean lag, run A | Mean lag, run B | p95, run A | p95, run B |
| ------------------------- | --------------: | --------------: | ---------: | ---------: |
| Line, 400 DIP/s           |            14.0 |            14.2 |       14.5 |       14.6 |
| Line, 1000 DIP/s          |            27.0 |            18.8 |       30.0 |       22.5 |
| Line, 2000 DIP/s          |            41.2 |            43.1 |       55.9 |       58.5 |
| Zigzag, 1000 DIP/s legs   |            13.6 |            13.5 |       27.6 |       28.2 |
| Circle, 80 DIP radius     |            18.4 |            16.4 |       20.9 |       19.1 |
| Settle (easing to a stop) |            21.8 |            25.5 |       30.2 |       36.8 |

Measuring iOS prediction therefore needs a human finger on the glass, which the session could not provide. The traces are in [iphone-17-pro](./touch-prediction/iphone-17-pro/).

## Web

Chromium returned predicted events for Playwright mouse input: in a probe, 26 of 31 moves carried a prediction about one move ahead. Playwright 1.64's Firefox and WebKit builds expose `getPredictedEvents()` but returned empty lists, so the element follows the real pointer there. `benchmarks/web-gestures/gestures.spec.ts` checks both a predicting and a non-predicting browser in Chromium, Firefox and WebKit, including the return to a stopped pointer.

## Not measured

- **iPhone with a real finger**: synthesized touches carry no prediction (above). Repeat the drag by hand in the prediction lab with **Record trace**, prediction off and then on, and summarize the pulled `prediction-*.json`. The runner is built with `ruby benchmarks/docs-ios-ui.rb <dir> benchmarks/prediction-ios.swift`.
- **Physical Android phone**: a Xiaomi Redmi Note 10 5G (API 36) was attached, received the demo build and disconnected from adb at 06:51 before the first trace. `prediction-android.py <serial> <dir> <jar>` runs the same paths on it, then `prediction-summary.py` summarizes the pulled traces. Injected events on a phone still bypass the digitizer, so a hand-drawn run is also needed there.

Whether prediction becomes the default, and for which gestures, depends on those runs.
