# Jolt for NitroUI

The beta runs on the official NitroUI React renderer (SDK 0.4.0) and NitroUI Vue 0.4.0 (SDK 0.3.0). Both use the same native module. Jolt samples a curve once per property and plays it through Core Animation on iOS and ObjectAnimator on Android.

## Install the beta

Install the beta from npm in your NitroUI app, prepare the native bindings and rebuild the iOS or Android target.

```sh
bun add @rafaelaugusto/jolt-nitro@0.1.0-beta.1
bun run nitro-ui prepare
```

To try local changes, run the first two commands below in the Jolt checkout. Run the last two in your NitroUI app, then rebuild the native target.

```sh
npm ci
npm pack ./packages/nitro --pack-destination /tmp

# NitroUI app
bun add /tmp/rafaelaugusto-jolt-nitro-0.1.0-beta.1.tgz
bun run nitro-ui prepare
```

## Target a mounted view

In React, attach the callback ref to the native View. In Vue, pass its template ref to the composable. Both bindings dispose the old owner when a target is removed or replaced.

::: code-group

```tsx [React]
import { useEffect } from 'react'
import { View } from 'nitro-ui-renderer'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/react'

function Card() {
  const { ref, motion } = useNitroMotion()
  useEffect(() => {
    motion.current?.preset('popIn')
  }, [motion])
  return (
    <View
      ref={ref}
      layout={{ width: 80, height: 80 }}
      style={{ background: '#387448' }}
    />
  )
}
```

```vue [Vue]
<script setup lang="ts">
import { useTemplateRef, watchEffect } from '@vue/runtime-core'
import { View, type ViewHandle } from '@getcortexlabs/nitroui-vue'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/vue'

const card = useTemplateRef<ViewHandle>('card')
const motion = useNitroMotion(card)
watchEffect(() => {
  motion.value?.preset('popIn')
})
</script>

<template>
  <View
    ref="card"
    :layout="{ width: 80, height: 80 }"
    :style="{ background: '#387448' }"
  />
</template>
```

:::

## Interaction graphs

`nitroInteraction()` and the `useNitroInteraction` hooks for React and Vue run a [declarative interaction graph](./interaction-graphs#nitro) on NitroUI views. Drags with snap, presses, swipe-to-dismiss rows and sheets run natively on iOS and Android from the same documents as NativeScript, SwiftUI and the Web; only declared events call into JavaScript.

## Kinetic Press

Kinetic Press is one gallery rendered by two native apps. Its first screen assembles the press mark with Jolt. In the gallery, Sunsplice separates eight ink bands, Undertow animates the scale of seven columns, and Night Bloom rotates individual petals. Pause a print, turn to the next one or open its notes to suspend playback. The notes let you switch to reduced motion or replay the intro.

The animated intro starts when the renderer mounts its first screen. The operating system owns the launch surface shown before that point. [Run the gallery from source](https://github.com/rafaelaugustos/jolt/tree/main/examples/kinetic-press).

<Clip name="nitro-kinetic-press-comparison" :width="760" caption="React on the left and Vue on the right. Real taps on the iPhone 17 Pro simulator (iOS 27.0) and Pixel 6 emulator (Android 15) drive the launch, playback, notes and reduced-motion controls. Both views run at normal speed. Cuts align the start of each scene." />

## Playback

Translations use points on iOS and dp on Android. Opacity ranges from 0 to 1, scale must be positive, and rotation uses degrees. Duration and delay use milliseconds. Retargeting one property inherits its current position and spring velocity while other properties continue. The finished promise resolves false after replacement or cancellation. Handles support pause, play and cancel. The owner supports suspend, resume and dispose.

The beta checks the platform motion preference when starting or resuming playback. Set reducedMotion to always to reduce movement explicitly. Give recycled content an item key. Stop a channel before changing its bound style. A raw owner created with nitroMotion(view) requires explicit disposal. Gestures in the demo belong to NitroUI.

Use preset with fadeIn, fadeInUp, popIn, fadeOut or fadeOutDown. Pass index * 45 as the second argument for a 45 ms stagger. The browser equivalent is available in the [Web runtime](./web-runtime).

## Native playback

The tile changes direction while its scale pulse continues. Removing and restoring it exercises the renderer lifecycle.

<Clip name="nitro-react-ios" caption="Official React · iPhone 17 Pro simulator, iOS 27.0. A tap reverses the spring while scale keeps playing. The tile is then removed, restored and animated again." />

<Clip name="nitro-react-android" caption="Official React · Pixel 6 emulator, Android 15. A tap reverses the spring while scale keeps playing. The tile is then removed, restored and animated again." />

<Clip name="nitro-vue-ios" caption="NitroUI Vue · iPhone 17 Pro simulator, iOS 27.0. A tap reverses the spring while scale keeps playing. The tile is then removed, restored and animated again." />

<Clip name="nitro-vue-android" caption="NitroUI Vue · Pixel 6 emulator, Android 15. A tap reverses the spring while scale keeps playing. The tile is then removed, restored and animated again." />
