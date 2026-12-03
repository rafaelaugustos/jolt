# 原生属性 {#external-native-properties}

请参阅 [环境和着色器输入](./scene-shaders) 了解 beta.17 照明和带类型的 uniform适配器。

对地图坐标、SceneKit 相机、浅色或纯色材质进行动画处理，而无需编写 JavaScript 帧循环。可选的 `@rafaelaugusto/jolt/native` 条目提供属性注册表、编译的原生播放和参考适配器。导入主 JavaScript 条目不会初始化此注册表或加载地图 SDK。

<Clip name="native-map-ios" caption="MapKit 注释和相机在 iOS 模拟器上一起暂停和恢复。原生属性写道；实时播放。" />
<Clip name="native-map-android" caption="Android 模拟器上的 MapLibre 11.8.0 标记和相机。地图SDK是一个demo依赖；原生属性写入，实时播放。" />
<Clip name="native-camera-ios" caption="真实的 SceneKit 摄像机在 iOS 模拟器上改变位置和方向、暂停和继续。该适配器仅限 iOS。" />

请参阅 [SceneKit 灯及材料](./scene-lighting) 了解类型化强度、颜色、透明度、漫反射和发射适配器，包括原生演示和从 JS 帧循环的迁移。

## 可选安装 {#optional-installation}

注册表、地图和相机姿势适配器自 Jolt **0.1.0-beta.13** 起可用。 [SceneKit 灯及材料](./scene-lighting) 需要 **0.1.0-beta.14** 或更新版本。使用匹配的核心和可选的原生运行时版本。

安装 `@rafaelaugusto/jolt-native` 和 Jolt 并重建原生应用程序。 JavaScript 注册表位于 `/native` 条目中；编译的源代码和 MapKit/SceneKit 框架链接仅存在于这个可选插件中。仅包含主包的应用程序不包含这些帮助程序。在没有插件的情况下创建属性会报告显式错误。

```sh
npm install @rafaelaugusto/jolt @rafaelaugusto/jolt-native
```

MapLibre 仍然是一个单独的 Android 应用程序依赖项。该demo使用本地开发插件来pin SDK 11.8.0； `demo` 中的 `npm install` 安装两个本地插件。

## 使用适配器 {#using-an-adapter}

```ts
import { timeline } from '@rafaelaugusto/jolt'
import { mapKitCoordinate, mapKitCamera } from '@rafaelaugusto/jolt/native'

const marker = mapKitCoordinate(annotation) // MKAnnotation with a writable coordinate
const camera = mapKitCamera(mapView) // MKMapView
const scene = timeline([
  {
    at: 0,
    run: () =>
      marker.animate(
        { latitude: 37.78, longitude: -122.415 },
        { duration: 4000, ease: 'linear' },
      ),
  },
  {
    at: 0,
    run: () =>
      camera.animate(
        {
          latitude: 37.78,
          longitude: -122.415,
          altitude: 1300,
          pitch: 45,
          heading: 50,
        },
        { duration: 4000, ease: 'sineInOut' },
      ),
  },
])
scene.pause()
scene.play()
// Before destroying/replacing the native targets:
scene.stop()
marker.dispose()
camera.dispose()
```

每个属性有 `get()`、`set(value)`、`animate(to, transition)`、`bind(value, map)`、`stop()` 和 `dispose()`。 `animate()` 返回 `PlaybackAnimation`，包括暂停、播放、有限进度和完成。同一原生对象和注册属性的包装器共享中断所有权。停止或处置旧包装器不会停止新包装器的工作。处理包装器是最终的，并且必须在其 SDK 目标被销毁之前发生。

```ts
const release = marker.bind(progress, (p) => ({
  latitude: 37.772 + p * 0.008,
  longitude: -122.423 + p * 0.008,
}))
// progress can be a motion value or playbackProgress(animation).
// map runs while sampling a track, not on every native frame.
release()
```

映射必须是纯粹的：不要执行副作用或读取其中更改的应用程序状态。 Jolt 在设置和源更改时对它们进行采样，每秒使用多达 60 个样本（上限为 6000 个统一间隔，加上现有关键帧）。对源的更改会重建其原生绑定。手势事件和合成窗口重建保留了 [动画值执行限制](./motion-values)；这不会将任意 JavaScript 输入转换为原生源。

## 支持的目标和单位 {#supported-targets-and-units}

| 适配器               | 目标                          | 值                                                        | 平台    |
| -------------------- | ----------------------------- | --------------------------------------------------------- | ------- |
| `mapKitCoordinate`   | 可写 `MKAnnotation`           | `{ latitude, longitude }`，度                             | iOS     |
| `mapKitCamera`       | `MKMapView`                   | 坐标，`altitude` 以米为单位，`pitch`/`heading` 以度为单位 | iOS     |
| `mapLibreCoordinate` | MapLibre `Marker`             | `{ latitude, longitude }`，度                             | Android |
| `mapLibreCamera`     | MapLibre `MapLibreMap`        | 坐标，`zoom` 级别，`tilt`/`bearing`（以度为单位）         | Android |
| `sceneKitPose`       | `SCNNode`，包括一个摄像头节点 | `{ position: [x,y,z], orientation: [x,y,z,w] }`           | iOS     |

对于透视相机变焦，请使用 [`sceneKitFieldOfView(camera)`](./scene-camera)：1–179 度的 `SCNCamera` 角度，具有原生播放和动画值绑定。此适配器需要匹配核心/原生版本 **0.1.0-beta.15** 或更高版本以及原生重建。

五个[SceneKit外观适配器](./scene-lighting#properties-and-units)接受`SCNLight`或`SCNMaterial`：`sceneKitLightIntensity`、`sceneKitLightColor`、`sceneKitMaterialTransparency`、`sceneKitMaterialDiffuse`和`sceneKitMaterialEmission`。所有均为 iOS 专用。

核心包保留其NativeScript 8.9+最低；参考演示在 iOS 26 和 Android 16 上使用 NativeScript 9.1 进行检查。MapLibre 是可选的，必须单独添加到应用程序中；演示引脚 `org.maplibre.gl:android-sdk:11.8.0`。这并不是声称支持每个版本或地图插件。 SceneKit 没有 Android 适配器。编译后的 Android 渲染器集成可以实现相同的属性契约。

坐标使用线性纬度和最短经度插值，包括交叉±180°。这是局部路线近似值，而不是测地线或恒定地速。标题采用最短角度。 MapKit 高度和 MapLibre 缩放是不同的单位。 MapKit 俯仰为 0–80°，MapLibre 倾斜为 0–60°，缩放为 0–24； SDK可以进一步约束相机。 MapLibre 将纬度限制在其墨卡托投影限制内。复合坐标和相机状态写在一起。

场景姿势使用单位四元数最短路径插值和采样关键帧之间的原生归一化。位置使用场景单位。适配器在中断时读取 [呈现节点](https://developer.apple.com/documentation/scenekit/scnnode/presentation)，并在禁用隐式操作的情况下写入。从 Jolt 拥有的属性中删除竞争的 SceneKit 约束/操作。 MapKit 使用 [`setCamera(..., animated: false)`](<https://developer.apple.com/documentation/mapkit/mkmapview/setcamera(_:animated:)>)，MapLibre 使用即时相机更新，避免第二个 SDK 缓动曲线。将控制权交还给用户的地图手势或另一个渲染器控制器时停止该属性。

## 注册财产 {#registering-a-property}

```ts
const reveal = registerNativeProperty<number>({
  name: 'acme.chart/reveal',
  units: ['fraction'],
  platforms: ['ios', 'android'],
  encode: (n) => [n],
  decode: (components) => components[0],
  create: (chart) => createCompiledChartSink(chart),
})
const amount = reveal(nativeChart)
amount.animate(1, 'snappy')
```

`createCompiledChartSink` 由插件提供。在 Objective-C/Swift 中实现 `JoltPropertySink` 或在 Java/Kotlin 中实现 `org.rafaelaugusto.jolt.PropertySink`。其原生 `read()`/`write()` 使用与 `units` 匹配的有限数值向量；接收器拥有一个弱目标并报告它是否还活着。以原子方式实现复合写入。包含的标量工厂支持数字 Objective-C 键路径或 float/double JavaBean getter/setter。注册表拒绝重复名称、不支持的平台、无效向量和 JavaScript 生成的接收器实现。准备样品时执行自定义 `validate` 和 `interpolate` 函数。

提供的播放器在原生主/UI 线程上写入。需要不同队列的渲染器必须在其编译的接收器中安全地编组并定义呈现读取的同步方式；它不得每帧调度 JavaScript setter。此 API 不提供隐式 JavaScript 后备。 Native helper源码单独打包在`@rafaelaugusto/jolt-native`中；应用程序 SDK 依赖项仍然是可选的。

空间适配器声明`spatial: true`并在减少的运动下跳转到目的地。通用标量属性保留计时。不支持附加适配器层；在适当的时候绑定 [分层标量动画值](./motion-values#layers-on-a-value)。四元数姿势不获取标量加性语义。

## 验证和清理 {#validation-and-cleanup}

原生演示的 **运行原生检查** 通过补间、弹簧、暂停/查找/恢复、共享值绑定、图层、进度观察、时间线调度、中断和处置在两个平台上运行编译的 `reveal` 自定义视图装置。它检查原生玩家计数并验证原生绑定是否请求 JavaScript 观察帧。单元测试涵盖注册表验证、复合采样、角度和四元数行为。插件作者应该针对自己的接收器和 SDK 运行相同的场景，包括 SDK 销毁和应用程序后台/前台。

使用 `scope.add(property.animate(...))` 和 `scope.use(() => property.bind(...))` 作为所有权。将财产处置在目标的实际破坏边界处。 `subscribe()` 传递的场景回调仍然在 JavaScript 中执行。原生属性写入在 UI 线程上运行，因此主线程 JavaScript 可以延迟它们；参见 [Android性能](./android-performance)。原生播放并不能保证与繁忙的 UI 线程隔离。

编译后的示例位于 `demo/native-fixture` 中，其可重用套件位于 `benchmarks/playback-adapters.ts` 中。当 JavaScript 繁忙时，它还会检查作用域所有权、目标失效、慢动作和采样。

要从 `value.subscribe(n => nativeTarget.setValue(n))` 迁移，请注册已编译的接收器并使用 `property.bind(value, n => n)`。在与之前取消订阅相同的生命周期边界处保留并调用释放函数。

包装器保留目标身份直到 `dispose()`，这也释放其 JavaScript 引用。原生接收器使用弱引用。在销毁SDK对象之前进行Dispose；垃圾收集不能替代显式生命周期所有权。

## 可移植基础（RC.12 工作）

[可移植基础（RC.12 工作）](./portable-foundations): 指针存在状态、属性组、渲染活动、有界绘图与原生 press/shape 修复。

## 实验性桌面动画 {#desktop-motion}

AppKit 入口接受由图层支持的 NSView，Windows 入口接受 XAML UIElement。支持透明度（0–1）和 x/y 平移（macOS 使用点，Windows 使用 DIP）。Core Animation 和 XAML Storyboard 负责逐帧播放。时长单位为毫秒。

使用 @nativescript/macos-node-api 0.5.0-beta.0 加载 AppKit 和 QuartzCore。Windows 示例使用 @nativescript/windows-napi 1.0.0-beta.20、专用 TranslateTransform 和带 XAML Islands 兼容清单的 Node 22。XAML Islands 需要 Windows 10 1903 或更高版本。录像在 Windows Server 2025 上完成。 [Microsoft Learn](https://learn.microsoft.com/zh-cn/windows/uwp/xaml-islands/xaml-islands)

```ts
import { appKitMotion } from '@rafaelaugusto/jolt/appkit'
import { windowsMotion } from '@rafaelaugusto/jolt/windows'

const owner = appKitMotion(nsView)
// Windows: const owner = windowsMotion(xamlElement, Windows)
const move = owner.animate('x', 80, { duration: 350, ease: 'easeOut' })
const completed = await move.finished
```

每个目标创建一个控制器。替换动画从屏幕上的当前值开始。取消会保留该值。正常完成时 finished 返回 true，中断时返回 false。控制器遵循系统的减少动态效果设置；在某次调用中传入 `reducedMotion: true` 会不经播放直接应用其目标值。宿主挂起时调用 `suspend()`，窗口恢复时调用 `resume()`，移除视图或关闭窗口时调用 `dispose()`。

<Clip name="appkit-desktop-motion" caption="macOS AppKit 窗口。按钮移动、更改目标、保持透明度，然后恢复。" />

<Clip name="windows-xaml-motion" caption="Windows Server 2025 原生 XAML 窗口。按钮更改目标，淡出中断后保持当前透明度并恢复。" />

## 缩放、旋转与播放控制

AppKit 和 Windows XAML 支持独立的 `scaleX`、`scaleY`（正比例，1 表示原始大小）和 `rotate`（度）。替换旋转不会影响平移及两个缩放通道。对返回的句柄调用 `pause()` 可保持当前显示值，再用 `resume()` 按剩余时长和原曲线继续。原有 `finished` 在完成或中断时返回。`owner.suspend()` 会保持所有正在播放的通道，`owner.resume()` 让它们继续；用 `pause()` 暂停的句柄在 `resume()` 之后仍保持暂停。

<Clip :autoplay="false" name="desktop-transforms-appkit" caption="macOS · AppKit — 独立变换、暂停与剩余轨迹的播放。" />

<Clip :autoplay="false" name="desktop-transforms-windows" caption="Windows Server 2025 · XAML — 独立变换、暂停与剩余轨迹的播放。" />

## 枢轴 {#desktop-origin}

缩放和旋转围绕视图或元素的中心进行，与其他平台上的 `transformOrigin` 一致。`origin` 选项用于移动枢轴：`'center'`（默认）或点 `{ x, y }`，以宽度和高度的比例表示，从左上角起算，与 NativeScript 的 `originX`、`originY` 使用相同的单位坐标。超出 0–1 的值会把枢轴放在边界之外。

```ts
const owner = appKitMotion(nsView) // origin: 'center'
owner.animate('scaleX', 0.5) // 向中心收窄

// 以左上角为枢轴。也可以传给 appKitMotion() 或 windowsMotion()。
owner.configure({ origin: { x: 0, y: 0 } })
```

更改 origin 不会移动视图；之后的缩放或旋转会围绕新的点进行。

- **AppKit** 移动 layer 的 `anchorPoint`，并按相同距离调整 `position`，使 frame 保持原位。带 layer 的视图在 frame 变化时，AppKit 会把锚点重置到 frame 原点并清除 layer 的 transform，因此控制器监听 `NSViewFrameDidChangeNotification`，恢复锚点和它最后应用的 transform。带缩放时调整视图大小，缩放保持不变并围绕新的中心；正在播放的通道继续播放。控制器会为视图开启 `postsFrameChangedNotifications`。如果有其他操作在 frame 不变的情况下重置了锚点，下一次 `animate()` 会将其恢复。纵向比例会根据父视图是否 flipped 进行换算。
- **Windows** 设置元素的 `RenderTransformOrigin`，它相对于渲染尺寸，无需事件即可跟随尺寸变化。控制器在 `dispose()` 时恢复原值，并且不修改宿主 `CompositeTransform` 的 `CenterX` 和 `CenterY`。

<Clip name="desktop-origin-appkit" caption="macOS 26.6，AppKit 真实窗口：围绕中心点的 scaleX、scale 和 90° 旋转；在已缩放时把视图调整为 300 × 120，缩放保持并围绕新的中心；最后切换到左上角枢轴。Windows 由单元测试和 CI 工作流覆盖，不在此录屏中。" />

AppKit 用例通过 `benchmarks/desktop-motion/appkit-origin.mjs` 在 macOS 26.6 的真实窗口中运行，播放期间每 12 毫秒读取一次 layer 的呈现 frame。位于 (100, 100) 的 200 × 80 视图在 `scaleX` 0.5 之后为 [150, 100, 100, 80]，`scale` 0.5 之后为 [150, 120, 100, 40]，`rotate` 90 之后为 [160, 40, 80, 200]；在缩放 0.5 时调整为 300 × 120 后为 [175, 130, 150, 60]。Windows 的枢轴由使用模拟 XAML 宿主的单元测试，以及 Windows Server 2025 工作流中的 `windows-origin.mjs` 覆盖；未在本地 Windows 主机上运行。在 Web 上，枢轴是元素的 CSS `transform-origin`，其初始值为中心。

## 弹簧、分组与时间 {#desktop-springs}

传入一个对象，即可用同一个句柄和同一个 `finished` 同时驱动多个属性。第二个参数是过渡配置或弹簧名称，与其他平台的 `animate()` 一致。曲线由共享编译器生成，因此为移动端或 Web 编写的配方在这里会得到相同的关键帧。

```ts
const owner = appKitMotion(nsView, { timeScale: 1, reducedMotion: 'user' })

// 显现：opacity 与 y 一起，在延迟之后播放。
const reveal = owner.animate(
  { opacity: 1, y: 0 },
  { duration: 300, delay: 80, ease: [0.2, 0, 0, 1] },
)
await reveal.finished

// 以弹簧释放按压。scale 同时设置 scaleX 和 scaleY。
owner.animate({ scale: 1 }, { duration: 350, bounce: 0.35 })
owner.animate({ x: 240 }, 'bouncy')
```

<Clip name="desktop-springs-appkit" caption="macOS 26.6，AppKit，真实窗口：延迟后的成组显示、具名弹簧、弹簧接管移动中的按钮、scale、owner 的 suspend 与 resume、减弱动态效果切换以及 0.5 倍 time scale。未展示 Windows owner。" />

- **弹簧**：`'smooth'`、`'snappy'`、`'bouncy'`、`{ duration, bounce }` 或 `{ stiffness, damping, mass }`。替换正在播放的通道时，弹簧从当前显示的值和速度开始。
- **补间**：`duration` 以毫秒为单位，`ease` 可为任意[核心缓动](./transitions#tweens)名称或三次贝塞尔元组 `[x1, y1, x2, y2]`。
- **时间**：`delay`，以及 0 到 1,000 的 `repeat`，可搭配 `repeatType` 和 `repeatDelay`。从 RC.21 起，`repeat: Infinity` 可播放原生循环动画。桌面控制器不支持 `type: 'gravity'`。
- **值**：一个数字，或关键帧数组，其中 `null` 表示当前显示的值。`scale` 同时设置两个轴；同一次调用中显式的 `scaleX` 或 `scaleY` 优先。

| 设置                     | 默认值                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| 分组调用且未指定曲线     | `opacity`：300 毫秒 `easeOut` 补间。平移、缩放和旋转：stiffness 170、damping 26、mass 1 的弹簧。关键帧列表：300 毫秒 `easeOut` 补间。 |
| 位置参数调用且未指定曲线 | 240 毫秒 `easeOut` 补间，保持不变。                                                                                                   |
| `delay`、`repeat`        | 0                                                                                                                                     |
| `timeScale`              | 1                                                                                                                                     |
| `reducedMotion`          | `'user'`                                                                                                                              |
| `origin`                 | `'center'`                                                                                                                            |

启用减少动态效果时，平移、缩放和旋转直接跳到终值，透明度保持其时长，与[移动端和 Web](./configure#reduced-motion) 一致。`reducedMotion: 'user'` 跟随系统设置，并在控制器存续期间持续监听：AppKit 监听 workspace 的辅助功能通知，Windows 监听 `UISettings.AnimationsEnabledChanged`，两者还会在每次 `animate()`、`play()` 和 `resume()` 时重新读取该设置。播放期间发生变化时，正在播放的空间通道在终值结束，透明度继续播放。`'always'` 和 `'never'` 会覆盖系统设置。在某次调用中传入 `reducedMotion: true`，会不经播放直接应用该调用的所有值，包括透明度。

自 0.1.0-rc.20 起，不经播放的变化（某次调用中的 `reducedMotion: true` 或 `duration` 为 0）之后，可以在同一轮中紧接着开始动画。动画从刚放置的值开始，因此已显示在屏幕上的视图可以重新放置并移入，无需等待一帧。

```ts
label.stringValue = '2'
owner.animate({ y: -36, opacity: 0 }, { reducedMotion: true })
owner.animate({ y: 0, opacity: 1 }, { duration: 420, ease: 'easeOut' })
```

Core Animation 只有在事务提交后才会在呈现层显示模型的变化。某个属性上没有动画运行时，AppKit 从模型层读取起始值；图层上有 Jolt 动画或宿主动画运行时，则读取呈现层，因此弹簧仍从呈现的值和速度接管。Windows 不需要这一步：它读取 XAML 属性，该属性在赋值后立即持有新值，并把起始值作为第一个关键帧交给 storyboard。

<Clip name="desktop-instant-pose-appkit" caption="macOS 26.6，AppKit，真实窗口：重复五次，数字被放到原位下方并设为透明，文字放到左侧，然后两者在同一轮中移回。未展示 Windows owner。" />

`benchmarks/desktop-motion/appkit-instant.mjs` 在 macOS 26.6 的屏幕外窗口中、frame 变化之后重现了所报告的情况。`animate('x', 40, { reducedMotion: true })` 之后紧接 `animate('x', 0, { duration: 400 })`，生成的关键帧为 40、32.06、24.87……，而不是 0、0。驱动单元测试覆盖了两个入口。`windows-recipes.mjs` 在 Windows Server 2025 工作流中运行同样的两次调用；未在本地 Windows 主机上执行。

`timeScale` 是控制器选项：`0.5` 以一半速度播放通道。`owner.configure({ timeScale, reducedMotion })` 可修改其中任意一项；新的时间尺度只作用于之后创建的通道。移动端的 `configure()` 不与桌面入口共享。

`owner.suspend()` 把每个正在播放的通道保持在当前显示值，`owner.resume()` 播放各自剩余的时间。挂起期间创建的通道会等待 `resume()`。用 `pause()` 暂停的句柄保持暂停。通道被保持期间 `finished` 保持未决。`owner.stop()` 取消所有通道，`owner.stop(['x', 'scale'])` 取消列出的通道，`dispose()` 取消全部通道并移除系统监听。

上述 AppKit 用例通过 `benchmarks/desktop-motion/appkit-recipes.mjs` 在 macOS 26.6 的真实窗口中运行，并在播放期间读取呈现层。播放期间的减少动态效果由 `configure({ reducedMotion: 'always' })` 触发；切换系统设置本身未做自动化。Windows 用例由驱动单元测试覆盖，并通过 `windows-recipes.mjs` 在 Windows Server 2025 工作流中运行；未在本地 Windows 主机上执行。数值、手势、布局和 presence 不属于桌面入口。

## SwiftUI {#swiftui-atlas}

通过 `JoltMapCamera` 驱动 SwiftUI Map。经纬度、航向和俯仰使用度，距离使用米。`JoltMap` 回报实际显示的摄像机姿势，并接受驱动标记的运动值。新飞行从当前显示的姿势开始。现有 SceneKit 场景可用 `JoltSceneBinding` 借用节点、摄像机、光源和材质。位置使用场景单位，欧拉角为弧度，视野为度，粗糙度介于零和一之间。将绑定及其输入值保存在作用域内。Apple 已弃用 SceneKit，并建议新项目使用 RealityKit。此适配器用于已有 SCNNode 的项目。Web 渲染器可通过作用域属性和属性组提供相应数值通道。[Apple 文档](https://developer.apple.com/documentation/scenekit)。

```swift
let camera = try scope.retain(JoltMapCamera(initialPose))
try camera.fly(to: destination)
let binding = try scope.retain(JoltSceneBinding(node: node, camera: lens, light: light,
    material: material, values: [.yaw: angle, .intensity: intensity, .roughness: roughness]))
```

<Clip name="swiftui-atlas-ios" :autoplay="false" caption="iOS 模拟器 · 触摸. 中断 MapKit 飞行、移动标记，以及摄像机与光照变化下的 SceneKit 物体。" />

<Clip name="swiftui-atlas-macos" :autoplay="false" caption="macOS · 鼠标. 中断 MapKit 飞行、移动标记，以及摄像机与光照变化下的 SceneKit 物体。" />

## RC.21 的桌面区域 {#desktop-regions}

AppKit 和 Windows 入口可以组合现有控件的动画所有者。交错间隔和序列起始时间均以毫秒计。组合句柄提供 `suspend()`、`resume()`、`stop()` 和 `finished`。宿主移除控件时应释放对应的所有者。

```ts
const arrival = stagger(cards, { opacity: [0, 1], y: [12, 0] }, { stagger: 60 })
const source = scrollSource(scrollView)
const enter = viewportEnter(source, cards, { opacity: [0, 1] }, { amount: 0.5 })
const unlink = scrollLinked(source, title, { opacity: [1, 0] }, { range: [0, 160] })
const unfollow = pointerFollow(pointerSource(panel), artwork, { x: 12, y: 8 })
```

更改子视图之前捕获布局；原生布局完成后重新测量。退出的视图保持挂载，直至 `onExit`。再次捕获时使用当前呈现的位移。同一父视图内的子视图在 AppKit 中使用 `layoutFrame(view)`，在 Windows 中使用 `layoutFrame(element, Windows)`。

将 NSScrollView 或 ScrollViewer 传给 `scrollSource`。滚动距离和边距在 macOS 上使用点，Windows 上使用 DIP。滚动事件或 `refresh()` 会重新判断可见性。每个子视图单独应用可见比例（`amount`）和边距。`once: false` 允许离开后再次进入时重播。只有同次进入的子视图共享交错延迟。滚动绑定由事件驱动，空闲时无需逐帧运行。

开启减少动态效果时，无限循环停在首个关键帧。隐藏窗口或暂停所有者会暂停循环。指针跟随器向指针移动，离开后返回静止位置。移除区域时调用相应的清理函数。

<Clip name="desktop-region-appkit" caption="macOS 26.6.2，AppKit。列表项依次进入、重排、滚动、浮动，并跟随脚本移动的鼠标。Windows 另有 XAML 验收测试。" />

<Clip name="desktop-region-windows" caption="Windows Server 2025，XAML Islands。CI 滚动列表、调整行顺序、暂停原生循环，随后向蓝色区域发送合成笔输入。" />

## AppKit 数值、显示状态与输入 {#appkit-values-presence}

一个动态值可以驱动多个属性。绑定会中断该属性上已有的动画，新动画会解除该属性的绑定。`springValue` 跟随变化的源并保持速度连续，`to(input, output)` 映射数值范围。传入视图可跟随其窗口状态。弹簧和有界衰减在运动期间共享 macOS 14 及以上版本的显示链接。开启减少动态效果时，数值直接到达目标。移除视图时需要释放数值与跟随器。

```ts
const source = motionValue(0, { view })
const follower = springValue(source, { view, duration: 420, bounce: 0.2 })
const off = bind(owner, { x: follower, opacity: follower.to([0, 100], [0.5, 1]) })
source.set(100)
const coast = source.decay(260, { bounds: [0, 160] })
```

使用 `presence(owner, { enter, exit, onRemove })` 显示或隐藏视图。在退出期间显示视图会取消待执行的移除操作。可以把内置预设或 `createPreset` 返回的配方传给 `owner.animate`。不支持的属性在播放前会报错。

<Clip name="appkit-values-presence" caption="macOS 26.6.2，AppKit。脚本改变源数值，驱动弹簧跟随器及有界衰减。详情按钮在退出途中重新出现，下一次退出结束后隐藏。" />

使用 `interactionSurface(owner, { pressed, hover })` 设置 NSControl 的按下与悬停状态，移除视图时调用 `dispose()`。`press(owner, values)` 返回清理函数。开启减少动态效果时，控件保留原生操作并跳过缩放。

<Clip name="appkit-press-hover" caption="macOS 26.6.2, NSButton. 鼠标和空格键可触发按钮操作。禁用后按钮不再响应，移除按钮会清除悬停反馈。" />

### 触控板手势和触觉反馈 {#appkit-trackpad}

在视图上使用 `drag(owner, { axis, bounds, snap })`、`pinch(owner, [minScale, maxScale])` 和 `rotate(owner)`。位移以点为单位，旋转以度为单位。每个调用都会返回清理函数。在压力事件中调用 `haptic('medium', { view, event })` 可请求触觉反馈并读取请求状态。

<Clip name="appkit-trackpad-gestures" caption="macOS 26.6.2，使用实体 Force Touch 触控板进行捏合和旋转。应用收到压力事件并请求触觉反馈，参与者在 Mac 上确认了测试。视频无法记录触感。" />

<Clip name="appkit-drag" caption="macOS 26.6.2, AppKit. 脚本鼠标将卡片拖到两侧边界。释放时卡片吸附到停靠点，子按钮仍收到点击。" />

### 文字、加载和图层效果 {#appkit-surfaces}

`animateText(field, { by: 'word' })` 以富文本片段为单位播放入场动画。用 `pause()`、`play()` 和 `replay()` 控制播放。`rollTo(field, value)` 使用等宽数字。`gradientText(field, { colors })` 可在字形上播放扫光。支持 ARGB 数值和 CSS 十六进制颜色。图层还支持圆角、边框、阴影、颜色和以度为单位的透视旋转。

<Clip name="appkit-type-and-style" caption="macOS 26.6.2, AppKit. 逐词和逐字入场，中断滚动数字，字形扫光。卡片中途暂停，窗口从浅色切换为深色。" />

`shimmer(view)`、`loader(view, { style })`、`particles(view)` 和 `confetti(view)` 返回清理函数，可分别控制手动暂停和生命周期挂起。`reveal` 和 `conceal` 使用圆形蒙版。效果跟随窗口可见性及减少动态效果设置。

<Clip name="appkit-loading" caption="macOS 26.6.2, AppKit. 占位扫光、圆点、条形和圆环加载指示，减少动态效果下的静态指示，圆形蒙版、粒子和彩纸。" />

`gradient` 动画控制颜色和角度，`blur` 接收以点为单位的半径。`shape` 绘制 SVG 路径并插值兼容的命令。`imageEffect` 在已加载的 NSImageView 上提供波纹、扭曲和溶解，溶解需要第二张已加载图像。`liquid` 对当前图像执行液态变形。调用 `dispose()` 恢复表面。

<Clip name="appkit-surfaces" caption="macOS 26.6.2, AppKit. 渐变旋转、模糊半径、描边绘制和曲线变形，随后在已加载图像上运行 Core Image 滤镜。脚本驱动。" />

### MapKit 和 SceneKit {#appkit-map-scene}

使用 `propertyGroup({ camera, pose })` 可在应用更改之前验证两个属性。调用 `set` 或 `animate` 时需传入所有命名成员。

`mapKitCamera(map)` 使用经纬度、以米为单位的海拔、俯仰角和航向。`sceneKitPose(node, scnView)` 控制位置和四元数姿态。目标没有窗口时传入所属 NSView。移除目标时释放属性。Apple 为现有应用维护 SceneKit。 [WWDC25](https://developer.apple.com/videos/play/wwdc2025/288/)

<Clip name="appkit-map-scene" caption="macOS 26.6.2, AppKit. 地图拉近至旧金山，同时 SceneKit 方块改变姿态、材质和镜头构图。真实窗口中的脚本动画。" />

### 交互、时间和窗口生命周期 {#appkit-window-interactions}

在已创建的行上安装 `reorder(owner, { key, rows, onCommit, scrollView })`。由 `rows()` 返回现有顺序，并在 `onCommit` 中更新模型一次。行提供上移和下移辅助功能操作。`dropZones(owner, { targets, onDrop })` 比较同一窗口中的视图，被拒绝的项目会弹回原位。键盘操作可使用 `request(id)`。

<Clip name="appkit-lists" caption="macOS 26.6.2, AppKit. 脚本鼠标拖动行，分别测试拒绝和接受放置，并调用上移命令。" />

`seekableTimeline(steps, { paused: true })` 接受有限步骤。将 `progress` 设为 0 到 1 后调用 `play()`。`withTimelineCues` 同步副作用。`animateSize` 更改实际视图尺寸。`sharedElement(source, destination)` 用同一窗口内的快照实现 `present()` 和 `dismiss()`。 调用 `seek(ms)` 可跳转到指定毫秒数。订阅 `progressValue` 可跟踪播放和跳转时的进度。

<Clip name="appkit-timeline-layout" caption="macOS 26.6.2, AppKit. 两个轨道一起跳转，提示点标记第二个项目。视图尺寸扩大，共享元素中途折返，命名状态暂停并恢复。" />

将模型变更传给 `tableChanges` 或 `collectionChanges`，使原生批量更新与数据源保持一致。应用负责配置复用单元及其动画资源。

<Clip name="appkit-table-collection" caption="macOS 26.6.2, AppKit. 脚本在原生表格和集合中插入、移动和删除项目。" />

`scrollHeader` 以点读取滚动位置。几何改变时调用 `remeasure`。`bottomSheet` 与内部滚动视图共享手势，停靠位置支持点、百分比或内容高度。`interactiveNavigation` 使用带阶段的水平滚动事件，在过渡完成后提交历史记录。 调用 `scrollToTop()` 可展开标题栏。将目标视图的控制器作为 `incoming` 传给 `interactiveNavigation`，让两个视图一起过渡。

<Clip name="appkit-containers" caption="macOS 26.6.2, AppKit. 脚本发送滚动和拖动事件，折叠标题、改变面板位置并使用 Escape 关闭。导航手势先取消再完成。" />

当窗口最小化、被遮挡或应用隐藏时，独立的 AppKit 控制器会暂停有限时长和循环的动画。恢复可见性时仍会保留手动暂停。

`motionScope(view).own(resource)` 管理窗口活动及资源清理。`configure({ timeScale, reducedMotion })` 配置 AppKit 默认值，`motionBehaviors` 管理独占的命名行为。过渡可传入 `haptic: 'light'` 请求到达反馈。需要支持压力的接触、活动窗口和启用动态效果。light、medium 和 heavy 分别对应 generic、alignment 和 level change。

<Clip name="appkit-window-activity" caption="macOS 26.6.2, AppKit. 脚本最小化并恢复窗口。窗口离屏时录制画面变黑。上方按钮自动恢复，下方按钮保持手动暂停，直到调用 play。" />

## 视图移出窗口时的无限循环 {#desktop-detachment}

RC.21 已在 AppKit 和 XAML 上支持 `repeat: Infinity`。RC.22 的这项改动使视图从仍然可见的窗口移除时也能暂停原生动画。重新插入后会从当前一轮继续，手动暂停状态会保留。在暂停时取消会让 `finished` 返回 false。减少动态效果会让循环归位并释放原生播放。

<Clip name="desktop-repeat-appkit" :autoplay="false" caption="macOS · AppKit. 一行重复播放、暂停，在弹簧动画中移出窗口后重新插入，随后取消已暂停的句柄。" />

<Clip name="desktop-repeat-windows" :autoplay="false" caption="Windows · XAML. 一行重复播放、暂停，在弹簧动画中移出窗口后重新插入，随后取消已暂停的句柄。" />
