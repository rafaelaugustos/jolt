# Uma rolagem, a página inteira

`scrollHeader()` conecta uma ListView do Core a uma capa medida após o layout, paralaxe, barra compacta e uma seção fixa. Abra **Feito para rolar** no preview: oitenta faixas com células recicladas, uma capa carregada de forma assíncrona com título maior, inserção acima da área visível e controles nativos para navegar pela lista.

Disponível desde a **0.1.0-rc.1**. Recompile o aplicativo nativo.

<Clip :autoplay="false" name="android-same-turn-anchor" caption="Emulador Android API 36. O cartão destacado mantém a posição na tela tanto na inserção direta quanto na atualização protegida." />

<Clip name="scroll-header-ios" caption="Simulador iOS 26.2, inglês: arraste real, expansão no overscroll, inversão, inércia, capa/título maiores, inserção e retorno programático. Velocidade original; validação de comportamento, não desempenho em aparelho físico." />
<Clip name="scroll-header-ios-pt" caption="Simulador iOS, português: a mesma composição nativa com gestos reais do sistema e controles traduzidos." />
<Clip name="scroll-header-android" caption="Emulador Android 16, inglês: rolagem real com reciclagem, mudanças de layout preservando a posição e navegação nativa. Este adaptador usa o overscroll normal do Android, sem expansão decorativa da capa." />
<Clip name="scroll-header-android-pt" caption="Emulador Android, português: interação real com a página traduzida. Os indicadores representam os toques; o vídeo não foi acelerado." />
<Clip name="scroll-header-lifecycle-ios" caption="Simulador iOS 26.2, inglês: capa maior, descarregamento e recarga reais da lista, rotação, saída durante a inércia e reabertura da página. Gestos reais, velocidade original; não mede desempenho em aparelho físico." />
<Clip name="scroll-header-lifecycle-android" caption="Emulador Android 16, inglês: redimensionamento preservando a posição, descarregamento e recarga, rotação, saída após um fling e nova rolagem ao retornar. Interação real via ADB, em velocidade original; validação no emulador." />

## Estrutura suportada

Use uma única **ListView do Core**, sem seções, com um espaçador não acessível na posição zero e linhas de dados de altura fixa nas posições seguintes. A lista ocupa um GridLayout com altura delimitada. Acima dela, mantenha capa, seção e barra como irmãos, nessa ordem. A imagem e o título expandido pertencem à capa; o título compacto pertence à barra. Não envolva a lista em outro ScrollView vertical.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt'

const page = scrollHeader(list, {
  header,
  artwork,
  title,
  toolbar,
  toolbarTitle,
  section,
  rowHeight: 76, // DIPs; mesma altura para todas as linhas de dados
  setSpacerHeight(height) {
    spacerHeight = height
    list.refresh()
  },
  keys: () => tracks.map((track) => track.id), // sem o espaçador
  parallax: 48,
  titleFade: [0, 0.7], // frações do intervalo de recolhimento
  toolbarFade: [0.55, 0.95],
  stretch: true, // iOS; Android usa a alternativa sem expansão
  onState(state) {
    // Mudanças de fase/layout, sem dirigir os frames da animação.
    console.log(state.phase)
  },
})

await page.remeasure()
await page.preserveAnchor(() => {
  tracks.unshift(newTrack)
  list.refresh()
})
page.scrollToItem(35, true) // índice dos dados, sem o espaçador
page.scrollToTop(true)
// Ao encerrar a propriedade da tela:
page.dispose()
```

O template precisa garantir a altura real. No Core 9.1.3 Android, a lista com altura automática redefine o `height` da raiz da célula: configure **minHeight e maxHeight** com a altura fixa; no espaçador, use `spacerHeight`. Deixe o `rowHeight` da ListView automático para permitir a altura diferente da linha zero. Evite margens verticais nas linhas. O adaptador inclui os pixels dos separadores e o arredondamento para pixels físicos na geometria.

Veja a [tela Vue completa](https://github.com/rafaelaugustos/jolt/blob/main/demo/src/components/ScrollHeaderLab.vue) e os [templates recicláveis](https://github.com/rafaelaugustos/jolt/blob/main/demo/src/showcase/scroll-header-cells.ts). O app mantém dados, templates, imagens e rotas. Os fundos sobrepostos devem deixar os toques passar, exceto seus controles; o exemplo usa `isPassThroughParentEnabled` e textos decorativos sem interação.

## Puxar para atualizar

Adicione `onRefresh` e use **ScrollHeaderSurface** como o pai existente da lista e dos overlays. Ele estende o GridLayout do Core; no Android, coordena o gesto no topo sem substituir os listeners do Core. Não é necessário outro ScrollView ou wrapper de refresh. Mantenha `keys()` estáveis e únicas.

```ts
import { ScrollHeaderSurface, scrollHeader } from '@rafaelaugusto/jolt'

// Vue: registerElement('ScrollHeaderSurface', () => ScrollHeaderSurface)
// Use this GridLayout subclass as the existing list/overlay parent.
const page = scrollHeader(list, {
  // ...the measured header, toolbar, section and spacer options above
  keys: () => tracks.map((track) => track.id),
  async onRefresh(refresh) {
    const latest = await loadTracks()
    await refresh.commit(async () => {
      tracks = latest
      list.refresh()
      // Vue: await nextTick() after changing reactive data.
    })
  },
  onRefreshError(error) {
    showRetryMessage(error)
  },
  refreshThreshold: 80, // DIPs
})

await page.refresh() // the same action from a button
page.cancelRefresh()
```

Puxe além do limiar no topo e solte para iniciar. Soltar antes cancela o gesto. Um anel nativo mostra o progresso e o carregamento; Reduzir Movimento mantém um arco estático. O iOS observa o pan existente e o bounce da tabela; o Android intercepta somente a puxada para baixo no topo. A lista continua responsável pela rolagem comum e pela ativação das linhas. Um `refreshControl` existente no iOS é rejeitado; outros wrappers de refresh não fazem parte deste contrato.

`refresh()` retorna a mesma promise durante uma atualização: `true` ao concluir e `false` em falha, cancelamento ou indisponibilidade. `onRefreshError` permite mostrar o erro; a próxima puxada pode tentar novamente. O exemplo usa dados locais com atraso assíncrono, sem requisição de rede.

Carregue os dados antes de chamar `refresh.commit()`. O commit captura a âncora por chave **atual**, preservando a posição mesmo quando a pessoa rola durante o carregamento. No topo, mostra a nova primeira linha. Aguarde o commit e a renderização do framework dentro dele; serialize com outras chamadas de `preserveAnchor()`. Faça a alteração dos dados de forma síncrona antes de aguardar a renderização. O cancelamento não desfaz alterações da aplicação nem interrompe seu I/O.

Pausar, ir ao background, descarregar a lista, substituir ou descartar o controlador e chamar `cancelRefresh()` invalidam o pedido e param o indicador. `refresh.cancelled` informa o cancelamento; um `commit()` atrasado retorna `false` sem executar seu callback. Outro pedido pode começar quando o controlador estiver ativo. `state.refresh` pode ser `idle`, `pulling`, `armed` ou `refreshing`: callbacks semânticos, sem atualizações JavaScript por frame.

<Clip name="scroll-header-refresh-ios" caption="iPhone 17 Pro físico, iOS 27.2, interface em inglês: puxar e soltar, indicador nativo, nova tentativa após erro, rolagem durante o carregamento com posição preservada, Reduzir Movimento e listas curtas/vazias. Gravação nativa do XCTest em velocidade original; dados locais, sem benchmark de rede ou FPS." />
<Clip name="scroll-header-refresh-android" caption="Emulador Android 16 / API 36, interface em inglês: gestos reais via ADB, uma atualização por vez, erro e nova tentativa, rolagem durante o carregamento com linhas estáveis, Reduzir Movimento e listas curtas/vazias. Velocidade original; marcas mostram os toques reais. Validação funcional em emulador." />

### Cores, indicador próprio e anúncios {#refresh-indicator}

**Desde a 0.1.0-rc.19.** As cores do anel são opções e podem mudar sem recriar o controlador:

```ts
const page = scrollHeader(list, {
  // ...
  refreshIndicator: { color: '#D7EDA8', backgroundColor: '#10261F' },
  refreshAnnouncements: {
    started: 'Atualizando',
    succeeded: 'Lista atualizada',
    failed: 'Não foi possível atualizar',
  },
})

// Ao trocar de tema. Cores omitidas mantêm o valor atual.
page.setRefreshIndicator({ color: '#193D34', backgroundColor: '#F4F0E7' })
```

`color` pinta o anel e `backgroundColor` o disco atrás dele. As duas aceitam uma string de cor CSS ou um `Color` do Core; os padrões continuam `#193D34` sobre `#F4F0E7`. `setRefreshIndicator()` repinta o anel existente, sem recriar o controlador nem interromper uma atualização em andamento.

`refreshIndicator: false`, ou `setRefreshIndicator(false)`, oculta o anel nativo e mantém o gesto, o limiar e o ciclo de atualização. `state.pull` é a distância atual da puxada em DIPs. Com o anel oculto, `onState` também é chamado a cada mudança desse valor, para o app desenhar o próprio indicador com `state.pull`, `refreshThreshold` e `state.refresh`:

```ts
scrollHeader(list, {
  // ...
  refreshIndicator: false,
  refreshThreshold: 80,
  onState(state) {
    mark.text =
      state.refresh === 'refreshing'
        ? 'Atualizando…'
        : state.refresh === 'armed'
          ? 'Solte para atualizar'
          : state.pull > 0
            ? `Puxe ${Math.round((state.pull / 80) * 100)}%`
            : ''
  },
})
```

Esses callbacks rodam na thread JavaScript, um por amostra da puxada. Com o anel nativo visível, `onState` continua informando apenas as transições de estado.

<Clip name="scroll-header-indicator-android" caption="Emulador Android 16 (API 36): o anel padrão, o anel recolorido sem recriar o controlador e depois refreshIndicator: false com a marca desenhada pelo app. Entrada real via ADB, velocidade original." />

<Clip name="scroll-header-indicator-ios" caption="Simulador do iPhone 17 Pro, iOS 26.2: os mesmos três estados, cada um iniciado com owner.refresh() pelos argumentos de inicialização da demo. Sem gesto de puxar nem dedo." />

#### O que o leitor de tela fala {#refresh-announcements}

O anel é decorativo e fica oculto para tecnologias assistivas, e o Jolt não escolhe as palavras pelo app. Sem `refreshAnnouncements`, VoiceOver e TalkBack não dizem nada quando uma atualização começa ou termina. Cada texto informado vira um anúncio nativo:

| Texto       | Falado quando                                                       |
| ----------- | ------------------------------------------------------------------- |
| `started`   | Uma puxada é solta além do limiar, ou `refresh()` inicia um pedido. |
| `succeeded` | `onRefresh` terminou sem erro.                                      |
| `failed`    | `onRefresh` lançou ou rejeitou, depois de `onRefreshError`.         |

O cancelamento é silencioso. Os anúncios usam `UIAccessibilityAnnouncementNotification` no iOS e `announceForAccessibility` no Android, e só são falados com um leitor de tela ativo. Um app que prefere falar por conta própria chama `view.accessibilityAnnouncement(texto)` do Core nos mesmos momentos: no início de `onRefresh`, depois de `commit()` e em `onRefreshError`. Puxar exige um gesto que nem sempre está disponível com leitor de tela, então mantenha um botão que chame `refresh()`.

#### Web {#refresh-web}

O [`scrollHeader`](./web-gestures#header) da Web não desenha indicador, então não há o que recolorir ou ocultar. `header.state.pull`, em pixels CSS, e `header.state.refreshing` descrevem a puxada; a página desenha o próprio indicador e o estiliza com CSS. O anúncio sai de uma live region da própria página:

```html
<p id="refresh-status" role="status" aria-live="polite"></p>
```

```ts
scrollHeader(scope, scroller, {
  // ...
  async onRefresh(context) {
    status.textContent = 'Atualizando'
    const next = await fetchRows()
    const done = await context.commit(() => replaceRows(next))
    if (done) status.textContent = 'Lista atualizada'
  },
  onRefreshError() {
    status.textContent = 'Não foi possível atualizar'
  },
})
```

## Geometria e preservação da posição

A altura expandida vem do layout da capa e a altura mínima vem da barra. `expandedHeight` e `minimumHeight` permitem valores explícitos. O intervalo de recolhimento é `expanded − minimum`; o espaçador ocupa `expanded + section`. A seção desce da base da capa até ficar abaixo da barra. A lista continua rolando e reciclando células depois que a seção fica fixa.

O deslocamento canônico usa DIPs. No iOS, é `contentOffset.y + adjustedContentInset.top`, incluindo o bounce negativo. No Android, deriva do índice/topo da primeira linha visível, padding, espaçador e altura das linhas/separadores. Mantenha as sobreposições no mesmo pai ajustado à área segura da lista. Este primeiro adaptador pressupõe que não exista inset/padding superior extra criado pelo app dentro dessa área; ele não altera os insets da lista nem assume as barras do sistema.

Com o cabeçalho recolhido, o deslocamento acompanha a mudança do intervalo de recolhimento (`expanded − minimum`), mantendo a mesma linha à mesma distância abaixo da barra e seção fixas. Assim, um título compacto maior não cobre essa linha. Durante o recolhimento parcial, a diferença de altura do espaçador preserva a posição das linhas na tela. No topo absoluto, o deslocamento permanece em zero. `preserveAnchor()` também acompanha a chave estável da primeira linha abaixo da seção fixa. Se a chave desaparecer, usa o índice sobrevivente mais próximo. O deslocamento respeita os limites reais: conteúdo curto/vazio pode voltar em direção ao topo. Aguarde uma atualização terminar antes de iniciar outra; com dados reativos, aguarde a atualização do framework dentro do callback. Uma inserção no topo mostra intencionalmente o novo primeiro item.

`remeasure()` também roda nos eventos relevantes de layout, incluindo quebra de texto e rotação. `pause()` desconecta a fonte; `play()` lê sua posição atual. Descarregar a lista libera listeners e grafo; recarregar cria uma nova conexão. `dispose()` restaura transformações, recorte, acessibilidade e delegate, além de `originalSpacerHeight` (zero por padrão). Não use outro controlador nas mesmas propriedades enquanto esta composição for a dona delas.

A promessa de `remeasure()` inclui as mudanças de layout solicitadas enquanto uma medição está pendente. Se a lista for descarregada, a promessa é rejeitada; ao carregar novamente, a conexão é refeita automaticamente. `ready` só fica verdadeiro após a restauração nativa da posição. No iOS, o adaptador também desativa as estimativas automáticas de cabeçalhos e rodapés de seção para esta lista plana e restaura os valores anteriores ao descartar, desde que o app não os tenha alterado.

## Fonte ampliada e títulos longos

O exemplo habilita Dynamic Type no iOS com `iosAccessibilityAdjustsFontSize`. No Android, a Activity trata mudanças de configuração `fontScale`; a tela reaplica o tamanho em SP dos Labels existentes depois da atualização dos recursos da Activity, inclusive ao reciclar células. A conversão usa a escala não linear do próprio Android. O listener e a atualização pendente são removidos ao desmontar. Essas escolhas pertencem à aplicação; `scrollHeader()` não altera a configuração global.

O cabeçalho mede todo o conteúdo, mesmo quando ultrapassa a altura da área visível. O pai delimitado recorta o conteúdo nativo, e o espaçador do ListView fornece a extensão de rolagem. Os descendentes do cabeçalho ignoram a expansão adicional da safe area do iOS, pois o pai já a considera. Títulos compactos quebram linha, controles usam altura conforme o conteúdo e as colunas de número/duração acompanham o texto. As linhas continuam com 76 DIPs: nomes longos de faixas usam reticências em uma linha, com o nome completo no rótulo de acessibilidade. Linhas de altura variável continuam sem suporte.

Os checks em Release mudam a fonte real do sistema e voltam ao tamanho normal mantendo a faixa 36 logo abaixo da seção fixa. Também trocam capa/título, voltam ao topo, arrastam, saltam, tocam na linha reciclada e saem com zero fontes/nós nativos ativos. O iOS usa `large` → `accessibility-medium`; o Android, `font_scale` 1 → 2. Esses dois tamanhos não validam todas as escalas nem a navegação com VoiceOver/TalkBack.

<Clip name="scroll-header-large-text-ios" caption="iOS 26.2, simulador iPhone 17, interface em inglês: ampliação real da fonte do sistema, título longo, mesma faixa ancorada, arrasto, salto/toque nativo e restauração. Velocidade original; validação em simulador." />
<Clip name="scroll-header-large-text-android" caption="Emulador Android 16 / API 36, interface em inglês: font_scale real 1 → 2 → 1, título compacto com quebra de linha, faixa reciclada ancorada, arrasto e salto nativo exato. Entrada ADB real em velocidade original; sem medição de desempenho em aparelho físico." />

## Rolar até um item {#scroll-to-item}

```ts
header.scrollToItem('message-42', true)
header.scrollToItem(3)
```

`scrollToItem(item, animated?)` aceita um índice de dados ou, como na Web, a chave estável do item vinda de `keys()`. Retorna `true` quando a rolagem foi pedida e `false` quando a chave é desconhecida ou a composição ainda não está pronta. Um índice inválido continua lançando `RangeError`, e uma chave em uma composição sem chaves lança `TypeError`. O item para abaixo da toolbar e da seção fixadas. A rolagem animada vira imediata com movimento reduzido.

## Leitores de tela

O adaptador nativo transfere o foco entre os títulos expandido e compacto somente quando o título ou a barra que desaparece tem o foco. Rolar enquanto outro controle está selecionado não leva o foco de volta ao título. A capa encoberta, o título e os controles inativos saem da árvore acessível; linhas realizadas totalmente encobertas ficam excluídas até reaparecerem. O descarte restaura os atributos controlados pelo adaptador.

A demo habilita explicitamente a semântica de títulos e botões, oculta a arte decorativa e os diagnósticos e ativa linhas recicladas pelo `itemTap` da Core ListView. No iOS, a célula nativa recebe o rótulo e o identificador da faixa atual. A área das sobreposições oferece rolagem com três dedos e ordem de leitura explícita. O comando Jump leva o VoiceOver à faixa solicitada. `accessibilityHidden="false"` nas sobreposições evita salvar como permanente o estado oculto herdado da abertura da demo; um ancestral inacessível continua ocultando toda a tela durante a entrada.

Mantenha os intervalos personalizados de fade do título e da barra sobrepostos para que um título visível possa receber o foco durante toda a transição.

<Clip name="scroll-header-voiceover-ios" caption="iPhone 17 Pro físico, iOS 27.2, interface em inglês: foco real do VoiceOver, rolagem com três dedos, troca de título, navegação/ativação de faixa e retorno. Gravação nativa do XCTest em velocidade original, sem áudio da fala; a saída falada e o foco nativo são verificados separadamente. Validação funcional, não medição de FPS." />
<Clip name="scroll-header-talkback-android" caption="Emulador Android 16 / API 36, interface em inglês: TalkBack real, rolagem com dois dedos, troca de título, ativação da faixa reciclada 36 por toque duplo, exploração por toque e retorno à capa. Gravação nativa em velocidade original, sem áudio da fala; sem alegação de desempenho em Android físico." />

Os testes cobrem a lista plana da demo no tamanho de texto registrado. Não cobrem todas as configurações do leitor, modos do rotor, escalas de fonte ou adaptadores de terceiros. A reprodução e as evidências nativas estão nas [notas de validação](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/scroll-header.md#screen-readers-2026-10-31).

## Entrada nativa e limites

O iOS observa a geometria com KVO. Um proxy de delegate por lista fornece alturas exatas e encaminha os demais métodos ao Core, evitando que estimativas mudem a posição durante um refresh. Ao descartar, restaura o delegate anterior se ainda tiver essa propriedade. O Android observa mudanças nativas de rolagem/layout sem substituir adapter, listener de rolagem ou callbacks de itens do Core. Nenhum deles instala um handler JS de scroll. Ambos atualizam o grafo nativo de valores; JS participa de configuração, mudanças de dados/layout, ciclo de vida e callbacks semânticos. A criação e vinculação de células continuam sendo trabalho normal da ListView e podem entrar no JS.

`state` fornece `offset`, `phase`, contadores de atualizações nativas e callbacks, além das quantidades de linhas visíveis/total. Um Label opcional em `diagnostic` mostra esses números diretamente pelo nativo. São diagnósticos, não garantia de desempenho: no Android, JS e views compartilham a thread de UI; bloqueá-la também bloqueia a rolagem.

Reduzir Movimento mantém fixação e rolagem, desativa paralaxe/expansão decorativas, troca o título imediatamente e desativa a animação da navegação programática. Apenas um título participa da acessibilidade por vez. As linhas fixas precisam ter tamanho adequado à escala de texto escolhida pelo app; linhas de dados com alturas variáveis não são suportadas neste adaptador.

| Combinação                                                                  | Contrato inicial                                                                                  |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Core 9.1.3, ListView sem seções, um espaçador e linhas fixas                | Referência suportada nas duas plataformas                                                         |
| Dados curtos/vazios                                                         | Extensão real, sem criar espaço de rolagem artificial                                             |
| Bounce do iOS                                                               | Expansão opcional; a lista nativa continua dona do gesto                                          |
| Overscroll do Android                                                       | Efeito de borda da plataforma, sem expandir a capa                                                |
| Pull-to-refresh                                                             | `onRefresh` integrado com ScrollHeaderSurface; wrappers de refresh externos continuam sem suporte |
| Seções, sticky-header ou busca integrados do Core                           | Rejeitados, pois esta composição controla a geometria fixa                                        |
| Outros plugins, linhas variáveis, rolagem vertical aninhada, abas paginadas | Não suportados; sem fallback silencioso para JS                                                   |

As [notas de validação e reprodução](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/scroll-header.md) descrevem os testes registrados. Medições de desempenho em aparelhos físicos, outras configurações de leitor/fonte e outros adaptadores de refresh continuam fora desta entrega; a evolução dos adaptadores é acompanhada na #116.

## Core ScrollView com views montadas {#retained-scrollview}

**Disponível desde a 0.1.0-rc.10.** A nova sobrecarga aceita um Core `ScrollView` vertical existente, inclusive subclasses, com conteúdo `LayoutBase`. Header, imagem, título, toolbar/título compacto e seção fixa usam os mesmos irmãos/descendentes montados da composição acima. `items()` fornece chaves string estáveis e views reais; as linhas podem ter alturas diferentes. Não há linha espaçadora de ListView nem outro motor de scroll.

O conteúdo precisa de `paddingTop` numérico não negativo, em DIPs. Jolt soma o espaço medido do header/seção e restaura o valor original no descarte se ainda for dono da escrita. São aceitas até 1000 linhas distintas montadas, ordenadas, sem sobreposição e descendentes do conteúdo. Não é virtualização.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt'
const headerMotion = scrollHeader(scrollView, {
  header,
  artwork,
  title,
  toolbar,
  toolbarTitle,
  section,
  items: () =>
    tracks.map((track) => ({ key: track.id, target: rowViews.get(track.id)! })),
  async onRefresh(context) {
    const incoming = await loadTracks()
    if (context.cancelled) return
    await context.commit(async () => {
      tracks = incoming
      await nextTick()
    })
  },
})
await headerMotion.preserveAnchor(async () => {
  tracks = [newTrack, ...tracks]
  await nextTick()
})
// headerMotion.scrollToItem(7); headerMotion.dispose()
```

Conecte após as views carregarem e concluírem o layout. Aguarde a reconciliação do renderer dentro de `preserveAnchor`/`commit`; uma âncora removida usa a posição sobrevivente. Valem as regras existentes de cancelamento, erro/retry, pausa, suspensão, unload e movimento reduzido. Observação de scroll, reconhecimento do pull e atualização por frame ficam no código nativo do Jolt. O app apresenta loading/erro e verifica `cancelled` antes de escrever após qualquer await adicional. O exemplo compartilha o ScrollView com a [reordenação de linhas montadas](./reorder#retained-rows).

<Clip name="retained-scroll-ios" caption="Simulador de iPhone 17, iOS 26, demo Vue em inglês: scroll real por XCTest, inserção com chave e alturas distintas, arraste/drop nativo e pull-to-refresh protegido. Velocidade original; validação apenas em simulador." />

<Clip name="retained-scroll-android" caption="Emulador Android 16 / API 36, demo Vue em inglês: toques reais do sistema mostram colapso, inserção ancorada, reordenação de linhas montadas e pull-to-refresh nativo. App debug com JavaScript de produção, velocidade original; sem medição de desempenho físico." />

## Aceitação atual em emuladores {#current-emulator-acceptance}

O candidato de 2026-11-03 repete as verificações de interrupção, retorno, rotação, texto ampliado e limpeza no iOS Simulator e Android Emulator, conforme solicitado. Interações nativas repetidas também registram amostras de memória do processo. Os 30 ciclos de scroll mostram alocação e coleta, sem crescimento monotônico; amostras finitas não provam ausência de vazamentos. [Resultados brutos e limites](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/acceptance-2026-11-03/README.md). Este candidato não tem aceitação verificada em aparelhos físicos.

## SwiftUI {#swiftui-refresh}

Passe um `JoltHeaderRefresh` ao controller. No iOS, o limiar mede em pontos quanto a rolagem passou do topo. Soltar além dele inicia uma única ação assíncrona. Voltar antes de soltar cancela o gesto. No Mac, um botão chama `start()`. Altere `tint` durante a atualização ou use nil para ocultar o anel. Forneça anúncios localizados de início e fim para VoiceOver. Reduzir Movimento mantém o anel estático. Suspender, desmontar ou descartar cancela a tarefa. O header Web reutiliza seu contrato de atualização.

```swift
let refresh = try JoltHeaderRefresh(threshold: 64, tint: .teal,
    announcements: ("Refreshing trails", "Trails updated")) { await reload() }
let header = try scope.retain(JoltScrollHeaderController(geometry: geometry, refresh: refresh))
```

<Clip name="swiftui-refresh-ios" :autoplay="false" caption="Simulador de iOS · toque. A lista atualiza, o contador avança e os controles mudam e ocultam o anel. Os anúncios falados não foram gravados." />

<Clip name="swiftui-refresh-macos" :autoplay="false" caption="macOS · mouse. A lista atualiza, o contador avança e os controles mudam e ocultam o anel. Os anúncios falados não foram gravados." />
