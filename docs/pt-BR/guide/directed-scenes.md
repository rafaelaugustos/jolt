# Cenas dirigidas

**No código-fonte, ainda não publicado (Beta).** `stageScene()` dirige uma [cena amostrada](./sampled-scenes) com quatro coisas escritas como dados: partes que seguem outras partes, regras de espaço, uma câmera e valores guiados pelo som. O resultado continua sendo uma função do tempo. Qualquer instante, em qualquer ordem, dá o mesmo frame, então uma cena dirigida exporta, navega pelo tempo e toca de trás para frente como a cena por baixo dela. Web, NativeScript, Node e workers usam uma única entrada, e o SwiftUI lê o mesmo JSON como `JoltSceneStaging`.

Esta câmera move camadas planas. Ela não tem relação com a [câmera do SceneKit](./scene-camera), que move uma câmera 3D de verdade no iOS.

```ts
import { createScene } from '@rafaelaugusto/jolt/scene'
import { stageScene } from '@rafaelaugusto/jolt/scene/stage'

const staged = stageScene(createScene(document), {
  viewport: { width: 760, height: 300 },
  nodes: {
    lead: { x: 60, y: 130, width: 48, height: 48 },
    tail: { x: 72, y: 142, width: 24, height: 24 },
    label: { x: 130, y: 138, width: 150, height: 32 },
    wall: { x: 330, y: 60, width: 56, height: 130 },
    sun: { x: 560, y: 20, width: 60, height: 60, z: 900 },
  },
  secondary: [
    { type: 'follow', node: 'tail', target: 'lead', stiffness: 140, damping: 14 },
  ],
  constraints: [
    { type: 'distance', node: 'label', target: 'lead', min: 90, max: 130 },
    { type: 'avoid', node: 'label', others: ['wall'], gap: 8 },
    { type: 'inside', node: 'label', padding: 8 },
  ],
  camera: { follow: { node: 'lead', stiffness: 36, damping: 10 }, perspective: 800 },
})

staged.sampleAt(1200).nodes.label // { x: …, y: … }
```

`nodes` diz onde cada nó repousa: a caixa dele no viewport e uma profundidade `z` opcional, em que maior é mais longe. Um frame mantém o significado que tem numa cena amostrada: `x` e `y` são deslocamentos a partir dessa caixa, então o que desenha uma cena amostrada desenha uma dirigida. `duration` cresce com o tempo que as molas levam para assentar e com a duração do áudio.

Cada instante é montado numa ordem fixa: a cena, depois o áudio, o movimento secundário, as regras e a câmera. Passe `null` no lugar da cena para dirigir uma interface que não tem animação própria.

## Movimento secundário {#secondary}

| Tipo      | O que faz                                                                                                                                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `follow`  | Copia `properties` de `target` (`x` e `y` por padrão), na proporção de `amount`. `delay` atrasa em milissegundos. `stiffness` acrescenta uma mola, que passa do ponto a menos que `damping` suba. `anticipate` recua contra o movimento que vem em `lead` ms. |
| `sway`    | Inclina `property` (`rotate`) em `amount` por unidade de velocidade do alvo em `axis`, em unidades por segundo, até `limit` graus. É uma mola, então volta quando o alvo para.                                                                                |
| `breathe` | Soma a `property` um seno de `amount` a cada `period` milissegundos. `phase` desloca o ciclo, de 0 a 1.                                                                                                                                                       |

Seguidores podem seguir seguidores, o que forma uma corrente. As molas são resolvidas desde o início da cena em passos fixos e ficam em cache, então o instante 2000 é o mesmo se você tocou até ele ou pulou direto.

<Clip name="swiftui-stage-secondary-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: três seguidores perseguem o líder em corrente, um anel chega atrasado, a etiqueta balança com a velocidade, o bloco recua antes de se mover e o selo respira. Depois a cena toca de trás para frente e um slider visita instantes fora de ordem. Não é gravação em aparelho físico." />

## Regras espaciais {#constraints}

| Tipo       | O que mantém                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| `inside`   | O nó dentro de `bounds`, ou do viewport, menos `padding`.                                               |
| `avoid`    | O nó fora de `others`, com um `gap`, saindo pelo caminho mais curto.                                    |
| `distance` | A distância entre os centros do nó e de `target` entre `min` e `max`.                                   |
| `lookAt`   | O lado direito do nó apontando para `target`. `offset` soma graus.                                      |
| `flow`     | `nodes` em linhas que quebram em `bounds`, ou no viewport, com um `gap`. `align` é `start` ou `center`. |

As regras rodam na ordem em que você escreve, quatro vezes seguidas, então a última vence quando duas discordam. Deixe por último a regra que mais importa.

As regras também valem fora da reprodução. `resolve(frame)` aplica as regras e a câmera a valores que você já tem, como um arrasto em andamento, e quando o espaço muda você monta de novo com o novo viewport:

```ts
const rules = stageScene(null, { viewport, nodes, constraints })
const { nodes: placed } = rules.resolve({
  time: 0,
  nodes: { pointer: { x: dragX, y: dragY } },
})
```

<Clip name="swiftui-stage-constraints-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: um dedo arrasta o ponteiro. O rótulo mantém a distância, fica dentro do palco e nunca cobre a parede, a seta continua apontando para o ponteiro e os quatro chips quebram em duas linhas quando o palco estreita. Não é gravação em aparelho físico." />

## Câmera {#camera}

| Campo                    | Significado                                                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `x`, `y`, `zoom`, `roll` | Para onde a câmera olha, quão perto e a inclinação em graus.                                                                                           |
| `follow`                 | Mantém um nó no centro. Com `stiffness` a câmera o acompanha com uma mola.                                                                             |
| `frame`                  | Mantém `nodes` em quadro com `padding`, com zoom entre `min` e `max`. Ajusta ao viewport, então outra proporção de tela reenquadra a mesma cena.       |
| `perspective`            | Distância do olho até a profundidade 0. Um nó na profundidade `z` é desenhado com `perspective / (perspective + z)` do tamanho e se move nessa medida. |
| `dolly`                  | Leva a câmera para dentro da profundidade. Um número, ou `{ node, property }` para animar a partir da cena.                                            |
| `orbit`                  | Gira a câmera em torno do eixo vertical na profundidade `pivot`, em graus.                                                                             |
| `focus`                  | Profundidade de campo: `node` ou `depth` fica nítido e o resto ganha `blur` com a distância, conforme `aperture`, até `max`.                           |
| `node`                   | Um nó de controle na cena: `x` e `y` deslocam, `scale` dá zoom, `rotate` inclina e `rotateY` orbita. É assim que se anima um movimento de câmera.      |

A câmera escreve o resultado em cada nó: `x`, `y`, `scaleX`, `scaleY` e `rotate` como antes, mais `blur` em pixels e `zIndex` para o empilhamento, com os nós mais próximos por cima. Um nó atrás do olho recebe `opacity: 0`. O frame também traz `camera`, a pose em uso, como `{ x, y, zoom, rotate, orbit, dolly }`.

<Clip name="swiftui-stage-camera-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: três planos de uma mesma cena. Follow acompanha o sujeito com as camadas distantes fora de foco, Frame mantém dois sujeitos em quadro e se reajusta quando o palco fica vertical, e Orbit gira em torno deles com desfoque de profundidade. Não é gravação em aparelho físico." />

## Áudio {#audio}

O áudio chega à cena como números: um `envelope` de volume e `marks` com tempo. Um drive transforma um deles numa propriedade.

```ts
import {
  amplitudeEnvelope,
  detectBeats,
  pausesBetween,
} from '@rafaelaugusto/jolt/scene/stage'

const buffer = await context.decodeAudioData(bytes)
const envelope = amplitudeEnvelope(buffer.getChannelData(0), buffer.sampleRate)
const words = [
  { time: 300, type: 'word', value: 'Jolt', duration: 380 },
  { time: 800, type: 'word', value: 'moves', duration: 600 },
]
const audio = {
  envelope,
  marks: [...detectBeats(envelope), ...words, ...pausesBetween(words), ...phonemes],
  drive: [
    { node: 'bar', property: 'scaleY', source: 'envelope', mode: 'set', smooth: 60 },
    { node: 'ring', property: 'scale', source: 'beat', shape: 'pulse', amount: 0.3 },
    { node: 'caption', property: 'opacity', source: 'word', shape: 'gate', mode: 'set' },
    {
      node: 'mouth',
      property: 'scaleY',
      source: 'phoneme',
      values: { AA: 1, M: 0.06 },
      mode: 'set',
    },
  ],
}
```

| Forma   | Nível ao longo do tempo                                                                              |
| ------- | ---------------------------------------------------------------------------------------------------- |
| `pulse` | Salta para a força da marca e some em `decay` ms. Para batidas.                                      |
| `gate`  | Sobe em `attack` ms, segura pela `duration` da marca e cai em `release` ms. Para palavras e pausas.  |
| `table` | Busca o valor da marca em `values` e chega nele em `blend` ms; `rest` entre as marcas. Para fonemas. |

`source: 'envelope'` lê o volume direto, com média sobre `smooth` ms. O nível é multiplicado por `amount` e entra na propriedade conforme `mode`: `add`, `multiply` ou `set`. Sem modo, escala e opacidade multiplicam e o resto soma.

O Jolt mede o volume, encontra batidas como saltos de volume e encontra pausas como intervalos entre marcas. Palavras e fonemas vêm de você, por exemplo dos tempos que um serviço de fala devolve: o Jolt não reconhece fala. Nada aqui toca som também. Toque o arquivo com o player da plataforma e amostre a cena no tempo do player.

<Clip name="swiftui-stage-audio-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: um trecho de 3,2 segundos dirige um rosto. O volume move a barra, oito batidas detectadas pulsam o anel, palavras com tempo preenchem a legenda, fonemas abrem a boca e a pausa a relaxa. O teste roda o demo sem som e o vídeo não tem áudio. Não é gravação em aparelho físico." />

## Web {#web}

A mesma chamada roda no navegador. Desenhar é com você: este exemplo escreve cada nó em CSS.

```ts
for (const [id, element] of elements) {
  const {
    x = 0,
    y = 0,
    rotate = 0,
    scaleX = 1,
    scaleY = 1,
    blur = 0,
    zIndex = 0,
  } = frame.nodes[id] as Record<string, number>
  element.style.transform = `translate(${x}px, ${y}px) rotate(${rotate}deg) scale(${scaleX}, ${scaleY})`
  element.style.filter = blur ? `blur(${blur}px)` : ''
  element.style.zIndex = String(Math.round(zIndex))
}
```

<Clip name="web-orchestration-directed-chromium" caption="Chromium no macOS: uma cena com seguidores, uma etiqueta que balança, um rótulo sob três regras, uma seta que olha para o líder e um anel na batida. Ela toca e volta, depois assumem uma câmera que segue com profundidade de campo e outra que enquadra dois sujeitos, e o palco estreita. Imagens de navegador." />

## SwiftUI {#swiftui}

O staging é o mesmo JSON, ou os mesmos valores montados em Swift, no iOS 17+ e no macOS 14+. `JoltStagedScene` é `Sendable`.

```swift
import JoltSwiftUI

let staged = try JoltScene(JoltMotionDocument(json: document))
    .staged(JoltSceneStaging(json: staging))

struct Stage: View {
    let frame: JoltSceneFrame
    var body: some View {
        ZStack(alignment: .topLeading) {
            Subject().joltFrame(frame["lead"])
            Label().joltFrame(frame["label"])
        }
    }
}

Stage(frame: staged.sample(at: time))
```

`joltFrame(_:)` também aplica o `blur` e o `zIndex` da câmera. Montado em Swift, um staging se lê como os dados:

```swift
let staging = JoltSceneStaging(
    viewport: .init(width: 340, height: 190),
    nodes: ["pointer": .init(x: 40, y: 60, width: 28, height: 28),
            "label": .init(x: 90, y: 20, width: 96, height: 26)],
    constraints: [
        .distance(node: "label", target: "pointer", min: 60, max: 90),
        .inside(node: "label", padding: 8),
    ])
let rules = try JoltStagedScene(staging: staging)
let placed = rules.resolve(["pointer": ["x": drag.width, "y": drag.height]])
```

`JoltAudioEnvelope(contentsOf:)` mede um arquivo de áudio com AVFoundation, `envelope.beats()` encontra batidas e `JoltAudioMark.pauses(between:)` encontra pausas.

## Limites {#limits}

- Os nós continuam planos e de frente para quem olha. A câmera move, escala e desfoca, e uma órbita os desloca pela profundidade sem girá-los.
- As regras enxergam caixas, não formas: a caixa reta em volta de cada nó depois de `x`, `y`, escala e rotação.
- `zIndex` ordena irmãos. Nós em contêineres diferentes seguem a ordem dos contêineres.
- Uma mola é resolvida por no máximo dez minutos de cena e mantém o valor depois disso.
- O NativeScript usa a mesma entrada e recebe os mesmos números. Aplicá-los às views a cada frame pelo JavaScript custa uma chamada nativa por view, então lá isso serve mais para exportar, gerar miniaturas e navegar pelo tempo do que para tocar.
- A detecção de batidas lê só o volume. Não acompanha andamento nem altura.

## Custo {#cost}

A entrada tem 5,4 KB em gzip sozinha e não acrescenta nada às outras. No Node 26 em um Mac com Apple Silicon, uma cena de 24 nós com 20 molas em corrente, três regras e uma câmera que segue levou cerca de 3 ms para montar, 5 ms para resolver uma vez seus 3,4 segundos de molas e cerca de 0,01 ms por frame depois disso.
