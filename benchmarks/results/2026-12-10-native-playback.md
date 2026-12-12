# Native playback by id — December 10, 2026

[#632](https://github.com/rafaelaugustos/jolt/issues/632) and [#644](https://github.com/rafaelaugustos/jolt/issues/644): a stagger still crossed the bridge once per row. Every row built its own native animations, registered its own completion callback, asked for its own arrival marker and synced its own view. Now one `animate()` call hands all of its tracks to the platform in a single call: iOS and Android create each shared curve once, every row plays it by reference, one listener or completion handler serves the whole call, and views without live bindings or an interaction surface skip `sync`.

| 200-row `fadeInUp` stagger                  |       Before |        After | Change |
| ------------------------------------------- | -----------: | -----------: | -----: |
| iPhone 17 Pro, call starts from idle        | 60.0–61.0 ms | 40.4–40.6 ms |   −33% |
| iPhone 17 Pro, call starts during CPU work  | 36.7–37.0 ms |      21.8 ms |   −41% |
| POCO M3 Pro 5G, call starts from idle       |      97.6 ms |      44.2 ms |   −55% |
| POCO M3 Pro 5G, call starts during CPU work |      91.7 ms |      39.6 ms |   −57% |

## Setup

The [stagger startup harness](../README.md) ran on the phones of the [rc.22 baseline](./2026-12-10-stagger-startup.md): physical iPhone 17 Pro on iOS 27.3 and physical POCO M3 Pro 5G on Android 16, Release builds, production bundles, nominal thermal state (iOS) and thermal status `none` (Android) before and after every run.

**Before** is `424c59b8`, the same tree as `main` at `82688087` after [#643](https://github.com/rafaelaugustos/jolt/pull/643). **After** is `aa940323` on the iPhone. On the POCO it is `5a3fa4da`, which reports `dirty: true` because the later Web commits of this branch were still in progress; the Android driver and Java sources did not change after that commit. The variants ran alternately in the same session. The iPhone completed two runs of each. The POCO disconnected during the second pair, so it has one run of each.

The first iPhone candidate showed no gain. An Instruments trace found `addAnimation` still called from JavaScript: `JoltKeyframePlayback.h` was missing from `platforms/ios/src/module.modulemap`, so NativeScript generated no metadata for the class and the driver fell back to the per-row path without an error. The header is listed now, and `test/ios-module-map.spec.ts` fails when a class declared in `src/ios-plugin.d.ts` has no header in the module map.

Raw reports: [native-playback-2026-12-10](./native-playback-2026-12-10/).

## Device results

Medians in milliseconds; a range covers the two iPhone runs.

| Device         | Rows | Variant | Idle start | Busy start | Driver `play()` | Outside driver |
| -------------- | ---: | ------- | ---------: | ---------: | --------------: | -------------: |
| iPhone 17 Pro  |   50 | Before  |  24.5–24.6 |       10.8 |       15.8–16.2 |        8.7–8.8 |
| iPhone 17 Pro  |   50 | After   |  13.0–13.9 |    5.0–5.3 |         7.6–7.9 |        6.2–6.4 |
| iPhone 17 Pro  |  200 | Before  |  60.0–61.0 |  36.7–37.0 |       38.4–38.6 |      23.0–23.8 |
| iPhone 17 Pro  |  200 | After   |  40.4–40.6 |       21.8 |       23.6–24.2 |           17.6 |
| POCO M3 Pro 5G |   50 | Before  |       28.7 |       24.1 |            12.9 |           15.9 |
| POCO M3 Pro 5G |   50 | After   |       12.6 |       11.2 |             5.6 |            7.3 |
| POCO M3 Pro 5G |  200 | Before  |       97.6 |       91.7 |            49.1 |           53.0 |
| POCO M3 Pro 5G |  200 | After   |       44.2 |       39.6 |            23.7 |           26.9 |

The 95th percentile of the 200-row idle start fell from 66–74 ms to 43.3–43.5 ms on the iPhone and from 109.6 ms to 50.0 ms on the POCO.

Other driver calls per 200 rows, medians:

| Driver call                             | iPhone before | iPhone after | POCO before | POCO after |
| --------------------------------------- | ------------: | -----------: | ----------: | ---------: |
| `sync`, during the call                 |    7.6–7.7 ms |       0.3 ms |      2.9 ms |     0.5 ms |
| `after`, during the call                |        0.6 ms |       0.8 ms |     27.3 ms |     7.6 ms |
| `sync`, during the untimed cancellation |        2.7 ms |   0.3–0.4 ms |      3.4 ms |     0.9 ms |
| `stop`, during the untimed cancellation |    0.4–0.5 ms |       0.7 ms |     16.8 ms |     4.7 ms |

On Android, `after` now registers its arrival with a Java marker instead of one JavaScript callback per row, and `stop` cancels each track through its Java playback object.

## Counts

`npm test` checks the calls that cross into native code against [`budgets/native-ios.json`](../budgets/native-ios.json) and [`budgets/native-android.json`](../budgets/native-android.json). For 200 rows, both platforms now build 4 arrays with 76 values in total instead of 800 arrays with 15,200 entries. iOS submits the rows in one block; Android starts 400 tracks, places 200 markers and registers one listener.

## Limits

These runs measure the call that starts the stagger, not the frames that follow; playback itself already ran on the platform's animation clock. The arrays are shared by reference: Jolt never mutates them after the call. Views with live bindings or an interaction surface still sync every row. Each phone is one device, and the POCO result is a single pair.
