# 无障碍文本 {#accessibility-text}

有些控制器会为它管理的元素提供标签、朗读值或具名操作。这些字符串都有英文默认值，也都有可以替换它的选项：翻译后的应用不会在界面中间读出英文，也可以用“半开”代替 `50%`。应用自己传入的文本（例如面板的 `label` 或放置目标的 `label`）会按原样朗读。

NativeScript 的选项自 **0.1.0-beta.17** 起提供，面板的 `value` 自 **0.1.0-rc.4** 起提供。Web 面板的 `accessibility` 选项和 SwiftUI 参数自 **0.1.0-rc.19** 起提供（[#563](https://github.com/rafaelaugustos/jolt/issues/563)）；在此之前，这两个平台朗读表格中的默认值。

## NativeScript {#nativescript}

| 位置                                       | 默认值                                                                            | 替换方式                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [`bottomSheet`](./bottom-sheet) 手柄的标签 | `Bottom sheet`，仅当手柄没有 `accessibilityLabel` 时                              | `accessibility.label`                                                     |
| `bottomSheet` 手柄的值                     | `Closed`，或按原样写出的停靠点（`40%`、`320`、`content`）；只有一个停靠点时没有值 | `accessibility.value(point)`，关闭时为 `null`                             |
| `bottomSheet` 手柄的操作                   | `Expand`、`Collapse`、`Dismiss`                                                   | `accessibility.expand`、`accessibility.collapse`、`accessibility.dismiss` |
| [`reorder`](./reorder) 手柄的操作          | `Move up`、`Move down`                                                            | `accessibility.moveUp`、`accessibility.moveDown`                          |

```ts
import { bottomSheet } from '@rafaelaugusto/jolt/bottom-sheet'
import { reorder } from '@rafaelaugusto/jolt/reorder'

const names = { '40%': t('sheet.half'), '90%': t('sheet.full') }
bottomSheet(panel, {
  handle,
  snap: ['40%', '90%'],
  accessibility: {
    label: t('sheet.label'),
    expand: t('sheet.expand'),
    collapse: t('sheet.collapse'),
    dismiss: t('sheet.dismiss'),
    value: (point) => (point === null ? t('sheet.closed') : names[point]),
  },
})
reorder(list, {
  key: (item) => item.id,
  onCommit: (move) => save(move),
  accessibility: { moveUp: t('reorder.up'), moveDown: t('reorder.down') },
})
```

## Web {#web}

| 位置                                                       | 默认值                                                                                                       | 替换方式                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| [`bottomSheet`](./web-platforms#sheet) 手柄的 `aria-label` | `Sheet height`                                                                                               | `accessibility.label`；之前的 `label` 选项仍然有效，`accessibility.label` 优先                                  |
| `bottomSheet` 手柄的 `aria-valuetext`                      | `Closed`，或按原样写出的停靠点（`40%`、`320`、`content`）                                                    | `accessibility.value(point)`，关闭时为 `null`                                                                   |
| [`reorder`](./web-gestures) 的实时区域                     | `{label}, {phase}, position {n} of {total}.` 标签为键，阶段为 `picked up`、`moved`、`dropped` 或 `cancelled` | 用 `accessibility.label(key)` 替换名称，或用 `accessibility.announcement(key, position, total, phase)` 替换整句 |

```ts
const sheet = bottomSheet(runtime, panel, {
  host,
  handle,
  snap: ['40%', '90%'],
  accessibility: {
    label: t('sheet.label'),
    value: (point) => (point === null ? t('sheet.closed') : names[point]),
  },
})
onLocaleChange(() => sheet.remeasure())

reorder(runtime, container, {
  items: () => rows,
  onCommit: (move) => save(move),
  accessibility: {
    label: (key) => titles.get(key),
    announcement: (key, position, total, phase) =>
      t(`reorder.${phase}`, { title: titles.get(key), position, total }),
  },
})
```

Web 手柄是一个滑块。展开、收起和关闭由方向键、Home、End 和 Escape 完成，因此没有需要翻译的操作名称。`value` 在所选停靠点变化时以及 `remeasure()` 时调用；应用切换语言后请调用 `remeasure()`。返回 `undefined` 会移除 `aria-valuetext`，此时读出 `aria-valuenow` 中的高度。`value` 抛出的错误会交给运行时的错误处理器，并朗读默认值。

## SwiftUI {#swiftui}

| 位置                                                         | 默认值                                                                       | 替换方式                                                                                                                |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [`JoltBottomSheet`](./swiftui-geometry) 的手柄               | 值 `{height} points`；操作 `Expand`、`Collapse`、`Dismiss`                   | `accessibility: JoltSheetAccessibility(expand:collapse:dismiss:value:)`；`value` 接收停靠点（关闭时为 `nil`）和可见高度 |
| [`JoltReorderList`](./swiftui-geometry) 的行                 | 手柄 `Move {key}`；值 `Position {n} of {total}`；操作 `Move up`、`Move down` | `accessibility: JoltReorderAccessibility(handle:position:moveUp:moveDown:)`                                             |
| [`JoltReorderCollection`](./swiftui-dynamics#reorder) 的项目 | 值 `Position {n} of {total}`；操作 `Move back`、`Move forward`               | `accessibility: JoltReorderAccessibility(position:moveBack:moveForward:)`                                               |
| [`joltGestures`](./swiftui-characters)                       | 操作 `Rotate left`、`Rotate right`、`Reset transform`                        | `accessibility: JoltGestureAccessibility(rotateLeft:rotateRight:reset:)`                                                |
| [`joltDropSource`、`joltDropHandle`](./swiftui-characters)   | 操作 `Move to {target label}`、`Return to origin`                            | `accessibility: JoltDropAccessibility(move:cancel:)`；目标标签来自 `JoltDropTarget(label:)`                             |
| `joltDrag`                                                   | 值 `{x}, {y}`，即取整后的偏移                                                | `accessibilityValue:`                                                                                                   |

```swift
JoltBottomSheet(
  panel, label: String(localized: "Details"),
  accessibility: .init(
    expand: String(localized: "Expand"),
    collapse: String(localized: "Collapse"),
    dismiss: String(localized: "Dismiss"),
    value: { point, height in
      switch point {
      case nil: String(localized: "Closed")
      case .fraction(0.5): String(localized: "Half open")
      default: String(localized: "\(Int(height)) points")
      }
    })
) { background } content: { details }

JoltReorderList(
  order,
  accessibility: .init(
    handle: { String(localized: "Move \($0)") },
    position: { String(localized: "Position \($0) of \($1)") },
    moveUp: String(localized: "Move up"),
    moveDown: String(localized: "Move down"))
) { key in Text(key) }

card.joltGestures(
  gesture,
  accessibility: .init(
    rotateLeft: String(localized: "Rotate left"),
    rotateRight: String(localized: "Rotate right"),
    reset: String(localized: "Reset transform")))

source.joltDropSource(
  zones,
  accessibility: .init(
    move: { String(localized: "Move to \($0)") },
    cancel: String(localized: "Return to origin")))

chip.joltDrag(drag, accessibilityValue: { String(localized: "x \(Int($0.x)), y \(Int($0.y))") })
```

所有参数都是可选的，并保留英文默认值。`JoltInspectorPanel` 是开发工具，保持英文。

## 已验证的内容 {#what-was-checked}

Chromium、Firefox 和 WebKit 在每个停靠点、关闭状态、切换语言和销毁时读取替换后的 `aria-label` 与 `aria-valuetext`。在 iOS 27 模拟器上，XCUITest 在两个停靠点读取 `JoltBottomSheet` 替换后的值。两者读取的都是无障碍树，并未监听 VoiceOver、TalkBack 或桌面屏幕阅读器的语音输出。
