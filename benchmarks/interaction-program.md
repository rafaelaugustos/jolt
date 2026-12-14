# Interaction program, format 2

`compileInteraction` in `src/core/interaction-graph.ts` turns one interaction of a motion document into a flat array of numbers, `packed`. Every executor reads the same array: `src/core/interaction-core.ts` (Web), `platforms/ios/src/JoltInteractionCore.h` (iOS) and `platforms/android/java/org/rafaelaugusto/jolt/InteractionCore.java` (Android). A port to another runtime (SwiftUI, Nitro) reads this layout and implements the calls below; `benchmarks/interaction-graph-tests` is the conformance suite.

The first number is the format. An executor rejects a program whose format it does not know. `interactionFormat` changes whenever the layout or the meaning of a field changes.

## Layout

All numbers are doubles. Indices count from 0.

```
header    format(2) inputCount nodeCount crossingCount eventCount motionCount
inputs    (kind axis) × inputCount
nodes     node × nodeCount
crossings (event node at direction) × crossingCount
motions   (event node when) × motionCount
```

**Inputs.** `kind`: 0 pan, 1 press, 2 pinch, 3 rotate. `axis`: 0 x, 1 y, 2 both; pinch, rotate and press use 2. Adapters keep the input names, kinds and slots in `CompiledInteraction.inputs`, in the same order.

**Nodes** come in dependency order: a node reads only nodes before it. The first number is the node kind.

| Kind | Layout                                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------- |
| 0    | Channel: `0 input channel`                                                                                       |
| 1    | Drag: `1 input axis start initial min max rubberband stiffness damping mass projection snapCount snaps… dismiss` |
| 2    | Spring: `2 source hasInitial initial stiffness damping mass`                                                     |
| 3    | Program: `3 inputCount sources… instructionCount instructions…`, as in format 1                                  |

Channel codes: 0 `x`, 1 `y`, 2 `velocityX`, 3 `velocityY`, 4 `active`, 5 `pressed`, 6 `pointerX`, 7 `pointerY`, 8 `scale`, 9 `velocity`, 10 `rotation`. `x` and `y` are the pan translation since it activated. `pointerX` and `pointerY` are where the contact (the centroid of all contacts) is on the pan's view, from its top-left corner in its own units. `scale` starts at 1 and multiplies with each pinch step; `rotation` starts at 0 degrees. `velocity` is the pinch or rotation velocity, per second.

Drag fields:

- `axis`: 0 the pan's x, 1 the pan's y, 2 a pinch, 3 a rotation. Pinch values multiply by each pinch factor; rotation values add each step in degrees.
- `start`: 0 the value starts where it is; 1 it jumps to the pointer (`pointerX` or `pointerY` on its axis) at touch down and follows the pointer while held. Pan only.
- `initial`: the starting value. A pinch value defaults to 1. An adapter that rebuilds a program (`update()`) writes the current value at `CompiledInteraction.initials[node]`.
- `min`, `max`: bounds; ±1e9 stands for open. `rubberband` is 0 for hard bounds, else the resistance factor.
- `stiffness`, `damping`, `mass`: the release spring.
- `projection`: seconds of velocity added to the release position, `1 / (1000 × −ln friction)`, 0 without a release rule.
- `snaps`: stops in document order. Without stops the release target is the projected position within the bounds.
- `dismiss`: `-1`, or `event hasSmaller smaller hasLarger larger distance velocity` (`distance` and `velocity` are -1 when absent).

**Crossings**: `direction` is 1 up, -1 down, 0 either way.

**Motions** (new in format 2): `when` is 0 for release, 1 for settle. A drag node has at most one of each; the compiler rejects a second.

## Calls

Every executor has the same calls. Adapters translate platform input into them and step the executor once per frame.

| Call                                   | Meaning                                                                                                                                                                                                                                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `locate(input, x, y)`                  | Pan only. Where the contact is on the pan's view. Called before `contact(down)` and before each `move`. Pointer-start values that have jumped but are not yet held follow it.                                                                                                                         |
| `contact(input, down, cancelled)`      | Touch down or up on a pan, pinch or rotate before it activates. Down stops moving values under the finger and jumps pointer-start values. Up lets a stopped value continue to its previous target; a pointer-start value that jumped is released there (release event) or, when `cancelled`, returns. |
| `begin(input)`                         | The input is recognized: a pan past its slop, a pinch or a rotation past its threshold. Its values are held.                                                                                                                                                                                          |
| `move(input, dx, dy, vx, vy)`          | Pan movement since the last call and the pan velocity.                                                                                                                                                                                                                                                |
| `pinch(input, factor, velocity)`       | Scale change since the last call, as a factor, and the scale velocity per second.                                                                                                                                                                                                                     |
| `rotate(input, degrees, velocity)`     | Rotation since the last call and its velocity in degrees per second.                                                                                                                                                                                                                                  |
| `end(input, vx, vy, cancelled)`        | The input ends. Pinch and rotate pass their velocity as `vx`. Held values take their release rule (release event) or, when `cancelled`, return to the stop nearest where they started.                                                                                                                |
| `press(input, down)`                   | Press inputs.                                                                                                                                                                                                                                                                                         |
| `to(node, target, velocity, animated)` | App-set target for a drag node, clamped to its bounds. A held value leaves the finger. `velocity` NaN keeps the current velocity, so retargeting a moving spring is continuous. `animated` false jumps. No release event.                                                                             |
| `cancel()`                             | Cancel every contact.                                                                                                                                                                                                                                                                                 |
| `step(seconds)`                        | Advance in 1/240 s substeps, evaluate crossings and settle events, and report whether anything still moves.                                                                                                                                                                                           |
| `drain()`                              | Events since the last drain, as `event value` pairs.                                                                                                                                                                                                                                                  |

**Release** is queued when a finger lets go of a drag value, with the target its release rule chose; a dismiss queues the dismiss event instead. A cancelled contact queues nothing. **Settle** is queued by `step` once a value that was released or retargeted by `to()` is at rest, not held and its input is not touched. It fires once per release or `to()`; a new contact or target before rest replaces it.

## Adapter rules

These are not in the program but every platform follows them:

- Pan slop is 8 points; a single-axis pan fails when it moves 12 across before 8 along. A failed pan sends `contact(input, false, true)`.
- Pinch begins once the distance between two contacts changes by 8 points; rotation once the contacts travel 8 points around their midpoint. iOS uses `UIPinchGestureRecognizer` and `UIRotationGestureRecognizer`, which apply their own thresholds.
- Pinch and rotate read the first two contacts. When one of them lifts, they end.
- Velocities come from the last 80 ms of samples.
- Inputs on one view recognize together. Each input is a gesture relation endpoint.
- A pan may start on buttons inside its view. Once it activates it takes the contact from them, so their tap is cancelled, unless a related recognizer on the same contact can still recognize. The Web only does this with `panFromPress`, and then suppresses the click that follows.
- Accessibility actions call `to()` with the next or previous stop and then the value's release handler, as a finger release would.

## Changes from format 1

- Header gains `motionCount`; a motions section follows the crossings.
- Input kinds 2 (pinch) and 3 (rotate).
- Channel codes 6 to 10.
- Drag nodes gain `start` after `axis`, and `axis` gains 2 and 3.
- New calls: `locate`, `pinch`, `rotate`, `to`; `contact` gains `cancelled`.
