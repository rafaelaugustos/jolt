# 适用于 NitroUI 的 Jolt

此测试版支持 NitroUI 官方 React 渲染器（SDK 0.4.0）和 NitroUI Vue 0.4.0（SDK 0.3.0）。两个渲染器共用同一个原生模块。Jolt 为每个属性计算曲线，再通过 iOS 的 Core Animation 或 Android 的 ObjectAnimator 播放关键帧。

## 安装测试版

在 NitroUI 应用目录中从 npm 安装测试版，生成原生绑定，然后重新构建 iOS 或 Android 应用。

```sh
bun add @rafaelaugusto/jolt-nitro@0.1.0-beta.1
bun run nitro-ui prepare
```

要测试本地修改，请先在 Jolt 仓库中运行下面的前两条命令，再到 NitroUI 应用目录中运行最后两条命令并重新构建应用。

```sh
npm ci
npm pack ./packages/nitro --pack-destination /tmp

# NitroUI app
bun add /tmp/rafaelaugusto-jolt-nitro-0.1.0-beta.1.tgz
bun run nitro-ui prepare
```

## 连接已挂载的视图

在 React 中将回调 ref 传给原生 View。在 Vue 中将模板 ref 传入组合式函数。移除或替换视图时，两种绑定都会释放旧控制器。

::: code-group

```tsx [React]
import { useEffect } from 'react'
import { View } from 'nitro-ui-renderer'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/react'

function Card() {
  const { ref, motion } = useNitroMotion()
  useEffect(() => {
    motion.current?.preset('popIn')
  }, [motion])
  return (
    <View
      ref={ref}
      layout={{ width: 80, height: 80 }}
      style={{ background: '#387448' }}
    />
  )
}
```

```vue [Vue]
<script setup lang="ts">
import { useTemplateRef, watchEffect } from '@vue/runtime-core'
import { View, type ViewHandle } from '@getcortexlabs/nitroui-vue'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/vue'

const card = useTemplateRef<ViewHandle>('card')
const motion = useNitroMotion(card)
watchEffect(() => {
  motion.value?.preset('popIn')
})
</script>

<template>
  <View
    ref="card"
    :layout="{ width: 80, height: 80 }"
    :style="{ background: '#387448' }"
  />
</template>
```

:::

## 交互图 {#interaction-graphs}

`nitroInteraction()` 以及适用于 React 和 Vue 的 `useNitroInteraction` hooks 会在 NitroUI 视图上运行[声明式交互图](./interaction-graphs#nitro)。吸附拖动、长按、滑动删除行和面板在 iOS 和 Android 上原生运行，使用与 NativeScript、SwiftUI 和 Web 相同的文档；只有已声明的事件会调用 JavaScript。

## Kinetic Press

Kinetic Press 用两个原生应用呈现同一个动态版画集。首屏上的标志由 Jolt 驱动，随后展示三幅作品。Sunsplice 将太阳分成八条色带，Undertow 让七根立柱起伏，Night Bloom 让每片花瓣独立旋转。可以暂停、翻到下一幅，或打开作品笔记以暂时挂起播放。笔记中还可开启减弱动态效果或重播开场。

渲染器挂载首屏后才开始播放开场动画。在此之前显示的启动画面由操作系统管理。 [从源码运行画廊](https://github.com/rafaelaugustos/jolt/tree/main/examples/kinetic-press).

<Clip name="nitro-kinetic-press-comparison" :width="760" caption="左侧是 React，右侧是 Vue。在运行 iOS 27.0 的 iPhone 17 Pro 模拟器及运行 Android 15 的 Pixel 6 模拟器上实际轻点按钮，展示开场、播放、作品笔记及减弱动态效果。两侧均以原速播放，剪辑按场景起点对齐。" />

## 播放控制

位移在 iOS 上以点为单位，在 Android 上以 dp 为单位。透明度范围为 0 到 1，缩放比例必须为正，旋转以度为单位。时长与延迟均以毫秒为单位。更改一个属性的目标时，弹簧继承当前位置与速度，其他属性继续播放。替换或取消动画后，finished 返回 false。动画支持 pause、play 和 cancel，控制器支持 suspend、resume 和 dispose。

开始或恢复播放时会读取系统的减弱动态效果偏好。可将 reducedMotion 设置为 always。为复用的列表项指定唯一键，修改绑定样式前先停止对应属性。通过 nitroMotion(view) 手动创建的控制器需显式调用 dispose。示例中的触摸手势由 NitroUI 提供。

preset 支持 fadeIn、fadeInUp、popIn、fadeOut 和 fadeOutDown。将 index * 45 作为第二个参数，可按 45 毫秒间隔依次播放。浏览器可使用 [Web 运行时](./web-runtime)。

## 原生演示

方块改变移动方向时缩放动画仍在继续；移除后重新显示方块会绑定新的原生视图。

<Clip name="nitro-react-ios" caption="官方 React · iPhone 17 Pro 模拟器，iOS 27.0。轻点按钮可反转弹簧运动，缩放动画仍继续播放。移除方块并重新挂载后，可以再次播放动画。" />

<Clip name="nitro-react-android" caption="官方 React · Pixel 6 模拟器，Android 15。轻点按钮可反转弹簧运动，缩放动画仍继续播放。移除方块并重新挂载后，可以再次播放动画。" />

<Clip name="nitro-vue-ios" caption="NitroUI Vue · iPhone 17 Pro 模拟器，iOS 27.0。轻点按钮可反转弹簧运动，缩放动画仍继续播放。移除方块并重新挂载后，可以再次播放动画。" />

<Clip name="nitro-vue-android" caption="NitroUI Vue · Pixel 6 模拟器，Android 15。轻点按钮可反转弹簧运动，缩放动画仍继续播放。移除方块并重新挂载后，可以再次播放动画。" />
