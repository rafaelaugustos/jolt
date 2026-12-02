# Shimmer

**Web support since RC.10:** these effects are also available through runtime/scoped methods in [`/web`](./web-effects). These APIs are included in RC.10.

Sweep a light band across a loading placeholder:

<Clip name="shimmer" caption="A shimmer over loading placeholders." />

```ts
import { shimmer } from '@rafaelaugusto/jolt'

const stopShimmer = shimmer(placeholder)
// Once the content is ready:
stopShimmer()
```

Pass a view or a ref holding one. Apply it to a container to sweep across all of its skeleton shapes together. The mask changes their opacity, so their colors and the background determine the contrast; light shapes on a dark background make a bright sweep.

## Timing

```ts
const stopShimmer = shimmer(placeholder, { duration: 2000 })
```

`duration` is milliseconds per sweep, including the band entering and leaving the view. The default is `1500`. It must be a positive finite number.

On iOS, a `CAGradientLayer` mask animates its `locations` in Core Animation. On Android, a drawable in the view's overlay applies the same mask with a `LinearGradient` that a `ValueAnimator` moves. Playback repeats natively on both, with no JavaScript callback per frame. Layout changes resize the mask without restarting the sweep.

## Cleanup

The returned function removes the shimmer and its listeners. Calling it again is harmless. Starting another shimmer on the same view replaces the previous one; its old cleanup function cannot stop the new effect.

Calls made before loading wait for the view and a nonzero layout. Unloading the view removes the native mask and accessibility observer; loading it again starts a new sweep. This also handles backgrounding and returning to the app. Call the returned function to end shimmer permanently, including while the view is unloaded.

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import { shimmer } from '@rafaelaugusto/jolt'

const placeholder = ref()
let stop: (() => void) | undefined

onMounted(() => {
  stop = shimmer(placeholder.value)
})
onUnmounted(() => stop?.())
</script>

<template>
  <StackLayout ref="placeholder" />
</template>
```

Existing masks, including NativeScript clip paths, stay in place. Cleanup removes only Jolt's gradient. Shimmer does not change the view's opacity, transform, interaction or accessibility properties. Use `stopShimmer()` to stop it; `stop(view)` controls `animate()` tracks.

## Pause and resume {#pause-and-resume}

The returned cleanup is also a handle, so a sweep can wait while its screen is cached or covered:

```ts
const placeholder = shimmer(card)
placeholder.pause()
placeholder.play()
placeholder()
```

<Clip name="effect-handles-ios" caption="iPhone 17 Pro simulator, iOS 26.2: Pause holds the shimmer, the loader, the text entrance and the rolling number on the same frame; Play continues them." />

<Clip name="effect-handles-android" caption="Android 16 (API 36) emulator: Pause holds the shimmer, the loader, the text entrance and the rolling number on the same frame; Play continues them. Real ADB taps, original speed; not physical-device evidence." />

`pause()` holds the sweep on its current frame and `play()` continues from there. `suspend()` and `resume()` are the same hold for an owner such as a cached screen; the sweep runs only when neither holds it. `paused`, `suspended` and `disposed` report the state, and `cancel()` and `dispose()` do what calling the handle does. A hold requested before the view loads applies when the sweep starts and survives an unload and reload.

`scope.add(shimmer(view))` lets a motion scope pause the sweep during suspension and remove it on disposal. iOS freezes the mask's clock and Android pauses its animator.

## Compatibility

**Source follow-up to RC.18.4, not yet published.** Android draws the same sweep, with the same option and default, once the app is rebuilt with this version's native code. Without that code, `shimmer()` returns an inert handle that is already `disposed`.

<Clip name="shimmer-android" caption="Android 16 (API 36) emulator: the band sweeps the skeleton card, follows a resize, Stop restores the card and Start sweeps again. Real ADB taps, original speed; not physical-device evidence." />

The band is drawn in the view's overlay, so the view keeps its background drawable, foreground, borders, clipping and any `RenderEffect`. Nothing is replaced; a blur `RenderEffect` also softens the band, because it applies to everything the view draws. The mask needs the view's content in an offscreen layer: a view whose layer type is none gets a hardware layer while the sweep runs, and cleanup, unloading or Reduce Motion set it back. A view that already has a hardware or software layer keeps it.

The animator stops while the view is not drawn: hidden, detached or in a stopped activity. Unloading, which NativeScript also does when the app goes to the background, removes the overlay, and loading starts a new sweep. An animator duration scale of zero (Remove animations) counts as Reduce Motion, including when it is switched on while the sweep runs.

With Reduce Motion enabled, the placeholder stays static at its normal opacity. Changing that preference while shimmer is active removes or resumes the sweep automatically.
