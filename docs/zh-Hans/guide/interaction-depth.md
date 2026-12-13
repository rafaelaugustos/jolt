# 放置目标、音频提示与深度

自 `0.1.0-rc.12` 起可用。 六项能力分别说明原生与 Web 契约。卸载时销毁 scope。可选 Web 入口支持 SSR 安全导入；挂载后再创建 runtime 和解析目标。

原始 Android 录像仍是兼容性证据。[后续报告](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure)增加了 Android API 36 上每种检查器配置各五次实测，维护者已批准作为 #415 的模拟器证据。实体性能仍未测量，也没有 CPU/PSS 优势的结论。

## 放置目标

原生 `dropZones(view, options)` 与 Web `@rafaelaugusto/jolt/web/gestures` 的 `dropZones(runtime, element, options)` 在应用内协调拖动目标。原生 scope 提供 `scope.dropZones(view, options)`；Web 将 scope 作为第一个参数传入。targets 声明 id、target、priority 和同步 accept。onDrop 可返回 stop/dispose 资源或清理函数；`drag: { snap: [0] }` 保留拒绝后的回弹。

默认检测源中心是否进入目标矩形；`hitTest: 'overlap'` 要求正面积交集。优先级较高者优先，同级按声明顺序；首个目标拒绝时不会继续尝试其他目标。松手时重新检查几何和接受条件。`request(id)` 为按钮/键盘提供不要求相交的操作，仍检查可用性与接受条件；不会修改应用数据或把元素移到容器。

完成、取消、再次拖动、暂停、目标移除和销毁都会清理拥有的效果。refresh() 用于应用布局变化。原生坐标是同一窗口内 DIP，Web 是同一文档内 CSS 像素。它不是遮挡/逐像素检测，也不支持系统文件拖入。变换父级仍受现有 drag 限制；示例避免外层 ScrollView 抢占手势。焦点、播报和可访问替代控件由应用负责。

<Clip :autoplay="false" name="interaction-drop-ios" caption="iOS 26.2 模拟器：真实 XCTest 输入与原生播放。 拒绝、接受、按钮替代与重新挂载。" />
<Clip :autoplay="false" name="interaction-drop-android" caption="实体 ASUS ZenFone 3，Android 8：通过 ADB 注入真实触摸。 拒绝、接受、按钮替代与重新挂载。" />
<Clip :autoplay="false" name="interaction-drop-web" caption="Chromium：真实浏览器输入；检查器使用软件 WebGL。 拒绝、接受、按钮替代与重新挂载。" />

### 从移动中的列开始拖动 {#moving-column-drag}

在 Web 上，即使 Jolt 正在通过 `animateLayout` 为列的位置变化制作动画，也可以开始拖动。拖动开始时，Jolt 将拖动项及其移动中的祖先保持在当前显示的位置，如果在指针静止时再次改变列的布局，卡片会保持在指针下方，其他列则继续移向新的位置。释放或取消拖动后，这些位移动画可以继续。调整浏览器窗口大小会取消当前拖动，应用不会提交放置操作。本行为适用于同一运行时内的位置变化。祖先元素上的缩放、旋转和透视仍受原有的拖动限制。目标接受放置时，应用通过 `onDrop` 提交移动，并在目标列中显示卡片。

<Clip :autoplay="false" name="layout-drag-retarget-web" caption="macOS 上的 Chromium。指针在看板宽度为 640 px 时抓住移动中的卡片。指针保持静止，看板增宽到 720 px。Ready 列移动，卡片仍停在指针下方。松开后，卡片移入 Ready，且只提交一次。" />

<Clip :autoplay="false" name="layout-drag-ios" caption="iPhone 16 Pro 模拟器，iOS 26.2。XCTest 触控将 Build 从正在移动的 Backlog 列拖入 Ready。看板记录了一次移动。" />

<Clip :autoplay="false" name="layout-drag-android" caption="Android API 36 模拟器。原生触控在列移动时抓住 Build。卡片最终显示在 Ready 列，看板只记录了一次移动。" />

<Clip :autoplay="false" name="layout-drag-mavis-web" :width="880" caption="Chromium 中的 Mavis 目录。窗口变宽时，指针从正在移动的 Making 列抓住 Studio website 卡片。卡片最终出现在 Published 列中。" />

如果源列仍在做弹簧位移动画，把手会以指针接触时屏幕上显示的位置为准。拖动开始后，应用仍可以让卡片抬起或倾斜。

<Clip :autoplay="false" name="mavis-grip-webkit" :width="880" caption="macOS 上 WebKit 中的 Mavis 目录。橙点标出指针接触正在移动的 Studio website 把手的实际位置。读数对比同一次 pointerdown 事件处理前后的把手位置。卡片保持被拖住，最后放入 Published 列。" />

### 有序插入 {#ordered-insertion}

自 **0.1.0-rc.14** 起提供（[PR #488](https://github.com/rafaelaugustos/jolt/pull/488)）。在列内重排卡片的看板，仅能放到某一列还不够：需要由拖柄开始拖动、在移动过程中知道卡片位置、让较短的列也容易命中，并在看板插入空位时让卡片保持在指针下。Web 与 NativeScript 共用同一契约：

```ts
const drop = scope.dropZones(card, {
  targets: [
    { id: 'todo', target: todo, padding: { bottom: 60 } },
    { id: 'done', target: done, padding: { bottom: 60 } },
  ],
  drag: { handle: grip, snap: [0] },
  // 把空位放在第一张中点低于卡片中心的卡片之前。
  onMove: ({ id, bounds }) => showGap(id, bounds.y + bounds.height / 2),
  onLeave: () => hideGap(),
  onDrop: ({ id }) => moveCard(id),
})
```

**拖柄。** `drag.handle`（`drag()` 同样支持）在 Web 上从源内部的元素接收输入（可以是保留自身键盘处理的 `<button>`），在 NativeScript 上从后代视图接收输入。只有拖柄能开始拖动，移动的仍是源。Web 上只有拖柄获得 `touch-action` 和指针捕获，因此源的其余部分保留点击、控件和触摸滚动；拖柄内的交互元素仍不会开始拖动，拖动后紧接着落在拖柄上的点击会被抑制。NativeScript 上只有拖柄获得 pan 识别器，因此源的其余部分保留点按，外层 ScrollView 也能接收触摸。拖柄不在源内部或就是源本身时，会在改变任何输入之前抛出 `TypeError`。拖柄离开源、被禁用或变为 inert 时会取消当前接触。

**移动中的位置。** `onMove({ id, source, bounds, method: 'drag' })` 在每次拖动移动、完成命中测试之后调用：`id` 是悬停的目标或 `undefined`，`bounds` 是源在目标坐标系中视觉边界的副本。应用无需自行监听指针即可放置插入点。`request()`、`refresh()` 和松手不会报告移动；取消、暂停、挂起或销毁之后也不会再报告。NativeScript 还会报告 pan 的第一个采样。`onMove` 抛出的错误会像其他回调一样取消拖动。

**命中内边距。** 目标的 `padding` 用一个数值或按边（`{ top, right, bottom, left }`）扩大命中范围：Web 为 CSS 像素，NativeScript 为 DIP。每条边必须为 0–1,000 的有限值；其他值会在创建放置区域时抛出 `RangeError`。`center` 与 `overlap` 都使用扩大后的矩形，边界为空的目标仍不会命中。内边距不可见；需要让用户看到时请自行绘制。Web、NativeScript 和 SwiftUI 的放置区域都使用这一规则；命中测试属于内部实现，不是导出的函数。

**跨越容器。** 源在移动时必须保持可见，而 NativeScript 布局默认会裁剪子视图。在 iOS 上，对源经过的容器设置 `clipToBounds = false`，否则它会移出视野。在 Android 上 `clipToBounds` 不起作用：对这些 `ViewGroup` 及其父视图调用 `setClipChildren(false)` 和 `setClipToPadding(false)`，因为 Android 会把被祖先裁剪的源视为隐藏，Jolt 随即取消拖动。之后绘制的视图会盖住源，因此请最后绘制包含源的容器，就像 demo 看板那样。在 Web 上，当后面的内容会盖住源时，用 `z-index` 提升它。

**重新锚定。** 拖动期间，每次移动和每次 `refresh()` 都会把源的布局中心（去掉拖动位移后的视觉中心）与拖动开始时比较，并按差值补偿拖动位移。因此在卡片上方插入空位时，卡片仍留在指针下。Web 会在 DOM 插入、移除以及 Jolt 观察的属性变化后自动刷新；NativeScript 会在源的 `layoutChanged`（其 frame 在父视图内变化时触发）后刷新。Web 上仅通过样式造成的变化，以及 NativeScript 上祖先视图的移动，会在下一次移动时补偿；在这些变化后立即调用 `refresh()` 可避免一帧跳动。只补偿正在拖动的轴，拖动 `bounds` 仍会限制位移；拖动中围绕非中心原点缩放源也会被视为布局变化。速度采样随位移一起平移，重新锚定不会变成甩动。

**松手、取消与减少动态效果。** 两个平台都在回弹开始之前根据最终输入决定放置。取消（`cancel()`、暂停、文档隐藏、窗口失焦或 Web 上的滚动、NativeScript 上的应用挂起）会把源冻结在当前位置、停止移动报告，并对悬停目标调用 `onLeave`，以便应用移除空位；此后的布局变化不会再补偿。减少动态效果时仍直接跟随；被拒绝或未命中目标的松手会无动画返回。键盘移动请放在应用控件中，例如演示中的拖柄用方向键调用 `request()`。

<Clip :autoplay="false" name="interaction-depth-drop-web" caption="Chromium：真实鼠标与键盘输入。卡片主体保留按钮和滚动，拖柄（按钮）负责拖动，卡片上方打开空位时卡片仍在指针下，在较短的 Done 列下方松手命中 60 px 内边距，锁定目标拒绝，方向键把卡片送回。" />
<Clip :autoplay="false" name="interaction-depth-drop-ios" caption="iOS 模拟器：原生看板上的真实 XCTest 触摸。只有 36 DIP 拖柄能拖动，卡片上方的空位触发重新锚定，带内边距的 Done 列接受，锁定目标拒绝，减少动态效果时立即返回。非实体设备录制。" />
<Clip :autoplay="false" name="interaction-depth-drop-android" caption="Android 模拟器：同一原生看板上的真实 ADB 触摸：仅拖柄拖动、空位重新锚定、内边距接受、拒绝与减少动态效果。非实体设备录制。" />

## 可选音频与时间线提示

从 `@rafaelaugusto/jolt/audio` 或 `@rafaelaugusto/jolt/web/audio` 导入 audioCue。原生用 `scope.resource(() => audioCue('~/assets/cue.wav'))`，Web 用 `scope.add(audioCue(document, '/cue.wav'))`。原生只支持本地文件；Web 支持同源 HTTP(S) 资源或本地 blob。等待 ready，并在用户操作后播放。失败返回 false、通知 onError，不阻断视觉动画。

每个 cue 只有一个声音实例。sound.play() 替换旧实例；voice.play() 只恢复尚未结束的实例，不重播已完成声音。暂停保留时间，stop 取消并归零，静音只改变音量。后台/页面不可见时暂停，手动暂停的声音在返回后仍暂停。dispose 释放播放器和监听。AVAudioPlayer、MediaPlayer、HTMLAudioElement 自己维护时钟，没有 Jolt 音频逐帧循环。

Web 用 `withTimelineCues(scope, motion, [{ name: 'impact', at: 300, effect: () => sound.play() }])`；原生用 `scope.add(withTimelineCues(motion, cues))`。seek 取消活跃效果且不在跳转点触发，之后重新跨越标记可再次触发。音频**固定速率 1，没有 seek/progress**。视觉 time scale 只改变未来触发时间，不拉伸已播放声音。减少动态效果会抑制时间线 cues，但显式直接音频调用仍有效。定时器不保证采样级同步。

iOS 默认 ambient，遵守系统静音与混音策略；已有非 ambient 会话必须选择 `iosSession: 'application'`。只恢复仍由模块拥有的配置；iOS 中断停止声音。Android 使用提示音属性和应用后台暂停，不请求 audio focus，也不管理全局中断。浏览器自动播放可能失败。不支持流媒体、录音、循环或混音器。**视频没有录制声音，原生完成回调单独验证；尚未验证真实 iPhone 静音开关。**

<Clip :autoplay="false" name="interaction-audio-ios" caption="iOS 26.2 模拟器：真实 XCTest 输入与原生播放。 暂停、无触发 seek、静音与重播。录屏无声音；完成回调单独验证。" />
<Clip :autoplay="false" name="interaction-audio-android" caption="实体 ASUS ZenFone 3，Android 8：通过 ADB 注入真实触摸。 暂停、无触发 seek、静音与重播。录屏无声音；完成回调单独验证。" />
<Clip :autoplay="false" name="interaction-audio-web" caption="Chromium：真实浏览器输入；检查器使用软件 WebGL。 暂停、无触发 seek、静音与重播。录屏无声音；完成回调单独验证。" />

## 检查器与语义回放

原生检查器新增 adapters；Web 使用可选 `@rafaelaugusto/jolt/web/inspector`，要求 development:true。adapters.watch(property,id)、activity(activity,id)、label(playback,label) 关联属性、拥有者与渲染活动。read() 按需采集，不安装采样计时器或启动渲染。

Web watch(element,id) 读取计算后的 transform/opacity；track(playback,id) 注册现有句柄，control 控制暂停、播放、seek、stop。tune(settings,apply) 验证弹簧并让应用回调决定替换；springCode 生成可复制代码。可以借用已有 diagnostics，而不接管其销毁。最多 128 个显式资源、8–2,000 条历史记录；ID 不应包含个人数据。断开或销毁的目标在读取时移除。

事件包括启动、替换、绑定、暂停、播放、seek、取消、完成和销毁。数值来自 adapter，并不自动代表呈现值。耗时只覆盖 **JS 准备、读取和写入**，不推断原生采样、GPU 或总分配字节。updateMs 不是完整桥接初始化或异步渲染耗时。Android 示例使用三个无 shader 绘图属性，iOS 还包括三个 SceneKit uniform，Web 使用软件 WebGL。

`@rafaelaugusto/jolt/web/testing` 共享 v1 格式及 recordInteraction/parseTrace/serializeTrace/replayInteraction。应用提供 adapter、advanceTo 时钟、输入、读取和销毁，并明确拒绝不支持的操作。没有全局拦截、系统手势自动注入或 GPU 确定性保证。测试两次回放单指水平拖动与公开弹簧 seek，包含大时间跳转，检查相同结果与零残留资源。限制为 5,000 事件、300 秒、2 MB。

原生检查器用 `scope.resource(() => inspector)` 保留。Web scope.add 会在 scope 暂停时销毁不能暂停播放的工具；用 scope.use 在恢复时重新创建并更新引用。显式暂停 Web scope 时音频资源也遵守此规则；cue 的文档可见性处理是独立机制。

<Clip :autoplay="false" name="interaction-inspector-ios" caption="iOS 26.2 模拟器：真实 XCTest 输入与原生播放。 拥有者替换、按需检查与重新挂载；不测量 GPU。" />
<Clip :autoplay="false" name="interaction-inspector-android" caption="实体 ASUS ZenFone 3，Android 8：通过 ADB 注入真实触摸。 拥有者替换、按需检查与重新挂载；不测量 GPU。" />
<Clip :autoplay="false" name="interaction-inspector-web" caption="Chromium：真实浏览器输入；检查器使用软件 WebGL。 拥有者替换、按需检查与重新挂载；不测量 GPU。" />

<Clip :autoplay="false" name="interaction-tools-web" caption="Chromium：真实按钮交互暂停和定位应用拥有的动画，调整弹簧并显示可复制代码。显式数值目标变更轨迹重放两次，验证终点且重放资源清零；不捕获操作系统输入。" />
<Clip :autoplay="false" name="motion-inspector-ios" caption="iOS 模拟器，现有原生检查器：真实 XCTest 点击检查中断、调整弹簧、暂停播放并复制 TypeScript。复用原生对应功能录像；不是物理设备性能测量。" />
<Clip :autoplay="false" name="interaction-replay-ios" caption="iOS 模拟器，现有原生重放：真实 XCTest 点击和拖动记录并重放弹簧与拖动，检测故意错误的检查点。复用原生对应功能录像；重放使用逻辑时间。" />

## 路径与切线方向

在 Web 上，路径运行在[完整引擎](./web-runtime#full-engine)上：请先调用 `fullEngine(motion)`，除非其他功能入口已经引入了它。

`scope.animate(card, { path: 'M0 0 C40 -150 160 90 190 -80', orient: true }, { duration: 2600, ease: 'linear' })` 在原生和 Web 共享几何与进度轨道。单位为 DIP/CSS 像素及角度。暂停、seek、重复、反向、重复间隔、减少动态效果和替换使用常规控制；Web sequence 与可拖动时间线也支持路径。

初始相对 m 基于当前姿态，绝对 M 选择声明的起点。不要把 path 与显式 x/y 或切线方向与 rotate 混用。替换为普通弹簧可继承采样位置/速度；显式不连续路径不保证切线或速度连续。

<Clip :autoplay="false" name="interaction-path-ios" caption="iOS 26.2 模拟器：真实 XCTest 输入与原生播放。 三次曲线路径、切线方向、暂停、seek 与替换。" />
<Clip :autoplay="false" name="interaction-path-android" caption="实体 ASUS ZenFone 3，Android 8：通过 ADB 注入真实触摸。 三次曲线路径、切线方向、暂停、seek 与替换。" />
<Clip :autoplay="false" name="interaction-path-web" caption="Chromium：真实浏览器输入；检查器使用软件 WebGL。 三次曲线路径、切线方向、暂停、seek 与替换。" />

立即执行的 `animate` 或 `set` 替换正在运行或已暂停的路径时，会把它指定的每个通道同时写入原生视图和模型。在 #479 修复之前，如果路径终点的 `y` 与目标相同，Android 会把 `translationY` 停在被取消路径的最后一帧。

<Clip :autoplay="false" name="interaction-path-snap-android" caption="Android 模拟器：先是在中途暂停的路径，再是正在运行的路径，用零时长的 animate 立即回到原点；状态显示从原生视图读取的 y。不是实体设备录制。" />

## 三轴旋转

Web 支持角度单位的 rotateX/Y。顺序为初始 2D 变换、平移、rotateZ、rotateY、rotateX、缩放。需要投影时在父级设置 `container.style.perspective = '700px'`，动画作用于子元素。不支持目标的初始投影变换或 3D layout/FLIP。原生契约保持不变，不保证相同投影像素。暂停、seek、替换保留独立通道。

<Clip :autoplay="false" name="interaction-depth-ios" caption="iOS 26.2 模拟器：真实 XCTest 输入与原生播放。 轴旋转、seek 与替换；Web 在父级显式设置 perspective。" />
<Clip :autoplay="false" name="interaction-depth-android" caption="实体 ASUS ZenFone 3，Android 8：通过 ADB 注入真实触摸。 轴旋转、seek 与替换；Web 在父级显式设置 perspective。" />
<Clip :autoplay="false" name="interaction-depth-web" caption="Chromium：真实浏览器输入；检查器使用软件 WebGL。 轴旋转、seek 与替换；Web 在父级显式设置 perspective。" />

## 阴影与深度

在 Web 上，阴影通道运行在[完整引擎](./web-runtime#full-engine)上：请先调用 `fullEngine(motion)`，除非其他功能入口已经引入了它。

Web 支持 shadowOpacity、shadowRadius、带符号的 X/Y 偏移，以及仅 Web 的 shadowColor。只拥有一个无 spread 外部 box-shadow；inset、多阴影和非零 spread 会在替换动画前报错。从 none 或兼容阴影开始；颜色 alpha 与阴影 opacity 相乘。

shadowRadius 是 CSS blur 距离的一半，沿用 iOS 半径数值约定。Web 用 CSS 像素，原生用 DIP。Web 半径不小于零，opacity 限制到 0–1；原生显式无效值验证不变。部分替换保留其他通道。release 恢复初始样式，除非应用已有外部写入；拥有期间的外部修改仍是冲突，应先释放再接管。

Android elevation/translationZ 仍是原生光照/层级能力，不是 CSS 阴影或 translateZ 别名。iOS 阴影通道不变。API 相似不代表像素一致、CPU/PSS 更低或绘制成本下降。

<Clip :autoplay="false" name="interaction-shadow-ios" caption="iOS 26.2 模拟器：真实 XCTest 输入与原生播放。 iOS/Web 阴影；Android 原生 elevation/translationZ。" />
<Clip :autoplay="false" name="interaction-shadow-android" caption="实体 ASUS ZenFone 3，Android 8：通过 ADB 注入真实触摸。 iOS/Web 阴影；Android 原生 elevation/translationZ。" />
<Clip :autoplay="false" name="interaction-shadow-web" caption="Chromium：真实浏览器输入；检查器使用软件 WebGL。 iOS/Web 阴影；Android 原生 elevation/translationZ。" />

<Clip :autoplay="false" name="interaction-audio-lifecycle-ios" caption="iOS 26.2 模拟器：手动暂停在后台切换后保留，重新挂载会取消旧资源。真实 XCTest 操作；录屏无声音。" />
<Clip :autoplay="false" name="interaction-inspector-lifecycle-ios" caption="iOS 26.2 模拟器：手动暂停在后台切换后保留，重新挂载会取消旧资源。真实 XCTest 操作；录屏无声音。" />
