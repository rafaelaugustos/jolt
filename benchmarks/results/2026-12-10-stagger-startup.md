# Stagger startup measurements — December 10, 2026

Starting a 50-row `fadeInUp` stagger on a POCO M3 Pro 5G took about 31 ms; 200 rows took 113–114 ms. At the phone's 90 Hz refresh rate, the 200-row call holds the main thread for about ten frames before the first row moves. Two fresh launches of the same build gave similar medians.

This is the Android baseline for the performance roadmap ([#628](https://github.com/rafaelaugustos/jolt/issues/628)), measured with the same harness as the [October iPhone run](./2026-10-14-ios-startup.md).

## Setup

- Physical POCO M3 Pro 5G (`M2103K19PG`, MediaTek Dimensity 700), Android 16 (API 36) build `BP4A.251205.006`, display at 90 Hz.
- Jolt `0.1.0-rc.22`, NativeScript core `9.1.4`, Android runtime `9.1.1`.
- Source commit `d8fa53bc`, clean working tree.
- Native Release build signed with the debug keystore, production webpack bundle, no debugger or HMR, connected over USB.
- Thermal status `none` before and after both runs; Battery Saver off.
- Five warmups and 30 samples per size and phase. Loaded, non-virtualized rows without shadows. Creation, layout, cancellation, and reset are excluded.

Raw reports: [run 1](./stagger-startup-2026-12-10/poco-m3-pro-run-1.json), [run 2](./stagger-startup-2026-12-10/poco-m3-pro-run-2.json). See the [harness instructions](../README.md) for timing boundaries and reproduction.

## Uninstrumented call time

All times are milliseconds, from entering `animate()` until it returns its handle.

| Rows | Tracks | Run 1 median | Run 1 p95 | Run 2 median | Run 2 p95 |
| ---: | -----: | -----------: | --------: | -----------: | --------: |
|   50 |    100 |        30.88 |     38.56 |        31.17 |     39.92 |
|  200 |    400 |       112.70 |    128.34 |       114.28 |    126.06 |

## Diagnostic breakdown

The wrapper times calls to the real Android driver's `play()` method; the remainder includes track preparation, view property writes, scheduling, and instrumentation overhead.

| Rows | Run | Total median | Driver median | Outside driver median |
| ---: | --: | -----------: | ------------: | --------------------: |
|   50 |   1 |        28.62 |         12.77 |                 15.91 |
|   50 |   2 |        29.07 |         12.95 |                 16.17 |
|  200 |   1 |       115.08 |         51.22 |                 63.02 |
|  200 |   2 |       115.95 |         51.09 |                 65.24 |

Unlike the iPhone, where the driver took about two thirds of the call, the driver accounts for less than half here. More than half of the 200-row call is spent before any native animation is built: sampling, track preparation, and property writes in JavaScript.

## Repeated work

The untimed inspection pass found the same counts in both runs, and they match what `test/native-cost-android.spec.ts` checks without a device:

| Rows | `KeyframeFactory` calls | Native arrays | Values | Key times | Distinct value arrays | Distinct key-time arrays |
| ---: | ----------------------: | ------------: | -----: | --------: | --------------------: | -----------------------: |
|   50 |                     100 |           200 |  1,900 |     1,900 |                     2 |                        2 |
|  200 |                     400 |           800 |  7,600 |     7,600 |                     2 |                        2 |

Every row receives its own copy of the same two curves; only the delay changes.

## Limits

This measures a warmed synchronous call on one mid-range phone, not app startup, frame delivery, GPU time, or memory. All four full-stagger completion checks succeeded.
