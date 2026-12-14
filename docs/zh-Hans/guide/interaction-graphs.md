# 交互图

交互图把手势描述为数据：输入驱动值，值驱动视图属性，只有你声明的事件才会回到你的代码。`interaction()` 把动效文档中的一个交互编译成紧凑的程序，并交给每个平台各自的执行器。iOS 在 display link 上用 Objective-C 运行它，Android 在 Choreographer 上用 Java 运行它，Web 在运行时的帧循环中运行它。触摸输入、弹簧、松手速度、吸附点、边界、映射和绑定都留在执行器中；不会每帧调用 JavaScript。

自 **0.1.0-rc.24** 起可用，由 #636 跟踪。现有的 `press()`、`drag()`、`gestures()` 和 `bottomSheet()` API 保持不变；参见[从会话 API 迁移](#migration)。

## 描述交互 {#document}

交互位于版本 1 动效文档的 `interactions` 中。`card` 等插槽为视图命名；运行时由你提供这些视图。数量可以是数字，也可以是指向 `parameters` 的 `{ param, scale }` 引用；默认值为 `null` 的参数必须提供。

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

| 部分 | 支持                                                                                                                                                                                                                                                       |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 输入 | `pan`（`target`、可选的 `handle`、`axis` 为 `x`、`y` 或 `both`），通道为 `x`、`y`、`velocityX`、`velocityY` 和 `active`；`press`（`target`），通道为 `pressed`，取值 0 或 1。`pinch`、`rotate` 和 `scroll` 在文档中有效，但 `interaction()` 编译时会拒绝。 |
| 值   | `drag` 跟随一个 pan 轴，可选 `initial`、`bounds`、`rubberband` 和 `release`。`spring` 用命名或内联的弹簧曲线跟随另一个值或通道。`program` 基于其他值计算标量程序。                                                                                         |
| 绑定 | `x`、`y`、`scale`（展开为 `scaleX` 和 `scaleY`）、`scaleX`、`scaleY`、`rotate`、`rotateX`、`rotateY` 和 `opacity`，均可通过带 `clamp` 的分段线性 `map`。布局属性不可绑定，因此图在运行时不会触发布局。                                                     |
| 事件 | `{ value, crosses, direction }` 在值越过某个数量时触发：`up` 表示增大时，`down` 表示减小时，`any` 表示任意方向。处理函数接收该值。                                                                                                                         |

在 NativeScript 中位置单位是 DIP，在 Web 中是 CSS 像素；旋转单位是度，速度是每秒单位数，`friction` 是每毫秒的衰减。同一文档在所有平台上编译，只是执行器不同。

## 松手、中断与取消 {#release}

松开拖动时，执行器按速度投射落点 `position + velocity / (1000 × −ln friction)`，并以弹簧移动到最近的 `snap` 停靠点，同时保留松手速度。没有 `snap` 时，它会以弹簧回到接触开始的位置。

`dismiss` 则朝 `to` 离开并发出其 `event`：条件是值在松手方向上越过最外侧停靠点至少 `distance`，或者值位于该停靠点或更远处且朝该方向的速度达到 `velocity`。`to` 中的一对值表示 `[朝较小值方向, 朝较大值方向]`。下面的滑动删除行使用一对值；面板只使用底部一个边缘。

对正在运动的值发起新接触会让它停在手指下并接管控制。在 pan 激活之前抬起的接触会让值继续朝之前的目标运动。`cancel()`、系统取消和应用挂起都会结束所有接触：拖动回到离起点最近的停靠点，不带速度。开启减弱动态效果时，弹簧直接跳到目标；事件仍会触发。

## 原生运行 {#native}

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

graph.value('x') // 从原生执行器读取
graph.update({ width: newWidth }) // 保留拖动后的位置
graph.dispose()
```

为每个插槽提供一个视图。在 Android 上，接收 `pan` 的视图（其 `handle`，没有时为其 `target`）必须是 `GestureSurface`；`press` 的目标可以是任意视图，已有的 NativeScript 触摸监听器仍会收到事件。所有插槽都已加载并拥有原生视图时交互才会连接；任一插槽卸载时断开，再次加载时重新连接，每个拖动保持原位。它遵循应用的减弱动态效果设置和全局时间缩放。`frames` 统计执行器步进次数，`events` 统计对 JavaScript 的调用次数。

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

<Clip name="interaction-graphs-ios" caption="在 iOS 模拟器中通过 XCTest 进行真实触摸输入：一个吸附并在停靠点之间甩动的拖动、一个让按钮缩小的长按、一行滑过删除距离的列表项，以及一个先上拉再向下甩动的面板。计数器达到 760 个原生帧和 3 个 JavaScript 事件，每个已声明事件一次。模拟器录制，并非实体设备性能测量。" />

<Clip name="interaction-graphs-android" caption="同一演示在 Android 模拟器中运行，输入来自 adb 的系统输入：吸附拖动、长按、滑动删除和面板。计数器最终为 656 个原生帧和 3 个 JavaScript 事件。模拟器录制，并非实体设备性能测量。" />

## 在 Web 上运行 {#web}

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

Pointer Events 以与原生平台相同的激活规则驱动 `pan` 和 `press`。连接期间，pan 目标会接管另一轴向的 `touch-action` 以及 `user-select: none`。绑定是绑定到元素上的 motion value。`pause()`、`play()`、`cancel()` 和 `dispose()` 遵循运行时的[交互生命周期](./web-lifecycle)，销毁运行时也会销毁该图。

<Clip name="interaction-graphs-chromium" caption="Chromium 中的 Web 测试页面，由 Playwright 鼠标输入驱动：吸附拖动、长按、滑动删除和面板，全部来自同一组文档。计数器最终为 708 帧和 3 个事件。浏览器录制；Firefox 和 WebKit 在 CI 中运行同一套测试，但没有录制。" />

## 在 SwiftUI 中运行 {#swiftui}

```swift
import SwiftUI
import JoltSwiftUI

// 同一份 v1 文档，可以是 JSON，也可以是 JoltJSON 字面量。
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

`JoltInteractionGraph` 在 Swift 中编译文档，并在共享的 `JoltClock` 上用 iOS 插件的 C 执行器步进打包后的程序，支持 iOS 17+ 和 macOS 14+。对每个槽位的视图应用 `joltInteraction(_:slot:)`：它的绑定成为该视图的变换和不透明度，以该槽位为目标的 `pan` 或 `press` 从它接收触摸。与 Web 相同，平移沿轴移动 8 点后激活，在交叉轴上超过 12 点则失败；松手速度取自 SwiftUI 的拖动速度。槽位消失、被禁用或离开活动窗口时会取消其接触。图遵循“减弱动态效果”、`joltReducedMotion` 和时钟的时间缩放。`update(parameters:)`、`cancel()`、`pause()`、`play()`、`suspend()`、`resume()`、`dispose()`、`frames` 和 `events` 的行为与其他平台一致，`on:` 中传入的处理函数是唯一调用应用代码的地方。

Swift 编译器是 TypeScript 编译器的移植版本。`npm run swiftui:check` 保持由 TypeScript 编译器和执行器生成的测试夹具为最新，`swift test` 用它们比对编译后的程序、被拒绝的文档以及完整的执行器轨迹。

<Clip name="swiftui-graphs-ios" caption="iPhone 17 Pro 模拟器（iOS 27.0）上的原生 SwiftUI，由 XCTest 触摸驱动：吸附并被甩到末端的拖动、长按、滑动删除的行，以及先上拉再下甩的面板。计数器最终为 383 个执行器帧和 3 个 Swift 事件。模拟器录屏，并非真机性能测量。" />

<Clip name="swiftui-graphs-macos" caption="同一个 SwiftUI 实验页作为 macOS 应用在本机运行，由 XCTest 鼠标拖动驱动。计数器最终为 852 个执行器帧和 3 个 Swift 事件。只录制演示窗口。" />

## 在 NitroUI 中运行 {#nitro}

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

`nitroInteraction(document, name, views, options)` 在 JavaScript 中编译一次文档，并把程序交给 `JoltInteraction` 原生模块。iOS 在 display link 上用 C 执行器运行，Android 在 Choreographer 上用 Java 执行器运行，与 NativeScript 插件使用同一份源码。输入遵循 NativeScript 的平移会话：按下即接触，沿轴移动 8 点或 dp 后激活，在交叉轴上超过 12 则失败；松手时 iOS 使用最后一次移动的速度，Android 使用 `VelocityTracker`。绑定在 iOS 上写入图层变换和不透明度，在 Android 上写入 View 的平移（dp）、缩放、旋转和 alpha。每个槽位的视图都挂载后，hooks 才会连接，任一视图离开时即销毁；新的 `parameters` 会更新正在运行的图，并让每个已拖动的值保持原位。`nitroInteractionSlots()` 列出图所需的槽位。

NitroUI 没有布局回调，因此请根据你自己的布局值传入测量尺寸。`user` 减弱动态效果设置会在图连接、更新或恢复播放时读取。在 Android 上，槽位通过 `View.OnTouchListener` 接收触摸：消费了触摸的子视图会保留它；非容器视图若被 NitroUI 手势识别器替换了该监听器，也同样如此。

<Clip name="nitro-graphs-react-ios" caption="iPhone 17 Pro 模拟器（iOS 27.0）上的 NitroUI React，由 XCTest 触摸驱动：同一组文档实现的吸附拖动、长按、滑动删除和面板。计数器最终为 802 个原生帧和 3 个 JavaScript 事件。模拟器录屏。" />

<Clip name="nitro-graphs-react-android" caption="Pixel 7 模拟器（Android 16）上的 NitroUI React，由 adb 输入驱动：吸附拖动、长按、滑动删除和面板。计数器最终为 322 个原生帧和 3 个 JavaScript 事件。模拟器录屏。" />

## 统计 JavaScript 工作量 {#counting}

每个执行器都会统计自己步进的帧数和投递的事件数。`npm test` 让 TypeScript 执行器依次运行吸附拖动、长按、面板和滑动删除行，并检查只投递已声明的事件，NativeScript 入口和 NitroUI 所有者都会检查。Python 一致性测试在 C 和 Java 移植版本上运行同样的轨迹，`swift test` 从 Swift 在 C 执行器上运行它们，`npm run web:interaction-graphs:test` 则在 Chromium、Firefox 和 WebKit 中用真实指针输入重复这些轨迹。每条轨迹中，拖动和长按不投递任何事件；面板和列表行只投递各自的事件。SwiftUI UI 测试和 NitroUI 测试应用用系统输入驱动整个实验页，最终恰好投递三个事件。

## 从会话 API 迁移 {#migration}

现有手势 API 在此版本中保留其原生会话和行为。新的交互可以改用图：

| 会话 API                       | 等价的图                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `press(view, { scale })`       | 一个 `press` 输入、一个跟随 `touch.pressed` 的 `spring` 值，以及一个经过映射的 `scale` 绑定。 |
| `drag(view, { bounds, snap })` | 一个带 `bounds`、`rubberband` 和 `release.snap` 的 `drag` 值，绑定到 `x` 或 `y`。             |
| 用 `drag()` 实现滑动删除       | 一个 `release.dismiss.to` 为一对值的 `drag` 值，以及一个通过 `program` 的 `opacity` 绑定。    |
| `bottomSheet()` 的拖动与背景   | 一个带 `handle` 的 `pan`、多个吸附点、一个 `dismiss` 边缘，以及经过映射的背景 `opacity`。     |

会话 API 的以下部分尚无图形式：`bottomSheet()` 的键盘跟随、滚动交接和无障碍操作；`gestures()` 的捏合与旋转；`reorder()`、`scrollHeader()` 和预测性返回；以及影响布局的属性。需要这些能力时请继续使用对应 API。
