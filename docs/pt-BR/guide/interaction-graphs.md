# Grafos de interação

Um grafo de interação descreve um gesto como dados: entradas alimentam valores, valores movem propriedades das views e só os eventos que você declara chegam ao seu código. `interaction()` compila uma interação de um documento de movimento em um programa compacto e o entrega a um executor por plataforma. O iOS o executa em Objective-C no display link, o Android em Java no Choreographer e a Web no loop de frames do runtime. Toque, molas, velocidade de soltura, pontos de encaixe, limites, mapeamentos e bindings ficam nesse executor; o JavaScript não é chamado a cada frame.

Este é um candidato de código acompanhado pela #636 e ainda não faz parte de uma versão publicada. As APIs `press()`, `drag()`, `gestures()` e `bottomSheet()` existentes não mudam; consulte [migração a partir das APIs de sessão](#migration).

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

| Parte    | Suportado                                                                                                                                                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entradas | `pan` (`target`, `handle` opcional, `axis` `x`, `y` ou `both`) com os canais `x`, `y`, `velocityX`, `velocityY` e `active`; `press` (`target`) com `pressed`, que vale 0 ou 1. `pinch`, `rotate` e `scroll` são válidos em um documento, mas recusados quando `interaction()` o compila.    |
| Valores  | `drag` segue um eixo do pan, com `initial`, `bounds`, `rubberband` e `release` opcionais. `spring` segue outro valor ou canal com uma curva de mola nomeada ou inline. `program` avalia um programa escalar sobre outros valores.                                                           |
| Bindings | `x`, `y`, `scale` (expande para `scaleX` e `scaleY`), `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY` e `opacity`, cada um opcionalmente por um `map` linear por partes com `clamp`. Propriedades de layout não podem ser vinculadas, então um grafo nunca dispara layout enquanto roda. |
| Eventos  | `{ value, crosses, direction }` dispara quando um valor cruza uma quantidade: `up` enquanto cresce, `down` enquanto diminui, `any` nos dois sentidos. O handler recebe o valor.                                                                                                             |

Posições são DIPs no NativeScript e pixels CSS na Web, rotação usa graus, velocidades são unidades por segundo e `friction` é o decaimento por milissegundo. O mesmo documento compila em todas as plataformas; só o executor muda.

## Soltura, interrupção e cancelamento {#release}

Ao soltar um drag, o executor projeta até onde a velocidade o levaria, `position + velocity / (1000 × −ln friction)`, e anima com mola até o ponto de `snap` mais próximo, mantendo a velocidade da soltura. Sem `snap`, ele volta com mola ao ponto onde o contato começou.

`dismiss` sai em direção a `to` e emite seu `event` quando o valor passou do ponto mais externo na direção da soltura por `distance`, ou quando está nesse ponto ou além dele e se move em direção a ele com `velocity` ou mais. Um par em `to` é `[em direção a valores menores, em direção a valores maiores]`. A linha de deslizar para remover abaixo usa um par; a folha usa uma única borda inferior.

Um novo contato em um valor em movimento o para sob o dedo e assume o controle. Um contato que termina antes de o pan ativar deixa o valor continuar até o alvo anterior. `cancel()`, um cancelamento do sistema e a suspensão do app encerram todos os contatos: os drags voltam ao ponto mais próximo de onde começaram, sem velocidade. Com movimento reduzido, as molas saltam para o alvo; os eventos continuam disparando.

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
graph.update({ width: newWidth }) // mantém a posição arrastada
graph.dispose()
```

Forneça uma view para cada slot. No Android, a view que recebe um `pan` (seu `handle` ou, na falta dele, seu `target`) precisa ser um `GestureSurface`; um alvo de `press` pode ser qualquer view, e um listener de toque do NativeScript já existente continua recebendo eventos. A interação se conecta quando todos os slots estão carregados e têm uma view nativa, se desconecta quando um deles é descarregado e se reconecta quando ele volta a carregar, com cada drag onde estava. Ela segue a configuração de movimento reduzido e a escala de tempo global do app. `frames` conta os passos do executor e `events` conta as chamadas ao JavaScript.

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

<Clip name="interaction-graphs-ios" caption="Toque real via XCTest em um simulador iOS: um drag que encaixa e é arremessado entre pontos, um press mantido que reduz o botão, uma linha deslizada além da distância de remoção e uma folha puxada para cima e arremessada para baixo. O contador chegou a 760 frames nativos e 3 eventos JavaScript, um por evento declarado. Gravação em simulador, não é medição de desempenho em aparelho físico." />

<Clip name="interaction-graphs-android" caption="O mesmo laboratório em um emulador Android com entrada do sistema via adb: drag com encaixe, press mantido, deslizar para remover e folha. O contador terminou em 656 frames nativos e 3 eventos JavaScript. Gravação em emulador, não é medição de desempenho em aparelho físico." />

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

Pointer Events alimentam `pan` e `press` com as mesmas regras de ativação das plataformas nativas. Enquanto conectado, um alvo de pan controla `touch-action` para o outro eixo e `user-select: none`. Os bindings são motion values vinculados aos elementos. `pause()`, `play()`, `cancel()` e `dispose()` seguem o [ciclo de vida das interações](./web-lifecycle) do runtime, e descartar o runtime descarta o grafo.

<Clip name="interaction-graphs-chromium" caption="A fixture Web no Chromium, conduzida por entrada de mouse do Playwright: drag com encaixe, press mantido, deslizar para remover e folha, todos a partir dos mesmos documentos. O contador terminou em 708 frames e 3 eventos. Gravação em navegador; Firefox e WebKit executam a mesma suíte na CI, sem gravação." />

## Contando o trabalho em JavaScript {#counting}

Cada executor conta os frames que avança e os eventos que entrega. `npm test` conduz o executor TypeScript por um drag com encaixe, um press, uma folha e uma linha de deslizar para remover e verifica que só os eventos declarados são entregues. A suíte de paridade em Python executa os mesmos traços nas portas em C e Java, e `npm run web:interaction-graphs:test` os repete no Chromium, Firefox e WebKit com entrada real de ponteiro. Em cada traço, o drag e o press não entregam eventos; a folha e a linha entregam só os seus.

## Migração a partir das APIs de sessão {#migration}

As APIs de gesto existentes mantêm suas sessões nativas e seu comportamento nesta versão. Uma nova interação pode usar um grafo em vez delas:

| API de sessão                      | Equivalente em grafo                                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `press(view, { scale })`           | Uma entrada `press`, um valor `spring` que segue `touch.pressed` e um binding `scale` mapeado.           |
| `drag(view, { bounds, snap })`     | Um valor `drag` com `bounds`, `rubberband` e `release.snap`, vinculado a `x` ou `y`.                     |
| Deslizar para remover com `drag()` | Um valor `drag` com `release.dismiss.to` como par e um binding `opacity` por meio de um `program`.       |
| Drag e fundo de `bottomSheet()`    | Um `pan` com `handle`, pontos de encaixe, uma única borda de `dismiss` e uma `opacity` de fundo mapeada. |

Estas partes das APIs de sessão ainda não têm forma de grafo: acompanhamento do teclado, transferência para scroll e ações de acessibilidade em `bottomSheet()`; pinch e rotação de `gestures()`; `reorder()`, `scrollHeader()` e o voltar preditivo; propriedades que afetam o layout; e executores para SwiftUI e Nitro. Continue usando essas APIs onde precisar delas.
