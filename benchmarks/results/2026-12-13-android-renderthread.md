# Android RenderThread paths during busy JavaScript — 2026-12-13

Research for [#639](https://github.com/rafaelaugustos/jolt/issues/639). The API matrix comes from Android emulators. The 300 ms busy test was then repeated on a [physical phone](#physical-phone) for every path, with the same outcome: every path the emulators found viable kept moving while JavaScript blocked the main thread, and every main-thread path stopped.

Emulators: Google APIs ARM64 system images on Android Emulator 37.3.10, `pixel_6` profile (1080×2400, 60 Hz), host GPU, on an Apple M4 Max with macOS 26.6.2. The host was shared with other builds during the runs (one-minute load average 41–64 on 16 cores, recorded per trial in pass 2), which shows up as recording stalls in every tile, controls included.

| API | Release | Build fingerprint                                                         |
| --: | ------- | ------------------------------------------------------------------------- |
|  26 | 8.0.0   | `google/sdk_gphone_arm64/generic_arm64:8.0.0/OSR1.180418.028.A3/10734686` |
|  30 | 11      | `google/sdk_gphone_arm64/emulator_arm64:11/RSR1.240422.006/12134477`      |
|  34 | 14      | `google/sdk_gphone64_arm64/emu64a:14/UE1A.230829.050/12077443`            |
|  37 | 17      | `google/sdk_gphone64_arm64/emu64a:17/CE2A.260420.051.A3/16571990`         |

App: release build with production JavaScript and no HMR, from clean commit `27edf400`, Jolt 0.1.0-rc.23, NativeScript Core 9.1.4, Android runtime 9.1.1, target SDK 36, minimum SDK 24, Animator duration scale 1x. Two passes of six trials per API level (24 idle and 24 blocked trials in all). The [method](../android-renderthread.md) describes the screen, the recording and the analysis. Summaries per trial, the hidden-API report and logcat lines are in the [JSON](./2026-12-13-android-renderthread.json); per-frame change counts around each window are in the [CSV](./2026-12-13-android-renderthread.csv).

## RenderNodeAnimator reachability

The probe looks up the classes and members with plain reflection, with StrictMode's non-SDK detection installed on API 28 and later. No restriction bypass was tried.

| API | `android.view.RenderNodeAnimator`                                                                                                                      | `android.graphics.animation.RenderNodeAnimator`           | ART hidden-API log                                           | Result                                                 |
| --: | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------ |
|  26 | Class, `(int, float)` constructor, `setTarget(View)`, `setStartValue`, `ROTATION` all reachable                                                        | Absent                                                    | None (restrictions start in API 28)                          | Animates; `View.getRotation()` reads 360 after it ends |
|  30 | Class present, subclass of the graphics class; constructor, `setTarget(View)` and `ROTATION` missing (`NoSuchMethodException`, `NoSuchFieldException`) | Present; only the public `Animator` overrides are visible | `blacklist, reflection, denied`                              | Not reachable; the tile never moves                    |
|  34 | Same as API 30                                                                                                                                         | Same as API 30                                            | `blocked, reflection, denied`                                | Not reachable                                          |
|  37 | Same as API 30                                                                                                                                         | Same as API 30                                            | `api=blocked … TargetSdkVersion=36 using reflection: denied` | Not reachable                                          |

On API 30, 34 and 37 StrictMode reported the same seven non-SDK accesses each run. The members are on the blocked list, which ART enforces regardless of the app's target SDK, so lowering the target would not help. API 27–29 were not tested.

## Busy test

Six blocked trials per level. Each cell gives the median of the longest span without a visible change inside the blocked window, and how many of the six trials kept changing (a still span of at most half the window). The window is where Jolt's `ObjectAnimator` spin stood still; its median length is in the first row.

| Tile                               |          API 26 |         API 30 |          API 34 |          API 37 |
| ---------------------------------- | --------------: | -------------: | --------------: | --------------: |
| Blocked window (median)            |          302 ms |         320 ms |          356 ms |          325 ms |
| Jolt spin · `ObjectAnimator`       |  302 ms · 0 / 6 | 320 ms · 0 / 6 |  356 ms · 0 / 6 |  325 ms · 0 / 6 |
| Circular reveal · public control   | 51.5 ms · 5 / 6 |  55 ms · 6 / 6 | 68.5 ms · 6 / 6 |   57 ms · 4 / 6 |
| RenderNodeAnimator · reflection    | 51.5 ms · 5 / 6 |  not reachable |   not reachable |   not reachable |
| AnimatedVectorDrawable             | 51.5 ms · 5 / 6 |  55 ms · 6 / 6 | 68.5 ms · 6 / 6 |   57 ms · 4 / 6 |
| TextureView · producer thread      |  302 ms · 0 / 6 | 320 ms · 0 / 6 |  356 ms · 0 / 6 |  325 ms · 0 / 6 |
| SurfaceView · producer thread      | 39.5 ms · 6 / 6 |  64 ms · 5 / 6 | 71.5 ms · 6 / 6 |   56 ms · 6 / 6 |
| RuntimeShader · View               |         API 33+ |        API 33+ |  356 ms · 0 / 6 |  325 ms · 0 / 6 |
| RuntimeShader · SurfaceView thread |         API 33+ |        API 33+ | 74.5 ms · 6 / 6 | 64.5 ms · 6 / 6 |
| AnimatedImageDrawable              |         API 28+ |  72 ms · 5 / 6 | 70.5 ms · 6 / 6 | 79.5 ms · 4 / 6 |

Before the work, every tile whose API exists kept changing, except RenderNodeAnimator on API 30 and later, which never moved. The two exceptions are recording stalls: in those trials the recording captured only 3 and 8 frames in the 400 ms before the work. The producer threads drew in every trial, on thread IDs different from the main thread's; the RuntimeShader View drew on the main thread.

The trials that missed the half-window mark are host stalls, not the blocked thread. In each of them the circular reveal control also paused, for 174–362 ms, and three of the four windows grew past the 300 ms of work (397, 522 and 540 ms). Idle trials show stalls of the same kind, up to 209 ms. The main-thread tiles, in contrast, stood still for the whole window in all 24 blocked trials.

![Three frames from one blocked API 34 trial, about 110 ms apart: the Jolt spin, RenderNodeAnimator, TextureView and RuntimeShader View tiles stay put while the reveal, vector drawable and both SurfaceView tiles advance. The GIF moves about 5 px between these frames.](./2026-12-13-android-renderthread.png)

## Physical phone

POCO M3 Pro 5G (M2103K19PG, MediaTek Dimensity 700), LineageOS 23.2 (Android 16, API 36, build `BP4A.251205.006`), 1080×2400 LCD at 90 Hz, connected over USB with the screen kept on. Release build with production JavaScript from clean commit `3de33c0d` (Jolt 0.1.0-rc.27, NativeScript Core 9.1.4, Android runtime 9.1.1, target SDK 36), installed under its own application ID. Three passes of the same six trials, so 9 blocked and 9 idle trials, recorded with `adb shell screenrecord` at the screen's resolution. The recorder wrote a frame every 16.8 ms at the median (5th–95th percentile 9.7–33.8 ms), so still spans under about 40 ms are recording cadence, not pauses. The recording runs on the phone; the Mac's load average (130–800 during the runs) only delays the adb commands between trials.

| Tile                               | Blocked: median still · kept changing | Longest still, blocked | Idle: median still · kept changing |
| ---------------------------------- | ------------------------------------: | ---------------------: | ---------------------------------: |
| Blocked window (median, range)     |                      299 ms (262–320) |                      — |                             300 ms |
| Jolt spin · `ObjectAnimator`       |                        299 ms · 0 / 9 |                 320 ms |                      25 ms · 9 / 9 |
| Circular reveal · public control   |                         31 ms · 9 / 9 |                  57 ms |                      25 ms · 9 / 9 |
| RenderNodeAnimator · reflection    |                         not reachable |          not reachable |                      not reachable |
| AnimatedVectorDrawable             |                         31 ms · 9 / 9 |                  57 ms |                      25 ms · 9 / 9 |
| TextureView · producer thread      |                        299 ms · 0 / 9 |                 320 ms |                      69 ms · 9 / 9 |
| SurfaceView · producer thread      |                         25 ms · 9 / 9 |                  29 ms |                      40 ms · 9 / 9 |
| RuntimeShader · View               |                        299 ms · 0 / 9 |                 320 ms |                      26 ms · 9 / 9 |
| RuntimeShader · SurfaceView thread |                         25 ms · 9 / 9 |                  43 ms |                      40 ms · 9 / 9 |
| AnimatedImageDrawable              |                         53 ms · 9 / 9 |                  68 ms |                      55 ms · 9 / 9 |

On the phone `RenderNodeAnimator` is blocked as on API 30–37 (`api=blocked … TargetSdkVersion=36 using reflection: denied`, the same seven StrictMode reports). The producer threads drew on thread IDs different from the main thread's in every trial, 71–130 frames each per 1.8 s trial, and the RuntimeShader View drew on the main thread. The GIF advances 30 frames a second, and at the recorder's cadence its still spans are about the same blocked (53 ms) as idle (55 ms). Unlike the emulators, no trial on the phone had a recording stall, so all nine blocked trials of every viable path kept changing.

![Three frames from one blocked trial on the POCO M3 Pro 5G, about 110 ms apart: the Jolt spin, RenderNodeAnimator, TextureView and RuntimeShader View tiles stay put while the reveal, vector drawable and both SurfaceView tiles advance.](./2026-12-13-android-renderthread-phone.png)

Per-trial summaries, the hidden-API report and the per-frame change counts are in the [phone JSON](./2026-12-13-android-renderthread-phone.json) and [CSV](./2026-12-13-android-renderthread-phone.csv), pooled by [`android-renderthread-summary.py`](../android-renderthread-summary.py).

## Decision

**View property animation stays on the main thread.** Jolt's general driver animates transforms, opacity and colors through `ObjectAnimator`, which stops while JavaScript blocks, and there is no public RenderThread animator for view properties. `RenderNodeAnimator` works on API 26 but is blocked on API 30, 34 and 37 whatever the target SDK, so it can't be a backend: on current Android it would always take the fallback, which is the existing driver. Moving CPU work to a [worker](../android-busy.md) remains the mitigation. For the general RenderThread backend that [#405](https://github.com/rafaelaugustos/jolt/issues/405) left open, the answer is no.

**Already off the main thread:** `reveal()`, through the public `ViewAnimationUtils.createCircularReveal`.

**Viable for self-contained effects, measured on emulators and on a physical phone; each is a separate follow-up, not part of this research:**

- _Indefinite vector loaders and icon animations_ with `AnimatedVectorDrawable` (RenderThread from API 25; kept moving on 26, 30, 34, 37 and the phone). Its animators come only from compiled `animated-vector` resources: there is no public API to build one from values at runtime. Jolt would ship fixed recipes as resources, adjustable through tint and size, not arbitrary keyframes. Starting and stopping still go through the main thread. Android `loader()` is the first candidate: [#679](https://github.com/rafaelaugustos/jolt/issues/679).
- _Looping animated images_ (GIF, animated WebP) with `AnimatedImageDrawable` on API 28 and later. Kept moving on 30, 34, 37 and the phone; not available on 26.
- _Effects that own their rectangle_ (particles, animated gradients and shader backgrounds) drawn by a Java renderer on a `SurfaceView` thread with `lockHardwareCanvas()`, and with `RuntimeShader` there on API 33 and later. The plain producer kept moving on all four levels and the phone, the shader producer on 34, 37 and the phone. The surface is a separate layer: by default it sits behind the window, which punches a hole for it, so it suits opaque, rectangular effects rather than decorations blended into a view. Its frames must come from code off the main thread, such as a Java renderer; main-thread JavaScript can't feed them.

**Stays on the main thread:**

- `TextureView`, even fed by another thread: it froze for the whole window on every level. A new frame reaches the screen only when the main thread redraws the view; TextureView's frame-available listener runs on the main thread's handler.
- `RuntimeShader` and Canvas drawing on ordinary Views, which need an invalidation per frame. This includes Jolt's current Android loaders, shimmer, animated gradients, image effects and particles (`LoopLayer`, `GradientLayer`, `ImageEffect`, `ParticleEmitter`), which drive themselves with `ValueAnimator` or `Choreographer` on the main thread.

## Not measured

- Physical phones other than the POCO M3 Pro 5G, and a physical phone on API 26–35.
- API 27–29 and 31–33, 35 and 36. On 28 and 29 `RenderNodeAnimator`'s list could differ; it would not change the decision, since current Android blocks it.
- RenderThread frame pacing, presentation latency, power and memory. The recordings show whether a tile changed on screen, not how smoothly.
