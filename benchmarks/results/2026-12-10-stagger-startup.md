# Stagger startup measurements — December 10, 2026

This is the device baseline for the performance roadmap ([#628](https://github.com/rafaelaugustos/jolt/issues/628)) on `0.1.0-rc.22`, measured with the same harness as the [October iPhone run](./2026-10-14-ios-startup.md).

| Device                          |  50 rows |   200 rows |
| ------------------------------- | -------: | ---------: |
| iPhone 17 Pro, beta.1 (October) |    21 ms |   53–54 ms |
| iPhone 17 Pro, rc.22            | 38–40 ms |   76–78 ms |
| POCO M3 Pro 5G, rc.22           |    31 ms | 113–114 ms |

The iPhone call got slower since October even though its driver work shrank. The cause is curve sampling repeated for every row since [#213](https://github.com/rafaelaugustos/jolt/pull/213), tracked in [#642](https://github.com/rafaelaugustos/jolt/issues/642). At the POCO's 90 Hz refresh rate, its 200-row call holds the main thread for about ten frames before the first row moves.

## Setup

- Physical iPhone 17 Pro (`iPhone18,1`), iOS 27.3 build `24C5058a`, iOS runtime `9.1.0`, Xcode 27.2. Display reports a maximum of 120 Hz.
- Physical POCO M3 Pro 5G (`M2103K19PG`, MediaTek Dimensity 700), Android 16 (API 36) build `BP4A.251205.006`, Android runtime `9.1.1`, display at 90 Hz.
- Jolt `0.1.0-rc.22`, NativeScript core `9.1.4`. Source commits `d8fa53bc` and `b0957635` (the second only adds the per-method driver timing), clean working trees.
- Native Release builds, production webpack bundles, no debugger or HMR, both phones on USB.
- Nominal thermal state (iOS) and thermal status `none` (Android) before and after every run; Low Power Mode, Battery Saver and Reduce Motion off.
- Five warmups and 30 samples per size and phase. Loaded, non-virtualized rows without shadows. Creation, layout, cancellation, and reset are excluded.

Raw reports: iPhone [run 1](./stagger-startup-2026-12-10/iphone-17-pro-run-1.json), [run 2](./stagger-startup-2026-12-10/iphone-17-pro-run-2.json), [run 3](./stagger-startup-2026-12-10/iphone-17-pro-run-3.json); POCO [run 1](./stagger-startup-2026-12-10/poco-m3-pro-run-1.json), [run 2](./stagger-startup-2026-12-10/poco-m3-pro-run-2.json). See the [harness instructions](../README.md) for timing boundaries and reproduction.

## Uninstrumented call time

All times are milliseconds, from entering `animate()` until it returns its handle.

| Device         | Rows | Run 1 median | Run 1 p95 | Run 2 median | Run 2 p95 | Run 3 median | Run 3 p95 |
| -------------- | ---: | -----------: | --------: | -----------: | --------: | -----------: | --------: |
| iPhone 17 Pro  |   50 |        37.98 |     40.56 |        39.30 |     41.93 |        39.50 |     41.54 |
| iPhone 17 Pro  |  200 |        77.74 |     85.02 |        78.49 |     83.48 |        75.94 |     83.87 |
| POCO M3 Pro 5G |   50 |        30.88 |     38.56 |        31.17 |     39.92 |              |           |
| POCO M3 Pro 5G |  200 |       112.70 |    128.34 |       114.28 |    126.06 |              |           |

## Diagnostic breakdown

The wrapper times the real driver's `play()` calls; the remainder includes track preparation and curve sampling, view property writes, scheduling, other driver methods, and instrumentation overhead.

| Device         | Rows | Run | Total median | Driver median | Outside driver median |
| -------------- | ---: | --: | -----------: | ------------: | --------------------: |
| iPhone 17 Pro  |   50 |   1 |        39.79 |         13.15 |                 26.55 |
| iPhone 17 Pro  |   50 |   2 |        39.12 |         12.95 |                 26.08 |
| iPhone 17 Pro  |   50 |   3 |        39.46 |         12.90 |                 26.51 |
| iPhone 17 Pro  |  200 |   1 |        77.88 |         24.38 |                 52.82 |
| iPhone 17 Pro  |  200 |   2 |        79.47 |         23.43 |                 51.97 |
| iPhone 17 Pro  |  200 |   3 |        79.18 |         24.08 |                 54.65 |
| POCO M3 Pro 5G |   50 |   1 |        28.62 |         12.77 |                 15.91 |
| POCO M3 Pro 5G |   50 |   2 |        29.07 |         12.95 |                 16.17 |
| POCO M3 Pro 5G |  200 |   1 |       115.08 |         51.22 |                 63.02 |
| POCO M3 Pro 5G |  200 |   2 |       115.95 |         51.09 |                 65.24 |

Run 3 on the iPhone also timed every other driver method, from the start of the call to the end of the untimed cancellation that follows it. They add up to 4.1 ms for 50 rows and 8.3 ms for 200, and all of them scale with rows. During the call, each row makes one `sync`, one `reducedMotion` and one `after` call; the cancellation adds two `sync`, two `presented`, two `elapsed` and two `stop` calls per row. `sync` takes 6.9 ms of the 8.3 at 200 rows. Most of the time outside the driver is JavaScript. The harness now reports the cancellation's calls separately.

## Compared with October

On the iPhone, driver time for 200 rows fell from 36 ms to 24 ms: adaptive sampling (#213) bridges 15,200 entries instead of 21,200. Time outside the driver rose from 17 ms to 52–55 ms, so the call is slower overall.

NativeScript runs V8 without a JIT on iOS. The same call with a no-op driver, in Node with `--jitless`, reproduces the growth without a device: 5.0 ms for 200 rows at the October baseline, 6.3 ms just before #213, 27.1 ms right after it, and 28.4 ms on current `main`. Sampling every 21st merge in between showed that single step, and bisecting placed it on #213. A CPU profile attributes 60% of the call to `sampleCurve`, run once per row although every row shares the same two curves. [#642](https://github.com/rafaelaugustos/jolt/issues/642) samples each shared curve once.

The POCO spends a similar share outside its driver; its driver time is also higher than the iPhone's per row.

## Repeated work

The untimed inspection pass found the same counts on both phones and in every run. They match what `test/native-cost-*.spec.ts` check without a device:

| Rows | Native animations | Native arrays | Values | Key times | Distinct value arrays | Distinct key-time arrays |
| ---: | ----------------: | ------------: | -----: | --------: | --------------------: | -----------------------: |
|   50 |               100 |           200 |  1,900 |     1,900 |                     2 |                        2 |
|  200 |               400 |           800 |  7,600 |     7,600 |                     2 |                        2 |

The iPhone submits one layer animation per track; Android makes one `KeyframeFactory` call per track. Every row receives its own copy of the same two curves; only the delay changes.

## Limits

This measures a warmed synchronous call on two phones, not app startup, frame delivery, GPU time, or memory. The Node reproduction uses a no-op driver and a NativeScript shim, so it shows the JavaScript trend, not device times. All full-stagger completion checks succeeded.
