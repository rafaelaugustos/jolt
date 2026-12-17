# 编译时动画

所有值都是字面量的动画可以在应用构建时解析。Jolt 构建插件会把它转换成平台直接播放的形式：Web 上是 CSS 和 `element.animate()`，NativeScript 上是曲线表。动态动画继续使用运行时，因此无需修改代码即可启用插件。

自 **0.1.0-rc.24** 起可用。

<Clip name="compile-web" caption="使用 Vite 插件构建的 Vue 落地页，在 Chromium 中录制，JavaScript 被延迟 2.5 秒。标签仍显示 JavaScript 正在加载时，入场、stagger、悬停和按压已由 CSS 播放；滚动时价格方案通过 view timeline 入场。" />
<Clip name="compile-web-react" caption="同一个落地页的 React 版本，使用 Vite 插件构建，在 Chromium 中录制，JavaScript 被延迟 2.5 秒。useAnimate、useHover、usePress 和 useInView 被编译为 CSS：标签仍显示 JavaScript 正在加载时，入场、悬停和按压已经播放；滚动时价格方案通过 view timeline 入场。" />
<Clip name="compile-native-ios" caption="使用 webpack 插件构建的启动 stagger 测试（fadeInUp，50 行和 200 行），运行在 iOS 27.0 的 iPhone 17 Pro 模拟器上。每条 track 都播放启动时注册的曲线表，应用内没有进行任何采样。" />

## Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), vue()] })
```

`jolt()` 在各框架插件之前运行。它编译单文件组件中的 `v-motion` 以及 [React、Solid、Svelte 和 Angular](#react-solid-svelte-and-angular) 的静态绑定，并改写脚本中的静态 `animate()` 调用。`node_modules` 中的文件不会被修改。

| 选项              | 默认值                 | 作用                                                                                                        |
| ----------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| `templates`       | `true`                 | 编译 `.vue` 文件中的 `v-motion` 以及各框架的绑定。                                                          |
| `callSites`       | `true`                 | 改写 Web 运行时上的静态 `animate()` 调用。                                                                  |
| `inViewRange`     | `'entry 0% cover 30%'` | `v-motion:inview` 和 in-view 绑定的 `animation-range`。                                                     |
| `runtimeFallback` | `true`                 | 在不支持 view timeline 的浏览器中，为 in-view 元素加载运行时。设为 `false` 时，这些元素直接显示，没有动画。 |
| `report`          | `undefined`            | 传入回调函数以读取[构建报告](#build-report)。                                                               |

## 构建报告 {#build-report}

使用 `report` 查看编译器在构建时处理了哪些动画。Vite 和 webpack 在每次构建时调用一次回调，客户端和 SSR 各自生成报告。回调只在构建过程中运行，不会向应用代码添加诊断逻辑。

```ts
import { defineConfig } from 'vite'
import { jolt, type JoltBuildReport } from '@rafaelaugusto/jolt/vite'

function report({ dynamic, ...counts }: JoltBuildReport) {
  console.table(counts)
  if (dynamic.length) console.table(dynamic)
}

export default defineConfig({ plugins: [jolt({ report })] })
```

webpack 可通过 `new JoltWebpackPlugin({ report })` 使用相同的回调。要分析单个文件，请将回调传给 `compileModule(source, file, { report })`。

- `css` 统计已编译的绑定，包括悬停、按压和进入视口的绑定。`waapi` 统计静态 `animate()` 调用和序列中的每个步骤。`timelines` 统计已编译的 `scrollLinked()` 调用。缺少相应时间线的浏览器仍可能加载回退代码。
- `sequences` 统计包含这些步骤的序列数量。`presets` 统计构建时移除的 Web 预设定义。`benchmarks/web-compile/repeated.js` 中有六个步骤，报告显示六个 WAAPI 步骤、一个序列和一个预设，`reusedPlans` 为五。各步骤共用同一计划，并保留各自的目标和开始时间。
- `haptics` 统计与静态动画一起使用、从 `@rafaelaugusto/jolt/web/haptics` 导入的即时触觉请求，例如 `haptic(motion, 'light')`。使用 `light`、`medium` 和 `heavy` 字面量的请求仍在输入事件中执行，并保留可见性、用户激活和减少动态效果的检查。动态样式和定时触觉提示会保留运行时。浏览器接受请求并不意味着设备一定会振动。
- `graphs` 统计 Web 或 NativeScript 中已打包的交互图调用。`nativeTables` 统计 NativeScript 启动时注册的不同曲线。扫描的文件可以只包含预设定义。
- `dynamic` 列出保留到运行时处理的 Web 绑定和调用，以及交互图相关的决定。每项包含文件、操作、原因和可确定的源码行号。同一运行时上有一个动态调用就可能使所有调用都保留下来。该列表只涵盖已启用的转换所识别的情况。原生曲线扫描只报告已注册的曲线表。

编译器支持带括号的字面量和使用 `as const` 的序列数组。导出的运行时、动态运行时设置、自定义的 `maxKeyframes` 和不等于 1 的 `timeScale` 都会保留核心。统计数据来自 tree shaking 之前的输入模块。要测量字节数，请比较同一应用构建后的初始文件和按需加载的文件。

## 模板

```vue
<template>
  <h1 v-motion="'fadeInUp'">更快上线</h1>
  <li
    v-for="(item, i) in items"
    :key="item.id"
    :style="{ '--i': i }"
    v-motion="['fadeInUp', { stagger: 40 }]"
  >
    {{ item.title }}
  </li>
  <button v-motion:hover="{ scale: 1.05, y: -2 }" v-motion:press>开始使用</button>
  <section v-motion:inview="'zoomIn'">方案</section>
</template>
```

| 指令                       | 值                                    | 输出                                                             |
| -------------------------- | ------------------------------------- | ---------------------------------------------------------------- |
| `v-motion`                 | 预设、关键帧或 `[animation, options]` | 元素渲染时播放的 `@keyframes`。                                  |
| 带 `stagger` 的 `v-motion` | 同上，选项中含 `stagger`              | 每个元素的延迟读取 `--i`（`last`、`center` 或索引还需 `--n`）。  |
| `v-motion:hover`           | 值，或 `{ values, transition }`       | `@media (hover: hover)` 内的过渡。                               |
| `v-motion:press`           | 值；不传则为 `{ scale: 0.96 }`        | `:active` 上的过渡。默认过渡为 `'snappy'`，与 Web 按压反馈一致。 |
| `v-motion:inview`          | 预设、关键帧或 `[animation, options]` | 动画通过 `animation-timeline: view()` 跟随元素进入视口。         |

每个指令都会变成一个哈希命名的类，CSS 以 `<style>` 块的形式加入组件。相同的动画共用一条规则。弹簧会变成 `linear()` 缓动，只保留与运行时曲线相差不超过 0.05% 所需的节点，`prefers-reduced-motion: reduce` 使用与运行时相同的减弱版本，最终值也像运行时那样保留。值不是字面量、或从元素当前值开始的指令会保持原样，构建时会输出带行号的警告。

编译器不会重新实现关键帧。它让 Web 运行时自己的播放器针对一个记录用的文档运行，并写出播放器创建的效果。在 Chromium、Firefox 和 WebKit 中，编译后的 CSS 与运行时在每个采样时刻渲染出相同的变换、不透明度、颜色和圆角。

悬停和按压使用独立的 `translate`、`scale` 和 `rotate` 属性，因此可以与同一元素上的入场动画叠加。按压优先于悬停。in-view 动画跟随滚动位置：向回滚动时会反向播放，这是 view timeline 的行为。运行时回退只播放一次。

## React、Solid、Svelte 和 Angular {#react-solid-svelte-and-angular}

自 **0.1.0-rc.28** 起可用。

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), react()] })
```

插件会编译 [Web 框架适配器](./web-frameworks) 中值为字面量的绑定。不使用插件时，同样的代码由这些绑定在运行时执行，因此可以直接加入现有应用。

| 适配器  | 入场                     | 悬停                   | 按压                                      | 进入视口                |
| ------- | ------------------------ | ---------------------- | ----------------------------------------- | ----------------------- |
| React   | `useAnimate(ref, value)` | `useHover(ref, value)` | `usePress(ref)` 或 `usePress(ref, value)` | `useInView(ref, value)` |
| Solid   | `use:animate={value}`    | `use:hover={value}`    | `use:press={value}`                       | `use:inView={value}`    |
| Svelte  | `use:animate={value}`    | `use:hover={value}`    | `use:press` 或 `use:press={value}`        | `use:inView={value}`    |
| Angular | `[joltAnimate]="value"`  | `[joltHover]="value"`  | `[joltPress]="value"`                     | `[joltInView]="value"`  |

```tsx
import { useRef } from 'react'
import { useAnimate, useHover, usePress } from '@rafaelaugusto/jolt/web/react'

export function Hero() {
  const title = useRef(null)
  const cta = useRef(null)
  useAnimate(title, 'fadeInUp')
  useHover(cta, { scale: 1.05, y: -2 })
  usePress(cta, { scale: 0.94 })
  return (
    <header>
      <h1 ref={title}>更快上线</h1>
      <button ref={cta} className="cta">
        开始使用
      </button>
    </header>
  )
}
```

编译后的绑定会被移除，对应元素获得一个类名；当模块中没有其他地方使用适配器时，它的 import 也会被删除。生成的 CSS 与 `v-motion` 相同：入场变为 `@keyframes`，悬停和按压变为过渡，进入视口的动画运行在 view timeline 上，并使用同样的运行时回退。Vite 以虚拟样式表提供这段 CSS。使用 webpack 时，它是一个经过你的 CSS 规则处理的 `.css` 请求，例如 `css-loader` 搭配 `style-loader` 或 `mini-css-extract-plugin`。

值不是字面量的绑定保持原样。值为字面量但无法编译的绑定也保持原样，构建会输出带行号和原因的警告：

- 动画从元素的当前值开始，或者按压使用了 `transition` 以外的选项，例如 `haptic`、`disabled` 或 `loading`。
- React：hook 有第三个参数、使用了它的返回值（`const replay = useAnimate(...)`），或者 ref 没有恰好用在同一组件的一个 HTML 元素上。组件元素、展开的 props 或传递到别处的 ref 会保留运行时。
- Solid 和 Svelte：元素带有展开的属性。
- Angular：元素设置了 `[joltRuntime]`。

Angular 模板只有在插件能读取组件源码时才会编译：即由 Vite 或 webpack 作为 JavaScript 加载的 JIT 构建中的内联 `template` 字符串，例如在启动时导入 `@angular/compiler` 的应用。Angular CLI 和 `@ngtools/webpack` 会在任何插件运行之前，从磁盘上的文件预先（AOT）编译模板，而 `templateUrl` 指向另一个文件，因此这些绑定保留运行时。

## 静态 `animate()` 调用

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
export const enter = (rows: HTMLElement[]) =>
  motion.animate(rows, 'fadeInUp', { stagger: 30 })
export const pop = (card: HTMLElement) =>
  motion.animate(card, { scale: [0.9, 1], opacity: [0, 1] }, 'snappy')
```

当模块中某个运行时的所有用法都是参数为字面量、起始值明确的 `animate()` 调用时，插件会把该运行时替换为编译版本。每个调用随后用 `element.animate()` 播放捕获的效果，模块不再导入运行时。只要运行时还有其他用法，例如 `motion.animate(card, { x: offset })` 或把 `motion` 传到别处，它的所有调用都继续使用运行时。体积测试覆盖了两种情况：两个编译后的调用连同关键帧为 2.4 KB gzip，而在运行时上播放相同调用的测试为 10.1 KB。

编译后的调用返回相同形式的句柄。动画完成时 `finished` 解析为 `true`；被停止或其属性被另一个编译调用接管时解析为 `false`。`pause()`、`play()`、`progress` 和 `stop(properties)` 的行为与运行时一致。

编译调用的限制：

- 编译调用打断正在运动的弹簧时，会从自己的关键帧开始，不继承传入的速度；运行时则会传递速度。需要在中途打断的动画请保留运行时。
- 编译调用与运行时调用不会在同一元素上协调。不要同时用两者驱动同一个元素。
- 无限重复、相对值、从当前值开始的值、`layer`，以及在其他模块中定义或由运行时才知道的值定义的预设，仍由运行时处理。

## 序列与自定义预设 {#sequences-and-defined-presets}

自 **0.1.0-rc.28** 起可用。

<Clip name="compile-web-sequence" caption="左侧是构建插件编译的两个 sequence() 调用，右侧是在 Web 核心上运行的相同调用，在 macOS 的 Chromium 中录制。重叠、带 stagger 的步骤、与上一步同时开始的步骤，以及模块用 createPreset() 定义的预设，两侧同时开始。" />

```ts
import { createPreset, createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
motion.definePreset('rise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
export const intro = (logo: HTMLElement, rows: HTMLElement[], badge: HTMLElement) =>
  sequence(motion, [
    [logo, 'popIn'],
    [rows, 'rise', { stagger: 40, at: '-150' }],
    [badge, { opacity: [0, 1] }, { duration: 200, at: '<' }],
  ])
```

当 `steps` 是由 `[target, animation, options]` 元组组成的数组，且动画和选项（包括 `at`）都是字面量时，`sequence(motion, steps)` 调用算作插件可以编译的用法。构建会捕获每一步的效果，以及其动画看起来完成的时刻，也就是序列等待的到达时间。编译后的序列像核心一样用计时器启动每一步：未指定位置的步骤和正偏移在上一步到达之后开始，负偏移在到达之前开始，`'<'` 与上一步同时开始，数字从序列开始计时。与核心一样，后面的步骤在开始之前保持当前外观。所有步骤都已开始、到达并结束后 `finished` 才会解析；`stop()` 会停止已开始的步骤并取消其余步骤。

使用字面量预设，或使用参数为字面量的 `createPreset()` 调用的 `motion.definePreset(name, preset)` 会在构建时解析：定义从模块中移除，引用该预设的调用直接播放它的效果。同一名称定义两次时保留运行时。

在 NativeScript 上，webpack 插件会把相同的步骤采样为曲线表：

<Clip name="compile-native-sequence-ios" caption="一个包含内置预设和自定义预设、带 stagger 的步骤以及绝对位置的 sequence()，用 webpack 插件构建，在 iOS 27.0 的 iPhone 17 Pro 模拟器中运行。状态行统计了从启动时注册的曲线表播放的 track，以及在应用中采样的 track。" />
<Clip name="compile-native-sequence-android" caption="同一测试应用在 Pixel 7 模拟器（Android 16，API 36）上运行：序列中的每个 track 都从曲线表播放。" />

仍保留核心的情况：函数形式的步骤、运行时才知道的步骤或位置、在其他模块中定义的预设，以及 `timeline()`，因为它的 pause 和 play 控制整个场景。

## 滚动联动动画 {#scroll-linked}

自 **0.1.0-rc.28** 起可用。

<Clip name="compile-web-scroll" caption="同样的 scrollLinked() 调用分别通过 Web 运行时（蓝色）和构建插件编译后（橙色）运行，在 macOS 上的 Chromium 中用真实的鼠标滚轮录制：像素范围、关键帧时间、两个锚点范围和一个滚动容器。" />

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'

const motion = createWebRuntime(document)
export const link = (header: HTMLElement, section: HTMLElement, ribbon: HTMLElement) => [
  scrollLinked(
    motion,
    document,
    header,
    { y: [0, -60], opacity: [1, 0.4] },
    { range: [0, 400] },
  ),
  scrollLinked(
    motion,
    document,
    ribbon,
    { x: [0, -220] },
    { range: { element: section } },
  ),
]
```

来自 `@rafaelaugusto/jolt/web/scroll` 的 `scrollLinked(motion, source, target, keyframes, options)` 调用，在关键帧和选项都是字面量时，算作插件可以编译的用法。滚动源、目标以及元素范围的锚点仍是运行时的值。构建会组合出运行时放在滚动时间线上的关键帧（包括减少动态效果时的版本），编译后的调用在像素范围相同的 `ScrollTimeline` 上播放它们，这是 `animation-timeline: scroll()` 的脚本形式。元素范围则在锚点的视图时间线上播放，这是 `animation-timeline: view()` 的脚本形式：对齐到视口末端的位置变成 `entry-crossing` 偏移，对齐到视口起点的位置变成 `exit-crossing` 偏移，因此默认的 `start end` 到 `end start` 对应 `entry-crossing 0%` 到 `exit-crossing 100%`。浏览器会自行跟踪布局变化，所以 `refresh()` 无需重新测量。

没有滚动时间线或视图时间线的浏览器（包括 Firefox）会在单独的 chunk 中加载运行时，并用原始参数建立联动：动画相同，由运行时的调度器播放。联动对象像运行时的一样报告 `execution`，释放它时会保留当前姿态，与运行时一致。

仍保留运行时的情况：只能在运行时得知的关键帧或选项；`execution: 'scheduler'`；对齐到视口中间的位置，因为视图时间线范围无法针对任意锚点和视口尺寸定位它；以及缩放到零的情况，运行时会把它留在调度器上，因为 WebKit 的滚动时间线无法插值。编译后的联动不会接管目标：它不检查目标的样式，不与同一元素上的运行时动画协调，也不会在目标或锚点离开文档时自行释放。请像释放运行时的联动一样释放它。

## 静态交互图 {#compiled-graphs}

将 `@babel/parser@^7.24.0` 安装为开发依赖。在 JS 和 TS 模块中，Vite 和 webpack 可编译从 `@rafaelaugusto/jolt/web/interaction` 具名导入的 `interaction` 调用。在 iOS 和 Android 上使用 webpack、`platform: 'nativescript'` 和 `@rafaelaugusto/jolt/interaction`。请使用内联的文档字面量或在模块内提前声明的 `const` 文档、字面量图名和固定的数值参数。插件会在模块内复用相同的程序。应用仍调用 `interaction()`。执行器处理输入、弹簧、减少动态效果、取消和资源释放。

导入或修改的文档、测量所得的参数、会添加事件的辅助功能选项以及可能传出或调用 `update()` 的句柄都会保留运行时构建器。未安装解析器或设置 `callSites: false` 时，调用保持不变。其他动态调用仍可能将构建器引入同一个包。

在拖动示例中，编译使 Web JS 的 gzip 大小从 35.2 降至 28.7 KiB，NativeScript JS 从 22.9 降至 15.2 KiB。原生序列的曲线表增加了约 1 KiB gzip，省去了启动时的曲线采样。

<Clip name="compile-graphs-chromium" caption="macOS 上的 Chromium。左侧为运行时构建的图，右侧为编译的图，依次演示拖动、吸附、更改目标和按压。" />
<Clip name="compile-graphs-ios" caption="iOS 模拟器。上方为 webpack 编译的程序，下方为运行时构建的图，两者均以弹簧动画移动到应用指定的五个目标。" />
<Clip name="compile-graphs-android" caption="Android 16 模拟器。两个图依次停在程序指定的相同五个目标上，均未触发 JS 事件。" />

## webpack 与 NativeScript

```js
// webpack.config.js (NativeScript)
const webpack = require('@nativescript/webpack')
const { JoltWebpackPlugin } = require('@rafaelaugusto/jolt/webpack')

module.exports = (env) => {
  webpack.init(env)
  webpack.chainWebpack((config) => {
    config.plugin('jolt').use(JoltWebpackPlugin, [{ platform: 'nativescript' }])
  })
  return webpack.resolveConfig()
}
```

使用 `platform: 'nativescript'` 时，插件读取 `include` 中的文件（相对于 webpack 上下文的文件夹或文件，默认 `src` 和 `app`），找到预设和参数为字面量的 `animate()` 调用（包括 Vue 模板中的 `v-animate`、`v-motion`、`enter` 和 `leave`），并在构建时采样它们的曲线。`sequence([...])` 和 `timeline([...])` 中动画和选项为字面量的步骤也会以同样方式采样（不含 `at`）；应用通过 `definePreset(name, preset)` 用字面量或参数为字面量的 `createPreset()` 定义的预设同样如此。一个在应用之前运行的小模块会注册这些曲线表。当 track 的属性、关键帧、曲线和初始速度与某张表匹配时，它直接播放存储的关键帧而不再采样。其余情况照常采样，因此有无插件结果相同。在 watch 模式下修改被扫描的文件会重新生成曲线表。

在 Web 上，`new JoltWebpackPlugin()` 完成与 Vite 插件相同的工作。它为 Vue 和 Svelte 组件以及脚本模块添加 pre-loader，因此会在转换 JSX 或 TypeScript 的 loader 之前看到源码。webpack 测试覆盖 `vue-loader` 和 JSX 模块。

原生曲线表覆盖数值关键帧的不透明度、位移、缩放和旋转。颜色、相对运动和路径运动、图层以及从当前值开始的动画仍在运行时采样。从不注册曲线表的应用不会包含查找逻辑。

## 浏览器支持

| 特性                               | 用于                      | 缺少时                                                            |
| ---------------------------------- | ------------------------- | ----------------------------------------------------------------- |
| `linear()` 缓动                    | CSS 中的弹簧              | 浏览器忽略该规则的缓动，动画失去弹簧形态。                        |
| 独立变换属性                       | 悬停和按压                | 悬停和按压反馈不显示。                                            |
| `animation-composition`            | 带变换的入场              | 入场变换会替换元素自身的变换，而不是叠加。                        |
| `animation-timeline: view()`       | 进入视口的动画            | 启用 `runtimeFallback` 时，元素进入视口后由运行时按时间播放一次。 |
| `ScrollTimeline` 和 `ViewTimeline` | 编译后的 `scrollLinked()` | 运行时在单独的 chunk 中加载，并联动同样的动画。                   |

浏览器测试运行在 Playwright 提供的 Chromium 156、Firefox 157 和 WebKit 27.2 上。三者都支持 `linear()` 和 `animation-composition`；Firefox 157 不支持 view timeline，因此它的 in-view 测试覆盖的是回退路径。

## 测量结果

| 检查项                      | 结果                                                                                                                                                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 落地页用于动画的 JavaScript | 初始 chunk 中为 0 字节。in-view 回退只在缺少 view timeline 时加载。                                                                                                                                                         |
| 水合前的首个入场帧          | 在一次 JavaScript 延迟 2.5 秒的运行中，标题分别在 432 ms（Chromium）、268 ms（Firefox）和 140 ms（WebKit）开始移动；水合分别在 3,025、2,750 和 2,528 ms 完成。                                                              |
| 编译 CSS 与运行时的差异     | 三个浏览器在每个采样时刻的差异都小于 0.01 px 和 0.01% 不透明度，无论是否启用减弱动画。                                                                                                                                      |
| 原生启动采样                | 在 iOS 27.0 的 iPhone 17 Pro 模拟器和 Android 16（API 36）的 Pixel 7 模拟器上运行启动测试时，100 条和 400 条 `fadeInUp` track 都不是采样得到的，整个运行只进行了两次查表。使用 `--env.noCurveTables` 构建时，全部来自采样。 |

同一个落地页使用 Vite 8 为 React 19、Solid 1.9、Svelte 5 和 Angular 22（JIT）分别构建，一次使用插件，一次不使用。大小为 gzip 后的值，取自构建输出：

| 框架    | 初始 JavaScript（编译） | 初始 JavaScript（运行时） | 新增动画 CSS |
| ------- | ----------------------: | ------------------------: | -----------: |
| React   |                 67.6 KB |                   81.7 KB |       1.9 KB |
| Solid   |                  6.5 KB |                   20.5 KB |       1.9 KB |
| Svelte  |                 15.3 KB |                   28.8 KB |       1.9 KB |
| Angular |                319.9 KB |                  334.8 KB |       1.9 KB |

编译后的页面都不会在初始 chunk 中加载 Jolt。在缺少 view timeline 的浏览器中，in-view 回退会加载一个 10.2 KB 的 chunk。浏览器测试会检查每个标题在 JavaScript 到达之前就开始移动，并将编译后的类与 `useAnimate`、`useHover`、`usePress` 和 `useInView` 对比：在 Chromium、Firefox 和 WebKit 中，入场、悬停、按压和进入视口的动画差异都小于 0.1 px，不透明度和缩放差异小于 0.001。体积检查测得：一个使用四个 hook 的 React 组件编译后（JavaScript 与 CSS 合计）为 1.6 KB gzip，运行时版本为 15.8 KB。

序列与自定义预设：体积检查测得，两步的 `sequence()` 编译后为 2.5 KB gzip，在核心上为 12.1 KB；一个定义并播放两个预设的模块分别为 2.1 KB 和 10.7 KB。在 Chromium、Firefox 和 WebKit 中，五个编译后的序列每一步的开始时间与核心相差不超过 14 ms（两侧都由计时器驱动，机器的平均负载在 450 到 1,000 之间），每一步的效果与核心相差不超过 0.009 px、缩放 0.0002 和不透明度 0.0003，无论是否启用减少动态效果。在 iPhone 17 Pro 模拟器（iOS 27.0）和 Pixel 7 模拟器（Android 16）上的序列测试应用中，全部 16 个 track 都从曲线表播放，没有一个在应用中采样。移除曲线表后，应用采样了同样的 16 个 track，其关键帧值与曲线表的差异小于 1.2e-16。

滚动联动动画：体积检查测得，一个包含像素范围和锚点范围两个联动的模块编译后为 0.9 KB gzip，通过运行时为 18.8 KB；回退 chunk 为 18.9 KB。在 Chromium、Firefox 和 WebKit 中，五个编译后的联动（像素范围、关键帧时间、两个锚点范围和一个滚动容器）在 11 个滚动位置上与运行时的差异小于 0.00002 px，缩放和不透明度没有差异，无论是否启用减少动态效果，释放后也一致。Chromium 和 WebKit 在时间线上播放，Firefox 通过回退播放。

可通过 `npm run web:compile:test`、`npm run size:check` 和 `npx vitest run test/compiler-native.spec.ts test/compiler-frameworks.spec.mjs test/compiler-web.spec.mjs` 复现。
