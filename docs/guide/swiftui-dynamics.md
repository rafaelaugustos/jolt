# SwiftUI: releases, physics and gestures

**Not in 0.1.0 (Beta).** These APIs ship in the next `JoltSwiftUI` release, for iOS 17+ and macOS 14+. They bring to SwiftUI what [drag](./drag), [gravity](./gravity), [circle physics](./circle-physics), [interaction graphs](./interaction-graphs), [reorder](./reorder) and [presets](./presets) already do on NativeScript and the Web. See [installation](./swiftui) and [ownership](./swiftui-motion).

## Drag releases {#drag}

`JoltDragModel` uses the speed of the release. With `.snap` it springs to the stop nearest to where the view would coast, so a short flick can pass several stops. Without stops the view stays where you leave it.

```swift
@StateObject private var drag = try! JoltDragModel(
    bounds: .init(x: 0...240, y: 0...0),
    snaps: [0, 80, 160, 240].map { CGPoint(x: $0, y: 0) },
    axis: .x, rubberband: true)

Card().joltDrag(drag)
```

- `axis: .x` or `.y` locks the other direction.
- `rubberband: true` lets the view pass a bound with growing resistance and spring back. Without it the bound is hard: the view never goes past it, not even while a spring settles.
- `release: .inertia(friction: 0.998)` coasts to a stop inside the bounds, or to a stop if the model has any.
- A finger or mouse that rests for more than 80 ms before it lifts throws nothing.
- x grows from the leading edge. In right-to-left layouts the view now follows the finger; before, it moved the other way.

Reduce Motion places the view at its destination at once.

## Gravity and delay {#gravity}

```swift
Ball().joltMotion(
    to: dropped ? try! JoltPose(y: 120) : .identity,
    transition: try! .gravity(acceleration: 1800, restitution: 0.55).delay(90))
```

`.gravity` falls toward the target in points per second squared and bounces on it without passing it. `restitution` is the share of speed each bounce keeps, from 0 to less than 1; a value that would need more than 512 bounces or 60 seconds is rejected when the motion starts. In `joltMotion` a pose falls along the straight line of its change, and SwiftUI blends an interruption. A `JoltMotionValue` hands its velocity over instead.

`.delay(_:)` works with every transition and `JoltPresetParameters(delay:)` with every preset. A repeating animation waits only before its first pass.

`JoltTransition.Kind` has two new cases, `gravity` and `segments`. Add them if your code switches over every case.

## popOut and attention presets {#attention}

`JoltPreset.popOut` grows a little before it leaves, like the shared recipe. Nine attention presets play over the view's own pose and return to it: `pulse`, `bounce`, `shake`, `wiggle`, `heartbeat`, `jelly`, `flash`, `tada` and `spin`.

```swift
Bell().joltAttention(.shake, trigger: unread)
Dot().joltAttention(.pulse, while: recording)
```

`milliseconds:` stretches the whole recipe. For control from a model, keep a `JoltAttentionPlayer` with `play`, `finish`, `cancel` and `pause`. Reduce Motion skips the presets that move the view and keeps `flash`.

<Clip name="swiftui-release-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: a slow release takes the near stop, a flick reaches the last one, the elastic edge returns, four balls drop with staggered delays, cards leave with popOut, and five attention presets play. Not a physical-device recording." />

## Circle physics {#physics}

`JoltPhysicsWorld` runs the same C kernel as the NativeScript iOS plugin: circles that fall, collide, hang from springs and settle on snap points. `JoltPhysicsBoard` draws them with your views.

```swift
@StateObject private var world = try! JoltPhysicsWorld(
    size: CGSize(width: 340, height: 440),
    bodies: [
        .init("swing", radius: 30, x: 80, y: 120,
              attachment: .init(anchor: CGPoint(x: 110, y: 0), length: 110, line: .init())),
        .init("ball", radius: 40, x: 170, y: 220, mass: 2),
    ])

JoltPhysicsBoard(world) { id in Circle().fill(id == "ball" ? .indigo : .cyan) }
    .frame(width: 340, height: 440)
```

Positions are centers in points, with x to the right in every language. A board of another size scales positions, anchors and snap points; radii and spring lengths stay the same. The view of a body is built once, not once per frame.

|                        | Limit                                                         |
| ---------------------- | ------------------------------------------------------------- |
| Bodies                 | 1–16, radius 12–256 pt, mass 0.1–100, no overlap at the start |
| Speed                  | 1,200 pt/s, also while a finger holds the body                |
| Springs between bodies | 32, at most 4 per body                                        |
| Snap points            | 1–8 per body; not with an attachment or a link                |

`impulse`, `attach`, `link`, `unlink`, `snap(_:to:)`, `reset`, `cancel`, `pause`, `play` and `snapshot()` control the world. The clock stops when every body rests. `status` tells `running`, `sleeping`, `paused`, `invalidBounds` or `disposed`. A stall longer than 100 ms is dropped, not caught up. Reduce Motion pauses the world; pass `reducedMotion: .ignore` only when the motion is the content.

A body has no accessibility action of its own. Offer buttons that call `snap(_:to:)` or `impulse` for anything a person has to do.

<Clip name="swiftui-physics-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: a circle is thrown, another settles on a snap point, a spring pulls a third one to the finger, then an impulse, pause and reset. Not a physical-device recording." />

## Pinch, rotation and app targets in graphs {#graphs}

`JoltInteractionGraph` now takes `pinch` and `rotate` inputs, drag values with `start: 'pointer'`, and targets from your code. The documents are the same ones the [other platforms](./interaction-graphs#inputs) run.

```swift
try graph.move("scale", to: 1)                  // with the value's own spring
try graph.move("split", to: 160, animated: false)
let speed = try graph.velocity("x")
```

`move` keeps the value inside its bounds, ignores its snap points and throws if the name is not a drag value. Pinch and rotation use SwiftUI's `MagnifyGesture` and `RotateGesture`, so their start thresholds are Apple's. `scroll` inputs are still rejected.

<Clip name="swiftui-graph-gestures-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: two fingers scale the photo to 2× and turn it to 90°, one finger pans it, the app resets it, then a touch places the divider, a drag moves it and the app centers it. Not a physical-device recording." />

## Horizontal and grid reorder {#reorder}

`JoltReorderCollection` drags whole items: after a 350 ms press on iOS, at once with a mouse on macOS. The model's `layout` places them.

```swift
@StateObject private var photos = try! JoltReorderModel(
    ids, rowHeight: 84, spacing: 10, layout: .grid(columns: 3)) { move in
        save(move.key, before: move.beforeKey)
    }

JoltReorderCollection(photos) { id in Photo(id) }
```

- `.horizontal`: `rowHeight` is the item's width. `measuresRows: true` measures each width.
- `.grid(columns:)`: equal cells that share the width; `rowHeight` is their height.
- Holding an item near an edge scrolls. Horizontal order and grid columns follow the layout direction.
- VoiceOver gets "Move back" and "Move forward", which you can [translate](./accessibility-text#swiftui). On macOS the arrow keys move the focused item.
- Reduce Motion reorders without animation.

`JoltReorderList` and `JoltLazyReorderList` do not change.

<Clip name="swiftui-reorder-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: an item moves two places in a horizontal list, another scrolls to the end at the edge, then two grid cells move, one of them while the grid scrolls. Not a physical-device recording." />

## Frame rate {#frame-rate}

`JoltClock` asks for the display's full rate, up to 120 Hz. An iPhone with ProMotion also needs this key in the app's Info.plist; without it iOS keeps the clock at 60 Hz. Xcode does not add it from a build setting, so put it in an Info.plist file.

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

`try JoltClock.shared.setFrameRate(.upTo(60))` sets a lower limit, from 10 to 240, to save energy. On a Mac with a 120 Hz display the clock measured 120 updates per second before and after this change, and 29.7 with `.upTo(30)`. ProMotion on an iPhone was not measured.

## Evidence and limits {#limits}

Generated fixtures compare gravity, drag releases, delays, popOut, the attention presets and complete physics sessions with the shared TypeScript solvers. UI tests drive the four labs with real touches on the iOS simulator, also in a right-to-left layout. The recordings are from the iOS simulator; they show behavior, not device performance.
