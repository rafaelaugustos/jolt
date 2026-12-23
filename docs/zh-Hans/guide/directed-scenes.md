# 场景编排

**已在源码中，尚未发布（Beta）。** `stageScene()` 用四种写成数据的东西来编排一个[可采样场景](./sampled-scenes)：跟随其他部分的部分、空间规则、摄像机，以及由声音驱动的数值。结果仍然是时间的函数。任意时刻、任意顺序都得到同一帧，所以编排后的场景和它底下的场景一样可以导出、拖动时间轴和倒放。Web、NativeScript、Node 和 worker 共用一个入口，SwiftUI 以 `JoltSceneStaging` 读取同一份 JSON。

这台摄像机移动的是平面图层。它与 [SceneKit 摄像机](./scene-camera)无关，后者在 iOS 上移动真正的 3D 摄像机。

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

`nodes` 描述每个节点的静止位置：它在视口中的盒子，以及可选的深度 `z`，数值越大越远。一帧的含义与可采样场景一致：`x` 和 `y` 是相对这个盒子的偏移，所以能绘制可采样场景的代码就能绘制编排后的场景。`duration` 会加上弹簧稳定所需的时间和音频的长度。

每个时刻按固定顺序构建：场景，然后是音频、次级运动、规则和摄像机。对于自身没有动画的界面，把场景换成 `null` 即可。

## 次级运动 {#secondary}

| 类型      | 作用                                                                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `follow`  | 复制 `target` 的 `properties`（默认 `x` 和 `y`），按 `amount` 缩放。`delay` 是落后的毫秒数。`stiffness` 加上弹簧，除非提高 `damping`，否则会过冲。`anticipate` 会先朝 `lead` 毫秒后的运动的反方向移动。 |
| `sway`    | 按目标沿 `axis` 的速度（单位每秒）让 `property`（`rotate`）倾斜，每单位速度 `amount`，最多 `limit` 度。它是弹簧，目标停下后会摆回来。                                                                   |
| `breathe` | 每 `period` 毫秒给 `property` 加上幅度为 `amount` 的正弦。`phase` 偏移周期，取 0 到 1。                                                                                                                 |

跟随者可以跟随跟随者，形成一条链。弹簧从场景开头按固定步长求解并缓存，所以第 2000 毫秒无论是播放到那里还是直接跳过去，结果都相同。

<Clip name="swiftui-stage-secondary-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，真实的 XCTest 触摸：三个跟随者成链追赶主体，圆环迟到，标签随速度摆动，方块在移动前先蓄力，徽标在呼吸。随后场景倒放，滑块乱序访问多个时刻。并非实体设备录制。" />

## 空间规则 {#constraints}

| 类型       | 保持什么                                                                               |
| ---------- | -------------------------------------------------------------------------------------- |
| `inside`   | 节点位于 `bounds` 或视口之内，并留出 `padding`。                                       |
| `avoid`    | 节点不压住 `others`，留出 `gap`，沿较短的方向离开。                                    |
| `distance` | 节点与 `target` 的中心距离保持在 `min` 和 `max` 之间。                                 |
| `lookAt`   | 节点的右侧指向 `target`。`offset` 追加角度。                                           |
| `flow`     | `nodes` 排成行，在 `bounds` 或视口处换行，间距 `gap`。`align` 为 `start` 或 `center`。 |

规则按书写顺序执行，连续四遍，所以两条规则冲突时后写的生效。把最重要的规则放在最后。

规则在播放之外同样有效。`resolve(frame)` 把规则和摄像机应用到你已有的数值上，例如进行中的拖拽；空间变化时，用新的视口重新编排：

```ts
const rules = stageScene(null, { viewport, nodes, constraints })
const { nodes: placed } = rules.resolve({
  time: 0,
  nodes: { pointer: { x: dragX, y: dragY } },
})
```

<Clip name="swiftui-stage-constraints-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，真实的 XCTest 触摸：手指拖动指针。标签保持距离、留在舞台内且从不盖住墙，箭头始终指向指针，舞台变窄时四个标签换成两行。并非实体设备录制。" />

## 摄像机 {#camera}

| 字段                     | 含义                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `x`、`y`、`zoom`、`roll` | 摄像机看向哪里、多近，以及倾斜的角度。                                                                             |
| `follow`                 | 让一个节点保持居中。设置 `stiffness` 后，摄像机用弹簧跟随它。                                                      |
| `frame`                  | 用 `padding` 把 `nodes` 保持在画面内，缩放在 `min` 和 `max` 之间。它适配视口，所以换一个宽高比会重新构图同一场景。 |
| `perspective`            | 眼睛到深度 0 的距离。深度为 `z` 的节点按 `perspective / (perspective + z)` 的比例绘制，移动量也按此缩小。          |
| `dolly`                  | 把摄像机推入深度。可以是数字，或用 `{ node, property }` 由场景驱动。                                               |
| `orbit`                  | 让摄像机在深度 `pivot` 处绕垂直轴旋转，单位为度。                                                                  |
| `focus`                  | 景深：`node` 或 `depth` 保持清晰，其余部分按距离获得 `blur`，由 `aperture` 决定，上限为 `max`。                    |
| `node`                   | 场景中的控制节点：`x` 和 `y` 平移，`scale` 缩放，`rotate` 倾斜，`rotateY` 环绕。摄像机运动就是这样做关键帧的。     |

摄像机把结果写入每个节点：和以前一样的 `x`、`y`、`scaleX`、`scaleY` 和 `rotate`，另加以像素为单位的 `blur` 和用于层叠的 `zIndex`，较近的节点在上。位于眼睛后方的节点得到 `opacity: 0`。帧里还带有 `camera`，即当前姿态 `{ x, y, zoom, rotate, orbit, dolly }`。

<Clip name="swiftui-stage-camera-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，真实的 XCTest 触摸：同一场景的三个镜头。Follow 跟随主体，远处图层失焦；Frame 把两个主体保持在画面内，舞台变为竖向时重新适配；Orbit 带着景深模糊环绕它们。并非实体设备录制。" />

## 音频 {#audio}

音频以数字的形式进入场景：响度的 `envelope` 和带时间的 `marks`。一个 drive 把其中之一变成属性。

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

| 形状    | 随时间变化的电平                                                                         |
| ------- | ---------------------------------------------------------------------------------------- |
| `pulse` | 跳到标记的强度，并在 `decay` 毫秒内衰减。用于节拍。                                      |
| `gate`  | 在 `attack` 毫秒内升起，保持标记的 `duration`，在 `release` 毫秒内落下。用于单词和停顿。 |
| `table` | 在 `values` 中查找标记的值，并在 `blend` 毫秒内过渡过去；标记之间为 `rest`。用于音素。   |

`source: 'envelope'` 直接读取响度，并在 `smooth` 毫秒内取平均。电平乘以 `amount` 后按 `mode` 进入属性：`add`、`multiply` 或 `set`。不指定时，缩放和不透明度相乘，其余相加。

Jolt 测量响度，把响度的跳变识别为节拍，把标记之间的空隙识别为停顿。单词和音素由你提供，例如语音服务返回的时间戳：Jolt 不做语音识别。这里也不播放声音。用平台的播放器播放文件，并按播放器的时间采样场景。

<Clip name="swiftui-stage-audio-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，真实的 XCTest 触摸：一段 3.2 秒的音频驱动一张脸。响度推动音量条，检测到的八个节拍让圆环脉动，带时间的单词填入字幕，音素张开嘴，停顿让它放松。测试以静音运行演示，视频没有声音。并非实体设备录制。" />

## Web {#web}

同一个调用可以在浏览器中运行。绘制由你负责：这个例子把每个节点写入 CSS。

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

<Clip name="web-orchestration-directed-chromium" caption="macOS 上的 Chromium：一个场景，包含跟随者、摆动的标签、受三条规则约束的标签、看向主体的箭头和随节拍跳动的圆环。它正放再倒放，然后带景深的跟随摄像机和为两个主体构图的摄像机接手，舞台变窄。这是浏览器画面。" />

## SwiftUI {#swiftui}

编排数据是同一份 JSON，或在 Swift 中构建的相同数值，支持 iOS 17+ 和 macOS 14+。`JoltStagedScene` 是 `Sendable`。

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

`joltFrame(_:)` 也会应用摄像机的 `blur` 和 `zIndex`。在 Swift 中构建时，编排读起来和数据一样：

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

`JoltAudioEnvelope(contentsOf:)` 用 AVFoundation 测量音频文件，`envelope.beats()` 查找节拍，`JoltAudioMark.pauses(between:)` 查找停顿。

## 限制 {#limits}

- 节点保持平面并面向观看者。摄像机移动、缩放和模糊它们，环绕时按深度平移它们，但不会转动它们。
- 规则看到的是盒子而不是形状：每个节点在应用 `x`、`y`、缩放和旋转之后的外接正矩形。
- `zIndex` 只对同级节点排序。位于不同容器中的节点遵循容器的顺序。
- 弹簧最多求解十分钟的场景时间，之后保持数值不变。
- NativeScript 使用同一个入口并得到相同的数字。从 JavaScript 每帧把它们应用到视图，每个视图都要一次原生调用，所以在那里它更适合导出、缩略图和拖动时间轴，而不是播放。
- 节拍检测只读取响度，不跟踪速度或音高。

## 开销 {#cost}

这个入口单独为 5.4 KB gzip，不会增加其他入口的体积。在 Apple Silicon Mac 的 Node 26 上，一个包含 24 个节点、20 个链式弹簧、三条规则和一台跟随摄像机的场景，编排约需 3 毫秒，一次性求解其 3.4 秒的弹簧约需 5 毫秒，之后每帧约 0.01 毫秒。
