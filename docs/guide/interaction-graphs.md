# Interaction graphs

An interaction graph describes a gesture as data: inputs feed values, values drive view properties, and only the events you declare reach your code. `interaction()` compiles one interaction of a motion document into a packed program and hands it to one executor per platform. iOS runs it in Objective-C on the display link, Android in Java on the Choreographer, and the Web in the runtime frame loop. Touch input, springs, release velocity, snaps, bounds, mappings and bindings stay in that executor; JavaScript is not called for each frame.

Available since **0.1.0-rc.24**, tracked by #636. App-set targets, release and settle events, pinch, rotation and pointer inputs, gesture relations, `panFromPress` and accessibility actions (#671, program format 2) are available since **0.1.0-rc.28**. The existing `press()`, `drag()`, `gestures()` and `bottomSheet()` APIs are unchanged; see [migrating from session APIs](#migration).

## Describe the interaction {#document}

An interaction lives under `interactions` in a version 1 motion document. Slots such as `card` name views; you supply the views when you run it. Amounts are numbers or `{ param, scale }` references to `parameters`, and a parameter whose default is `null` must be supplied.

```ts
import type { MotionDocument } from '@rafaelaugusto/jolt/interaction'

export const dragSnap: MotionDocument = {
  version: 1,
  parameters: { width: null },
  interactions: {
    card: {
      inputs: { pan: { kind: 'pan', target: 'card', axis: 'x' } },
      values: {
        x: {
          kind: 'drag',
          input: 'pan',
          axis: 'x',
          bounds: [0, { param: 'width' }],
          rubberband: 0.55,
          release: {
            snap: [0, { param: 'width', scale: 0.5 }, { param: 'width' }],
            friction: 0.998,
            spring: 'snappy',
          },
        },
      },
      bindings: [{ target: 'card', property: 'x', value: 'x' }],
    },
  },
}
```

| Part     | Supported                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inputs   | `pan` (`target`, optional `handle`, `axis` `x`, `y` or `both`) with `x`, `y`, `velocityX`, `velocityY`, `active`, `pointerX` and `pointerY`; `press` (`target`) with `pressed`, 0 or 1; `pinch` (`target`) with `scale`, `velocity` and `active`; `rotate` (`target`) with `rotation` in degrees, `velocity` and `active`. `scroll` is valid in a document but `interaction()` rejects it; scroll-driven sheets and carousels use [native scrolling](./web-native-scrolling). |
| Values   | `drag` follows one pan axis, a pinch's scale or a rotation, with optional `initial`, `bounds`, `rubberband`, `release` and, for a pan, `start: 'pointer'`. `spring` follows another value or channel with a named or inline spring curve. `program` evaluates a scalar program over other values.                                                                                                                                                                             |
| Bindings | `x`, `y`, `scale` (expands to `scaleX` and `scaleY`), `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY` and `opacity`, each optionally through a piecewise linear `map` with `clamp`. Layout properties are not bindable, so a graph never triggers layout while it runs.                                                                                                                                                                                                    |
| Events   | `{ value, crosses, direction }` fires when a value crosses an amount: `up` while it increases, `down` while it decreases, `any` either way. `{ value, on: 'release' }` fires when a finger lets go of a drag value, with the stop its release rule chose. `{ value, on: 'settle' }` fires once when that value comes to rest. Handlers receive the value.                                                                                                                     |

Positions are DIPs on NativeScript and CSS pixels on the Web, rotation is degrees, scale is a factor, velocities are units per second and `friction` is decay per millisecond. The same document compiles on every platform; only the executor changes.

## Release, interruption and cancellation {#release}

Releasing a drag projects where its velocity would carry it, `position + velocity / (1000 × −ln friction)`, and springs to the closest `snap` stop while keeping that release velocity. Without `snap`, it springs to the projected position within `bounds`.

`dismiss` leaves toward `to` instead and emits its `event` when the value has passed the outermost stop in the release direction by `distance`, or when it is at or past that stop and moving toward it at `velocity` or more. A pair in `to` is `[toward smaller values, toward larger values]`. The swipe-to-dismiss row below uses one; the sheet uses a single bottom edge.

A new contact on a moving value stops it under the finger and takes it over. A contact that lifts before the pan activates lets the value continue toward its previous target. `cancel()`, a system cancel and app suspension end every contact: drags return to the stop nearest where they started, without velocity. With reduced motion, springs jump to their targets; events still fire.

A `release` event fires at the moment of release, before the value moves, so the app can accept or refuse the stop while the spring is still on its way. A cancelled contact sends none. A `settle` event fires once per release or [app-set target](#control), when the value is at rest and no finger is on its input; a new contact or target before that replaces it. Crossings keep firing during the drag. A value has at most one `release` and one `settle` event.

## Control it from the app {#control}

`to(name, target, { velocity, animated })` moves a drag value to a target with the value's own release spring. The target is clamped to `bounds`. A spring that is already moving keeps its velocity unless `velocity` replaces it, so retargeting is continuous, and `animated: false` jumps. A value under a finger leaves the finger; the rest of that contact goes on. `to()` is one call into the executor, which then runs the spring like a release: no JavaScript per frame, no `release` event, one `settle` event at rest. `velocity(name)` reads a value's current velocity.

This makes a graph a controlled component: tabs move from buttons and from a drag, the app decides which stop is accepted, and a refused change springs back.

```ts
const pager = interaction(
  tabs,
  'tabs',
  { pager: pagerView, track, indicator },
  {
    parameters: { width, tabWidth: width / 4 },
    on: {
      change(value) {
        const chosen = Math.round(-value / width)
        if (!canLeave(index))
          pager.to('x', -index * width) // spring back
        else index = chosen
      },
      settle: (value) => console.log('at rest on', value),
    },
  },
)
next.on('tap', () => pager.to('x', -++index * width))
```

The `tabs` document has a pan on `pager`, a drag value `x` with four snap stops, bindings for the track and the indicator, and `change: { value: 'x', on: 'release' }` and `settle: { value: 'x', on: 'settle' }`. The same call exists on the Web.

## Pinch, rotation and the pointer {#inputs}

A `pinch` or `rotate` input feeds a drag value just as a pan axis does: the value multiplies by each pinch factor or adds each rotation step, and takes its `bounds`, `rubberband` and `release` rule when the fingers lift. A photo cropper pans, zooms between 1 and 4 and snaps its angle to quarter turns:

```ts
values: {
  x: { kind: 'drag', input: 'pan', axis: 'x', bounds: [-150, 150], rubberband: 0.4, release: { spring: 'smooth' } },
  scale: { kind: 'drag', input: 'pinch', bounds: [1, 4], rubberband: 0.3, release: { spring: 'smooth' } },
  angle: { kind: 'drag', input: 'turn', release: { snap: [-180, -90, 0, 90, 180], spring: 'smooth' } },
},
events: {
  zoomed: { value: 'scale', on: 'settle' },
  turned: { value: 'angle', on: 'release' },
},
```

Inputs on the same view recognize together: two fingers pan their midpoint, pinch and turn at once. A pinch begins once the distance between the first two contacts changes by 8 points, and a rotation once they travel 8 points around their midpoint; on iOS `UIPinchGestureRecognizer` and `UIRotationGestureRecognizer` apply their own thresholds. Both end when one of those two contacts lifts.

`pointerX` and `pointerY` are where the contact is on the pan's view, from its top-left corner in the view's units; with several contacts, their midpoint. They update from touch down, before the pan activates. A drag value with `start: 'pointer'` jumps to the pointer at touch down and follows it, so a divider or a scrubber starts under the finger. A tap releases it where it landed with a `release` event; a cancelled touch returns it to where it was.

## Gesture relations {#relations}

Graph inputs are relation endpoints for [`gestureRelations()`](./motion-contracts#gesture-relationships), so a graph can wait for, block or run with a sheet drag, `gestures()` pinch, `drag()`, `press()`, `zoomable()` or `reorder()`. Pass the interaction with a `kind` (`pan`, `pinch`, `rotate`, or `tap` for a press input) when it has one input of that kind, or `interaction.input(name)` for a specific input:

```ts
gestureRelations([
  { gesture: pager.input('swipe'), other: chipDrag, relation: 'waitFor' },
  { gesture: cropper, kind: 'pinch', other: sheet, relation: 'block' },
])
```

Relations last until they are disposed or the interaction is disposed, and survive `update()`. On native platforms they connect the graph's own recognizers.

## Accessibility {#accessibility}

`accessibility` makes a slot's view an adjustable control for one drag value. Increment and decrement move to the next and previous stop, activate moves to `activate`, and each change goes through `to()` and calls the value's `release` handler as a finger release would, so the app's acceptance logic runs for assistive input too. The view becomes one accessibility element, and on the Web a `slider`, whose children are presentational, so assistive technologies no longer reach controls inside it. Give it a view without interactive children, such as a tab indicator, rather than a pager whose pages hold buttons.

```ts
interaction(tabs, 'tabs', views, {
  parameters,
  accessibility: {
    indicator: { value: 'x', label: 'Month', describe: (_, index) => months[index] },
  },
  on: { change },
})
```

`stops` defaults to the value's snap stops in document order. `describe(value, index)` gives the spoken value, by default "2 of 4"; it updates after drags too. On iOS the view becomes an adjustable element: VoiceOver swipes up and down to adjust, and on iOS 17 and later double tap activates. On Android and iOS it also gets Next, Previous and, with `activate`, Activate custom actions; `actions: { next, previous, activate }` names them in your app's language. On the Web the element gets `role="slider"`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` and a `tabindex` if it had none; arrow keys step, Home and End go to the ends, and Enter or Space activates.

## Run it natively {#native}

```ts
import { interaction } from '@rafaelaugusto/jolt/interaction'
import { GestureSurface } from '@rafaelaugusto/jolt/gestures'
import { dragSnap } from './interaction-graphs'

const card = new GestureSurface()
const graph = interaction(
  dragSnap,
  'card',
  { card },
  { parameters: { width: trackWidth } },
)

graph.value('x') // read from the native executor
graph.to('x', 0) // spring to a target natively
graph.update({ width: newWidth }) // keeps the dragged position
graph.dispose()
```

Supply a view for every slot. On Android, the view that receives a `pan`, `pinch` or `rotate` (a pan's `handle`, or else the `target`) must be a `GestureSurface`; a `press` target can be any view, and an existing NativeScript touch listener keeps receiving events. A pan starts on buttons inside its view, as native pans do; the button's tap is cancelled once the pan activates. The interaction attaches once every slot is loaded and has a native view, detaches when one unloads and reattaches when it loads again with each drag where it was. It follows the app's reduced motion setting and global time scale. `frames` counts executor steps and `events` counts calls into JavaScript.

```ts
const sheet = interaction(
  bottomSheet,
  'sheet',
  { panel, handle, backdrop },
  {
    parameters: { height: 220 },
    on: {
      expanded: () => console.log('expanded'),
      dismiss: (y) => console.log('dismissed at', y),
    },
  },
)
```

<Clip name="interaction-graphs-ios" caption="Real XCTest touch input on an iOS simulator: a drag that snaps and is flicked between stops, a held press that scales the button, a row swiped past its dismiss distance, and a sheet pulled up and flicked down. The counter reached 816 native frames and 3 JavaScript events, one per declared event. Simulator recording, not a physical-device performance measurement." />

<Clip name="interaction-graphs-android" caption="The same lab on an Android emulator with OS input from adb: snapping drag, held press, swipe-to-dismiss and sheet. The counter ended at 656 native frames and 3 JavaScript events. Emulator recording, not a physical-device performance measurement." />

<Clip name="controlled-graphs-ios" caption="Real XCTest touch input on an iOS simulator: Next twice moves the month pager through to(), a drag picks August and Previous goes back; with Reject changes on, a drag is refused and springs back to July; a drag that starts on a Details button pans without opening it, then a tap opens August; the orange chip drags while the pager waits for it; two fingers pinch the photo to 2× while turning it to 90°, one finger pans it and a second pinch brings it back; a tap jumps the divider under the finger and a drag moves it. The counter ended at 1191 native frames and 17 JavaScript events, all of them declared release and settle events. Simulator recording, not a physical-device performance measurement." />

<Clip name="controlled-graphs-android" caption="The same lab on an Android emulator with OS input injected over adb: buttons and drags move the month pager, a refused drag springs back, a drag from a Details button pans without opening it, the chip drags while the pager waits, two fingers pinch and turn the photo and a tap jumps the divider. The counter ended at 1103 native frames and 17 JavaScript events. Emulator recording on a heavily loaded host, not a physical-device performance measurement." />

## Run it on the Web {#web}

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { interaction } from '@rafaelaugusto/jolt/web/interaction'

const motion = createWebRuntime(document)
const graph = interaction(
  motion,
  dragSnap,
  'card',
  { card: element },
  {
    parameters: { width: track.clientWidth - element.offsetWidth },
  },
)
```

Pointer Events feed `pan`, `press`, `pinch` and `rotate` with the same activation rules as the native platforms. While attached, a view with a single-axis pan owns `touch-action` for the other axis, a view with a two-axis pan, a pinch or a rotation owns `touch-action: none`, and both own `user-select: none`.

A pan ignores contacts that start on buttons, links, `[role="button"]` and other inputs inside its element unless `panFromPress: true`. With it, such a contact pans once it passes the slop, the browser's click that would follow is suppressed and the press loses its pressed state; a press that stays below the slop still clicks. Text fields, selects and editable content always keep their pointer.

`pointerX` and `pointerY` map client coordinates through the element's bounding box, which undoes translation and scale on the element and its ancestors; a rotated element reports coordinates in its rotated bounding box. Bindings are motion values bound to the elements. `pause()`, `play()`, `cancel()` and `dispose()` follow the runtime's [interaction lifecycle](./web-lifecycle), and disposing the runtime disposes the graph.

<Clip name="interaction-graphs-chromium" caption="The Web fixture in Chromium, driven by Playwright mouse input: snapping drag, held press, swipe-to-dismiss and sheet, all from the same documents. The counter ended at 708 frames and 3 events. Browser recording; Firefox and WebKit run the same suite in CI without a recording." />

<Clip name="interaction-graphs-short-pan-chromium" caption="Chromium with Playwright mouse input. Both drags move the row 72 px left, below its 153.6 px distance threshold. Releasing at rest brings it back. A flick at −1,640 px/s passes the 800 px/s velocity threshold and dismisses it once. The demo then restores the row." />

<Clip name="controlled-graphs-chromium" caption="The Web fixture in Chromium, driven by Playwright mouse input and two DevTools touch points for the pinch: buttons and drags move the pager, a refused drag springs back, a drag from a Details button pans and its click is suppressed with panFromPress, the chip waits as a related gesture, the photo pinches to 2× and turns 90° and back, and the divider jumps under the pointer. The counter ended at 1142 frames and 17 events. Browser recording; Firefox and WebKit run the same tests without a recording." />

## Run it in SwiftUI {#swiftui}

```swift
import SwiftUI
import JoltSwiftUI

// The same v1 document, as JSON or as a JoltJSON literal.
let dragSnap = try JoltMotionDocument(json: dragSnapJSON)

struct Track: View {
  @StateObject private var graph = try! JoltInteractionGraph(
    dragSnap, interaction: "card", parameters: ["width": 236])

  var body: some View {
    RoundedRectangle(cornerRadius: 18)
      .frame(width: 64, height: 64)
      .joltInteraction(graph, slot: "card")
  }
}
```

`JoltInteractionGraph` compiles the document in Swift and steps the packed program in the C executor of the iOS plugin on the shared `JoltClock`, on iOS 17+ and macOS 14+. Apply `joltInteraction(_:slot:)` to the view of each slot: its bindings become the view's transform and opacity, and a `pan`, `press`, `pinch` or `rotate` that targets the slot takes its touches. Pans activate after 8 points along their axis and fail past 12 points across it, as on the Web; the release velocity is SwiftUI's drag velocity. A slot that disappears, is disabled or leaves the active window cancels its contacts. The graph follows Reduce Motion, `joltReducedMotion` and the clock's time scale. `update(parameters:)`, `cancel()`, `pause()`, `play()`, `suspend()`, `resume()`, `dispose()`, `frames` and `events` behave as on the other platforms, and the handlers passed in `on:` are the only calls into application code.

In `JoltSwiftUI` 0.1.0 the graph feeds pan and press inputs only. The next release adds [pinch, rotation, values that start at the pointer and app-set targets](./swiftui-dynamics#graphs). `scroll` inputs are rejected. Release and settle events arrive through `on:` like the others.

The Swift compiler is a port of the TypeScript one. `npm run swiftui:check` keeps fixtures generated by the TypeScript compiler and executor current, and `swift test` compares the compiled programs, the rejected documents and complete executor traces with them.

<Clip name="swiftui-graphs-ios" caption="Native SwiftUI on an iPhone 17 Pro simulator (iOS 27.0), driven by XCTest touches: a drag that snaps and is flicked to the end, a held press, a row swiped away and a sheet pulled up and flicked down. The counter ends at 383 executor frames and 3 Swift events. Simulator recording, not a device performance measurement." />

On macOS, and on iOS from the release after 0.1.0, a graph pan drops the release velocity after more than 80 ms without movement on an enabled axis. A stationary hold therefore selects the closest stop. A fresh release keeps its projection.

<Clip name="swiftui-graphs-mouse-release" :width="572" caption="macOS · XCTest mouse input in the SwiftUI demo. The pointer pauses before release and the card snaps to 230 pt. A fresh fling takes it to 460 pt. Press, row dismissal and the sheet follow. Only the demo window was recorded." />

<Clip name="swiftui-graphs-macos" caption="The same SwiftUI lab as a macOS app on this Mac, driven by XCTest mouse drags. The counter ends at 852 executor frames and 3 Swift events. Only the demo window is recorded." />

## Run it in NitroUI {#nitro}

::: code-group

```tsx [React]
import { View } from 'nitro-ui-renderer'
import { useNitroInteraction } from '@rafaelaugusto/jolt-nitro/react'
import { dragSnap } from './interaction-graphs'

function Track() {
  const card = useNitroInteraction(dragSnap, 'card', { parameters: { width: 236 } })
  return (
    <View layout={{ width: 300, height: 64 }}>
      <View ref={card.ref('card')} layout={{ width: 64, height: 64 }} />
    </View>
  )
}
```

```ts [Vue]
import { useTemplateRef } from '@vue/runtime-core'
import type { ViewHandle } from '@getcortexlabs/nitroui-vue'
import { useNitroInteraction } from '@rafaelaugusto/jolt-nitro/vue'
import { dragSnap } from './interaction-graphs'

const card = useTemplateRef<ViewHandle>('card')
const graph = useNitroInteraction(
  dragSnap,
  'card',
  { card },
  { parameters: { width: 236 } },
)
```

:::

`nitroInteraction(document, name, views, options)` compiles the document once in JavaScript and hands the program to the `JoltInteraction` native module. iOS runs it in the C executor on a display link and Android in the Java executor on Choreographer, the same sources as the NativeScript plugin. Input follows the NativeScript pan sessions: contact on touch down, activation after 8 points or dp along the axis, failure past 12 across it, and the last move's velocity on iOS or `VelocityTracker` on Android at release. Bindings write layer transforms and opacity on iOS, and View translation in dp, scale, rotation and alpha on Android. The hooks attach when every slot's view is mounted and dispose when one leaves; new `parameters` update the running graph, keeping each dragged value where it is. `nitroInteractionSlots()` lists the slots a graph needs.

NitroUI also feeds pan and press inputs only, rejecting pinch, rotate and pointer-start graphs; release and settle events arrive through `on`. NitroUI has no layout callback, so pass measured sizes from your own layout values. The `user` reduced-motion setting is read when the graph attaches, updates or plays. On Android a slot takes its touches through `View.OnTouchListener`: a child that consumes the touch keeps it, and so does a non-container view whose NitroUI gesture recognizers replace that listener.

<Clip name="nitro-graphs-react-ios" caption="NitroUI React on an iPhone 17 Pro simulator (iOS 27.0), driven by XCTest touches: snapping drag, held press, swipe-to-dismiss and sheet from the same documents. The counter ends at 802 native frames and 3 JavaScript events. Simulator recording." />

<Clip name="nitro-graphs-react-android" caption="NitroUI React on a Pixel 7 emulator (Android 16), driven by adb input: snapping drag, held press, swipe-to-dismiss and sheet. The counter ends at 322 native frames and 3 JavaScript events. Emulator recording." />

## Program format {#format}

`interaction()` compiles a document into program format 2. [`benchmarks/interaction-program.md`](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/interaction-program.md) documents its layout, the executor calls and the adapter rules for ports to other runtimes. Format 2 adds the release and settle events, pinch and rotate inputs, pointer channels and `start: 'pointer'`; every executor rejects a format it does not know.

## Counting JavaScript work {#counting}

Each executor counts the frames it steps and the events it delivers. `npm test` drives the TypeScript executor through a drag with snap, a press, a sheet, a swipe-to-dismiss row, controlled tabs, a cropper and a pointer divider and checks that only declared events are delivered. The Python parity suite runs the same traces through the C and Java ports, including app-set targets that interrupt a moving spring, and `npm run web:interaction-graphs:test` repeats them in Chromium, Firefox and WebKit with real pointer input. For each trace, the drag and press deliver no events; the others deliver only theirs, and a `to()` call delivers one `settle` event at rest. The NitroUI owner is checked the same way, `swift test` runs the traces through the C executor from Swift, and the SwiftUI UI test and the NitroUI fixtures drive their whole labs with system input and end with exactly three events.

## Migrating from session APIs {#migration}

The existing gesture APIs keep their native sessions and behavior in this release. A new interaction can use a graph instead:

| Session API                       | Graph equivalent                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| `press(view, { scale })`          | A `press` input, a `spring` value following `touch.pressed` and a mapped `scale` binding.        |
| `drag(view, { bounds, snap })`    | A `drag` value with `bounds`, `rubberband` and `release.snap`, bound to `x` or `y`.              |
| Swipe-to-dismiss with `drag()`    | A `drag` value with `release.dismiss.to` as a pair and an `opacity` binding through a `program`. |
| `bottomSheet()` drag and backdrop | A `pan` with a `handle`, snap stops, a single `dismiss` edge and a mapped backdrop `opacity`.    |

`drag()`, `gestures()` and `bottomSheet()` keep their sessions because running them on the executor would change what they promise. `drag()` reports every move to JavaScript (`onMove`, `value`), hands `onRelease` a release animation the app can stop or await, and releases with the `drag` curve (inertia with friction and rubberband, then the closest stop), where a graph springs to the projected stop, so a release would land differently. `gestures()` reports position, scale, rotation and velocities together on each phase and recognizes taps, double taps and scroll handoff, while a graph event carries one number. `bottomSheet()` drags through `gestures()` without `onMove` or `onSettled`, so its panel already follows the finger natively and calls JavaScript only on contact, release and cancel. For new code the graph in the table runs the same interaction without JavaScript per frame.

Two parts of `bottomSheet()` are not planned for graphs. Keyboard following resizes the panel and scrolls the focused field into view, and scroll handoff writes a native scroll view's content offset and splits each movement between scroll and panel. Both are layout and scroll bindings, and graphs bind only transforms and opacity so that they never cause layout while they run; on the Web the browser owns scrolling ([native scrolling](./web-native-scrolling)). Sheets with scrolling content or text fields keep `bottomSheet()`.

`reorder()`, `scrollHeader()` and predictive back have no graph form yet, and layout-affecting properties stay out of graphs by design. Keep using those APIs where you need them.
