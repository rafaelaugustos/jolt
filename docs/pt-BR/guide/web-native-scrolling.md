# Rolagem nativa na Web

Disponível desde a **0.1.0-rc.24**. Issue [#635](https://github.com/rafaelaugustos/jolt/issues/635), parte do [roteiro de desempenho](https://github.com/rafaelaugustos/jolt/issues/628). Sheets, carrosséis e linhas com deslizar para descartar podem se mover pela própria rolagem do navegador. O navegador os rola no compositor (Chromium) ou na thread de rolagem (Safari e WebKit), com a inércia, os limites de borda, a roda do mouse, o trackpad e a rolagem por teclado da plataforma. Valores ligados à posição, como o esmaecimento do backdrop ou a escala de um slide, rodam como animações guiadas por rolagem. O JavaScript só lê o estado quando a rolagem assenta, então uma thread principal ocupada não interrompe o movimento.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/bottom-sheet'
import { carousel, swipeToDismiss } from '@rafaelaugusto/jolt/web/scroll-snap'

const motion = createWebRuntime(document)
const sheet = bottomSheet(motion, panel, {
  host,
  handle,
  backdrop,
  snap: [160, '75%'],
  execution: 'auto',
})
sheet.execution // 'scroll' no Chromium e no Safari, 'gestures' no Firefox
const slides = carousel(motion, track, {
  label: 'Álbuns em destaque',
  effect: { scale: [0.86, 1], opacity: [0.6, 1] },
  onChange: (index, cause) => console.log(index, cause),
})
const row = swipeToDismiss(motion, message, {
  direction: 'left',
  onDismiss: () => message.parentElement!.remove(),
})
```

<Clip name="web-native-scrolling-chromium" :width="920" caption="Chromium 156 no macOS, em velocidade original, com toque sintetizado pelo protocolo do DevTools. Um toque abre o sheet; arrastes e lançamentos o expandem, rolam sua lista, o recolhem e o fecham, passam o carrossel e descartam duas linhas. O ponto branco marca o toque. Não é uma gravação em celular." />

<Clip name="web-native-scrolling-busy-chromium" :width="920" caption="Chromium 156 no macOS, em velocidade original. Os dois sheets recebem a mesma chamada, a thread principal fica bloqueada por 2 s e o relógio do script para. O sheet com gestos de ponteiro espera o fim do bloqueio; o sheet com rolagem nativa atravessa o bloqueio em movimento. Lançamentos por toque sintetizado repetem a comparação em cada sheet, com um novo bloqueio começando 60 ms depois de cada toque." />

<Clip name="web-native-scrolling-webkit" :width="920" caption="WebKit 27.2, o motor usado pelo Safari, no macOS em velocidade original. Roda do mouse, teclado e mouse enviados pelo Playwright movem o sheet, o carrossel e as linhas; um giro curto da roda em direção à parada fechada abaixa o sheet, que volta para a parada. No final, a thread principal fica bloqueada por 2 s duas vezes: o sheet com rolagem nativa continua se movendo na thread de rolagem do WebKit, enquanto o sheet com gestos de ponteiro espera." />

## Como funciona {#how}

Cada superfície fica em um contêiner de rolagem com [scroll snapping](https://developer.mozilla.org/docs/Web/CSS/CSS_scroll_snap) obrigatório. O Jolt adiciona um marcador de ajuste oculto de 1 px por parada e deixa o movimento com o navegador. As paradas e os valores que acompanham a posição vêm da mesma [descrição de interação](./portable-foundations) usada pelos backends nativos: um valor de arraste com paradas de ajuste e de descarte, e vínculos mapeados a partir dele. Cada vínculo vira um efeito de keyframes em uma `ScrollTimeline` sobre um intervalo em pixels, e o navegador o avalia enquanto rola.

O JavaScript roda quando a rolagem assenta: em `scrollsnapchange` quando o navegador o oferece (Chromium), senão em `scrollend`. Chamadas como `open()`, `expand()`, `goTo()` e `dismiss()` iniciam um `scrollTo` suave, que o navegador também anima fora da thread principal. Mouses e canetas não rolam arrastando nos navegadores, então seus arrastes movem a posição pelo script e soltam na parada mais próxima com a velocidade do gesto. Toque, roda do mouse, trackpad e teclado ficam com o navegador.

## Bottom sheet {#sheet}

[`bottomSheet()`](./web-platforms#sheet) aceita `execution: 'auto' | 'scroll' | 'gestures'`. O padrão é `'gestures'`, então sheets existentes, suas relações de gestos e sua mola continuam funcionando. `'auto'` usa a rolagem nativa quando o navegador oferece scroll snapping, `scrollend` e animações guiadas por rolagem, e o host contém apenas o painel e o backdrop opcional. Caso contrário, mantém os gestos de ponteiro. `sheet.execution` informa o resultado: com `'auto'`, `'scroll'` no Chromium e no Safari e `'gestures'` no Firefox, que não tem `ScrollTimeline`. `'scroll'` exige apenas scroll snapping e `scrollend`; sem scroll timelines, o backdrop acompanha pelo script. `'gestures'` mantém a implementação por ponteiro em todos os navegadores.

A API, a geometria dos ajustes, as causas de mudança, as ações de teclado, o retorno de foco, as áreas seguras, a cobertura do teclado virtual e o ciclo de vida são os mesmos nas duas execuções. As duas mantêm um sheet criado dentro de um host oculto, como um `<dialog>` fechado: ele se mede quando o host aparece e entra com movimento se abrir enquanto oculto ou quando o host aparece ([hosts ocultos](./web-platforms#sheet)). Com a rolagem nativa:

- O host vira o contêiner de rolagem enquanto o sheet está aberto, com barras de rolagem ocultas. Ele deixa de receber entrada de ponteiro; o painel e o backdrop continuam recebendo. O painel fica abaixo do host e assume a altura da maior parada, então um conteúdo limitado por ele, como um corpo com `overflow: auto`, rola dentro do sheet. Uma parada `'content'` continua medindo o conteúdo pela própria altura; um conteúdo preso à altura do painel não consegue avisar que cresceu, então chame `sheet.remeasure()` depois dessa mudança. O descarte restaura todos os estilos e atributos.
- As curvas de ajuste e de rolagem suave do navegador assentam o sheet. `spring` não é usado.
- `onChange(point, 'drag')` informa a entrada de rolagem quando ela assenta, não enquanto o dedo se move.
- Um `scrollView` dentro do painel rola primeiro. Quando chega à borda, o gesto seguinte move o sheet, porque os navegadores mantêm um único contêiner por gesto. Com gestos de ponteiro, o restante do mesmo contato passa para o sheet.
- A roda do mouse e o trackpad sobre o painel movem o sheet. Um giro da roda assenta na parada mais próxima de onde levou o sheet, como uma soltura sem velocidade, então um giro curto em direção à parada fechada volta à parada aberta. O WebKit leva a roda à próxima parada na sua direção; o Jolt redireciona esse ajuste quando ele começa, e o sheet pode descer alguns pixels antes.
- Uma entrada logo após uma chamada só a cancela se mover o sheet. Um sheet que está abrindo fica fechado até a rolagem suave começar, mesmo quando o navegador rola para revelar um elemento que acabou de receber o foco, como o primeiro elemento focável após `showModal()`, então ele sempre entra com movimento. Um sheet com `dismissible: false` que assenta fechado enquanto abre volta para a parada para a qual estava abrindo.
- Um redimensionamento ou uma mudança de conteúdo mede o sheet de novo. Ele mantém a parada, uma chamada em andamento segue para a nova posição da parada e um arraste de mouse continua a partir dela; a velocidade ao soltar considera só o movimento depois da mudança.
- Enquanto o host não tem caixa, como um `<dialog>` fechado ou uma aba com `display: none`, ele não pode rolar, então as chamadas têm efeito imediato, como com gestos de ponteiro: `onDismiss` roda sem esperar pelo host, um sheet aberto mantém sua parada e seu `visibleHeight`, e um sheet aberto enquanto oculto entra com movimento quando o host aparece. Os navegadores restauram ou reajustam o deslocamento de um contêiner de rolagem quando ele aparece; o sheet escreve o próprio deslocamento antes desse primeiro frame, então uma entrada começa na posição fechada e um sheet dispensado enquanto oculto continua fechado, sem `onChange`. O pacote publicado 0.1.0-rc.27 pode pintar a parada aberta por um frame antes dessa entrada e pode trazer de volta um sheet dispensado enquanto o host estava oculto ([#661](https://github.com/rafaelaugustos/jolt/issues/661)).
- `gestureRelations()` precisa de reconhecedores: relacionar um sheet com rolagem nativa lança um erro que indica `execution: 'gestures'`.
- Com movimento reduzido, chamadas e teclas saltam para a parada e o backdrop continua acompanhando. A rolagem do usuário mantém o ajuste do próprio navegador.

<Clip name="web-native-scrolling-hidden-host-chromium" :width="920" caption="Chromium 156 no macOS, cliques do mouse via Playwright. À esquerda, o código da 0.1.0-rc.27; à direita, esta versão. Um sheet com rolagem nativa em um dialog: a primeira abertura, uma dispensa seguida da reabertura do dialog fechado na mesma tarefa e depois fechar, dispensar e reabrir. Antes, o primeiro frame mostra a parada aberta, a dispensa informa um arraste até a parada aberta e de volta, e o último sheet volta aberto. O final repete a primeira abertura a 1/8 da velocidade; o restante está em velocidade original." />

## Sheet menor {#entries}

`@rafaelaugusto/jolt/web/bottom-sheet` traz as duas execuções, porque `'auto'` escolhe uma quando o sheet é criado. Um sheet que usa sempre a mesma execução pode importar `bottomSheet` de uma entrada que traz só essa. A função, as opções e o controlador são os mesmos; `execution` pode ser omitido ou receber o valor da própria entrada, e qualquer outro valor lança um `TypeError` que indica `./web/bottom-sheet`.

| Entrada                                 | `execution`                                 | Página com `createWebRuntime()` e um sheet |
| --------------------------------------- | ------------------------------------------- | -----------------------------------------: |
| `@rafaelaugusto/jolt/web/bottom-sheet`  | `'gestures'` (padrão), `'scroll'`, `'auto'` |                               60.8 KB gzip |
| `@rafaelaugusto/jolt/web/gesture-sheet` | `'gestures'` (padrão)                       |                               52.8 KB gzip |
| `@rafaelaugusto/jolt/web/scroll-sheet`  | `'scroll'` (padrão)                         |                               22.3 KB gzip |

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/scroll-sheet'

const sheet = bottomSheet(createWebRuntime(document), panel, {
  host,
  handle,
  backdrop,
  snap: [160, '75%'],
})
sheet.execution // 'scroll'
```

- `./web/scroll-sheet` não carrega o engine Web nem os reconhecedores de ponteiro. O sheet roda no core que `createWebRuntime()` retorna, como `carousel()` e `swipeToDismiss()`; a mesma página com um carrossel no lugar do sheet tem 17.8 KB. Depois que outro recurso carregou o engine, um novo sheet roda no engine, como um de `./web/bottom-sheet`. Nos dois casos, `release(panel)`, o seu escopo, remover o painel ou o host e `dispose()` do runtime o encerram. Como um carrossel, um sheet no core não aparece em `diagnostics()`. Como `execution: 'scroll'`, ele precisa de scroll snapping e `scrollend` e lança um erro sem eles; `'auto'` de `./web/bottom-sheet` volta para os gestos. Sem scroll timelines, como no Firefox, o backdrop acompanha pelo script.
- `./web/gesture-sheet` deixa de fora o sheet com rolagem nativa, os auxiliares de scroll snap e o plano de rolagem. Relações de gestos e `spring` funcionam como em `./web/bottom-sheet`.
- `'auto'` continua em `./web/bottom-sheet`. Ele escolhe enquanto `bottomSheet()` roda, e o controlador retornado abre, informa `execution` e aceita relações de gestos na hora, então a execução não escolhida não pode ser buscada depois sem tornar a chamada assíncrona.
- Nada mudou de lugar. Imports de `./web/bottom-sheet` mantêm o comportamento e as opções; para enviar uma execução só, troque apenas o import. O pacote publicado 0.1.0-rc.27 tem só `./web/bottom-sheet` ([#681](https://github.com/rafaelaugustos/jolt/issues/681)).

## Carrossel {#carousel}

`carousel(motion, scroller, options)` transforma um contêiner horizontal em um carrossel com ajuste. Os elementos filhos são os slides, a menos que `items` os indique. Dê espaço inicial e final ao contêiner, como uma margem no primeiro e no último slide, para que os slides das bordas alcancem o alinhamento.

| Opção      | Padrão     | Significado                                                                                   |
| ---------- | ---------- | --------------------------------------------------------------------------------------------- |
| `align`    | `'center'` | Onde o slide em repouso fica: `'start'`, `'center'` ou `'end'`.                               |
| `stop`     | `'normal'` | `'always'` para um lançamento no slide seguinte.                                              |
| `effect`   | nenhum     | Por propriedade, valores `[away, rest]` ou `[start, rest, end]` pela distância até o repouso. |
| `label`    | nenhum     | Nome acessível do carrossel.                                                                  |
| `keyboard` | `true`     | As setas seguem a direção de leitura; Home e End vão para o primeiro e o último slide.        |
| `onChange` | nenhum     | `(index, cause)`, com `cause` igual a `'drag'`, `'accessibility'` ou `'program'`.             |

`effect` aceita `opacity`, `x`, `y`, `scale`, `scaleX`, `scaleY`, `rotate`, `rotateX` e `rotateY`; os valores entre slides vizinhos são interpolados. O controlador expõe `index`, `count`, `execution`, `goTo(index, { behavior })`, `next()`, `previous()`, `remeasure()`, `pause()`, `play()`, `cancel()` e `dispose()`. `execution` é `'scroll-timeline'`, ou `'scheduler'` quando os efeitos acompanham pelo script.

O contêiner recebe `aria-roledescription="carousel"`, o rótulo opcional e uma parada de tabulação. Os slides continuam no documento e na ordem de leitura; a aplicação define os rótulos deles, como "2 de 7". Contêineres da direita para a esquerda rolam e paginam na própria direção. Com movimento reduzido, as chamadas saltam e os efeitos espaciais param; os efeitos de opacidade continuam.

## Deslizar para descartar {#swipe}

`swipeToDismiss(motion, row, options)` permite que uma linha saia para o lado. O pai da linha vira o contêiner de rolagem e deve conter apenas ela. A linha mantém a própria direção do texto.

`direction` é `'left'`, `'right'` ou `'both'` (padrão). `fade` (padrão `true`) esmaece a linha conforme a distância. `onDismiss(direction)` roda quando a linha assenta fora da área; remova a linha ali ou chame `reset()` para trazê-la de volta. O controlador também expõe `dismissed`, `dismiss(direction?)`, `remeasure()`, `execution`, `pause()`, `play()`, `cancel()` e `dispose()`. Deslizar não deve ser a única forma de remover um item: dê à linha uma ação visível que chame `dismiss()`.

## Cabeçalhos recolhíveis {#headers}

Fora desta mudança. [`scrollHeader`](./web-support) mantém a execução por quadros. O esticamento do puxar para atualizar lê a rolagem além do limite, que uma scroll timeline corta, e as âncoras e a visibilidade do título precisam de script. Mover só a translação, o parallax e os esmaecimentos do cabeçalho para uma scroll timeline é viável e continua em aberto na #635.

## Com a thread principal ocupada {#measurements}

O [benchmark de quadros](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-13-native-scrolling.md) inicia um movimento, bloqueia a thread principal por 2 s e lê os quadros pintados pelo screencast do navegador. São três execuções por linha em um Apple M4 Max com Chromium 156 e WebKit 27.2 sem interface; a porcentagem é a parte do movimento que aconteceu durante o bloqueio.

| Movimento                                   | Gestos de ponteiro (controle) | Rolagem nativa | Motion 15.0.2 | GSAP 3.15.1 |
| ------------------------------------------- | ----------------------------: | -------------: | ------------: | ----------: |
| Chamada no sheet, Chromium                  |                            0% |           100% |          100% |          0% |
| Chamada no sheet, WebKit                    |                            0% |           100% |       98–100% |      15–16% |
| Chamada no carrossel, Chromium              |                          100% |           100% |          100% |          0% |
| Chamada no carrossel, WebKit                |                          100% |           100% |       99–100% |      15–16% |
| Lançamento por toque no sheet, Chromium     |                            6% |         78–80% |          6–9% |        6–7% |
| Lançamento por toque no carrossel, Chromium |                            4% |         85–87% |            4% |          4% |

Todas as execuções com rolagem nativa chegaram à parada antes do fim do bloqueio; o restante do percurso de um lançamento por toque aconteceu antes de o bloqueio começar. A chamada do carrossel com gestos de ponteiro usa `animate()`, que o navegador também executa fora da thread principal, assim como as chamadas do Motion. Arrastes com eventos de ponteiro esperam a thread principal em todas as bibliotecas. A roda do mouse moveu o sheet e o carrossel com rolagem nativa durante o bloqueio nos dois navegadores. O toque foi medido apenas no Chromium, e um toque sintetizado que começa depois do início do bloqueio espera por ele, mesmo em um contêiner de rolagem simples; a página do benchmark descreve o método, os resultados do Firefox e os limites.

## Limites {#limits}

- O navegador escolhe as curvas de ajuste e de rolagem suave; elas variam entre motores e diferem das molas nativas. O Jolt não promete pixels idênticos.
- O WebKit no Linux (WebKitGTK e WPE, o motor que o WebKit do Playwright usa no Linux) não rola o host do sheet com a roda do mouse sobre o painel, porque o host tem `pointer-events: none`. Toque, teclado e chamadas continuam movendo o sheet, e o Safari no macOS e no iOS rola normalmente. Use `'gestures'` se um navegador WebKit no Linux for importante para você.
- O Firefox 157 não tem `ScrollTimeline`. Com `'auto'`, os sheets mantêm os gestos de ponteiro, e os efeitos do carrossel e do deslizar acompanham pelo script, enquanto o Firefox continua rolando na própria thread.
- Só o Chromium tem `scrollsnapchange`; os outros navegadores informam em `scrollend`.
- Os navegadores reajustam a posição após mudanças de layout. O Jolt inicia a rolagem suave de uma chamada um quadro depois de mudar a própria geometria, e a de um sheet que está abrindo dois quadros depois da chamada, quando o navegador já revelou um elemento que acabou de receber o foco. Ele retoma uma rolagem que para antes do destino e devolve a posição ao usuário em entrada de ponteiro, roda ou tecla que mova o contêiner.
- O WebKit decide o ajuste da roda na sua thread de rolagem. O Jolt o redireciona pela thread principal, então uma tarefa longa atrasa a correção. O sheet só fecha quando a própria roda passou da metade do caminho até a parada fechada.
- Arrastes de mouse e caneta rodam na thread principal.
