# External native properties

See [environment and shader inputs](./scene-shaders) for the beta.17 illumination and typed uniform adapters.

Animate a map coordinate, SceneKit camera, light or solid-color material without writing a JavaScript frame loop. The optional `@rafaelaugusto/jolt/native` entry supplies a property registry, compiled native playback and reference adapters. Importing the main JavaScript entry does not initialize this registry or load a map SDK.

<Clip name="native-map-ios" caption="MapKit annotation and camera, paused and resumed together on an iOS simulator. Native property writes; real-time playback." />
<Clip name="native-map-android" caption="MapLibre 11.8.0 marker and camera on an Android emulator. The map SDK is a demo dependency; native property writes, real-time playback." />
<Clip name="native-camera-ios" caption="A real SceneKit camera changes position and orientation, pauses and continues on an iOS simulator. This adapter is iOS-only." />

See [SceneKit lights and materials](./scene-lighting) for typed intensity, color, transparency, diffuse and emission adapters, including a native demo and migration from a JS frame loop.

## Optional installation

The registry, map and camera-pose adapters are available since Jolt **0.1.0-beta.13**. [SceneKit lights and materials](./scene-lighting) require **0.1.0-beta.14** or newer. Use matching core and optional native runtime versions.

Install `@rafaelaugusto/jolt-native` alongside Jolt and rebuild the native application. The JavaScript registry lives in the `/native` entry; compiled sources and MapKit/SceneKit framework linkage live exclusively in this optional plugin. Apps with only the main package do not include those helpers. Creating a property without the plugin reports an explicit error.

```sh
npm install @rafaelaugusto/jolt @rafaelaugusto/jolt-native
```

MapLibre remains a separate Android app dependency. The demo uses a local development plugin to pin SDK 11.8.0; `npm install` in `demo` installs both local plugins.

## Using an adapter

```ts
import { timeline } from '@rafaelaugusto/jolt'
import { mapKitCoordinate, mapKitCamera } from '@rafaelaugusto/jolt/native'

const marker = mapKitCoordinate(annotation) // MKAnnotation with a writable coordinate
const camera = mapKitCamera(mapView) // MKMapView
const scene = timeline([
  {
    at: 0,
    run: () =>
      marker.animate(
        { latitude: 37.78, longitude: -122.415 },
        { duration: 4000, ease: 'linear' },
      ),
  },
  {
    at: 0,
    run: () =>
      camera.animate(
        {
          latitude: 37.78,
          longitude: -122.415,
          altitude: 1300,
          pitch: 45,
          heading: 50,
        },
        { duration: 4000, ease: 'sineInOut' },
      ),
  },
])
scene.pause()
scene.play()
// Before destroying/replacing the native targets:
scene.stop()
marker.dispose()
camera.dispose()
```

Each property has `get()`, `set(value)`, `animate(to, transition)`, `bind(value, map)`, `stop()` and `dispose()`. `animate()` returns a `PlaybackAnimation`, including pause, play, finite progress and completion. Wrappers for the same native object and registered property share interruption ownership. Stopping or disposing an older wrapper does not stop a newer wrapper's work. Disposing a wrapper is terminal and must happen before its SDK target is destroyed.

```ts
const release = marker.bind(progress, (p) => ({
  latitude: 37.772 + p * 0.008,
  longitude: -122.423 + p * 0.008,
}))
// progress can be a motion value or playbackProgress(animation).
// map runs while sampling a track, not on every native frame.
release()
```

Mappings must be pure: do not perform side effects or read changing application state inside them. Jolt samples them at setup and source changes, using up to 60 samples per second (capped at 6000 uniform intervals, plus existing keyframes). Changes to the source rebuild its native binding. Gesture events and composition-window rebuilds retain the [motion value execution limits](./motion-values); this does not turn arbitrary JavaScript input into a native source.

## Supported targets and units

| Adapter              | Target                             | Value                                                          | Platform |
| -------------------- | ---------------------------------- | -------------------------------------------------------------- | -------- |
| `mapKitCoordinate`   | Writable `MKAnnotation`            | `{ latitude, longitude }`, degrees                             | iOS      |
| `mapKitCamera`       | `MKMapView`                        | Coordinate, `altitude` in meters, `pitch`/`heading` in degrees | iOS      |
| `mapLibreCoordinate` | MapLibre `Marker`                  | `{ latitude, longitude }`, degrees                             | Android  |
| `mapLibreCamera`     | MapLibre `MapLibreMap`             | Coordinate, `zoom` level, `tilt`/`bearing` in degrees          | Android  |
| `sceneKitPose`       | `SCNNode`, including a camera node | `{ position: [x,y,z], orientation: [x,y,z,w] }`                | iOS      |

For perspective camera zoom, use [`sceneKitFieldOfView(camera)`](./scene-camera): an `SCNCamera` angle in 1–179 degrees, with native playback and motion-value binding. This adapter requires matching core/native versions **0.1.0-beta.15** or newer and a native rebuild.

The five [SceneKit appearance adapters](./scene-lighting#properties-and-units) accept `SCNLight` or `SCNMaterial`: `sceneKitLightIntensity`, `sceneKitLightColor`, `sceneKitMaterialTransparency`, `sceneKitMaterialDiffuse` and `sceneKitMaterialEmission`. All are iOS-only.

The core package retains its NativeScript 8.9+ minimum; reference demos are checked with NativeScript 9.1 on iOS 26 and Android 16. MapLibre is optional and must be added to the application separately; the demo pins `org.maplibre.gl:android-sdk:11.8.0`. This is not a claim of support for every version or map plugin. SceneKit has no Android adapter. A compiled Android renderer integration can implement the same property contract.

Coordinates use linear latitude and shortest-longitude interpolation, including crossing ±180°. This is a local route approximation, not a geodesic or constant ground speed. Headings take the shortest angle. MapKit altitude and MapLibre zoom are different units. MapKit pitch is 0–80°, MapLibre tilt 0–60° and zoom 0–24; the SDK can further constrain the camera. MapLibre clamps latitude to its Mercator projection limit. Compound coordinates and camera state are written together.

Scene poses use unit-quaternion shortest-path interpolation and native normalization between sampled keyframes. Position uses scene units. The adapter reads the [presentation node](https://developer.apple.com/documentation/scenekit/scnnode/presentation) when interrupted and writes with implicit actions disabled. Remove competing SceneKit constraints/actions from the properties Jolt owns. MapKit uses [`setCamera(..., animated: false)`](<https://developer.apple.com/documentation/mapkit/mkmapview/setcamera(_:animated:)>) and MapLibre uses an immediate camera update, avoiding a second SDK easing curve. Stop the property when handing control back to a user's map gesture or another renderer controller.

## Registering a property

```ts
const reveal = registerNativeProperty<number>({
  name: 'acme.chart/reveal',
  units: ['fraction'],
  platforms: ['ios', 'android'],
  encode: (n) => [n],
  decode: (components) => components[0],
  create: (chart) => createCompiledChartSink(chart),
})
const amount = reveal(nativeChart)
amount.animate(1, 'snappy')
```

`createCompiledChartSink` is supplied by the plugin. Implement `JoltPropertySink` in Objective-C/Swift or `org.rafaelaugusto.jolt.PropertySink` in Java/Kotlin. Its native `read()`/`write()` use finite numeric vectors matching `units`; the sink owns a weak target and reports whether it is alive. Implement compound writes atomically. The included scalar factories support a numeric Objective-C key path or a float/double JavaBean getter/setter. The registry rejects duplicate names, unsupported platforms, invalid vectors and JavaScript-generated sink implementations. Custom `validate` and `interpolate` functions execute while preparing samples.

The provided player writes on the native main/UI thread. A renderer requiring a different queue must marshal safely in its compiled sink and define how presentation reads synchronize; it must not dispatch a JavaScript setter per frame. This API offers no implicit JavaScript fallback. Native helper sources are packaged separately in `@rafaelaugusto/jolt-native`; application SDK dependencies remain optional.

Spatial adapters declare `spatial: true` and jump to the destination under reduced motion. Generic scalar properties retain timing. Additive adapter layers are unsupported; bind a [layered scalar motion value](./motion-values#layers-on-a-value) when appropriate. A quaternion pose does not acquire scalar additive semantics.

## Validation and cleanup

The native demo's **Run native checks** runs the compiled `reveal` custom-view fixture through tween, spring, pause/seek/resume, shared-value bindings, layers, progress observation, timeline scheduling, interruption and disposal on both platforms. It checks native player counts and verifies native bindings request no JavaScript observation frames. Unit tests cover registry validation, compound sampling, angles and quaternion behavior. Plugin authors should run the same scenarios against their own sink and SDK, including SDK destruction and app background/foreground.

Use `scope.add(property.animate(...))` and `scope.use(() => property.bind(...))` for ownership. Dispose the property at the target's actual destruction boundary. Scene callbacks delivered by `subscribe()` still execute in JavaScript. Native property writes run on the UI thread, so main-thread JavaScript can delay them; see [Android performance](./android-performance). Native playback is not a promise of isolation from a busy UI thread.

The compiled example lives in `demo/native-fixture`, and its reusable suite in `benchmarks/playback-adapters.ts`. It also checks scope ownership, target invalidation, slow motion and sampling while JavaScript is busy.

To migrate from `value.subscribe(n => nativeTarget.setValue(n))`, register a compiled sink and use `property.bind(value, n => n)`. Keep and call the release function at the same lifecycle boundary as the previous unsubscribe.

The wrapper preserves target identity until `dispose()`, which also releases its JavaScript reference. The native sink uses a weak reference. Dispose before destroying the SDK object; garbage collection is not a replacement for explicit lifecycle ownership.

## Portable foundations (RC.12 work)

[Portable foundations (RC.12 work)](./portable-foundations): Pointer presence, coordinated property groups, renderer activity, bounded drawings and native press/shape fixes.

## Experimental desktop motion {#desktop-motion}

Use the AppKit entry with a layer-backed NSView and the Windows entry with a XAML UIElement. Both compile finite tracks for opacity (0–1) and x/y translation (points on macOS, DIPs on Windows). Core Animation and XAML Storyboard own playback. Duration is in milliseconds.

Load AppKit and QuartzCore with @nativescript/macos-node-api 0.5.0-beta.0. The Windows fixture uses @nativescript/windows-napi 1.0.0-beta.20, a dedicated TranslateTransform and a Node 22 executable with the XAML Islands compatibility manifest. XAML Islands require Windows 10 version 1903 or later. The recorded test ran on Windows Server 2025. [Microsoft Learn](https://learn.microsoft.com/en-us/windows/uwp/xaml-islands/xaml-islands)

```ts
import { appKitMotion } from '@rafaelaugusto/jolt/appkit'
import { windowsMotion } from '@rafaelaugusto/jolt/windows'

const owner = appKitMotion(nsView)
// Windows: const owner = windowsMotion(xamlElement, Windows)
const move = owner.animate('x', 80, { duration: 350, ease: 'easeOut' })
const completed = await move.finished
```

Create one owner per target. Replacement starts from its presentation value. Cancel to hold the current value. The finished promise resolves to false on interruption and true on completion. The owner follows the system Reduce Motion setting; `reducedMotion: true` in a call places its values without playback. Call `suspend()` from the host suspension callback, `resume()` when the window returns and `dispose()` when the view or window is removed.

<Clip name="appkit-desktop-motion" caption="macOS AppKit window. A button moves, changes destination, holds its opacity and returns to full opacity." />

<Clip name="windows-xaml-motion" caption="Windows Server 2025, native XAML window. The button changes destination, holds its fade and restores opacity." />

## Scale, rotation and playback controls

AppKit and Windows XAML also animate `scaleX`, `scaleY` (positive factors, 1 is identity) and `rotate` (degrees). Each property has its own channel. Replacing rotation preserves translation and both scale factors. Call `pause()` on the returned handle to hold its presentation value, then `resume()` to continue along the remaining duration and easing curve. The same `finished` promise resolves on completion or interruption. `owner.suspend()` holds every running track and `owner.resume()` continues them; a handle paused with `pause()` stays paused after `resume()`.

<Clip :autoplay="false" name="desktop-transforms-appkit" caption="macOS · AppKit — independent transforms, held rotation and remaining playback." />

<Clip :autoplay="false" name="desktop-transforms-windows" caption="Windows Server 2025 · XAML — independent transforms, held rotation and remaining playback." />

## Pivot {#desktop-origin}

Scale and rotation pivot on the centre of the view or element, as `transformOrigin` does on the other surfaces. The `origin` option moves the pivot: `'center'` (the default) or a point `{ x, y }` in fractions of the width and height, measured from the top-left corner, the same unit coordinates as NativeScript's `originX` and `originY`. Values outside 0–1 put the pivot outside the bounds.

```ts
const owner = appKitMotion(nsView) // origin: 'center'
owner.animate('scaleX', 0.5) // narrows towards the centre

// Pivot on the top-left corner. Pass it to appKitMotion() or windowsMotion() too.
owner.configure({ origin: { x: 0, y: 0 } })
```

Changing the origin does not move the view; the next scale or rotation turns around the new point.

- **AppKit** moves the layer's `anchorPoint` and shifts `position` by the same amount, so the frame stays where it was. AppKit puts the anchor back at the frame origin and clears the layer transform when a layer-backed view's frame changes, so the owner observes `NSViewFrameDidChangeNotification` and restores the anchor and the transform it last applied. A view resized while scaled keeps its scale and pivots on its new centre; a running track keeps playing. The owner turns on `postsFrameChangedNotifications` for the view. If something resets the anchor without changing the frame, the next `animate()` restores it. The vertical fraction is converted for flipped and unflipped superviews.
- **Windows** sets the element's `RenderTransformOrigin`, which is relative to its rendered size and follows a resize without an event. The owner restores the previous value on `dispose()` and leaves the `CenterX` and `CenterY` of a host `CompositeTransform` alone.

<Clip name="desktop-origin-appkit" caption="macOS 26.6, AppKit, real window: scaleX, scale and a 90° rotation around the centre dot, a resize to 300 × 120 while scaled that keeps the scale on the new centre, then a top-left origin. Windows is covered by unit tests and its CI workflow, not this recording." />

The AppKit cases ran in a real window on macOS 26.6 with `benchmarks/desktop-motion/appkit-origin.mjs`, which reads the presented layer frame every 12 ms while the track plays. A 200 × 80 view at (100, 100) measures [150, 100, 100, 80] after `scaleX` 0.5, [150, 120, 100, 40] after `scale` 0.5 and [160, 40, 80, 200] after `rotate` 90; resized to 300 × 120 at scale 0.5 it measures [175, 130, 150, 60]. The Windows pivot is covered by unit tests with a fake XAML host and by `windows-origin.mjs` in the Windows Server 2025 workflow; it was not run on a local Windows host. On the Web the pivot is the element's CSS `transform-origin`, whose initial value is the centre.

## Springs, groups and timing {#desktop-springs}

Pass an object to move several properties under one handle with one `finished`. The second argument is a transition or a spring name, as in `animate()` on the other surfaces. The shared compiler builds the curves, so a recipe written for mobile or the Web produces the same keyframes here.

```ts
const owner = appKitMotion(nsView, { timeScale: 1, reducedMotion: 'user' })

// A reveal: opacity and y together, after a delay.
const reveal = owner.animate(
  { opacity: 1, y: 0 },
  { duration: 300, delay: 80, ease: [0.2, 0, 0, 1] },
)
await reveal.finished

// A press released on a spring. scale sets scaleX and scaleY.
owner.animate({ scale: 1 }, { duration: 350, bounce: 0.35 })
owner.animate({ x: 240 }, 'bouncy')
```

<Clip name="desktop-springs-appkit" caption="macOS 26.6, AppKit, real window: a grouped reveal after a delay, a named spring, a spring catching a moving button, scale, owner suspend and resume, the reduced-motion switch and half time scale. The Windows owner is not shown." />

- **Springs**: `'smooth'`, `'snappy'`, `'bouncy'`, `{ duration, bounce }` or `{ stiffness, damping, mass }`. A spring that replaces a running track starts from its presented value and velocity.
- **Tweens**: `duration` in milliseconds, with `ease` as any [core easing](./transitions#tweens) name or a cubic-bezier tuple `[x1, y1, x2, y2]`.
- **Timing**: `delay`, and `repeat` from 0 to 1,000 with `repeatType` and `repeatDelay`. Since RC.21, `repeat: Infinity` plays a native loop. Desktop owners reject `type: 'gravity'`.
- **Values**: a number, or keyframes where `null` stands for the presented value. `scale` sets both axes; an explicit `scaleX` or `scaleY` in the same call wins.

| Setting                   | Default                                                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grouped call, no curve    | `opacity`: 300 ms `easeOut` tween. Translation, scale and rotation: spring with stiffness 170, damping 26, mass 1. Keyframe lists: 300 ms `easeOut` tween. |
| Positional call, no curve | 240 ms `easeOut` tween, unchanged.                                                                                                                         |
| `delay`, `repeat`         | 0                                                                                                                                                          |
| `timeScale`               | 1                                                                                                                                                          |
| `reducedMotion`           | `'user'`                                                                                                                                                   |
| `origin`                  | `'center'`                                                                                                                                                 |

Under reduced motion, translation, scale and rotation jump to their end values and opacity keeps its duration, as on [mobile and the Web](./configure#reduced-motion). `reducedMotion: 'user'` follows the system setting and observes it while the owner is alive: AppKit listens for the workspace accessibility notification and Windows for `UISettings.AnimationsEnabledChanged`, and both read the setting again at every `animate()`, `play()` and `resume()`. A change during playback finishes the running spatial tracks at their end values; opacity continues. `'always'` and `'never'` override the setting. `reducedMotion: true` in one call places all of its values, opacity included, without playback.

Since 0.1.0-rc.20, a change without playback, from `reducedMotion: true` in one call or a `duration` of 0, can be followed by an animation in the same turn. The animation starts from the placed value, so a view already on screen can be re-posed and moved in without waiting a frame.

```ts
label.stringValue = '2'
owner.animate({ y: -36, opacity: 0 }, { reducedMotion: true })
owner.animate({ y: 0, opacity: 1 }, { duration: 420, ease: 'easeOut' })
```

Core Animation shows a model change on the presentation layer only after the transaction commits. While no animation runs on a property, AppKit reads its start from the model layer. While a Jolt animation or a host animation runs on the layer, AppKit reads the presentation layer, so springs still take over from the presented value and velocity. Windows needs no such step: it reads the XAML property, which holds the new value as soon as it is set, and passes the start to the storyboard as its first keyframe.

<Clip name="desktop-instant-pose-appkit" caption="macOS 26.6, AppKit, real window: five times, a number is placed below its slot and transparent and a word to the left, then both move back in the same turn. The Windows owner is not shown." />

`benchmarks/desktop-motion/appkit-instant.mjs` repeats the reported case in an offscreen window on macOS 26.6, after a frame change. `animate('x', 40, { reducedMotion: true })` followed by `animate('x', 0, { duration: 400 })` produces keyframes 40, 32.06, 24.87… instead of 0, 0. A driver unit test covers both entries. `windows-recipes.mjs` runs the same pair in the Windows Server 2025 workflow; it was not run on a local Windows host.

`timeScale` is an owner option: `0.5` plays tracks at half speed. `owner.configure({ timeScale, reducedMotion })` changes either one; a new time scale applies to tracks created afterwards. The mobile `configure()` is not shared with the desktop entries.

`owner.suspend()` holds every running track at its presented value and `owner.resume()` plays the remaining time of each. Tracks created while suspended wait for `resume()`. A handle paused with `pause()` stays paused. `finished` stays pending while a track is held. `owner.stop()` cancels all tracks, `owner.stop(['x', 'scale'])` cancels the listed ones, and `dispose()` cancels everything and removes the system observer.

The AppKit cases above ran in a real window on macOS 26.6 with `benchmarks/desktop-motion/appkit-recipes.mjs`, reading the presentation layer during playback. The reduction during playback was driven with `configure({ reducedMotion: 'always' })`; switching the system setting itself was not automated. The Windows cases are covered by driver unit tests and run in the Windows Server 2025 workflow with `windows-recipes.mjs`; they were not run on a local Windows host.

## SwiftUI {#swiftui-atlas}

Drive a SwiftUI Map with `JoltMapCamera`; latitude, longitude, heading and pitch use degrees, distance uses metres. `JoltMap` reports the displayed camera and accepts motion values for its annotation. A new flight starts from that displayed pose. For existing SceneKit scenes, `JoltSceneBinding` borrows a node, camera, light and material. Position is in scene units, Euler angles are radians, field of view is degrees and roughness ranges from zero to one. Retain the binding and its input values in a scope. Apple has deprecated SceneKit and recommends RealityKit for new projects. This adapter serves applications that already own SCNNode objects. Web renderers can expose equivalent numeric channels through scoped properties and property groups. [Apple’s SceneKit documentation](https://developer.apple.com/documentation/scenekit).

```swift
let camera = try scope.retain(JoltMapCamera(initialPose))
try camera.fly(to: destination)
let binding = try scope.retain(JoltSceneBinding(node: node, camera: lens, light: light,
    material: material, values: [.yaw: angle, .intensity: intensity, .roughness: roughness]))
```

<Clip name="swiftui-atlas-ios" :autoplay="false" caption="iOS Simulator · touch. Interrupted MapKit flight, moving annotation and a SceneKit object with changing camera and lighting." />

<Clip name="swiftui-atlas-macos" :autoplay="false" caption="macOS · mouse. Interrupted MapKit flight, moving annotation and a SceneKit object with changing camera and lighting." />

## Desktop regions in RC.21 {#desktop-regions}

The AppKit and Windows entries group existing motion owners. Stagger offsets and sequence cue times use milliseconds. Each call returns one handle with `suspend()`, `resume()`, `stop()` and `finished`. The group borrows its owners. Dispose each owner when the host removes its control.

```ts
const arrival = stagger(cards, { opacity: [0, 1], y: [12, 0] }, { stagger: 60 })
const source = scrollSource(scrollView)
const enter = viewportEnter(source, cards, { opacity: [0, 1] }, { amount: 0.5 })
const unlink = scrollLinked(source, title, { opacity: [1, 0] }, { range: [0, 160] })
const unfollow = pointerFollow(pointerSource(panel), artwork, { x: 12, y: 8 })
```

Capture layout before changing the children, measure again after native layout, and keep exiting views attached until `onExit`. A second capture reads the presented translation. Use `layoutFrame(view)` on AppKit and `layoutFrame(element, Windows)` on Windows for children in the same parent.

Pass an NSScrollView or ScrollViewer to `scrollSource`. Offsets and margins are in points on macOS and DIPs on Windows. A viewport entrance evaluates on native scroll events or `refresh()`. The visible fraction (`amount`) and margins apply per target. With `once: false`, leaving and entering can replay the entrance. Only views arriving together share a stagger. Scroll bindings observe offset changes without an idle frame clock.

An endless repeat starts from its first keyframe under Reduce Motion and pauses with the window or owner. A pointer follower animates toward normalized pointer coordinates and returns to rest on exit. Call the returned cleanup functions when the region is removed.

<Clip name="desktop-region-appkit" caption="macOS 26.6.2, AppKit. The shelf enters in sequence, reorders, scrolls, floats and follows a mouse moved by script. Windows runs in a separate XAML workflow." />

<Clip name="desktop-region-windows" caption="Windows Server 2025, XAML Islands. The CI runner scrolls and reorders the shelf, holds a native loop, then sends pen input through the blue region." />

## AppKit values, presence and input {#appkit-values-presence}

A motion value drives one or more owner properties. A new binding replaces a track on the same property, and a new track detaches that binding. `springValue` follows a changing source with velocity continuity. `to(input, output)` maps numeric ranges. Give values a view to follow its window. Springs and bounded decay use a shared macOS 14+ display link while moving. Reduce Motion places the value at its target. Dispose values and followers when the view goes away.

```ts
const source = motionValue(0, { view })
const follower = springValue(source, { view, duration: 420, bounce: 0.2 })
const off = bind(owner, { x: follower, opacity: follower.to([0, 100], [0.5, 1]) })
source.set(100)
const coast = source.decay(260, { bounds: [0, 160] })
```

Call `presence(owner, { enter, exit, onRemove })` to show or hide a view. Showing it again cancels the pending removal. Pass a built-in preset or a recipe from `createPreset` to `owner.animate`. Unsupported preset properties throw before playback.

<Clip name="appkit-values-presence" caption="macOS 26.6.2, AppKit. Scripted value changes drive a spring follower and bounded decay. The detail button reappears during an exit and hides after a completed exit." />

Call `interactionSurface(owner, { pressed, hover })` on an NSControl to animate its press and hover poses. Destroy the handle with `dispose()` when removing the view. The shorter `press(owner, values)` returns a cleanup function. Under Reduce Motion the control keeps its native action and skips the scale feedback.

<Clip name="appkit-press-hover" caption="macOS 26.6.2, NSButton. Scripted mouse and Space input activate the button. Disabling it blocks activation, and removing it clears hover feedback." />

### Trackpad gestures and tactile feedback {#appkit-trackpad}

Attach `drag(owner, { axis, bounds, snap })`, `pinch(owner, [minScale, maxScale])` and `rotate(owner)` to the view. Translation uses AppKit points and rotation uses degrees. Each call returns a cleanup function. For contact feedback, call `haptic('medium', { view, event })` from a pressure event. Its status describes the request.

<Clip name="appkit-trackpad-gestures" caption="macOS 26.6.2. Pinch and rotation on a physical Force Touch trackpad. The app received pressure and requested feedback. The participant confirmed the test on the Mac. The tactile pulse cannot be captured on video." />

<Clip name="appkit-drag" caption="macOS 26.6.2, AppKit. Scripted mouse input drags the postcard to both limits. It snaps on release, and its child button still receives the click." />

### Text, loading and surfaces {#appkit-surfaces}

`animateText(field, { by: 'word' })` uses attributed runs. Pause and play the handle or call `replay()` for a fresh entrance. `rollTo(field, value)` draws fixed-width digits. `gradientText(field, { colors })` returns a sheen player. Pass packed ARGB or CSS hex colors. Layer-backed owners also accept corners, borders, shadow offsets, text and background colors, and perspective rotations in degrees.

<Clip name="appkit-type-and-style" caption="macOS 26.6.2, AppKit. Word and letter entrances, an interrupted number roll and a glyph sheen. The styled tile pauses mid-transition. The window switches from light to dark." />

`shimmer(view)`, `loader(view, { style })`, `particles(view)` and `confetti(view)` return cleanup functions with independent pause and suspension. `reveal` and `conceal` animate a circular mask. Effects observe their window and the Reduce Motion setting.

<Clip name="appkit-loading" caption="macOS 26.6.2, AppKit. A placeholder, dots, bars and ring, static reduced-motion indicators, circular masking, a particle source and a confetti burst." />

`gradient` animates colors and angle. `blur` takes a radius in points. `shape` draws SVG paths and morphs compatible commands. `imageEffect` takes a loaded NSImageView and supports ripple, distortion and dissolve. Pass a second loaded image for dissolve. `liquid` deforms the current image. Dispose the handles to restore their surfaces.

<Clip name="appkit-surfaces" caption="macOS 26.6.2, AppKit. Gradient rotation, blur radius, stroke drawing and morphing, then Core Image filters on loaded images. Playback is scripted." />

### MapKit and SceneKit {#appkit-map-scene}

Use `propertyGroup({ camera, pose })` to validate both properties before applying a change. Supply every named member to `set` or `animate`.

`mapKitCamera(map)` uses latitude, longitude, altitude in meters, pitch and heading. `sceneKitPose(node, scnView)` drives position and unit quaternion orientation. Pass the containing NSView when the target has no window. Dispose properties when removing their targets. Apple maintains SceneKit for existing applications. [WWDC25](https://developer.apple.com/videos/play/wwdc2025/288/)

<Clip name="appkit-map-scene" caption="macOS 26.6.2, AppKit. The map approaches San Francisco while a SceneKit box changes pose, material and camera framing. Scripted animation in a real AppKit window." />

### Interaction, timing and window ownership {#appkit-window-interactions}

Attach `reorder(owner, { key, rows, onCommit, scrollView })` to a realized row. Return the current ordered rows from `rows()` and move the model once in `onCommit`. The row exposes Move up and Move down accessibility actions. `dropZones(owner, { targets, onDrop })` compares views in the same window and animates a refused drop back to its origin. Use `request(id)` as the keyboard alternative.

<Clip name="appkit-lists" caption="macOS 26.6.2, AppKit. A scripted mouse moves a row and tests a refused and accepted drop. The demo also invokes the move-up command." />

`seekableTimeline(steps, { paused: true })` takes finite steps. Set `progress` between 0 and 1, then `play()`. `withTimelineCues` borrows the playhead and owns scheduled side effects. `animateSize` changes the actual frame. `sharedElement(source, destination)` uses a single-window snapshot for `present()` and `dismiss()`. Call `seek(ms)` to move to a time in milliseconds. Subscribe to `progressValue` for updates while playing or seeking.

<Clip name="appkit-timeline-layout" caption="macOS 26.6.2, AppKit. Two tracks seek together. A cue marks the second item. Its frame grows, the shared element reverses mid-flight, and a named state pauses and resumes." />

Pass the model mutation to `tableChanges` or `collectionChanges` so the native batch and its data source agree. The host configures reused cells and owns their motion resources.

<Clip name="appkit-table-collection" caption="macOS 26.6.2, AppKit. Scripted insertion, move and removal of native rows and collection items." />

`scrollHeader` reads the clip view in points. Call `remeasure` after changing header geometry. `bottomSheet` shares movement with its optional scroll view and accepts stops in points, fractions written as percentages, and content height. `interactiveNavigation` handles phased horizontal scroll events and commits application history only after a completed transition. Use `scrollToTop()` to expand the header. Give `interactiveNavigation` an `incoming` owner to animate the destination alongside the outgoing view.

<Clip name="appkit-containers" caption="macOS 26.6.2, AppKit. Scripted native scroll and drag events collapse the header, change sheet stops, dismiss with Escape and cancel or commit navigation." />

A standalone AppKit owner holds finite and repeating tracks when its window is miniaturized or occluded, or the app is hidden. Restoring visibility preserves a manual pause.

`motionScope(view).own(resource)` coordinates window activity and disposal. Use `configure({ timeScale, reducedMotion })` for AppKit defaults and `motionBehaviors` for exclusive named runs. Pass `haptic: 'light'` in an owner transition to request feedback on arrival. Impacts require pressure-capable contact, an active window and enabled motion. The light, medium and heavy styles map to generic, alignment and level change.

<Clip name="appkit-window-activity" caption="macOS 26.6.2, AppKit. The window is miniaturized and restored by script. Its recording goes dark while it is offscreen. The upper button resumes automatically. The lower button keeps its manual pause until play is called." />

## Endless playback when a view leaves the window {#desktop-detachment}

RC.21 accepts `repeat: Infinity` on AppKit and XAML. The RC.22 change also holds the native animation when its view leaves a window that stays visible. Reattaching resumes the current pass. A manual pause survives detachment. Cancelling while paused resolves `finished` to false. Reduced motion settles the loop and releases native playback.

<Clip name="desktop-repeat-appkit" :autoplay="false" caption="macOS · AppKit. A shelf repeats, pauses, leaves the window during a spring and returns. The demo then cancels the paused handle." />

<Clip name="desktop-repeat-windows" :autoplay="false" caption="Windows · XAML. A shelf repeats, pauses, leaves the window during a spring and returns. The demo then cancels the paused handle." />
