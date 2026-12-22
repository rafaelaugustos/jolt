# SwiftUI：松手、物理与手势 {#swiftui-releases-physics-and-gestures}

**0.1.0 中尚未包含（Beta）。** 这些 API 将随下一个 `JoltSwiftUI` 版本发布，支持 iOS 17+ 和 macOS 14+。它们把 NativeScript 与 Web 上已有的[拖动](./drag)、[重力](./gravity)、[圆形物理](./circle-physics)、[交互图](./interaction-graphs)、[重新排序](./reorder)和[预设](./presets)带到 SwiftUI。另见[安装](./swiftui)和[资源所有权](./swiftui-motion)。

## 拖动松手 {#drag}

`JoltDragModel` 会使用松手时的速度。使用 `.snap` 时，视图以弹簧移动到离惯性落点最近的吸附点，因此一次短促的甩动可以越过多个吸附点。没有吸附点时，视图停在松手的位置。

```swift
@StateObject private var drag = try! JoltDragModel(
    bounds: .init(x: 0...240, y: 0...0),
    snaps: [0, 80, 160, 240].map { CGPoint(x: $0, y: 0) },
    axis: .x, rubberband: true)

Card().joltDrag(drag)
```

- `axis: .x` 或 `.y` 锁定另一个方向。
- `rubberband: true` 允许视图以递增的阻力越过边界，再弹回来。不启用时边界是硬性的：即使弹簧仍在收敛，视图也不会越界。
- `release: .inertia(friction: 0.998)` 滑行到边界内停下；如果模型有吸附点，则停在吸附点。
- 手指或鼠标在松开前静止超过 80 毫秒，就不会产生甩动。
- x 从起始边缘开始增长。在从右到左的布局中，视图现在跟随手指；此前会朝相反方向移动。

启用“减弱动态效果”时，视图直接到达目标位置。

## 重力与延迟 {#gravity}

```swift
Ball().joltMotion(
    to: dropped ? try! JoltPose(y: 120) : .identity,
    transition: try! .gravity(acceleration: 1800, restitution: 0.55).delay(90))
```

`.gravity` 以“点每二次方秒”的加速度落向目标，并在目标处弹跳而不越过它。`restitution` 是每次弹跳保留的速度比例，从 0 到小于 1；如果某个值需要超过 512 次弹跳或 60 秒，动画开始时会被拒绝。在 `joltMotion` 中，姿态沿变化的直线下落，中断由 SwiftUI 混合。`JoltMotionValue` 则会传递速度。

`.delay(_:)` 适用于所有过渡，`JoltPresetParameters(delay:)` 适用于所有预设。重复动画只在第一遍之前等待。

`JoltTransition.Kind` 新增了 `gravity` 和 `segments` 两个分支。如果代码中的 switch 穷举了所有分支，请补上它们。

## popOut 与强调预设 {#attention}

与共享配方一样，`JoltPreset.popOut` 在离开前会先略微放大。九个强调预设叠加在视图自身的姿态上播放，然后回到该姿态：`pulse`、`bounce`、`shake`、`wiggle`、`heartbeat`、`jelly`、`flash`、`tada` 和 `spin`。

```swift
Bell().joltAttention(.shake, trigger: unread)
Dot().joltAttention(.pulse, while: recording)
```

`milliseconds:` 会拉伸整个配方。如需从模型中控制，请持有一个 `JoltAttentionPlayer`，它提供 `play`、`finish`、`cancel` 和 `pause`。“减弱动态效果”会跳过移动视图的预设，并保留 `flash`。

<Clip name="swiftui-release-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，XCTest 真实触摸：缓慢松手停在附近的吸附点，甩动到达最后一个，弹性边缘弹回，四个小球依次延迟下落，卡片以 popOut 离开，并播放五个强调预设。并非真机录制。" />

## 圆形物理 {#physics}

`JoltPhysicsWorld` 运行与 NativeScript iOS 插件相同的 C 内核：圆形会下落、碰撞、挂在弹簧上，并停在吸附点。`JoltPhysicsBoard` 用你的视图绘制它们。

```swift
@StateObject private var world = try! JoltPhysicsWorld(
    size: CGSize(width: 340, height: 440),
    bodies: [
        .init("swing", radius: 30, x: 80, y: 120,
              attachment: .init(anchor: CGPoint(x: 110, y: 0), length: 110, line: .init())),
        .init("ball", radius: 40, x: 170, y: 220, mass: 2),
    ])

JoltPhysicsBoard(world) { id in Circle().fill(id == "ball" ? .indigo : .cyan) }
    .frame(width: 340, height: 440)
```

位置是以点为单位的圆心，在所有语言中 x 都向右。画板尺寸不同时，位置、锚点和吸附点会缩放；半径和弹簧长度不变。物体的视图只构建一次，而不是每帧构建。

|                | 限制                                                |
| -------------- | --------------------------------------------------- |
| 物体           | 1–16 个，半径 12–256 pt，质量 0.1–100，初始不能重叠 |
| 速度           | 1,200 pt/s，手指按住物体时同样适用                  |
| 物体之间的弹簧 | 32 个，每个物体最多 4 个                            |
| 吸附点         | 每个物体 1–8 个；不能与锚点或连接同时使用           |

`impulse`、`attach`、`link`、`unlink`、`snap(_:to:)`、`reset`、`cancel`、`pause`、`play` 和 `snapshot()` 用于控制物理世界。所有物体静止后时钟停止。`status` 的值为 `running`、`sleeping`、`paused`、`invalidBounds` 或 `disposed`。超过 100 毫秒的卡顿会被丢弃，不会补算。“减弱动态效果”会暂停物理世界；只有当运动本身就是内容时才传入 `reducedMotion: .ignore`。

物体没有自带的辅助功能操作。凡是用户必须完成的操作，请提供调用 `snap(_:to:)` 或 `impulse` 的按钮。

<Clip name="swiftui-physics-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，XCTest 真实触摸：一个圆被抛出，另一个停在吸附点，弹簧把第三个拉向手指，随后是冲量、暂停和重置。并非真机录制。" />

## 图中的捏合、旋转与应用目标 {#graphs}

`JoltInteractionGraph` 现在支持 `pinch` 和 `rotate` 输入、使用 `start: 'pointer'` 的拖动值，以及由代码设置的目标。所用文档与[其他平台](./interaction-graphs#inputs)相同。

```swift
try graph.move("scale", to: 1)                  // with the value's own spring
try graph.move("split", to: 160, animated: false)
let speed = try graph.velocity("x")
```

`move` 让值保持在边界内，忽略吸附点；如果名称不是拖动值则抛出错误。捏合和旋转使用 SwiftUI 的 `MagnifyGesture` 与 `RotateGesture`，因此启动阈值由 Apple 决定。`scroll` 输入仍会被拒绝。

<Clip name="swiftui-graph-gestures-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，XCTest 真实触摸：双指将照片放大到 2 倍并旋转到 90°，单指平移，应用将其复位；随后点按放置分隔线，拖动移动它，再由应用居中。并非真机录制。" />

## 横向与网格重新排序 {#reorder}

`JoltReorderCollection` 拖动整个项目：iOS 上长按 350 毫秒后开始，macOS 上用鼠标可立即开始。模型的 `layout` 决定排列方式。

```swift
@StateObject private var photos = try! JoltReorderModel(
    ids, rowHeight: 84, spacing: 10, layout: .grid(columns: 3)) { move in
        save(move.key, before: move.beforeKey)
    }

JoltReorderCollection(photos) { id in Photo(id) }
```

- `.horizontal`：`rowHeight` 是项目宽度。`measuresRows: true` 会测量每个宽度。
- `.grid(columns:)`：等大的单元格平分宽度；`rowHeight` 是单元格高度。
- 将项目停在边缘附近会自动滚动。横向顺序和网格列遵循布局方向。
- VoiceOver 提供 "Move back" 和 "Move forward" 操作，可以[翻译](./accessibility-text#swiftui)。在 macOS 上，方向键移动获得焦点的项目。
- 启用“减弱动态效果”时，重新排序不带动画。

`JoltReorderList` 和 `JoltLazyReorderList` 没有变化。

<Clip name="swiftui-reorder-ios" caption="iPhone 17 Pro / iOS 27.0 模拟器，XCTest 真实触摸：横向列表中的一个项目移动两位，另一个在边缘滚动到末尾，随后两个网格单元格移动，其中一个在网格滚动时移动。并非真机录制。" />

## 帧率 {#frame-rate}

`JoltClock` 请求显示器的最高刷新率，最高 120 Hz。配备 ProMotion 的 iPhone 还需要在应用的 Info.plist 中加入以下键；否则 iOS 会让时钟保持在 60 Hz。Xcode 不会通过构建设置添加它，因此请写入 Info.plist 文件。

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

`try JoltClock.shared.setFrameRate(.upTo(60))` 可设置更低的上限（10 到 240）以节省电量。在配备 120 Hz 显示器的 Mac 上，此改动前后时钟均测得每秒 120 次更新，使用 `.upTo(30)` 时为 29.7 次。尚未在 iPhone 上测量 ProMotion。

## 验证与限制 {#limits}

生成的测试夹具将重力、拖动松手、延迟、popOut、强调预设和完整的物理过程与共享的 TypeScript 求解器进行比对。界面测试在 iOS 模拟器上用真实触摸操作四个演示页，也包括从右到左的布局。录屏来自 iOS 模拟器，展示的是行为，而非真机性能。
