# Gravação de movimento

**No código-fonte, ainda não publicado (Beta).** Faça um movimento uma vez, com um arrasto, uma mola ou uma animação que outra ferramenta roda, e guarde-o como um documento de movimento. Você pode editar esse documento, tocá-lo com `animate()` e amostrá-lo com [`createScene()`](./sampled-scenes). Web, NativeScript, Node e SwiftUI usam o mesmo gravador e escrevem o mesmo JSON.

```ts
import { createRecorder } from '@rafaelaugusto/jolt/scene/record'

const recorder = createRecorder()
recorder.capture(0, { card: { x: 0, y: 0, opacity: 1 } })
recorder.capture(16.7, { card: { x: 4, y: -1, opacity: 1 } })
// uma chamada por frame
recorder.cue('release', 420)
const document = recorder.finish()
```

`capture(time, nodes)` recebe milissegundos de qualquer relógio e números por nó, nas unidades de `animate()`. `cue(name, time)` marca um instante. `finish()` devolve o documento.

## O que você recebe {#document}

```json
{
  "version": 1,
  "motions": {
    "card": {
      "keyframes": { "x": [0, 180, 0], "rotate": [0, 36, 0] },
      "transition": { "duration": 1900, "ease": "linear", "times": [0, 0.21, 1] }
    }
  },
  "sequences": {
    "recording": {
      "steps": [
        { "target": "card", "motion": "card", "at": 0 },
        { "cue": "release", "at": 420 }
      ]
    }
  }
}
```

- Um movimento por nó, com o nome do nó. O tempo começa na primeira captura.
- Só os keyframes de que o movimento precisa. Um movimento reto fica com dois; uma curva fica com quantos forem necessários para caber na tolerância. Entre keyframes o valor anda em linha reta.
- Uma propriedade que nunca sai do valor neutro fica de fora.
- Os números são arredondados para duas casas, quatro para opacidade e escala.

| Opção       | Significado                                                                                                                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tolerance` | O maior erro que uma amostra descartada pode deixar. Um número para todas as propriedades, ou um por propriedade. Padrões: 0,5 para posições e ângulos, 0,01 para opacidade, 0,005 para escala. |
| `sequence`  | Nome da sequência no documento. `recording` por padrão.                                                                                                                                         |

## Reprodução {#replay}

Um movimento gravado traz os argumentos de `animate()`, e o documento inteiro é uma cena:

```ts
const { keyframes, transition } = document.motions.card
motion.animate(view, keyframes, transition)

const scene = createScene(document)
scene.sampleAt(scene.duration / 2).nodes.card
```

Como o documento é dado, editar é editar JSON: corte keyframes, mude uma duração, ou leve o movimento para outra sequência e dê outra curva a ele.

## Web {#web}

`recordElements()` lê os elementos por você. A cada frame de animação pega a translação, a escala, a rotação e a opacidade que o navegador calculou para cada elemento, não importa o que o mova: o Jolt, CSS, outra biblioteca ou um ponteiro.

```ts
import { recordElements } from '@rafaelaugusto/jolt/web/record'

const recording = recordElements({ card, badge })
// faça o movimento
recording.cue('release')
const document = recording.stop()
```

`cue(name)` marca o instante e tira uma amostra dele, então um pico entre dois frames não se perde. `stop()` tira uma última amostra e devolve o documento. `cancel()` descarta. As opções são as de `createRecorder()`.

<Clip name="web-orchestration-record-chromium" caption="Chromium no macOS: um arrasto real do ponteiro é gravado, com a mola que traz o cartão de volta. Depois o segundo cartão reproduz o documento, amostrado para frente e para trás, tocado por animate() e navegado pelo slider. Imagens de navegador." />

## SwiftUI {#swiftui}

`joltRecord` captura os valores com que uma view é desenhada enquanto há um gravador, no iOS 17+ e no macOS 14+. Isso inclui cada frame de uma animação do SwiftUI e um gesto em andamento.

```swift
import JoltSwiftUI

@State private var recorder: JoltRecorder?
@State private var offset = CGSize.zero

Card()
    .offset(offset)
    .rotationEffect(.degrees(offset.width / 5))
    .joltRecord("card", in: recorder, x: offset.width, y: offset.height, rotate: offset.width / 5)

Button("Record") { recorder = try? JoltRecorder() }
Button("Stop") {
    let document = try? recorder?.finish()
    recorder = nil
}
```

Passe a `joltRecord` os mesmos valores que você dá a `offset`, `scaleEffect`, `rotationEffect` e `opacity`. `document.json.text(pretty: true)` dá o JSON, e `JoltScene(document)` reproduz com [`joltFrame`](./sampled-scenes#swiftui). Para valores que o SwiftUI não anima, chame `recorder.capture(_:at:)` você mesmo.

<Clip name="swiftui-record-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: um dedo arrasta o cartão e solta durante a gravação. As 147 amostras viram 39 keyframes em JSON, e um segundo cartão os reproduz para frente, para trás e em instantes escolhidos num slider. Não é gravação em aparelho físico." />

## Limites {#limits}

- `recordElements()` lê transformações 2D e opacidade. Uma rotação 3D não é lida, nem movimento que vem do layout, como uma mudança de `width` ou `left`.
- Entre duas amostras a rotação é lida pelo caminho mais curto, então mais de meia volta dentro de um frame é lida ao contrário.
- É uma ferramenta de autoria. Ler o estilo calculado a cada frame obriga o navegador a resolver estilos, então deixe-a fora do que você publica.
- O SwiftUI não expõe os valores com que uma view é desenhada, então `joltRecord` grava o que você passa.
- O NativeScript não tem leitor de views. As animações dele rodam na plataforma, e perguntar a posição de uma view a cada frame custaria uma chamada nativa por view por frame. Alimente `createRecorder()` com valores que você já tem, como os de um gesto de pan.
- Cores, texto e paths não são gravados.

## Custo {#cost}

`/scene/record` tem 1,5 KB em gzip e `/web/record` 2,0 KB, e nenhuma das duas é carregada por outras entradas. No Node 26 em um Mac com Apple Silicon, dez segundos a 60 fps para dois nós levaram 0,8 ms para capturar e 1,3 ms para reduzir.
