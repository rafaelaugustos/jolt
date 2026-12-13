# Native scrolling under a busy main thread — December 13, 2026

Acceptance measurement for [#635](https://github.com/rafaelaugustos/jolt/issues/635), part of the performance roadmap ([#628](https://github.com/rafaelaugustos/jolt/issues/628)). A sheet and a carousel start moving, then one task holds the main thread for 2,000 ms. Frames come from the browser's own screencast, so they show what the compositor painted, not what script believed.

In Chromium and WebKit, Jolt's native-scrolling sheet and carousel finished their moves inside the block in every run: 100% of the travel for calls, 78–87% for touch flings in Chromium (the rest happened before the block started), and all wheel moves. The current pointer-gesture sheet, the control, did not move during a block after a call and moved 6% of its travel after a touch fling. GSAP 3.15.1 stops with the main thread. Motion 15.0.2 keeps moving after a call, because it hands the transform to the compositor, but its pointer drags stop like the control.

## Setup

- Apple M4 Max, 16 cores, 64 GB, macOS 26.6.2, Node v26.13.1, Playwright 1.64.1.
- Chromium 156.0.8078.4, WebKit 27.2 and Firefox 157.0 from Playwright, headless, 440 × 680 viewport, device scale 1.
- Jolt at `bd622f1d` plus the uncommitted #635 change, bundled from source by esbuild. Motion 15.0.2 and GSAP 3.15.1 (Draggable and InertiaPlugin) from `benchmarks/size/references`.
- The machine was shared with other work (an Android emulator and Xcode builds). Load averages were 23.9 / 54.0 / 187.1 at the start and 28.1 / 35.6 / 106.9 at the end. No other browser benchmark ran at the same time.
- Three runs per row, each in a new browser context. Raw results: [results.json](./native-scrolling-2026-12-13/results.json).

Reproduce with `npm ci --prefix benchmarks/size/references`, then `RUNS=3 npm run bench:native-scrolling -- <output directory>`. `BROWSERS`, `SCENES`, `VARIANTS` and `SCENARIOS` select a subset.

## What runs

The page in `benchmarks/native-scrolling/` builds the same two scenes for each implementation:

- **Sheet**: a 640 px stage with a red panel resting at 160 px that moves to 560 px.
- **Carousel**: 280 px slides, 20 px apart, one step of 300 px. A green slide marks the position.

| Implementation  | Sheet                                                      | Carousel                                             |
| --------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| `jolt-gestures` | `bottomSheet(..., { execution: 'gestures' })`, the control | `drag()` with decay and snaps; calls use `animate()` |
| `jolt-scroll`   | `bottomSheet(..., { execution: 'scroll' })`                | `carousel()`                                         |
| `motion`        | Pointer events plus `animate()` with a spring              | The same                                             |
| `gsap`          | `Draggable` with inertia and snaps; calls use `gsap.to()`  | The same                                             |

Inputs:

- **Call**: `expand()`, `next()` or the library's equivalent, two frames, then the 2,000 ms block.
- **Touch** (Chromium only): a 300 px upward or 260 px sideways fling at 1,500 px/s through `Input.synthesizeScrollGesture`. The block starts 120 ms after the gesture begins.
- **Wheel** (Chromium and WebKit, native scrolling only): one wheel event of 300 px (sheet) or 160 px (carousel), with the block 40 ms later. The other implementations do not move on a wheel.

Each frame is decoded with ffmpeg and the panel top or slide edge is found by color.

## Results

"During block" is the share of the whole move that happened while the main thread was blocked. "Rested" counts runs whose position had reached its final value before the block ended. "Longest still" is the longest gap between two frames that changed position, from the block start until the move ended (or the block ended). Ranges cover the three runs.

### Chromium 156

| Input | Scene    | Implementation  | During block | Moving frames | Rested |  Longest still |
| ----- | -------- | --------------- | -----------: | ------------: | :----: | -------------: |
| Call  | Sheet    | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Sheet    | `jolt-scroll`   |         100% |            18 |  3/3   |       31–33 ms |
| Call  | Sheet    | `motion`        |         100% |         22–23 |  3/3   |          17 ms |
| Call  | Sheet    | `gsap`          |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Carousel | `jolt-gestures` |         100% |            30 |  3/3   |          33 ms |
| Call  | Carousel | `jolt-scroll`   |         100% |         16–17 |  3/3   |       17–33 ms |
| Call  | Carousel | `motion`        |         100% |            22 |  3/3   |       17–33 ms |
| Call  | Carousel | `gsap`          |           0% |             0 |  0/3   |       2,000 ms |
| Touch | Sheet    | `jolt-gestures` |           6% |             1 |  0/3   | 1,993–1,995 ms |
| Touch | Sheet    | `jolt-scroll`   |       78–80% |         14–15 |  3/3   |          17 ms |
| Touch | Sheet    | `motion`        |         6–9% |             1 |  0/3   | 1,993–1,996 ms |
| Touch | Sheet    | `gsap`          |         6–7% |             1 |  0/3   | 1,991–1,995 ms |
| Touch | Carousel | `jolt-gestures` |           4% |             1 |  0/3   |       1,995 ms |
| Touch | Carousel | `jolt-scroll`   |       85–87% |         46–47 |  3/3   |          17 ms |
| Touch | Carousel | `motion`        |           4% |             1 |  0/3   | 1,992–1,993 ms |
| Touch | Carousel | `gsap`          |           4% |             1 |  0/3   | 1,992–1,995 ms |
| Wheel | Sheet    | `jolt-scroll`   |         100% |            12 |  3/3   |          17 ms |
| Wheel | Carousel | `jolt-scroll`   |          47% |            12 |  3/3   |          17 ms |

### WebKit 27.2

| Input | Scene    | Implementation  | During block | Moving frames | Rested |  Longest still |
| ----- | -------- | --------------- | -----------: | ------------: | :----: | -------------: |
| Call  | Sheet    | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Sheet    | `jolt-scroll`   |         100% |             5 |  3/3   |       47–51 ms |
| Call  | Sheet    | `motion`        |      98–100% |             9 |  3/3   |       47–48 ms |
| Call  | Sheet    | `gsap`          |       15–16% |             1 |  0/3   | 1,970–1,980 ms |
| Call  | Carousel | `jolt-gestures` |         100% |         12–13 |  3/3   |       47–53 ms |
| Call  | Carousel | `jolt-scroll`   |         100% |             5 |  3/3   |       45–50 ms |
| Call  | Carousel | `motion`        |      99–100% |          9–10 |  3/3   |       47–49 ms |
| Call  | Carousel | `gsap`          |       15–16% |             1 |  0/3   | 1,973–1,976 ms |
| Wheel | Sheet    | `jolt-scroll`   |      25–100% |         10–11 |  3/3   |      90–111 ms |
| Wheel | Carousel | `jolt-scroll`   |         100% |            11 |  3/3   |       87–91 ms |

### Firefox 157

Firefox has no `ScrollTimeline`, so `bottomSheet()` keeps pointer gestures there under the default `execution: 'auto'`. The `jolt-scroll` rows force `execution: 'scroll'`, where the backdrop follows from script.

| Input | Scene    | Implementation  | During block | Moving frames | Rested |  Longest still |
| ----- | -------- | --------------- | -----------: | ------------: | :----: | -------------: |
| Call  | Sheet    | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Sheet    | `jolt-scroll`   |         100% |         12–13 |  3/3   |       44–45 ms |
| Call  | Sheet    | `motion`        |         100% |             9 |  3/3   |       45–46 ms |
| Call  | Sheet    | `gsap`          |         8–9% |             1 |  0/3   | 1,972–1,980 ms |
| Call  | Carousel | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Carousel | `jolt-scroll`   |         100% |         11–13 |  3/3   |       44–91 ms |
| Call  | Carousel | `motion`        |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Carousel | `gsap`          |         0–7% |           0–1 |  0/3   | 1,952–2,000 ms |

## Reading the results

- A move survives the block when the browser owns it: a scroll (Jolt's native scrolling) or a Web Animation the browser runs off the main thread (Motion's calls and Jolt's `animate()` in Chromium and WebKit). In Firefox, the same transform animation kept moving the sheet panel but waited on the wider carousel track, for both Motion and `animate()`; this run does not show why. Firefox's scrolling kept going in both scenes.
- Pointer drags depend on script for every move, whatever the library: the control, Motion and GSAP moved one frame after the touch fling and waited for the block to end. Native scrolling took the fling on the compositor and settled inside the block.
- In the touch and wheel rows, the share below 100% is travel that happened before the block started; every native-scrolling run had reached its stop before the block ended.
- The sheet's pointer-gesture spring runs from a frame loop, so even a call stops for the whole block. `jolt-scroll` hands the call to `scrollTo({ behavior: 'smooth' })`.

## Limits

- Frame timing comes from Playwright's screencast. Chromium sent a frame for each painted change, up to one every 16.7 ms. WebKit sent changed frames about every 45–50 ms, and Firefox captured about one frame every 44 ms, so their "longest still" values reflect the capture rate, not the painted motion.
- A synthesized touch that begins after the block has started waits for it in Chromium, even on a plain `overflow: auto` scroller with no listeners, so the touch rows start the gesture 120 ms before the block. Real touchscreens were not measured.
- Playwright cannot synthesize touch scrolling in WebKit or Firefox on macOS, so touch rows are Chromium only. WebKit's scrolling was measured with calls and wheels, and the [WebKit recording](../../docs/guide/web-native-scrolling.md) adds mouse and keyboard input.
- Headless desktop browsers on one machine. This is not a measurement on phones or of Safari itself; WebKit 27.2 is the engine Safari uses.
- The browser's snap and smooth-scroll curves differ from Jolt's springs, so durations are not compared.
