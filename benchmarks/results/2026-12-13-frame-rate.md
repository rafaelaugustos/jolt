# Frame rate per animation — December 13, 2026

[#638](https://github.com/rafaelaugustos/jolt/issues/638): every Jolt animation on iOS asks for 80–120 Hz, however slowly it moves. `configure({ frameRate: 'motion' })` lets each animation ask for the rate its motion needs, using its fastest stretch:

| Motion                                                                    | iOS               | Android 15+ |
| ------------------------------------------------------------------------- | ----------------- | ----------- |
| Over 240 DIP/s, or scale/rotate on a view without a size                  | 80–120 Hz, as now | `HIGH`      |
| 30–240 DIP/s                                                              | 30–60 Hz          | `NORMAL`    |
| Up to 30 DIP/s                                                            | 15–30 Hz          | `LOW`       |
| Opacity, shadow opacity or color changing up to its full range per second | 15–30 Hz          | `LOW`       |
| Faster opacity, shadow opacity or color                                   | 30–60 Hz          | `NORMAL`    |

The speed limits keep each frame's step at most 1 DIP at 30 Hz and 4 DIP at 60 Hz (`frameRateSpeeds` in `src/core/frame-rate.ts`). iOS sets `preferredFrameRateRange` on each Core Animation animation. Android calls `View.setRequestedFrameRate` with the highest tier among a view's running animations and restores the view's own request when the last one ends. Browsers have no frame-rate request API.

**Power was not measured on a physical phone**, and the maintainer [removed that measurement and the stepping recordings from the acceptance](https://github.com/rafaelaugustos/jolt/issues/638#issuecomment-7687390443): `'motion'` stays opt-in and `'maximum'` stays the default, so no default depends on them. The iPhone 17 Pro was charging throughout. On a physical POCO M3 Pro 5G the categories reached SurfaceFlinger but the panel stayed at 90 Hz under both policies (see below). What the iPhone did show is that iOS already lowers the default for slow content: under the default 80–120 Hz request, its panel drew the lab's six slow loops at 48 Hz. A first version that pinned each tier to one rate (30–30 or 60–60 Hz) made it draw at 60 Hz, more often than the default. The tiers now prefer their rate and let iOS go down to half of it, which gave the same 48 Hz as the default. `'maximum'` stays the default.

## Physical iPhone 17 Pro

iPhone 17 Pro, iOS 27.3, ProMotion, Release build of the demo with `CADisableMinimumFrameDurationOnPhone`. For each run, the frame-rate lab opens under one policy, waits 15 s, then Instruments records 60 s with the Power Profiler, Display and Thermal State instruments over all processes. [`frame-rate-power-ios.py`](../frame-rate-power-ios.py) reads the traces. Thermal state stayed Nominal.

| Policy                  | Ranges asked for         | Display vsync rate per run      | Surfaces displayed per second |
| ----------------------- | ------------------------ | ------------------------------- | ----------------------------- |
| `maximum` (default)     | 80–120 Hz for every loop | 48.0, 49.7, 48.0, 47.9, 47.9 Hz | 47.3, 45.1, 47.3, 47.2, 47.1  |
| `motion`, pinned ranges | 30–30 Hz and 60–60 Hz    | 59.9, 59.9, 60.0 Hz             | 59.0, 59.1, 59.1              |
| `motion`, ranges now    | 15–30 Hz and 30–60 Hz    | 48.0, 48.0 Hz                   | 47.2, 47.2                    |

The vsync rate counts the display's vsync events; under `maximum` almost every interval was 20.8 ms, under pinned `motion` 16.7 ms. The lab read back what each loop asked for through the accessibility tree: Float, Breathe, Pulse and Tint asked for 30 Hz and Drift and Spin for 60 Hz, as on the emulator.

The Power Profiler marked every run as charging. While charging, its system power level reads 0 %/hr and it recorded no per-process power impact, so these traces carry no power figure. Summaries: [pinned ranges](./frame-rate/iphone-17-pro-fixed-ranges.json) and [ranges now](./frame-rate/iphone-17-pro-relaxed-ranges.json).

These loops are all slow. Content that the default draws at 120 Hz but that moves at 30–240 DIP/s is where `'motion'` could save frames; this lab doesn't contain such a loop yet.

## Physical POCO M3 Pro 5G

POCO M3 Pro 5G, LineageOS 23.2 (Android 16, API 36), 90 Hz panel, plugged in, adaptive brightness and battery saver off. Release build of the demo under its own application ID. [`frame-rate-android.py`](../frame-rate-android.py) `check` opened the lab under each policy and, after 10 s, read what each loop asked for (from the lab's log), the frames the app drew in 10 s (`gfxinfo` total frames after a reset), the display mode five times, and the vote SurfaceFlinger held for the window. The lab has a seventh loop for this check, Glide (`x` −60 → 60, 1.5 s, ease-in-out, reversing), which moves at 30–240 DIP/s.

| Loops                       | Policy    | Asked for           | SurfaceFlinger vote | Display | Frames in 10 s |
| --------------------------- | --------- | ------------------- | ------------------- | ------- | -------------- |
| All seven                   | `maximum` | default (no call)   | `HighHint`          | 90 Hz   | 905            |
| All seven                   | `motion`  | 4 `LOW`, 3 `NORMAL` | `Normal`            | 90 Hz   | 904            |
| Float, Breathe, Pulse, Tint | `maximum` | default             | `HighHint`          | 90 Hz   | 905            |
| Float, Breathe, Pulse, Tint | `motion`  | 4 `LOW`             | `Low`               | 90 Hz   | 909            |

The requests reach SurfaceFlinger as categories, but this phone has no adaptive refresh rate and SurfaceFlinger reports `frame_rate_category_mrr` as false, so it doesn't apply categories to pick among the panel's modes: the display stayed at 90 Hz and the app drew about 90 frames per second whatever the policy. Summaries: [all loops](./frame-rate/poco-m3-pro-5g-all-loops.json) and [slow loops only](./frame-rate/poco-m3-pro-5g-slow-loops.json). The check also saved 10 s screen recordings, which aren't committed; they show the requests, not the panel's steps.

## Android 15 emulator

The demo's frame-rate lab (`--es frame-rate-lab true --es frame-rate motion`) plays six loops and reads back each tile's `getRequestedFrameRate()` 120 ms after the loops start. Android 15 (API 35) `google_apis` arm64 emulator, `pixel_7` profile, 60 Hz:

| Loop    | Animation                                         | `motion` | `maximum`         |
| ------- | ------------------------------------------------- | -------- | ----------------- |
| Float   | `y` 0 → 14, 1.6 s, ease-in-out, reversing         | `LOW`    | default (no call) |
| Breathe | `opacity` 1 → 0.55, 1.4 s, ease-in-out, reversing | `LOW`    | default           |
| Pulse   | `scale` 1 → 1.08, 1.2 s, ease-in-out, reversing   | `LOW`    | default           |
| Drift   | `x` −24 → 24, 2.4 s, ease-in-out, reversing       | `NORMAL` | default           |
| Spin    | `rotate` 0 → 360, 8 s, linear                     | `NORMAL` | default           |
| Tint    | `backgroundColor`, 2 s, ease-in-out, reversing    | `LOW`    | default           |

`'maximum'` makes no request on Android, which keeps the behavior from before this change. The emulator's display has a single 60 Hz mode (`dumpsys display`), so these readbacks show which requests are made, not what they save.

## Not measured

Neither item below is part of the acceptance any more. The [power run](../device-lab.md#frame-rate-power-runs-on-battery) stays in the demo so they can be measured later.

- **Physical iPhone power**: repeat the runs above on battery. The Power Profiler template alone fails with "Location Energy Model doesn't support profiling All Processes", so record with `--instrument 'Power Profiler' --instrument 'Display'` instead. Over Wi-Fi, `xctrace` listed the iPhone 17 Pro as offline, so a run on battery has no working recording method yet.
- **Physical Android power**: the lab's power run samples the fuel gauge on the phone itself once a second. A short check with `dumpsys battery unplug` while USB stayed connected exercised the schedule and the summary; its readings are not a battery measurement. On the POCO, whose panel stayed at 90 Hz under both policies, a power difference would come from the app's own work rather than the display rate.
- **Stepping**: `testFrameRateCapture` recorded the lab on the iPhone with ReplayKit under both policies (`configure-frame-rate-ios.mp4` in the guides). ReplayKit writes about 60 distinct frames per second whatever rate the panel runs at, so the recording shows the requests and the motion, not the panel's steps. Stepping at 30 Hz needs a high-speed camera or a slow-motion recording of the screen.
