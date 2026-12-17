# Rolagem nativa na Web

Disponível desde a **0.1.0-rc.24**. Issue [#635](https://github.com/rafaelaugustos/jolt/issues/635), parte do [roteiro de desempenho](https://github.com/rafaelaugustos/jolt/issues/628). Sheets, carrosséis e linhas com deslizar para descartar podem se mover pela própria rolagem do navegador, e cabeçalhos recolhíveis podem acompanhá-la. O navegador os rola no compositor (Chromium) ou na thread de rolagem (Safari e WebKit), com a inércia, os limites de borda, a roda do mouse, o trackpad e a rolagem por teclado da plataforma. Valores ligados à posição, como o esmaecimento do backdrop ou a escala de um slide, rodam como animações guiadas por rolagem. O JavaScript só lê o estado quando a rolagem assenta, então uma thread principal ocupada não interrompe o movimento.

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

[`bottomSheet()`](./web-platforms#sheet) aceita `execution: 'auto' | 'scroll' | 'gestures'`. O padrão é `'gestures'`, então sheets existentes, suas relações de gestos e sua mola continuam funcionando. `'auto'` usa a rolagem nativa quando o navegador oferece scroll snapping, `scrollend` e animações guiadas por rolagem, e o host contém apenas o painel e o backdrop opcional. No Safari e nos outros navegadores WebKit de iPhone e iPad, também precisa de um backdrop (veja os [limites](#limits)). Caso contrário, mantém os gestos de ponteiro. `sheet.execution` informa o resultado: com `'auto'`, `'scroll'` no Chromium e no Safari e `'gestures'` no Firefox, que não tem `ScrollTimeline`. `'scroll'` exige apenas scroll snapping e `scrollend`; sem scroll timelines, o backdrop acompanha pelo script. `'gestures'` mantém a implementação por ponteiro em todos os navegadores.

Use `dragDismiss: 'lowest'` para exigir um novo arrasto depois de recolher o painel a partir de uma parada mais alta. O padrão é `'any'`. Nos dois modos, o Jolt compara a parada selecionada com a menor altura medida em pixels CSS no início do contato. Empates são válidos. Mudanças em `'content'` ou no contêiner podem alterar a menor altura no próximo contato. `dismissible: false` continua impedindo o fechamento pelo usuário. Escape, toque no fundo, teclas do controle e chamadas programáticas mantêm o comportamento atual.

Na rolagem nativa, o navegador deixa de oferecer a posição fechada durante o arrasto ou gesto de roda protegido. No modo de gestos, o toque vertical passa pelo `scrollView` declarado e o descarte restaura o estilo de toque. A opção não cria um ciclo de animação por quadro. Veja os [exemplos no NativeScript](./bottom-sheet#drag-dismiss).

<Clip name="sheet-lowest-web" :width="920" caption="Chromium com toque automatizado. Primeiro a rolagem nativa, depois os gestos. Um arrasto rápido na lista recolhe o painel até 160 pixels CSS. Um novo arrasto no puxador fecha o painel." />

A API, a geometria dos ajustes, as causas de mudança, as ações de teclado, o retorno de foco, as áreas seguras, a cobertura do teclado virtual e o ciclo de vida são os mesmos nas duas execuções. As duas mantêm um sheet criado dentro de um host oculto, como um `<dialog>` fechado: ele se mede quando o host aparece e entra com movimento se abrir enquanto oculto ou quando o host aparece ([hosts ocultos](./web-platforms#sheet)). Com a rolagem nativa:

- O host vira o contêiner de rolagem enquanto o sheet está aberto, com barras de rolagem ocultas. Um host com backdrop recebe a entrada de ponteiro enquanto o sheet está aberto, que o backdrop cobre de qualquer forma, e a deixa passar enquanto o sheet está fechado. Um host sem backdrop sempre a deixa passar, para que a página ao redor do painel continue utilizável; o painel continua recebendo. O painel fica abaixo do host e assume a altura da maior parada, então um conteúdo limitado por ele, como um corpo com `overflow: auto`, rola dentro do sheet. Uma parada `'content'` continua medindo o conteúdo pela própria altura; um conteúdo preso à altura do painel não consegue avisar que cresceu, então chame `sheet.remeasure()` depois dessa mudança. O descarte restaura todos os estilos e atributos.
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

Nas versões posteriores à 0.1.0-rc.27, o [`scrollHeader`](./web-gestures#header) reproduz o recolhimento a partir da posição de rolagem da lista. A translação da capa, o parallax da arte e os esmaecimentos dos títulos grande e compacto viram efeitos de keyframes em uma `ScrollTimeline` sobre a faixa de recolhimento. Eles continuam acompanhando a lista enquanto a thread principal está ocupada, e nenhum script roda por quadro enquanto a lista rola.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt/web/scroll'

const header = scrollHeader(motion, list, {
  header: cover,
  artwork,
  title,
  toolbarTitle,
  section,
  minimum: 64,
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  onRefresh: reload,
})
header.execution // 'scroll-timeline' no Chromium e no Safari, 'scheduler' no Firefox
```

`execution` aceita `'auto'`, o padrão, ou `'scheduler'`. `'auto'` usa uma scroll timeline onde o navegador oferece uma. `'scheduler'` mantém a implementação por quadros, que lê o deslocamento a cada rolagem e escreve os valores por script. `header.execution` informa qual delas roda. Opções, geometria, `state`, âncoras, atualização, troca de título e ciclo de vida são os mesmos nas duas. Em uma scroll timeline:

- O título compacto assume no mesmo deslocamento. Um `IntersectionObserver` avisa quando o título grande chega ao ponto de troca, então a visibilidade dos títulos e a passagem do foco não precisam de script enquanto a lista rola.
- O puxar para atualizar continua rodando por script, porque uma scroll timeline para na borda superior. O Jolt liga o puxão ao cabeçalho só enquanto ele está fora do repouso. A rolagem por toque fica com o navegador: a lista mantém `touch-action: auto`, e um toque que começa com a lista no topo e desce puxa. Mouses e canetas puxam com o reconhecedor de gestos, como antes.
- Com `onRefresh`, o cabeçalho define `overscroll-behavior-y: none` na lista, para que a página e o próprio puxar para atualizar do navegador não tomem o puxão. Rodas e toques nas bordas da lista então param na lista em vez de rolar a página. Sem `onRefresh`, o encadeamento de rolagem não muda. O descarte restaura o estilo.
- `pause()` segura o cabeçalho onde está enquanto a lista continua rolando, e `play()` o devolve à posição de rolagem.
- Com movimento reduzido, o parallax para, e o recolhimento e os esmaecimentos continuam acompanhando a lista, como antes.
- `preserveAnchor()`, `scrollToItem()` e `scrollToTop()` rodam uma vez por script, como antes, e o navegador faz a rolagem.

<Clip name="web-native-scrolling-header-chromium" :width="920" caption="Chromium 156 no macOS, velocidade original, com toque sintetizado pelo protocolo do DevTools. Rolagens por toque recolhem e expandem o cabeçalho, um puxão no topo atualiza, e chamadas rolam até uma linha e de volta ao topo. Depois, dois cabeçalhos rolam em direção às próximas linhas e a thread principal fica bloqueada por 2 s: o cabeçalho por quadros espera o fim do bloqueio, e o cabeçalho em scroll timeline acompanha a lista durante ele. Não é uma gravação de celular." />

<Clip name="web-native-scrolling-header-webkit" :width="920" caption="WebKit 27.2, o motor que o Safari usa, no macOS em velocidade original. Rolagens por roda e teclado recolhem e expandem o cabeçalho, um puxão com o mouse atualiza, e o mesmo bloqueio de 2 s vem em seguida: o cabeçalho em scroll timeline acompanha a lista na thread de rolagem do WebKit." />

## Com a thread principal ocupada {#measurements}

O [benchmark de quadros](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-14-native-scrolling.md) inicia um movimento, bloqueia a thread principal por 2 s e lê os quadros pintados pelo screencast do navegador. São três execuções por linha em um Apple M4 Max com Chromium 156 e WebKit 27.2 sem interface, e com toque real no Chrome 133 de um emulador Android 16 e no Safari de um simulador iOS 27.0. A porcentagem é a parte do movimento que aconteceu durante o bloqueio. O controle é a implementação atual: gestos de ponteiro para o sheet e o carrossel, e o cabeçalho atualizado a cada quadro (`execution: 'scheduler'`) para o cabeçalho.

| Movimento                                   | Controle | Rolagem nativa | Motion 15.0.2 | GSAP 3.15.1 |
| ------------------------------------------- | -------: | -------------: | ------------: | ----------: |
| Chamada no sheet, Chromium                  |       0% |           100% |        97–98% |          0% |
| Chamada no sheet, WebKit                    |     0–2% |        98–100% |          100% |       0–18% |
| Chamada no carrossel, Chromium              |      99% |           100% |        97–98% |          0% |
| Chamada no carrossel, WebKit                |     100% |        98–100% |          100% |       0–19% |
| Chamada no cabeçalho, Chromium              |       0% |           100% |          100% |          0% |
| Chamada no cabeçalho, WebKit                |       0% |           100% |       94–100% |          0% |
| Lançamento por toque no sheet, Chromium     |    6–12% |         80–84% |            6% |          6% |
| Lançamento por toque no carrossel, Chromium |       4% |         89–90% |            4% |        4–6% |
| Lançamento por toque no cabeçalho, Chromium |   37–63% |         54–56% |        35–57% |         37% |
| Toque no sheet, Chrome no Android           |    0–10% |         15–51% |            0% |          0% |
| Toque no carrossel, Chrome no Android       |       0% |         41–64% |            0% |       0–17% |
| Toque no sheet, Safari no iOS               |       0% |          0–66% |            0% |          0% |
| Toque no carrossel, Safari no iOS           |       0% |          1–69% |            0% |          0% |

Todas as execuções com rolagem nativa e scroll timeline no Chromium e no WebKit chegaram à parada antes do fim do bloqueio; o restante do percurso de um lançamento por toque aconteceu antes de o bloqueio começar. No lançamento por toque do cabeçalho, o cabeçalho atualizado a cada quadro e o GSAP se moveram nos dois primeiros quadros do bloqueio e depois ficaram parados por cerca de 1.975 ms enquanto a lista continuava rolando; o cabeçalho com scroll timeline e o Motion chegaram ao cabeçalho recolhido dentro do bloqueio. A chamada do carrossel com gestos de ponteiro usa `animate()`, que o navegador também executa fora da thread principal, assim como as chamadas do Motion. Arrastes com eventos de ponteiro esperam a thread principal em todas as bibliotecas, também nos celulares. A máquina estava muito carregada (médias de carga entre 700 e 1.010), o que deixa as linhas dos celulares ruidosas; 0% ali, com o movimento parando depois do bloqueio, significa que o movimento esperou por ele. A página do benchmark descreve o método, os resultados de roda e do Firefox, as execuções nos celulares e os limites.

## Toque em celulares {#touch}

O Playwright não controla navegadores de celular, então `benchmarks/native-scrolling/devices.py check` conduz a fixture de teste com a entrada de toque do próprio sistema operacional: arrastes e toques do XCUITest no Safari de um simulador iOS, e entrada do `adb` no Chrome de um emulador Android. Cada passo confere o estado que o gesto deixa:

- Sheet: um toque o abre; um arraste na lista rola a lista e mantém a parada, depois a rola de volta ao topo; um arraste na alça expande o sheet; um lançamento para baixo a partir do topo da lista move o sheet para baixo; um toque no backdrop o fecha. Um sheet sem backdrop roda com gestos de ponteiro no Safari e com rolagem nativa no Chrome, e um lançamento na alça o fecha.
- Carrossel: um deslize lento além de meio slide avança um slide, um lançamento avança mais, um deslize lento de volta recua um slide, um mais curto volta ao slide, e um arraste vertical o deixa no lugar.
- Deslizar para descartar: linhas em repouso ficam totalmente opacas; lançamentos para a esquerda e para a direita descartam linhas; um deslize curto e lento e um arraste vertical deixam a linha no lugar.
- Cabeçalho: um arraste lento move a capa junto com a lista, um lançamento por toque o recolhe na scroll timeline, lançamentos para baixo o devolvem ao topo sem atualizar, um puxão curto no topo não faz nada e um mais longo atualiza uma vez.

| Navegador                                      | Verificações aprovadas |
| ---------------------------------------------- | ---------------------: |
| Safari em um simulador iOS 27.0, iPhone 17 Pro |                27 / 27 |
| Chrome 133 em um emulador Android 16, Pixel 7  |                27 / 27 |

<Clip name="web-native-scrolling-touch-ios" caption="Safari em um simulador de iPhone 17 Pro, iOS 27.0, velocidade original, uma tomada com toque do XCUITest. Um toque abre o sheet; arrastes o expandem, rolam a lista e o puxam para baixo, e um toque no backdrop o fecha. Depois os dois sheets recebem a mesma chamada e a thread principal fica bloqueada por 2 s: o sheet com rolagem nativa se move durante o bloqueio. Um carrossel troca de slide, duas linhas são deslizadas para fora, o cabeçalho recolhe, volta e atualiza, e dois cabeçalhos rolam durante um bloqueio. Gravação no simulador, não em um iPhone físico." />

<Clip name="web-native-scrolling-touch-android" caption="Chrome 133 em um emulador de Pixel 7, Android 16, velocidade original, com entrada de toque do adb e o indicador de toque ligado. As mesmas cenas, cada uma gravada pelo host do emulador como uma tomada própria e unidas em ordem. Gravação no emulador, não em um celular físico." />

A primeira execução no Safari mostrou que um arraste na alça de um sheet rolava a página em vez do sheet. Um sheet com backdrop agora dá entrada de ponteiro ao host enquanto está aberto, e `'auto'` mantém os gestos de ponteiro para um sheet sem backdrop nesse navegador ([limites](#limits)). A primeira gravação no Chrome mostrou linhas de deslizar invisíveis, que as verificações tinham aprovado: o Chrome 133 no Android lia o intervalo em pixels de uma scroll timeline em pixels do dispositivo, o que também recolhia o cabeçalho cedo demais. O Jolt agora escreve esses intervalos com `calc()`, que o Chrome lê em pixels CSS, e as verificações cobrem a opacidade das linhas e a posição da capa durante um arraste lento. São um simulador e um emulador em um Mac compartilhado, não celulares físicos; a imagem do emulador traz o Chrome 133.

## Limites {#limits}

- O navegador escolhe as curvas de ajuste e de rolagem suave; elas variam entre motores e diferem das molas nativas. O Jolt não promete pixels idênticos.
- O WebKit no Linux (WebKitGTK e WPE, o motor que o WebKit do Playwright usa no Linux) não rola o host de um sheet sem backdrop com a roda do mouse sobre o painel, porque esse host mantém `pointer-events: none`. Toque, teclado e chamadas continuam movendo o sheet, e o Safari no macOS e no iOS rola normalmente. Um sheet com backdrop dá entrada de ponteiro ao host enquanto está aberto, então a roda também o rola ali. Use `'gestures'` em um sheet sem backdrop se um navegador WebKit no Linux for importante para você.
- O Firefox 157 não tem `ScrollTimeline`. Com `'auto'`, os sheets mantêm os gestos de ponteiro, os efeitos do carrossel e do deslizar acompanham pelo script enquanto o Firefox continua rolando na própria thread, e um cabeçalho recolhível acompanha a lista por script a cada quadro.
- O Safari e os outros navegadores WebKit de iPhone e iPad não iniciam rolagem por toque em um contêiner com `pointer-events: none`, mesmo a partir de um filho que recebe entrada de ponteiro. Um sheet com backdrop dá entrada de ponteiro ao host enquanto está aberto, então o painel rola o sheet nesses navegadores. Um sheet sem backdrop mantém os gestos de ponteiro com `'auto'` nesses navegadores. Com `'scroll'` e sem backdrop, o painel não o move por toque ali, enquanto um `scrollView` dentro dele continua rolando e passa a rolagem adiante na borda.
- Só o Chromium tem `scrollsnapchange`; os outros navegadores informam em `scrollend`.
- Os navegadores reajustam a posição após mudanças de layout. O Jolt inicia a rolagem suave de uma chamada um quadro depois de mudar a própria geometria, e a de um sheet que está abrindo dois quadros depois da chamada, quando o navegador já revelou um elemento que acabou de receber o foco. Ele retoma uma rolagem que para antes do destino e devolve a posição ao usuário em entrada de ponteiro, roda ou tecla que mova o contêiner.
- O WebKit decide o ajuste da roda na sua thread de rolagem. O Jolt o redireciona pela thread principal, então uma tarefa longa atrasa a correção. O sheet só fecha quando a própria roda passou da metade do caminho até a parada fechada.
- Arrastes de mouse e caneta rodam na thread principal, assim como o puxar para atualizar de um cabeçalho recolhível. O recolhimento, o parallax e os esmaecimentos do cabeçalho não.
