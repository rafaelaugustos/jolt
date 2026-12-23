# Sampled scenes

**In source, not published yet (Beta).** `createScene()` answers one question: what does the whole scene look like at this instant? It needs no view, clock or animation frame, so the same motion document can drive a video export, an editor's playhead, thumbnails, reverse playback or a server render. Web, NativeScript, Node and workers share one entry, and SwiftUI has the same API in `JoltScene`.

```ts
import { createScene } from '@rafaelaugusto/jolt/scene'

const scene = createScene(
  {
    version: 1,
    curves: { enter: { type: 'spring', duration: 620, bounce: 0.32 } },
    sequences: {
      intro: {
        steps: [
          {
            target: 'card',
            motion: { keyframes: { x: [-150, 0], opacity: [0, 1] }, transition: 'enter' },
          },
          {
            target: 'chips',
            at: '-220',
            motion: { keyframes: { y: [46, 0] }, transition: 'enter', stagger: 110 },
          },
          { cue: 'ready' },
        ],
      },
    },
  },
  { targets: { chips: ['chip-0', 'chip-1', 'chip-2'] } },
)

const frame = scene.sampleAt(617)
frame.nodes.card // { x: …, opacity: … }
```

Times are milliseconds, like everywhere else in Jolt. Calls are independent: any order, any direction, any number of times gives the same frame.

## What you get {#frames}

- `sampleAt(ms)` returns `{ time, nodes }`. Numbers use the units of `animate()`, `scale` is split into `scaleX` and `scaleY`, and colors come back as `rgba()`. The time is clamped to the scene.
- `duration` is when everything has settled. A step that repeats forever makes it `Infinity`; `sampleAt()` still works.
- `cues` lists every named cue with its time, for sound or captions.
- `frames(fps)` yields every frame from the start until the scene has settled.

Rendering stays yours. For example, a frame as CSS:

```ts
for (const { nodes } of scene.frames(60)) {
  const { x = 0, opacity = 1 } = nodes.card as Record<string, number>
  await draw(`transform: translate(${x}px); opacity: ${opacity}`)
}
```

## Options {#options}

| Option          | Meaning                                                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `sequence`      | Which sequence to plan. Optional when the document has one.                                                                            |
| `nodes`         | Values before the first step, such as `{ card: { x: 40, backgroundColor: '#fff' } }`. Nodes that nothing animates stay in every frame. |
| `targets`       | The nodes behind a target slot, in stagger order. By default a slot is one node with its name.                                         |
| `parameters`    | Numbers for the document's parameters.                                                                                                 |
| `reducedMotion` | Spatial motion rests at its end; opacity and colors keep their timing.                                                                 |
| `seed`          | Fixes the pauses drawn from a `repeatDelay` range.                                                                                     |

## SwiftUI {#swiftui}

The same document gives the same frames in Swift, on iOS 17+ and macOS 14+. `JoltScene` is `Sendable`, so you can plan and sample it off the main actor.

```swift
import JoltSwiftUI

let scene = try JoltScene(
    JoltMotionDocument(json: data),
    targets: ["chips": ["chip-0", "chip-1", "chip-2"]])

struct Stage: View {
    let frame: JoltSceneFrame
    var body: some View {
        Card().joltFrame(frame["card"])
    }
}

for frame in try scene.frames(fps: 60) {
    let image = ImageRenderer(content: Stage(frame: frame)).cgImage
}
```

`joltFrame(_:)` applies transforms, opacity and shadow without animating toward them. Paint is in the node's `colors`: `Color(frame["card"]!.colors["backgroundColor"]!)`.

<Clip name="swiftui-scene-ios" caption="iPhone 17 Pro / iOS 27.0 simulator, real XCTest touches: one scene plays, plays backwards, then a slider visits three instants out of order. The six stills below are samples of the same scene. Not a physical-device recording." />

## Rules worth knowing {#rules}

- The plan follows [sequences](./sequences): a step without `at` waits for the previous one to arrive, which for a spring is before it settles. A step that interrupts another continues from its value and velocity.
- A step touches its node when it starts, not before. To hide a card until its entrance, give it `opacity: 0` in `nodes`. `seekableTimeline()` differs: it holds each first keyframe from zero.
- A scene has no layout. Percentages and other values that need a measured size are rejected, and so are named CSS colors. Write colors as hex or `rgb()`.
- Haptics are ignored. Interactions, callbacks and layout animation stay outside.
- SVG arcs are measured exactly in TypeScript and through cubic curves in Swift, both within the 0.025 units that sampled paths already allow.

## Cost {#cost}

The entry adds nothing to the others and is 18.3 KB gzip on its own, mostly the document validator and the curves. In Node 26 on an Apple Silicon Mac, a plan of 200 steps took about 5 ms and each of its frames, with up to 200 nodes, about 0.07 ms.
