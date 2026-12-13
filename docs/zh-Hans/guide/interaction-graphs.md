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

## 统计 JavaScript 工作量 {#counting}

每个执行器都会统计自己步进的帧数和投递的事件数。`npm test` 让 TypeScript 执行器依次运行吸附拖动、长按、面板和滑动删除行，并检查只投递已声明的事件。Python 一致性测试在 C 和 Java 移植版本上运行同样的轨迹，`npm run web:interaction-graphs:test` 则在 Chromium、Firefox 和 WebKit 中用真实指针输入重复这些轨迹。每条轨迹中，拖动和长按不投递任何事件；面板和列表行只投递各自的事件。

## 从会话 API 迁移 {#migration}

现有手势 API 在此版本中保留其原生会话和行为。新的交互可以改用图：

| 会话 API                       | 等价的图                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `press(view, { scale })`       | 一个 `press` 输入、一个跟随 `touch.pressed` 的 `spring` 值，以及一个经过映射的 `scale` 绑定。 |
| `drag(view, { bounds, snap })` | 一个带 `bounds`、`rubberband` 和 `release.snap` 的 `drag` 值，绑定到 `x` 或 `y`。             |
| 用 `drag()` 实现滑动删除       | 一个 `release.dismiss.to` 为一对值的 `drag` 值，以及一个通过 `program` 的 `opacity` 绑定。    |
| `bottomSheet()` 的拖动与背景   | 一个带 `handle` 的 `pan`、多个吸附点、一个 `dismiss` 边缘，以及经过映射的背景 `opacity`。     |

会话 API 的以下部分尚无图形式：`bottomSheet()` 的键盘跟随、滚动交接和无障碍操作；`gestures()` 的捏合与旋转；`reorder()`、`scrollHeader()` 和预测性返回；影响布局的属性；以及 SwiftUI 和 Nitro 执行器。需要这些能力时请继续使用对应 API。
