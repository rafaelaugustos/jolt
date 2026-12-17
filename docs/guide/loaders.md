# Loaders

**Web support since RC.10:** these effects are also available through runtime/scoped methods in [`/web`](./web-effects). These APIs are included in RC.10.

Add a loading indicator to an empty view:

<Clip name="loaders" caption="Dots, bars and a ring." />

```ts
import { loader } from '@rafaelaugusto/jolt'

const stopLoading = loader(slot, {
  style: 'dots',
  color: '#71717a',
  size: 48,
  duration: 1200,
})

stopLoading() // when the content is ready
```

The indicator stays centered in the target. It uses a `CAReplicatorLayer` with one animated source layer: three pulsing dots, five equalizer bars, or twelve fading dots around a ring. Core Animation plays the loop without JavaScript callbacks per frame or additional NativeScript views. On Android one overlay drawable uses the same geometry without extra views or per-frame JavaScript callbacks.

## Options

| Option     | Default     | Meaning                                                               |
| ---------- | ----------- | --------------------------------------------------------------------- |
| `style`    | `'dots'`    | `'dots'`, `'bars'` or `'ring'`.                                       |
| `color`    | `'#71717a'` | A NativeScript color string.                                          |
| `size`     | `48`        | Maximum width and height in DIPs. Shrinks to fit the target's bounds. |
| `duration` | `1200`      | Milliseconds per cycle.                                               |

Size and duration must be positive finite numbers. Invalid options throw before replacing an existing loader. The indicator follows layout changes without restarting its animation.

The target needs a nonzero width and height; the loader does not give it an intrinsic size. It adds a layer without changing existing content, masks, transforms or hit testing. An empty `GridLayout` makes a suitable slot. Existing clipping still applies.

```vue
<GridLayout ref="slot" width="80" height="64" accessibilityLabel="Loading results" />
```

Set an accessible label or provide a nearby loading status in the app. Decorative layers do not create accessibility elements, and Jolt leaves the target's accessibility settings unchanged.

## Cleanup and lifecycle

`loader()` accepts a view or a ref holding one and returns an idempotent cleanup function. Starting another loader on the same target replaces the previous one. An older cleanup function cannot remove its replacement. Use the returned function to stop the loader; `stop(view)` controls `animate()` tracks.

Calls made before loading wait for a window and a nonzero layout. Unloading, including when the app goes into the background, removes the native layers and the Reduce Motion observer. Loading recreates the indicator. A zero-size target temporarily removes it until a usable layout returns.

Explicit cleanup removes the listeners too and prevents any restart. Keep the function and call it when the owning component is disposed.

## Pause and resume {#pause-and-resume}

The returned cleanup is also a handle:

```ts
const busy = loader(indicator, { style: 'dots' })
busy.pause()
busy.play()
busy()
```

`pause()` holds the indicator on its current frame and `play()` continues without restarting the cycle. `suspend()` and `resume()` are the same hold for an owner such as a cached screen, and the indicator runs only when neither holds it. `paused`, `suspended` and `disposed` report the state. A hold requested before the target loads applies when the indicator is created.

Adopt it with `scope.add(loader(view))` to pause it during a scope suspension and remove it on disposal. iOS holds the replicator clock. Android holds the current pose using a seekable animator.

## Reduce Motion and platforms

With Reduce Motion enabled, the dots, bars or ring remain visible without animation. The loader responds to preference changes while it is loaded, resuming motion if the setting is disabled.

**Since 0.1.0-rc.19.** Android draws dots, bars and the ring with the same options and defaults once the app is rebuilt with this version's native code; without that code, `loader()` returns an inert handle that is already `disposed`. The indicator is drawn in the target's overlay, above its children, and the target keeps its background drawable, foreground, layer type and any `RenderEffect`. The animator stops while the target is not drawn: hidden, detached or in a stopped activity. An animator duration scale of zero (Remove animations) counts as Reduce Motion, including when it is switched on while the loader runs.

<Clip name="loaders-android" caption="Android 16 (API 36) emulator: dots, bars and ring in their requested colors, fitted into 28 DIP slots and back, then stopped and started again. Real ADB taps, original speed; not physical-device evidence." />

## When JavaScript is busy {#busy-thread}

After rebuilding, hardware-accelerated Android views on API 25+ use an `AnimatedVectorDrawable` for the default 1,200 ms cycle. Tint and bounds follow color and size. Other durations, API 24, software rendering and missing resources use the UI thread’s `ValueAnimator`. Only the running vector loop is independent. Starting, stopping and pausing must wait for the UI thread. Android cannot seek the vector, so a pause or loss of visibility transfers its estimated phase to the UI animator. Playback returns to the vector at the next cycle boundary after resuming.

In six 300 ms JavaScript blocks on an Android 16 emulator, all three vector indicators changed in every sampled window. The 1,201 ms controls stayed still. The existing Web indicators changed in all six windows in each of Chromium, Firefox and WebKit while a JavaScript frame callback control stood still. These samples show visible progress. They do not measure smoothness on a phone.

<Clip name="loader-busy-emulator" caption="Android 16 emulator, release build. The amber marker precedes each 300 ms block. Watch the upper row and compare it with the UI thread controls below. Physical phone verification is pending." />
