# Directed scenes

**In source, not published yet (Beta).** `stageScene()` directs a [sampled scene](./sampled-scenes) with four things written as data: parts that follow other parts, rules about space, a camera and values driven by sound. The result is still a function of time. Any instant, in any order, gives the same frame, so a directed scene exports, scrubs and plays backwards like the scene under it. Web, NativeScript, Node and workers share one entry, and SwiftUI reads the same JSON as `JoltSceneStaging`.

This camera moves flat layers. It is unrelated to the [SceneKit camera](./scene-camera), which moves a real 3D camera on iOS.

```ts
import { createScene } from '@rafaelaugusto/jolt/scene'
import { stageScene } from '@rafaelaugusto/jolt/scene/stage'

const staged = stageScene(createScene(document), {
  viewport: { width: 760, height: 300 },
  nodes: {
    lead: { x: 60, y: 130, width: 48, height: 48 },
    tail: { x: 72, y: 142, width: 24, height: 24 },
    label: { x: 130, y: 138, width: 150, height: 32 },
    wall: { x: 330, y: 60, width: 56, height: 130 },
    sun: { x: 560, y: 20, width: 60, height: 60, z: 900 },
  },
  secondary: [
    { type: 'follow', node: 'tail', target: 'lead', stiffness: 140, damping: 14 },
  ],
  constraints: [
    { type: 'distance', node: 'label', target: 'lead', min: 90, max: 130 },
    { type: 'avoid', node: 'label', others: ['wall'], gap: 8 },
    { type: 'inside', node: 'label', padding: 8 },
  ],
  camera: { follow: { node: 'lead', stiffness: 36, damping: 10 }, perspective: 800 },
})

staged.sampleAt(1200).nodes.label // { x: …, y: … }
```

`nodes` is where each node rests: its box in the viewport and an optional depth `z`, larger meaning farther away. A frame keeps the meaning it has in a sampled scene: `x` and `y` are offsets from that box, so whatever draws a sampled scene draws a directed one. `duration` grows by the time springs need to settle and by the length of the audio.

Each instant is built in a fixed order: the scene, then audio, secondary motion, rules and the camera. Pass `null` instead of a scene to direct an interface that has no animation of its own.

## Secondary motion {#secondary}

| Type      | What it does                                                                                                                                                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `follow`  | Copies `properties` of `target` (`x` and `y` by default), scaled by `amount`. `delay` trails by milliseconds. `stiffness` adds a spring, which overshoots unless `damping` is raised. `anticipate` moves against the motion that comes in `lead` ms. |
| `sway`    | Leans `property` (`rotate`) by `amount` per unit of the target's speed along `axis`, in units per second, up to `limit` degrees. It is a spring, so it swings back when the target stops.                                                            |
| `breathe` | Adds a sine of `amount` to `property` every `period` milliseconds. `phase` shifts it, from 0 to 1.                                                                                                                                                   |

Followers can follow followers, which gives a chain. Springs are solved from the start of the scene in fixed steps and cached, so instant 2000 is the same whether you played up to it or jumped there.

<Clip name="swiftui-stage-secondary-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: three followers chase the lead in a chain, a ring arrives late, the tag sways with speed, the block winds up before it moves and the badge breathes. The scene then plays backwards and a slider visits instants out of order. Not a physical-device recording." />

## Spatial rules {#constraints}

| Type       | What it keeps                                                                                         |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| `inside`   | The node within `bounds`, or the viewport, less `padding`.                                            |
| `avoid`    | The node out of `others`, with a `gap`, leaving along the shorter way.                                |
| `distance` | The distance between the centers of the node and `target` between `min` and `max`.                    |
| `lookAt`   | The node's right side pointing at `target`. `offset` adds degrees.                                    |
| `flow`     | `nodes` in rows that wrap at `bounds`, or the viewport, with a `gap`. `align` is `start` or `center`. |

Rules run in the order you write them, four times over, so a later rule wins when two disagree. Put the rule you care most about last.

Rules also hold outside playback. `resolve(frame)` applies the rules and the camera to values you already have, such as a drag in progress, and when the space changes you stage again with the new viewport:

```ts
const rules = stageScene(null, { viewport, nodes, constraints })
const { nodes: placed } = rules.resolve({
  time: 0,
  nodes: { pointer: { x: dragX, y: dragY } },
})
```

<Clip name="swiftui-stage-constraints-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: a finger drags the pointer. The label keeps its distance, stays inside the stage and never covers the wall, the arrow keeps pointing at the pointer, and the four chips wrap into two rows when the stage narrows. Not a physical-device recording." />

## Camera {#camera}

| Field                    | Meaning                                                                                                                                       |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `x`, `y`, `zoom`, `roll` | Where the camera looks, how close and its tilt in degrees.                                                                                    |
| `follow`                 | Keeps a node centered. With `stiffness` the camera trails it on a spring.                                                                     |
| `frame`                  | Keeps `nodes` in view with `padding`, zooming between `min` and `max`. It fits the viewport, so another aspect ratio reframes the same scene. |
| `perspective`            | Distance from the eye to depth 0. A node at depth `z` is drawn at `perspective / (perspective + z)` of its size and moves that much less.     |
| `dolly`                  | Moves the camera into depth. A number, or `{ node, property }` to animate it from the scene.                                                  |
| `orbit`                  | Turns the camera around the vertical axis at depth `pivot`, in degrees.                                                                       |
| `focus`                  | Depth of field: `node` or `depth` stays sharp and the rest gains `blur` with distance, by `aperture`, up to `max`.                            |
| `node`                   | A rig node in the scene: its `x` and `y` pan, `scale` zooms, `rotate` rolls and `rotateY` orbits. This is how you keyframe a camera move.     |

The camera writes the result into each node: `x`, `y`, `scaleX`, `scaleY` and `rotate` as before, plus `blur` in pixels and `zIndex` for stacking, with nearer nodes on top. A node behind the eye gets `opacity: 0`. The frame also carries `camera`, the pose in use, as `{ x, y, zoom, rotate, orbit, dolly }`.

<Clip name="swiftui-stage-camera-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: three shots of one scene. Follow trails the subject while far layers stay out of focus, Frame keeps two subjects in view and refits when the stage turns tall, and Orbit swings around them with depth blur. Not a physical-device recording." />

## Audio {#audio}

Audio reaches a scene as numbers: an `envelope` of loudness and timed `marks`. A drive turns one of them into a property.

```ts
import {
  amplitudeEnvelope,
  detectBeats,
  pausesBetween,
} from '@rafaelaugusto/jolt/scene/stage'

const buffer = await context.decodeAudioData(bytes)
const envelope = amplitudeEnvelope(buffer.getChannelData(0), buffer.sampleRate)
const words = [
  { time: 300, type: 'word', value: 'Jolt', duration: 380 },
  { time: 800, type: 'word', value: 'moves', duration: 600 },
]
const audio = {
  envelope,
  marks: [...detectBeats(envelope), ...words, ...pausesBetween(words), ...phonemes],
  drive: [
    { node: 'bar', property: 'scaleY', source: 'envelope', mode: 'set', smooth: 60 },
    { node: 'ring', property: 'scale', source: 'beat', shape: 'pulse', amount: 0.3 },
    { node: 'caption', property: 'opacity', source: 'word', shape: 'gate', mode: 'set' },
    {
      node: 'mouth',
      property: 'scaleY',
      source: 'phoneme',
      values: { AA: 1, M: 0.06 },
      mode: 'set',
    },
  ],
}
```

| Shape   | Level over time                                                                                           |
| ------- | --------------------------------------------------------------------------------------------------------- |
| `pulse` | Jumps to the mark's strength and fades over `decay` ms. For beats.                                        |
| `gate`  | Rises in `attack` ms, holds for the mark's `duration` and falls in `release` ms. For words and pauses.    |
| `table` | Looks the mark's value up in `values` and blends to it in `blend` ms; `rest` between marks. For phonemes. |

`source: 'envelope'` reads loudness directly, averaged over `smooth` ms. The level is multiplied by `amount` and then goes into the property by `mode`: `add`, `multiply` or `set`. Without a mode, scale and opacity multiply and the rest add.

Jolt measures loudness, finds beats as jumps in loudness and finds pauses as gaps between marks. Words and phonemes come from you, for example from the timestamps a speech service returns: Jolt does not recognize speech. Nothing here plays sound either. Play the file with the platform's player and sample the scene at the player's time.

<Clip name="swiftui-stage-audio-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: a 3.2-second clip drives a face. Loudness moves the bar, eight detected beats pulse the ring, timed words fill the caption, phonemes open the mouth and the pause relaxes it. The test runs the demo muted and the video has no sound. Not a physical-device recording." />

## Web {#web}

The same call runs in the browser. Drawing is yours: this example writes each node into CSS.

```ts
for (const [id, element] of elements) {
  const {
    x = 0,
    y = 0,
    rotate = 0,
    scaleX = 1,
    scaleY = 1,
    blur = 0,
    zIndex = 0,
  } = frame.nodes[id] as Record<string, number>
  element.style.transform = `translate(${x}px, ${y}px) rotate(${rotate}deg) scale(${scaleX}, ${scaleY})`
  element.style.filter = blur ? `blur(${blur}px)` : ''
  element.style.zIndex = String(Math.round(zIndex))
}
```

<Clip name="web-orchestration-directed-chromium" caption="Chromium on macOS: one scene with followers, a swaying tag, a label under three rules, an arrow that looks at the lead and a ring on a beat. It plays and reverses, then a following camera with depth of field and a camera that frames two subjects take over, and the stage narrows. This is browser footage." />

## SwiftUI {#swiftui}

The staging is the same JSON, or the same values built in Swift, on iOS 17+ and macOS 14+. `JoltStagedScene` is `Sendable`.

```swift
import JoltSwiftUI

let staged = try JoltScene(JoltMotionDocument(json: document))
    .staged(JoltSceneStaging(json: staging))

struct Stage: View {
    let frame: JoltSceneFrame
    var body: some View {
        ZStack(alignment: .topLeading) {
            Subject().joltFrame(frame["lead"])
            Label().joltFrame(frame["label"])
        }
    }
}

Stage(frame: staged.sample(at: time))
```

`joltFrame(_:)` also applies the camera's `blur` and `zIndex`. Built in Swift, a staging reads like the data:

```swift
let staging = JoltSceneStaging(
    viewport: .init(width: 340, height: 190),
    nodes: ["pointer": .init(x: 40, y: 60, width: 28, height: 28),
            "label": .init(x: 90, y: 20, width: 96, height: 26)],
    constraints: [
        .distance(node: "label", target: "pointer", min: 60, max: 90),
        .inside(node: "label", padding: 8),
    ])
let rules = try JoltStagedScene(staging: staging)
let placed = rules.resolve(["pointer": ["x": drag.width, "y": drag.height]])
```

`JoltAudioEnvelope(contentsOf:)` measures an audio file with AVFoundation, `envelope.beats()` finds beats and `JoltAudioMark.pauses(between:)` finds pauses.

## Limits {#limits}

- Nodes stay flat and face the viewer. The camera moves, scales and blurs them, and an orbit shifts them by depth without turning them.
- Rules see boxes, not shapes: the upright box around each node after its `x`, `y`, scale and rotation.
- `zIndex` orders siblings. Nodes in different containers keep the order of their containers.
- A spring is solved for at most ten minutes of scene time and holds its value after that.
- NativeScript uses the same entry and gets the same numbers. Applying them to views every frame from JavaScript costs a native call per view, so there it suits export, thumbnails and scrubbing more than playback.
- Beat detection reads loudness only. It does not track tempo or pitch.

## Cost {#cost}

The entry is 5.4 KB gzip on its own and adds nothing to the others. In Node 26 on an Apple Silicon Mac, a scene of 24 nodes with 20 chained springs, three rules and a following camera took about 3 ms to stage, 5 ms to solve its 3.4 seconds of springs once and about 0.01 ms per frame after that.
