# 流光效果 {#shimmer}

**自 RC.10 起提供 Web 支持：**这些效果也可通过 [`/web`](./web-effects) 的运行时和作用域方法使用，已包含在 RC.10 中。

将光带扫过加载占位符：

<Clip name="shimmer" caption="加载占位符时闪烁。" />

```ts
import { shimmer } from '@rafaelaugusto/jolt'

const stopShimmer = shimmer(placeholder)
// Once the content is ready:
stopShimmer()
```

传递视图或持有视图的裁判。将其应用到容器上以扫过其所有骨架形状。蒙版会改变它们的不透明度，因此它们的颜色和背景决定了对比度；深色背景上的浅色形状营造出明亮的氛围。

## 时序 {#timing}

```ts
const stopShimmer = shimmer(placeholder, { duration: 2000 })
```

`duration` 是每次扫描的毫秒数，包括进入和离开视图的波段。默认值为 `1500`。它必须是一个正有限数。

在iOS上，`CAGradientLayer`蒙版在Core Animation中为其`locations`设置动画。在 Android 上，视图 overlay 中的 drawable 使用由 `ValueAnimator` 移动的 `LinearGradient` 应用同样的蒙版。两个平台都以原生方式重复播放，每帧没有 JavaScript 回调。布局更改会调整蒙版的大小，而无需重新启动扫描。

## 清理 {#cleanup}

返回的函数删除微光及其侦听器。再次调用它是无害的。在同一视图上启动另一个闪烁会取代前一个闪烁；它旧的清理功能无法阻止新的效果。

加载之前进行的调用等待视图和非零布局。卸载视图会删除原生掩码和可访问性观察者；再次加载它会开始新的扫描。这还可以处理后台运行和返回应用程序。调用返回的函数以永久结束闪烁，包括在卸载视图时。

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import { shimmer } from '@rafaelaugusto/jolt'

const placeholder = ref()
let stop: (() => void) | undefined

onMounted(() => {
  stop = shimmer(placeholder.value)
})
onUnmounted(() => stop?.())
</script>

<template>
  <StackLayout ref="placeholder" />
</template>
```

现有遮罩，包括 NativeScript 剪辑路径，保持在原位。清理仅删除 Jolt 的渐变。 Shimmer 不会更改视图的不透明度、变换、交互或可访问性属性。使用`stopShimmer()`来停止它； `stop(view)` 控制 `animate()` 轨道。

## 暂停与继续 {#pause-and-resume}

返回的清理函数同时也是一个句柄，因此当所在页面被缓存或被遮挡时，可以让扫光等待：

```ts
const placeholder = shimmer(card)
placeholder.pause()
placeholder.play()
placeholder()
```

<Clip name="effect-handles-ios" caption="iPhone 17 Pro 模拟器，iOS 26.2：Pause 让微光、加载指示、文字入场和滚动数字停在同一帧；Play 让它们继续。" />

<Clip name="effect-handles-android" caption="Android 16（API 36）模拟器：Pause 让微光、加载指示、文字入场和滚动数字停在同一帧；Play 让它们继续。通过 ADB 的真实点击，原速播放；不是真机证据。" />

`pause()` 让扫光停在当前帧，`play()` 从那里继续。`suspend()` 和 `resume()` 是给所有者（例如被缓存的页面）使用的同一种保持；只有两者都没有保持时扫光才会运行。`paused`、`suspended` 和 `disposed` 用于读取状态，`cancel()` 和 `dispose()` 与直接调用句柄的效果相同。在视图加载之前请求的保持会在扫光开始时生效，并在卸载和重新加载后保留。

`scope.add(shimmer(view))` 让动效作用域在挂起期间暂停扫光，并在销毁时移除它。iOS 冻结蒙版的时钟，Android 暂停其 animator。

## 兼容性 {#compatibility}

**RC.18.4 之后的源码更新，尚未发布。** 应用使用此版本的原生代码重新构建后，Android 以相同的选项和默认值绘制同样的扫光。没有这部分代码时，`shimmer()` 返回一个已经处于 `disposed` 状态的无效句柄。

<Clip name="shimmer-android" caption="Android 16（API 36）模拟器：光带扫过骨架卡片并跟随尺寸变化，Stop 让卡片恢复原样，Start 重新开始扫光。通过 ADB 的真实点击，原速播放；不是真机证据。" />

光带绘制在视图的 overlay 中，因此视图会保留背景 drawable、前景、边框、裁剪以及任何 `RenderEffect`。不会替换任何内容；模糊类的 `RenderEffect` 也会柔化光带，因为它作用于视图绘制的全部内容。蒙版需要视图内容位于离屏层中：图层类型为 none 的视图在扫光期间获得硬件层，清理、卸载或“减少动态效果”会将其恢复。已经具有硬件层或软件层的视图保持不变。

视图未被绘制时（隐藏、分离或所在 activity 已停止），animator 会停止。卸载（应用进入后台时 NativeScript 也会卸载）会移除 overlay，重新加载后开始新的扫光。动画时长缩放为零（移除动画）等同于“减少动态效果”，扫光期间开启也同样生效。

启用“减少运动”后，占位符将以其正常的不透明度保持静态。在微光处于活动状态时更改该首选项会自动删除或恢复扫描。
