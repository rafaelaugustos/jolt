# 折叠页眉 {#one-scroll-a-complete-page}

`scrollHeader()` 将 Core ListView 连接到测量的英雄、视差图稿、紧凑的工具栏和一个固定部分。在双语预览中打开 **滚动**：八十个循环播放的曲目、带有更高标题的异步加载封面、在视口上方插入和原生滚动到项目控件。

自 **0.1.0-rc.1** 起可用。重建原生应用程序。

<Clip :autoplay="false" name="android-same-turn-anchor" caption="Android API 36 模拟器。直接在顶部插入和通过受保护的刷新插入时，高亮卡片在视口中的位置均保持不变。" />

<Clip name="scroll-header-ios" caption="iOS 26.2模拟器，英文：真实拖动、过度滚动拉伸、反转、猛击、更高的封面/标题、插入和程序化返回。原速度；模拟器的正确性，而不是真机的性能。" />
<Clip name="scroll-header-ios-pt" caption="iOS 模拟器，葡萄牙语：与实际操作系统输入和翻译控件相同的原生组成。" />
<Clip name="scroll-header-android" caption="Android 16 模拟器，英语：真正滚动循环行、锚定布局更改和原生滚动到项目。此适配器使用普通 Android 过卷，无装饰英雄拉伸。" />
<Clip name="scroll-header-android-pt" caption="Android 模拟器，葡萄牙语：实际输入与葡萄牙语页面相同。触摸指示器显示真实手势；素材未加速。" />
<Clip name="scroll-header-lifecycle-ios" caption="iOS 26.2 模拟器，英文：更高的封面、原生列表卸载与重新加载、横竖屏旋转、惯性滚动中离开及重新进入页面。真实系统输入，原速播放；不代表真机性能。" />
<Clip name="scroll-header-lifecycle-android" caption="Android 16 模拟器，英文：保持滚动位置的封面尺寸变化、卸载与重新加载、旋转、快速滑动后离开及返回后继续滚动。通过 ADB 注入真实输入，原速播放；仅验证模拟器行为。" />

## 构建支持的布局 {#build-the-supported-layout}

使用单个平面 **核心ListView**，使用不可访问的间隔符作为第 0 行，并在其后使用固定高度的数据行。该列表填充有界的 GridLayout。按顺序将保留的英雄、部分和工具栏绘制为兄弟姐妹。美术作品和扩展标题属于英雄；紧凑的标题属于工具栏。不要将此列表包装在垂直的 ScrollView 中。

```ts
import { scrollHeader } from '@rafaelaugusto/jolt'

const page = scrollHeader(list, {
  header,
  artwork,
  title,
  toolbar,
  toolbarTitle,
  section,
  rowHeight: 76, // DIPs; every data row has this height
  setSpacerHeight(height) {
    spacerHeight = height
    list.refresh()
  },
  keys: () => tracks.map((track) => track.id), // excludes the spacer
  parallax: 48,
  titleFade: [0, 0.7], // fractions of the measured collapse range
  toolbarFade: [0.55, 0.95],
  stretch: true, // iOS; Android has a no-stretch fallback
  onState(state) {
    // Phase/layout boundaries, never an animation-frame driver.
    console.log(state.phase)
  },
})

await page.remeasure()
await page.preserveAnchor(() => {
  tracks.unshift(newTrack)
  list.refresh()
})
page.scrollToItem(35, true) // data index, excluding the spacer
page.scrollToTop(true)
// When the screen is no longer owned:
page.dispose()
```

行模板实际上必须强制其大小。当列表具有自动行大小调整功能时，Core 9.1.3 Android 会重置根单元格的 `height`：将根单元格的 **minHeight 和 maxHeight** 设置为固定行高，并将间隔符的最小/最大值设置为 `spacerHeight`。保持 ListView 自己的 `rowHeight` 自动，这样第 0 行可以有不同的高度。不要添加垂直行边距。该适配器在其偏移数学中包括 Android 分隔像素和物理像素舍入。

请参阅完整的 [Vue 屏幕](https://github.com/rafaelaugustos/jolt/blob/main/demo/src/components/ScrollHeaderLab.vue) 和 [回收单元模板](https://github.com/rafaelaugustos/jolt/blob/main/demo/src/showcase/scroll-header-cells.ts)。该组合提供了运动和滚动几何形状；该应用程序拥有数据、模板、图像和路线。覆盖背景应该传递除控件之外的触摸；该参考使用 `isPassThroughParentEnabled` 和非交互式装饰标签。

## 下拉刷新

添加 `onRefresh`，并使用 **ScrollHeaderSurface** 作为列表和覆盖层现有的父容器。它继承 Core GridLayout；Android 使用它协调顶部手势，不替换 Core 的触摸或列表项监听器。无需另一个 ScrollView 或第三方刷新容器。`keys()` 必须稳定且唯一。

```ts
import { ScrollHeaderSurface, scrollHeader } from '@rafaelaugusto/jolt'

// Vue: registerElement('ScrollHeaderSurface', () => ScrollHeaderSurface)
// Use this GridLayout subclass as the existing list/overlay parent.
const page = scrollHeader(list, {
  // ...the measured header, toolbar, section and spacer options above
  keys: () => tracks.map((track) => track.id),
  async onRefresh(refresh) {
    const latest = await loadTracks()
    await refresh.commit(async () => {
      tracks = latest
      list.refresh()
      // Vue: await nextTick() after changing reactive data.
    })
  },
  onRefreshError(error) {
    showRetryMessage(error)
  },
  refreshThreshold: 80, // DIPs
})

await page.refresh() // the same action from a button
page.cancelRefresh()
```

在顶部下拉超过阈值后松手开始刷新；提前松手取消手势。原生圆环显示进度与加载状态，减少动态效果时显示静态圆弧。iOS 观察列表已有的 pan 和回弹；Android 仅拦截顶部向下拖动。普通滚动和列表项激活仍由列表处理。已有的 iOS `refreshControl` 会被拒绝，其他刷新容器不在支持范围内。

进行中的 `refresh()` 调用共享同一个 promise：成功返回 `true`，失败、取消或不可用时返回 `false`。`onRefreshError` 处理错误，下一次下拉可以重试。示例使用带异步延迟的本地数据，不访问网络。

先加载数据，再调用 `refresh.commit()`。提交时捕获当前稳定键锚点，因此加载期间滚动不会回到请求开始时的位置。在顶部则显示新首行。等待 commit 以及回调中的框架渲染，与其他 `preserveAnchor()` 更新串行执行。先同步修改数据，再等待渲染。取消不能撤销应用修改或中断应用的 I/O。

暂停、后台、列表卸载、替换、销毁或 `cancelRefresh()` 会使请求失效并停止指示器。`refresh.cancelled` 表示取消；迟到的 `commit()` 返回 `false`，不执行回调。控制器重新激活后可开始新请求。`state.refresh` 为 `idle`、`pulling`、`armed` 或 `refreshing`，无需逐帧 JavaScript 回调。

<Clip name="scroll-header-refresh-ios" caption="实体 iPhone 17 Pro，iOS 27.2，英文界面：真实下拉松手、原生加载、失败重试、加载期间滚动并保持当前位置、减少动态效果及短列表和空列表。XCTest 原生录屏，原速，本地示例数据；非帧率测试。" />
<Clip name="scroll-header-refresh-android" caption="Android 16 / API 36 模拟器，英文界面：真实 ADB 手势、单个更新、失败重试、加载期间保持行位置、减少动态效果及短列表和空列表。原速，触摸标记来自真实输入；仅验证模拟器功能。" />

### 指示器的颜色、自绘与播报 {#refresh-indicator}

**自 0.1.0-rc.19 起提供。** 圆环的颜色是选项，可以在不重建控制器的情况下更改：

```ts
const page = scrollHeader(list, {
  // ...
  refreshIndicator: { color: '#D7EDA8', backgroundColor: '#10261F' },
  refreshAnnouncements: {
    started: '正在刷新',
    succeeded: '列表已更新',
    failed: '刷新失败',
  },
})

// 切换主题时调用。省略的颜色保持原值。
page.setRefreshIndicator({ color: '#193D34', backgroundColor: '#F4F0E7' })
```

`color` 绘制圆环，`backgroundColor` 绘制其后的圆盘。两者都接受 CSS 颜色字符串或 Core 的 `Color`；默认值仍为 `#F4F0E7` 上的 `#193D34`。`setRefreshIndicator()` 会重绘现有圆环，不会重建控制器，也不会打断正在进行的刷新。

`refreshIndicator: false` 或 `setRefreshIndicator(false)` 会隐藏原生圆环，手势、阈值和刷新生命周期保持不变。`state.pull` 是当前下拉距离，单位为 DIP。圆环隐藏时，该值每次变化也会调用 `onState`，应用可以根据 `state.pull`、`refreshThreshold` 和 `state.refresh` 绘制自己的指示器：

```ts
scrollHeader(list, {
  // ...
  refreshIndicator: false,
  refreshThreshold: 80,
  onState(state) {
    mark.text =
      state.refresh === 'refreshing'
        ? '正在刷新…'
        : state.refresh === 'armed'
          ? '松手刷新'
          : state.pull > 0
            ? `下拉 ${Math.round((state.pull / 80) * 100)}%`
            : ''
  },
})
```

这些回调在 JavaScript 线程上运行，每个下拉采样一次。原生圆环可见时，`onState` 仍然只报告状态切换。

<Clip name="scroll-header-indicator-android" caption="Android 16（API 36）模拟器：默认圆环、原地换色的圆环，然后是 refreshIndicator: false 与应用自绘的标记。真实 ADB 输入，原始速度。" />

<Clip name="scroll-header-indicator-ios" caption="iPhone 17 Pro 模拟器，iOS 26.2：同样的三种状态，均由演示的启动参数通过 owner.refresh() 触发。不涉及下拉手势或手指。" />

#### 屏幕阅读器会读出什么 {#refresh-announcements}

圆环只是装饰，对辅助技术隐藏，Jolt 也不会替应用决定措辞。未设置 `refreshAnnouncements` 时，刷新开始或结束时 VoiceOver 和 TalkBack 都不会朗读任何内容。提供的每段文本都会作为原生播报发出：

| 文本        | 朗读时机                                           |
| ----------- | -------------------------------------------------- |
| `started`   | 下拉超过阈值后松手，或 `refresh()` 发起请求。      |
| `succeeded` | `onRefresh` 正常完成。                             |
| `failed`    | `onRefresh` 抛出或拒绝，在 `onRefreshError` 之后。 |

取消时不播报。播报在 iOS 上使用 `UIAccessibilityAnnouncementNotification`，在 Android 上使用 `announceForAccessibility`，只有屏幕阅读器运行时才会朗读。希望自行播报的应用可以在相同的时机调用 Core 的 `view.accessibilityAnnouncement(text)`：`onRefresh` 开始时、`commit()` 之后以及 `onRefreshError` 中。下拉需要屏幕阅读器用户不一定能完成的手势，因此请保留一个调用 `refresh()` 的按钮。

#### Web {#refresh-web}

Web 的 [`scrollHeader`](./web-gestures#header) 不绘制指示器，因此没有可以改色或隐藏的内容。`header.state.pull`（CSS 像素）和 `header.state.refreshing` 描述下拉状态；页面自行绘制指示器并用 CSS 设置样式。播报来自页面自己的实时区域：

```html
<p id="refresh-status" role="status" aria-live="polite"></p>
```

```ts
scrollHeader(scope, scroller, {
  // ...
  async onRefresh(context) {
    status.textContent = '正在刷新'
    const next = await fetchRows()
    const done = await context.commit(() => replaceRows(next))
    if (done) status.textContent = '列表已更新'
  },
  onRefreshError() {
    status.textContent = '刷新失败'
  },
})
```

## 偏移、几何形状和锚点 {#offset-geometry-and-anchors}

布局后测量英雄高度；工具栏提供其最小高度。显式 `expandedHeight` 和 `minimumHeight` 会覆盖这些测量值。折叠范围为`expanded − minimum`，第0行占据`expanded + section`。该部分从英雄的底部移动到工具栏的底部。一旦固定，滚动将继续浏览虚拟列表，而无需第二个滚动所有者。

规范偏移量位于 DIPs 中。 iOS 使用 `contentOffset.y + adjustedContentInset.top`，包括负反弹。 Android 从第一个可见行的索引和顶部、填充、间隔高度和行/分隔符步幅派生。将兄弟覆盖层保留在与列表相同的安全区域调整父级中。第一个适配器不需要在该视口内添加额外的应用程序拥有的顶部内容插入/填充；它不会获取系统栏的所有权或更改列表的插入。

页头折叠后，偏移量随折叠范围（`expanded − minimum`）的变化而调整，使同一行与固定工具栏和分区底部的距离保持不变。增高的紧凑标题不会遮住该行。部分展开时，通过间隔行高度差保持数据行的屏幕位置。在最顶部，偏移量保持为零。 `preserveAnchor()` 另外遵循固定部分下方第一行的稳定键。如果该键消失，它将使用最近的幸存数据索引。偏移量限制在实际内容范围内；因此，短/空内容可以返回到顶部。变更是序列化的；等待一项更新后再开始另一项更新。对于反应性数据，请在回调内等待框架更新。页面顶部插入有意显示新的第一项。

`remeasure()` 也在相关布局事件上运行，包括环绕和旋转。 `pause()` 断开滚动源； `play()` 对其当前位置进行采样。列表卸载会释放原生侦听器和图表，并且重新加载会附加新的所有者。 `dispose()` 恢复拥有的变换、剪辑、可访问性和委托所有权，以及 `originalSpacerHeight`（默认为零）。当合成拥有这些相同的覆盖属性时，不要从另一个控制器对它们进行动画处理。

`remeasure()` 返回的 Promise 会等待测量期间新请求的布局更新完成。如果列表卸载取消了测量，Promise 会拒绝；列表再次加载时仍会自动重新连接。只有原生滚动位置恢复完成后，`ready` 才为 true。在 iOS 上，适配器还会为此扁平列表禁用分区页眉和页脚的自动高度估算，并在释放时恢复原值；如果应用已更改这些值，则保留应用的设置。

## 放大系统字体与长标题 {#large-system-text-and-long-titles}

示例通过 `iosAccessibilityAdjustsFontSize` 启用 iOS Dynamic Type。Android Activity 处理 `fontScale` 配置变化；Activity 更新资源后，页面重新应用现有 Label 的 SP 字号，复用单元格时也执行此操作。这保留了 Android 自身的非线性字体缩放。页面卸载时移除监听器并取消待执行的更新。这些是应用的配置选择，`scrollHeader()` 不修改全局设置。

页头测量完整内容，即使内容高于视口。已有的有界父容器裁剪原生内容，ListView 的间隔行提供滚动范围。由于父容器已经处理安全区域，页头子视图忽略 iOS 额外的安全区域扩展。紧凑标题可以换行，控件高度根据内容确定，序号和时长列随文字变宽。数据行仍固定为 76 DIP：过长曲目名使用单行省略号，无障碍标签保留完整名称。仍不支持可变高度数据行。

Release 检查更改并恢复真实系统字号，同时让第 36 首曲目保持在固定分区下方。还验证封面/标题更换、回到顶部、拖动、跳转、点击复用行，以及离开后原生源和节点计数归零。iOS 使用 `large` → `accessibility-medium`；Android 使用 `font_scale` 1 → 2。这不能证明所有字号或 其他阅读器与字体配置都已通过验证。

<Clip name="scroll-header-large-text-ios" caption="iOS 26.2、iPhone 17 模拟器，英文界面：真实系统字体放大、长标题换行、曲目位置保持、拖动、原生跳转/点击及恢复。原速录制，仅为模拟器验证。" />
<Clip name="scroll-header-large-text-android" caption="Android 16 / API 36 模拟器，英文界面：实际 font_scale 1 → 2 → 1、紧凑标题换行、复用行位置保持、拖动与精确原生跳转。真实 ADB 输入、原速录制，不代表真机性能。" />

## 滚动到某一项 {#scroll-to-item}

```ts
header.scrollToItem('message-42', true)
header.scrollToItem(3)
```

`scrollToItem(item, animated?)` 接受数据索引，也可以像 Web 一样接受 `keys()` 返回的稳定键。已发出滚动请求时返回 `true`；键不存在或组合尚未就绪时返回 `false`。无效的索引仍然抛出 `RangeError`，在没有键的组合上传入键会抛出 `TypeError`。该项会停在固定的工具栏和分区下方。开启减弱动态效果时，带动画的滚动会变为立即完成。

## 屏幕阅读器 {#screen-readers}

原生适配器仅在即将隐藏的标题或工具栏拥有焦点时，才在展开标题和紧凑标题之间转移无障碍焦点。阅读其他控件时滚动列表不会把焦点拉回标题。被遮挡的封面、未启用的标题和工具栏控件退出无障碍树；完全被遮挡的已实例化行在重新显示前也会被排除。释放适配器时恢复其管理的属性。

示例显式启用标题和按钮语义，隐藏装饰图片及诊断信息，并通过 Core ListView 的 `itemTap` 激活复用行。iOS 原生单元格使用当前曲目的标签和标识符。覆盖层容器提供三指滚动操作及明确的阅读顺序。Jump 命令将 VoiceOver 焦点移到目标曲目。覆盖层的 `accessibilityHidden="false"` 避免将启动画面继承的临时隐藏状态保存为初始状态；进入期间，不可访问的祖先视图仍会隐藏整个页面。

自定义标题和工具栏淡入淡出区间应保持重叠，使整个过渡期间都有可见标题能够接收焦点。

<Clip name="scroll-header-voiceover-ios" caption="iPhone 17 Pro 真机，iOS 27.2，英文界面：真实 VoiceOver 焦点、三指滚动、标题切换、曲目导航与激活及返回。XCTest 原生录屏，原速播放，无语音音轨；另行验证语音输出和原生焦点。仅验证功能，不用于帧率测试。" />
<Clip name="scroll-header-talkback-android" caption="Android 16 / API 36 模拟器，英文界面：真实 TalkBack、双指滚动、标题切换、双击激活复用的第 36 首曲目、触摸探索及返回封面。原生录屏，原速播放，无语音音轨；不代表 Android 真机性能。" />

这些测试仅覆盖参考平面列表和录像中的文字大小，不涵盖所有阅读器设置、转子模式、字体大小或第三方列表适配器。复现步骤与原生证据见[验证记录](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/scroll-header.md#screen-readers-2026-10-31)。

## 原生输入和限制 {#native-inputs-and-limits}

在 iOS 上，KVO 观察涡旋几何形状。每个列表的委托代理提供精确的间隔/数据高度并转发 Core 的其他委托方法，防止估计高度校正在刷新期间移动锚点。如果代理仍然拥有它，则处置将恢复以前的委托。 Android 观察原生滚动/布局更改，而无需替换 Core 的适配器、滚动侦听器或项目回调。这两个平台都没有添加 JS 滚动处理程序。两者都会更新现有的本地实时值图； JS 用于设置、布局/数据更改、生命周期和粗略状态回调。单元实现/绑定仍然正常 Core ListView 工作，并且可能会进入 JS。

`state` 是具有 `offset`、`phase`、原生 `updates`、语义 `callbacks` 和可见/总行数的按需快照。可选的 `diagnostic` 标签显示那些没有 JS 框架更新的原生计数。这是诊断仪器，而不是性能保证。特别是，Android 的 JS 和视图工作共享 UI 线程：此 API 无法使滚动不受 UI 线程阻塞的影响。

Reduce Motion 保持固定和滚动，禁用装饰性视差/拉伸，使用立即标题切换并禁用动画编程滚动。一次只有一个游戏参与辅助功能。固定高度数据模板的大小必须适合应用程序选择的大文本比例；第一个适配器不支持可变高度数据行。

| 组合                                               | 第一份适配器合同                                                |
| -------------------------------------------------- | --------------------------------------------------------------- |
| 核心 9.1.3 扁平 ListView，1 个垫片和固定数据行     | 两个平台都支持参考                                              |
| 短/空数据                                          | 真实内容程度；没有强制幻像滚动空间                              |
| iOS 反弹                                           | 可选的图稿拉伸；原生列表拥有手势                                |
| Android 过度滚动                                   | 平台边缘行为，无装饰英雄拉伸                                    |
| 下拉刷新                                           | 支持内置 `onRefresh` 与 ScrollHeaderSurface；不支持外部刷新容器 |
| 核心分段/粘性标题/搜索模式                         | 被拒绝；该组合拥有固定几何体                                    |
| 其他列表插件、可变数据行、嵌套垂直滚动、分页选项卡 | 不支持；没有静默的 JS 回退                                      |

[原生验证和复现说明](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/scroll-header.md)记录了验证步骤。真机性能测量、其他阅读器与字体配置以及其他刷新适配器不属于本次交付范围；其余工作由 #116 跟踪。

## 保留已挂载视图的 Core ScrollView {#retained-scrollview}

**自 0.1.0-rc.10 起可用。**新增重载接受已有的纵向 Core `ScrollView`（包括子类），其内容须为 `LayoutBase`。页头、图片、标题、紧凑工具栏/标题和固定分区使用上面组合中的兄弟/后代视图。`items()` 提供稳定字符串键和实际行视图，行高可以不同。无需 ListView 占位行或另一个滚动引擎。

内容需要以 DIP 为单位的非负数值 `paddingTop`。Jolt 在此添加测量后的页头/分区空间，并在释放时仅恢复仍由其拥有的写入。最多支持 1000 个不同的已挂载行，必须按顺序排列、互不重叠且属于内容后代。这不提供虚拟化。

```ts
import { scrollHeader } from '@rafaelaugusto/jolt'
const headerMotion = scrollHeader(scrollView, {
  header,
  artwork,
  title,
  toolbar,
  toolbarTitle,
  section,
  items: () =>
    tracks.map((track) => ({ key: track.id, target: rowViews.get(track.id)! })),
  async onRefresh(context) {
    const incoming = await loadTracks()
    if (context.cancelled) return
    await context.commit(async () => {
      tracks = incoming
      await nextTick()
    })
  },
})
await headerMotion.preserveAnchor(async () => {
  tracks = [newTrack, ...tracks]
  await nextTick()
})
// headerMotion.scrollToItem(7); headerMotion.dispose()
```

在视图加载并完成布局后连接。在 `preserveAnchor`/`commit` 中等待渲染器协调；锚点被删除时回退到仍存在的位置。现有的刷新取消、错误/重试、暂停、后台、卸载及减少动态效果规则继续适用。滚动观察、下拉识别和逐帧更新由 Jolt 原生代码处理。应用负责加载/错误展示，并须在额外 await 后写入前检查 `cancelled`。此示例可与[已挂载行排序](./reorder#retained-rows)共用 ScrollView。

<Clip name="retained-scroll-ios" caption="iPhone 17 模拟器，iOS 26，英文 Vue 演示：通过真实 XCTest 操作展示滚动、不同高度行的带键插入、原生手柄拖放及带提交保护的下拉刷新。原速播放；仅验证模拟器正确性。" />

<Clip name="retained-scroll-android" caption="Android 16 / API 36 模拟器，英文 Vue 演示：真实系统触摸展示折叠、保持锚点的插入、已挂载行排序和原生下拉刷新。Debug 应用使用生产版 JavaScript，原速播放；不代表实体设备性能。" />

## 当前模拟器验收 {#current-emulator-acceptance}

根据维护者的要求，2026-11-03 候选版本在 iOS Simulator 和 Android Emulator 中重新验证中断、返回、旋转、大字体和资源清理。重复的原生交互还保留了进程内存样本。30 轮滚动显示分配与回收，而非单调增长；有限样本不能证明没有内存泄漏。[原始结果与限制](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/acceptance-2026-11-03/README.md)。此候选版本尚未通过物理设备验收。

## SwiftUI {#swiftui-refresh}

将 `JoltHeaderRefresh` 传入控制器。iOS 使用超出顶部的实际滚动距离（点）。超过阈值后松手会开始一个异步任务，松手前回到阈值以内会取消手势。macOS 通过按钮调用 `start()`。运行中可更换 `tint`，设为 nil 可隐藏圆环。为 VoiceOver 提供本地化的开始及结束播报。减少动态效果时圆环静止。暂停、卸载或销毁都会取消任务。Web 页头使用现有的下拉刷新接口。

```swift
let refresh = try JoltHeaderRefresh(threshold: 64, tint: .teal,
    announcements: ("Refreshing trails", "Trails updated")) { await reload() }
let header = try scope.retain(JoltScrollHeaderController(geometry: geometry, refresh: refresh))
```

<Clip name="swiftui-refresh-ios" :autoplay="false" caption="iOS 模拟器 · 触摸. 列表刷新，计数器递增，控件可更换或隐藏圆环。录像未包含语音播报。" />

<Clip name="swiftui-refresh-macos" :autoplay="false" caption="macOS · 鼠标. 列表刷新，计数器递增，控件可更换或隐藏圆环。录像未包含语音播报。" />
