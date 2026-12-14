# 时间缩放与减少动态效果 {#time-scale-and-reduced-motion}

`configure()` 更改全局设置。每一项都适用于调用后开始的动画；已经播放的内容保持其定时。在任何更改之前抛出无效值。

<Clip name="tuning" caption="操场上以五分之一的速度。" />

```ts
import { configure } from '@rafaelaugusto/jolt'

configure({ timeScale: 0.2 }) // everything five times slower
configure({ reducedMotion: 'always' }) // transforms jump, opacity still fades
```

## 时间尺度 {#time-scale}

全速调整弹簧是猜测。相反，放慢一切：

```ts
configure({ timeScale: 0.2 })
configure({ timeScale: 1 }) // back to normal
```

时间尺度必须是正有限数。它延伸了每个引擎动画的整个时间线：持续时间、延迟、交错、重复、弹簧稳定时间、衰减和序列位置。 `animate()`、`decay()`、`sequence()`、`press()`、`scrollLinked()` 和 `animateText()` 在 iOS 和 Android 上都遵循它，因为 Jolt 计算曲线JavaScript 并将其持续时间交给平台。

```ts
configure({ timeScale: 0.5 })
const animation = animate(card, { x: 100 }, { duration: 300, delay: 100 })
animation.duration // 800: the delay and the motion both doubled
```

轨迹保持不变，只是速度较慢。关键帧在播放时每秒采样一次，因此减慢的弹簧可以使其细节保持在超调附近。中断减慢动画的动画仍以屏幕上的速度从屏幕上的值开始。 `progress`从0到1一直运行； `duration` 报告延长的毫秒数。

滚动链接动画从滚动偏移设置进度，因此它们的外观不会改变。触觉点是时间线的一部分并随之移动。

原生循环保留自己的计时：[微光](./shimmer)、[装载机](./loaders)、[液体图像](./liquid)、[颗粒](./particles)、[SF Symbol 效果](./symbol-effects) 和 [通告揭示](./reveal)。 Jolt 之外的平台动画也未受影响。

iOS 模拟器的慢速动画设置只会减慢 Core Animation 的速度，而 Android 没有针对每个应用程序的等效设置。两个平台上的时间尺度相同并且适用于设备，这使得它对于比较它们非常有用。

## 减少运动 {#reduced-motion}

iOS 具有减少运动，Android 具有删除动画。 Jolt 默认遵循它们：

```ts
configure({ reducedMotion: 'user' }) // the default: follow the platform setting
configure({ reducedMotion: 'always' }) // reduce regardless, to check the result
configure({ reducedMotion: 'never' }) // play everything
```

通过减少运动、平移、缩放、旋转，[运动路径](./paths)、[角、边框和阴影](./decorations) 和 [衰变](./decay) 跳转到其最终值而不是动画。不透明度和 [颜色](./colors) 仍然以 Framer Motion 处理它的方式进行动画处理，因此内容会不断淡入和淡出。 API 没有任何变化：`finished` 解析为 `true`，序列立即进入下一步，`press()` 捕捉，交错的组着陆在一起。

```ts
await animate(card, 'fadeInUp') // the card is in place, the fade still plays
```

无限重复，注意力预设保持静止而不是循环。每个动画开始时都会读取首选项，因此更改会从下一个动画开始应用。自行检查平台的效果遵循相同的偏好，包括`always`和`never`：[文本](./text)、[微光](./shimmer)、[装载机](./loaders)、[液体图像](./liquid)、[颗粒](./particles)、[SF Symbol 效果](./symbol-effects)和[通告揭示](./reveal)。

在 iOS 上，设置来自 `UIAccessibilityIsReduceMotionEnabled()`。在 Android 上，删除动画将动画师持续时间比例设置为零，Jolt 在 Android 8 及更高版本上通过 `ValueAnimator.areAnimatorsEnabled()` 以及之前的全局设置读取该值。

## 读取首选项 {#reading-the-preference}

屏幕的功能不仅仅是跳过动作：显示静态插图，或完全删除飞溅。阅读 Jolt 使用的相同首选项：

```ts
import { onReducedMotion, reducedMotion } from '@rafaelaugusto/jolt'

reducedMotion() // true or false, right now
const off = onReducedMotion((reduced) => {
  // called with the new value when it changes
})
off()
```

`reducedMotion()` 报告 Jolt 适用的内容：`user` 的平台设置、`true` 的 `always`、`false` 的 `never`。 `onReducedMotion()` 仅当该值发生变化时从 `configure()` 或平台回调。在 iOS 上，通过减少运动的通知（包括来自控制中心的切换），更改会立即到达。一般Android观察者在app返回前台时再次检查。 [颗粒](./particles#platforms-and-timing) 还可以原生观察动画师比例：将其更改为零会立即取消主动效果，包括当 Jolt 的首选项为 `never` 时。

在 Vue 中，[`useReducedMotion()`](./vue#reduced-motion) 提供了一个在组件卸载之前保持最新的引用。

如需播放所有动画并自行决定如何适配，请选择 `never`，然后在应用中读取平台设置。

## 帧率 {#frame-rate}

默认情况下，每个 Jolt 动画都会请求屏幕的最高刷新率，在 ProMotion iPhone 上最高 120 Hz。缓慢的循环或较长的淡入淡出并不需要这么多帧。`frameRate: 'motion'` 让每个动画只请求其运动所需的帧率：

```ts
configure({ frameRate: 'motion' }) // 默认值是 'maximum'
```

Jolt 读取每条采样曲线中最快的一段，因此带缓动或弹簧的曲线按峰值速度而不是平均速度判断：

| 运动                                                   | iOS 请求              | Android 请求 |
| ------------------------------------------------------ | --------------------- | ------------ |
| 移动速度超过 240 DIP/s，或缩放、旋转尚未确定尺寸的视图 | 80–120 Hz，与默认相同 | `HIGH`       |
| 移动速度为 30–240 DIP/s                                | 30–60 Hz              | `NORMAL`     |
| 移动速度不超过 30 DIP/s                                | 15–30 Hz              | `LOW`        |
| 不透明度、阴影不透明度或颜色每秒变化不超过其完整范围   | 15–30 Hz              | `LOW`        |
| 不透明度、阴影不透明度或颜色变化更快                   | 30–60 Hz              | `NORMAL`     |

平移以及以 DIP 计量的装饰属性（圆角半径、边框宽度、阴影半径与偏移、elevation）按自身变化计算。缩放每单位按视图宽度或高度的一半计算，旋转按角点移动的距离计算，因此两者都使用动画开始时已完成布局的尺寸。颜色按变化最大的通道计算。这些阈值保证每帧的步长在 30 Hz 时不超过 1 DIP，在 60 Hz 时不超过 4 DIP。

每个动画单独判断。在 iOS 上，每个 Core Animation 动画都带有自己的 `preferredFrameRateRange`：较低档位首选 60 或 30 Hz，并允许系统降到其一半；系统按可见动画中请求的最高帧率绘制。在 Android 上，请求属于视图：视图请求其正在播放的动画中最高的档位，最后一个动画结束或停止时恢复视图自己的请求。手势、滚动和 Jolt 之外的动画保持各自的帧率，平台仍可能出于功耗、温度或无障碍原因选择更低的帧率。

该请求需要 iOS 15 或 Android 15（API 35），更早的版本会忽略它。在 iPhone 上使用 60 Hz 以上的帧率还需要 [`CADisableMinimumFrameDurationOnPhone`](./install#promotion-on-ios)。浏览器没有请求帧率的 API：`requestAnimationFrame` 和 Web Animations 跟随显示器，因此 Web 运行时没有 `frameRate` 选项。

<Clip name="configure-frame-rate-ios" :width="420" caption="实体 iPhone 17 Pro，由 XCTest 驱动的点击：帧率实验页先在 maximum 下运行，再切换到 motion，每个循环名称下方显示其请求的帧率。ReplayKit 以每秒 60 帧录制，因此视频显示的是请求，而不是屏幕实际选择的帧率。" />

默认值仍为 `'maximum'`，`'motion'` 仍需手动开启，因为目前还没有实体手机显示 `'motion'` 能节省帧数或功耗。在实体 iPhone 17 Pro 上，iOS 在默认设置下已经以约 48 Hz 绘制演示应用的六个缓慢循环，`'motion'` 下的帧率相同。由于手机在充电，无法读取功耗。在实体 POCO M3 Pro 5G（Android 16）上，请求已到达系统，但这台手机没有自适应刷新率：其 90 Hz 屏幕始终保持 90 Hz，两种策略下应用都约每秒绘制 90 帧。在 Android 15 模拟器上，演示应用的帧率实验页为缓慢的漂浮、呼吸、脉动和着色循环请求了 `LOW`，为平移和旋转循环请求了 `NORMAL`。模拟器只能说明发出了哪些请求，不能说明节省了多少。
