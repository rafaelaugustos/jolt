# Web 原生滚动

自 **0.1.0-rc.24** 起可用。 Issue [#635](https://github.com/rafaelaugustos/jolt/issues/635)，属于[性能路线图](https://github.com/rafaelaugustos/jolt/issues/628)。底部面板、轮播和滑动删除的行可以交给浏览器自身的滚动来移动。浏览器在合成器（Chromium）或滚动线程（Safari 与 WebKit）上滚动它们，并使用平台的惯性、边界、滚轮、触控板和键盘滚动。与位置绑定的值，例如 backdrop 的淡入淡出或幻灯片的缩放，以滚动驱动动画运行。JavaScript 只在滚动停稳时读取状态，因此主线程繁忙不会让运动停下。

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/bottom-sheet'
import { carousel, swipeToDismiss } from '@rafaelaugusto/jolt/web/scroll-snap'

const motion = createWebRuntime(document)
const sheet = bottomSheet(motion, panel, {
  host,
  handle,
  backdrop,
  snap: [160, '75%'],
  execution: 'auto',
})
sheet.execution // Chromium 与 Safari 中为 'scroll'，Firefox 中为 'gestures'
const slides = carousel(motion, track, {
  label: '精选专辑',
  effect: { scale: [0.86, 1], opacity: [0.6, 1] },
  onChange: (index, cause) => console.log(index, cause),
})
const row = swipeToDismiss(motion, message, {
  direction: 'left',
  onDismiss: () => message.parentElement!.remove(),
})
```

<Clip name="web-native-scrolling-chromium" :width="920" caption="macOS 上的 Chromium 156，原速播放，触摸由 DevTools 协议合成。轻点打开面板；触摸拖动和甩动将其展开、滚动其中的列表、收起并关闭，翻动轮播，并滑走两行。白点标出触摸位置。这不是手机录屏。" />

<Clip name="web-native-scrolling-busy-chromium" :width="920" caption="macOS 上的 Chromium 156，原速播放。两个面板收到同一调用后，主线程被阻塞 2 秒，脚本时钟随之停止。指针手势面板要等阻塞结束才移动，原生滚动面板在阻塞期间继续移动。随后的合成触摸甩动在两个面板上重复这一对比，每次触摸开始 60 毫秒后开始新的阻塞。" />

<Clip name="web-native-scrolling-webkit" :width="920" caption="macOS 上的 WebKit 27.2（Safari 使用的引擎），原速播放。Playwright 发送的滚轮、键盘和鼠标输入移动面板、轮播和列表行；向关闭停靠点短促滚动滚轮时，面板下沉后回到原停靠点。最后主线程两次被阻塞 2 秒：原生滚动面板在 WebKit 的滚动线程上继续移动，指针手势面板则等待阻塞结束。" />

## 工作原理 {#how}

每个界面都放在使用强制 [scroll snapping](https://developer.mozilla.org/docs/Web/CSS/CSS_scroll_snap) 的滚动容器中。Jolt 为每个停靠点添加一个隐藏的 1 px 吸附标记，把运动交给浏览器。停靠点和跟随位置的值来自原生后端使用的同一份[交互描述](./portable-foundations)：一个带吸附与关闭停靠点的拖动值，以及由它映射出的绑定。每个绑定都会变成作用于像素区间 `ScrollTimeline` 的关键帧效果，由浏览器在滚动时计算。

JavaScript 在滚动停稳时运行：浏览器支持时使用 `scrollsnapchange`（Chromium），否则使用 `scrollend`。`open()`、`expand()`、`goTo()` 和 `dismiss()` 等调用会发起平滑的 `scrollTo`，浏览器同样在主线程之外执行这段动画。浏览器不会让鼠标和触控笔拖动滚动，所以它们的拖动由脚本移动位置，并在松开时带着速度落到最近的停靠点。触摸、滚轮、触控板和键盘仍由浏览器处理。

## 底部面板 {#sheet}

[`bottomSheet()`](./web-platforms#sheet) 接受 `execution: 'auto' | 'scroll' | 'gestures'`。默认值为 `'gestures'`，因此现有面板及其手势关系和弹簧保持不变。`'auto'` 在浏览器支持 scroll snapping、`scrollend` 和滚动驱动动画，并且 host 只包含 panel 与可选 backdrop 时使用原生滚动，否则保留指针手势。`sheet.execution` 报告实际结果：在 `'auto'` 下，Chromium 和 Safari 中为 `'scroll'`，没有 `ScrollTimeline` 的 Firefox 中为 `'gestures'`。`'scroll'` 只要求 scroll snapping 和 `scrollend`；没有滚动时间线时，backdrop 由脚本跟随。`'gestures'` 在所有浏览器中保留指针实现。

两种执行方式的 API、停靠几何、变更原因、键盘操作、焦点返回、安全区域、虚拟键盘遮挡和生命周期都相同。两者都会保留在隐藏的 host（例如关闭的 `<dialog>`）中创建的面板：host 出现时面板完成测量；若在隐藏期间或 host 出现时打开，则带着动画进入（见[隐藏的 host](./web-platforms#sheet)）。使用原生滚动时：

- 面板打开期间，host 成为隐藏滚动条的滚动容器。它不再接收指针输入，panel 和 backdrop 仍然接收。panel 放在 host 下方，高度等于最大的停靠点，因此受其约束的内容（例如带 `overflow: auto` 的正文）会在面板内滚动。`'content'` 停靠点仍按内容自身的高度测量；被限制在面板高度内的内容无法报告自身变高，因此在这类变化后调用 `sheet.remeasure()`。销毁时恢复所有样式和属性。
- 由浏览器的吸附曲线和平滑滚动曲线让面板停稳，不使用 `spring`。
- `onChange(point, 'drag')` 在滚动停稳时报告滚动输入，而不是在手指移动期间。
- panel 内的 `scrollView` 先滚动。到达边缘后，下一次手势才移动面板，因为浏览器在一次手势中只使用一个滚动容器。指针手势则会把同一次接触的剩余部分交给面板。
- 在 panel 上使用滚轮和触控板会移动面板。滚轮会停在离它把面板带到的位置最近的停靠点，就像没有速度的松手，因此朝关闭位置的短促滚动会回到打开的停靠点。WebKit 会把滚轮吸附到滚动方向上的下一个停靠点；Jolt 在这次吸附开始时将其改向，面板可能会先下沉几个像素。
- 调用之后紧接着的输入只有在移动了面板时才会取消该调用。正在打开的面板在平滑滚动开始前保持关闭，即使浏览器为显示刚获得焦点的元素而滚动（例如 `showModal()` 之后的第一个可聚焦元素），因此它总是带着动画进入。`dismissible: false` 的面板如果在打开过程中停在关闭位置，会回到它正在打开的停靠点。
- 尺寸或内容变化会重新测量面板。面板保持当前停靠点，进行中的调用会前往该停靠点的新位置，鼠标拖动从新位置继续；松开时的速度只计算变化之后的移动。
- host 没有盒子时（例如关闭的 `<dialog>` 或 `display: none` 的标签页）无法滚动，因此调用会立即生效，与指针手势相同：`onDismiss` 不等待 host 出现，打开的面板保持其停靠点和 `visibleHeight`，隐藏期间打开的面板在 host 出现后带着动画进入。滚动容器出现时，浏览器会恢复或重新吸附其滚动位置；面板会在第一帧之前写入自己的位置，因此进入动画从关闭位置开始，隐藏期间关闭的面板在 host 出现后保持关闭，且不触发 `onChange`。已发布的 0.1.0-rc.27 包可能在这种进入之前把打开的停靠点绘制一帧，也可能让 host 隐藏期间关闭的面板重新出现（[#661](https://github.com/rafaelaugustos/jolt/issues/661)）。
- `gestureRelations()` 需要识别器：为原生滚动面板建立关系会抛出错误，并提示使用 `execution: 'gestures'`。
- 减少动态效果时，调用和按键直接跳到停靠点，backdrop 仍然跟随。用户滚动保留浏览器自身的吸附。

<Clip name="web-native-scrolling-hidden-host-chromium" :width="920" caption="macOS 上的 Chromium 156，Playwright 鼠标点击。左侧为 0.1.0-rc.27 源码，右侧为此版本。dialog 中的原生滚动面板：首次打开；关闭面板后在同一任务中重新打开已关闭的 dialog；随后关闭、关闭面板并重新打开。修复前，第一帧显示打开停靠点，关闭操作会报告一次拖动到打开停靠点再返回，最后的面板重新打开。结尾以 1/8 速度重放首次打开，其余部分为原速。" />

## 最小的面板 {#entries}

`@rafaelaugusto/jolt/web/bottom-sheet` 同时包含两种执行方式，因为 `'auto'` 在创建面板时才做选择。始终只用一种执行方式的面板，可以从只包含该方式的入口导入 `bottomSheet`。函数、选项和控制器都相同；`execution` 可以省略或设为该入口自己的值，其他值会抛出指向 `./web/bottom-sheet` 的 `TypeError`。

| 入口                                    | `execution`                                | 含 `createWebRuntime()` 和一个面板的页面 |
| --------------------------------------- | ------------------------------------------ | ---------------------------------------: |
| `@rafaelaugusto/jolt/web/bottom-sheet`  | `'gestures'`（默认）、`'scroll'`、`'auto'` |                             60.8 KB gzip |
| `@rafaelaugusto/jolt/web/gesture-sheet` | `'gestures'`（默认）                       |                             52.8 KB gzip |
| `@rafaelaugusto/jolt/web/scroll-sheet`  | `'scroll'`（默认）                         |                             22.3 KB gzip |

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/scroll-sheet'

const sheet = bottomSheet(createWebRuntime(document), panel, {
  host,
  handle,
  backdrop,
  snap: [160, '75%'],
})
sheet.execution // 'scroll'
```

- `./web/scroll-sheet` 不加载 Web 引擎和指针识别器。面板运行在 `createWebRuntime()` 返回的核心上，与 `carousel()` 和 `swipeToDismiss()` 相同；把面板换成轮播的同一页面为 17.8 KB。若其他功能已经加载了引擎，新的面板会运行在引擎上，与 `./web/bottom-sheet` 的面板一致。两种情况下，`release(panel)`、所属作用域、移除 panel 或 host 以及运行时的 `dispose()` 都会结束它。与轮播一样，核心上的面板不会出现在 `diagnostics()` 中。与 `execution: 'scroll'` 相同，它需要 scroll snapping 和 `scrollend`，缺少时会抛出错误；`./web/bottom-sheet` 的 `'auto'` 则会回退到手势。没有滚动时间线时（如 Firefox），backdrop 由脚本跟随。
- `./web/gesture-sheet` 不包含原生滚动面板、scroll snap 辅助代码和滚动计划。手势关系和 `spring` 的行为与 `./web/bottom-sheet` 相同。
- `'auto'` 仍在 `./web/bottom-sheet` 中。它在 `bottomSheet()` 运行时做出选择，返回的控制器会立即打开、报告 `execution` 并接受手势关系，因此未被选中的执行方式无法在之后再加载，除非把调用改为异步。
- 没有任何内容被移动。从 `./web/bottom-sheet` 的导入保持原有行为和选项；若只想包含一种执行方式，只需修改导入。已发布的 0.1.0-rc.27 包只有 `./web/bottom-sheet`（[#681](https://github.com/rafaelaugustos/jolt/issues/681)）。

## 轮播 {#carousel}

`carousel(motion, scroller, options)` 把横向容器变成带吸附的轮播。除非用 `items` 指定，否则其子元素就是幻灯片。请为容器首尾留出空间，例如给第一张和最后一张幻灯片加外边距，让边缘的幻灯片能够到达对齐位置。

| 选项       | 默认值     | 含义                                                                            |
| ---------- | ---------- | ------------------------------------------------------------------------------- |
| `align`    | `'center'` | 静止幻灯片的位置：`'start'`、`'center'` 或 `'end'`。                            |
| `stop`     | `'normal'` | `'always'` 让甩动停在下一张幻灯片。                                             |
| `effect`   | 无         | 按属性给出 `[away, rest]` 或 `[start, rest, end]`，取值随与静止位置的距离变化。 |
| `label`    | 无         | 轮播的无障碍名称。                                                              |
| `keyboard` | `true`     | 方向键遵循阅读方向；Home 和 End 跳到第一张和最后一张。                          |
| `onChange` | 无         | `(index, cause)`，`cause` 为 `'drag'`、`'accessibility'` 或 `'program'`。       |

`effect` 支持 `opacity`、`x`、`y`、`scale`、`scaleX`、`scaleY`、`rotate`、`rotateX` 和 `rotateY`；相邻幻灯片之间的值会插值。控制器提供 `index`、`count`、`execution`、`goTo(index, { behavior })`、`next()`、`previous()`、`remeasure()`、`pause()`、`play()`、`cancel()` 和 `dispose()`。`execution` 为 `'scroll-timeline'`，或在效果由脚本跟随时为 `'scheduler'`。

容器会获得 `aria-roledescription="carousel"`、可选标签和一个 Tab 停靠点。幻灯片保留在文档和阅读顺序中，由应用提供标签，例如“第 2 张，共 7 张”。从右到左的容器按自身方向滚动和翻页。减少动态效果时，调用直接跳转，空间效果停止，不透明度效果保留。

## 滑动删除 {#swipe}

`swipeToDismiss(motion, row, options)` 让一行可以向侧面滑出。它的父元素成为滚动容器，并且只能包含这一行。该行保留自身的文字方向。

`direction` 为 `'left'`、`'right'` 或 `'both'`（默认）。`fade`（默认 `true`）让该行随距离淡出。`onDismiss(direction)` 在该行停在区域外后执行；在这里移除该行，或调用 `reset()` 让它回来。控制器还提供 `dismissed`、`dismiss(direction?)`、`remeasure()`、`execution`、`pause()`、`play()`、`cancel()` 和 `dispose()`。滑动不应是删除条目的唯一方式：请为该行提供一个调用 `dismiss()` 的可见操作。

## 折叠标题栏 {#headers}

不在本次变更范围内。[`scrollHeader`](./web-support) 保持逐帧执行。它的下拉刷新拉伸读取超出滚动范围的距离，而滚动时间线会截断这部分；锚点和标题可见性也需要脚本。只把标题栏的位移、视差和淡入淡出迁移到滚动时间线是可行的，仍在 #635 中跟进。

## 主线程繁忙时 {#measurements}

[帧计时基准](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-13-native-scrolling.md)先发起一次移动，再让主线程阻塞 2 秒，并从浏览器的 screencast 读取实际绘制的帧。每行在 Apple M4 Max 上用无界面的 Chromium 156 和 WebKit 27.2 各运行三次；百分比表示整个移动中发生在阻塞期间的部分。

| 移动                   | 指针手势（对照） | 原生滚动 | Motion 15.0.2 | GSAP 3.15.1 |
| ---------------------- | ---------------: | -------: | ------------: | ----------: |
| 面板调用，Chromium     |               0% |     100% |          100% |          0% |
| 面板调用，WebKit       |               0% |     100% |       98–100% |      15–16% |
| 轮播调用，Chromium     |             100% |     100% |          100% |          0% |
| 轮播调用，WebKit       |             100% |     100% |       99–100% |      15–16% |
| 面板触摸甩动，Chromium |               6% |   78–80% |          6–9% |        6–7% |
| 轮播触摸甩动，Chromium |               4% |   85–87% |            4% |          4% |

所有原生滚动的运行都在阻塞结束前到达停靠点；触摸甩动的其余行程发生在阻塞开始之前。指针手势轮播的调用使用 `animate()`，浏览器同样在主线程之外运行它，Motion 的调用也是如此。在所有库中，基于指针事件的拖动都要等待主线程。两个浏览器中，滚轮都在阻塞期间移动了原生滚动的面板和轮播。触摸只在 Chromium 中测量；在阻塞开始后才开始的合成触摸会等待阻塞结束，即使在普通滚动容器上也是如此。基准页面列出了方法、Firefox 结果和限制。

## 限制 {#limits}

- 吸附和平滑滚动曲线由浏览器决定，不同引擎之间不同，也不同于原生弹簧。Jolt 不承诺像素一致。
- Linux 上的 WebKit（WebKitGTK 和 WPE，也是 Playwright 在 Linux 上使用的 WebKit）不会在面板上滚动滚轮时滚动面板的 host，因为 host 设置了 `pointer-events: none`。触摸、键盘和调用仍能移动面板，macOS 和 iOS 上的 Safari 也能正常滚动。如果 Linux 上的 WebKit 浏览器对你很重要，请使用 `'gestures'`。
- Firefox 157 没有 `ScrollTimeline`。在 `'auto'` 下，面板保留指针手势；轮播和滑动删除的效果由脚本跟随，而 Firefox 仍在自己的线程上滚动。
- 只有 Chromium 提供 `scrollsnapchange`，其他浏览器在 `scrollend` 时报告。
- 布局变化后浏览器会重新吸附。Jolt 在自身几何变化一帧之后才开始调用的平滑滚动；正在打开的面板则在调用两帧之后、浏览器显示刚获得焦点的元素之后才开始。它会恢复中途停下的滚动，并在移动了滚动容器的指针、滚轮或按键输入时把位置交还给用户。
- WebKit 在其滚动线程上决定滚轮的吸附。Jolt 在主线程上将其改向，因此长任务会推迟这一修正。只有当滚轮本身越过到关闭位置的一半时，面板才会关闭。
- 鼠标和触控笔拖动在主线程上运行。
