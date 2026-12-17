# Web 手势、缩放与滚动

已包含在 **0.1.0-rc.16** 中。手势/速度与 SwiftUI 扩展见[动效约定](./motion-contracts)；连续交接、CollectionView 与水平/RTL 排序见[集合与滚动](./collections-scroll)。

这些功能自 **0.1.0-rc.9** 起可用，由 #340–#345 跟踪。六项功能共享文档运行时和资源作用域。Web 导入图不依赖 NativeScript 或框架。下方原生视频是保留的行为参考，不是此 Web 实现的录像。

在挂载后创建运行时。坐标使用 CSS 像素，旋转使用度，速度使用单位/秒。输入表面保持无 transform，动画应用到子元素；现有渲染坐标与 top-layer 边界仍适用。应用负责标记、语义、数据和导航。

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { motionValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
const scope = motion.scope()
const x = motionValue(scope, 0)
```

## 惯性拖动与数值 {#drag}

选择 `release: "decay"` 可复用原生拖动求解器：摩擦、投影吸附与边界恢复。`rubberband` 在越界时增加阻力。现有默认行为仍通过弹簧回到初始位置或吸附点。单轴配合 `value` 可控制借用的 motion value；省略它则移动输入元素。dragging/settling/position/animation/paused/disposed 与开始、移动、释放、取消、稳定回调描述生命周期。取消会冻结自身动画；dispose 不销毁借用数值。元素的有限释放动画使用 WAAPI。

```ts
const dragging = drag(scope, handle, {
  axis: 'x',
  value: x,
  release: 'decay',
  bounds: { left: -200, right: 200 },
  rubberband: true,
  friction: 0.998,
  snap: [-200, 0, 200],
  onRelease: ({ animation }) => animation.finished.then(onFinished),
})
dragging.pause()
dragging.play()
dragging.cancel()
```

<Clip name="web-gestures-drag-chromium" :width="760" caption="macOS Chromium：真实鼠标拖动与释放、有界惯性和借用数值。原始速度。" />

`predict: true` 会在指针移动时，把元素绘制在浏览器预测的指针位置，即 `getPredictedEvents()` 的最后一项。`onMove`、释放速度、吸附和释放都使用真实指针，与[原生拖动](./drag#prediction)相同。在我们的测试中，Chromium 为鼠标输入返回了预测。Playwright 1.64 附带的 Firefox 和 WebKit 版本有该方法，但没有返回预测事件，因此元素在这些浏览器中跟随真实指针；没有该方法的浏览器也是如此。预测默认关闭。

<Clip name="web-gestures-predict-chromium" :width="760" caption="macOS Chromium，通过 Playwright 的真实鼠标输入：同样的圆形和之字形，先关闭预测，再开启。圆环是真实指针。原始速度；Web 录制。" />

<Clip name="drag-ios" caption="iOS 模拟器参考：原有边界拖动、阻力与吸附演示。真实原生输入；播放行为未改动。" />

### Web 核心的单轴弹簧拖动

自 0.1.0-rc.29 起可用。拖动会改变一个共享数值，单位为 CSS 像素。释放时的弹簧动画遵循减少动态效果偏好。运行时可以在拖动期间加载完整引擎。用 `input.cancel()` 取消当前操作，用 `input.dispose()` 释放控制器，原数值仍由调用方管理。需要惯性或双轴拖动时请选择 `/web/gestures` 中的 `drag`。

```ts
import { dragValue } from '@rafaelaugusto/jolt/web/value-drag'
import { bind } from '@rafaelaugusto/jolt/web/values'

bind(scope, card, { x })
const input = dragValue(scope, card, { axis: 'x', value: x, snap: [0, 160] })
```

<Clip name="value-drag-web" :width="568" caption="macOS 上的 Chromium。自动化鼠标拖动方块到两端，然后用键盘向右移动并回到中央。" />

## 组合触点 {#contacts}

使用 Web 核心时，从 `@rafaelaugusto/jolt/web/gestures` 只导入 `gestures`。底部面板或拖动加载完整引擎时，原控制器、触点及手势关系仍然有效。保持输入区域固定，将变换绑定到居中的子元素，并提供按钮或键盘缩放。

平移、双指缩放和旋转可同时识别。增减触点会重新建立测量基准，避免中心跳变。数值可观察，无需框架逐帧渲染；settleTo/jumpTo/updateBounds 与 pause/play/cancel/dispose 控制交互。平移支持轴、threshold、failOffset 和边界，也可按当前姿态计算边界。启用双击时，单击会等待确认。焦点坐标采用视口 CSS 坐标。仅在输入或动画活跃时安排帧。

```ts
const gesture = gestures(scope, inputSurface, {
  pan: true,
  pinch: { min: 0.5, max: 4 },
  rotate: true,
  onTap: select,
  onDoubleTap: reset,
})
bind(scope, card, {
  x: gesture.x,
  y: gesture.y,
  scale: gesture.scale,
  rotate: gesture.rotate,
})
gesture.settleTo({ x: 0, y: 0, scale: 1, rotate: 0 })
```

滚轮缩放默认关闭，需要启用双指缩放。`wheel: true` 接收区域内的纵向滚轮事件。`wheel: 'ctrl'` 仅接收 Ctrl 加滚轮，包括浏览器以此方式发送的触控板捏合。仅当事件可取消且缩放比例改变时才阻止默认行为。在区域外、被排除的控件上或达到缩放极限时，仍由浏览器滚动。已开启的平移轴以光标为锚点。连续 120 毫秒没有新事件后结束，此类输入的触点数为零。一行按 16 个 CSS 像素计算，一页按输入区域的高度计算。

`pan.resistance` 的范围是 0（硬限制）到 1。超出边界时会减缓移动，松开后弹回。请勿与嵌套滚动交接一起使用。松开速度的单位是 CSS 像素每秒。新的触点会中断回弹。开启减少动态效果后会直接归位。调整窗口大小、禁用或取消都会结束手势。释放作用域即可移除监听器和计时器。

```ts
import { gestures } from '@rafaelaugusto/jolt/web/gestures'

const crop = gestures(scope, viewport, {
  pan: {
    resistance: 0.45,
    bounds: ({ scale }) => {
      const dx = (viewport.clientWidth * (scale - 1)) / 2
      const dy = (viewport.clientHeight * (scale - 1)) / 2
      return { left: -dx, right: dx, top: -dy, bottom: dy }
    },
  },
  pinch: { min: 1, max: 4 },
  wheel: 'ctrl',
})
```

<Clip name="web-core-gestures" :width="840" caption="macOS 上的 Chromium 自动化输入。无效时间触发输入框抖动和振动请求，随后演示双指缩放、带阻力的平移、滚轮缩放和修正时间。桌面录像无法证明设备实际振动。" />

<Clip name="web-gestures-gesture-chromium" :width="760" caption="macOS Chromium：CDP 注入的浏览器可信双触点缩放/旋转、单触点继续以及双击。浏览器输入自动化，不是实体触摸硬件录像。" />

<Clip name="gesture-composition-ios" caption="iOS 模拟器参考：原有原生同时触点组合与点击演示。不是实体设备性能测量。" />

## 面板与嵌套滚动 {#scroll}

声明有界单轴平移及其滚动后代。向上时先展开面板再滚动；反向时先将符合条件的嵌套内容滚回起点，再折叠面板。每个增量只消费一次，释放沿用 decay。横向协调考虑 RTL 偏移。滚轮、键盘和焦点滚动仍由浏览器执行。协调的触摸轴由 Jolt 控制：Pointer Events 在触点开始前决定 touch-action，中途改 CSS 不能将当前平移交回浏览器。区域中的输入控件保留自身交互。

```ts
const gesture = gestures(scope, inputSurface, {
  pan: { axis: 'y', bounds: { top: 0, bottom: 240 } },
  initial: { y: 240 },
  scroll: { element: content },
})
bind(scope, panel, { y: gesture.y })
```

<Clip name="web-gestures-scroll-chromium" :width="760" caption="macOS Chromium：一次持续接触展开面板、滚动内容并反向，随后使用浏览器滚轮。" />

<Clip name="gesture-handoff-ios" caption="iOS 模拟器参考：同一次接触中，原生面板与内容交换移动控制。" />

## 图片缩放与关闭 {#zoom}

图片盒应在直接视口父元素内居中，通常使用 `width:100%; height:100%; object-fit:contain`。图片拥有独立 transform 贡献。焦点缩放、有界平移、双击、滚轮以及 +/−/0/方向键和 Escape 共享控制器；页面缩放快捷键仍由浏览器处理。ready/error/state 描述加载、几何与状态。可选 backdrop/chrome 使用独立透明度贡献。关闭是受保护的意图：应用决定导航，过时的 cancel/complete 返回 false。

隐藏 host（例如关闭的 `<dialog>` 或 `display: none` 的标签页）中的照片会保留控制器、姿态以及 backdrop/chrome 贡献。视口没有尺寸时，`ready` 为 false，`zoomTo()` 和 `reset()` 不起作用，进行中的动画停在当前位置；视口恢复尺寸后控制器会重新测量。在关闭的 dialog 中创建的照片会在 dialog 打开时完成设置。移除图片或视口仍会销毁它。已发布的 0.1.0-rc.27 包会在 host 隐藏后的下一次文档变化时销毁它（[#662](https://github.com/rafaelaugustos/jolt/issues/662)）。

```ts
const photo = zoomable(scope, image, {
  viewport,
  scale: [1, 5],
  doubleTap: 2.5,
  backdrop,
  chrome,
  onDismiss(intent) {
    closeRoute().then(
      (closed) => (closed ? intent.complete() : intent.cancel()),
      () => intent.cancel(),
    )
  },
})
photo.zoomTo(2, { x: 180, y: 120 })
photo.reset()
```

**已在 0.1.0-rc.18.1 中修复（#537）：** `onSettled` 可以同步销毁照片控制器，即使连接了 `backdrop` 和 `chrome` 也安全。这适用于 `reset(false)`、普通动画结束以及减少动态效果模式下的结束回调。如果回调销毁了控制器，控制器会停止后续操作；使用此修复后无需通过微任务延迟销毁。应用仍负责关闭查看器，并可在重新打开时创建新的控制器。

<Clip name="web-gestures-zoom-close-chromium" :width="760" caption="macOS 上的 Chromium 156：通过真实按钮点击放大照片，在即时、动画和减少动态效果的 reset 后直接从 onSettled 关闭，再重新打开。已连接 backdrop 和 chrome。原速浏览器录制，不是原生应用或实体设备证据。" />

<Clip name="web-gestures-zoom-chromium" :width="760" caption="macOS Chromium：双击、平移、可信双指缩放、重置、取消关闭与键盘缩放。" />

<Clip name="photo-zoom-ios" caption="iOS 模拟器参考：原生图片缩放、平移、重置与取消关闭。" />

## 页头、锚点与刷新 {#header}

声明封面、可选图片/标题/固定分区及真实滚动容器。Jolt 管理可移除占位和动画贡献，最小高度可动态测量。preserveAnchor 在同步或异步渲染变更前记录可见行的键；行被移除时使用存续位置。scrollToItem/scrollToTop/remeasure 与控制接口使用同一滚动源。展开与紧凑标题协调可见性和焦点。可选刷新具有单一活动 promise、阈值、取消与失败重试。commit 在调用变更和恢复锚点前检查请求；异步变更在 await 后写入前也应检查 cancelled。取消会立即结束刷新结果。

在 0.1.0-rc.27 之后的版本中，只要浏览器支持滚动时间线，折叠、视差和标题淡入淡出就在滚动时间线上运行，因此主线程繁忙时仍跟随列表。`execution: 'scheduler'` 保留逐帧实现，`header.execution` 报告 `'scroll-timeline'` 或 `'scheduler'`。设置 `onRefresh` 时，列表会获得 `overscroll-behavior-y: none`。参见[原生滚动](./web-native-scrolling#headers)。

隐藏 host（例如关闭的 `<dialog>` 或 `display: none` 的标签页）中的页头会保留绑定和最后的几何，并在 host 出现后继续跟随滚动源。隐藏期间输入不可用，因此下一次文档变化会取消进行中的下拉或刷新。在隐藏 host 中创建页头需要显式提供 `expanded`，因为那里的封面没有可测量的高度。移除滚动源或某个表面仍会销毁它。已发布的 0.1.0-rc.27 包会在 host 隐藏后的下一次文档变化时释放页头的绑定，使其不再跟随滚动但也未被销毁（[#662](https://github.com/rafaelaugustos/jolt/issues/662)）。

```ts
const header = scrollHeader(scope, scroller, {
  header: cover,
  artwork,
  title,
  toolbarTitle,
  section,
  expanded: () => cover.offsetHeight,
  minimum: () => toolbar.offsetHeight,
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  async onRefresh(context) {
    const next = await fetchRows()
    await context.commit(() => replaceRows(next))
  },
  onRefreshError: showRetry,
})
await header.preserveAnchor(() => insertRows())
header.scrollToItem('album-6')
header.cancelRefresh()
```

<Clip name="web-gestures-header-chromium" :width="760" caption="macOS Chromium：折叠、锚定插入、真实下拉释放、失败重试与完成。修正速度单位后重新录制。" />

<Clip name="scroll-header-refresh-ios" caption="实体 iPhone 17 Pro / iOS 27.2 参考：原有原生下拉刷新、失败重试与锚定更新。保留原视频，不代表 Web 实现。" />

## 按身份交互排序 {#reorder}

应用提供稳定字符串/数字键及已实现的 DOM 行，并提交按身份描述的移动。Jolt 通过私有层预览不同高度的相邻行，并使用 FLIP 配合渲染器提交。外部 transform 与按压反馈保持独立。支持鼠标、触摸长按、边缘滚动和键盘操作。建议使用专用手柄，让其余内容保留普通浏览器滚动。空格/Enter 开始或提交，方向键/Home/End 移动，Escape 取消。move/moveTo/moveUp/moveDown 使用同一提交协议。数据、身份、移除、几何与生命周期变化会取消过时工作。控制器不实现数据渲染或虚拟列表。

```ts
const ordering = reorder(scope, list, {
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  handle: '[data-reorder-handle]',
  onCommit: ({ key, beforeKey }) => moveItemBefore(key, beforeKey),
  edge: { size: 72, speed: 640 },
})
ordering.moveDown('album-1')
ordering.move('album-1', null)
ordering.refresh()
```

<Clip name="web-gestures-reorder-chromium" :width="760" caption="macOS Chromium：鼠标排序、键盘提交、边缘滚动及真实控件触发的程序移动。" />

<Clip name="reorder-ios" caption="iOS 模拟器参考：原有不同高度行排序、按钮与边缘滚动。保留原视频。" />

## 生命周期与验证 {#lifecycle}

控制器支持显式 dispose 和作用域暂停/继续。在 Vue 中用 `useWebMotion(ref).use((scope, element) => ...)` 管理 ref 替换、KeepAlive 与卸载，并将输入表面和动画元素分开。减少动态效果时保留最终状态并跳过可选弹簧运动；无工作时调度器空闲。这不构成帧率保证，也不替代应用语义。

运行 `npm run web:gestures:typecheck`、`npm run web:gestures:test` 和 `npm run web:gestures`。测试区分合成识别协议与 Chromium 的可信多触点注入。参见[验证报告](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/web-gestures.md)。Mavis 集成另由 [#234](https://github.com/getcortexlabs/mavis-ui/issues/234)、[#235](https://github.com/getcortexlabs/mavis-ui/issues/235)、[#236](https://github.com/getcortexlabs/mavis-ui/issues/236) 和 [#237](https://github.com/getcortexlabs/mavis-ui/issues/237) 跟踪。
