# Motion recording

**In source, not published yet (Beta).** Perform a motion once, with a drag, a spring or an animation that another tool runs, and keep it as a motion document. You can edit that document, replay it with `animate()` and sample it with [`createScene()`](./sampled-scenes). Web, NativeScript, Node and SwiftUI share the recorder and write the same JSON.

```ts
import { createRecorder } from '@rafaelaugusto/jolt/scene/record'

const recorder = createRecorder()
recorder.capture(0, { card: { x: 0, y: 0, opacity: 1 } })
recorder.capture(16.7, { card: { x: 4, y: -1, opacity: 1 } })
// one call per frame
recorder.cue('release', 420)
const document = recorder.finish()
```

`capture(time, nodes)` takes milliseconds from any clock and numbers per node, in the units of `animate()`. `cue(name, time)` marks an instant. `finish()` returns the document.

## What you get {#document}

```json
{
  "version": 1,
  "motions": {
    "card": {
      "keyframes": { "x": [0, 180, 0], "rotate": [0, 36, 0] },
      "transition": { "duration": 1900, "ease": "linear", "times": [0, 0.21, 1] }
    }
  },
  "sequences": {
    "recording": {
      "steps": [
        { "target": "card", "motion": "card", "at": 0 },
        { "cue": "release", "at": 420 }
      ]
    }
  }
}
```

- One motion per node, under the node's name. Time starts at the first capture.
- Only the keyframes the motion needs. A straight move keeps two; a curve keeps as many as it takes to stay within the tolerance. Between keyframes the value moves in a straight line.
- A property that never leaves its neutral value is left out.
- Numbers are rounded to two decimals, four for opacity and scale.

| Option      | Meaning                                                                                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tolerance` | The largest error a dropped sample may leave. One number for every property, or one per property. Defaults: 0.5 for positions and angles, 0.01 for opacity, 0.005 for scale. |
| `sequence`  | Name of the sequence in the document. `recording` by default.                                                                                                                |

## Replay {#replay}

A recorded motion holds the arguments of `animate()`, and the whole document is a scene:

```ts
const { keyframes, transition } = document.motions.card
motion.animate(view, keyframes, transition)

const scene = createScene(document)
scene.sampleAt(scene.duration / 2).nodes.card
```

Since the document is data, editing it is editing JSON: trim the keyframes, change a duration, or move the motion into another sequence and give it a different curve.

## Web {#web}

`recordElements()` reads elements for you. On every animation frame it takes the translation, scale, rotation and opacity that the browser computed for each element, whatever moves it: Jolt, CSS, another library or a pointer.

```ts
import { recordElements } from '@rafaelaugusto/jolt/web/record'

const recording = recordElements({ card, badge })
// perform the motion
recording.cue('release')
const document = recording.stop()
```

`cue(name)` marks the instant and samples it, so a peak between two frames is kept. `stop()` takes a last sample and returns the document. `cancel()` drops it. The options are those of `createRecorder()`.

<Clip name="web-orchestration-record-chromium" caption="Chromium on macOS: a real pointer drag is recorded, with the spring that brings the card back. The second card then replays the document, sampled forwards and backwards, played by animate() and scrubbed. This is browser footage." />

## SwiftUI {#swiftui}

`joltRecord` captures the values a view is drawn with while a recorder is set, on iOS 17+ and macOS 14+. That includes every frame of a SwiftUI animation and a gesture in progress.

```swift
import JoltSwiftUI

@State private var recorder: JoltRecorder?
@State private var offset = CGSize.zero

Card()
    .offset(offset)
    .rotationEffect(.degrees(offset.width / 5))
    .joltRecord("card", in: recorder, x: offset.width, y: offset.height, rotate: offset.width / 5)

Button("Record") { recorder = try? JoltRecorder() }
Button("Stop") {
    let document = try? recorder?.finish()
    recorder = nil
}
```

Pass `joltRecord` the same values you give to `offset`, `scaleEffect`, `rotationEffect` and `opacity`. `document.json.text(pretty: true)` gives the JSON, and `JoltScene(document)` replays it with [`joltFrame`](./sampled-scenes#swiftui). For values SwiftUI does not animate, call `recorder.capture(_:at:)` yourself.

<Clip name="swiftui-record-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: a finger drags the card and lets go while recording. The 147 samples become 39 keyframes of JSON, and a second card replays them forwards, backwards and at instants picked with a slider. Not a physical-device recording." />

## Limits {#limits}

- `recordElements()` reads 2D transforms and opacity. A 3D rotation is not read, and neither is motion that comes from layout, such as a change of `width` or `left`.
- Between two samples a rotation is read the shorter way, so more than half a turn within one frame is read backwards.
- It is an authoring tool. Reading computed style on every frame forces the browser to resolve styles, so leave it out of what you ship.
- SwiftUI does not expose the values a view is drawn with, so `joltRecord` records what you pass it.
- NativeScript has no view reader. Its animations run in the platform, and asking a view for its position on every frame would cost a native call per view per frame. Feed `createRecorder()` with values you already have, such as a pan gesture's.
- Colors, text and paths are not recorded.

## Cost {#cost}

`/scene/record` is 1.5 KB gzip and `/web/record` 2.0 KB, and neither is loaded by other entries. In Node 26 on an Apple Silicon Mac, ten seconds at 60 fps for two nodes took 0.8 ms to capture and 1.3 ms to reduce.
