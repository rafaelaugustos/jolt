# 版本历史

## 0.1.3 — 动效录制和场景编排 {#v0-1-3}

2026 年 12 月 23 日 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.3)

[`createRecorder()`](./motion-recording) 把你做一遍的动作变成可编辑的文档，`animate()` 和 `createScene()` 都能重放。在 Web 上，`recordElements()` 替你读取元素。

[`stageScene()`](./directed-scenes) 用次级运动、空间规则、摄像机和由音频驱动的数值来编排可采样场景。全部是数据，每个时刻仍然可以重现。

SwiftUI 测试版用同一份 JSON 提供这两项能力：`JoltRecorder` 配合 `.joltRecord`，以及 `JoltSceneStaging` 配合 `JoltScene.staged(_:)`。

现有 API 没有变化；不导入新入口的应用，打包体积保持不变。

## 0.1.2 — 可采样场景 {#v0-1-2}

2026 年 12 月 23 日 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.2)

[`@rafaelaugusto/jolt/scene`](./sampled-scenes) 中的 `createScene()` 返回动效文档在任意时刻的全部节点，不需要视图、时钟或动画帧。可用于视频导出、编辑器播放头、缩略图、倒放或服务端渲染。它可在 Web、NativeScript、Node 和 worker 中运行。

SwiftUI 测试版用 `JoltScene` 读取同一份文档，并用 `.joltFrame(_:)` 绘制某一帧，在 `ImageRenderer` 中也可使用。

现有 API 没有变化；不导入新入口的应用，打包体积保持不变。

## 0.1.1 — 更多 SwiftUI 动效 {#v0-1-1}

2026 年 12 月 22 日 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.1)

npm 包没有 API 变化。[SwiftUI 测试版](./swiftui-dynamics)新增：跟随手指速度的拖动松手、重力、延迟、`popOut` 和九个强调预设、圆形物理、交互图中的捏合与旋转、横向与网格重新排序，以及最高请求 120 Hz 的时钟。

在从右到左的布局中，拖动会跟随手指；停顿后再松手不会再甩出视图。在属性初始化器中使用 `JoltDragModel` 和 `JoltReorderModel` 不再导致 Xcode 16.4 编译器崩溃。

更新 Swift 包时请检查两点：`.snap` 现在使用松手速度，因此甩动可以越过最近的吸附点；穷举 `JoltTransition.Kind` 的 switch 需要补上 `gravity` 和 `segments`。

## 0.1.0 — 首个稳定版 {#stable-010}

2026 年 12 月 17 日 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0)

Jolt 0.1.0 是 Web 和 NativeScript 的首个稳定版本。0.1.x 补丁保持公共 API 兼容，并记录弃用信息。不兼容的更改需要提升次版本号并提供迁移指南。SwiftUI、NitroUI 和带有 Beta 标记的入口仍保持各自的成熟度。

所有[面板入口](./web-native-scrolling#entries)都能在 Web 核心上运行。成组动画共享相同的曲线。移除元素后会释放播放、几何观察和绑定。[编译器](./compile)会复用静态方案，支持与合格动画一起编译即时触觉请求，并可报告动态调用。使用 [inspect](./web-interactions#inspect) 获取即时计数。

相比 RC.30，npm 压缩包从 2,475,497 字节缩至 1,529,007 字节。自动选择模式的底部面板入口经 gzip 压缩后从 57,197 字节缩至 32,852 字节。新增的清理逻辑使单个动态动画示例增加了 643 字节（gzip）。 [测量结果](https://github.com/rafaelaugustos/jolt/blob/v0.1.0/benchmarks/results/2026-12-17-stability.md)

保留 RC.30 的导入方式，固定对应的 npm 包版本，重新构建原生应用并使用相同版本的 Swift 包。npm 包移除了源映射以及 Web 和编译器的 TypeScript 源码，保留公共类型声明和 NativeScript 源码。调试源码时请检出对应标签，启用源映射后重新构建。

[安装](./install) · [平台限制](./not-there-yet#current-limits) · [Web 性能实验室](./performance-lab)

## 0.1.0-rc.30 — 更轻量的 Web 交互与分步关闭底部面板 {#rc-30}

Web 核心现在支持[平移、双指缩放和可选的滚轮缩放](./web-gestures#contacts)，也支持[单独请求振动反馈](./web-parity#haptics)。Vite 和 webpack 可以在构建时[编译静态交互图](./compile#compiled-graphs)。动态图仍在运行时构建。

在 Web 或 NativeScript 中设置 [`dragDismiss: 'lowest'`](./bottom-sheet#drag-dismiss) 后，只有从实测高度最低的停靠点重新开始拖动，才能通过手势关闭面板。默认值仍为 `'any'`。请重新构建原生应用以使用 [Android 加载指示器的更新](./loaders#busy-thread)。线程阻塞测试在 Android 模拟器上完成。

## 0.1.0-rc.29 — 在 Web 核心上实现单轴拖动 {#rc-29}

将卡片及其操作绑定到同一个数值。`dragValue` 沿单轴跟踪指针，松手后通过弹簧动画吸附到目标位置。即使其他功能加载了完整引擎，当前手势也能继续。双轴拖动或惯性滑动请使用 `drag`。

[Web 手势](./web-gestures#drag) · [交互演示](./web-playground)

## 0.1.0-rc.28 — 受控交互图与更小的 Web 包 {#rc-28}

应用可以设置弹簧目标并接收松手与静止事件。按压反馈、动效值和滚动联动动画可直接使用 Web 核心。Vite 和 webpack 能编译更多框架绑定、序列和滚动时间线。iOS 拖动从手指按下的位置开始计算距离。Web 交互图现在从首次接触的位置开始测量短距离拖动，确保松开时的速度方向与手势方向一致。

[交互图](./interaction-graphs) · [编译动效](./compile) · [Web 滚动](./web-native-scrolling)

## 0.1.0-rc.27 — WebKit 中的面板 {#rc-27}

在原生滚动上运行的面板在 WebKit 中保持稳定：内容缩小时不再触发 ResizeObserver 循环错误，调整窗口尺寸后立即释放不再被当作关闭面板的快速甩动，面板打开时显示出来的行也会保持可见。在 WebKit 中，之前的拖动留下文本选区后，按下交互图的平移区域不再启动原生拖动。这些问题由 Mavis UI 在 WebKit 中的浏览器测试发现。

[原生滚动](./web-native-scrolling#sheet)

## 0.1.0-rc.26 — 调整尺寸后释放面板 {#rc-26}

在原生滚动上运行的面板会在鼠标拖动释放前重新测量，因此在释放前一刻调整窗口尺寸不会再让面板停在接近关闭的位置。该问题由 Mavis UI 在 Linux Chromium 上的全屏面板测试发现；0.1.0-rc.24 和 0.1.0-rc.25 的行为相同。

[原生滚动](./web-native-scrolling#sheet)

## 0.1.0-rc.25 — 面板修复 {#rc-25}

修复 0.1.0-rc.24 中 Web 面板的两个问题。在原生滚动上运行的面板重新把 panel 的高度设为最大停靠点的高度，因此用 `max-height: 100%` 受 panel 限制的内容可以在其中滚动；这类内容变高时，调用 `remeasure()` 来增大 `'content'` 停靠点。在隐藏 host（例如关闭的 `<dialog>`）中创建的指针手势面板会在文档变化时保留，并在 host 出现时带着动画进入。

[原生滚动](./web-native-scrolling#sheet) · [Web 面板](./web-platforms)

## 0.1.0-rc.24 — 编译动画与原生滚动 {#rc-24}

静态动画现在可以在应用构建时编译。Vite 和 webpack 插件把 `v-motion` 指令编译成 CSS，把静态 `animate()` 调用编译成 2.5 KB 的执行器，因此落地页在 JavaScript 到达之前就能播放入场动画；在 NativeScript 上，静态预设以曲线表的形式发布，启动时不再采样。Web 功能代码现在按能力拆分，页面只打包它实际调用的部分：指南页面中的 Jolt 代码块从 83.6 KB 降到 50.7 KB（gzip）。

Web 底部面板、轮播和滑动删除的行可以交给浏览器自身的滚动来移动，在 Chromium 和 Safari 中主线程被阻塞时仍会继续移动。交互图把拖动、按压、底部面板和滑动描述为数据，并在 iOS、Android 和 Web 上运行，每帧都不调用 JavaScript。拖动可以跟随平台的触摸预测，NativeScript 动画可以请求其运动所需的帧率；两者都需要显式开启。

所有新功能都需要显式开启：除非传入 `execution: 'auto'`，底部面板仍使用指针手势。主线程繁忙和延迟的测量来自 Chromium、WebKit、Android 模拟器和 iOS 模拟器；触摸预测和帧率尚未在 Android 真机上测量。

[编译动画](./compile) · [原生滚动](./web-native-scrolling) · [交互图](./interaction-graphs) · [触摸预测](./drag#prediction) · [帧率](./configure#frame-rate)

## 0.1.0-rc.23 — 更小的运行时 {#rc-23}

一次 Web `animate()` 调用打包后为 9.8 KB gzip，此前为 134 KB；一次原生调用在 iOS 上为 18.5 KB，在 Android 上为 17.2 KB，此前为 38.9 KB。`createWebRuntime()` 现在借助浏览器的动画引擎在一个小型核心上播放动画，其他每项能力都成为各自入口中的函数。页面用到的第一个入口会引入完整引擎，正在运动的元素从当前位置继续。在 NativeScript 上，每个构建只保留本平台的驱动。

在 iPhone 17 Pro 上，200 行的 stagger 在 40 ms 后开始，在 POCO M3 Pro 上为 44 ms，而 RC.22 中分别为 77 和 113 ms。共享同一轨迹的行共享一条采样曲线和一个原生曲线对象。包体积以及交给原生代码的工作量都会在 CI 中检查。

此版本会破坏以下代码：在 Web 运行时上调用功能方法、`runtime.sequence()` 或 `runtime.timeline()`，或者在 NativeScript 上未调用 `fullEngine()` 就使用分层、路径、`haptic` 选项或装饰属性。手机上的时间在实体设备上测得。其余验证在 CI 中通过模拟器、仿真器以及 Chromium、Firefox 和 WebKit 完成。

[Web 核心与完整引擎](./web-runtime#full-engine) · [升级 Web 运行时](./web-runtime#upgrading) · [原生核心与完整引擎](./install#full-engine)

## 0.1.0-rc.22 — SwiftUI 页面与虚拟列表 {#rc-22}

SwiftUI 新增无限播放、逐轨时间缩放和触感反馈。在 iOS 上，视图可以跟随设备倾斜或软件键盘移动。滚动页头可以触发刷新，共享导航可以从详情返回原来的列表行。iOS 和 macOS 均支持照片缩放、圆角命中区域、Metal 图像效果、MapKit 相机飞行和 SceneKit 属性。

在 SwiftUI 懒加载列表或浏览器虚拟列表中，一次连续拖动即可把 1,000 行中的第一行移到最后。网页渐变支持无限旋转，退出的行会保留静态控件、内联 SVG 和生成文本。AppKit 和 Windows XAML 会在目标视图脱离窗口时暂停循环播放。

维护者使用实体 iPhone 验证了倾斜输入，并在 Mac 触控板上验证了捏合、旋转和照片缩放。iPhone 实机与 Mac 照片操作采取现场验收，未录制视频。指南分别标注了模拟器回放、实体触控板和浏览器录像。

[SwiftUI 照片缩放](./photo-zoom#swiftui-photo) · [网页虚拟列表排序](./reorder#web-virtual-reorder) · [桌面播放](./native-properties#desktop-detachment)

## 0.1.0-rc.21 — 桌面动效区域与 AppKit 动画 {#rc-21}

AppKit 和 Windows 现在可以让控件依次入场，为布局变化添加过渡，并用滚动位置或指针驱动动画。两个桌面入口都支持无限循环。

在 macOS 上，视图可以跟随弹簧、打断退场动画，并响应按压、悬停和触控板手势。列表项支持通过键盘和辅助功能操作重排。AppKit 还支持可定位的时间线、共享元素、窗口内面板与交互式导航、文字与图像效果、Force Touch 触觉反馈，以及 MapKit 和 SceneKit 属性动画。窗口隐藏时会暂停动画，恢复显示后仍保留手动暂停状态。

[桌面区域](./native-properties#desktop-regions) · [AppKit 演示视频](./native-properties#appkit-values-presence) · [发行版本](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.21)

## 0.1.0-rc.20 — 面板变化原因、拒绝返回、Web 视口到达顺序与桌面即时姿态 {#rc-20}

RC.20 让底部面板的回调知道面板为什么移动。在 NativeScript 和 Web 上，`onChange(point, cause)` 和 `onDismiss(cause)` 会收到 `'drag'`、`'backdrop'`、`'back'`、`'accessibility'` 或 `'program'`；SwiftUI 的 `JoltSheetModel` 通过 `JoltSheetCause` 报告相同的情况。在 Android 上，`onBack` 返回 `false` 即可让面板保持打开，被拒绝的预测性返回会让面板以弹簧回到原停靠点。Web 的 `viewportEnter()` 现在只在同时到达的目标之间错开，与 NativeScript 一致，单独滚入的卡片不再按它在列表中的位置等待。在 AppKit 和 Windows owner 上，同一轮中紧跟在不经播放的变化（`reducedMotion: true` 或 `duration` 为 0）之后的动画会从刚放置的值开始。此前 AppKit 从 presentation layer 读取起点，而它在 Core Animation 提交事务前仍保留旧值；Windows 工作流运行同样的一对调用。

[变化原因](./bottom-sheet#change-cause) · [Web 面板](./web-platforms#sheet) · [SwiftUI 面板](./swiftui-geometry) · [视口入场](./lists#viewport-enter) · [Web 视口](./web-lifecycle#viewport) · [桌面即时姿态](./native-properties#desktop-springs) · [发布](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.20)

## 0.1.0-rc.19 — Android 圆形显示、面板返回预览、Web 无限重复与桌面弹簧 {#rc-19}

RC.19 补上了逐篇对照指南与源码时发现的十二处差距。Android 可运行 `reveal()` 和 `conceal()`，底部面板会在提交前跟随 Android 返回手势。NativeScript 入口新增可直接调用的 `haptic()`、用于 `ScrollView` 内视图的 `viewportEnter`、可暂停的效果句柄，以及 Web 已有的控制器方法。Web 的 `animate()` 接受 `repeat: Infinity`，AppKit 和 Windows owner 可播放弹簧、成组属性和延迟。流光效果和加载指示器可在 Android 上绘制，桌面 owner 默认围绕中心缩放和旋转，也可通过 `origin` 指定支点。下拉刷新圆环可以换色或替换，Web 面板和 SwiftUI 组件的内置无障碍文本可以翻译，文档构建会检查指南中提到的入口和版本。Web 运行时及其 Vue 适配器不再标为实验性；React DOM、Angular、Svelte 和 Solid 适配器以及检查与回放工具仍为测试版。

[Android 圆形显示](./reveal#android) · [面板返回预览](./bottom-sheet#android-predictive-back) · [刷新指示器](./scroll-header#refresh-indicator) · [视口入场](./lists#viewport-enter) · [无限重复](./web-runtime#endless-repeats) · [桌面弹簧](./native-properties#desktop-springs) · [Android 流光效果](./shimmer) · [Android 加载指示器](./loaders) · [桌面支点](./native-properties#desktop-origin) · [无障碍文本](./accessibility-text) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.19)

## 0.1.0-rc.18.4 — 从卡片的显示位置开始拖动 {#rc-18-4}

RC.18.4 修复了 WebKit 中卡片在拖动开始时跳动的问题。当同一个 Web 运行时通过 Jolt 布局动画平移列时，拖动会从指针按下时卡片的显示位置开始。在 Mavis 组件目录的看板演示中，到下一帧时卡片仍停在静止的指针下方，随后可以拖放到选定的列中。

[WebKit 看板演示](./interaction-depth#moving-column-drag) · [Mavis 验收测试](https://github.com/rafaelaugustos/jolt/tree/v0.1.0-rc.18.4/benchmarks/mavis-consumer) · [发布记录](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.4)

## 0.1.0-rc.18.3 — 底部面板恢复吸附，支持从移动中的列拖出卡片 {#rc-18-3}

在 Web 上，按住移动中的底部面板后松手，面板会继续移至已选定的吸附位置。在面板内双击照片后也会恢复吸附。如果 Jolt 布局动画仅移动列的位置，用户可以直接从卡片当前显示的位置开始拖动。其他列会继续移动，放置目标按实时边界进行判定。发布前，工作流使用固定版本的 Mavis 组件目录，在 Chromium、Firefox、WebKit、iOS 模拟器和 Android 模拟器中测试本次要发布的 npm 包。

[底部面板](./web-platforms#sheet) · [从移动中的列拖动](./interaction-depth#moving-column-drag) · [Mavis 验收测试](https://github.com/rafaelaugustos/jolt/tree/v0.1.0-rc.18.3/benchmarks/mavis-consumer) · [发布记录](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.3)

## 0.1.0-rc.18.2 — 绘图、布局、拖动与回放连续性 {#rc-18-2}

RC.18.2 将 KeepAlive 绘图保留与布局、手势及传感器回放修复一起发布。Web `drawBatch` 支持 `unload: 'pause'`；原生重新加载保留暂停状态并重绘 Android 绘制器。`size: false` 布局在 LTR/RTL 中保持顶边和起始边缘。被 block 抢占的 Web 拖动立即恢复原位置，`dragFromPress` 允许滑动交互卡片而不触发点击。原生 `replaySensor` 获得与 Web 相同的句柄，支持手动时钟、单次回放停止及保留样本的来源标识。

[绘图保留](./portable-foundations#drawing-retention) · [布局边缘](./layout#leading-edge-resizing) · [按钮上的拖动](./motion-contracts#pressable-drag-surfaces) · [回放控制](./device-sensors#portable-replay-controls) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.2)

## 0.1.0-rc.18.1 — Web 照片查看器销毁修复 {#rc-18-1}

RC.18.1 修复了在 `onSettled` 中同步销毁 Web `zoomable` 的问题，包括连接 backdrop/chrome 时的立即重置和减少动态效果模式。查看器可以直接在回调中关闭，并在重新打开时创建新的控制器。

[浏览器演示](./web-gestures#zoom) · [#537](https://github.com/rafaelaugustos/jolt/issues/537) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.1)

## 0.1.0-rc.18 — 桌面动画、列表间转移与移动端修复 {#rc-18}

RC.18 新增 AppKit 和 Windows 有限时长动画、基于实测尺寸的集合布局、受控跨列表转移和目标列表边缘滚动。iPad 编辑器跟随停靠键盘，在键盘浮动时回到底部。Android 在程序滚动后立即插入行时，也能保持可见卡片的位置。

[AppKit / Windows](./native-properties) · [CollectionView / SwiftUI](./collections-scroll) · [#533](https://github.com/rafaelaugustos/jolt/issues/533) · [#534](https://github.com/rafaelaugustos/jolt/issues/534)

## 0.1.0-rc.17: 原生读屏焦点与框架安装 {#rc-17}

RC.17 发布 [PR #518](https://github.com/rafaelaugustos/jolt/pull/518) 的[原生列表按键保留焦点修复](./values-scroll-lists#native-reader-acceptance)，以及 [PR #520](https://github.com/rafaelaugustos/jolt/pull/520) 的 [Solid 2 与 Svelte Native 4 命令式安装支持](./install#framework-versions)。请安装相同 `0.1.0-rc.17` 版本的 npm 核心包与原生插件，并重新编译 NativeScript 应用；Swift Package Manager 使用 [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) 的 `v0.1.0-rc.17`。Solid 绑定仍使用 Solid 1；Web 与 SwiftUI 仍为实验性。

真实 VoiceOver 与 TalkBack 导航覆盖退出副本及 Core ListView/CollectionView 按键更新、中断、外部焦点、减少动态效果和销毁。维护者批准 #385、#415 和 #494 使用模拟器验收；实体传感器精度、帧耗时和设备性能仍未验证。实体指针验收（#492）仍单独跟踪。[证据与限制](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure)。

<Clip name="collection-focus-voiceover-ios" caption="iOS 27 模拟器：真实 VoiceOver 交互在 CollectionView 回收更新、中断和清理时保留按键焦点。无声录像；报告包含语音断言。不声明实体设备性能。" />

<Clip name="list-focus-talkback-android" caption="Android API 36 模拟器：真实 TalkBack 交互覆盖 Core ListView 按键焦点、中断更新、外部焦点和销毁。无声录像；导航证据见报告。" />

## 0.1.0-rc.16: 手势连续性、集合与滚动 {#rc-16}

RC.16 通过 [PR #509](https://github.com/rafaelaugustos/jolt/pull/509) 和 [PR #514](https://github.com/rafaelaugustos/jolt/pull/514) 带来[手势协调、速度连续性与 SwiftUI 扩展](./motion-contracts)，以及 [CollectionView 更新/排序、水平/RTL 排序和连续滚动交接](./collections-scroll)。请安装相同 `0.1.0-rc.16` 版本的 npm 核心包与原生插件，并重新编译 NativeScript 应用；Swift Package Manager 使用 [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) 的 `v0.1.0-rc.16`。新增功能、Web 和 SwiftUI 仍为实验性。

Android 实体设备分配/帧耗时（#494）、实体指针配件（#492）与原生 VoiceOver/TalkBack 完整遍历/焦点（#498/#499）仍待验证。RC.16 完成 #495 文档范围内的水平/RTL/回弹/CollectionView 矩阵及仅生产端计时；测量不包含后续图求值与渲染。CollectionView 更新/排序支持单列垂直布局。分区、网格和跨列表移动仍不在适配器范围内；Web 虚拟化由应用管理。模拟器证据不能证明实体设备性能或更低的应用 CPU/PSS。

<Clip name="collection-motion-ios" caption="iOS 模拟器中的 NativeScript：CollectionView 按键更新、锚点保留及回收行排序。原速实际交互；不代表实体设备性能。" />

<Clip name="horizontal-reorder-web" caption="macOS 上的 Chromium：水平 RTL 排序、边缘滚动以及已实现行变化后的取消。Web 虚拟化仍由应用管理。" />

## 0.1.0-rc.15: 组合值、滚动与按键列表 {#rc-15}

RC.15 通过 [PR #506](https://github.com/rafaelaugustos/jolt/pull/506) 新增[组合运动值、原生滚动绑定、布局退场、按键更新列表和 SwiftUI 标题栏](./values-scroll-lists)。文档将 109 个链接整理为 16 个主题。请安装相同版本的 npm 核心包与原生插件，并重新编译 NativeScript 应用；Swift Package Manager 使用 [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) 的 `v0.1.0-rc.15`。新增功能、Web 和 SwiftUI 仍为实验性。

尚待验证：Android 实体设备上的分配与帧耗时（#494）；完整的水平/RTL/回弹/第三方 CollectionView 滚动矩阵及可比较的每事件成本（#495）；原生 VoiceOver/TalkBack 的完整遍历与焦点验收（#498/#499）。这些 issue 保持开放。Core ListView 过渡仅支持扁平、固定行高列表；CollectionView 过渡、分区、网格和跨列表移动不在首版适配器范围内。模拟器证据不能证明应用 CPU/PSS 更低或优于 Reanimated。

## 0.1.0-rc.14: 有序放置与 SwiftUI 对齐 {#rc-14}

RC.14 通过 PR #488 在 Web、NativeScript 和 SwiftUI 上添加[拖柄、移动中的位置、带内边距的目标和重新锚定](./interaction-depth)，并为 SwiftUI 带来[三维旋转与阴影](./swiftui-motion)、[闪光、加载器、揭示、渐变与模糊](./swiftui-advanced)、[文字入场与滚动数字](./swiftui-text)以及[macOS 上按窗口判断的活动状态](./swiftui)。PR #491 修复了 Android 上立即 set 替换路径的问题（#479），并补齐 #412/#413 中[指针](./portable-foundations)与 SwiftUI 组的缺口。Web 与 SwiftUI 仍为实验性 API。安装匹配的 npm 版本并重新编译 NativeScript 应用；Swift Package Manager 使用 [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) 的标签 `v0.1.0-rc.14`。四种语言的指南均包含已审阅的原生/浏览器录像。实体指针配件仍未验证（#492）：指针证据来自模拟器、仿真器和注入输入。

[0.1.0-rc.14](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.14)

## 0.1.0-rc.13: SwiftUI 与 Web 框架生命周期 {#rc-13}

RC.13 包含 PR #436 的 39 项任务：[iOS 17+/macOS 14+ 独立 SwiftUI](./swiftui)、[React/Angular/Svelte/Solid Web 适配器](./web-frameworks)、[跨平台检查与回放](./portable-tools)及[面板、实测行高排序和类型化 Bézier 曲线](./swiftui-geometry)。Web 与 SwiftUI 仍为实验性 API。安装匹配的 npm 版本并重新编译 NativeScript 应用；Swift Package Manager 使用标签 `v0.1.0-rc.13`。四种语言的指南均包含已审阅的原生/浏览器录像。实体传感器、检查器开销及一般性能比较仍需独立验证。

[0.1.0-rc.13](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.13)

## 0.1.0-rc.12.1: 跨平台组合与偏好 {#release-candidate}

RC.12.1 新增 [Web 保留资源与 Vue shape 所有权、行为协调、渐变文字、2D rig、共用辅助函数及有效减少动态效果偏好观察](./portable-composition)。浏览器向量适配器共用采集机制并采用与原生兼容的单位；磁场输入明确报告不可用。请安装版本一致的软件包并重新构建原生应用。Web API 仍为实验性功能。

实体设备浏览器的传感器交付和精度验证仍在 #385 中跟踪。验收使用模拟器和明确标注的浏览器注入读数。发布不证明新的性能优势，也不证明应用 JavaScript 阻塞时仍可播放。

<Clip :autoplay="false" name="composition-behaviors-ios" caption="iOS 26.2 模拟器，英文界面：经审查的原生和浏览器行为中断、优先级及恢复静止状态录像。真实 XCTest/Playwright 交互；不代表实体设备。" />

<Clip :autoplay="false" name="composition-behaviors-web" caption="macOS 上的 Chromium，英文界面：经审查的原生和浏览器行为中断、优先级及恢复静止状态录像。真实 XCTest/Playwright 交互；不代表实体设备。" />

## 0.1.0-rc.12: 可移植交互、绘图与深度 {#rc-12}

RC.12 新增[指针存在状态、协调属性组、渲染活动与有界绘图](./portable-foundations)，以及[放置目标、可选音频提示、检查/重放与 Web 路径、3D 旋转和阴影](./interaction-depth)。请安装版本一致的软件包并重新构建原生应用。Web 入口仍为实验性功能。

实体指针配件、iPhone 静音开关及较新 Android 设备上的检查器与性能验证仍待完成。旧手机仅提供兼容性证据。延迟/PSS（#405、#406）仍作为技术债务跟踪；发布不证明性能优势，也不解决应用 JavaScript 阻塞。

<Clip :autoplay="false" name="portable-groups-ios" caption="iOS 26.2 模拟器，英语界面：协调原生属性与 SceneKit uniforms、暂停/恢复、替换和重新挂载。复用已审查录像；不是实机性能测量。" />

<Clip :autoplay="false" name="interaction-drop-android" caption="实体 ASUS ZenFone 3，Android 8，英语界面：真实拖动展示拒绝与接受，然后重新挂载 scope。复用已审查的兼容性录像。" />

<Clip :autoplay="false" name="interaction-tools-web" caption="Chromium，英语界面：编辑应用拥有的动画，并两次重放数值轨迹，验证终点且剩余资源为零。真实浏览器交互；不捕获操作系统输入。" />

## 0.1.0-rc.11.1: 原生资源生命周期与组合 {#rc-11-1}

RC.11.1 新增[保留资源与 Vue 绘图生命周期、行为优先级、二维关节部件、渐变文字和命名时间线事件](./native-composition)。这些原生 API 在文档所述场景中支持中断、减少动态效果和生命周期控制。

[安装 RC.11.1](./install)，保持可选原生包版本一致，并重新构建原生应用。延迟与进程内存研究仍作为技术债务跟踪（#405、#406）；本版本不宣称新的性能提升，也不支持在应用 JavaScript 阻塞期间持续播放。

<Clip name="native-text-android" caption="实体 ASUS ZenFone 3，Android 8，英文界面：真实原生点击演示渐变字形、移动高光、文字替换、暂停/恢复和减少动态效果。原速；不是性能测量。" />

## 0.1.0-rc.11: Web 改进与原生播放 {#rc-11}

RC.11 改进[移动键盘](./web-platforms)、[元素相对滚动区间](./web-support)和表面冲突诊断。原生功能包括可选框架适配器、[设备输入](./device-sensors)、[弹簧/滚动驱动的着色器、液态遮罩和 iOS 本地无声视频纹理](./image-effects)。[Android 播放](./android-performance)在动画结束后保留更少数据，审计导出在 worker 中处理报告。[真机研究](./performance-study)记录 CPU、内存及呈现方面的取舍，不改变应用默认设置。

Web API 仍为实验性功能。网站已在雕塑、滚动响应和交互区中使用 Web runtime；原生着色器和视频变化不会自动应用到 DOM。[安装 RC.11](./install)，保持可选原生包版本一致并重新构建原生应用。[该版本更新日志](https://github.com/rafaelaugustos/jolt/blob/v0.1.0-rc.11/CHANGELOG.md)。

<Clip name="shader-inputs-liquid-mask-ios" caption="iPhone 17 Pro 模拟器，iOS 26.2，英文界面。真实 XCTest 点击与滚动演示原生输入、融合/分离、透明度、尺寸变化和清理。原速；不是实体设备录像。" />
<Clip name="web-element-range-chromium" caption="桌面 Chromium，英文界面。真实滚轮和点击演示区块进出、在区块上方插入内容、尺寸调整、几何诊断及恢复。原速浏览器录屏，不作为原生或真机性能证据。" />

## 0.1.0-rc.10：Web 效果、传感器与完整图库返回 {#rc-10}

RC.10 新增[渐变、加载与文字](./web-effects)、[粒子、模糊、形状与图像效果](./web-surfaces)、[键盘、面板、导航、物理与图标](./web-platforms)，以及[重力、触感、传感器、玻璃与按稳定标识返回缩略图](./web-parity)。原生应用新增 [Core ScrollView 页头](./scroll-header#retained-scrollview)和[已挂载行排序](./reorder#retained-rows)。

Web API 仍为实验性功能。[安装 RC.10](./install)，将可选原生适配器保持为相同版本，并重新构建原生应用。[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.10)。Mavis 的采用工作单独进行。

## 0.1.0-rc.8: Web 编排与生命周期 {#rc-8}

RC.8 新增[数值播放、decay、进度、序列、时间线、运动状态和 SVG 描边](/zh-Hans/guide/web-orchestration)，以及 [Vue/Nuxt 挂载、按身份管理的列表入场和横向滚动](/zh-Hans/guide/web-collections)。[原生运动状态](/zh-Hans/guide/motion-controllers#paused-replacement)现在可在暂停时移除旧视图后正确恢复替代视图。

Web API 仍为实验性功能，坐标/捕获范围见文档；Mavis 集成另行推进。[安装 RC.8](/zh-Hans/guide/install)，将可选原生包保持为相同版本并重新构建原生应用。请查看[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.8)与[剩余验收](/zh-Hans/guide/not-there-yet)。

## 0.1.0-rc.7: Web 布局与完整交互 {#rc-7}

RC.7 新增[颜色、边框、内在尺寸、FLIP 与可定位场景](/zh-Hans/guide/web-visual)、[作用域、指针/视口与 Vue 持续配置](/zh-Hans/guide/web-lifecycle)，以及[浮层几何、共享元素、交互示例与诊断](/zh-Hans/guide/web-interactions)。[展示页](/zh-Hans/guide/showcase) 展示原生实例并接收社区提交。

Web API 仍为实验性功能，坐标/捕获范围见文档；Mavis 集成另行推进。[安装 RC.7](/zh-Hans/guide/install)，将可选原生包保持为相同版本并重新构建原生应用。请查看[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.7)与[剩余验收](/zh-Hans/guide/not-there-yet)。

## 0.1.0-rc.6: Web 交互与原生动画 {#rc-6}

RC.6 新增[Web 数值、连续弹簧与拖动/吸附](/zh-Hans/guide/web-dynamic)，以及[映射、几何刷新与滚动](/zh-Hans/guide/web-support)。原生扩展包括[颜色/圆角弹簧](/zh-Hans/guide/live-springs)、[可 seek 场景](/zh-Hans/guide/sequences)、[Flexbox 尺寸](/zh-Hans/guide/size)及[物体间弹簧](/zh-Hans/guide/physics-attachments)。

Web API 仍为实验性功能，Mavis 集成单独推进。[安装 RC.6](/zh-Hans/guide/install) 后请重新构建原生应用，并查看[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.6)与[剩余验收](/zh-Hans/guide/not-there-yet)。

## 0.1.0-rc.4：原生合成、恢复与工作表 {#rc-4}

RC.4 让[没有公共周期的无限图层](/zh-Hans/guide/layers)在原生合成器上播放，不再重建四秒窗口，因此 64 个视图的合成在已测手机上从每个边界数百毫秒降为零。它让 [Android 的形状、渐变和模糊](/zh-Hans/guide/shapes)从暂停时刻继续播放，按宿主的安全区域内边距放置[底部工作表](/zh-Hans/guide/bottom-sheet)，并只提供停靠点可执行的句柄操作。

[演示应用](/zh-Hans/guide/demo)现有 **74 个示例，支持四种语言**。[安装 RC.4](/zh-Hans/guide/install) 后请重新构建原生应用。请查看[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.4)以及[正式版发布前仍需完成的真机验收](/zh-Hans/guide/not-there-yet)。

## 0.1.0-rc.3：模态、形状与目标 {#_0-1-0-rc-3-modals-shapes-and-targets}

RC.3 新增 [iOS 交互式模态](/zh-Hans/guide/interactive-navigation)，通过[一次原生调用构建 Android 数值关键帧](/zh-Hans/guide/motion-values)，允许[在视图加载前创建形状](/zh-Hans/guide/shapes)，并接受[组件引用作为目标](/zh-Hans/guide/vue)。本版本还让[图库](/zh-Hans/guide/gallery)和[滚动标题](/zh-Hans/guide/scroll-header)适配系统大字体，并完成了[传感器](/zh-Hans/guide/device-sensors)与[绑定/层](/zh-Hans/guide/motion-values)的真机审计。

[演示应用](/zh-Hans/guide/demo)现有 **74 个示例，支持四种语言**。[安装 RC.3](/zh-Hans/guide/install) 后请重新构建原生应用。请查看[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.3)以及[正式版发布前仍需完成的真机验收](/zh-Hans/guide/not-there-yet)。

## 0.1.0-rc.2：生命周期与组合修复 {#_0-1-0-rc-2-lifecycle-and-composition-fixes}

RC.2 修复了[尺寸变化与重新加载时的滚动锚点](/zh-Hans/guide/scroll-header)、[应用从后台恢复后的 iOS 返回手势](/zh-Hans/guide/interactive-navigation)、[独立层中 press 的释放行为](/zh-Hans/guide/press#layered-press)以及[原生组合的时序](/zh-Hans/guide/layers)。本版本还包含[原生指针弹簧拖动](/zh-Hans/guide/physics-attachments)和 [Android 图库生命周期验证](/zh-Hans/guide/gallery#android-rotation-and-resume)。

[演示应用](/zh-Hans/guide/demo)现有 **74 个示例，支持四种语言**。[安装 RC.2](/zh-Hans/guide/install) 后请重新构建原生应用。请查看[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.2)以及[正式版发布前仍需完成的真机验收](/zh-Hans/guide/not-there-yet)。

## 0.1.0-rc.1：首个候选版本 {#_0-1-0-rc-1-the-first-release-candidate}

0.1.0 的功能范围已冻结。本候选版本包含[共享元素导航](/zh-Hans/guide/shared-navigation)与[联动相册](/zh-Hans/guide/gallery)、原生 [iOS 返回手势](/zh-Hans/guide/interactive-navigation)与 [Android 预测性返回](/zh-Hans/guide/predictive-back)、[滚动组合](/zh-Hans/guide/scroll-header)、[设备传感器](/zh-Hans/guide/device-sensors)、[重力](/zh-Hans/guide/gravity)以及[带约束的圆形物理模拟](/zh-Hans/guide/physics-attachments)。

[矢量绘制与变形](/zh-Hans/guide/shapes)、[模糊动画](/zh-Hans/guide/blur)和 [iOS 26 Liquid Glass](/zh-Hans/guide/glass)也已加入[演示应用](/zh-Hans/guide/demo)，现有 **73 个示例，支持英语、葡萄牙语、西班牙语和简体中文**。升级后请重新编译原生应用。可查看 [RC.1 安装指南](/zh-Hans/guide/install)、[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.1)或[正式版发布前的剩余验收工作](/zh-Hans/guide/not-there-yet)。RC 阶段聚焦问题修复、兼容性与真机验证。

<div class="clips">
<Clip name="gallery-ios" caption="iOS 模拟器，英语界面：真实双指缩放和平移、缩放中断、取消关闭，以及重新排序后返回当前缩略图。原始速度。" />
<Clip name="physics-attachments-android" caption="Android 模拟器，英语界面：真实拖动和释放，展示原生牵引、弹簧、碰撞和吸附点。原始速度；不代表真机性能测量。" />
<Clip name="shapes-android" caption="Android 模拟器，英语界面：真实点按绘制矢量描边、变形兼容路径，并中断或暂停播放。原始速度。" />
<Clip name="glass-ios" caption="iOS 26.2 模拟器，英语界面：原生玻璃表面融合与分离，切换材质、中断、暂停和恢复，并应用减少动态效果。真实点按；原始速度。" />
</div>

## 回顾 beta.18 {#earlier-in-beta-18}

[共享布局](/zh-Hans/guide/shared-layout)让具有稳定标识的元素在同一页面的布局之间移动。[交互回放](/zh-Hans/guide/interaction-replay)将弹簧中断、拖动取消以及滚动与底部面板之间的交接记录为回归测试轨迹。[自适应采样](/zh-Hans/guide/transitions)在曲线需要的位置安排原生关键帧；[动画检查器](/zh-Hans/guide/motion-inspector)显示属性归属和原生观测值，支持调整弹簧并复制 TypeScript。该版本将演示应用扩展为 59 个英语和葡萄牙语示例。查看[安装指南](/zh-Hans/guide/install)或[发布说明](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-beta.18)。

<div class="clips">
<Clip name="shared-layout-ios" caption="共享标签指示器、展开的专辑封面与快速反向切换。iOS 模拟器上的真实系统输入，原始速度。" />
<Clip name="scroll-handoff-replay-android" caption="记录滚动与面板之间的交接，回放并发现故意设置的错误检查点。Android 模拟器上的真实 ADB 交互；保持接触的回放不等于系统手势识别器测试。" />
<Clip name="curve-sampling-ios" caption="iOS 模拟器通过原生播放对比自适应采样与固定采样率。快速弹簧特意以四分之一速度播放；数值表示曲线误差，不是 FPS。" />
<Clip name="motion-inspector-android" caption="查看属性归属，调整并暂停弹簧，然后复制 TypeScript。Android 模拟器上的实际输入；原生 View 观测不衡量 GPU 显示时刻或真机 FPS。" />
</div>

## 底部面板、列表与 SceneKit {#bottom-sheet-lists-and-scenekit}

[底部面板](/zh-Hans/guide/bottom-sheet)协调拖动、滚动和键盘；[列表排序](/zh-Hans/guide/reorder)通过原生边缘滚动，在复用单元格中移动条目。在 iOS 上，[环境与着色器](/zh-Hans/guide/scene-shaders)通过原生播放接收光照强度及带类型的 uniform 参数。演示应用还支持浅色、深色和跟随系统的外观。

<div class="clips">
<Clip name="bottom-sheet-ios" caption="拖动、滚动交接、内容增长与键盘跟随。iOS 26 模拟器上的真实 XCTest 输入。" />
<Clip name="reorder-android" caption="对 200 个条目重新排序，展示原生边缘滚动与单元格复用。Android 模拟器上的真实系统触控，原始速度。" />
<Clip name="scene-shaders-ios" caption="通过 SceneKit 原生播放驱动环境光照和标量、向量着色器输入。iOS 模拟器上的真实点按；不代表真机性能测量。" />
<Clip name="showcase-appearance-ios" caption="Jolt 演示应用的浅色、深色主题与圆形过渡。真实 iOS 模拟器录屏。" />
</div>

## 实时弹簧与原生手势 {#live-springs-and-native-gestures}

<div class="clips">
<Clip name="live-springs-ios" caption="原生跟随器的反向运动与独立动画层。iOS 模拟器上的实际交互；此示例的触摸事件仍会进入 JavaScript。" />
<Clip name="live-springs-android" caption="Android 模拟器上的同一弹簧链，展示反向运动与减少动态效果。不代表真机性能测量。" />
<Clip name="gesture-composition-ios" caption="同时进行平移、双指缩放和旋转，随后单击与双击。iOS 模拟器上的实际系统输入。" />
<Clip name="gesture-handoff-android" caption="一次拖动展开面板并滚动内容；反向拖动时交回面板，手指无需离开屏幕。Android 模拟器，垂直 Core ScrollView。" />
</div>

## 尺寸与相机 {#dimensions-and-camera}

<div class="clips">
<Clip name="size-ios" caption="实际宽高与自动尺寸动画，包含文字重排、中断和可用触控区域。iPhone 17 模拟器、iOS 26；中断片段在应用中选择了 0.25 倍速。" />
<Clip name="scene-camera-ios" caption="SceneKit 透视缩放与颜色、光照联动，包含暂停与反向播放。iPhone 17 模拟器、iOS 26，实时录屏。" />
</div>

## 更多动画 {#more-motion}

<div class="clips">
<Clip name="assistant-flow" caption="iOS 上的助手演示。每个动作都由 Jolt 调用驱动。" />
<Clip name="presets" caption="交互演示中的预设、弹簧与交错动画。" />
</div>
