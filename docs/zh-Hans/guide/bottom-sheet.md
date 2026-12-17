# 底部面板 {#bottom-sheet}

`bottomSheet()` 在可选的页内配方中结合了原生拖动、滚动切换、弹簧、背景和键盘跟随。从`@rafaelaugusto/jolt/bottom-sheet`导入；它不会将工作表添加到核心入口点。

自 **0.1.0-beta.17** 起在核心包中可用。[安装或升级](./install)后重建原生应用程序以包含原生联系人回调。不需要可选的原生属性插件。

将 `GestureSurface` 直接放置在全尺寸单电池 `GridLayout` 内。在面板内部放置一个单独的手柄和一个垂直的NativeScript `ScrollView`。背景是它后面的兄弟姐妹。应用程序拥有这些视图及其外观。

```ts
import { bottomSheet } from '@rafaelaugusto/jolt/bottom-sheet'
import { motionScope } from '@rafaelaugusto/jolt'

const scope = motionScope()
const sheet = scope.add(
  bottomSheet(panel, {
    handle,
    scrollView: results,
    snap: ['content', '50%', '90%'],
    backdrop,
    returnFocus: openButton,
    keyboard: 'follow',
  }),
)

sheet.open('50%')
sheet.expand() // Next larger resolved stop
sheet.collapse() // Next smaller stop, then dismiss
sheet.dismiss()
// On component destruction:
scope.dispose()
```

句柄是一个单独的可访问视图，因此使其可操作不会将工作表的子级折叠到一个屏幕阅读器元素中。 `GestureSurface` 也从底部工作表入口点导出。

## 拖动、滚动和移动停止点 {#drag-scroll-and-moving-stops}

捕捉点是正 DIP 高度、最大 `100%` 或 `content` 的百分比。百分比使用安全区域和键盘重叠后主机的可用高度。 `content` 测量 `scrollView.content` 加上面板的非滚动区域。如果没有 ScrollView，请提供包含所需工作表内容的固有大小的 `content` 视图。

布局更改重新测量停靠点。增长内容、调整主机大小或旋转窗口会重新定位选定的逻辑停止点，而无需从新位置重新启动原生 spring。视口的大小适合最大的停靠点，因此在完全展开时，最后一行仍然可以访问。 `sheet.remeasure()` 还可用于应用程序驱动的更改。

在列表内向上拖动首先展开面板，然后在同一联系人中滚动其内容。向下拖动首先将列表返回到顶部，然后移动面板。触摸会立即中断滑动；在没有平移的情况下释放该触摸仍然会选择停止。原生手势协调器处理移动和滚动消耗。面板和背景使用原生动画值绑定。 JavaScript 处理布局/键盘事件并观察短暂关闭以在稳定后隐藏视图。

<Clip name="bottom-sheet-ios" caption="iOS 26 模拟器上的真实 XCTest 输入：内容增长、拖动滚动切换、软件键盘后的聚焦字段以及解除。这是模拟器记录，而不是真机或屏幕阅读器性能证据。" />

<Clip name="bottom-sheet-android" caption="Android 模拟器上的真实操作系统输入：滚动前展开、移动面板前将列表返回到顶部、内容增长、键盘跟随和后退。" />

## 仅从最低停靠点拖动关闭 {#drag-dismiss}

设置 `snap: ['90%', '35%']` 和 `dragDismiss: 'lowest'` 后，从 90% 快速下拉可将面板收起到 35%。只有从该位置再次拖动才能关闭面板。默认值 `'any'` 允许从任意停靠点拖动关闭。

接触开始时，Jolt 将选定停靠点与测量得到的最低高度进行比较。尺寸改变后，DIP 高度、百分比和 `'content'` 的顺序可能改变。如果多个停靠点具有相同的最低高度，从这些位置均可关闭。重新测量会更新目标位置，下一次接触会重新判断关闭权限。收起面板时，回调会报告新的停靠点和原因 `'drag'`，不会请求关闭。

返回键、背景、辅助功能操作和显式调用的行为保持不变。`dismissible: false` 仍会阻止用户关闭面板，但允许切换停靠点。减少动态效果、中断、暂停和释放遵循原有生命周期。[Web 版本](./web-native-scrolling#sheet)使用 CSS 像素代替 DIP。

<Clip name="sheet-lowest-ios" caption="iOS 27 模拟器中的 XCTest 操作。第一次下拉收起面板，第二次关闭。重新打开后，Close 按钮可从 90% 处关闭面板。" />

<Clip name="sheet-lowest-android" caption="Android 16 模拟器中的自动触摸操作。两次下拉分别收起和关闭面板。随后，返回键可从 90% 处关闭面板。" />

## 键盘和解雇 {#keyboard-and-dismissal}

`keyboard: 'follow'` 是默认值。当键盘可见时，工作表会暂时填充其上方的可用空间，保持聚焦字段可见并保留所选的捕捉。当键盘隐藏时，将恢复选定的捕捉。如果Android已经调整了主机的大小，则不会再次减去其键盘空间。当应用程序自行管理时，请使用 `'none'`。

背景、向下释放、Android 返回和原生“关闭”辅助功能操作可以关闭工作表。设置`dismissible: false`以禁用这些用户解雇路径；显式的 `sheet.dismiss()` 仍然有效。中断的关闭不会调用 `onDismiss` 或过早恢复焦点。

自 **0.1.0-rc.4** 起，安全区域内边距来自宿主，单位为 DIP。Core 已经把宿主的子视图放在这些内边距之内，因此面板从宿主的顶部内边距开始，可用高度扣除上下两个内边距。在 Home 指示条上方，面板会延伸到窗口边缘，而内容保持在指示条之上；当键盘遮住该边缘时，面板改为止于键盘。`safeArea: { top, bottom }` 在外层布局已经处理了这些内边距时覆盖测得的值；顶部覆盖值只会在宿主的放置之上继续叠加。请让覆盖层宿主与面板和键盘位于同一窗口。

<Clip name="bottom-sheet-safe-area-ios" caption="在 iPhone 17 Pro 模拟器（iOS 26.0）上使用整窗宿主的真实 XCTest 输入：内容吸附点止于窗口边缘且各行位于 Home 指示条之上，完整吸附点从状态栏下方开始，面板跟随键盘。模拟器录制，不是真机证据。" />

## Android 预测性返回 {#android-predictive-back}

**自 0.1.0-rc.19 起提供。** 在 Android 14（API 34）及更高版本上，可关闭的工作表会在返回手势提交之前跟随它移动。应用需要在清单中启用预测性返回，并使用此版本的原生代码重新构建：

```xml
<application android:enableOnBackInvokedCallback="true">
```

只要清单启用了它，预览默认开启：`predictiveBack` 无需设置，`false` 会让返回保持为一次性关闭。

```ts
const sheet = bottomSheet(panel, {
  backdrop,
  predictiveBack: { distance: 72 }, // DIPs。默认值 `true` 使用 56。
})
```

<Clip name="bottom-sheet-predictive-back-android" caption="Android 16（API 36）模拟器：返回手势带动面板向关闭位置移动，背景随之变化；取消后面板弹回 50% 停靠点，第二次手势完成关闭。注入的系统手势，原始速度。" />

返回进度会把面板朝关闭位置移动，最多移动 `distance`，且不会超过到关闭位置的剩余行程。背景按该行程的相同比例变淡。每个返回事件都在原生侧应用，不会为每个采样调用 JavaScript。取消手势时，面板使用工作表的弹簧回到原来的吸附点。提交后，从预览位置继续正常的关闭流程：先 `onChange(null)`，面板稳定后调用一次 `onDismiss()`，两者的原因都是 `'back'`。`onBack` 仍可[拒绝这次返回](#change-cause)。

在没有可预览内容时，返回仍像以前一样一次性关闭工作表：

- 低于 API 34、清单未启用，或缺少此版本的原生代码；
- 启用“减少动态效果”，包括动画时长缩放为零；
- 系统不报告进度，例如按下返回键；
- 手势开始时面板正在被拖动或仍在回弹；
- 设置 `predictiveBack: false`。

`dismissible: false` 不会安装返回回调：没有预览，工作表不会关闭，返回仍由页面处理，与之前一致。键盘可见时回调被禁用，因此第一次返回会关闭键盘。暂停的工作表同样不显示预览。

在 API 34 及更高版本上，打开的工作表通过 activity 的 `OnBackPressedDispatcher` 响应返回，优先于它打开之前注册的回调。一次返回只关闭最近打开的工作表。显示过预览的返回由工作表自行提交，此时不会通知 `activityBackPressedEvent` 监听器。没有预览的返回会交给之前的处理程序，这些监听器照常运行。

Web 的 [`bottomSheet`](./web-platforms#sheet) 没有对应功能。浏览器只在返回导航发生之后才通知页面，不会向页面暴露系统手势的进度。对于应用自己拥有的表面，仍使用 [`predictiveBack()`](./predictive-back)。

## 变化原因与拒绝返回 {#change-cause}

**自 0.1.0-rc.20 起提供。** `onChange(point, cause)` 和 `onDismiss(cause)` 会收到移动或关闭工作表的原因，从而区分带预览的返回和拖动：

| `cause`           | 原生                                                |
| ----------------- | --------------------------------------------------- |
| `'drag'`          | 松开拖动，或在面板关闭途中按住它的触摸              |
| `'backdrop'`      | 点击背景                                            |
| `'back'`          | Android 返回：已提交的预览、返回键或三按钮导航      |
| `'accessibility'` | handle 的展开、收起和关闭操作                       |
| `'program'`       | `open`、`snapTo`、`expand`、`collapse` 或 `dismiss` |

`onDismiss` 收到的是发起它所完成的那次关闭的原因；关闭过程中再调用 `dismiss()` 不会替换它。原因是追加在末尾的参数，因此没有参数或只接收 `point` 的回调在 TypeScript 和 JavaScript 中照常工作。`SheetChangeCause` 从 `@rafaelaugusto/jolt/bottom-sheet` 导出。

`onBack` 在返回关闭一个打开且可关闭的工作表之前运行。返回 `false` 可让它保持打开，例如表单或应用的路由器需要处理返回时：

```ts
const sheet = bottomSheet(panel, {
  backdrop,
  onBack: () => !draft.hasChanges, // false 会让工作表保持打开
  onDismiss: (cause) => console.log('关闭原因', cause),
})
```

- 有预览时，`onBack` 在手势提交时运行一次。如果返回 `false`，面板用工作表的弹簧从预览位置弹回吸附点，背景随之变化，`onChange` 和 `onDismiss` 都不会运行。取消的手势不会调用它。
- 没有预览时（返回键、三按钮导航、低于 API 34、减少动态效果或 `predictiveBack: false`），`onBack` 在返回到达时运行。如果返回 `false`，工作表会消费这次返回并停在原处：`activityBackPressedEvent` 监听器和更早的处理器不会收到通知，因此被拒绝的返回不会同时离开页面。
- 其他任何返回值（包括 `undefined`）都会以原因 `'back'` 关闭。如果 `onBack` 抛出错误，错误会写入 `Trace`，工作表随后关闭，返回不会被卡住。

对于已关闭或不可关闭的工作表，以及用于隐藏键盘的返回，不会调用 `onBack`。iOS 没有系统返回，因此它在 iOS 上从不运行。

<Clip name="bottom-sheet-back-reason-android" caption="Android 16（API 36）模拟器：开启 Hold back 时，onBack 返回 false，预览中的面板弹回 50% 吸附点；关闭后，同样的返回会提交并报告 'back'；随后向下拖动报告 'drag'。注入的系统返回手势和 adb 触摸输入，原速播放。不是实体设备。" />

Web 的 [`bottomSheet`](./web-platforms#sheet) 报告相同的原因。handle 上的 Escape 报告 `'back'`，handle 上的 ArrowUp、ArrowDown、Home 和 End 报告 `'accessibility'`。它没有 `onBack`：浏览器不允许页面在返回导航发生之前拒绝它，也没有可预览的系统手势。要在按 Escape 时保持工作表打开，请在 handle 的祖先上用捕获阶段的 `keydown` 监听器调用 `preventDefault()`；工作表会忽略默认行为已被阻止的按键。

SwiftUI 的 [`JoltSheetModel`](./swiftui-geometry) 接受 `onChange: { point, cause in }`，使用 `JoltSheetCause` 和相同的五种情况。handle 按钮、辅助功能操作和 macOS 方向键报告 `.accessibility`，macOS 的 Escape 报告 `.back`。单参数的 `onChange` 仍可编译。它没有 `onDismiss`，也没有 `onBack`，因为 iOS 没有系统返回。

## 可访问性和所有权 {#accessibility-and-ownership}

自 **0.1.0-rc.4** 起，句柄接收原生自定义操作：存在更大的停靠点时提供展开，存在更小的停靠点时提供折叠，可关闭时提供关闭，因此单一吸附点的工作表只提供关闭，并且操作集合随所选停靠点变化。现有的自定义操作将被保留。使用 `accessibility: { label, expand, collapse, dismiss, value }` 本地化它们，其中 `value(point)` 为每个停靠点以及关闭时的 `null` 生成朗读值（各平台的默认值见[无障碍文本](./accessibility-text)）；未提供时朗读停靠点名称，单一停靠点则不朗读；原生返回仅在工作表打开并加载时被拦截。 `returnFocus` 在完成解雇后确定要关注的开场球员。如果没有它，配方就会抓住当前的本地焦点。减少运动遵循 Jolt 的配置和平台偏好。

控制器提供`isOpen`、`snapPoint`、`visibleHeight`、`paused`和`disposed`，以及`open`、`snapTo`、`expand`、`collapse`、 `dismiss`、`remeasure`、`pause`、`play` 和 `dispose`。 `onChange(point, cause)` 报告选定的吸附点，或用 `null` 报告关闭请求，并附带[原因](#change-cause)；`onDismiss(cause)` 等待完成。

卸载释放原生手势会话、绑定和键盘订阅；重新加载会重新附加到相同的视图。对于内容快照，测量的内容与顶部对齐，因此短列表保留其固有高度。处置会恢复该对齐方式以及配方拥有的其他布局/可访问性属性。不要与其他所有者同时为其面板 Y 或背景不透明度设置动画。

第一个版本支持页内面板和核心垂直`ScrollView`。原生模式呈现、虚拟化列表插件和跨窗口滚动切换需要单独的适配器。原生检查执行自定义操作和焦点处理；真机上的完整 VoiceOver/TalkBack 导航审核与这些模拟器录屏是分开的。

[完整原生示例](recipes.md)
