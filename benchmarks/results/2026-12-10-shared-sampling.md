# Shared curve sampling — December 10, 2026

[#642](https://github.com/rafaelaugustos/jolt/issues/642): since adaptive sampling ([#213](https://github.com/rafaelaugustos/jolt/pull/213)), every row of a stagger sampled its curves again, although the rows share them. Tracks with the same property, keyframes, curve, starting velocity and time scale now share one sampled trajectory. A 200-row `fadeInUp` stagger samples 2 curves instead of 400.

| 200-row `fadeInUp` stagger                  |         Before |       Shared | Change |
| ------------------------------------------- | -------------: | -----------: | -----: |
| iPhone 17 Pro, call starts from idle        |   75.8–77.1 ms | 57.5–59.0 ms |   −24% |
| iPhone 17 Pro, call starts during CPU work  |   53.7–55.9 ms | 28.1–29.1 ms |   −48% |
| POCO M3 Pro 5G, call starts from idle       | 107.9–111.7 ms | 96.2–96.6 ms |   −12% |
| POCO M3 Pro 5G, call starts during CPU work | 105.9–110.4 ms | 90.2–90.5 ms |   −16% |

## Setup

The [stagger startup harness](../README.md) ran on the phones and builds of the [rc.22 baseline](./2026-12-10-stagger-startup.md): physical iPhone 17 Pro on iOS 27.3 and physical POCO M3 Pro 5G on Android 16, Release builds, production bundles, nominal thermal state (iOS) and thermal status `none` (Android) before and after every run.

Both variants were built from commit `2ff0fda4`. **Shared** is that commit. **Before** is the same commit with `src/core/track.ts` taken from `main` (`ef383d38`), so its reports say `dirty: true`. The variants were installed and run alternately, before, shared, before, shared, in the same session on both phones. Every run completed all full-stagger checks.

After review, the final commit (`c7b05d40`) ran twice more on each phone as a clean build. It keeps each trajectory's arrival on the trajectory itself and reports the driver calls of the untimed cancellation separately. Its timings match the shared variant.

Raw reports: [shared-sampling-2026-12-10](./shared-sampling-2026-12-10/). `*-control-*` and `*-shared-*` are the A/B; `*-final-*` are the final commit. The commit ids are from the [#643](https://github.com/rafaelaugustos/jolt/pull/643) branch before it was rebased onto [#641](https://github.com/rafaelaugustos/jolt/pull/641).

## Idle and busy starts

The harness pauses 150 ms between samples, and both phones lower their CPU clock while idle. The plain measurement therefore describes a call that starts from idle, like one right after a tap. The harness now repeats it after 40 ms of busy JavaScript, which describes a call made while the app is already working, like one during navigation. On the iPhone the difference is large: before this change the same call took 76 ms from idle and 55 ms when the CPU was already busy.

## Device results

Medians of two runs per variant, in milliseconds.

| Device         | Rows | Variant |  Idle start |  Busy start | Driver `play()` | Outside driver |
| -------------- | ---: | ------- | ----------: | ----------: | --------------: | -------------: |
| iPhone 17 Pro  |   50 | Before  |   38.8–39.2 |   20.3–20.5 |       12.7–12.8 |      26.3–26.5 |
| iPhone 17 Pro  |   50 | Shared  |   23.4–23.9 |    9.9–10.3 |       15.8–16.1 |        8.3–8.6 |
| iPhone 17 Pro  |  200 | Before  |   75.8–77.1 |   53.7–55.9 |       23.9–24.1 |      52.9–55.0 |
| iPhone 17 Pro  |  200 | Shared  |   57.5–59.0 |   28.1–29.1 |       37.2–37.8 |      21.7–22.1 |
| POCO M3 Pro 5G |   50 | Before  |   30.2–30.5 |   26.7–26.8 |       12.7–12.8 |      17.0–17.1 |
| POCO M3 Pro 5G |   50 | Shared  |   27.9–28.8 |   23.5–24.0 |       12.6–12.8 |           15.6 |
| POCO M3 Pro 5G |  200 | Before  | 107.9–111.7 | 105.9–110.4 |       50.3–50.8 |      66.1–66.6 |
| POCO M3 Pro 5G |  200 | Shared  |   96.2–96.6 |   90.2–90.5 |       49.2–49.3 |      52.4–53.7 |
| iPhone 17 Pro  |  200 | Final   |   57.8–58.1 |   29.3–29.4 |       36.3–36.4 |      21.7–22.1 |
| POCO M3 Pro 5G |  200 | Final   |  95.9–100.6 |   87.9–93.5 |       48.0–51.3 |      52.4–54.8 |

The driver and outside-driver columns come from the instrumented phase, which starts from idle. On the iPhone, time outside the driver fell from 53–55 ms to 22 ms, while `play()` rose from 24 ms to 37 ms. Its minimum rose as well (21.8–23.2 ms to 25.5–34.0 ms), and so did the native `sync` calls (7 ms to 10 ms, cancellation included), so this is not a garbage collection pause. Copying the key times before bridging them made no difference. The native calls run the same code on the same inputs; they start sooner after a shorter JavaScript phase, while the CPU is still clocked down. With 40 ms of CPU work first, a diagnostic build of the shared variant spent 19 ms in `play()` for 200 rows.

Other driver calls in the final runs, per 200 rows:

| Driver call                                          | iPhone 17 Pro | POCO M3 Pro 5G |
| ---------------------------------------------------- | ------------: | -------------: |
| `after`, one per row, during the call                |        0.6 ms |   26.7–29.0 ms |
| `sync`, one per row, during the call                 |    7.1–7.2 ms |     2.8–3.0 ms |
| `stop`, two per row, during the untimed cancellation |        0.4 ms |   15.9–17.6 ms |

On Android, `after` creates one native marker per row and is the largest cost left outside `play()`. The A/B reports still count the cancellation's calls, such as `stop`, under `otherDriverCalls`.

## Without a device

The same calls in Node 26, with a no-op driver and the NativeScript shim. `--jitless` matches how V8 runs on iOS. "Repeated" repeats one `fadeInUp` stagger; "new curve" changes the curve on every call, so nothing is reused between calls.

| 200 rows               |       Before |     Shared |
| ---------------------- | -----------: | ---------: |
| `--jitless`, repeated  | 28.3–29.9 ms | 2.7–2.9 ms |
| `--jitless`, new curve | 25.5–26.4 ms | 2.4–2.5 ms |
| JIT, repeated          |       2.1 ms |     0.9 ms |
| JIT, new curve         |       3.6 ms |     0.8 ms |

Sharing within one call accounts for nearly all of the gain. In `benchmarks/curve-sampling.mjs`, which now clears the shared trajectories before every track, a trajectory sampled for the first time costs 1–13% more than on `main` in the same Node, for building its key, and retains up to 32 more bytes per track. Keyframes, durations and arrivals are identical in all 13 cases.

## Limits

Only built-in easings and Bézier curves are shared; easing functions written by the app are sampled for every track. Jolt keeps the 64 most recently used trajectories. Tracks share their keyframe arrays, which nothing mutates. The Web runtime builds its keyframes with the same `createTrack`, so it shares curves too; this run did not time it in a browser.
