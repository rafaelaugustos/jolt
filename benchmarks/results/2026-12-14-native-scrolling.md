# Native scrolling under a busy main thread — December 14, 2026

Acceptance measurement for [#635](https://github.com/rafaelaugustos/jolt/issues/635), part of the performance roadmap ([#628](https://github.com/rafaelaugustos/jolt/issues/628)). It repeats the [December 13 run](./2026-12-13-native-scrolling.md) with the collapsing header added, and adds real touch in Mobile Safari and Chrome on Android. A move starts, then one task holds the main thread for 2,000 ms, and the painted frames show what moved during the block.

In Chromium and WebKit, the scroll-timeline header (`scrollHeader` with the default `execution: 'auto'`) followed its list through the block after every call and touch fling, like the native-scrolling sheet and carousel. The per-frame header (`execution: 'scheduler'`), the control, stood still for the whole block after a call, and after a touch fling it moved for two frames and then stood still for 1,975 ms while its list kept scrolling. Firefox has no `ScrollTimeline`, so `'auto'` keeps the per-frame header there and it waits for the block too.

## Setup

- Apple M4 Max, 16 cores, 64 GB, macOS 26.6.2, Node v26.13.1, Playwright 1.64.1.
- Chromium 156.0.8078.4, WebKit 27.2 and Firefox 157.0 from Playwright, headless, 440 × 680 viewport, device scale 1.
- Jolt at `51a326a8`, bundled from source by esbuild. Motion 15.0.2 and GSAP 3.15.1 (Draggable, InertiaPlugin and ScrollTrigger) from `benchmarks/size/references`.
- The machine was not quiet. The browser run waited an hour for the CPU to be 40% idle, which never happened, and started with 5% idle. Load averages were 771.6 / 862.0 / 901.4 at the start and 893.6 / 700.0 / 730.3 at the end; other agents' builds, tests and CI runners shared the machine. The phone runs below overlapped other work in the same way.
- Three runs per row, each in a new browser context. Raw results: [results.json](./native-scrolling-2026-12-14/results.json).

Reproduce with `npm ci --prefix benchmarks/size/references`, then `RUNS=3 npm run bench:native-scrolling -- <output directory>`.

## What runs

The sheet and carousel scenes and their inputs are unchanged from [December 13](./2026-12-13-native-scrolling.md#what-runs). The header scene is new:

- **Header**: a 200 px blue header over a 40-row list collapses to 64 px over the first 136 px of scrolling. Every implementation scrolls the list natively; only the header's motion differs. The call is `scrollTo({ top: 300, behavior: 'smooth' })`; the touch fling starts on the list.

| Implementation  | Header                                                       |
| --------------- | ------------------------------------------------------------ |
| `jolt-gestures` | `scrollHeader(..., { execution: 'scheduler' })`, the control |
| `jolt-scroll`   | `scrollHeader(...)` with the default `execution: 'auto'`     |
| `motion`        | `scroll()` driving `animate()` on the cover                  |
| `gsap`          | `ScrollTrigger` with `scrub: true`                           |

## Results

"During block" is the share of the whole move that happened while the main thread was blocked. "Rested" counts runs whose position had reached its final value before the block ended. "Longest still" is the longest gap between two frames that changed position, from the block start until the move ended (or the block ended). Ranges cover the three runs.

### Chromium 156

| Input | Scene    | Implementation  | During block | Moving frames | Rested |  Longest still |
| ----- | -------- | --------------- | -----------: | ------------: | :----: | -------------: |
| Call  | Sheet    | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Sheet    | `jolt-scroll`   |         100% |         18–19 |  3/3   |       17–32 ms |
| Call  | Sheet    | `motion`        |       97–98% |         20–21 |  3/3   |       17–33 ms |
| Call  | Sheet    | `gsap`          |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Carousel | `jolt-gestures` |          99% |         28–29 |  3/3   |          33 ms |
| Call  | Carousel | `jolt-scroll`   |         100% |         16–17 |  3/3   |       17–33 ms |
| Call  | Carousel | `motion`        |       97–98% |            20 |  3/3   |          33 ms |
| Call  | Carousel | `gsap`          |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Header   | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Header   | `jolt-scroll`   |         100% |           4–5 |  3/3   |       17–31 ms |
| Call  | Header   | `motion`        |         100% |           4–5 |  3/3   |          31 ms |
| Call  | Header   | `gsap`          |           0% |             0 |  0/3   |       2,000 ms |
| Touch | Sheet    | `jolt-gestures` |        6–12% |             1 |  0/3   | 1,991–1,993 ms |
| Touch | Sheet    | `jolt-scroll`   |       80–84% |         15–16 |  3/3   |          17 ms |
| Touch | Sheet    | `motion`        |           6% |             1 |  0/3   | 1,992–1,993 ms |
| Touch | Sheet    | `gsap`          |           6% |             1 |  0/3   | 1,992–1,995 ms |
| Touch | Carousel | `jolt-gestures` |           4% |             1 |  0/3   | 1,991–1,995 ms |
| Touch | Carousel | `jolt-scroll`   |       89–90% |         47–48 |  3/3   |          17 ms |
| Touch | Carousel | `motion`        |           4% |             1 |  0/3   | 1,987–1,992 ms |
| Touch | Carousel | `gsap`          |         4–6% |             1 |  0/3   | 1,992–1,998 ms |
| Touch | Header   | `jolt-gestures` |       37–63% |             2 |  0/3   | 1,973–1,975 ms |
| Touch | Header   | `jolt-scroll`   |       54–56% |           3–4 |  3/3   |          17 ms |
| Touch | Header   | `motion`        |       35–57% |           2–4 |  3/3   |          17 ms |
| Touch | Header   | `gsap`          |          37% |             2 |  0/3   |       1,975 ms |
| Wheel | Sheet    | `jolt-scroll`   |         100% |            12 |  3/3   |          17 ms |
| Wheel | Carousel | `jolt-scroll`   |          47% |            12 |  3/3   |          17 ms |
| Wheel | Header   | `jolt-gestures` |       0–100% |           0–1 |  2/3   |    28–2,000 ms |
| Wheel | Header   | `jolt-scroll`   |       0–100% |           0–1 |  3/3   |         0–6 ms |
| Wheel | Header   | `motion`        |         100% |             1 |  3/3   |         1–5 ms |
| Wheel | Header   | `gsap`          |         100% |             1 |  3/3   |       10–18 ms |

### WebKit 27.2

| Input | Scene    | Implementation  | During block | Moving frames | Rested |  Longest still |
| ----- | -------- | --------------- | -----------: | ------------: | :----: | -------------: |
| Call  | Sheet    | `jolt-gestures` |         0–2% |           0–1 |  0/3   | 1,969–2,000 ms |
| Call  | Sheet    | `jolt-scroll`   |      98–100% |           4–5 |  3/3   |       48–52 ms |
| Call  | Sheet    | `motion`        |         100% |             9 |  3/3   |      48–192 ms |
| Call  | Sheet    | `gsap`          |        0–18% |           0–1 |  0/3   | 1,956–2,000 ms |
| Call  | Carousel | `jolt-gestures` |         100% |         12–13 |  3/3   |       48–51 ms |
| Call  | Carousel | `jolt-scroll`   |      98–100% |           4–5 |  3/3   |       47–49 ms |
| Call  | Carousel | `motion`        |         100% |             9 |  3/3   |       47–49 ms |
| Call  | Carousel | `gsap`          |        0–19% |           0–1 |  0/3   | 1,965–2,000 ms |
| Call  | Header   | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Header   | `jolt-scroll`   |         100% |             2 |  3/3   |       46–49 ms |
| Call  | Header   | `motion`        |      94–100% |           1–2 |  3/3   |       45–48 ms |
| Call  | Header   | `gsap`          |           0% |             0 |  0/3   |       2,000 ms |
| Wheel | Sheet    | `jolt-scroll`   |         100% |            11 |  3/3   |      91–100 ms |
| Wheel | Carousel | `jolt-scroll`   |         100% |         11–12 |  3/3   |       90–96 ms |
| Wheel | Header   | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Wheel | Header   | `jolt-scroll`   |         100% |             1 |  3/3   |        4–21 ms |
| Wheel | Header   | `motion`        |         100% |             1 |  3/3   |       16–22 ms |
| Wheel | Header   | `gsap`          |         100% |             1 |  3/3   |         4–5 ms |

### Firefox 157

| Input | Scene    | Implementation  | During block | Moving frames | Rested |  Longest still |
| ----- | -------- | --------------- | -----------: | ------------: | :----: | -------------: |
| Call  | Sheet    | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Sheet    | `jolt-scroll`   |         100% |          5–12 |  3/3   |      51–318 ms |
| Call  | Sheet    | `motion`        |         100% |          9–10 |  3/3   |       44–50 ms |
| Call  | Sheet    | `gsap`          |        6–11% |             1 |  0/3   | 1,953–1,975 ms |
| Call  | Carousel | `jolt-gestures` |           0% |           0–1 |  0/3   | 1,975–2,000 ms |
| Call  | Carousel | `jolt-scroll`   |         100% |         12–14 |  3/3   |       44–59 ms |
| Call  | Carousel | `motion`        |           1% |             1 |  0/3   | 1,973–2,023 ms |
| Call  | Carousel | `gsap`          |         7–8% |             1 |  0/3   | 1,971–1,981 ms |
| Call  | Header   | `jolt-gestures` |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Header   | `jolt-scroll`   |           0% |             0 |  0/3   |       2,000 ms |
| Call  | Header   | `motion`        |           0% |           0–2 |  0/3   | 1,903–2,000 ms |
| Call  | Header   | `gsap`          |           0% |           0–2 |  0/3   | 1,807–2,000 ms |

## Reading the browser results

- The scroll-timeline header moved through the whole block after a call in Chromium and WebKit, as Motion's `scroll()` did. The per-frame header and GSAP's `ScrollTrigger` read the scroll position from script, so they stood still for the 2,000 ms block.
- In the header touch fling, the list's own scrolling continued through the block in every implementation. The per-frame header and GSAP moved in the block's first two frames and then stood still for 1,973–1,975 ms; the scroll-timeline header and Motion reached the collapsed header inside the block in every run. The share is below 100% because the fling had already scrolled part of the 136 px range before the block started.
- A 300 px wheel scrolls the header's list in one step, at or before the block start, so the header wheel rows do not separate the implementations.
- Firefox has no `ScrollTimeline`: `'auto'` keeps the per-frame header there, and Motion's `scroll()` falls back to script as well.
- Sheet and carousel rows agree with December 13 within a few percent.

## Phones

`benchmarks/native-scrolling/devices.py` repeats the measurement on an iOS simulator and an Android emulator with the operating system's own touch input. The page shows a marker that turns white when the block starts and black when it ends; the screen recording gives the frames, so the block window comes from the same video as the positions. Touch starts on the sheet's handle, the carousel track or the header's list, and the block starts 120 ms after the page receives the touch. Calls are a tap on a Go button that starts the move and then the block.

- Android: Chrome 133.0.6943.137 on an Android 16 Pixel 7 emulator (arm64), recorded from the emulator host at 30 fps. Load averages 942.2 / 772.7 / 788.3 at the start and 872.6 / 726.6 / 986.5 at the end. Raw results: [android-results.json](./native-scrolling-2026-12-14/android-results.json).
- iOS: Safari on an iOS 27.0 iPhone 17 Pro simulator, touch only, recorded with `simctl io recordVideo`. The one-minute load average was 818.0 at the start and 858.7 at the end. Raw results: [ios-results.json](./native-scrolling-2026-12-14/ios-results.json).

Reproduce with `RUNS=3 python3 benchmarks/native-scrolling/devices.py android <serial> measure <output directory>` or `... ios <simulator UDID> measure ...`; `SCENES`, `VARIANTS` and `INPUTS` select a subset.

### Chrome on an Android emulator

| Input | Scene    | Implementation  | During block | Moving frames | Rested |  Longest still |
| ----- | -------- | --------------- | -----------: | ------------: | :----: | -------------: |
| Touch | Sheet    | `jolt-gestures` |        0–10% |           0–1 |  0/3   |   129–2,044 ms |
| Touch | Sheet    | `jolt-scroll`   |       15–51% |          8–15 |  3/3   |      38–314 ms |
| Touch | Sheet    | `motion`        |           0% |             0 |  0/3   | 1,974–2,015 ms |
| Touch | Sheet    | `gsap`          |           0% |             0 |  0/3   | 1,991–2,032 ms |
| Touch | Carousel | `jolt-gestures` |           0% |             0 |  0/3   | 2,005–2,035 ms |
| Touch | Carousel | `jolt-scroll`   |       41–64% |          4–13 |  3/3   |          39 ms |
| Touch | Carousel | `motion`        |           0% |             0 |  0/3   | 1,999–2,042 ms |
| Touch | Carousel | `gsap`          |        0–17% |           0–2 |  0/3   |   871–2,021 ms |
| Touch | Header   | `jolt-gestures` |           0% |             0 |  0/3   |           0 ms |
| Touch | Header   | `jolt-scroll`   |           0% |             0 |  3/3   |           0 ms |
| Touch | Header   | `motion`        |        0–10% |           0–1 |  3/3   |        0–39 ms |
| Touch | Header   | `gsap`          |           0% |             0 |  1/3   |     0–1,974 ms |
| Call  | Sheet    | `jolt-gestures` |        7–11% |             1 |  0/3   |       37–39 ms |
| Call  | Sheet    | `jolt-scroll`   |      99–100% |         14–15 |  3/3   |       39–40 ms |
| Call  | Sheet    | `motion`        |       92–94% |          5–10 |  2/3   |      39–373 ms |
| Call  | Sheet    | `gsap`          |        0–14% |           0–1 |  0/3   |    70–2,011 ms |
| Call  | Carousel | `jolt-gestures` |       12–44% |           1–2 |  3/3   |     112–392 ms |
| Call  | Carousel | `jolt-scroll`   |       96–99% |          6–10 |  3/3   |      89–153 ms |
| Call  | Carousel | `motion`        |       84–90% |           3–8 |  3/3   |      56–114 ms |
| Call  | Carousel | `gsap`          |        0–30% |           0–1 |  2/3   |     0–1,956 ms |
| Call  | Header   | `jolt-gestures` |         0–5% |           0–1 |  0/3   |       0–148 ms |
| Call  | Header   | `jolt-scroll`   |       98–99% |           1–4 |  3/3   |     114–426 ms |
| Call  | Header   | `motion`        |        0–99% |           0–1 |  3/3   |       0–391 ms |
| Call  | Header   | `gsap`          |       1–100% |           0–1 |  1/3   |   207–2,184 ms |

### Safari on an iOS simulator

| Input | Scene    | Implementation  | During block | Moving frames | Rested |  Longest still |
| ----- | -------- | --------------- | -----------: | ------------: | :----: | -------------: |
| Touch | Sheet    | `jolt-gestures` |           0% |             0 |  2/3   |     0–2,097 ms |
| Touch | Sheet    | `jolt-scroll`   |        0–66% |          0–17 |  3/3   |        0–23 ms |
| Touch | Sheet    | `motion`        |           0% |             0 |  0/3   |     0–1,993 ms |
| Touch | Sheet    | `gsap`          |           0% |             0 |  0/3   | 2,012–2,525 ms |
| Touch | Carousel | `jolt-gestures` |           0% |             0 |  1/3   |     0–1,795 ms |
| Touch | Carousel | `jolt-scroll`   |        1–69% |          2–16 |  3/3   |      33–132 ms |
| Touch | Carousel | `motion`        |           0% |             0 |  0/3   | 1,573–2,118 ms |
| Touch | Carousel | `gsap`          |           0% |             0 |  0/3   | 2,015–2,195 ms |
| Touch | Header   | `jolt-gestures` |           0% |             0 |  0/3   |     0–2,115 ms |
| Touch | Header   | `jolt-scroll`   |        0–51% |           0–3 |  3/3   |        0–33 ms |
| Touch | Header   | `motion`        |          51% |             4 |  3/3   |       17–18 ms |
| Touch | Header   | `gsap`          |           0% |             0 |  0/3   |     0–1,998 ms |

### Reading the phone results

- Touch on the phones agrees with Chromium's synthesized touch: native scrolling kept moving the sheet and carousel during the block on both phones and rested before it ended in every run, while the pointer-gesture control, Motion and GSAP drags waited for the block. A share of 0% for native scrolling means the fling had already reached its stop before the block started.
- On Android, the scroll-timeline header followed a scroll call through the block (98–99%, rested in every run) and the per-frame header did not (0–5%). The header touch fling moved almost none of any header during the block on Android, so those rows do not separate the implementations.
- On iOS, the scroll-timeline header and Motion rested inside the block after a touch fling in every run; the per-frame header and GSAP did not.
- The loaded machine shows in these rows: block lengths read from the marker range from 0.9 to 3.3 s, three runs produced no usable marker (left out of their rows), and in a few runs the touch did not move the control (a total of 0 px, counted as rested). Treat them as a direction, not as figures.

The real-touch checks that go with these runs (27 of 27 passed on both) are in [ios-checks.json](./native-scrolling-2026-12-14/ios-checks.json) and [android-checks.json](./native-scrolling-2026-12-14/android-checks.json), and the [native scrolling guide](../../docs/guide/web-native-scrolling.md#touch) describes them.

## Limits

- The machine was heavily loaded throughout (load averages of 700–1,010 during the timing runs), so absolute frame gaps and the phone rows are noisy. The control and the native-scrolling rows still separate in every scene the inputs reach.
- Browser frame timing comes from Playwright's screencast, with the capture rates of [December 13](./2026-12-13-native-scrolling.md#limits).
- The phone rows come from a simulator and an emulator on a shared Mac, not physical phones. The emulator image ships Chrome 133. A physical iPhone was paired but offline, so it was not measured.
- Synthesized touch in Chromium and real touch on the phones were measured; WebKit and Firefox on macOS were measured with calls and wheels.
