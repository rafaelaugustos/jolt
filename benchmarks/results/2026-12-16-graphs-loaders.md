# Compiled graphs, native scrolling and busy loaders

Measured on December 16, 2026. The [compiled motion](../../docs/guide/compile.md) and [loader](../../docs/guide/loaders.md) guides include the recordings. This work targets #682, #636, #635 and #679.

## Graphs and sequences

Production ESM, esbuild, ES2022, minified, gzip level 9, Node 22.23.3. Both builds used the same dependency installation. Entry rows re-export the full entry. The card rows bundle the same consumer fixture on each revision with NativeScript host dependencies external. Each row is an independent bundle. Do not add them together.

| JS bytes gzip                  | Main at `18a8ecf8` | Current runtime | Current packed |
| ------------------------------ | -----------------: | --------------: | -------------: |
| Web interaction entry          |             55,087 |          27,114 |              — |
| Web card with snap             |             61,838 |          36,040 |         29,405 |
| NativeScript interaction entry |             23,204 |          23,297 |              — |
| NativeScript card with snap    |             23,416 |          23,406 |         15,594 |

The Web graph now uses the core scheduler and bindings. Neither version of the browser graph fixture pulls in the playback engine. The native entry adds 93 bytes for the additional export and stays under the previous cap. The native two-step sequence grows from 24.4 to 25.4 KiB gzip with its curve tables. This pays for avoiding sampling when the app starts. The [sequence measurements](../../docs/guide/compile.md#sequences-and-defined-presets) already cover 16 native tracks on both virtual platforms. These numbers describe JS, excluding native application binaries and media.

- Run `npm run build` and `npm run size:check`. Each graph and the native sequence are measured twice from a single source file in `benchmarks/size/fixtures`. The Web compiler uses the same module transform as Vite and webpack. The NativeScript fixture includes registration of the sequence tables. Keep the compiler and its optional parser in the build environment.
- Run `npm run web:compile:test`. Chromium, Firefox and WebKit compared packed and runtime x values on 90 animation frames, settled a pointer drag at 180 px with one event, and held the pressed scale at 0.9. All 84 compiler tests passed. The separate core lifecycle cases cover the engine absent, loaded first and loaded during graph execution. They exercise scope disposal, removal, release and runtime teardown.
- Build the NativeScript demo with `JOLT_BENCHMARK=1` and `--env.graphPrograms`. The webpack program and the program built in the app reached 240, 0, 120, 240 and 0 DIP with zero JS events in the iOS 27 simulator and Android 16 emulator. The native demo checks endpoints. A separate deterministic test compares all 90 simulated steps at normal and half speed. The fixture does not measure touch latency.
- Run `python3 benchmarks/interaction-graph-tests/test_interaction_core.py`. Nine cross-executor tests passed. The replay counted 1,043 frames and zero events for drag-snap, 586 and zero for press, 761 and two for sheet, and 500 and one for swipe. The counts are declared events, with no JS callback on each frame. The Web graph suite passed 43 cases with two platform skips.
- #636 remains open for the [session migration boundary](../../docs/guide/interaction-graphs.md#migration). The executor supports new interactions. Replacing all existing sessions would lose the drag release animation and friction model, multi-value gesture callbacks, or keyboard, scroll, focus and layout ownership. Reorder and header sessions also need inputs beyond format 2. Existing callers keep those contracts.

## Native scrolling on the Web

The [earlier timing study](./2026-12-14-native-scrolling.md) covers the two-second block, the gesture control, Motion, GSAP and touch in Safari on an iOS simulator and Chrome on an Android emulator. The mobile marker durations varied from 0.9 to 3.3 seconds under load. Those are prior measurements.

The current `npm run web:native-scroll:test` suite passed 210 cases with 18 skips before adding the scheduler regression. Four additional cases passed in Chromium and WebKit, with two Firefox skips where scroll timelines are unavailable. The new cases move a sheet or carousel to a known stop and count at most four animation frame requests including setup and settlement. This guards against a continuous JS loop. It does not measure compositor frame timing. The platform already owns scrolling in native apps.

## Busy loaders

Build the demo in release mode with `JOLT_BENCHMARK=1`, `--env.production` and `--env.loaderBusy`. Use a hardware-accelerated Android 16 API 36 emulator with a 1080 × 2400 display at default scale. Start a 540 × 1200 WebM emulator recording at 60 fps before the first trial. Check the six JoltLoaders BUSY log entries, then run `node benchmarks/loader-busy-android.mjs recording.webm`. For browsers run `node benchmarks/loader-busy-web.mjs /tmp/jolt-loaders`. Both decoders require FFmpeg. Use the original capture for analysis. The guide clip is trimmed and transcoded for playback.

| Environment           | Dots | Bars | Ring | Control |
| --------------------- | ---: | ---: | ---: | ------: |
| Android 16 emulator   |  6/6 |  6/6 |  6/6 |     0/6 |
| Chromium 156.0.8078.4 |  6/6 |  6/6 |  6/6 |     0/6 |
| Firefox 157.0         |  6/6 |  6/6 |  6/6 |     0/6 |
| WebKit 27.2           |  6/6 |  6/6 |  6/6 |     0/6 |

A success is a window in which a recorded pair of frames differed by more than 24 levels at 30 or more pixels in the indicator region. Android uses the green channel, Web uses grayscale. Android painted the marker about 80 ms before blocking JS for 300–301 ms. We compared frames 120–325 ms after marker onset. Of 45 sampled intervals, the dots changed in 40, bars in 44 and ring in 17. The 1,201 ms UI animator controls had zero changes. For the 25 fps browser captures the marker precedes the block by 100 ms. Discarding the first four and last two frames left two to four changes per style per window and zero in the JS frame control. This shows progress inside the block. It cannot establish uninterrupted frame pacing.

The Android demo checked pause, suspend, resume, reduced motion, visibility, detachment, reattachment and repeated cleanup. With system animator scale temporarily set to zero the captured indicator region was identical across two samples and changed after restoring scale 1. The emulator exercised the custom duration fallback. API 24 playback and physical Android evidence were not tested here. #679 remains open for the physical measurement and recording.

## SwiftUI mouse release

The macOS UI check twice reported the last stop (460 pt) when it expected the middle stop (230 pt). A diagnostic build on the maintainer's Mac measured 184 pt of movement, a 659 ms hold and a reported horizontal release velocity of 61 pt/s. The input was already stationary. This local trial still reached the midpoint. The hosted runs did not log velocity.

The macOS adapter now expires the sample after 80 ms of rest on the active axes. For the same 184 pt position and a supplied 600 pt/s, a deterministic test selects 230 pt after 600 ms and 460 pt after 20 ms. Repeat positions do not refresh the sample. The real demo passed the original midpoint, end, press, row and sheet checks. The UI test also handles a grouped frame count such as 1,077 while retaining the original threshold. Run `swift test --filter InteractionGraphTests` and the `testInteractionGraphs` UI case. The [window recording](https://media.rafaelaugusto.dev/jolt/swiftui-graphs-mouse-release.mp4) shows the macOS demo driven by XCTest. The Web recognizer already expires old release samples after 80 ms.
