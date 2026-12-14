# Touch prediction — December 13, 2026

[#637](https://github.com/rafaelaugustos/jolt/issues/637): a dragged view is drawn one or more frames after the touch that moved it. `drag(view, { predict: true })` draws it where the platform predicts the finger is heading: `UIEvent.predictedTouches(for:)` on iOS, `MotionEventPredictor` from androidx.input on Android 6.0+, `PointerEvent.getPredictedEvents()` on the Web. Events, release velocity and snapping keep the real touch.

Prediction stays opt-in and off by default (see [Decision](#decision)). The Android 15 emulator shows a gain of 1–6 DIP. On a physical iPhone 17 Pro, the synthesized touches the test runner can produce carry no UIKit predictions at all, and a slow drag by hand got a prediction with about one move event in ten. The finger-to-card distance with a real finger on physical phones was not measured: the maintainer removed it from the issue's acceptance.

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

## Physical iPhone 17 Pro with a finger

The guided session (`--prediction-session`, [method](../device-lab.md)) was started on the same iPhone 17 Pro (iOS 27.3, 120 Hz, Release build) and stopped by the maintainer after its first exercise: 12 slow passes by hand along a 240 pt line, at most about 120 pt/s, 6 with prediction off and 6 on in ABBA blocks of three. That is too little to compare the two states, so it is an observation, not a result:

- UIKit returned predicted touches with 1,075 of 10,102 move events (10.6 %; from 0.3 % to 15.7 % per block). The panel reported a touch sample every 4.2 ms, about 1.6 per event. At these speeds, prediction rarely has anything to draw.
- In both states the card trailed the finger by a constant 10 pt from the start of each drag (median 10.1 pt off, 10.0 pt on), for the reason in the next section.

The session file and its summary are in [iphone-17-pro-finger](./touch-prediction/iphone-17-pro-finger/). The summary counts one more pass with prediction off: the app timed it from the start of the drag and rejected it at 1,486 ms, while from touch-down it lasted 1,571 ms. The raw traces are not committed.

## Where an iOS drag starts

`drag()` on iOS reads `UIPanGestureRecognizer.translation(in:)`, which counts from the point where UIKit recognized the pan, not from where the finger went down. The distance moved before recognition is never applied, so the dragged view stays displaced from the finger by that much for the whole drag, with or without prediction. The traces show it in every pass: 10 pt in the slow passes above and in the session's XCTest run, and 10–34 pt at the end of each path in the [synthesized iPhone run](#physical-iphone-17-pro), where faster paths are recognized further along; that table's lag includes it. Android reads raw touch positions and has no such offset. [`prediction-session-summary.py`](../prediction-session-summary.py) measures it per pass and reports it apart from the lag that prediction can change.

## Decision

Prediction stays opt-in, off by default:

- The only measured gain is the emulator's 1–6 DIP, with up to 5 DIP of overshoot at sharp reversals.
- On a physical iPhone, synthesized touches carry no predictions and a slow drag by hand got one with about one move event in ten, so turning it on changes little there and nothing in UI tests.
- Android needs an extra AndroidX dependency for it.

Apps that drag large content fast can measure their own gestures with the guided session and opt in per interaction.

## Web

Chromium returned predicted events for Playwright mouse input: in a probe, 26 of 31 moves carried a prediction about one move ahead. Playwright 1.64's Firefox and WebKit builds expose `getPredictedEvents()` but returned empty lists, so the element follows the real pointer there. `benchmarks/web-gestures/gestures.spec.ts` checks both a predicting and a non-predicting browser in Chromium, Firefox and WebKit, including the return to a stopped pointer.

## Not measured

- **Real fingers on physical phones**: removed from #637's acceptance by the maintainer. The guided session in [device-lab.md](../device-lab.md) runs it on an iPhone or an Android phone: four exercises, 12 passes each, prediction off and on in blind ABBA blocks, then a short recording. `prediction-session-summary.py` compares the states.
- **Fast drags by hand on iOS**: whether UIKit predicts more often at higher speeds than the slow passes above.
