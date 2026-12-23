# 发布状态与限制 {#not-there-yet}

当前版本：0.1.3。它为 npm 和 SwiftUI [新增动效录制和场景编排](./release-history#v0-1-3)，现有 API 没有变化。

## 0.1.0 {#stable-010}

Jolt 0.1.0 是 Web 和 NativeScript 的首个稳定版本。0.1.x 补丁保持公共 API 兼容，并记录弃用信息。不兼容的更改需要提升次版本号并提供迁移指南。SwiftUI、NitroUI 和带有 Beta 标记的入口仍保持各自的成熟度。

[安装](./install) · [版本更新](./release-history#stable-010) · [Web 性能实验室](./performance-lab)

所有[面板入口](./web-native-scrolling#entries)都能在 Web 核心上运行。成组动画共享相同的曲线。移除元素后会释放播放、几何观察和绑定。[编译器](./compile)会复用静态方案，支持与合格动画一起编译即时触觉请求，并可报告动态调用。使用 [inspect](./web-interactions#inspect) 获取即时计数。

## 支持的功能 {#available-in-rc-1}

- [有限 Web 播放](./web-runtime)、[按压](./web-press)和 [Vue DOM 生命周期](./web-vue)，支持可选框架/原生 peer 和安全 SSR 导入。
- [共享元素导航](./shared-navigation)、[共享手势](./shared-gestures)、[返回当前单元格](./return-targets)和[联动相册](./gallery)，支持文档列出的 Frame/ListView/静态图像组合。
- [原生手势组合](./gestures)：平移、双指缩放和旋转，以及支持的垂直 Core ScrollView 手势交接。[拖动约束](./drag)和[照片缩放](./photo-zoom)各有独立的交互约定。
- 使用 Core ListView 或[已挂载的 Core ScrollView 行](./scroll-header#retained-scrollview)的[滚动组合](./scroll-header)，以及驱动原生动画值的[旋转/重力传感器](./device-sensors)。
- [实际尺寸](./size)、[布局变化](./layout)、[动画值](./motion-values)、[可观察的播放进度](./playback)和[时间轴联合控制](./sequences)。
- 通过可选原生插件提供的[外部原生属性](./native-properties)，包括 [SceneKit 光照/材质](./scene-lighting)、[相机视野](./scene-camera)和[环境/着色器输入](./scene-shaders)。
- [重力](./gravity)、[带约束的圆形物理模拟](./physics-attachments)、[矢量绘制与变形](./shapes)、[模糊动画](./blur)和 [Liquid Glass](./glass)，具体平台支持及降级行为见各自文档。

## 当前限制 {#current-limits}

Android 共享导航可能在过渡前短暂显示目标视图 [#657](https://github.com/rafaelaugustos/jolt/issues/657)，也可能在预测性返回时过早移除遮罩 [#658](https://github.com/rafaelaugustos/jolt/issues/658)。高负载下的加载指示器录像来自模拟器，真机验证仍在 [#679](https://github.com/rafaelaugustos/jolt/issues/679) 跟踪。

- 请查看[框架支持范围](./frameworks)和各适配器对快照、坐标空间及硬件访问的限制。浏览器回退方案取决于设备能力。
- `animateSize()` 支持 StackLayout/GridLayout 以及不换行 row/column FlexboxLayout 的直接子元素，也可用于 ScrollView 内。主轴动画子元素要求 `flexGrow=0`、`flexShrink=0`；父布局分配与交叉轴 stretch 仍具有优先权。每帧通过 JavaScript 测量/布局。复用单元格与共享元素仍不在范围内。
- `drag()` 不提供通用的多指手势组合。平移、双指缩放和旋转请使用 [`gestures()`](./gestures)；[照片缩放](./photo-zoom)则提供专用的缩放、平移和关闭控制器。受支持的[滚动交接适配器](./collections-scroll#handoff)涵盖双轴 Core ScrollView、垂直 Core ListView 与线性 CollectionView；其他容器需要各自的适配器与验证。
- 外部属性适配器需要 `@rafaelaugusto/jolt-native`。内置的 SceneKit 相机、光照和材质适配器仅支持 iOS；未内置 Android 3D 渲染器适配器。MapKit 与 MapLibre 的相机单位不同。
- SceneKit 相机视野支持 iOS 上的自动透视投影。正交缩放、自定义投影矩阵和任意镜头控制不属于该适配器的支持范围。
- `seekableTimeline()` 可拖动有限声明式视图/数值场景的进度。回调、触觉、连续跟随器及任意一次性效果不属于该合同；命令式 timeline 保留参与者控制。
- 原生播放的[执行路径](./how-it-works)因 API 而异。原生属性写入不会将渲染器与主线程 JavaScript 隔离。布局、主动订阅、输入和生命周期处理仍有文档所述的 JavaScript 成本。

## 设备验证范围 {#from-rc-to-0-1-0}

[图库](https://github.com/rafaelaugustos/jolt/issues/117)和[滚动](https://github.com/rafaelaugustos/jolt/issues/116)记录列出了测试设备。无障碍测试覆盖了 iPhone 上的 VoiceOver 和 Android 模拟器上的 TalkBack。其他设备的性能可能不同。

- **相册（[#117](https://github.com/rafaelaugustos/jolt/issues/117)）：** 缩放/返回中断、复用或删除的目标、旋转、辅助功能，以及反复导航后不残留覆盖层。
- **滚动组合（[#116](https://github.com/rafaelaugustos/jolt/issues/116)）：** 使用已支持的 Core ListView 适配器验证反向滚动/惯性、延迟发生的布局变化、锚点保持和资源清理。

旋转/重力的初次真机验收见 [#114](https://github.com/rafaelaugustos/jolt/issues/114)及[传感器报告](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md)。加速度、线性加速度、陀螺仪与磁场来源已随 RC.11 发布；[模拟器验收](./device-sensors#vector-sources)不能证明真机精度或成本。

2026 年 11 月 20 日，维护者批准 #385、#415 和 #494 使用模拟器验收。iOS 27 模拟器中的真实 VoiceOver 与 Android API 36 模拟器中的真实 TalkBack 均通过退出遍历及 Core ListView/CollectionView 按键保留焦点的检查（#498/#499）。原生焦点修复已包含在 RC.17 中；已发布的 RC.16 构件保持不变。实体指针验收（#492）仍独立跟踪。CollectionView 更新/排序仅支持单列垂直布局；分区、网格、跨列表移动不在适配器范围内，Web 虚拟化仍由应用负责。这些测试不证明实体设备精度、帧耗时或更低的应用 CPU/PSS。 [报告](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

#385 采用维护者批准的模拟器验收：Chrome 157 接收来自 Android API 36 虚拟系统传感器的可信运动事件，并验证单位、权限、暂停/恢复、后台/前台及销毁。该路径不同于合成 DOM 回放。实体传感器的精度、频率及交付仍未验证。

实体指针配件及 iPhone 静音开关仍待验收。#415 已采用获批的模拟器检查器开销测量；旧手机仍仅提供历史兼容性证据。延迟/PSS（#405、#406）仍是技术债务。这些结果不证明性能优势，也不证明应用 JavaScript 阻塞时仍可播放。

[绑定与图层审计](./motion-values#binding-measurements)包含实体 iPhone 和 Android 上的准备/播放测量、自动输入响应起点，以及重复挂载/卸载的内存保留检查。组合窗口开销较高、近似分配计数器失败、Android 缺少温度状态遥测等限制均保留在证据中。结果为已测场景提供指导，不保证通用容量或实际呈现的帧率。 自 RC.4 起，窗口化合成在原生合成器上播放，不再有边界提交；剩余开销是大批关键帧的同步启动，已在同一审计中测量。

## 从 RC.30 升级 {#after-0-1-0}

保留 RC.30 的导入方式，固定对应的 npm 包版本，重新构建原生应用并使用相同版本的 Swift 包。npm 包移除了源映射以及 Web 和编译器的 TypeScript 源码，保留公共类型声明和 NativeScript 源码。调试源码时请检出对应标签，启用源映射后重新构建。

[对比项目](https://github.com/rafaelaugustos/jolt/issues/65)与当前支持范围的发布相互独立。范围更大的[功能议题](https://github.com/rafaelaugustos/jolt/issues)不会扩大正式版支持的组合，也不会改变文档所列的平台降级行为和 JavaScript 成本。
