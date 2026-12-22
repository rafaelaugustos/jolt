# Drag, fling and snap

Available in RC.12: [interaction and depth](./interaction-depth) adds portable drop zones, optional audio/cues, adapter inspection and Web path/3D/shadow contracts.

`drag()` follows a single finger, constrains translation and carries release velocity into a native animation. Added in beta.8.

On SwiftUI, use [`JoltDragModel`](./swiftui-dynamics#drag).

<Clip name="drag-ios" caption="Real drags with bounded release, rubberband and three panel snap points in the iOS simulator." />

```ts
import { drag } from '@rafaelaugusto/jolt'

const panel = drag(sheet, {
  axis: 'y',
  bounds: { top: 0, bottom: 600 },
  snap: [0, 300, 600],
  rubberband: true,
})

panel.dispose()
```

## Coordinates and release

`axis` is `'x'`, `'y'` or `'both'` (default). Bounds and snap points are **absolute translation coordinates in DIPs**, relative to the view's layout position. They are not screen coordinates or a container's rectangle. Set `right` to the available travel distance yourself; `drag()` does not measure the card's size and subtract it. Omitted edges are unbounded. Bounds must be finite and ordered; equal edges lock an axis.

Snap accepts an array for every enabled axis, or `{ x: [...], y: [...] }`. Points must be finite, nonempty and inside that axis's bounds. The nearest point to the projected decay landing wins; ties choose the first listed. Velocity therefore affects selection. Without snap, the view decelerates with `friction` (default `0.998`, strictly between 0 and 1, retained each millisecond).

Hard bounds are the default: tracking and release stay inside the limits. With `rubberband: true`, dragging past an edge meets increasing resistance. A release outside bounds springs back. A fling reaching a boundary carries its remaining velocity into an edge spring. A snap uses a critically damped spring carrying the release velocity; rubberband allows it to briefly exceed bounds. An omitted snap axis keeps free decay.

An existing translation is preserved when tracking starts. A new gesture interrupts the selected axes at their current presentation; other properties keep animating. Touching during a release stops that release immediately. If the touch never becomes a pan, the view remains at that position. Configure bounds/snap before creation; options are copied. Dispose and recreate to change them after layout changes.

## Where a drag starts {#drag-start}

The point you grab stays under the finger. On iOS a touch becomes a drag only once UIKit recognizes the pan, a few points into the movement. The distance moved until then is added when the drag starts, so the view catches up with the finger on its first move instead of trailing it. Android and the Web already measure from touch-down, including drags that a [gesture relation](./motion-contracts#gesture-relationships) or the Web's `dragFromPress` admits later. The point at which a touch becomes a drag, release velocity and gesture relations stay as they were.

Up to 0.1.0-rc.27, iOS counted from the point where UIKit recognized the pan, so the view stayed behind the finger by that distance for the whole drag: about 10 pt in a slow drag on an iPhone 17 Pro, more after a fast start.

<Clip name="drag-start-ios-simulator" :width="420" caption="iOS 27 simulator (iPhone 17 Pro), slow XCTest drags at 60 pt/s. The ring marks the finger and the dot the point it grabbed. First counted from pan recognition, as up to 0.1.0-rc.27: the dot trails the finger by 10–12 pt. Then counted from touch-down: 0 pt. Synthesized touches, not a finger on a device." />

## Driving a motion value

With `value`, the gesture moves a [motion value](./motion-values#dragging) instead of the view, so one sheet can drive the page behind it, a backdrop and anything else bound to that value. The axis is `'x'` or `'y'`, and bounds and snap points are in the value's units:

```ts
const y = motionValue(380)
bind(sheet, { y })
bind(backdrop, { opacity: y.to([0, 380], [0.5, 0]) })
drag(sheet, { axis: 'y', value: y, bounds: { top: 0, bottom: 380 }, snap: [0, 190, 380] })
```

## Touch prediction {#prediction}

The frame that shows a drag reaches the screen after the touch that moved it, so a dragged view trails a fast finger. With `predict: true`, Jolt draws the view where the platform predicts the finger is heading instead of at the last reported touch:

```ts
drag(card, { predict: true })
```

The prediction moves only what is drawn while the finger moves. `onMove` reports the real position. Release velocity, snap selection and the release itself start from the real touch, so a released view never keeps a predicted offset. Bounds and rubberband apply to the drawn position, and `controller.position` reads it. Prediction is off by default.

iOS uses the last of `UIEvent.predictedTouches(for:)` for each touch event. Android 6.0 and later use `MotionEventPredictor` from AndroidX. Jolt doesn't bundle that library, so an app that turns prediction on adds it to `App_Resources/Android/app.gradle`:

```groovy
dependencies {
  implementation 'androidx.input:input-motionprediction:1.0.1'
}
```

Without it, `drag()` throws when `predict` is true, before anything attaches. On Android 5 there is no predictor and the view follows the real touch. On an iPhone, touches synthesized by XCTest came with no predictions in our tests, so UI tests see the real touch. The [Web drag](./web-gestures#drag) takes the same option.

A prediction extrapolates the recent movement, so it overshoots when a finger turns sharply: the view passes the finger for a frame or two and comes back. A finger that stops sends no more moves, so when none arrives for 40 ms Jolt draws the view at the real touch again.

<Clip name="drag-prediction-android-emulator" :width="420" caption="Android 15 (API 35) emulator at 60 Hz: injected zigzag, circle, fast and medium paths with prediction off, then on. The outline marks the last real touch. Original speed; not physical-device evidence." />

On that emulator, with touches injected every 8 ms, prediction brought the drawn card closer to the finger by about 2 DIP at 400 DIP/s, 6 DIP around a circle and 2 DIP through a zigzag, and by 1–2 DIP on straight lines at 1000 and 2000 DIP/s. Zigzag reversals overshot by up to 5 DIP. Without the 40 ms fallback, the card stayed up to 21 DIP past a stopped finger for about 200 ms; with it, at most two frames. Prediction stays off by default because these gains come from an emulator. On a physical iPhone 17 Pro, UIKit attached a prediction to about one move event in ten during a slow drag by hand and to none of the XCTest touches, so `predict: true` changes little there, while sharp turns can still overshoot. Real touch panels differ, so measure with your own content before turning prediction on. The traces and the method are in [the benchmark results](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-13-touch-prediction.md).

## Events

```ts
drag(card, {
  axis: 'x',
  bounds: { left: -160, right: 160 },
  snap: [-160, 0, 160],
  onStart: ({ x, y }) => highlightCard(),
  onMove: ({ x, y, velocityX, velocityY }) => updateReadout(x, y),
  onRelease: ({ target, animation }) => {
    void animation.finished.then((completed) => {
      if (completed) savePosition(target)
    })
  },
  onCancel: () => clearHighlight(),
  onSettle: ({ x, y }) => clearHighlight(),
})
```

Positions and velocities use DIPs and DIPs/second. Disabled axes have zero velocity. Beyond an edge, reported velocity includes rubberband resistance. `onRelease` receives the projected resting `target` and the `PlaybackAnimation` that plays toward it. `onSettle` fires only after successful completion. Superseded or cancelled release handles resolve `false`; guard completion effects accordingly. Callbacks may cancel or dispose their own controller. Keep move callbacks light.

## Ownership and lifecycle

```ts
const motion = motionScope() // or useMotionScope() in Vue setup
const controller = motion.drag(card, { axis: 'x' })

controller.position // current motion position; x and y
controller.dragging
controller.settling
controller.cancel() // freeze current input/release, remain subscribed
controller.pause() // cancel and detach input
controller.play() // accept a fresh gesture
motion.dispose() // remove listeners and cancel owned release
```

`pause()` cancels, rather than holding a gesture or release for later playback. Scope suspension calls it; scope resume accepts new gestures. A manually paused controller remains paused across scope suspension. Native unload and application suspension cancel input/release and detach gesture listeners. Reload/resume reattach while the controller is alive and not manually paused. Explicit `dispose()` is terminal and idempotent. A second `drag()` on the same view disposes the first; invalid options leave the first intact. Disposal only stops its own release handle, preserving newer animations started by other owners.

Cancellation freezes the current position, even if it is rubberbanded outside bounds. It does not produce a fling, release or settle callback. Multitouch and native gesture cancellation cancel the gesture. `isEnabled = false` prevents tracking. Reduced Motion keeps direct finger tracking and immediately applies the resting target after release.

## Platform behavior and scope

Tracking uses NativeScript's synchronous main-thread pan callbacks and JavaScript property writes. iOS uses `UIPanGestureRecognizer` translation/velocity in parent coordinates, with the translation counted from touch-down ([where a drag starts](#drag-start)). Android estimates velocity from a recent window of raw motion-event positions and timestamps, avoiding feedback as the target moves. Release curves are sampled once and played by the existing native keyframe drivers; there is no JavaScript frame loop after release. A busy JavaScript thread can still delay finger tracking and application callbacks. Android main-runtime JavaScript shares the UI thread with View animations: [native release playback can also stall under heavy main-thread work](./android-performance).

Use an untransformed parent/ancestor chain for matching Android/iOS translation coordinates. This API does not coordinate nested scrolling, perform reorder hit testing, or provide a production bottom sheet. Since **0.1.0-rc.16**, a drag is a [`gestureRelations`](./motion-contracts#gesture-relationships) endpoint, so it can wait for, block or run alongside another controller. Without a relation, NativeScript/OS gesture arbitration still applies: a parent scroll may take over and cancel a drag, and iOS recognizers may run simultaneously. The demo places the vertical panel on a dedicated non-scrolling screen. Use [native gestures](./gestures) for simultaneous recognition and transfer between a panel and its ScrollView.

Open **Drag, fling and snap** in the playground, or launch with `--drag-lab` on iOS / `--es drag-lab true` on Android. The demo includes bounded card decay, a panel with three stops, pause/resume, unmount/remount and Reduced Motion.

For content that must stay interactive during native release, register an [interaction surface](./interaction-surface) on its container before starting playback. This is enabled in the drag demo.
