# 安装 {#install}

**Jolt 0.1.3 是 Web 和 NativeScript 的稳定版。** npm 默认安装 `latest`，`next` 用于预发布版本。要在 `package.json` 中锁定此版本，请运行以下命令。

```sh
npm install --save-exact @rafaelaugusto/jolt@0.1.3
```

从 RC.30 升级时可保留原有导入。请查看[版本变化](./release-history#stable-010)和[各平台限制](./not-there-yet#current-limits)。

## Web 入口 {#experimental-web-candidate}

HTML 元素使用 `@rafaelaugusto/jolt/web`。纯 Web 应用只需安装 Jolt。[Vue DOM 绑定](./web-vue)使用 `@rafaelaugusto/jolt/web/vue`，如有需要，请安装 3.5 或更新的 Vue 3.x。

```sh
npm install vue@^3.5.0
```

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

// SSR 中可以安全导入。在浏览器挂载后创建上下文。
const card = document.querySelector<HTMLElement>('.card')
if (card) {
  const motion = createWebRuntime(document)
  try {
    await motion.animate(card, { x: 120, opacity: 1 }, 'snappy').finished
  } finally {
    motion.dispose()
  }
}
```

## NativeScript {#nativescript}

原生视图使用 `@rafaelaugusto/jolt`，需要 `@nativescript/core` 8.9 或更高版本。[NativeScript-Vue](./vue) 使用 `@rafaelaugusto/jolt/vue`。安装或升级后，请重新构建 iOS 或 Android 应用以包含原生代码。

如需[外部原生属性适配器](./native-properties)，请在重新构建前安装版本一致的两个包。

```sh
npm install --save-exact @rafaelaugusto/jolt@0.1.3 @rafaelaugusto/jolt-native@0.1.3
```

## SwiftUI 与 NitroUI {#swiftui-nitroui}

独立使用 [SwiftUI（测试版）](./swiftui) 时，请在 Swift Package Manager 中选择 `JoltSwiftUI` 的 `0.1.3` 版本。[NitroUI（测试版）](./nitro) 单独发布和管理版本。

## 入口 {#entries}

这里列出了 `package.json` 导出的全部入口。

| 导入                                             | 运行环境                  | 提供的内容与依赖                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------ | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@rafaelaugusto/jolt`                            | NativeScript              | 核心 API；需要 `@nativescript/core >=8.9.0`。                                                                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/vue`                        | NativeScript-Vue          | [指令、组合式函数和过渡组件](./vue)；另需 `nativescript-vue >=3.0.0`。                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/engine`                     | NativeScript              | [`fullEngine`](./install#full-engine)：`animate()` 中的分层、路径、`haptic` 选项和装饰属性。                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/gestures`                   | NativeScript              | [平移、捏合和旋转](./gestures)，以及 `gestureRelations` 和 `scrollHandoff`。                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/interaction`                | NativeScript              | 由 `interaction` 原生执行的声明式[交互图](./interaction-graphs)。                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/appkit`                     | macOS AppKit              | [`appKitMotion`](./native-properties#desktop-motion)；实验性，通过 `@nativescript/macos-node-api` 加载。                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/windows`                    | Windows XAML              | [`windowsMotion`](./native-properties#desktop-motion)；实验性，通过 `@nativescript/windows-napi` 加载。                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/native`                     | NativeScript              | [原生属性注册表与 adapter](./native-properties)；已编译的 adapter 来自 `@rafaelaugusto/jolt-native`。                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/bottom-sheet`               | NativeScript              | [`bottomSheet`](./bottom-sheet)。                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/reorder`                    | NativeScript              | [`reorder`](./reorder) 及其列表 adapter。                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/shared-layout`              | NativeScript              | [`sharedLayout`](./shared-layout)。                                                                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/testing`                    | NativeScript，测试        | [交互 trace 与回放](./interaction-replay)。                                                                                                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/testing/native`             | NativeScript，测试        | [受控 driver 与原生回放 adapter](./interaction-replay)。                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/inspector`                  | NativeScript，开发环境    | [`createMotionInspector`](./motion-inspector)。                                                                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/shared-navigation`          | NativeScript              | [`sharedNavigation`](./shared-navigation)、[`sharedNavigationEntry`](./shared-gestures) 和 [`resolveListTarget`](./return-targets)。                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/interactive-navigation`     | NativeScript              | [`interactiveNavigation`](./interactive-navigation)（iOS 边缘滑动）和 `interactiveModal`。                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/predictive-back`            | NativeScript，Android 14+ | [`predictiveBack`](./predictive-back)。                                                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/sensors`                    | NativeScript              | [`sensor`](./device-sensors)。                                                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/physics`                    | NativeScript              | [`physicsWorld`](./circle-physics)。                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/shapes`                     | NativeScript              | [`shape` 和 `drawBatch`](./shapes)。                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/rig`                        | NativeScript              | [`rig2d`](./native-composition)。                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/blur`                       | NativeScript              | [`blur`](./blur)。                                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/glass`                      | NativeScript，iOS 26      | [`GlassContainer` 和 `GlassView`](./glass)。                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web`                        | 浏览器 DOM                | [命令式运行时](./web-runtime)；无需安装 NativeScript、Vue 或 React。                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/blur`                   | 浏览器 DOM                | [`blur`](./web-surfaces)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/bottom-sheet`           | 浏览器 DOM                | [`bottomSheet`](./web-platforms)                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/diagnostics`            | 浏览器 DOM                | [`diagnostics`](./web-interactions), [`inspect`](./web-interactions#inspect)                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/effects`                | 浏览器 DOM                | [`conceal`](./web-effects)、[`confetti`](./web-effects)、[`gradient`](./web-effects)、[`gradientText`](./web-effects)、[`imageEffect`](./web-effects)、[`liquid`](./web-effects)、[`loader`](./web-effects)、[`particles`](./web-effects)、[`reveal`](./web-effects)、[`shimmer`](./web-effects)、[`symbolEffect`](./web-effects) |
| `@rafaelaugusto/jolt/web/engine`                 | 浏览器 DOM                | [`fullEngine`](./web-runtime#full-engine)                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/gesture-sheet`          | 浏览器 DOM                | 仅指针手势的 [`bottomSheet`](./web-native-scrolling#entries)                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/value-drag`             | 浏览器 DOM                | [`dragValue`](./web-gestures#drag)                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/gestures`               | 浏览器 DOM                | [`drag`](./web-gestures)、[`dropZones`](./web-gestures)、[`gestures`](./web-gestures)、[`pointerFollow`](./web-gestures)                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/interaction`            | 浏览器 DOM                | 由 `interaction` 在运行时中执行的声明式[交互图](./interaction-graphs#web)。                                                                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/glass`                  | 浏览器 DOM                | [`glass`](./web-parity)                                                                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/haptics`                | 浏览器 DOM                | [`haptic`](./web-parity)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/interactive-navigation` | 浏览器 DOM                | [`interactiveModal`](./web-platforms)、[`interactiveNavigation`](./web-platforms)                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/keyboard`               | 浏览器 DOM                | [`followKeyboard`](./web-platforms)、[`onKeyboard`](./web-platforms)                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/layout`                 | 浏览器 DOM                | [`animateLayout`](./web-visual)、[`animateSize`](./web-visual)                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/web/lists`                  | 浏览器 DOM                | [`animateItems`](./web-collections)、[`listChanges`](./web-collections)                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/physics`                | 浏览器 DOM                | [`decay`](./web-orchestration)、[`physicsWorld`](./web-orchestration)                                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/press`                  | 浏览器 DOM                | [`press`](./web-press)                                                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/web/property`               | 浏览器 DOM                | [`property`](./portable-foundations)、[`propertyGroup`](./portable-foundations)、[`renderActivity`](./portable-foundations)                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/reorder`                | 浏览器 DOM                | [`reorder`](./web-gestures)                                                                                                                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/rig`                    | 浏览器 DOM                | [`rig2d`](./portable-composition)                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/scroll`                 | 浏览器 DOM                | [`scrollHeader`](./web-support)、[`scrollLinked`](./web-support)、[`scrollValue`](./web-support)、[`viewportEnter`](./web-support)                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/scroll-sheet`           | 浏览器 DOM                | 仅原生滚动、不含 Web 引擎的 [`bottomSheet`](./web-native-scrolling#entries)                                                                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/scroll-snap`            | 浏览器 DOM                | [`carousel`](./web-native-scrolling#carousel), [`swipeToDismiss`](./web-native-scrolling#swipe)                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/web/sensors`                | 浏览器 DOM                | [`sensor`](./web-parity)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/shapes`                 | 浏览器 DOM                | [`drawBatch`](./portable-foundations)、[`shape`](./portable-foundations)                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/shared-layout`          | 浏览器 DOM                | [`sharedLayout`](./web-interactions)                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/shared-navigation`      | 浏览器 DOM                | [`sharedNavigation`](./web-platforms)、[`sharedNavigationEntry`](./web-platforms)                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/states`                 | 浏览器 DOM                | [`motionBehaviors`](./portable-composition)、[`motionStates`](./portable-composition)                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/stroke`                 | 浏览器 DOM                | [`drawPath`](./web-orchestration)                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/text`                   | 浏览器 DOM                | [`animateText`](./web-effects)、[`rollTo`](./web-effects)                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/timeline`               | 浏览器 DOM                | [`seekableTimeline`](./web-visual)、[`timeline`](./web-orchestration#groups)、[`withTimelineCues`](./web-visual)                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/values`                 | 浏览器 DOM                | [`bind`](./web-dynamic)、[`motionValue`](./web-dynamic)、[`playbackProgress`](./web-dynamic)、[`springValue`](./web-dynamic)                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/zoom`                   | 浏览器 DOM                | [`zoomable`](./web-parity)                                                                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web/vue`                    | Vue 3 DOM                 | [Vue Web](./web-vue)；需要 `vue ^3.5.0`。                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/react`                      | React NativeScript        | [`useAnimate` 和 `usePress`](./frameworks)；需要 `react`。                                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/svelte`                     | Svelte Native             | [`animate` 和 `press` action](./frameworks)；需要 `svelte`。                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/solid`                      | Solid（DOMiNATIVE）       | [`animate` 和 `press` 指令](./frameworks)；需要 `solid-js`。                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/angular`                    | NativeScript Angular      | [动画、按压和存在指令](./frameworks)；需要 `@angular/core ^22.2.4`。                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/audio`                      | NativeScript              | [`audioCue`](./interaction-depth)。                                                                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/scene`                      | Web、NativeScript、Node   | 在任意时刻采样整份动效文档：[`createScene`](./sampled-scenes)。                                                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/scene/stage`                | Web、NativeScript、Node   | 用跟随、空间规则、摄像机和音频编排可采样场景：[`stageScene`](./directed-scenes)。                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/scene/record`               | Web、NativeScript、Node   | 把捕获的数值变成可编辑的动效文档：[`createRecorder`](./motion-recording)。                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web/audio`                  | 浏览器 DOM                | [`audioCue`](./interaction-depth)。                                                                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/web/record`                 | 浏览器 DOM                | 录制 DOM 元素的动作：[`recordElements`](./motion-recording#web)。                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/vite`                       | 构建（Node）              | Vite 插件 [`jolt`](./compile)：把 `v-motion` 编译为 CSS，静态 `animate()` 调用不再需要运行时。                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/webpack`                    | 构建（Node）              | 适用于 Web 和 NativeScript 的 [`JoltWebpackPlugin`](./compile)。                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/compiler`                   | 构建（Node）              | 插件使用的[编译函数](./compile)，例如 `planWebMotion` 和 `nativeCurveTables`。                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/compiled`                   | NativeScript              | [`registerCurveTables`](./compile)，由 webpack 插件生成的模块调用。                                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/web/compiled`               | 浏览器 DOM                | 由编译后代码导入的 [`play`、`compiledRuntime` 和 `inViewFallback`](./compile)。                                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/web/inspector`              | 浏览器，开发环境          | [`createMotionInspector`](./portable-tools)。                                                                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/web/testing`                | 浏览器，测试              | [trace 与回放](./portable-tools)。                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/react`                  | React DOM                 | [Hooks](./web-frameworks)；需要 `react`。                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/angular`                | Angular                   | [指令](./web-frameworks)；需要 `@angular/core ^22.2.4`。                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/svelte`                 | Svelte                    | [Action](./web-frameworks)；需要 `svelte`。                                                                                                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/solid`                  | Solid                     | [指令](./web-frameworks)；需要 `solid-js`。                                                                                                                                                                                                                                                                                       |

peer 版本范围和已测试的框架组合见[框架版本兼容性](#framework-versions)。

NativeScript 和 NativeScript-Vue 在包级别为可选 peer，以避免 Web 消费者安装它们。使用相应原生入口时仍必须安装。缺少 peer 的解析错误会明确指出 `@nativescript/core` 或 `nativescript-vue`；请在原生应用中安装所指依赖。Web 应用必须导入 `/web`，SSR 也一样。根入口和 `/vue` 不会自动切换平台。

桌面入口没有 peer dependency。`appKitMotion(view, options?)` 使用宿主提供的 AppKit 与 QuartzCore 全局对象，`windowsMotion(element, Windows, options?)` 以参数形式接收 `Windows` 命名空间；已测试的运行时为 `@nativescript/macos-node-api 0.5.0-beta.0` 和 `@nativescript/windows-napi 1.0.0-beta.20`。两者默认使用 `timeScale: 1`、`reducedMotion: 'user'` 和 `origin: 'center'`；过渡的默认值见 [API 参考](./api#desktop-entries)。

Web API 提供 document 所有的 runtime，包含有限播放、连续运动、滚动及类型，不公开 driver 注册、内部诊断或可移植组件引用。`/core` 和内部实现路径未导出；所有可导入的入口见[上方表格](#entries)。浏览器 API 需要 DOM 类型，但其可达声明不需要原生 globals。坐标使用 CSS 像素，旋转使用度，缩放使用倍率。能力、清理和 CSS 所有权限制见[Web 有限播放](./web-runtime)。

[安装包消费者检查](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/package-consumers.md)覆盖 Vite 开发/生产、SSR、NodeNext/Bundler 类型和现有原生入口。可选 Vue Web 入口已有独立 tarball 消费者，验证类型、直接/Vite SSR，以及开发和生产构建中的真实进出场与按压。

## 核心与完整引擎 {#full-engine}

`@rafaelaugusto/jolt` 的 `animate()`、`set()`、`stop()`、preset、弹簧、序列和时间线运行在核心上：平移、缩放、旋转、不透明度和颜色。[分层](./layers)、[路径](./paths)、[`haptic` 选项](./haptics)以及[圆角、边框与阴影](./decorations)运行在完整引擎上。在第一个用到它们的动画之前调用一次 `fullEngine()`：

```ts
import { fullEngine } from '@rafaelaugusto/jolt/engine'

fullEngine()
animate(card, { borderRadius: 24 }, { haptic: 'light' })
```

没有它时，这些选项会抛出提到 `fullEngine()` 的错误，并且不会中断正在播放的动画。按需调用的 `haptic()`、`press()` 和其他入口无需它；传给 `press()` 的分层、装饰属性或 `haptic` 选项，以及绑定到装饰属性的 motion value，仍然需要它。

一次 `animate()` 调用打包后在 iOS 上为 18.5 KB gzip，在 Android 上为 17.2 KB，此前为 30.2 KB；完整引擎另增约 9 KB。NativeScript 的打包器会定义 `__ANDROID__`，从而把另一个平台的驱动排除在构建之外。未定义它的打包器会保留两个驱动：21.6 KB。

`press()`、运动值和滚动联动同样无需完整引擎。`benchmarks/size/fixtures` 中的体积 fixture 用 `npm run size:check` 测量每种用法，单位为 KB gzip，依次为 iOS、Android 以及保留两个驱动的构建。框架适配器过去通过私有运动作用域引用了所有功能的代码，又通过一次类型检查引用了数值模块，因此只用一次按压的组件也要为全部功能付出体积：

| 用法                                           | Fixture                |               现在 |               之前 |
| ---------------------------------------------- | ---------------------- | -----------------: | -----------------: |
| `press(button, { scale: 0.96 })`               | `native-press`         | 20.4 / 19.4 / 23.9 | 20.4 / 19.4 / 23.8 |
| `motionValue`、`springValue` 和 `bind`         | `native-values`        | 28.9 / 27.9 / 32.3 | 28.8 / 27.9 / 32.2 |
| 一个 `scrollLinked` 进度条                     | `native-scroll`        | 33.5 / 32.6 / 37.0 | 33.5 / 32.6 / 36.9 |
| 来自 `@rafaelaugusto/jolt/vue` 的 `v-press`    | `native-vue-press`     |               24.2 |               59.1 |
| `useMotionValue` 和 `useBinding`               | `native-vue-values`    |               32.6 |               61.7 |
| `useScrollValue` 和 `useBinding`               | `native-vue-scroll`    |               33.5 |               62.8 |
| 来自 `@rafaelaugusto/jolt/react` 的 `usePress` | `native-react-press`   |               25.0 |               58.5 |
| Svelte 的 `press` action                       | `native-svelte-press`  |               24.9 |               58.3 |
| Solid 的 `press` 指令                          | `native-solid-press`   |               25.0 |               58.5 |
| `JoltPressDirective`                           | `native-angular-press` |               25.9 |               59.3 |

### 升级 {#upgrading}

使用分层、`path`、`haptic` 选项或装饰属性的应用，把上面两行加到启动代码中，例如 `app.ts`。其他无需改动。

## iOS 上的 ProMotion {#promotion-on-ios}

在 iOS 15 及更高版本上，Jolt 为其原生动画请求高达 120 Hz，并受视图屏幕的限制。要允许 iPhone 上的速率高于 60 Hz，请将其添加到 `App_Resources/iOS/Info.plist` 的根 `<dict>` 中并重建应用程序：

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

这只是首选刷新率，并不保证固定帧率。iOS 可能因功耗、温度或辅助功能而选择较低的刷新率。较早的 iOS 版本保持原有行为，60 Hz 屏幕则使用 60 Hz 的首选值。参见 [Apple 的 ProMotion 指南](https://developer.apple.com/documentation/quartzcore/optimizing-iphone-and-ipad-apps-to-support-promotion-displays)。

曲线采样点与屏幕显示帧是两个概念：Core Animation 会按屏幕选定的刷新率，在 Jolt 的采样点之间插值。仅为了以 120 Hz 渲染，并不需要增加采样点。

缓慢的循环和淡入淡出不需要最高帧率。[`configure({ frameRate: 'motion' })`](./configure#frame-rate) 可让每个动画在运动允许时请求 60 或 30 Hz。

## 第一部动画 {#first-animation}

```vue
<script setup lang="ts">
import { ref } from 'nativescript-vue'
import { animate } from '@rafaelaugusto/jolt'

const card = ref()
const open = () => animate(card.value, 'popIn')
</script>

<template>
  <GridLayout ref="card" @tap="open" />
</template>
```

## 演示应用程序 {#the-demo-app}

存储库在 [`demo/`](https://github.com/rafaelaugustos/jolt/tree/main/demo) 中提供了一个 NativeScript-Vue 应用程序，其中包含每个预设、球上的三个弹簧，您可以在启动时中断、交错、按下效果、循环和序列。

安装 [NativeScript CLI](https://docs.nativescript.org/setup/) 后：

```sh
npm install
npm run dev        # builds Jolt in watch mode

cd demo
npm install
ns run ios         # or: ns run android
```

## 框架版本兼容性 {#framework-versions}

可选的对等依赖支持 Solid `^1.9.18 || ^2.0.0` 和 Svelte `^4.2.20 || ^5.0.0`。请根据下表中测试过的组合选择绑定。

| 消费者                         | 已测试组合                                                                                                         | 支持入口                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Solid Native 2，命令式 API     | Solid 2.0.0、community renderer 2.0.1、DOMiNATIVE 0.1.3、universal/compiler 2.0.0、NativeScript 9.1.3；Node 22.12+ | `@rafaelaugusto/jolt` 及原生子入口；组件负责销毁            |
| 稳定 Svelte Native，命令式 API | Svelte 4.2.20、community renderer 1.0.32、NativeScript 8.9.9                                                       | `@rafaelaugusto/jolt` 及原生子入口                          |
| 无 renderer 的 Svelte 4        | Svelte 4.2.20 与 NativeScript 9.1.3                                                                                | 正常命令式安装也通过                                        |
| 原生绑定                       | Solid 1.9.18；Svelte 4.2.20                                                                                        | `/solid` 保留 Solid 1 生命周期；`/svelte` 保留原生 actions  |
| Web 绑定                       | Solid 1.9.18；Svelte 5.57.3                                                                                        | `/web/solid` 与 `/web/svelte`；扩大安装范围不扩大此测试矩阵 |

Solid 2 改变了 effect 契约。`/solid` 与 `/web/solid` 会在创建绑定资源之前拒绝该 runtime，并引导使用原生或 Web 命令式 API。本修复不移植 Solid 绑定。Svelte Native 1.0.32 本身固定 Core 8.9.9；其 Core 9 兼容性属于 renderer，与 Jolt peer 独立。

干净的打包测试使用正常 npm 解析，检查命令式类型并生成 iOS/Android 生产 bundle，确认未使用的 Jolt 框架绑定没有进入 bundle。这不证明新 renderer 的运行时验收。已有录像保留原来的版本及平台标签。参见[软件包验收报告](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/native-peers.md)。
