# Arrastar, desacelerar e encaixar

Disponível na RC.12: [interação e profundidade](./interaction-depth) acrescenta drop zones, áudio/cues opcionais, inspeção e contratos Web de paths, 3D e sombras.

`drag()` acompanha um dedo, limita a translação e usa a velocidade da soltura em uma animação nativa. Adicionado na beta.8.

No SwiftUI, use [`JoltDragModel`](./swiftui-dynamics#drag).

<Clip name="drag-ios" caption="Arrastos reais com soltura limitada, rubberband e três pontos de encaixe no simulador iOS." />

```ts
import { drag } from '@rafaelaugusto/jolt'

const painel = drag(sheet, {
  axis: 'y',
  bounds: { top: 0, bottom: 600 },
  snap: [0, 300, 600],
  rubberband: true,
})

painel.dispose()
```

## Coordenadas e soltura

`axis` aceita `'x'`, `'y'` ou `'both'` (padrão). Limites e pontos de encaixe são **valores absolutos de translação em DIPs**, relativos à posição de layout. Não são coordenadas de tela nem o retângulo de um container. Calcule a distância disponível considerando o tamanho do card. Bordas omitidas ficam livres. Os limites devem ser finitos e ordenados; limites iguais travam um eixo.

`snap` aceita um array para cada eixo habilitado ou `{ x: [...], y: [...] }`. Os pontos precisam ser finitos, não vazios e estar dentro dos limites. Ganha o ponto mais próximo da posição projetada pela desaceleração; em empate, ganha o primeiro. Sem snap, o movimento desacelera com `friction` (padrão `0.998`, estritamente entre 0 e 1, retenção por milissegundo).

Por padrão, os limites são rígidos durante o gesto e a soltura. Com `rubberband: true`, ultrapassá-los encontra resistência crescente. Soltar fora dos limites produz uma mola de retorno. Uma desaceleração que alcança a borda transfere sua velocidade restante para essa mola. O encaixe usa uma mola criticamente amortecida com a velocidade de soltura; rubberband permite ultrapassar brevemente os limites. Um eixo sem snap mantém a desaceleração livre.

O gesto começa na translação atual e interrompe somente os eixos habilitados, preservando a posição visível. Outras propriedades continuam animando. Tocar durante a soltura interrompe essa animação imediatamente; se o toque não virar pan, a posição fica congelada. As opções são copiadas. Para atualizar limites após uma mudança de layout, descarte e recrie o controller.

## Onde o arraste começa {#drag-start}

O ponto que você agarra fica sob o dedo. No iOS, um toque só vira arraste quando o UIKit reconhece o pan, alguns pontos depois do início do movimento. A distância percorrida até lá é somada quando o arraste começa, então a view alcança o dedo no primeiro movimento em vez de ficar para trás. Android e Web já medem a partir do toque inicial, inclusive em arrastes que uma [relação de gestos](./motion-contracts#gesture-relationships) ou o `dragFromPress` da Web admitem depois. O momento em que um toque vira arraste, a velocidade de soltura e as relações de gestos não mudam.

Até a 0.1.0-rc.27, o iOS contava a partir do ponto em que o UIKit reconheceu o pan, então a view ficava atrás do dedo por essa distância durante todo o arraste: cerca de 10 pt num arraste lento em um iPhone 17 Pro, mais depois de um início rápido.

<Clip name="drag-start-ios-simulator" :width="420" caption="Simulador iOS 27 (iPhone 17 Pro), arrastes lentos do XCTest a 60 pt/s. O anel marca o dedo e o ponto marca onde ele agarrou. Primeiro contando a partir do reconhecimento do pan, como até a 0.1.0-rc.27: o ponto fica 10–12 pt atrás do dedo. Depois contando a partir do toque inicial: 0 pt. Toques sintetizados, não um dedo em um aparelho." />

## Controlando um valor de movimento

Com `value`, o gesto move um [valor de movimento](./motion-values#arrastando) em vez da view, então um sheet pode controlar a página atrás dele, um fundo e o que mais estiver ligado a esse valor. O eixo é `'x'` ou `'y'`, e limites e pontos de encaixe ficam nas unidades do valor:

```ts
const y = motionValue(380)
bind(sheet, { y })
bind(backdrop, { opacity: y.to([0, 380], [0.5, 0]) })
drag(sheet, { axis: 'y', value: y, bounds: { top: 0, bottom: 380 }, snap: [0, 190, 380] })
```

## Previsão de toque {#prediction}

O frame que mostra um arraste chega à tela depois do toque que o moveu, então a view arrastada fica atrás de um dedo rápido. Com `predict: true`, o Jolt desenha a view onde a plataforma prevê que o dedo está indo, em vez de no último toque informado:

```ts
drag(card, { predict: true })
```

A previsão move apenas o que é desenhado enquanto o dedo se move. `onMove` informa a posição real. A velocidade de soltura, a escolha do snap e a própria soltura partem do toque real, então uma view solta nunca guarda um deslocamento previsto. Limites e rubberband valem para a posição desenhada, e `controller.position` lê essa posição. A previsão vem desligada por padrão.

O iOS usa o último de `UIEvent.predictedTouches(for:)` em cada evento de toque. O Android 6.0 ou mais recente usa o `MotionEventPredictor` do AndroidX. O Jolt não inclui essa biblioteca, então um app que liga a previsão a adiciona em `App_Resources/Android/app.gradle`:

```groovy
dependencies {
  implementation 'androidx.input:input-motionprediction:1.0.1'
}
```

Sem ela, `drag()` lança um erro quando `predict` é true, antes de registrar qualquer coisa. No Android 5 não há previsor e a view segue o toque real. Em um iPhone, toques sintetizados pelo XCTest vieram sem previsão nos nossos testes, então testes de UI veem o toque real. O [arraste Web](./web-gestures#drag) aceita a mesma opção.

Uma previsão extrapola o movimento recente, então ela passa do ponto quando o dedo muda de direção bruscamente: a view ultrapassa o dedo por um ou dois frames e volta. Um dedo parado não envia mais movimentos, então, quando nenhum chega em 40 ms, o Jolt volta a desenhar a view no toque real.

<Clip name="drag-prediction-android-emulator" :width="420" caption="Emulador Android 15 (API 35) a 60 Hz: trajetos injetados em zigue-zague, círculo, rápido e médio com a previsão desligada e depois ligada. O contorno marca o último toque real. Velocidade original; não é evidência de aparelho físico." />

Nesse emulador, com toques injetados a cada 8 ms, a previsão aproximou o card desenhado do dedo em cerca de 2 DIP a 400 DIP/s, 6 DIP no círculo e 2 DIP no zigue-zague, e em 1–2 DIP em linhas retas a 1000 e 2000 DIP/s. As inversões do zigue-zague passaram do ponto em até 5 DIP. Sem o retorno após 40 ms, o card ficava até 21 DIP além de um dedo parado por cerca de 200 ms; com ele, no máximo dois frames. A previsão continua desligada por padrão porque esses ganhos vêm de um emulador. Num iPhone 17 Pro físico, o UIKit anexou uma previsão a cerca de um evento de movimento em cada dez num arraste lento feito à mão, e a nenhum dos toques do XCTest, então `predict: true` muda pouco ali, enquanto curvas bruscas ainda podem passar do ponto. Telas de toque reais variam, então meça com o seu conteúdo antes de ligar a previsão. Os traces e o método estão nos [resultados do benchmark](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-13-touch-prediction.md).

## Eventos

```ts
drag(card, {
  axis: 'x',
  bounds: { left: -160, right: 160 },
  snap: [-160, 0, 160],
  onMove: ({ x, y, velocityX, velocityY }) => atualizarIndicador(x, y),
  onRelease: ({ target, animation }) => {
    void animation.finished.then((concluiu) => {
      if (concluiu) salvarPosicao(target)
    })
  },
  onCancel: () => limparDestaque(),
  onSettle: ({ x, y }) => limparDestaque(),
})
```

`onStart` e `onMove` recebem `{ x, y, velocityX, velocityY }`, em DIPs e DIPs/segundo. Eixos desabilitados têm velocidade zero. Fora dos limites, a velocidade inclui a resistência do rubberband. `onRelease` também recebe o destino e um `PlaybackAnimation`. `onSettle` só dispara após conclusão bem-sucedida. Handles interrompidos resolvem `false`: confira o booleano antes de aplicar efeitos de conclusão. Callbacks podem cancelar ou descartar o próprio controller. Evite trabalho pesado em `onMove`.

## Ciclo de vida

```ts
const motion = motionScope() // ou useMotionScope() no setup do Vue
const controller = motion.drag(card, { axis: 'x' })

controller.position // posição atual: x e y
controller.dragging
controller.settling
controller.cancel() // congela gesto/soltura e mantém a inscrição
controller.pause() // cancela e remove listeners de gestos
controller.play() // aceita um gesto novo
motion.dispose() // remove listeners e cancela a soltura própria
```

`pause()` cancela o gesto e a soltura; `play()` aceita gestos novos. A suspensão do scope usa esse comportamento, preservando controllers já pausados manualmente. Unload da view e suspensão do app cancelam e removem os listeners de gestos; reload/resume os reconectam enquanto o controller estiver vivo e não pausado. `dispose()` é terminal e idempotente. Um segundo `drag()` na mesma view descarta o primeiro; opções inválidas preservam o anterior. Descartar não cancela animações mais recentes de outros donos.

Cancelar congela a posição, inclusive fora dos limites durante rubberband. Não produz fling, `onRelease` ou `onSettle`. Multitouch e cancelamento nativo cancelam o gesto. `isEnabled = false` impede o acompanhamento. Reduced Motion mantém o acompanhamento direto do dedo e aplica imediatamente o destino ao soltar.

## Plataformas e escopo

O acompanhamento usa eventos síncronos de pan do NativeScript na main thread e escrita de propriedades via JavaScript. No iOS, translação e velocidade vêm do `UIPanGestureRecognizer` nas coordenadas do pai, com a translação contada a partir do toque inicial ([onde o arraste começa](#drag-start)). No Android, a velocidade é estimada por uma janela recente de posições brutas e timestamps dos eventos, evitando realimentação quando a view se move. A soltura é calculada uma vez e executada pelos drivers nativos, sem loop JavaScript por frame. JavaScript ocupado ainda pode atrasar o acompanhamento e os callbacks. No Android, JavaScript e animações de View compartilham a UI thread: [a soltura nativa também pode travar com trabalho pesado nessa thread](./android-performance).

Use pai e ancestrais sem transformações para coordenadas equivalentes entre Android e iOS. Esta API não coordena scroll aninhado, reordenação ou um bottom sheet completo. Desde a **0.1.0-rc.16**, um drag é um endpoint de [`gestureRelations`](./motion-contracts#gesture-relationships) e pode esperar, bloquear ou atuar junto com outro controlador. Sem uma relação, a arbitragem do NativeScript/SO continua valendo: o scroll pai pode cancelar o drag e reconhecedores iOS podem atuar simultaneamente. A demo usa uma tela sem scroll para o painel vertical. Use [gestos nativos](./gestures) para reconhecimento simultâneo e transferência entre um painel e seu ScrollView.

Abra **Drag, fling and snap** no playground, ou use `--drag-lab` no iOS / `--es drag-lab true` no Android. A demo inclui card com desaceleração, painel com três pontos, pause/resume, unmount/remount e Reduced Motion.

Para manter o conteúdo interativo durante a soltura nativa, registre uma [superfície de interação](./interaction-surface) no container antes de iniciar a animação. A demo de drag já usa esse registro.
