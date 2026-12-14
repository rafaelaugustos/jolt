# 交互图

交互图把手势描述为数据：输入驱动值，值驱动视图属性，只有你声明的事件才会回到你的代码。`interaction()` 把动效文档中的一个交互编译成紧凑的程序，并交给每个平台各自的执行器。iOS 在 display link 上用 Objective-C 运行它，Android 在 Choreographer 上用 Java 运行它，Web 在运行时的帧循环中运行它。触摸输入、弹簧、松手速度、吸附点、边界、映射和绑定都留在执行器中；不会每帧调用 JavaScript。

自 **0.1.0-rc.24** 起可用，由 #636 跟踪。由应用设置的目标、松手与静止事件、捏合、旋转与指针输入、手势关系、`panFromPress` 以及无障碍操作（#671，程序格式 2）已在源码中，尚未包含在已发布的版本里。现有的 `press()`、`drag()`、`gestures()` 和 `bottomSheet()` API 保持不变；参见[从会话 API 迁移](#migration)。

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

| 部分 | 支持                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 输入 | `pan`（`target`、可选的 `handle`、`axis` 为 `x`、`y` 或 `both`），通道为 `x`、`y`、`velocityX`、`velocityY`、`active`、`pointerX` 和 `pointerY`；`press`（`target`），通道为 `pressed`，取值 0 或 1；`pinch`（`target`），通道为 `scale`、`velocity` 和 `active`；`rotate`（`target`），通道为以度为单位的 `rotation`、`velocity` 和 `active`。`scroll` 在文档中有效，但 `interaction()` 会拒绝它；由滚动驱动的面板和轮播使用[原生滚动](./web-native-scrolling)。 |
| 值   | `drag` 跟随一个 pan 轴、捏合的缩放或旋转，可选 `initial`、`bounds`、`rubberband`、`release`，对 pan 还可用 `start: 'pointer'`。`spring` 用命名或内联的弹簧曲线跟随另一个值或通道。`program` 基于其他值计算标量程序。                                                                                                                                                                                                                                              |
| 绑定 | `x`、`y`、`scale`（展开为 `scaleX` 和 `scaleY`）、`scaleX`、`scaleY`、`rotate`、`rotateX`、`rotateY` 和 `opacity`，均可通过带 `clamp` 的分段线性 `map`。布局属性不可绑定，因此图在运行时不会触发布局。                                                                                                                                                                                                                                                            |
| 事件 | `{ value, crosses, direction }` 在值越过某个数量时触发：`up` 表示增大时，`down` 表示减小时，`any` 表示任意方向。`{ value, on: 'release' }` 在手指松开拖动值时触发，并带上松手规则选定的停靠点。`{ value, on: 'settle' }` 在该值静止时触发一次。处理函数接收该值。                                                                                                                                                                                                 |

在 NativeScript 中位置单位是 DIP，在 Web 中是 CSS 像素；旋转单位是度，缩放是倍数，速度是每秒单位数，`friction` 是每毫秒的衰减。同一文档在所有平台上编译，只是执行器不同。

## 松手、中断与取消 {#release}

松开拖动时，执行器按速度投射落点 `position + velocity / (1000 × −ln friction)`，并以弹簧移动到最近的 `snap` 停靠点，同时保留松手速度。没有 `snap` 时，它以弹簧移动到投射位置，并限制在 `bounds` 内。

`dismiss` 则朝 `to` 离开并发出其 `event`：条件是值在松手方向上越过最外侧停靠点至少 `distance`，或者值位于该停靠点或更远处且朝该方向的速度达到 `velocity`。`to` 中的一对值表示 `[朝较小值方向, 朝较大值方向]`。下面的滑动删除行使用一对值；面板只使用底部一个边缘。

对正在运动的值发起新接触会让它停在手指下并接管控制。在 pan 激活之前抬起的接触会让值继续朝之前的目标运动。`cancel()`、系统取消和应用挂起都会结束所有接触：拖动回到离起点最近的停靠点，不带速度。开启减弱动态效果时，弹簧直接跳到目标；事件仍会触发。

`release` 事件在松手的瞬间、值开始移动之前触发，让应用可以在弹簧仍在途中时接受或拒绝该停靠点。被取消的接触不会发出该事件。`settle` 事件在每次松手或每次[应用设置目标](#control)之后触发一次，条件是值已静止且其输入上没有手指；在此之前出现的新接触或新目标会取代它。拖动期间越界事件照常触发。每个值最多有一个 `release` 事件和一个 `settle` 事件。

## 由应用控制 {#control}

`to(name, target, { velocity, animated })` 用该值自己的松手弹簧把拖动值移动到目标。目标会被限制在 `bounds` 内。正在运动的弹簧会保留其速度，除非用 `velocity` 替换，因此改变目标是连续的；`animated: false` 则直接跳过去。手指下的值会脱离手指；该接触的其余部分继续进行。`to()` 是对执行器的一次调用，之后执行器像松手一样运行弹簧：没有每帧 JavaScript，没有 `release` 事件，静止时有一个 `settle` 事件。`velocity(name)` 读取值的当前速度。

这让图成为受控组件：标签页可以由按钮和拖动移动，由应用决定接受哪个停靠点，被拒绝的更改会以弹簧回弹。

```ts
const pager = interaction(
  tabs,
  'tabs',
  { pager: pagerView, track, indicator },
  {
    parameters: { width, tabWidth: width / 4 },
    on: {
      change(value) {
        const chosen = Math.round(-value / width)
        if (!canLeave(index))
          pager.to('x', -index * width) // 弹簧回弹
        else index = chosen
      },
      settle: (value) => console.log('静止于', value),
    },
  },
)
next.on('tap', () => pager.to('x', -++index * width))
```

`tabs` 文档在 `pager` 上有一个 pan，一个带四个吸附点的拖动值 `x`，轨道和指示器的绑定，以及 `change: { value: 'x', on: 'release' }` 和 `settle: { value: 'x', on: 'settle' }`。Web 上也有同样的调用。

## 捏合、旋转与指针 {#inputs}

`pinch` 或 `rotate` 输入驱动拖动值的方式与 pan 轴相同：值乘以每次捏合的倍数，或加上每次旋转的步进，并在手指抬起时应用其 `bounds`、`rubberband` 和 `release` 规则。一个照片裁剪器可以平移、在 1 到 4 之间缩放，并把角度吸附到四分之一圈：

```ts
values: {
  x: { kind: 'drag', input: 'pan', axis: 'x', bounds: [-150, 150], rubberband: 0.4, release: { spring: 'smooth' } },
  scale: { kind: 'drag', input: 'pinch', bounds: [1, 4], rubberband: 0.3, release: { spring: 'smooth' } },
  angle: { kind: 'drag', input: 'turn', release: { snap: [-180, -90, 0, 90, 180], spring: 'smooth' } },
},
events: {
  zoomed: { value: 'scale', on: 'settle' },
  turned: { value: 'angle', on: 'release' },
},
```

同一视图上的输入会同时识别：两根手指同时平移其中点、捏合和旋转。前两个接触点之间的距离变化 8 个点时开始捏合，绕中点移动 8 个点时开始旋转；在 iOS 上由 `UIPinchGestureRecognizer` 和 `UIRotationGestureRecognizer` 使用各自的阈值。这两个接触点中任意一个抬起时，两者都会结束。

`pointerX` 和 `pointerY` 是接触点在 pan 所在视图中的位置，从视图左上角起算，使用视图的单位；有多个接触点时取它们的中点。它们从按下时就开始更新，早于 pan 激活。带 `start: 'pointer'` 的拖动值会在按下时跳到指针处并跟随它，因此分隔条或进度条会从手指下开始。轻点会让它停在落点并发出 `release` 事件；被取消的触摸会让它回到原处。

## 手势关系 {#relations}

图的输入可以作为 [`gestureRelations()`](./motion-contracts#gesture-relationships) 的关系端点，因此图可以等待、阻止面板拖动、`gestures()` 捏合、`drag()`、`press()`、`zoomable()` 或 `reorder()`，或与它们同时运行。当交互只有一个某种类型的输入时，传入交互并指定 `kind`（`pan`、`pinch`、`rotate`，或对 `press` 输入用 `tap`）；要指定某个输入，则传入 `interaction.input(name)`：

```ts
gestureRelations([
  { gesture: pager.input('swipe'), other: chipDrag, relation: 'waitFor' },
  { gesture: cropper, kind: 'pinch', other: sheet, relation: 'block' },
])
```

关系会一直保持，直到它们被销毁或交互被销毁，并且在 `update()` 后仍然有效。在原生平台上，它们连接的是图自己的识别器。

## 无障碍 {#accessibility}

`accessibility` 把某个插槽的视图变成一个拖动值的可调节控件。增加和减少会移到下一个和上一个停靠点，激活会移到 `activate`；每次更改都经过 `to()`，并像手指松开一样调用该值的 `release` 处理函数，因此应用的接受逻辑也会对辅助输入运行。该视图会成为单个无障碍元素，在 Web 上则成为 `slider`，其子元素只用于呈现，因此辅助技术无法再访问其中的控件。请使用没有可交互子元素的视图，例如标签页指示器，而不是页面中含有按钮的分页器。

```ts
interaction(tabs, 'tabs', views, {
  parameters,
  accessibility: {
    indicator: {
      value: 'x',
      label: '月份',
      describe: (_, index) => months[index],
      actions: { next: '下一个', previous: '上一个' },
    },
  },
  on: { change },
})
```

`stops` 默认使用该值在文档中按顺序列出的吸附点。`describe(value, index)` 给出朗读的值，默认是 "2 of 4"；拖动后也会更新。在 iOS 上，视图成为可调节元素：VoiceOver 上下轻扫进行调节，iOS 17 及更高版本中轻点两下会激活。在 Android 和 iOS 上，它还会获得 Next、Previous 以及（设置 `activate` 时）Activate 自定义操作；`actions: { next, previous, activate }` 可以用应用的语言为它们命名。在 Web 上，元素会获得 `role="slider"`、`aria-valuemin`、`aria-valuemax`、`aria-valuenow`、`aria-valuetext`，没有 `tabindex` 时也会获得一个；方向键逐个停靠点移动，Home 和 End 跳到两端，Enter 或空格激活。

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
graph.to('x', 0) // 原生弹簧移动到目标
graph.update({ width: newWidth }) // 保留拖动后的位置
graph.dispose()
```

为每个插槽提供一个视图。在 Android 上，接收 `pan`、`pinch` 或 `rotate` 的视图（pan 的 `handle`，没有时为 `target`）必须是 `GestureSurface`；`press` 的目标可以是任意视图，已有的 NativeScript 触摸监听器仍会收到事件。与原生 pan 一样，pan 可以从其视图内的按钮上开始；pan 激活后按钮的点按会被取消。所有插槽都已加载并拥有原生视图时交互才会连接；任一插槽卸载时断开，再次加载时重新连接，每个拖动保持原位。它遵循应用的减弱动态效果设置和全局时间缩放。`frames` 统计执行器步进次数，`events` 统计对 JavaScript 的调用次数。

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

<Clip name="controlled-graphs-ios" caption="在 iOS 模拟器中通过 XCTest 进行真实触摸输入：两次点按“Next”通过 to() 移动月份分页器，一次拖动选中八月，“Previous”返回；开启“Reject changes”后，拖动被拒绝并以弹簧回到七月；从“Details”按钮开始的拖动成为 pan 而不会打开它，随后轻点打开八月；拖动橙色圆片时分页器会等待它；两根手指把照片放大到 2× 并同时旋转到 90°，一根手指平移它，第二次捏合让它复原；轻点让分隔条跳到手指下，拖动则移动它。计数器最终为 1191 个原生帧和 17 个 JavaScript 事件，全部是已声明的松手与静止事件。模拟器录制，并非实体设备性能测量。" />

<Clip name="controlled-graphs-android" caption="同一演示在 Android 模拟器中运行，系统输入通过 adb 注入：按钮和拖动移动月份分页器，被拒绝的拖动以弹簧回弹，从“Details”按钮开始的拖动成为 pan 而不会打开它，分页器等待圆片拖动，两根手指捏合并旋转照片，轻点让分隔条跳到手指处。计数器最终为 1103 个原生帧和 17 个 JavaScript 事件。在负载很高的主机上的模拟器录制，并非实体设备性能测量。" />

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

Pointer Events 以与原生平台相同的激活规则驱动 `pan`、`press`、`pinch` 和 `rotate`。连接期间，单轴 pan 的视图接管另一轴向的 `touch-action`，双轴 pan、捏合或旋转的视图接管 `touch-action: none`，两者都会接管 `user-select: none`。

除非设置 `panFromPress: true`，pan 会忽略从其元素内的按钮、链接、`[role="button"]` 和其他输入控件上开始的接触。设置后，这样的接触在越过容差距离后成为 pan，浏览器随后会发出的点击被抑制，按压失去按下状态；停留在容差以内的按压仍会触发点击。文本框、下拉选择框和可编辑内容始终保留自己的指针。

`pointerX` 和 `pointerY` 通过元素的边界框换算客户端坐标，从而抵消元素及其祖先上的平移和缩放；旋转后的元素给出的是其旋转后边界框中的坐标。绑定是绑定到元素上的 motion value。`pause()`、`play()`、`cancel()` 和 `dispose()` 遵循运行时的[交互生命周期](./web-lifecycle)，销毁运行时也会销毁该图。

<Clip name="interaction-graphs-chromium" caption="Chromium 中的 Web 测试页面，由 Playwright 鼠标输入驱动：吸附拖动、长按、滑动删除和面板，全部来自同一组文档。计数器最终为 708 帧和 3 个事件。浏览器录制；Firefox 和 WebKit 在 CI 中运行同一套测试，但没有录制。" />

<Clip name="controlled-graphs-chromium" caption="Chromium 中的 Web 测试页面，由 Playwright 鼠标输入以及用于捏合的两个 DevTools 触摸点驱动：按钮和拖动移动分页器，被拒绝的拖动以弹簧回弹，从“Details”按钮开始的拖动成为 pan，并通过 panFromPress 抑制其点击，圆片作为关联手势让分页器等待，照片放大到 2×、旋转 90° 后复原，分隔条跳到指针下。计数器最终为 1142 帧和 17 个事件。浏览器录制；Firefox 和 WebKit 运行同样的测试，但没有录制。" />

## 程序格式 {#format}

`interaction()` 把文档编译为程序格式 2。[`benchmarks/interaction-program.md`](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/interaction-program.md) 记录了它的布局、执行器调用，以及移植到其他运行时所需的适配器规则。格式 2 新增了松手与静止事件、捏合与旋转输入、指针通道和 `start: 'pointer'`；每个执行器都会拒绝自己不认识的格式。

## 统计 JavaScript 工作量 {#counting}

每个执行器都会统计自己步进的帧数和投递的事件数。`npm test` 让 TypeScript 执行器依次运行吸附拖动、长按、面板、滑动删除行、受控标签页、裁剪器和指针分隔条，并检查只投递已声明的事件。Python 一致性测试在 C 和 Java 移植版本上运行同样的轨迹，包括由应用设置、打断运动中弹簧的目标；`npm run web:interaction-graphs:test` 则在 Chromium、Firefox 和 WebKit 中用真实指针输入重复这些轨迹。每条轨迹中，拖动和长按不投递任何事件；其他轨迹只投递各自的事件，一次 `to()` 调用在静止时投递一个 `settle` 事件。

## 从会话 API 迁移 {#migration}

现有手势 API 在此版本中保留其原生会话和行为。新的交互可以改用图：

| 会话 API                       | 等价的图                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `press(view, { scale })`       | 一个 `press` 输入、一个跟随 `touch.pressed` 的 `spring` 值，以及一个经过映射的 `scale` 绑定。 |
| `drag(view, { bounds, snap })` | 一个带 `bounds`、`rubberband` 和 `release.snap` 的 `drag` 值，绑定到 `x` 或 `y`。             |
| 用 `drag()` 实现滑动删除       | 一个 `release.dismiss.to` 为一对值的 `drag` 值，以及一个通过 `program` 的 `opacity` 绑定。    |
| `bottomSheet()` 的拖动与背景   | 一个带 `handle` 的 `pan`、多个吸附点、一个 `dismiss` 边缘，以及经过映射的背景 `opacity`。     |

`bottomSheet()` 有两部分不计划迁移到图中。键盘跟随会调整面板大小并把获得焦点的输入框滚动到可见位置；滚动交接会写入原生滚动视图的内容偏移，并把每次移动在滚动和面板之间分配。两者都是布局与滚动绑定，而图只绑定变换和不透明度，以确保运行时从不引发布局；在 Web 上滚动由浏览器负责（[原生滚动](./web-native-scrolling)）。包含可滚动内容或文本框的面板请继续使用 `bottomSheet()`。

`reorder()`、`scrollHeader()` 和预测性返回尚无图形式，影响布局的属性按设计不进入图，SwiftUI 和 Nitro 包也尚不能运行图。需要这些能力时请继续使用对应 API。
