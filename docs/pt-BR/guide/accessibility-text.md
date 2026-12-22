# Texto de acessibilidade

Alguns controladores dão ao elemento que gerenciam um rótulo, um valor falado ou ações com nome. Cada um desses textos tem um padrão em inglês e uma opção que o substitui: um app traduzido não fala inglês no meio da tela, e "Meio aberto" pode ocupar o lugar de `50%`. O texto que o próprio app passa, como o `label` de um sheet ou o `label` de um alvo de drop, é falado como foi informado.

As opções do NativeScript existem desde a **0.1.0-beta.17**, e o `value` do sheet desde a **0.1.0-rc.4**. A opção `accessibility` do sheet Web e os parâmetros do SwiftUI existem desde a **0.1.0-rc.19** ([#563](https://github.com/rafaelaugustos/jolt/issues/563)); até lá, essas duas superfícies falam os padrões das tabelas.

## NativeScript {#nativescript}

| Onde                                            | Padrão                                                                                              | Substituído por                                                           |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [`bottomSheet`](./bottom-sheet), rótulo da alça | `Bottom sheet`, só quando a alça não tem `accessibilityLabel`                                       | `accessibility.label`                                                     |
| `bottomSheet`, valor da alça                    | `Closed`, ou o ponto como foi escrito (`40%`, `320`, `content`); sem valor quando há um único ponto | `accessibility.value(point)`, com `null` quando fechado                   |
| `bottomSheet`, ações da alça                    | `Expand`, `Collapse`, `Dismiss`                                                                     | `accessibility.expand`, `accessibility.collapse`, `accessibility.dismiss` |
| [`reorder`](./reorder), ações da alça           | `Move up`, `Move down`                                                                              | `accessibility.moveUp`, `accessibility.moveDown`                          |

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

| Onde                                                         | Padrão                                                                                                                    | Substituído por                                                                                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [`bottomSheet`](./web-platforms#sheet), `aria-label` da alça | `Sheet height`                                                                                                            | `accessibility.label`; a opção `label` anterior continua valendo e `accessibility.label` tem prioridade                   |
| `bottomSheet`, `aria-valuetext` da alça                      | `Closed`, ou o ponto como foi escrito (`40%`, `320`, `content`)                                                           | `accessibility.value(point)`, com `null` quando fechado                                                                   |
| [`reorder`](./web-gestures), região viva                     | `{label}, {phase}, position {n} of {total}.` O rótulo é a chave e a fase é `picked up`, `moved`, `dropped` ou `cancelled` | `accessibility.label(key)` para o nome, ou `accessibility.announcement(key, position, total, phase)` para a frase inteira |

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

A alça Web é um slider. Expandir, recolher e fechar são as teclas de seta, Home, End e Escape, então não há nomes de ação para traduzir. `value` é chamado quando o ponto selecionado muda e em `remeasure()`; chame `remeasure()` depois que o app trocar de idioma. Retornar `undefined` remove o `aria-valuetext`, e a altura em `aria-valuenow` é lida no lugar. Um `value` que lança erro é reportado ao handler de erros do runtime, e o padrão é falado.

## SwiftUI {#swiftui}

| Onde                                                           | Padrão                                                                           | Substituído por                                                                                                                           |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Alça do [`JoltBottomSheet`](./swiftui-geometry)                | Valor `{height} points`; ações `Expand`, `Collapse`, `Dismiss`                   | `accessibility: JoltSheetAccessibility(expand:collapse:dismiss:value:)`; `value` recebe o ponto, `nil` quando fechado, e a altura visível |
| Linhas da [`JoltReorderList`](./swiftui-geometry)              | Alça `Move {key}`; valor `Position {n} of {total}`; ações `Move up`, `Move down` | `accessibility: JoltReorderAccessibility(handle:position:moveUp:moveDown:)`                                                               |
| Itens de [`JoltReorderCollection`](./swiftui-dynamics#reorder) | Valor `Position {n} of {total}`; ações `Move back`, `Move forward`               | `accessibility: JoltReorderAccessibility(position:moveBack:moveForward:)`                                                                 |
| [`joltGestures`](./swiftui-characters)                         | Ações `Rotate left`, `Rotate right`, `Reset transform`                           | `accessibility: JoltGestureAccessibility(rotateLeft:rotateRight:reset:)`                                                                  |
| [`joltDropSource`, `joltDropHandle`](./swiftui-characters)     | Ações `Move to {target label}`, `Return to origin`                               | `accessibility: JoltDropAccessibility(move:cancel:)`; o rótulo do alvo vem de `JoltDropTarget(label:)`                                    |
| `joltDrag`                                                     | Valor `{x}, {y}`, o deslocamento arredondado                                     | `accessibilityValue:`                                                                                                                     |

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

Todos os parâmetros são opcionais e mantêm o padrão em inglês. O `JoltInspectorPanel` é uma ferramenta de desenvolvimento e continua em inglês.

## O que foi verificado

Chromium, Firefox e WebKit leem o `aria-label` e o `aria-valuetext` substituídos em cada ponto, no estado fechado, numa troca de idioma e no descarte. No simulador de iOS 27, o XCUITest lê o valor substituído do `JoltBottomSheet` em dois pontos. Os dois leem a árvore de acessibilidade; nenhum escuta o VoiceOver, o TalkBack ou um leitor de tela de desktop.
