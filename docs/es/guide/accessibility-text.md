# Texto de accesibilidad {#accessibility-text}

Algunos controladores dan al elemento que gestionan una etiqueta, un valor hablado o acciones con nombre. Cada uno de esos textos tiene un valor por defecto en inglés y una opción que lo sustituye: una app traducida no habla inglés en medio de la pantalla, y "Medio abierto" puede ocupar el lugar de `50%`. El texto que pasa la propia app, como el `label` de un sheet o el `label` de un destino de drop, se dice tal como se indicó.

Las opciones de NativeScript existen desde **0.1.0-beta.17**, y el `value` del sheet desde **0.1.0-rc.4**. La opción `accessibility` del sheet Web y los parámetros de SwiftUI existen desde **0.1.0-rc.19** ([#563](https://github.com/rafaelaugustos/jolt/issues/563)); hasta entonces, esas dos superficies dicen los valores por defecto de las tablas.

## NativeScript {#nativescript}

| Dónde                                                 | Por defecto                                                                                              | Se sustituye con                                                          |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [`bottomSheet`](./bottom-sheet), etiqueta del tirador | `Bottom sheet`, solo cuando el tirador no tiene `accessibilityLabel`                                     | `accessibility.label`                                                     |
| `bottomSheet`, valor del tirador                      | `Closed`, o el punto tal como se escribió (`40%`, `320`, `content`); sin valor cuando hay un único punto | `accessibility.value(point)`, con `null` cuando está cerrado              |
| `bottomSheet`, acciones del tirador                   | `Expand`, `Collapse`, `Dismiss`                                                                          | `accessibility.expand`, `accessibility.collapse`, `accessibility.dismiss` |
| [`reorder`](./reorder), acciones del tirador          | `Move up`, `Move down`                                                                                   | `accessibility.moveUp`, `accessibility.moveDown`                          |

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

| Dónde                                                            | Por defecto                                                                                                                     | Se sustituye con                                                                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [`bottomSheet`](./web-platforms#sheet), `aria-label` del tirador | `Sheet height`                                                                                                                  | `accessibility.label`; la opción `label` anterior sigue funcionando y `accessibility.label` tiene prioridad                   |
| `bottomSheet`, `aria-valuetext` del tirador                      | `Closed`, o el punto tal como se escribió (`40%`, `320`, `content`)                                                             | `accessibility.value(point)`, con `null` cuando está cerrado                                                                  |
| [`reorder`](./web-gestures), región viva                         | `{label}, {phase}, position {n} of {total}.` La etiqueta es la clave y la fase es `picked up`, `moved`, `dropped` o `cancelled` | `accessibility.label(key)` para el nombre, o `accessibility.announcement(key, position, total, phase)` para la frase completa |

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

El tirador Web es un slider. Expandir, contraer y cerrar son sus teclas de flecha, Home, End y Escape, así que no hay nombres de acción que traducir. `value` se llama cuando cambia el punto seleccionado y en `remeasure()`; llame a `remeasure()` después de que la app cambie de idioma. Devolver `undefined` elimina `aria-valuetext`, y se lee la altura de `aria-valuenow`. Un `value` que lanza un error se informa al manejador de errores del runtime y se dice el valor por defecto.

## SwiftUI {#swiftui}

| Dónde                                                              | Por defecto                                                                            | Se sustituye con                                                                                                                                 |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tirador de [`JoltBottomSheet`](./swiftui-geometry)                 | Valor `{height} points`; acciones `Expand`, `Collapse`, `Dismiss`                      | `accessibility: JoltSheetAccessibility(expand:collapse:dismiss:value:)`; `value` recibe el punto, `nil` cuando está cerrado, y la altura visible |
| Filas de [`JoltReorderList`](./swiftui-geometry)                   | Tirador `Move {key}`; valor `Position {n} of {total}`; acciones `Move up`, `Move down` | `accessibility: JoltReorderAccessibility(handle:position:moveUp:moveDown:)`                                                                      |
| Elementos de [`JoltReorderCollection`](./swiftui-dynamics#reorder) | Valor `Position {n} of {total}`; acciones `Move back`, `Move forward`                  | `accessibility: JoltReorderAccessibility(position:moveBack:moveForward:)`                                                                        |
| [`joltGestures`](./swiftui-characters)                             | Acciones `Rotate left`, `Rotate right`, `Reset transform`                              | `accessibility: JoltGestureAccessibility(rotateLeft:rotateRight:reset:)`                                                                         |
| [`joltDropSource`, `joltDropHandle`](./swiftui-characters)         | Acciones `Move to {target label}`, `Return to origin`                                  | `accessibility: JoltDropAccessibility(move:cancel:)`; la etiqueta del destino viene de `JoltDropTarget(label:)`                                  |
| `joltDrag`                                                         | Valor `{x}, {y}`, el desplazamiento redondeado                                         | `accessibilityValue:`                                                                                                                            |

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

Todos los parámetros son opcionales y conservan el valor por defecto en inglés. `JoltInspectorPanel` es una herramienta de desarrollo y sigue en inglés.

## Qué se verificó {#what-was-checked}

Chromium, Firefox y WebKit leen el `aria-label` y el `aria-valuetext` sustituidos en cada punto, en el estado cerrado, en un cambio de idioma y al descartar. En el simulador de iOS 27, XCUITest lee el valor sustituido de `JoltBottomSheet` en dos puntos. Ambos leen el árbol de accesibilidad; ninguno escucha VoiceOver, TalkBack ni un lector de pantalla de escritorio.
