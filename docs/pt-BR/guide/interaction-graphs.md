# Grafos de interação

Um grafo de interação descreve um gesto como dados: entradas alimentam valores, valores movem propriedades das views e só os eventos que você declara chegam ao seu código. `interaction()` compila uma interação de um documento de movimento em um programa compacto e o entrega a um executor por plataforma. O iOS o executa em Objective-C no display link, o Android em Java no Choreographer e a Web no loop de frames do runtime. Toque, molas, velocidade de soltura, pontos de encaixe, limites, mapeamentos e bindings ficam nesse executor; o JavaScript não é chamado a cada frame.

Disponível desde a **0.1.0-rc.24**, acompanhado pela #636. Alvos definidos pelo app, eventos de soltura e de repouso, entradas de pinch, rotação e ponteiro, relações entre gestos, `panFromPress` e ações de acessibilidade (#671, formato de programa 2) estão disponíveis desde a **0.1.0-rc.28**. As APIs `press()`, `drag()`, `gestures()` e `bottomSheet()` existentes não mudam; consulte [migração a partir das APIs de sessão](#migration).

## Descreva a interação {#document}

Uma interação fica em `interactions` em um documento de movimento da versão 1. Slots como `card` nomeiam views; você fornece as views ao executá-la. Quantidades são números ou referências `{ param, scale }` a `parameters`, e um parâmetro com padrão `null` precisa ser informado.

```ts
import type { MotionDocument } from '@rafaelaugusto/jolt/interaction'

export const dragSnap: MotionDocument = {
  version: 1,
  parameters: { width: null },
  interactions: {
    card: {
      inputs: { pan: { kind: 'pan', target: 'card', axis: 'x' } },
      values: {
        x: {
          kind: 'drag',
          input: 'pan',
          axis: 'x',
          bounds: [0, { param: 'width' }],
          rubberband: 0.55,
          release: {
            snap: [0, { param: 'width', scale: 0.5 }, { param: 'width' }],
            friction: 0.998,
            spring: 'snappy',
          },
        },
      },
      bindings: [{ target: 'card', property: 'x', value: 'x' }],
    },
  },
}
```

| Parte    | Suportado                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entradas | `pan` (`target`, `handle` opcional, `axis` `x`, `y` ou `both`) com `x`, `y`, `velocityX`, `velocityY`, `active`, `pointerX` e `pointerY`; `press` (`target`) com `pressed`, que vale 0 ou 1; `pinch` (`target`) com `scale`, `velocity` e `active`; `rotate` (`target`) com `rotation` em graus, `velocity` e `active`. `scroll` é válido em um documento, mas `interaction()` o recusa; folhas e carrosséis guiados por scroll usam a [rolagem nativa](./web-native-scrolling). |
| Valores  | `drag` segue um eixo do pan, a escala de um pinch ou uma rotação, com `initial`, `bounds`, `rubberband`, `release` opcionais e, para um pan, `start: 'pointer'`. `spring` segue outro valor ou canal com uma curva de mola nomeada ou inline. `program` avalia um programa escalar sobre outros valores.                                                                                                                                                                         |
| Bindings | `x`, `y`, `scale` (expande para `scaleX` e `scaleY`), `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY` e `opacity`, cada um opcionalmente por um `map` linear por partes com `clamp`. Propriedades de layout não podem ser vinculadas, então um grafo nunca dispara layout enquanto roda.                                                                                                                                                                                      |
| Eventos  | `{ value, crosses, direction }` dispara quando um valor cruza uma quantidade: `up` enquanto cresce, `down` enquanto diminui, `any` nos dois sentidos. `{ value, on: 'release' }` dispara quando um dedo solta um valor de drag, com o ponto que a regra de soltura escolheu. `{ value, on: 'settle' }` dispara uma vez quando esse valor fica em repouso. Os handlers recebem o valor.                                                                                           |

Posições são DIPs no NativeScript e pixels CSS na Web, rotação usa graus, escala é um fator, velocidades são unidades por segundo e `friction` é o decaimento por milissegundo. O mesmo documento compila em todas as plataformas; só o executor muda.

## Soltura, interrupção e cancelamento {#release}

Ao soltar um drag, o executor projeta até onde a velocidade o levaria, `position + velocity / (1000 × −ln friction)`, e anima com mola até o ponto de `snap` mais próximo, mantendo a velocidade da soltura. Sem `snap`, ele anima com mola até a posição projetada, dentro de `bounds`.

`dismiss` sai em direção a `to` e emite seu `event` quando o valor passou do ponto mais externo na direção da soltura por `distance`, ou quando está nesse ponto ou além dele e se move em direção a ele com `velocity` ou mais. Um par em `to` é `[em direção a valores menores, em direção a valores maiores]`. A linha de deslizar para remover abaixo usa um par; a folha usa uma única borda inferior.

Um novo contato em um valor em movimento o para sob o dedo e assume o controle. Um contato que termina antes de o pan ativar deixa o valor continuar até o alvo anterior. `cancel()`, um cancelamento do sistema e a suspensão do app encerram todos os contatos: os drags voltam ao ponto mais próximo de onde começaram, sem velocidade. Com movimento reduzido, as molas saltam para o alvo; os eventos continuam disparando.

Um evento `release` dispara no momento da soltura, antes de o valor se mover, para que o app aceite ou recuse o ponto enquanto a mola ainda está a caminho. Um contato cancelado não envia nenhum. Um evento `settle` dispara uma vez por soltura ou [alvo definido pelo app](#control), quando o valor está em repouso e nenhum dedo está em sua entrada; um novo contato ou alvo antes disso o substitui. Os cruzamentos continuam disparando durante o drag. Um valor tem no máximo um evento `release` e um evento `settle`.

## Controle pelo app {#control}

`to(name, target, { velocity, animated })` move um valor de drag até um alvo com a própria mola de soltura do valor. O alvo é limitado a `bounds`. Uma mola que já está em movimento mantém sua velocidade, a menos que `velocity` a substitua, então trocar o alvo é contínuo, e `animated: false` salta direto. Um valor sob um dedo deixa o dedo; o resto desse contato continua. `to()` é uma chamada ao executor, que então executa a mola como em uma soltura: nenhum JavaScript por frame, nenhum evento `release` e um evento `settle` no repouso. `velocity(name)` lê a velocidade atual de um valor.

Isso torna um grafo um componente controlado: abas se movem por botões e por drag, o app decide qual ponto é aceito, e uma mudança recusada volta com mola.

```ts
const pager = interaction(
  tabs,
  'tabs',
  { pager: pagerView, track, indicator },
  {
    parameters: { width, tabWidth: width / 4 },
    on: {
      change(value) {
        const chosen = Math.round(-value / width)
        if (!canLeave(index))
          pager.to('x', -index * width) // volta com mola
        else index = chosen
      },
      settle: (value) => console.log('em repouso em', value),
    },
  },
)
next.on('tap', () => pager.to('x', -++index * width))
```

O documento `tabs` tem um pan em `pager`, um valor de drag `x` com quatro pontos de encaixe, bindings para o trilho e o indicador, e `change: { value: 'x', on: 'release' }` e `settle: { value: 'x', on: 'settle' }`. A mesma chamada existe na Web.

## Pinch, rotação e o ponteiro {#inputs}

Uma entrada `pinch` ou `rotate` alimenta um valor de drag como um eixo de pan faz: o valor é multiplicado por cada fator de pinch ou somado a cada passo de rotação, e segue seus `bounds`, `rubberband` e regra de `release` quando os dedos saem. Um recortador de foto move, aproxima entre 1 e 4 e encaixa o ângulo em quartos de volta:

```ts
values: {
  x: { kind: 'drag', input: 'pan', axis: 'x', bounds: [-150, 150], rubberband: 0.4, release: { spring: 'smooth' } },
  scale: { kind: 'drag', input: 'pinch', bounds: [1, 4], rubberband: 0.3, release: { spring: 'smooth' } },
  angle: { kind: 'drag', input: 'turn', release: { snap: [-180, -90, 0, 90, 180], spring: 'smooth' } },
},
events: {
  zoomed: { value: 'scale', on: 'settle' },
  turned: { value: 'angle', on: 'release' },
},
```

Entradas na mesma view reconhecem juntas: dois dedos movem seu ponto médio, aproximam e giram ao mesmo tempo. Um pinch começa quando a distância entre os dois primeiros contatos muda 8 pontos, e uma rotação quando eles percorrem 8 pontos em torno do ponto médio; no iOS, `UIPinchGestureRecognizer` e `UIRotationGestureRecognizer` aplicam seus próprios limiares. Os dois terminam quando um desses dois contatos sai.

`pointerX` e `pointerY` são a posição do contato na view do pan, a partir do canto superior esquerdo, nas unidades da view; com vários contatos, o ponto médio deles. Eles atualizam desde o toque, antes de o pan ativar. Um valor de drag com `start: 'pointer'` salta para o ponteiro no toque e o segue, então um divisor ou uma barra de busca começa sob o dedo. Um toque rápido o solta onde caiu, com um evento `release`; um toque cancelado o devolve para onde estava.

## Relações entre gestos {#relations}

As entradas de um grafo são pontas de relação para [`gestureRelations()`](./motion-contracts#gesture-relationships), então um grafo pode esperar, bloquear ou rodar junto com o drag de uma folha, o pinch de `gestures()`, `drag()`, `press()`, `zoomable()` ou `reorder()`. Passe a interação com um `kind` (`pan`, `pinch`, `rotate` ou `tap` para uma entrada `press`) quando ela tiver uma entrada desse tipo, ou `interaction.input(name)` para uma entrada específica:

```ts
gestureRelations([
  { gesture: pager.input('swipe'), other: chipDrag, relation: 'waitFor' },
  { gesture: cropper, kind: 'pinch', other: sheet, relation: 'block' },
])
```

As relações duram até serem descartadas ou até a interação ser descartada, e sobrevivem a `update()`. Nas plataformas nativas, elas conectam os próprios reconhecedores do grafo.

## Acessibilidade {#accessibility}

`accessibility` transforma a view de um slot em um controle ajustável para um valor de drag. Incrementar e decrementar vão para o próximo ponto e o anterior, ativar vai para `activate`, e cada mudança passa por `to()` e chama o handler de `release` do valor como uma soltura do dedo faria, então a lógica de aceitação do app roda também para entrada assistiva. A view vira um único elemento de acessibilidade e, na Web, um `slider`, cujos filhos são apresentacionais, então tecnologias assistivas deixam de alcançar controles dentro dela. Use uma view sem filhos interativos, como o indicador das abas, e não um pager cujas páginas têm botões.

```ts
interaction(tabs, 'tabs', views, {
  parameters,
  accessibility: {
    indicator: {
      value: 'x',
      label: 'Mês',
      describe: (_, index) => months[index],
      actions: { next: 'Próximo', previous: 'Anterior' },
    },
  },
  on: { change },
})
```

`stops` usa por padrão os pontos de encaixe do valor na ordem do documento. `describe(value, index)` dá o valor falado, por padrão "2 of 4"; ele também atualiza depois de drags. No iOS, a view vira um elemento ajustável: o VoiceOver desliza para cima e para baixo para ajustar, e no iOS 17 ou mais recente o toque duplo ativa. No Android e no iOS ela também ganha as ações personalizadas Next, Previous e, com `activate`, Activate; `actions: { next, previous, activate }` as nomeia no idioma do seu app. Na Web, o elemento ganha `role="slider"`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` e um `tabindex` se não tinha; as setas avançam um ponto, Home e End vão aos extremos, e Enter ou Espaço ativam.

## Execute nativamente {#native}

```ts
import { interaction } from '@rafaelaugusto/jolt/interaction'
import { GestureSurface } from '@rafaelaugusto/jolt/gestures'
import { dragSnap } from './interaction-graphs'

const card = new GestureSurface()
const graph = interaction(
  dragSnap,
  'card',
  { card },
  { parameters: { width: trackWidth } },
)

graph.value('x') // lido do executor nativo
graph.to('x', 0) // mola nativa até um alvo
graph.update({ width: newWidth }) // mantém a posição arrastada
graph.dispose()
```

Forneça uma view para cada slot. No Android, a view que recebe um `pan`, `pinch` ou `rotate` (o `handle` de um pan ou, na falta dele, o `target`) precisa ser um `GestureSurface`; um alvo de `press` pode ser qualquer view, e um listener de toque do NativeScript já existente continua recebendo eventos. Um pan começa em botões dentro da sua view, como os pans nativos; o toque do botão é cancelado quando o pan ativa. A interação se conecta quando todos os slots estão carregados e têm uma view nativa, se desconecta quando um deles é descarregado e se reconecta quando ele volta a carregar, com cada drag onde estava. Ela segue a configuração de movimento reduzido e a escala de tempo global do app. `frames` conta os passos do executor e `events` conta as chamadas ao JavaScript.

```ts
const sheet = interaction(
  bottomSheet,
  'sheet',
  { panel, handle, backdrop },
  {
    parameters: { height: 220 },
    on: {
      expanded: () => console.log('expanded'),
      dismiss: (y) => console.log('dismissed at', y),
    },
  },
)
```

<Clip name="interaction-graphs-ios" caption="Toque real via XCTest em um simulador iOS: um drag que encaixa e é arremessado entre pontos, um press mantido que reduz o botão, uma linha deslizada além da distância de remoção e uma folha puxada para cima e arremessada para baixo. O contador chegou a 816 frames nativos e 3 eventos JavaScript, um por evento declarado. Gravação em simulador, não é medição de desempenho em aparelho físico." />

<Clip name="interaction-graphs-android" caption="O mesmo laboratório em um emulador Android com entrada do sistema via adb: drag com encaixe, press mantido, deslizar para remover e folha. O contador terminou em 656 frames nativos e 3 eventos JavaScript. Gravação em emulador, não é medição de desempenho em aparelho físico." />

<Clip name="controlled-graphs-ios" caption="Toque real via XCTest em um simulador iOS: Next duas vezes move o pager de meses por to(), um drag escolhe agosto e Previous volta; com Reject changes ligado, um drag é recusado e volta com mola para julho; um drag que começa em um botão Details vira pan sem abri-lo, e depois um toque abre agosto; o chip laranja é arrastado enquanto o pager espera por ele; dois dedos aproximam a foto até 2× enquanto a giram até 90°, um dedo a move e um segundo pinch a traz de volta; um toque leva o divisor para baixo do dedo e um drag o move. O contador terminou em 1191 frames nativos e 17 eventos JavaScript, todos eventos declarados de soltura e de repouso. Gravação em simulador, não é medição de desempenho em aparelho físico." />

<Clip name="controlled-graphs-android" caption="O mesmo laboratório em um emulador Android com entrada do sistema injetada via adb: botões e drags movem o pager de meses, um drag recusado volta com mola, um drag a partir de um botão Details vira pan sem abri-lo, o chip é arrastado enquanto o pager espera, dois dedos aproximam e giram a foto e um toque leva o divisor ao dedo. O contador terminou em 1103 frames nativos e 17 eventos JavaScript. Gravação em emulador em um host muito carregado, não é medição de desempenho em aparelho físico." />

## Execute na Web {#web}

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { interaction } from '@rafaelaugusto/jolt/web/interaction'

const motion = createWebRuntime(document)
const graph = interaction(
  motion,
  dragSnap,
  'card',
  { card: element },
  {
    parameters: { width: track.clientWidth - element.offsetWidth },
  },
)
```

Pointer Events alimentam `pan`, `press`, `pinch` e `rotate` com as mesmas regras de ativação das plataformas nativas. Enquanto conectado, uma view com pan de um eixo controla `touch-action` para o outro eixo, uma view com pan de dois eixos, pinch ou rotação controla `touch-action: none`, e as duas controlam `user-select: none`.

Um pan ignora contatos que começam em botões, links, `[role="button"]` e outros inputs dentro do seu elemento, a menos que `panFromPress: true`. Com ele, esse contato vira pan quando passa da margem de tolerância, o clique que o navegador enviaria em seguida é suprimido e o press perde o estado pressionado; um press que fica abaixo da margem ainda clica. Campos de texto, selects e conteúdo editável sempre mantêm seu ponteiro.

`pointerX` e `pointerY` convertem coordenadas do cliente pela caixa delimitadora do elemento, o que desfaz translação e escala no elemento e em seus ancestrais; um elemento girado informa coordenadas na sua caixa delimitadora girada. Os bindings são motion values vinculados aos elementos. `pause()`, `play()`, `cancel()` e `dispose()` seguem o [ciclo de vida das interações](./web-lifecycle) do runtime, e descartar o runtime descarta o grafo.

<Clip name="interaction-graphs-chromium" caption="A fixture Web no Chromium, conduzida por entrada de mouse do Playwright: drag com encaixe, press mantido, deslizar para remover e folha, todos a partir dos mesmos documentos. O contador terminou em 708 frames e 3 eventos. Gravação em navegador; Firefox e WebKit executam a mesma suíte na CI, sem gravação." />

<Clip name="interaction-graphs-short-pan-chromium" caption="Chromium com entrada de mouse do Playwright. Os dois gestos movem a linha 72 px para a esquerda, abaixo do limite de 153,6 px. Ao soltar em repouso, a linha volta. Um gesto a −1.640 px/s supera o limite de 800 px/s e remove a linha uma única vez. A demonstração então repõe a linha." />

<Clip name="controlled-graphs-chromium" caption="A fixture Web no Chromium, conduzida por entrada de mouse do Playwright e dois pontos de toque do DevTools para o pinch: botões e drags movem o pager, um drag recusado volta com mola, um drag a partir de um botão Details vira pan e o clique é suprimido com panFromPress, o chip espera como gesto relacionado, a foto é aproximada até 2× e girada 90° e de volta, e o divisor salta para baixo do ponteiro. O contador terminou em 1142 frames e 17 eventos. Gravação em navegador; Firefox e WebKit executam os mesmos testes sem gravação." />

## Execute no SwiftUI {#swiftui}

```swift
import SwiftUI
import JoltSwiftUI

// O mesmo documento v1, como JSON ou como literal JoltJSON.
let dragSnap = try JoltMotionDocument(json: dragSnapJSON)

struct Track: View {
  @StateObject private var graph = try! JoltInteractionGraph(
    dragSnap, interaction: "card", parameters: ["width": 236])

  var body: some View {
    RoundedRectangle(cornerRadius: 18)
      .frame(width: 64, height: 64)
      .joltInteraction(graph, slot: "card")
  }
}
```

`JoltInteractionGraph` compila o documento em Swift e avança o programa empacotado no executor C do plugin iOS, no `JoltClock` compartilhado, no iOS 17+ e no macOS 14+. Aplique `joltInteraction(_:slot:)` à view de cada slot: seus bindings viram a transformação e a opacidade da view, e um `pan`, `press`, `pinch` ou `rotate` cujo alvo é o slot recebe os toques dela. Pans ativam após 8 pontos no seu eixo e falham depois de 12 pontos no eixo cruzado, como na Web; a velocidade de soltura é a velocidade de drag do SwiftUI. Um slot que desaparece, fica desabilitado ou sai da janela ativa cancela seus contatos. O grafo segue o Reduzir Movimento, `joltReducedMotion` e a escala de tempo do relógio. `update(parameters:)`, `cancel()`, `pause()`, `play()`, `suspend()`, `resume()`, `dispose()`, `frames` e `events` se comportam como nas outras plataformas, e os handlers passados em `on:` são as únicas chamadas ao código da aplicação.

No `JoltSwiftUI` 0.1.0, o grafo recebe só entradas de pan e press. A próxima versão acrescenta [pinça, rotação, valores que começam no ponteiro e alvos definidos pelo app](./swiftui-dynamics#graphs). Entradas `scroll` são rejeitadas. Eventos de soltura e de repouso chegam por `on:` como os outros.

O compilador Swift é uma porta do compilador TypeScript. `npm run swiftui:check` mantém atualizadas as fixtures geradas pelo compilador e pelo executor TypeScript, e `swift test` compara com elas os programas compilados, os documentos rejeitados e traços completos do executor.

<Clip name="swiftui-graphs-ios" caption="SwiftUI nativo em um simulador iPhone 17 Pro (iOS 27.0), conduzido por toques do XCTest: um drag que encaixa e é arremessado até o fim, um press mantido, uma linha removida com deslize e uma folha puxada para cima e arremessada para baixo. O contador termina em 383 frames do executor e 3 eventos Swift. Gravação em simulador, não é medição de desempenho em aparelho." />

No macOS, e no iOS a partir da versão seguinte à 0.1.0, um arrasto do grafo descarta a velocidade de soltura após mais de 80 ms sem movimento em um eixo ativo. Uma pausa faz o cartão escolher a parada mais próxima. Soltar em movimento preserva a projeção.

<Clip name="swiftui-graphs-mouse-release" :width="572" caption="macOS · mouse do XCTest na demo SwiftUI. Após a pausa antes de soltar, o cartão para em 230 pt. Um novo arrasto rápido o leva a 460 pt. Em seguida aparecem a pressão, a remoção da linha e a folha. A gravação cobre só a janela da demo." />

<Clip name="swiftui-graphs-macos" caption="O mesmo laboratório SwiftUI como app macOS neste Mac, conduzido por arrastos de mouse do XCTest. O contador termina em 852 frames do executor e 3 eventos Swift. Só a janela da demo é gravada." />

## Execute no NitroUI {#nitro}

::: code-group

```tsx [React]
import { View } from 'nitro-ui-renderer'
import { useNitroInteraction } from '@rafaelaugusto/jolt-nitro/react'
import { dragSnap } from './interaction-graphs'

function Track() {
  const card = useNitroInteraction(dragSnap, 'card', { parameters: { width: 236 } })
  return (
    <View layout={{ width: 300, height: 64 }}>
      <View ref={card.ref('card')} layout={{ width: 64, height: 64 }} />
    </View>
  )
}
```

```ts [Vue]
import { useTemplateRef } from '@vue/runtime-core'
import type { ViewHandle } from '@getcortexlabs/nitroui-vue'
import { useNitroInteraction } from '@rafaelaugusto/jolt-nitro/vue'
import { dragSnap } from './interaction-graphs'

const card = useTemplateRef<ViewHandle>('card')
const graph = useNitroInteraction(
  dragSnap,
  'card',
  { card },
  { parameters: { width: 236 } },
)
```

:::

`nitroInteraction(document, name, views, options)` compila o documento uma vez em JavaScript e entrega o programa ao módulo nativo `JoltInteraction`. O iOS o executa no executor C em um display link e o Android no executor Java no Choreographer, as mesmas fontes do plugin NativeScript. A entrada segue as sessões de pan do NativeScript: contato no toque, ativação após 8 pontos ou dp no eixo, falha depois de 12 no eixo cruzado e, na soltura, a velocidade do último movimento no iOS ou do `VelocityTracker` no Android. Os bindings escrevem transformações e opacidade da layer no iOS, e translação em dp, escala, rotação e alpha da View no Android. Os hooks conectam quando a view de cada slot está montada e descartam quando uma sai; novos `parameters` atualizam o grafo em execução, mantendo cada valor arrastado onde está. `nitroInteractionSlots()` lista os slots de que um grafo precisa.

O NitroUI também alimenta só entradas de pan e press, rejeitando grafos com pinça, rotação ou início no ponteiro; eventos de soltura e de repouso chegam por `on`. O NitroUI não tem callback de layout, então passe tamanhos medidos a partir dos seus próprios valores de layout. A configuração `user` de movimento reduzido é lida quando o grafo conecta, atualiza ou volta a tocar. No Android, um slot recebe seus toques por `View.OnTouchListener`: um filho que consome o toque fica com ele, assim como uma view que não é contêiner cujos reconhecedores de gesto do NitroUI substituem esse listener.

<Clip name="nitro-graphs-react-ios" caption="NitroUI React em um simulador iPhone 17 Pro (iOS 27.0), conduzido por toques do XCTest: drag com encaixe, press mantido, deslizar para remover e folha a partir dos mesmos documentos. O contador termina em 802 frames nativos e 3 eventos JavaScript. Gravação em simulador." />

<Clip name="nitro-graphs-react-android" caption="NitroUI React em um emulador Pixel 7 (Android 16), conduzido por entrada do adb: drag com encaixe, press mantido, deslizar para remover e folha. O contador termina em 322 frames nativos e 3 eventos JavaScript. Gravação em emulador." />

## Formato do programa {#format}

`interaction()` compila um documento no formato de programa 2. [`benchmarks/interaction-program.md`](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/interaction-program.md) documenta o layout, as chamadas do executor e as regras dos adaptadores para portas em outros runtimes. O formato 2 adiciona os eventos de soltura e de repouso, as entradas de pinch e rotação, os canais de ponteiro e `start: 'pointer'`; todo executor recusa um formato que não conhece.

## Contando o trabalho em JavaScript {#counting}

Cada executor conta os frames que avança e os eventos que entrega. `npm test` conduz o executor TypeScript por um drag com encaixe, um press, uma folha, uma linha de deslizar para remover, abas controladas, um recortador e um divisor guiado pelo ponteiro, e verifica que só os eventos declarados são entregues. A suíte de paridade em Python executa os mesmos traços nas portas em C e Java, incluindo alvos definidos pelo app que interrompem uma mola em movimento, e `npm run web:interaction-graphs:test` os repete no Chromium, Firefox e WebKit com entrada real de ponteiro. Em cada traço, o drag e o press não entregam eventos; os outros entregam só os seus, e uma chamada a `to()` entrega um evento `settle` no repouso. O dono NitroUI é verificado da mesma forma, `swift test` executa os traços no executor C a partir do Swift, e o teste de UI do SwiftUI e as fixtures NitroUI conduzem seus laboratórios inteiros com entrada do sistema e terminam com exatamente três eventos.

## Migração a partir das APIs de sessão {#migration}

As APIs de gesto existentes mantêm suas sessões nativas e seu comportamento nesta versão. Uma nova interação pode usar um grafo em vez delas:

| API de sessão                      | Equivalente em grafo                                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `press(view, { scale })`           | Uma entrada `press`, um valor `spring` que segue `touch.pressed` e um binding `scale` mapeado.           |
| `drag(view, { bounds, snap })`     | Um valor `drag` com `bounds`, `rubberband` e `release.snap`, vinculado a `x` ou `y`.                     |
| Deslizar para remover com `drag()` | Um valor `drag` com `release.dismiss.to` como par e um binding `opacity` por meio de um `program`.       |
| Drag e fundo de `bottomSheet()`    | Um `pan` com `handle`, pontos de encaixe, uma única borda de `dismiss` e uma `opacity` de fundo mapeada. |

`drag()`, `gestures()` e `bottomSheet()` mantêm suas sessões porque executá-las no executor mudaria o que elas prometem. `drag()` informa cada movimento ao JavaScript (`onMove`, `value`), entrega a `onRelease` uma animação de soltura que o app pode parar ou aguardar e solta com a curva `drag` (inércia com atrito e rubberband, depois a parada mais próxima), enquanto um grafo usa uma mola até a parada projetada, então uma soltura terminaria em outro lugar. `gestures()` informa posição, escala, rotação e velocidades juntas em cada fase e reconhece toques, toques duplos e a passagem para a rolagem, enquanto um evento de grafo carrega um número. `bottomSheet()` arrasta por `gestures()` sem `onMove` nem `onSettled`, então o painel já segue o dedo nativamente e chama JavaScript só no contato, na soltura e no cancelamento. Em código novo, o grafo da tabela executa a mesma interação sem JavaScript por frame.

Duas partes de `bottomSheet()` não estão planejadas para grafos. O acompanhamento do teclado redimensiona o painel e rola o campo focado até ficar visível, e a transferência para scroll escreve o deslocamento de conteúdo de uma scroll view nativa e divide cada movimento entre o scroll e o painel. Os dois são bindings de layout e de scroll, e grafos vinculam só transformações e opacidade para nunca causar layout enquanto rodam; na Web, o navegador controla a rolagem ([rolagem nativa](./web-native-scrolling)). Folhas com conteúdo rolável ou campos de texto continuam com `bottomSheet()`.

`reorder()`, `scrollHeader()` e o voltar preditivo ainda não têm forma de grafo, e propriedades que afetam o layout ficam fora dos grafos por design. Continue usando essas APIs onde precisar delas.
