# Accessibility text

Some controllers give the element they manage a label, a spoken value or named actions. Each of those strings has an English default and an option that replaces it, so a translated app does not speak English in the middle of a screen and "Half open" can stand in for `50%`. Text the app passes itself, such as a sheet `label` or a drop target's `label`, is spoken as given.

The NativeScript options exist since **0.1.0-beta.17**, and the sheet's `value` since **0.1.0-rc.4**. The Web sheet `accessibility` option and the SwiftUI parameters exist since **0.1.0-rc.19** ([#563](https://github.com/rafaelaugustos/jolt/issues/563)); until then the defaults in the tables are what those two surfaces speak.

## NativeScript {#nativescript}

| Where                                         | Default                                                                                | Replaced by                                                               |
| --------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [`bottomSheet`](./bottom-sheet) handle, label | `Bottom sheet`, only when the handle has no `accessibilityLabel`                       | `accessibility.label`                                                     |
| `bottomSheet` handle, value                   | `Closed`, or the stop as written (`40%`, `320`, `content`); no value for a single stop | `accessibility.value(point)`, with `null` when closed                     |
| `bottomSheet` handle, actions                 | `Expand`, `Collapse`, `Dismiss`                                                        | `accessibility.expand`, `accessibility.collapse`, `accessibility.dismiss` |
| [`reorder`](./reorder) handle, actions        | `Move up`, `Move down`                                                                 | `accessibility.moveUp`, `accessibility.moveDown`                          |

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

| Where                                                       | Default                                                                                                                           | Replaced by                                                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [`bottomSheet`](./web-platforms#sheet) handle, `aria-label` | `Sheet height`                                                                                                                    | `accessibility.label`; the earlier `label` option still works and `accessibility.label` wins                                 |
| `bottomSheet` handle, `aria-valuetext`                      | `Closed`, or the stop as written (`40%`, `320`, `content`)                                                                        | `accessibility.value(point)`, with `null` when closed                                                                        |
| [`reorder`](./web-gestures) live region                     | `{label}, {phase}, position {n} of {total}.` The label is the key and the phase is `picked up`, `moved`, `dropped` or `cancelled` | `accessibility.label(key)` for the name, or `accessibility.announcement(key, position, total, phase)` for the whole sentence |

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

The Web handle is a slider. Expanding, collapsing and dismissing are its Arrow, Home, End and Escape keys, so there are no action names to translate. `value` is called when the selected stop changes and on `remeasure()`; call `remeasure()` after the app switches language. Returning `undefined` removes `aria-valuetext`, and the height in `aria-valuenow` is read instead. A `value` that throws is reported to the runtime's error handler and the default is spoken.

## SwiftUI {#swiftui}

| Where                                                       | Default                                                                              | Replaced by                                                                                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [`JoltBottomSheet`](./swiftui-geometry) handle              | Value `{height} points`; actions `Expand`, `Collapse`, `Dismiss`                     | `accessibility: JoltSheetAccessibility(expand:collapse:dismiss:value:)`; `value` receives the stop, `nil` when closed, and the visible height |
| [`JoltReorderList`](./swiftui-geometry) rows                | Handle `Move {key}`; value `Position {n} of {total}`; actions `Move up`, `Move down` | `accessibility: JoltReorderAccessibility(handle:position:moveUp:moveDown:)`                                                                   |
| [`JoltReorderCollection`](./swiftui-dynamics#reorder) items | Value `Position {n} of {total}`; actions `Move back`, `Move forward`                 | `accessibility: JoltReorderAccessibility(position:moveBack:moveForward:)`                                                                     |
| [`joltGestures`](./swiftui-characters)                      | Actions `Rotate left`, `Rotate right`, `Reset transform`                             | `accessibility: JoltGestureAccessibility(rotateLeft:rotateRight:reset:)`                                                                      |
| [`joltDropSource`, `joltDropHandle`](./swiftui-characters)  | Actions `Move to {target label}`, `Return to origin`                                 | `accessibility: JoltDropAccessibility(move:cancel:)`; the target label comes from `JoltDropTarget(label:)`                                    |
| `joltDrag`                                                  | Value `{x}, {y}`, the rounded offset                                                 | `accessibilityValue:`                                                                                                                         |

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

Every parameter is optional and keeps its English default. `JoltInspectorPanel` is a development tool and stays in English.

## What was checked

Chromium, Firefox and WebKit read the replaced `aria-label` and `aria-valuetext` for each stop, the closed state, a language switch and disposal. On the iOS 27 simulator, XCUITest reads the replaced `JoltBottomSheet` value at two stops. Both read the accessibility tree; neither listens to VoiceOver, TalkBack or a desktop screen reader.
