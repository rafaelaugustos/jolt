# Interaction graphs

An interaction graph describes a gesture as data: inputs feed values, values drive view properties, and only the events you declare reach your code. `interaction()` compiles one interaction of a motion document into a packed program and hands it to one executor per platform. iOS runs it in Objective-C on the display link, Android in Java on the Choreographer, and the Web in the runtime frame loop. Touch input, springs, release velocity, snaps, bounds, mappings and bindings stay in that executor; JavaScript is not called for each frame.

This is a source candidate tracked by #636 and is not yet in a published release. The existing `press()`, `drag()`, `gestures()` and `bottomSheet()` APIs are unchanged; see [migrating from session APIs](#migration).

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

| Part     | Supported                                                                                                                                                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inputs   | `pan` (`target`, optional `handle`, `axis` `x`, `y` or `both`) with the channels `x`, `y`, `velocityX`, `velocityY` and `active`; `press` (`target`) with `pressed`, which is 0 or 1. `pinch`, `rotate` and `scroll` are valid in a document but rejected when `interaction()` compiles it. |
| Values   | `drag` follows one pan axis, with optional `initial`, `bounds`, `rubberband` and `release`. `spring` follows another value or channel with a named or inline spring curve. `program` evaluates a scalar program over other values.                                                          |
| Bindings | `x`, `y`, `scale` (expands to `scaleX` and `scaleY`), `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY` and `opacity`, each optionally through a piecewise linear `map` with `clamp`. Layout properties are not bindable, so a graph never triggers layout while it runs.                  |
| Events   | `{ value, crosses, direction }` fires when a value crosses an amount: `up` while it increases, `down` while it decreases, `any` either way. The handler receives the value.                                                                                                                 |

Positions are DIPs on NativeScript and CSS pixels on the Web, rotation is degrees, velocities are units per second and `friction` is decay per millisecond. The same document compiles on every platform; only the executor changes.

## Release, interruption and cancellation {#release}

Releasing a drag projects where its velocity would carry it, `position + velocity / (1000 × −ln friction)`, and springs to the closest `snap` stop while keeping that release velocity. Without `snap`, it springs back to where the contact began.

`dismiss` leaves toward `to` instead and emits its `event` when the value has passed the outermost stop in the release direction by `distance`, or when it is at or past that stop and moving toward it at `velocity` or more. A pair in `to` is `[toward smaller values, toward larger values]`. The swipe-to-dismiss row below uses one; the sheet uses a single bottom edge.

A new contact on a moving value stops it under the finger and takes it over. A contact that lifts before the pan activates lets the value continue toward its previous target. `cancel()`, a system cancel and app suspension end every contact: drags return to the stop nearest where they started, without velocity. With reduced motion, springs jump to their targets; events still fire.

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
graph.update({ width: newWidth }) // keeps the dragged position
graph.dispose()
```

Supply a view for every slot. On Android, the view that receives a `pan` (its `handle`, or else its `target`) must be a `GestureSurface`; a `press` target can be any view, and an existing NativeScript touch listener keeps receiving events. The interaction attaches once every slot is loaded and has a native view, detaches when one unloads and reattaches when it loads again with each drag where it was. It follows the app's reduced motion setting and global time scale. `frames` counts executor steps and `events` counts calls into JavaScript.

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

<Clip name="interaction-graphs-ios" caption="Real XCTest touch input on an iOS simulator: a drag that snaps and is flicked between stops, a held press that scales the button, a row swiped past its dismiss distance, and a sheet pulled up and flicked down. The counter reached 760 native frames and 3 JavaScript events, one per declared event. Simulator recording, not a physical-device performance measurement." />

<Clip name="interaction-graphs-android" caption="The same lab on an Android emulator with OS input from adb: snapping drag, held press, swipe-to-dismiss and sheet. The counter ended at 656 native frames and 3 JavaScript events. Emulator recording, not a physical-device performance measurement." />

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

Pointer Events feed `pan` and `press` with the same activation rules as the native platforms. While attached, a pan target owns `touch-action` for the other axis and `user-select: none`. Bindings are motion values bound to the elements. `pause()`, `play()`, `cancel()` and `dispose()` follow the runtime's [interaction lifecycle](./web-lifecycle), and disposing the runtime disposes the graph.

<Clip name="interaction-graphs-chromium" caption="The Web fixture in Chromium, driven by Playwright mouse input: snapping drag, held press, swipe-to-dismiss and sheet, all from the same documents. The counter ended at 708 frames and 3 events. Browser recording; Firefox and WebKit run the same suite in CI without a recording." />

## Counting JavaScript work {#counting}

Each executor counts the frames it steps and the events it delivers. `npm test` drives the TypeScript executor through a drag with snap, a press, a sheet and a swipe-to-dismiss row and checks that only declared events are delivered. The Python parity suite runs the same traces through the C and Java ports, and `npm run web:interaction-graphs:test` repeats them in Chromium, Firefox and WebKit with real pointer input. For each trace, the drag and press deliver no events; the sheet and row deliver only theirs.

## Migrating from session APIs {#migration}

The existing gesture APIs keep their native sessions and behavior in this release. A new interaction can use a graph instead:

| Session API                       | Graph equivalent                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| `press(view, { scale })`          | A `press` input, a `spring` value following `touch.pressed` and a mapped `scale` binding.        |
| `drag(view, { bounds, snap })`    | A `drag` value with `bounds`, `rubberband` and `release.snap`, bound to `x` or `y`.              |
| Swipe-to-dismiss with `drag()`    | A `drag` value with `release.dismiss.to` as a pair and an `opacity` binding through a `program`. |
| `bottomSheet()` drag and backdrop | A `pan` with a `handle`, snap stops, a single `dismiss` edge and a mapped backdrop `opacity`.    |

These parts of the session APIs have no graph form yet: keyboard following, scroll handoff and accessibility actions in `bottomSheet()`; `gestures()` pinch and rotation; `reorder()`, `scrollHeader()` and predictive back; layout-affecting properties; and SwiftUI and Nitro executors. Keep using those APIs where you need them.
