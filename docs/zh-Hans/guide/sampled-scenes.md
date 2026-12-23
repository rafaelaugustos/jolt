# 可采样场景

**自 0.1.2 起提供（Beta）。** `createScene()` 回答一个问题：整个场景在这一刻是什么样子？它不需要视图、时钟或动画帧，因此同一份动效文档可以用于视频导出、编辑器播放头、缩略图、倒放或服务端渲染。Web、NativeScript、Node 和 worker 共用一个入口，SwiftUI 通过 `JoltScene` 提供相同的 API。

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

时间单位是毫秒，与 Jolt 其他部分一致。每次调用互不影响：无论顺序、方向或次数如何，得到的帧都相同。

## 返回内容 {#frames}

- `sampleAt(ms)` 返回 `{ time, nodes }`。数值使用 `animate()` 的单位，`scale` 拆分为 `scaleX` 和 `scaleY`，颜色以 `rgba()` 返回。时间会限制在场景范围内。
- `duration` 是全部动效稳定的时刻。无限重复的步骤会使其为 `Infinity`，`sampleAt()` 仍可使用。
- `cues` 列出每个命名标记及其时间，可用于声音或字幕。
- `frames(fps)` 依次给出从开始到场景稳定的每一帧。

渲染由你负责。例如把一帧写成 CSS：

```ts
for (const { nodes } of scene.frames(60)) {
  const { x = 0, opacity = 1 } = nodes.card as Record<string, number>
  await draw(`transform: translate(${x}px); opacity: ${opacity}`)
}
```

## 选项 {#options}

| 选项            | 含义                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------- |
| `sequence`      | 要规划的序列。文档只有一个序列时可省略。                                                              |
| `nodes`         | 第一步之前的值，例如 `{ card: { x: 40, backgroundColor: '#fff' } }`。没有动画的节点会保留在每一帧中。 |
| `targets`       | 目标槽对应的节点，按 stagger 顺序排列。默认一个槽就是同名的一个节点。                                 |
| `parameters`    | 文档参数的数值。                                                                                      |
| `reducedMotion` | 空间运动直接停在终点；不透明度和颜色保留原有时间。                                                    |
| `seed`          | 固定从 `repeatDelay` 区间抽取的停顿。                                                                 |

## SwiftUI {#swiftui}

同一份文档在 Swift 中得到相同的帧，支持 iOS 17+ 和 macOS 14+。`JoltScene` 是 `Sendable`，可以在 main actor 之外规划和采样。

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

`joltFrame(_:)` 直接应用变换、不透明度和阴影，不会产生过渡动画。颜色在节点的 `colors` 中：`Color(frame["card"]!.colors["backgroundColor"]!)`。

<Clip name="swiftui-scene-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，英文界面，真实 XCTest 触摸：同一场景正向播放、倒放，然后用滑块乱序访问三个时刻。下方六张静帧来自同一场景的采样。并非真机录制。" />

## 需要了解的规则 {#rules}

- 规划遵循[序列](./sequences)：没有 `at` 的步骤等待前一步到达；对弹簧来说，到达早于完全稳定。打断其他步骤的步骤会延续其数值和速度。
- 步骤只在开始时才影响节点。若要在入场前隐藏卡片，请在 `nodes` 中设置 `opacity: 0`。`seekableTimeline()` 不同：它从零时刻起就保持首个关键帧。
- 场景没有布局。百分比等依赖测量尺寸的值会被拒绝，CSS 颜色名称也不支持。请用 hex 或 `rgb()` 书写颜色。
- 触觉反馈会被忽略。交互、回调和布局动画不在范围内。
- SVG 圆弧在 TypeScript 中精确测量，在 Swift 中通过三次曲线测量，两者都在采样路径已有的 0.025 单位误差内。

## 开销 {#cost}

该入口不会增加其他入口的体积，单独为 18.3 KB gzip，主要是文档校验器和曲线。在 Apple Silicon Mac 的 Node 26 上，规划 200 个步骤约需 5 毫秒，每帧（最多 200 个节点）约 0.07 毫秒。
