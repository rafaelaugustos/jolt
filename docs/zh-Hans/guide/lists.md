# 列表行 {#list-rows}

已包含在 **0.1.0-rc.16** 中。手势/速度与 SwiftUI 扩展见[动效约定](./motion-contracts)；连续交接、CollectionView 与水平/RTL 排序见[集合与滚动](./collections-scroll)。

RC.15（测试版）：新增功能和平台限制请见[组合值、原生滚动、退场与按键列表](./values-scroll-lists)。

在每行设置一个入口 `ListView` 当它滚动到视图中时：

<Clip name="lists-android" caption="Android 上的行随着列表滚动而淡入。" />

```ts
import { animateItems } from '@rafaelaugusto/jolt'

const unlink = animateItems(listView, 'fadeInUp')
```

列表中的每一行都会播放动画，具有与 [`animate()`](./animating) 相同的关键帧、预设和过渡。不在屏幕上的行会立即获取其第一个关键帧，并在列表布局后播放，因此首先不会以完全不透明的方式闪烁。

```ts
animateItems(listView, { opacity: [0, 1], x: [-16, 0] }, { duration: 250 })
animateItems(listView, 'popIn', 'bouncy')
```

每行出现时都会自行动画，因此 `stagger` 没有任何空间可以分隔并被拒绝。

## Recycled rows {#recycled-rows}

列表在滚动时重用一些行视图。当一行被另一个项目重复使用时，Jolt 会停止仍在播放的任何内容，并从第一个关键帧再次开始入口。由您自己的代码启动的行动画的其余部分将保持不变。

对于 `once`，每个数据项仅在第一次出现时才会显示动画。已显示的项目重复使用的行将在最终值处结算：

```ts
animateItems(listView, 'fadeInUp', { once: true })
```

项目通过标识进行跟踪：当您保持相同的引用时，对象将被视为相同的项目，并且原始项目通过其索引来记住。用新对象替换这些项目会再次使它们具有动画效果。

## 其中列出 {#which-lists}

目标是核心`ListView`，或者任何用行的`index`和`view`通知`itemLoading`并通过`eachChildView`列出其实现的行的任何东西，这也是社区CollectionView的契约。分段列表报告带有索引的部分。包装目标（例如 NativeScript-Vue 模板引用）的工作方式与 `animate()` 相同。

## 清理 {#cleanup}

返回值是幂等清理函数：

```ts
unlink() // stop listening and settle every row at its end values
```

卸载列表也会消除该影响，因此缓存的页面在返回时需要新的调用。行在它们显示的值处停止，然后移动到动画将达到的最终值，因此没有行保持半淡入淡出。取决于视图的最终值（例如 `null` 关键帧、相对动画和运动路径）保留在它们停止的位置。

[完整原生示例](recipes.md)

单个行卸载时也会释放入场动画并稳定其拥有的属性。绑定不会将屏幕外的原生单元格一直保留到整个列表卸载。

## 进入 ScrollView 可视区域的视图 {#viewport-enter}

普通 `ScrollView` 里的卡片、分区和时间线条目并不是列表行。`viewportEnter()` 会在每个视图滚动进入可视区域时播放入场动画：

```ts
import { viewportEnter } from '@rafaelaugusto/jolt'

const entrance = viewportEnter(cards, 'fadeInUp', {
  amount: 0.3,
  transition: { type: 'spring', duration: 620, stagger: 70 },
})
```

<Clip name="viewport-enter-ios" caption="iPhone 17 Pro 模拟器，iOS 26.2：演示以代码滚动 ScrollView 时卡片入场，once: false 时返回途中再次播放。不涉及手指。" />

<Clip name="viewport-enter-android" caption="Android 16（API 36）模拟器：同样的卡片在真实 ADB 滑动下入场，once: false 时返回途中再次播放。原始速度。" />

目标可以是视图或 ref。动画可以是关键帧或预设，省略时为 `fadeInUp`。

`stagger` 只在同一次判定中进入的目标之间错开，先后按传入列表中的顺序。单独滚入的目标会立即开始，无论它在列表中排得多靠后；`from` 也在这一次判定内计算。入场开始时已经可见的目标构成第一次判定，彼此之间同样错开。自 0.1.0-rc.20 起，Web 的 `viewportEnter()` 遵循同一规则，每次 `IntersectionObserver` 回调就是一次判定。

<Clip name="web-viewport-arrival-chromium" caption="macOS arm64 上的 Chromium 156，在 Web 生命周期实验页中用鼠标滚轮真实滚动：开始时可见的两张卡片依次错开，单独滚入的卡片立即开始，一起到达的三个方块每隔 160 ms 依次入场。原始速度；滚轮输入，不是触摸。" />

| 选项         | 默认值                   | 含义                                                                                    |
| ------------ | ------------------------ | --------------------------------------------------------------------------------------- |
| `root`       | 最近的 `ScrollView` 祖先 | 要观察的滚动祖先                                                                        |
| `once`       | `true`                   | 只在第一次播放；设为 `false` 时，目标完全离开后再回来会重新播放                         |
| `amount`     | `'some'`                 | 目标需要进入的比例：0 到 1、`'some'` 或 `'all'`                                         |
| `margin`     | `0`                      | 加到 root 边框上的 DIP，可以是一个数字或 `{ top, right, bottom, left }`；负值会缩小范围 |
| `transition` | 无                       | `animate()` 接受的选项或弹簧名称                                                        |
| `disabled`   | `false`                  | 创建时不观察                                                                            |

两个轴都会计算，所以水平 `ScrollView` 的用法相同。比 root 更大的目标按 root 的面积来计算比例。

可见性来自 root 的滚动事件，以及目标及其祖先的布局变化。位置只在布局变化后测量一次，之后与滚动偏移量比较；内容静止时没有定时器，也没有逐帧工作。在入场途中离开的目标会直接停在结束值。

目标卸载时会释放它的监听器，再次加载后会重新观察。把目标移到另一个父视图之后，或者变换在没有布局的情况下改变了它的位置之后，请调用 `refresh()`。句柄还可以读取和控制观察器：

```ts
entrance.pending
entrance.completed
entrance.update({ disabled: true })
entrance.refresh()
entrance.dispose()
```

`pending` 是正在播放的入场数量，`completed` 是已经播放完的目标数量。禁用时会让正在播放的动画停在结束值，并把可见的目标记为已入场。

开启减弱动态效果时，变换会直接跳到最终值，不会有位移；不透明度保留原有时序，与 `animate()` 一致。

动效作用域像管理其他辅助函数一样管理它。挂起时停止观察并让正在播放的动画停在结束值，恢复时重新测量，销毁作用域时一并销毁该入场：

```ts
const scope = motionScope()
scope.viewportEnter(cards, 'fadeInUp', { once: false })
```

可回收的 `ListView` 行仍然使用 `animateItems()`。单位是 DIP；Web 的 `viewportEnter()` 接受 CSS 边距，并通过 `IntersectionObserver` 观察元素。
