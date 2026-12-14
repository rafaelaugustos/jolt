# Time scale and reduced motion

`configure()` changes global settings. Each one applies to animations that start after the call; what is already playing keeps its timing. Invalid values throw before anything changes.

<Clip name="tuning" caption="The playground at one fifth of the speed." />

```ts
import { configure } from '@rafaelaugusto/jolt'

configure({ timeScale: 0.2 }) // everything five times slower
configure({ reducedMotion: 'always' }) // transforms jump, opacity still fades
```

## Time scale

Tuning a spring at full speed is guesswork. Slow everything down instead:

```ts
configure({ timeScale: 0.2 })
configure({ timeScale: 1 }) // back to normal
```

The time scale must be a positive finite number. It stretches the whole timeline of every engine animation: durations, delays, stagger, repeats, spring settling time, decay and sequence positions. `animate()`, `decay()`, `sequence()`, `press()`, `scrollLinked()` and `animateText()` all follow it, on iOS and Android alike, because Jolt computes the curve in JavaScript and hands the platform its duration.

```ts
configure({ timeScale: 0.5 })
const animation = animate(card, { x: 100 }, { duration: 300, delay: 100 })
animation.duration // 800: the delay and the motion both doubled
```

The trajectory stays the same, only slower. Keyframes are sampled per second of playback, so a slowed spring keeps its detail near its overshoot. An animation that interrupts a slowed one still starts from the value on screen, at the velocity on screen. `progress` keeps running from 0 to 1; `duration` reports the stretched milliseconds.

Scroll-linked animations set progress from the scroll offset, so their appearance does not change. Haptic points are fractions of the timeline and move with it.

Native loops keep their own timing: [shimmer](./shimmer), [loaders](./loaders), [liquid images](./liquid), [particles](./particles), [SF Symbol effects](./symbol-effects) and [circular reveals](./reveal). Platform animations outside Jolt are untouched too.

The iOS Simulator's Slow Animations setting only slows Core Animation, and Android has no per-app equivalent. The time scale is the same on both platforms and works on devices, which is what makes it useful for comparing them.

## Reduced motion

iOS has Reduce Motion and Android has Remove animations. Jolt follows them by default:

```ts
configure({ reducedMotion: 'user' }) // the default: follow the platform setting
configure({ reducedMotion: 'always' }) // reduce regardless, to check the result
configure({ reducedMotion: 'never' }) // play everything
```

With reduced motion, translation, scale, rotation, [motion paths](./paths), [corners, borders and shadows](./decorations) and [decay](./decay) jump to their end values instead of animating. Opacity and [colors](./colors) still animate, the way Framer Motion handles it, so content keeps fading in and out. Nothing about the API changes: `finished` resolves with `true`, a sequence moves on to its next step at once, `press()` snaps, and a staggered group lands together.

```ts
await animate(card, 'fadeInUp') // the card is in place, the fade still plays
```

Infinite repeats and the attention presets stay at rest instead of looping. The preference is read when each animation starts, so a change applies from the next one. Effects that check the platform on their own follow the same preference, including `always` and `never`: [text](./text), [shimmer](./shimmer), [loaders](./loaders), [liquid images](./liquid), [particles](./particles), [SF Symbol effects](./symbol-effects) and [circular reveals](./reveal).

On iOS the setting comes from `UIAccessibilityIsReduceMotionEnabled()`. On Android, Remove animations sets the animator duration scale to zero, which Jolt reads through `ValueAnimator.areAnimatorsEnabled()` on Android 8 and later, and from the global setting before that.

## Reading the preference

A screen can do more than skip motion: show a still illustration, or drop a splash entirely. Read the same preference Jolt uses:

```ts
import { onReducedMotion, reducedMotion } from '@rafaelaugusto/jolt'

reducedMotion() // true or false, right now
const off = onReducedMotion((reduced) => {
  // called with the new value when it changes
})
off()
```

`reducedMotion()` reports what Jolt applies: the platform setting with `user`, `true` with `always`, `false` with `never`. `onReducedMotion()` calls back only when that value changes, from `configure()` or from the platform. On iOS the change arrives right away, through Reduce Motion's notification, including toggles from Control Center. The general Android observer checks again when the app returns to the foreground. [Particles](./particles#platforms-and-timing) also observe animator scale natively: changing it to zero cancels active effects immediately, including when Jolt's preference is `never`.

In Vue, [`useReducedMotion()`](./vue#reduced-motion) gives a ref that stays up to date until the component unmounts.

To play everything and still decide yourself, choose `never` and read the platform setting in the app.

## Frame rate {#frame-rate}

By default every Jolt animation asks for the screen's top rate, up to 120 Hz on a ProMotion iPhone. A slow loop or a long fade doesn't need that many frames. `frameRate: 'motion'` lets each animation ask for the rate its motion needs:

```ts
configure({ frameRate: 'motion' }) // the default is 'maximum'
```

Jolt reads the fastest stretch of each sampled curve, so an eased or spring curve is judged by its peak speed, not its average:

| Motion                                                                         | iOS request              | Android request |
| ------------------------------------------------------------------------------ | ------------------------ | --------------- |
| Moves faster than 240 DIP/s, or scales or rotates a view that has no size yet  | 80–120 Hz, as by default | `HIGH`          |
| Moves at 30–240 DIP/s                                                          | 30–60 Hz                 | `NORMAL`        |
| Moves at up to 30 DIP/s                                                        | 15–30 Hz                 | `LOW`           |
| Opacity, shadow opacity or a color changing by up to its full range per second | 15–30 Hz                 | `LOW`           |
| Opacity, shadow opacity or a color changing faster                             | 30–60 Hz                 | `NORMAL`        |

Translation and the decorations measured in DIPs (corner radius, border width, shadow radius and offset, elevation) count their own change. A scale counts half of the view's width or height per unit, and a rotation counts the distance its corner travels, so both use the laid-out size when the animation starts. Colors count their largest channel change. The thresholds keep each frame's step at most 1 DIP at 30 Hz and 4 DIP at 60 Hz.

Every animation is judged on its own. On iOS each Core Animation animation carries its own `preferredFrameRateRange`: a lower tier prefers 60 or 30 Hz and lets the system go down to half of that, and the system draws at the fastest rate any visible animation asks for. On Android the request belongs to the view: a view asks for the highest tier among its playing animations and gets its own request back when the last one ends or stops. Gestures, scrolling and animations outside Jolt keep their own rates, and each platform can still choose a lower rate for power, heat or accessibility.

The request needs iOS 15 or Android 15 (API 35). Earlier versions ignore it. Rates above 60 Hz on an iPhone also need [`CADisableMinimumFrameDurationOnPhone`](./install#promotion-on-ios). Browsers have no API that asks for a frame rate: `requestAnimationFrame` and Web Animations follow the display, so the Web runtime has no `frameRate` setting.

<Clip name="configure-frame-rate-ios" :width="420" caption="Physical iPhone 17 Pro, taps driven by XCTest: the frame-rate lab under maximum, then motion, with the rate each loop asks for under its name. ReplayKit records at 60 frames per second, so the clip shows the requests, not the rate the panel chose." />

`'maximum'` stays the default and `'motion'` stays opt-in, because no physical phone has shown `'motion'` saving frames or power yet. On a physical iPhone 17 Pro, iOS already drew the demo's six slow loops at about 48 Hz under the default, and `'motion'` drew them at the same rate. Power couldn't be read there because the phone was charging. On a physical POCO M3 Pro 5G (Android 16), the requests reached the system, but that phone has no adaptive refresh rate: its 90 Hz panel stayed at 90 Hz and the app drew about 90 frames per second under both policies. On an Android 15 emulator, the demo's frame-rate lab requested `LOW` for its slow float, breathe, pulse and tint loops and `NORMAL` for its drift and spin loops. An emulator shows which requests are made, not what they save.
