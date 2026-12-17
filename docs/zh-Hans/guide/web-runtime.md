# Web 有限动画运行时

RC.15（测试版）：新增功能和平台限制请见[组合值、原生滚动、退场与按键列表](./values-scroll-lists)。

Web 对应 API：[粒子、表面与图像](./web-surfaces)。自 RC.10 起可用。

**自 RC.10 起提供 Web 支持：**这些效果也可通过 [`/web`](./web-effects) 的运行时和作用域方法使用，已包含在 RC.10 中。

自 RC.9 起可用：[手势、图片缩放、协调滚动、刷新与排序](./web-gestures)。

自 RC.8 起： [Vue/Nuxt 挂载、身份列表入场与 LTR/RTL 横向滚动](./web-collections)。

**RC.7 同时提供：**[作用域、指针/视口与 Vue 持续配置](./web-lifecycle)，以及[浮层几何、共享元素、完整示例与诊断](./web-interactions)。Mavis 集成另行推进。

**自 RC.7 起：**[颜色、边框、连续绘制、真实尺寸、FLIP 与可定位场景](./web-visual)扩展此运行时。完整对等由 [#236](https://github.com/rafaelaugustos/jolt/issues/236) 跟踪。

自 **0.1.0-rc.5** 起，`@rafaelaugusto/jolt/web` 入口使用 Jolt 的可移植编译器和 WAAPI 直接操作 HTML 元素，不依赖 Vue、React 或 NativeScript。参见[安装](./install#experimental-web-candidate)。Mavis 已完成初始 press/reveal 迁移及共享应用示例；新的 Web 功能仍在 [Mavis](https://github.com/getcortexlabs/mavis-ui/issues/191) 中逐步集成。

RC.6 包含[Web 连续动画](./web-dynamic)：数值、跟随弹簧及拖动/吸附，以及[数值映射、几何刷新和垂直滚动](./web-support)。

指针和键盘输入现由 [Web 按压反馈](./web-press)提供；以下录制仍作为有限运行时参考。

<Clip name="web-runtime-chromium" :width="720" caption="macOS arm64 上的 Chromium 156，真实浏览器播放与点击，保持原速：位移与透明度、局部中断、应用缩放与按压贡献、反向重复、暂停、seek、恢复和减少动态效果。按钮用于验证贡献组合；完整的指针/键盘按压识别属于 #283。" />

## 支持的动画 {#supported-motion}

`x`、`y` 使用 CSS 像素，`rotate` 使用度，`scaleX`/`scaleY` 使用倍率，`opacity` 限制在 0–1。`scale` 展开为两个轴；显式轴设置优先。核心还能为 `color`、`backgroundColor`、边框颜色与宽度以及圆角半径制作动画。固定目标弹簧、tween、带 `times` 和分段 `ease` 的关键帧、内置/自定义 preset、逐属性过渡、delay、stagger 和重复都在核心上播放，依据的是每次调用的可移植运动描述。原生数值配方可共享，而无需导入原生运行时。

每个运行时属于一个 document。配置、preset、所有权 token、效果和清理资源均属于该上下文。两个上下文不能同时控制同一元素。Web 入口可以在没有 DOM 时导入；创建运行时需要支持 WAAPI 的活动 document。没有全局 driver 注册。

```ts
// 已发布的 Web 入口。
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'

const motion = createWebRuntime(document)
// 图层运行在完整引擎上。
fullEngine(motion)
motion.set(card, { scale: 1.1 })
const move = motion.animate(card, { x: 240, opacity: 1 }, 'snappy')
motion.animate(card, { scale: 0.96 }, { layer: 'press', duration: 120 })
// 视觉缩放为 1.056。只释放 press 会保留应用的缩放值。
motion.animate(card, { scale: 1 }, { layer: 'press', duration: 120 })
move.pause()
move.progress = 0.5
move.play()
const completed = await move.finished
motion.release(card)
motion.dispose()
```

## 核心与功能入口 {#feature-entries}

`createWebRuntime()` 返回核心：`animate`、`set`、`stop`、`scope`、`configure`、`definePreset`、`release`、`dispose`、`refresh`、`observeGeometry`、`reducedMotion` 和 `onReducedMotion`。同一入口还导出 `sequence(motion, steps)`。核心把每次调用转换为可移植的运动描述，并用 WAAPI 和 `linear()` 缓动播放，没有帧循环。一次 `animate()` 调用打包后为 10.8 KiB gzip，完整引擎为 30.8 KiB，而运行时包含全部功能时为 134 KiB。其他功能都是各自入口中的函数（见 [API 参考](./api#entries)），第一个参数是运行时或作用域。每个函数也位于独立的模块中，因此在代码分割的应用里，只调用 `scrollLinked` 的页面不会加载 `drag` 或其他手势函数，即使另一个页面用到了它们。作用域仍然拥有它创建的资源。

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { press } from '@rafaelaugusto/jolt/web/press'
import { bind, motionValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
motion.animate(card, { opacity: [0, 1], y: [12, 0] }, 'smooth')
press(motion, button, { scale: 0.96 })
motion.scope((scope) => {
  const x = motionValue(scope, 0)
  bind(scope, card, { x })
})
```

按压反馈、运动值、绑定和滚动联动也在核心上运行：`press`、`motionValue`、`springValue`、`bind`、`scrollValue`、`scrollLinked` 以及对运动值调用 `animate()` 都不会引入完整引擎。绑定通过同一个播放器写入；浏览器支持 CSS 滚动时间线时，滚动联动绑定会在其上播放。`benchmarks/size/fixtures` 中的示例以 KiB 为单位比较 gzip 压缩后的生产 JavaScript，包含运行时。使用 `npm run size:check` 测量本地版本。

| 用法                                             | Fixture                |    0.1.0 |    RC.30 |
| ------------------------------------------------ | ---------------------- | -------: | -------: |
| 一次 `animate()` 调用                            | `web-animate`          | 10.8 KiB | 10.1 KiB |
| `press(motion, button, { scale: 0.96 })`         | `web-press`            | 13.8 KiB | 13.3 KiB |
| `motionValue`、`springValue` 和 `bind`           | `web-values`           | 20.6 KiB | 20.4 KiB |
| 一个 `scrollLinked` 进度条                       | `web-scroll`           | 19.5 KiB | 18.8 KiB |
| 代码分割页面中的一个 `scrollLinked` 进度条       | `scroll-linked` chunk  | 25.6 KiB | 25.0 KiB |
| 通过 `usePress`/`useMotion` 使用按压、数值和滚动 | `web-react-features`   | 29.0 KiB | 28.5 KiB |
| 通过 `useWebMotion().use()` 使用相同功能         | `web-vue-features`     | 29.5 KiB | 28.9 KiB |
| 通过 Svelte action 使用相同功能                  | `web-svelte-features`  | 28.9 KiB | 28.4 KiB |
| 通过 Solid 指令使用相同功能                      | `web-solid-features`   | 29.0 KiB | 28.5 KiB |
| 通过 `joltPress` 和 `joltMotion` 使用相同功能    | `web-angular-features` | 31.2 KiB | 30.7 KiB |

单个动态动画比 RC.30 多用 643 个 gzip 字节。核心现在会监听元素移除，清理时保留外部内联样式，并在加载引擎时保留部分取消状态。符合条件的静态调用可使用[编译器](./compile)。

### 完整引擎 {#full-engine}

具名导入的 `gestures` 和 `haptic` 现在与 `press`、运动值和滚动联动一起在核心上运行。`drag`、`timeline`、`scrollHeader`、`playbackProgress` 和布局仍会加载完整引擎。 正在运动的元素从当前值继续：弹簧保留速度，tween 在剩余时间内缓出，循环开始新的周期，待执行的延迟保留剩余部分。句柄、preset、作用域和几何观察都会迁移，因此为核心编写的代码无需修改。按压反馈、绑定和滚动链接会随其元素迁移到引擎。运动值会继续在核心上播放，直到引擎通过 `fullEngine()` 或某个自行驱动数值动画的功能安装数值播放，随后带着原有速度在引擎上继续。

引擎还能播放核心不包含的内容：元素上的[图层](./layers)、运动路径与路径变形、重力、阴影、椭圆圆角半径、`repeatDelay` 和触觉反馈，以及运动值上的重力、`repeatDelay`、`easeTrack`、`acceleration` 和 `restitution`。在核心上使用这些选项会抛出提及 `fullEngine()` 的错误，在 `press()`、数值或滚动链接之后也是如此，因为它们不会引入引擎。没有其他入口引入引擎时，可以自行引入：

```ts
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'

fullEngine(motion)
motion.animate(card, { scale: 0.96 }, { layer: 'press', duration: 120 })
```

使用需要引擎的入口的页面会同时包含两者：核心在引擎之上增加约 7 KB gzip。`fullEngine()` 还会安装数值播放，因此 `@rafaelaugusto/jolt/web/engine` 打包后为 33.1 KB，此前为 31.6 KB。

### 升级 {#upgrading}

把每个方法调用改为对应函数：`motion.reorder(list, options)` 改为 `reorder(motion, list, options)`，`scope.drag(card)` 改为 `drag(scope, card)`。框架适配器保留 `animate`、`press` 及其指令。Vue 的 `useWebMotion()` 助手去掉了 `press`、`animateSize` 和 `animateLayout`；改为把 `motion.scope()` 传给这些函数：`press(motion.scope(), el, { scale: 0.96 })`。

`motion.sequence(steps)` 改为来自 `@rafaelaugusto/jolt/web` 的 `sequence(motion, steps)`，`motion.timeline(steps)` 改为来自 `@rafaelaugusto/jolt/web/timeline` 的 `timeline(motion, steps)`；作用域同样作为第一个参数传入。使用图层、运动路径、重力、阴影或 `repeatDelay` 的调用需要先调用 `fullEngine(motion)`，除非某个需要引擎的入口已经引入了引擎。`press()`、数值和滚动链接不再引入引擎：依赖它们来使用图层或路径的页面需要调用 `fullEngine(motion)`。

当打包工具把 `process.env.NODE_ENV` 定义为 `"production"` 时，生产构建还会去掉校验消息，只抛出简短的[错误代码](./errors)。

## 控制、组合与清理 {#controls-and-cleanup}

每次调用拥有自己的逻辑通道和一个源时钟。位移/旋转贡献相加，缩放/透明度贡献相乘。每个表面由一个组合后的视觉效果播放。替换 `x` 会保留其他通道和私有贡献。旧 handle 即使之后 seek 或完成，也不能重新取得已替换的通道。准备失败或超出关键帧预算时，原有播放保持不变。

`progress` 覆盖整个有限时间线，包括延迟和重复。暂停时 seek 到 `1` 仍保持暂停，也能向后 seek；恢复播放后才完成。`stop()` 保留当前采样值并使 `finished` 返回 `false`。自然完成保留终值并返回 `true`；局部替换使旧调用在其剩余通道结束后返回 `false`。终止的 handle 不会重新启动。完成时会移除效果和源时钟；终值保留到 `release()` 恢复原始内联样式。释放时保留外部修改过的内联样式。

核心和引擎都会监听 DOM 移除，包括 shadow root 内的目标。移除的元素无需等到下一次调用就会释放。框架 adapter 仍应在生命周期结束时释放表面。`dispose()` 还会移除 observer、偏好监听器和待执行帧。在引擎上，document 时间线未解析时保留姿态直到激活，`ready` 在激活或释放时完成；在核心上，`ready` 已经完成。正常的有限播放没有库自身的逐帧循环，也不逐帧通过 JavaScript 写入样式。

## 时间与减少动态效果 {#timing-and-reduced-motion}

中断会将已解析的源起始时间投影到命令发生时的 document performance 时钟，并使用同一时间戳锚定组合和新播放。位置、速度来自源模型；暂停或待激活运动传递零速度。这避免了在长任务期间使用过时的渲染 tick。浏览器呈现和数值曲线精度分别验证，包括在 WebKit 中繁忙 JavaScript 任务之后以 2,000 px/s 中断的测试。

`reducedMotion: 'user'` 实时跟随浏览器偏好。启用时，活动 transform 通道到达终值，透明度继续播放。关闭后允许未来运动，不重播已结束通道。`'always'`、`'never'` 按上下文覆盖偏好。`timeScale` 只影响未来 track。循环/反向重复支持 0–1,000 次重复，`animate()` 还接受 `repeat: Infinity`（见[无限重复](#endless-repeats)）。每条 track/组合表面的默认准备预算为 6,001 个关键帧，可配置为 2–60,001；超过预算将拒绝整个事务。该预算适用于引擎；核心每个 effect 最多采样 600 个关键帧。

## 无限重复 {#endless-repeats}

`runtime.animate()` 和 scope 的 `animate()` 接受 `repeat: Infinity`，并可搭配 `repeatType`；`repeatDelay` 需要[完整引擎](#full-engine)。自定义 preset 和数值 `motionValue()` 同样支持。

```ts
const pulse = motion.animate(
  badge,
  { scale: [1, 1.12], opacity: [1, 0.7] },
  { duration: 800, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
)
pulse.pause() // 保持当前相位
pulse.play() // 从该相位继续
pulse.stop() // 结束循环；finished 以 false 结束
```

<Clip name="web-endless-repeat-chromium" caption="macOS 上的 Chromium，真实浏览器播放：反向往复的脉冲、反向往复的浮动和循环的跑马灯。Pause 停住所有循环，Play 从停住的相位继续，Stop 恢复原始样式。" />

循环会一直播放，直到调用 `stop()`、其他动画接管其通道、调用 `release()` 或运行时被销毁。这些操作都不会留下循环的 effect、定时器或内联样式：`stop()` 与其他播放一样保持当前采样值，`release()` 恢复原始内联样式。与原生一致，`duration` 为 `Infinity`，读取或设置 `progress` 会抛出 `RangeError`，循环运行期间 `finished` 保持未决。

循环由浏览器播放。在核心上，各通道时序相同的循环会成为一个无限迭代的 effect；其他循环按两秒窗口采样，每个窗口结束时续期。引擎在时钟之前准备若干完整周期（最多 30 秒或约 256 个关键帧，且不少于两个周期），并在用完之前通过一个定时器续期。两种方式都没有帧循环，也没有逐帧样式写入。在引擎上，这些周期计入准备关键帧预算，容纳不下两个周期的循环会被拒绝；文档隐藏时 effect 停在当时的姿态，且不调度定时器。文档恢复可见后，循环从其时钟在此期间到达的相位继续。被挂起的 scope 会把循环保持在当前相位，直到调用 `resume()`。

启用减少动态效果时，transform 停在第一个关键帧，`finished` 以 `true` 结束。透明度继续循环，与原生一致。在循环播放期间开启该偏好，会以同样方式让其 transform 通道静止。

`sequence()`、`timeline()`、`press()` 和 `viewportEnter()` 仍为有限播放，并拒绝 `repeat: Infinity`。浏览器测试套件在 macOS 上的 Chromium、Firefox 和 WebKit 中覆盖 transform、透明度、一种颜色和一个数值。它不测量长时间播放下的耗电或合成器行为。

## 表面策略与限制 {#surface-policy-and-limits}

运行时控制已挂载、可变换的 HTML 盒子的 `transform` 和 `opacity`。顺序为 `静态 2D 基线 × translate × rotate × scale`，保留原始 `transform-origin`。不支持独立 CSS transform 属性、3D 基线、已有动画/过渡或带 `!important` 的内联运动样式。外部修改 CSS 前须释放并重建；不监控任意样式表/CSS 变量变化。如果外部代码控制外层元素样式，可使用专用内层运动表面。

支持的尺寸与二维枢轴变化可通过[RC.6 几何 API](./web-support#geometry)保留 ownership；其他外部样式变化仍需释放并重建。

本指南介绍有限播放与无限重复。数值、弹簧与 drag/snap 见[连续运动](./web-dynamic)，映射、几何刷新和垂直滚动见 [Web 支持](./web-support)。Pan/pinch/旋转、图片缩放、滚动协调、折叠头部/刷新与交互排序见 [Web 手势与滚动](./web-gestures)。原生专有属性和其他框架 adapter 不属于本指南范围。尚未建立稳定的可移植引用 API，也未完成 Mavis 集成。仅使用 WAAPI 并不能证明合成器加速或保证 FPS。

## 原生参考与验证 {#native-reference-and-validation}

原生播放行为保持不变。以下经过审查的英语原生录像展示组合行为，并非 Web fixture 或共享 Mavis 页面在原生端运行的演示。

<Clip name="layers-ios" caption="iOS 模拟器，现有原生 Layers 演示：运动与反馈层共存。保留的原生参考录像，不是真机录像，也不是新的 Web 运行时。" />

<Clip name="layers-android" caption="Android 模拟器，现有原生 Layers 演示：运动与反馈层共存。保留的原生参考录像，不是真机录像，也不是新的 Web 运行时。" />

使用 Node 22，安装依赖和 Playwright 的 Chromium/Firefox/WebKit 后，运行 `npm run web:runtime:typecheck`、`npm run web:runtime:test` 和 `npm run web:runtime`。在 `http://127.0.0.1:4282` 打开 fixture；运行测试前停止服务器。[证据报告](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/web-runtime.md)说明时钟测试、共享原生基准、回滚、清理及录像命令。

可选 [Vue DOM 适配器](./web-vue) 现已提供声明式 ref 和进出场生命周期。
