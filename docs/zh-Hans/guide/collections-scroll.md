# 集合与连续滚动

## 实测布局与跨列表移动 {#collection-layouts}

RC.18 中的 CollectionView 适配器支持从左到右或从右到左的单行轮播，以及规则的纵向网格。请关闭插件自身的排序并使用稳定的键。拖动、边缘滚动和取消均使用已挂载单元格的几何信息。Core ListView 还支持自动行高，并在结构更新后保持第一个仍然可见的原有行的位置。

在 Web 上，水平视口使用 listChanges 的 axis x，均匀 CSS 网格使用 reorder 的 layout grid。虚拟列表需提供自己的锚点和回收回调。适配器支持扁平列表及规则纵向网格。

为每个来源将 listTransferOptions 传给 dropZones。提供两个列表中唯一的键、目标列表可见行的中心坐标，以及一次更新两个列表的 commit。空目标使用索引零。preview 报告插入位置并在离开时清除。accept 在释放时同步决定是否接受。数据失效时增加 revision，中断时取消，卸载时调用 dispose。也可使用既有的键盘排序或 dropZones.request。

Android 应用需在清单中启用 `android:supportsRtl="true"` 才能显示从右到左的轮播。跨列拖动时，请允许卡片在来源列的边界外绘制。iOS 使用 `clipToBounds = false`，Android 则在卡片经过的容器上同时调用 `setClipChildren(false)` 和 `setClipToPadding(false)`。拖动时将来源列绘制在目标列上方。

```ts
const options = listTransferOptions({
  key: card.id,
  target: destination,
  sourceKeys: () => inbox.map((item) => item.id),
  targetKeys: () => queue.map((item) => item.id),
  centers: measureVisibleDestinationRows,
  revision: () => boardRevision,
  accept: () => queue.length < capacity,
  preview: showInsertionMarker,
  commit: ({ fromIndex, toIndex }) => moveCard(inbox, queue, fromIndex, toIndex),
})
const owner = dropZones(source, options)
// Web: dropZones(runtime, source, options)
```

### 单行轮播

<Clip name="collection-carousel-ios" caption="单行轮播 · iOS 模拟器." />

<Clip name="collection-carousel-android" caption="单行轮播 · Android 模拟器." />

<Clip name="collection-carousel-web" caption="单行轮播 · macOS 上的 Chromium." />

### 从右到左的轮播

<Clip name="collection-rtl-ios" caption="从右到左的轮播 · iOS 模拟器." />

<Clip name="collection-rtl-android" caption="从右到左的轮播 · Android 模拟器." />

<Clip name="collection-rtl-web" caption="从右到左的轮播 · macOS 上的 Chromium." />

### 不同行高

<Clip name="collection-heights-ios" caption="不同行高 · iOS 模拟器." />

<Clip name="collection-heights-android" caption="不同行高 · Android 模拟器." />

<Clip name="collection-heights-web" caption="不同行高 · macOS 上的 Chromium." />

### 规则网格

<Clip name="collection-grid-ios" caption="规则网格 · iOS 模拟器." />

<Clip name="collection-grid-android" caption="规则网格 · Android 模拟器." />

<Clip name="collection-grid-web" caption="规则网格 · macOS 上的 Chromium." />

### 跨列表移动

<Clip name="collection-transfer-ios" caption="跨列表移动 · iOS 模拟器." />

<Clip name="collection-transfer-android" caption="跨列表移动 · Android 模拟器." />

<Clip name="collection-transfer-web" caption="跨列表移动 · macOS 上的 Chromium." />

## 早期 CollectionView 适配器（RC.16） {#collections}

**已包含在 0.1.0-rc.16 中（Beta）。** 涵盖 [#495](https://github.com/rafaelaugustos/jolt/issues/495)、[#496](https://github.com/rafaelaugustos/jolt/issues/496) 和 [#510](https://github.com/rafaelaugustos/jolt/issues/510), [#511](https://github.com/rafaelaugustos/jolt/issues/511), [#512](https://github.com/rafaelaugustos/jolt/issues/512), [#513](https://github.com/rafaelaugustos/jolt/issues/513)。请安装版本一致的核心包与原生插件，并在升级后重新构建原生应用。SwiftUI 在 iOS 17+、macOS 14+ 上仍为 Beta。

`collectionViewListAdapter` 和 `collectionViewReorderAdapter` 支持可选插件 `@nativescript-community/ui-collectionview`（已测试 6.1.3），要求单列纵向布局、稳定键，不使用反向布局或插件的 `reorderEnabled`。适配器读取实际挂载的原生几何信息，不向 Jolt 引入插件依赖。网格、分区和跨列表移动不在范围内。

`listChanges` 捕获可见行，应用不可变更新，保留首个可见键及行内偏移，再动画呈现新的原生布局。所有结构变更均通过 `update`；不要让其他布局控制器同时操作这些行。回收视图在接收新身份前恢复原状态。退出副本和中断保持现有的有界生命周期。参见[组合值、滚动与列表](./values-scroll-lists)。

Reorder 在原生端完成拾取、预览、边缘滚动和回收单元格恢复。提交包含稳定键和插入位置的键，由应用更新一次数据。Android 上集合必须是 `ReorderSurface` 的唯一子视图。若包含父面板，将该表面放在 `GestureSurface` 内。两个控制器挂载后，为面板声明 `waitFor`：长按识别前移动会正常滚动，识别成功后由 reorder 接管拖动。重新挂载后需重建关系。

```ts
import { collectionViewListAdapter, listChanges } from '@rafaelaugusto/jolt'
import { collectionViewReorderAdapter, reorder } from '@rafaelaugusto/jolt/reorder'
import { gestures, scrollHandoff, gestureRelations } from '@rafaelaugusto/jolt/gestures'

const changes = listChanges(collection, {
  key: (item: Item) => item.id,
  adapter: collectionViewListAdapter<Item>(collection),
})
changes.update(nextItems)
// Dispose changes before switching ownership to interactive reorder.
changes.dispose()
const sorting = reorder(collectionViewReorderAdapter<Item>(collection), {
  key: (item) => item.id,
  onCommit: (move) => commitByKey(move.key, move.beforeKey),
})
const panel = gestures(surface, {
  pan: { axis: 'y', bounds: { top: 0, bottom: 180 } },
  scrollView: scrollHandoff(collection),
})
const links = gestureRelations([{ gesture: panel, other: sorting, relation: 'waitFor' }])
// Teardown: links.dispose(); panel.dispose(); sorting.dispose().
```

## 连续交接 {#handoff}

`scrollHandoff(view, { axis })` 将现有 `gestures(..., { scrollView })` 和 `bottomSheet` 输入约定扩展至 Core ListView、线性 CollectionView 和横向 Core ScrollView。面板与滚动容器必须同轴，滚动容器必须是表面的后代。面板边界以 DIP 显式提供。Core ListView 和 bottom sheet 仍为纵向；CollectionView 要求匹配的线性轴和单列。先展开面板，再滚动内容；反向时先把内容滚回起点，再收起面板。只有最终所有者接收释放速度，单位为 DIP/秒。

替换数据会取消当前接触。改变布局约定会销毁手势控制器；改变方向、列数、行列尺寸或布局样式后需重建。取消、卸载、暂停和销毁会释放原生输入与 delegate 租约，保留应用已有监听器。原生交接和 reorder 不需要逐帧执行应用 JavaScript。自定义滚动控件仍需受支持的原生后端；任意视图并不自动成为可移植适配器。

`JoltBottomSheet` 现在能在 iOS、macOS 上把同一次 SwiftUI 接触连续交接给面板和内容。原模型仍拥有停靠点及有限释放时钟。UIKit pan 与 AppKit 鼠标/滚轮驱动该模型，不重复应用滚轮惯性。内容点击、文本输入、键盘和减少动态效果继续可用。嵌套 UIKit 滚动视图保留自己的输入。场景失活、重新挂载或销毁会取消连接。这是应用内面板，并非系统 sheet；XCTest 滚轮事件不能证明实体触控板手感。

## 横向顺序与滚动值 {#horizontal}

原生已挂载行支持 `axis: 'x'` 和 `direction: 'ltr' | 'rtl'`。数组保持逻辑顺序，实际目标必须按该方向排列且不重叠；宽度可以不同。RTL 不改变纵向索引含义。Web 使用现有 `reorder`、`axis: 'x'` 及容器 CSS `direction`；RTL 预览现在遵循逻辑顺序。边缘滚动、取消和生命周期仍遵循原有约定。

原生 `scrollValue` 支持 Core 横向/纵向滚动和线性 CollectionView。Android 回收列表的 `rowHeight` 表示**实际固定项目步距，单位 DIP**（x 轴使用宽度），包含间距，未必等于插件请求的尺寸。本次请求 64 DIP 的行实际测得 49.524 DIP。iOS 直接读取内容偏移并加上调整后的 inset。原生横向偏移始终以物理左侧为零，即使是 RTL；iOS 回弹可为负，已验证的 Android 范围则受边界限制。这些是滚动单位，不是项目索引。

内部基准以相同的五个绑定属性比较原生与 JavaScript 生产者开销，不含后续图求值、绘制或全应用 CPU/PSS。模拟器时间不能代表实体设备性能。参见[验收报告](https://github.com/rafaelaugustos/jolt/blob/feat/rc16-collections-scroll/benchmarks/collections-scroll/README.md)。

## Web 与生命周期限制 {#web}

复用 Web `listChanges`、显式虚拟化适配器、`scrollValue` 和嵌套滚动手势。执行仍受浏览器调度，不承诺原生线程或相同像素。Reorder 仅操作提供的已挂载窗口；接触期间更换键或 DOM 目标会在过期提交前取消。若虚拟化期间必须连续拖动，请保持该窗口挂载；Jolt 不提供浏览器虚拟列表引擎。现有按钮/键盘替代操作和减少动态效果继续保留，本批次不扩展无障碍工作范围。 要在垂直列表中跨回收行连续拖动，请使用[虚拟排序适配器](./reorder#web-virtual-reorder)。

## 真实录制 {#evidence}

<Clip name="collection-motion-ios" caption="iPhone 17 Pro · iOS 27 模拟器，真实 XCTest 输入。 集合更新、回收重排、边缘反向与取消。" />

<Clip name="collection-motion-android" caption="Pixel 7 · Android API 36 模拟器，真实系统触摸。 集合更新、回收重排、边缘反向与取消。" />

<Clip name="scroll-handoff-ios" caption="iPhone 17 Pro · iOS 27 模拟器，真实 XCTest 输入。 同次接触展开、滚动并反向，覆盖 ListView、CollectionView 与横向 ScrollView。" />

<Clip name="scroll-handoff-android" caption="Pixel 7 · Android API 36 模拟器，真实系统触摸。 同次接触展开、滚动并反向，覆盖 ListView、CollectionView 与横向 ScrollView。" />

<Clip name="horizontal-reorder-edges-ios" caption="iPhone 17 Pro · iOS 27 模拟器，真实 XCTest 输入。 不同宽度的 LTR/RTL 顺序、两侧边缘、反向、取消与减少动态效果。" />

<Clip name="horizontal-reorder-edges-android" caption="Pixel 7 · Android API 36 模拟器，真实系统触摸。 不同宽度的 LTR/RTL 顺序、两侧边缘、反向、取消与减少动态效果。" />

<Clip name="scroll-source-ios" caption="iPhone 17 Pro · iOS 27 模拟器，真实 XCTest 输入。 五个绑定属性、原生/JS 偏移比较、横向 RTL 与 CollectionView。" />

<Clip name="scroll-source-android" caption="Pixel 7 · Android API 36 模拟器，真实系统触摸。 五个绑定属性、原生/JS 偏移比较、横向 RTL 与 CollectionView。" />

<Clip name="swiftui-sheet-continuity-ios" caption="iOS 27 模拟器: 真实输入：面板与内容连续交接、操作按钮及重新挂载。英文界面，原速。" />

<Clip name="swiftui-sheet-continuity-macos" caption="macOS 原生应用: 真实输入：面板与内容连续交接、操作按钮及重新挂载。英文界面，原速。" />

<Clip name="horizontal-reorder-web" caption="macOS 上的 Chromium：真实鼠标输入展示 LTR/RTL 提交、边缘反向和 Escape 取消。英文界面。" />

## 原生屏幕阅读器验收 {#native-reader-acceptance}

CollectionView 现在与 Core ListView 共用按键捕获/恢复原生焦点的实现。该修复已包含在 RC.17 中；已发布的 RC.16 软件包保持不变。200 行测试覆盖移动、插入、中断、外部焦点、减少动态效果及销毁；仅覆盖文档所述的单列适配器。

[报告](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

<Clip :autoplay="false" name="collection-focus-voiceover-ios" caption="iOS 27 模拟器，使用真实 VoiceOver 与 XCTest 交互。可见焦点及遍历断言；无声录像。不证明实体设备行为。 CollectionView 更新期间按键保留焦点。" />

<Clip :autoplay="false" name="collection-focus-talkback-android" caption="Android API 36 模拟器，使用真实 TalkBack 与原生触摸交互。可见焦点及遍历断言；无声录像。不证明实体设备行为。 CollectionView 更新期间按键保留焦点。" />

## 面板中的规则网格

垂直正向排列且列宽一致的 CollectionView 可通过 `scrollHandoff(collection, { axis: "y" })` 传入面板的 `scrollView`。从单元格上拖会先展开面板，再滚动网格。同一次接触反向时，网格先回到起点，面板才收起。松手速度交给当前活动的表面。该适配器仅支持规则列，不支持按项目改变跨度或横向多列布局。在 Web 上将 CSS 网格的滚动容器作为 `scrollView`。释放面板会结束手势。

<Clip :autoplay="false" name="grid-sheet-continuity-ios" caption="iOS 27 · iPhone Simulator — 同一次接触中展开、滚动并反向收起。" />

<Clip :autoplay="false" name="grid-sheet-continuity-android" caption="Android · Pixel Emulator — 同一次接触中展开、滚动并反向收起。" />

<Clip :autoplay="false" name="collection-gridsheet-web" caption="Web · Chromium — 同一次接触中展开、滚动并反向收起。" />

## 跨列表拖动时滚动目标

在 `listTransferOptions` 中设置 `edgeScroll: listTransferScroll(destination)`，传入已挂载的垂直 ScrollView 或可滚动 DOM 元素。拖动行的中心进入目标后，在距边缘 48 DIP 或 CSS 像素内逐渐加速，最高每秒 600 单位。指针静止时仍会根据窗口坐标中的可见行中心更新插入位置。使用稳定键，应用只在提交时修改列表。离开边缘、松手、取消、释放或到达边界均会停止滚动。无拖动的请求会追加到列表末尾。

<Clip :autoplay="false" name="transfer-scroll-ios" caption="iOS 27 · iPhone Simulator — 边缘停留、取消及单次插入。" />

<Clip :autoplay="false" name="transfer-scroll-android" caption="Android · Pixel Emulator — 边缘停留、取消及单次插入。" />

<Clip :autoplay="false" name="collection-edgetransfer-web" caption="Web · Chromium — 边缘停留、取消及单次插入。" />
