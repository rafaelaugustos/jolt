# 动效录制

**已在源码中，尚未发布（Beta）。** 把一个动作做一遍，可以是拖拽、弹簧，或者其他工具运行的动画，然后把它保存为动效文档。你可以编辑这份文档，用 `animate()` 重放，也可以用 [`createScene()`](./sampled-scenes) 采样。Web、NativeScript、Node 和 SwiftUI 共用录制器，写出同一份 JSON。

```ts
import { createRecorder } from '@rafaelaugusto/jolt/scene/record'

const recorder = createRecorder()
recorder.capture(0, { card: { x: 0, y: 0, opacity: 1 } })
recorder.capture(16.7, { card: { x: 4, y: -1, opacity: 1 } })
// 每帧调用一次
recorder.cue('release', 420)
const document = recorder.finish()
```

`capture(time, nodes)` 接收任意时钟的毫秒数和每个节点的数字，单位与 `animate()` 相同。`cue(name, time)` 标记一个时刻。`finish()` 返回文档。

## 得到什么 {#document}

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

- 每个节点一个动效，以节点名命名。时间从第一次捕获开始。
- 只保留动作需要的关键帧。直线运动保留两个；曲线保留足以落在容差之内的数量。关键帧之间数值按直线变化。
- 从未离开中性值的属性不会写入。
- 数字保留两位小数，不透明度和缩放保留四位。

| 选项        | 含义                                                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `tolerance` | 丢弃一个采样后允许留下的最大误差。可以对所有属性用一个数字，或者每个属性一个。默认值：位置和角度 0.5，不透明度 0.01，缩放 0.005。 |
| `sequence`  | 文档中序列的名称。默认为 `recording`。                                                                                            |

## 重放 {#replay}

录下的动效就是 `animate()` 的参数，而整份文档就是一个场景：

```ts
const { keyframes, transition } = document.motions.card
motion.animate(view, keyframes, transition)

const scene = createScene(document)
scene.sampleAt(scene.duration / 2).nodes.card
```

文档是数据，所以编辑它就是编辑 JSON：删减关键帧、修改时长，或者把动效移到另一个序列并换一条曲线。

## Web {#web}

`recordElements()` 替你读取元素。在每个动画帧，它取得浏览器为每个元素计算出的平移、缩放、旋转和不透明度，不管是谁在移动它：Jolt、CSS、其他库还是指针。

```ts
import { recordElements } from '@rafaelaugusto/jolt/web/record'

const recording = recordElements({ card, badge })
// 执行动作
recording.cue('release')
const document = recording.stop()
```

`cue(name)` 标记该时刻并采样，因此两帧之间的峰值不会丢失。`stop()` 采集最后一个样本并返回文档。`cancel()` 丢弃它。选项与 `createRecorder()` 相同。

<Clip name="web-orchestration-record-chromium" caption="macOS 上的 Chromium：录下一次真实的指针拖拽，以及把卡片带回原位的弹簧。随后第二张卡片重放这份文档：正向和反向采样、由 animate() 播放，并用滑块拖动。这是浏览器画面。" />

## SwiftUI {#swiftui}

在设置了录制器期间，`joltRecord` 捕获视图绘制时使用的数值，支持 iOS 17+ 和 macOS 14+。这包括 SwiftUI 动画的每一帧和进行中的手势。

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

传给 `joltRecord` 的数值应与你传给 `offset`、`scaleEffect`、`rotationEffect` 和 `opacity` 的相同。`document.json.text(pretty: true)` 给出 JSON，`JoltScene(document)` 配合 [`joltFrame`](./sampled-scenes#swiftui) 重放。对于 SwiftUI 不做动画的数值，请自己调用 `recorder.capture(_:at:)`。

<Clip name="swiftui-record-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，真实的 XCTest 触摸：录制期间手指拖动卡片然后松开。147 个采样变成 39 个关键帧的 JSON，第二张卡片把它们正放、倒放，并停在滑块选中的时刻。并非实体设备录制。" />

## 限制 {#limits}

- `recordElements()` 读取 2D 变换和不透明度。它不读取 3D 旋转，也不读取来自布局的运动，例如 `width` 或 `left` 的变化。
- 两次采样之间的旋转按较短的方向读取，所以一帧内超过半圈的旋转会被读成反方向。
- 它是创作工具。每帧读取计算样式会迫使浏览器解析样式，所以不要把它放进你发布的产物。
- SwiftUI 不公开视图绘制时使用的数值，所以 `joltRecord` 录下的是你传给它的内容。
- NativeScript 没有视图读取器。它的动画在平台内运行，每帧询问视图的位置会让每个视图每帧多一次原生调用。请把你已有的数值交给 `createRecorder()`，例如 pan 手势的数值。
- 不录制颜色、文本和路径。

## 开销 {#cost}

`/scene/record` 为 1.5 KB gzip，`/web/record` 为 2.0 KB，其他入口都不会加载它们。在 Apple Silicon Mac 的 Node 26 上，两个节点以 60 fps 录制十秒，捕获用时 0.8 毫秒，精简用时 1.3 毫秒。
