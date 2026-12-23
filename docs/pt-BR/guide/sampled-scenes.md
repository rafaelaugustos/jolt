# Cenas amostradas

**No código-fonte, ainda não publicado (Beta).** `createScene()` responde a uma pergunta: como a cena inteira está neste instante? Não precisa de view, relógio nem frame de animação, então o mesmo documento de movimento serve para exportar vídeo, mover o cursor de um editor, gerar miniaturas, tocar ao contrário ou renderizar no servidor. Web, NativeScript, Node e workers usam a mesma entrada, e o SwiftUI tem a mesma API em `JoltScene`.

```ts
import { createScene } from '@rafaelaugusto/jolt/scene'

const scene = createScene(
  {
    version: 1,
    curves: { enter: { type: 'spring', duration: 620, bounce: 0.32 } },
    sequences: {
      intro: {
        steps: [
          {
            target: 'card',
            motion: { keyframes: { x: [-150, 0], opacity: [0, 1] }, transition: 'enter' },
          },
          {
            target: 'chips',
            at: '-220',
            motion: { keyframes: { y: [46, 0] }, transition: 'enter', stagger: 110 },
          },
          { cue: 'ready' },
        ],
      },
    },
  },
  { targets: { chips: ['chip-0', 'chip-1', 'chip-2'] } },
)

const frame = scene.sampleAt(617)
frame.nodes.card // { x: …, opacity: … }
```

Os tempos são em milissegundos, como no resto do Jolt. As chamadas são independentes: em qualquer ordem, direção ou quantidade, o quadro é o mesmo.

## O que você recebe {#frames}

- `sampleAt(ms)` devolve `{ time, nodes }`. Os números usam as unidades de `animate()`, `scale` vira `scaleX` e `scaleY`, e as cores voltam como `rgba()`. O tempo é limitado à cena.
- `duration` é quando tudo assentou. Um passo que repete para sempre a torna `Infinity`; `sampleAt()` continua funcionando.
- `cues` lista cada marca nomeada com seu tempo, para som ou legendas.
- `frames(fps)` entrega todos os quadros, do início até a cena assentar.

A renderização continua sua. Por exemplo, um quadro em CSS:

```ts
for (const { nodes } of scene.frames(60)) {
  const { x = 0, opacity = 1 } = nodes.card as Record<string, number>
  await draw(`transform: translate(${x}px); opacity: ${opacity}`)
}
```

## Opções {#options}

| Opção           | Significado                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `sequence`      | Qual sequência planejar. Opcional quando o documento tem só uma.                                                                    |
| `nodes`         | Valores antes do primeiro passo, como `{ card: { x: 40, backgroundColor: '#fff' } }`. Nós que nada anima ficam em todos os quadros. |
| `targets`       | Os nós por trás de um alvo, na ordem do stagger. Por padrão, um alvo é um nó com o mesmo nome.                                      |
| `parameters`    | Números para os parâmetros do documento.                                                                                            |
| `reducedMotion` | O movimento espacial fica no fim; opacidade e cores mantêm o tempo.                                                                 |
| `seed`          | Fixa as pausas sorteadas de um intervalo de `repeatDelay`.                                                                          |

## SwiftUI {#swiftui}

O mesmo documento dá os mesmos quadros em Swift, no iOS 17+ e no macOS 14+. `JoltScene` é `Sendable`: dá para planejar e amostrar fora do main actor.

```swift
import JoltSwiftUI

let scene = try JoltScene(
    JoltMotionDocument(json: data),
    targets: ["chips": ["chip-0", "chip-1", "chip-2"]])

struct Stage: View {
    let frame: JoltSceneFrame
    var body: some View {
        Card().joltFrame(frame["card"])
    }
}

for frame in try scene.frames(fps: 60) {
    let image = ImageRenderer(content: Stage(frame: frame)).cgImage
}
```

`joltFrame(_:)` aplica transformações, opacidade e sombra sem animar até elas. A pintura fica em `colors` do nó: `Color(frame["card"]!.colors["backgroundColor"]!)`.

<Clip name="swiftui-scene-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, interface em inglês, toques reais do XCTest: uma cena toca, toca ao contrário e depois um slider visita três instantes fora de ordem. Os seis quadros abaixo são amostras da mesma cena. Não é gravação em aparelho físico." />

## Regras que valem saber {#rules}

- O plano segue as [sequências](./sequences): um passo sem `at` espera o anterior chegar, o que numa mola acontece antes de assentar. Um passo que interrompe outro continua do valor e da velocidade dele.
- Um passo só mexe no nó quando começa. Para esconder um card até a entrada, dê `opacity: 0` em `nodes`. `seekableTimeline()` é diferente: segura o primeiro quadro desde o zero.
- Uma cena não tem layout. Porcentagens e outros valores que dependem de medida são recusados, assim como cores CSS por nome. Escreva cores em hex ou `rgb()`.
- Haptics são ignorados. Interações, callbacks e animação de layout ficam de fora.
- Arcos SVG são medidos exatamente no TypeScript e por curvas cúbicas no Swift, ambos dentro das 0,025 unidades que os caminhos amostrados já permitem.

## Custo {#cost}

A entrada não acrescenta nada às outras e tem 18,3 KB gzip sozinha, quase tudo o validador do documento e as curvas. No Node 26 em um Mac Apple Silicon, planejar 200 passos levou cerca de 5 ms, e cada quadro, com até 200 nós, cerca de 0,07 ms.
