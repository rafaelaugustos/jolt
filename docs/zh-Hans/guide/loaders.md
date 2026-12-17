# 加载指示器 {#loaders}

**自 RC.10 起提供 Web 支持：**这些效果也可通过 [`/web`](./web-effects) 的运行时和作用域方法使用，已包含在 RC.10 中。

将加载指示器添加到空视图：

<Clip name="loaders" caption="点、条和环。" />

```ts
import { loader } from '@rafaelaugusto/jolt'

const stopLoading = loader(slot, {
  style: 'dots',
  color: '#71717a',
  size: 48,
  duration: 1200,
})

stopLoading() // when the content is ready
```

指示器保持在目标中心。它使用带有一个动画源层的 `CAReplicatorLayer`：三个脉冲点、五个均衡器条或环周围的十二个淡入淡出点。 Core Animation 播放循环，无需每帧 JavaScript 回调或附加 NativeScript 视图。在 Android 上，覆盖层中的单个 drawable 使用相同的几何形状，无需额外视图或逐帧 JavaScript 回调。

## 选项 {#options}

| 选项       | 默认        | 含义                                            |
| ---------- | ----------- | ----------------------------------------------- |
| `style`    | `'dots'`    | `'dots'`、`'bars'` 或 `'ring'`。                |
| `color`    | `'#71717a'` | NativeScript 颜色字符串。                       |
| `size`     | `48`        | DIPs 中的最大宽度和高度。缩小以适应目标的边界。 |
| `duration` | `1200`      | 每个周期毫秒。                                  |

大小和持续时间必须是正有限数。在替换现有加载程序之前抛出无效选项。指示器跟随布局更改而无需重新启动其动画。

目标需要非零的宽度和高度；加载器没有给它一个内在的大小。它添加了一个层，而无需更改现有内容、掩码、转换或命中测试。空的 `GridLayout` 可以作为一个合适的插槽。现有的剪裁仍然适用。

```vue
<GridLayout ref="slot" width="80" height="64" accessibilityLabel="Loading results" />
```

在应用程序中设置可访问标签或提供附近的加载状态。装饰层不会创建辅助功能元素，并且 Jolt 使目标的辅助功能设置保持不变。

## 清理和生命周期 {#cleanup-and-lifecycle}

`loader()` 接受一个视图或持有一个的引用并返回一个幂等清理函数。在同一目标上启动另一个加载程序会替换前一个加载程序。较旧的清理功能无法删除其替代功能。使用返回的函数来停止加载程序； `stop(view)` 控制 `animate()` 轨道。

加载之前进行的调用等待窗口和非零布局。卸载（包括应用程序进入后台时）会删除原生图层和“减少运动”观察器。加载会重新创建指标。零大小的目标会暂时将其删除，直到返回可用的布局。

显式清理也会删除侦听器并防止任何重新启动。保留该函数并在拥有的组件被释放时调用它。

## 暂停与继续 {#pause-and-resume}

返回的清理函数同时也是一个句柄：

```ts
const busy = loader(indicator, { style: 'dots' })
busy.pause()
busy.play()
busy()
```

`pause()` 让指示器停在当前帧，`play()` 继续播放而不会重新开始循环。`suspend()` 和 `resume()` 是给所有者（例如被缓存的页面）使用的同一种保持，只有两者都没有保持时指示器才会运行。`paused`、`suspended` 和 `disposed` 用于读取状态。在目标加载之前请求的保持会在指示器创建时生效。

用 `scope.add(loader(view))` 交给作用域，即可在作用域挂起期间暂停，并在销毁时移除。iOS 冻结复制层的时钟，Android 使用可调节进度的动画保持当前姿态。

## Reduce Motion and platforms {#reduce-motion-and-platforms}

启用“减少运动”后，点、条或环仍然可见，但没有动画。加载器在加载时响应首选项更改，如果设置被禁用，则恢复运动。

**自 0.1.0-rc.19 起提供。** 应用使用此版本的原生代码重新构建后，Android 以相同的选项和默认值绘制点、条和环；没有这部分代码时，`loader()` 返回一个已经处于 `disposed` 状态的无效句柄。指示器绘制在目标的 overlay 中、位于子视图之上，目标保留其背景 drawable、前景、图层类型以及任何 `RenderEffect`。目标未被绘制时（隐藏、分离或所在 activity 已停止），animator 会停止。动画时长缩放为零（移除动画）等同于“减少动态效果”，加载指示运行期间开启也同样生效。

<Clip name="loaders-android" caption="Android 16（API 36）模拟器：点、条和环使用请求的颜色，缩小到 28 DIP 的槽位后恢复，然后停止并重新开始。通过 ADB 的真实点击，原速播放；不是真机证据。" />

## JavaScript 忙碌时 {#busy-thread}

重新构建应用后，Android API 25 及以上的硬件加速视图会为默认的 1200 ms 周期使用 `AnimatedVectorDrawable`。颜色和大小仍由选项决定。其他时长、API 24、软件渲染或缺少资源时使用界面线程上的 `ValueAnimator`。只有已开始的矢量循环能独立运行。启动、停止和暂停都需要等待界面线程。Android 无法设置矢量动画的进度，因此暂停或隐藏时由界面动画接管估算的相位。恢复播放后，在下一周期开始时切回矢量动画。

在 Android 16 模拟器的六次 300 ms 阻塞期间，三个矢量指示器在每个采样窗口中均有变化。1201 ms 的对照组保持静止。在 Chromium、Firefox 和 WebKit 各自的六个窗口中，现有 Web 指示器也均有变化，而使用 JavaScript 逐帧回调的对照组保持静止。测试证明了可见的进展，真机流畅度尚待测量。

<Clip name="loader-busy-emulator" caption="Android 16 模拟器，生产构建。黄色标记出现在每次 300 ms 阻塞之前。请比较上排和下排界面线程对照组。真机验证尚未完成。" />
