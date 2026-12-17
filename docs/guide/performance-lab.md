# Web performance lab

How much work does it take to start a thousand animations? Can an open sheet keep moving while a long task blocks JavaScript? We measured these questions separately. The first experiment times calls and callbacks. The second reads pixels from the browser while the page cannot run JavaScript.

[Reproduction steps, drivers and raw samples](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/stable-web) · 17 December 2026 · Jolt 0.1.0 development snapshot · Apple M4 Max, 64 GiB · Playwright 1.64.1, headless browsers. The files include source bundle hashes. A shared Mac and three repeats per case make this a diagnostic snapshot. Small differences can change order on another run.

This snapshot predates the final changes to style restoration and cleanup. [Bundle hashes and measurement stage](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/stable-web#recorded-samples) identify the measured code.

## Starting a group {#scale}

Chromium 156 translates each visible target 120 CSS px in 600 ms at a constant speed. Each trial starts in a fresh context. The last row opens a dialog and, after 120 ms, filters 10,000 records and replaces 1,000 table rows. This is a synthetic contention test. It does not load Mavis.

| Jolt targets   | Call | First change |  p95 |  p99 | Thread | Idle RAF |
| -------------- | ---: | -----------: | ---: | ---: | -----: | -------: |
| 1              |  1.2 |         19.9 | 17.1 | 17.5 |   11.6 |        0 |
| 10             |  1.6 |         18.8 | 17.2 | 17.5 |   12.9 |        0 |
| 100            |  2.8 |         23.3 | 17.2 | 17.4 |   25.6 |        0 |
| 500            |  7.6 |         22.2 | 16.8 | 16.8 |   72.2 |        0 |
| 1000           | 13.9 |         30.7 | 17.3 | 17.6 |  128.8 |        0 |
| Dialog + table |  1.2 |         16.5 | 17.2 | 17.5 |   23.5 |        0 |

Times are in milliseconds. **Call** measures synchronous scheduling. **First change** runs from the synthetic click to the first probe that reads at least 0.5 px of translation on the first element. The read can flush pending styles. **Thread** is the Chromium thread time counter over the whole trial, including the probe. **Idle RAF** counts library frame callbacks for 250 ms starting 200 ms after the intended end.

Each column reports a median except p95 and p99, which pool intervals between consecutive `requestAnimationFrame` probes during the motion. Those gaps describe main-thread availability. They cannot establish physical input latency or count dropped display frames. The [raw report](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/stable-web/results.md) also includes active and post-GC heap samples with targets still mounted.

## Same motion on 1,000 elements {#comparison}

Each row bundles just the DOM driver and its imports with esbuild 0.28.2. CSS includes the script that installs its keyframes. Byte counts are for minified source bundles. **Eval** includes synchronous setup from an in-memory script with no network transfer. A library may defer work after returning from the call. A displayed zero can reflect clock resolution.

| Driver         | gzip B | Brotli B | Eval ms | Call ms | First change ms | Thread ms |
| -------------- | -----: | -------: | ------: | ------: | --------------: | --------: |
| CSS            |    198 |      144 |     0.2 |     0.8 |            30.9 |     134.1 |
| WAAPI          |    145 |      116 |     0.0 |     2.5 |            30.9 |     102.8 |
| Jolt           |  11193 |    10197 |     0.9 |    13.9 |            30.7 |     128.8 |
| Motion 15.0.2  |  30431 |    27735 |     2.0 |     8.2 |            26.7 |     109.7 |
| GSAP 3.15.1    |  27643 |    25046 |     2.3 |     0.3 |            17.5 |      74.2 |
| Anime.js 4.2.2 |  11106 |    10138 |     0.9 |     6.4 |            24.1 |      68.0 |

For the same 1,000 targets on [RC.30](https://github.com/rafaelaugustos/jolt/commit/0cbefddbb2db8b139abaab2d1765d2075bc370c1), Jolt measured 10,645 bytes gzip. Host load rose during that batch. The identical WAAPI control took 55.5 ms to first change there and 30.9 ms here. These runs cannot isolate a speedup between versions. The new driver adds 548 bytes gzip. The changes include [automatic cleanup after DOM removal](https://github.com/rafaelaugustos/jolt/blob/main/src/web/mounts.ts). The byte difference covers the whole driver. Compare scheduling, first change and whole-trial cost together. Framework mounting and npm download size are outside this test.

## While the main thread is busy {#busy-thread}

A programmatic call starts the motion. After two frames the page blocks JavaScript. Each cell shows **runs with movement / runs with enough evidence**, from three attempts. We require at least 3 px of travel between two interior frames, with 5 ms excluded at each edge. A separate moving marker confirms that fresh frames arrived. A dash means there were too few usable frames.

| Browser      |   Block | Sheet scroll | Sheet gestures | Carousel scroll | Carousel transform | Header auto | Header scheduler |
| ------------ | ------: | -----------: | -------------: | --------------: | -----------------: | ----------: | ---------------: |
| Chromium 156 |   50 ms |          2/2 |            0/2 |             2/2 |                1/1 |         3/3 |              0/3 |
| Chromium 156 |  100 ms |          3/3 |            0/3 |             3/3 |                3/3 |         3/3 |              0/3 |
| Chromium 156 |  300 ms |          3/3 |            0/3 |             3/3 |                3/3 |         3/3 |              0/3 |
| Chromium 156 |  500 ms |          3/3 |            0/3 |             3/3 |                3/3 |         3/3 |              0/3 |
| Chromium 156 | 1000 ms |          3/3 |            0/3 |             3/3 |                3/3 |         3/3 |              0/3 |
| WebKit 27.2  |   50 ms |            — |              — |               — |                  — |           — |                — |
| WebKit 27.2  |  100 ms |          3/3 |            0/3 |             3/3 |                3/3 |         3/3 |              0/3 |
| WebKit 27.2  |  300 ms |          3/3 |            0/3 |             3/3 |                3/3 |         3/3 |              0/3 |
| WebKit 27.2  |  500 ms |          3/3 |            0/3 |             3/3 |                3/3 |         3/3 |              0/3 |
| WebKit 27.2  | 1000 ms |          3/3 |            0/3 |             3/3 |                3/3 |         3/3 |              0/3 |
| Firefox 157  |   50 ms |            — |              — |               — |                  — |           — |                — |
| Firefox 157  |  100 ms |          3/3 |            0/3 |             3/3 |                0/3 |         0/3 |              0/3 |
| Firefox 157  |  300 ms |          3/3 |            0/3 |             3/3 |                0/3 |         0/3 |              0/3 |
| Firefox 157  |  500 ms |          3/3 |            0/3 |             3/3 |                0/3 |         0/3 |              0/3 |
| Firefox 157  | 1000 ms |          3/3 |            0/3 |             2/2 |                0/3 |         0/3 |              0/3 |

The scroll sheet advanced in all 38 usable runs. The gesture sheet stayed still in all 38. Of 270 attempts overall, 41 of the 50 ms tests lacked enough frames. In one 1,000 ms Firefox carousel run the marker did not advance enough to classify the result.

The sheet explicitly requests scroll snapping. The automatic header uses `ScrollTimeline` on Chromium and WebKit and falls back to the scheduler on Firefox. The transform carousel releases the drag controller before calling `animate()`. Its result cannot predict a live pointer drag. See the [recordings and separate touch and wheel tests](./web-native-scrolling#measurements). These samples show whether motion advanced during the captured span, without quantifying smoothness.

<Clip name="web-native-scrolling-header-chromium" :width="920" caption="Separate recording in Chromium 156 on macOS, original speed, synthetic touch. During the 2 s block at the end, the timeline header follows its list while the scheduler waits." />

## What else can keep moving? {#coverage}

- [Progress and parallax](./web-support) can follow a browser timeline when their channels qualify. Script observers and incompatible mappings need the scheduler. CSS sticky positioning can pin a header independently of its scripted effects.
- [Swipe dismissal](./web-native-scrolling) can use scroll snapping. Removing the row still needs the application callback. [Loaders](./loaders#busy-thread) have separate 300 ms tests, with a physical Android check still pending.
- [Page transitions](./web-parity) depend on routing and gesture handlers. [Virtualized lists](./web-collections) still need the host to render and recycle rows. Already scheduled transforms can advance independently of that work.

## Native evidence {#native}

An earlier [physical-device study](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-10-native-playback.md) timed a 200-row stagger from idle at 40.4–40.6 ms on an iPhone 17 Pro and 44.2 ms on a POCO M3 Pro 5G. The latter had one pair of runs. See the [Android UI-thread demo](./android-performance), [application comparison](./comparison) and [CPU and memory study](./performance-study). Those studies used different builds and devices. This lab did not measure battery use, run new phone tests or establish a matched native API ranking.

<Clip name="android-performance-compact" caption="Earlier Android 15 emulator demo. Compare normal playback, 300 ms on the JavaScript thread and the same work in a worker." />
