# 发布状态与限制 {#not-there-yet}

## 0.1.0 {#stable-010}

[Web 性能实验室](./performance-lab) · [0.1.0](./release-history#stable-010)

所有[面板入口](./web-native-scrolling#entries)都能在 Web 核心上运行。成组动画共享相同的曲线。移除元素后会释放播放、几何观察和绑定。[编译器](./compile)会复用静态方案，支持与合格动画一起编译即时触觉请求，并可报告动态调用。使用 [inspect](./web-interactions#inspect) 获取即时计数。

[RC.24 — 编译动画与原生滚动](./release-history#rc-24)。构建插件把静态 Web 动画编译成 CSS，把原生预设编译成曲线表。Web 底部面板、轮播和滑动行可以在主线程被阻塞时借助浏览器滚动继续移动，交互图运行拖动和底部面板时每帧都不调用 JavaScript。

**RC.23** · 一次 Web `animate()` 调用打包后为 9.8 KB gzip，一次原生调用在 iOS 上为 18.5 KB。Web 功能成为各自入口中的函数，NativeScript 上的分层、路径、触觉反馈和装饰属性需要 `fullEngine()`。在 iPhone 17 Pro 上，200 行的 stagger 在 40 ms 后开始。[RC.23](./release-history#rc-23)

在 SwiftUI 懒加载列表或浏览器虚拟列表中，一次连续拖动即可把 1,000 行中的第一行移到最后。网页渐变支持无限旋转，退出的行会保留静态控件、内联 SVG 和生成文本。AppKit 和 Windows XAML 会在目标视图脱离窗口时暂停循环播放。 [RC.22](./release-history#rc-22)

AppKit 和 Windows 现在可以让控件依次入场，为布局变化添加过渡，并用滚动位置或指针驱动动画。两个桌面入口都支持无限循环。 [RC.21](./release-history#rc-21)

RC.20 让底部面板的回调知道是什么移动或关闭了面板，适用于 NativeScript、Web 和 SwiftUI；在 Android 上，`onBack` 可以让面板保持打开。Web 的 `viewportEnter()` 只在同时到达的目标之间错开，与 NativeScript 一致。在 AppKit 和 Windows owner 上，与不经播放的变化处于同一轮的动画会从刚放置的值开始。 [RC.20](./release-history#rc-20)

RC.19 为 Android 带来圆形显示，为底部面板带来返回手势预览，为 Web 运行时带来无限重复，并为 AppKit 和 Windows owner 带来弹簧。NativeScript 入口新增可直接调用的 `haptic()`、`viewportEnter` 和可暂停的效果句柄。流光效果和加载指示器现已在 Android 上绘制，桌面 owner 围绕中心缩放和旋转。 [RC.19](./release-history#rc-19)

RC.18.4 修复了 WebKit 中抓取移动卡片时出现的跳动。即使列仍在移动，拖动也会从指针按下时的位置开始。 [RC.18.4](./release-history#rc-18-4)

RC.18.3 修复了 Web 底部面板在静止触点抬起后的吸附行为，并支持从移动中的列拖出卡片。发布前必须通过固定版本 Mavis 组件目录对两个候选包的测试。 [RC.18.3](./release-history#rc-18-3)

RC.18.2 将 KeepAlive 绘图保留与布局、手势及传感器回放修复一起发布。Web `drawBatch` 支持 `unload: 'pause'`；原生重新加载保留暂停状态并重绘 Android 绘制器。`size: false` 布局在 LTR/RTL 中保持顶边和起始边缘。被 block 抢占的 Web 拖动立即恢复原位置，`dragFromPress` 允许滑动交互卡片而不触发点击。原生 `replaySensor` 获得与 Web 相同的句柄，支持手动时钟、单次回放停止及保留样本的来源标识。 [RC.18.2](./release-history#rc-18-2)

RC.18.1 修复了在 `onSettled` 中同步销毁 Web `zoomable` 的问题，包括连接 backdrop/chrome 时的立即重置和减少动态效果模式。查看器可以直接在回调中关闭，并在重新打开时创建新的控制器。 [RC.18.1](./release-history#rc-18-1)

RC.18 新增 AppKit 和 Windows 有限时长动画、基于实测尺寸的集合布局、受控跨列表转移和目标列表边缘滚动。iPad 编辑器跟随停靠键盘，在键盘浮动时回到底部。Android 在程序滚动后立即插入行时，也能保持可见卡片的位置。 [RC.18](./release-history#rc-18)

2026 年 11 月 20 日，维护者批准 #385、#415 和 #494 使用模拟器验收。iOS 27 模拟器中的真实 VoiceOver 与 Android API 36 模拟器中的真实 TalkBack 均通过退出遍历及 Core ListView/CollectionView 按键保留焦点的检查（#498/#499）。原生焦点修复已包含在 RC.17 中；已发布的 RC.16 构件保持不变。实体指针验收（#492）仍独立跟踪。CollectionView 更新/排序仅支持单列垂直布局；分区、网格、跨列表移动不在适配器范围内，Web 虚拟化仍由应用负责。这些测试不证明实体设备精度、帧耗时或更低的应用 CPU/PSS。 [报告](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

RC.14 通过 PR #488 在 Web、NativeScript 和 SwiftUI 上添加[拖柄、移动中的位置、带内边距的目标和重新锚定](./interaction-depth)，并为 SwiftUI 带来[三维旋转与阴影](./swiftui-motion)、[闪光、加载器、揭示、渐变与模糊](./swiftui-advanced)、[文字入场与滚动数字](./swiftui-text)以及[macOS 上按窗口判断的活动状态](./swiftui)。PR #491 修复了 Android 上立即 set 替换路径的问题（#479），并补齐 #412/#413 中[指针](./portable-foundations)与 SwiftUI 组的缺口。SwiftUI 仍为实验性 API。安装匹配的 npm 版本并重新编译 NativeScript 应用；Swift Package Manager 从 [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) 安装。四种语言的指南均包含已审阅的原生/浏览器录像。实体指针配件仍未验证（#492）：指针证据来自模拟器、仿真器和注入输入。

RC.13 包含 PR #436 的 39 项任务：[iOS 17+/macOS 14+ 独立 SwiftUI](./swiftui)、[React/Angular/Svelte/Solid Web 适配器](./web-frameworks)、[跨平台检查与回放](./portable-tools)及[面板、实测行高排序和类型化 Bézier 曲线](./swiftui-geometry)。SwiftUI 仍为实验性 API。安装匹配的 npm 版本并重新编译 NativeScript 应用；Swift Package Manager 使用标签 `v0.1.0-rc.13`。四种语言的指南均包含已审阅的原生/浏览器录像。实体传感器、检查器开销及一般性能比较仍需独立验证。

RC.12.1 新增 [Web 保留资源与 Vue shape 所有权、行为协调、渐变文字、2D rig、共用辅助函数及有效减少动态效果偏好观察](./portable-composition)。浏览器向量适配器共用采集机制并采用与原生兼容的单位；磁场输入明确报告不可用。请安装版本一致的软件包并重新构建原生应用。

#385 采用维护者批准的模拟器验收：Chrome 157 接收来自 Android API 36 虚拟系统传感器的可信运动事件，并验证单位、权限、暂停/恢复、后台/前台及销毁。该路径不同于合成 DOM 回放。实体传感器的精度、频率及交付仍未验证。

RC.12 新增[指针存在状态、协调属性组、渲染活动与有界绘图](./portable-foundations)，以及[放置目标、可选音频提示、检查/重放与 Web 路径、3D 旋转和阴影](./interaction-depth)。请安装版本一致的软件包并重新构建原生应用。

实体指针配件及 iPhone 静音开关仍待验收。#415 已采用获批的模拟器检查器开销测量；旧手机仍仅提供历史兼容性证据。延迟/PSS（#405、#406）仍是技术债务。这些结果不证明性能优势，也不证明应用 JavaScript 阻塞时仍可播放。

**当前版本：0.1.0。**包含[原生框架适配器](./frameworks)、[新增传感器来源](./device-sensors#vector-sources)、[移动键盘修复](./mobile-web)、[元素相对 Web 滚动区间](./web-support#element-range)、[原生着色器输入与 iOS 本地视频纹理](./image-effects)，以及 [Android 播放改进](./android-performance)。[安装版本一致的软件包](./install)并重新构建原生应用。

**RC.10 新增：**[Web 渐变、加载与文字](./web-effects)、[粒子、模糊、形状与图像效果](./web-surfaces)、[键盘、面板、导航、物理与图标](./web-platforms)、[重力、触感、传感器、玻璃与按稳定标识返回缩略图](./web-parity)，以及原生 [Core ScrollView 页头](./scroll-header#retained-scrollview)和[已挂载行排序](./reorder#retained-rows)。请重新构建原生应用。Mavis 的采用工作单独进行。

**RC.9 新增：**[Web 手势、缩放、协调滚动/刷新与排序](./web-gestures)，以及[原生保留式绘制通道和混合绑定所有权](./live-springs#extended-live-paint)。升级后请重新构建原生应用。

**RC.8 新增：**[Web 编排与 SVG 描边](./web-orchestration)、[Vue/Nuxt 挂载、列表身份与横向滚动](./web-collections)，以及[暂停时原生视图替换的恢复修复](./motion-controllers#paused-replacement)。

**RC.7 同时提供：**[作用域、指针/视口与 Vue 持续配置](./web-lifecycle)，以及[浮层几何、共享元素、完整示例与诊断](./web-interactions)。Mavis 集成另行推进。

**自 RC.7 起：**[颜色、边框、连续绘制、真实尺寸、FLIP 与可定位场景](./web-visual)扩展此运行时。完整对等由 [#236](https://github.com/rafaelaugustos/jolt/issues/236) 跟踪。

Jolt 0.1.0 是 Web 和 NativeScript 的首个稳定版本。0.1.x 补丁保持公共 API 兼容，并记录弃用信息。不兼容的更改需要提升次版本号并提供迁移指南。SwiftUI、NitroUI 和带有 Beta 标记的入口仍保持各自的成熟度。

RC.6 包含[Web 连续动画](./web-dynamic)：数值、跟随弹簧及拖动/吸附，以及[数值映射、几何刷新和垂直滚动](./web-support)。

RC.6 还新增原生[颜色/圆角绑定](./live-springs)、[可 seek 场景](./sequences)、[受限 Flexbox 尺寸动画](./size)和[物体间弹簧](./physics-attachments)。升级后请重新构建原生应用。

RC.5 新增[Web 播放](./web-runtime)、[可合成按压](./web-press)和 [Vue DOM 适配器](./web-vue)，修复后台恢复及 Android layer 移除问题，并提供[原生下拉刷新](./scroll-header#pull-to-refresh)与滚动/相册读屏焦点修复。Mavis 已完成初始 press/reveal 迁移及共享应用动画证明；RC.6 功能的采用由其[集成 issues](https://github.com/getcortexlabs/mavis-ui/issues/137) 跟踪。

RC.4 在原生节点上合成图层窗口，让 Android 的形状、渐变和模糊从暂停时刻继续播放，按宿主的安全区域内边距放置底部工作表，并只提供停靠点可执行的句柄操作。RC.3 新增了 iOS 上的 `interactiveModal()`、通过一次原生调用构建的 Android 数值关键帧、可在视图加载前创建的形状以及作为目标的组件引用。

[绑定与图层审计](./motion-values#binding-measurements)包含实体 iPhone 和 Android 上的准备/播放测量、自动输入响应起点，以及重复挂载/卸载的内存保留检查。组合窗口开销较高、近似分配计数器失败、Android 缺少温度状态遥测等限制均保留在证据中。结果为已测场景提供指导，不保证通用容量或实际呈现的帧率。 自 RC.4 起，窗口化合成在原生合成器上播放，不再有边界提交；剩余开销是大批关键帧的同步启动，已在同一审计中测量。

## RC.11 已提供的功能 {#available-in-rc-1}

- [有限 Web 播放](./web-runtime)、[按压](./web-press)和 [Vue DOM 生命周期](./web-vue)，支持可选框架/原生 peer 和安全 SSR 导入。
- [共享元素导航](./shared-navigation)、[共享手势](./shared-gestures)、[返回当前单元格](./return-targets)和[联动相册](./gallery)，支持文档列出的 Frame/ListView/静态图像组合。
- [原生手势组合](./gestures)：平移、双指缩放和旋转，以及支持的垂直 Core ScrollView 手势交接。[拖动约束](./drag)和[照片缩放](./photo-zoom)各有独立的交互约定。
- 使用 Core ListView 或[已挂载的 Core ScrollView 行](./scroll-header#retained-scrollview)的[滚动组合](./scroll-header)，以及驱动原生动画值的[旋转/重力传感器](./device-sensors)。
- [实际尺寸](./size)、[布局变化](./layout)、[动画值](./motion-values)、[可观察的播放进度](./playback)和[时间轴联合控制](./sequences)。
- 通过可选原生插件提供的[外部原生属性](./native-properties)，包括 [SceneKit 光照/材质](./scene-lighting)、[相机视野](./scene-camera)和[环境/着色器输入](./scene-shaders)。
- [重力](./gravity)、[带约束的圆形物理模拟](./physics-attachments)、[矢量绘制与变形](./shapes)、[模糊动画](./blur)和 [Liquid Glass](./glass)，具体平台支持及降级行为见各自文档。

## 当前限制 {#current-limits}

- 快照内容、坐标空间、硬件可用性及浏览器回退均有明确限制。[原生框架适配器](./frameworks)已随 RC.11 发布；稳定的可移植引用仍是独立工作。
- `animateSize()` 支持 StackLayout/GridLayout 以及不换行 row/column FlexboxLayout 的直接子元素，也可用于 ScrollView 内。主轴动画子元素要求 `flexGrow=0`、`flexShrink=0`；父布局分配与交叉轴 stretch 仍具有优先权。每帧通过 JavaScript 测量/布局。复用单元格与共享元素仍不在范围内。
- `drag()` 不提供通用的多指手势组合。平移、双指缩放和旋转请使用 [`gestures()`](./gestures)；[照片缩放](./photo-zoom)则提供专用的缩放、平移和关闭控制器。受支持的[滚动交接适配器](./collections-scroll#handoff)涵盖双轴 Core ScrollView、垂直 Core ListView 与线性 CollectionView；其他容器需要各自的适配器与验证。
- 外部属性适配器需要 `@rafaelaugusto/jolt-native`。内置的 SceneKit 相机、光照和材质适配器仅支持 iOS；未内置 Android 3D 渲染器适配器。MapKit 与 MapLibre 的相机单位不同。
- SceneKit 相机视野支持 iOS 上的自动透视投影。正交缩放、自定义投影矩阵和任意镜头控制不属于该适配器的支持范围。
- `seekableTimeline()` 可拖动有限声明式视图/数值场景的进度。回调、触觉、连续跟随器及任意一次性效果不属于该合同；命令式 timeline 保留参与者控制。
- 原生播放的[执行路径](./how-it-works)因 API 而异。原生属性写入不会将渲染器与主线程 JavaScript 隔离。布局、主动订阅、输入和生命周期处理仍有文档所述的 JavaScript 成本。

## 稳定版本 {#from-rc-to-0-1-0}

[图库](https://github.com/rafaelaugustos/jolt/issues/117)和[滚动](https://github.com/rafaelaugustos/jolt/issues/116)记录列出了测试设备。无障碍测试覆盖了 iPhone 上的 VoiceOver 和 Android 模拟器上的 TalkBack。其他设备的性能可能不同。

- **相册（[#117](https://github.com/rafaelaugustos/jolt/issues/117)）：** 缩放/返回中断、复用或删除的目标、旋转、辅助功能，以及反复导航后不残留覆盖层。
- **滚动组合（[#116](https://github.com/rafaelaugustos/jolt/issues/116)）：** 使用已支持的 Core ListView 适配器验证反向滚动/惯性、延迟发生的布局变化、锚点保持和资源清理。

旋转/重力的初次真机验收见 [#114](https://github.com/rafaelaugustos/jolt/issues/114)及[传感器报告](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md)。加速度、线性加速度、陀螺仪与磁场来源已随 RC.11 发布；[模拟器验收](./device-sensors#vector-sources)不能证明真机精度或成本。

Android 共享导航可能在过渡前短暂显示目标视图 [#657](https://github.com/rafaelaugustos/jolt/issues/657)，也可能在预测性返回时过早移除遮罩 [#658](https://github.com/rafaelaugustos/jolt/issues/658)。高负载下的加载指示器录像来自模拟器，真机验证仍在 [#679](https://github.com/rafaelaugustos/jolt/issues/679) 跟踪。

## 0.1.0 之后 {#after-0-1-0}

保留 RC.30 的导入方式，固定对应的 npm 包版本，重新构建原生应用并使用相同版本的 Swift 包。npm 包移除了源映射以及 Web 和编译器的 TypeScript 源码，保留公共类型声明和 NativeScript 源码。调试源码时请检出对应标签，启用源映射后重新构建。

[对比项目](https://github.com/rafaelaugustos/jolt/issues/65)与当前支持范围的发布相互独立。范围更大的[功能议题](https://github.com/rafaelaugustos/jolt/issues)不会扩大正式版支持的组合，也不会改变文档所列的平台降级行为和 JavaScript 成本。
