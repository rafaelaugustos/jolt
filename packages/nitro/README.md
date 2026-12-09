# Jolt for NitroUI

An experimental native motion owner for the React renderer in NitroUI and the community Vue renderer. Springs and numeric keyframes compile with Jolt’s shared TypeScript core. The native module plays one channel per property on Core Animation or Android ObjectAnimator.

Pack this checkout with `npm ci` at the repository root, followed by `cd packages/nitro && npm pack`. Add the resulting tarball as a direct app dependency with `bun add /path/to/rafaelaugusto-jolt-nitro-0.1.0-beta.1.tgz`, run `bun run nitro-ui prepare`, and rebuild the iOS or Android app. Nitrogen generates the bindings using the host’s own SDK version.

In React, import `useNitroMotion` from `@rafaelaugusto/jolt-nitro/react`. Bind its `ref` to a NitroUI `View` and call `motion.current?.animate({ x: 120 }, 'bouncy')`. In Vue, import `useNitroMotion` from `@rafaelaugusto/jolt-nitro/vue`, pass the template ref for a `View`, and call `motion.value?.animate({ x: 120 }, 'bouncy')`.

The framework-independent `nitroMotion(view)` takes a raw NitroUI view. Call `dispose()` when its owner unmounts. The React and Vue bindings handle replacement and unmount. In recycled rows, bind the owner to the item key. A renderer style update to a property being animated requires an explicit handoff with `stop()`.

The beta supports x and y in points or dp, positive scale, Z rotation in degrees, opacity, sampled springs and numeric keyframe arrays. Duration and delay use milliseconds. Use a delay per item to stagger playback. An interrupted property resumes from its presented position with the inherited spring velocity. An animation’s `finished` promise resolves false on interruption or cancellation. Handles support pause, play and cancel. Owners support suspend, resume and dispose. The motion preference is checked at each new run; apps can explicitly suspend around navigation or backgrounding.

`motion.preset(name, delayMs?)` supports `fadeIn`, `fadeInUp`, `popIn`, `fadeOut` and `fadeOutDown` using Jolt’s existing per-channel recipes. For staggered entry, call `motion.preset('fadeInUp', index * 45)` for each mounted item.
