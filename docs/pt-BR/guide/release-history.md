# Histórico de versões

## 0.1.3 — Gravação de movimento e cenas dirigidas {#v0-1-3}

23 de dezembro de 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.3)

[`createRecorder()`](./motion-recording) transforma um movimento que você faz uma vez em um documento editável, que `animate()` e `createScene()` reproduzem. Na Web, `recordElements()` lê os elementos por você.

[`stageScene()`](./directed-scenes) dirige uma cena amostrada com movimento secundário, regras espaciais, uma câmera e valores guiados pelo áudio. Tudo é dado, e cada instante continua reproduzível.

O SwiftUI Beta tem os dois a partir do mesmo JSON: `JoltRecorder` com `.joltRecord`, e `JoltSceneStaging` com `JoltScene.staged(_:)`.

As APIs existentes não mudam, e apps que não importam as novas entradas mantêm o tamanho do bundle.

## 0.1.2 — Cenas amostradas {#v0-1-2}

23 de dezembro de 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.2)

`createScene()` em [`@rafaelaugusto/jolt/scene`](./sampled-scenes) devolve todos os nós de um documento de movimento em qualquer instante, sem view, relógio nem frame de animação. Use para exportar vídeo, mover o cursor de um editor, gerar miniaturas, tocar ao contrário ou renderizar no servidor. Roda na Web, no NativeScript, no Node e em workers.

O SwiftUI Beta lê o mesmo documento com `JoltScene` e desenha um quadro com `.joltFrame(_:)`, inclusive dentro de `ImageRenderer`.

As APIs existentes não mudam, e apps que não importam a nova entrada mantêm o tamanho do bundle.

## 0.1.1 — Mais movimento no SwiftUI {#v0-1-1}

22 de dezembro de 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.1)

Os pacotes npm não têm mudanças de API. O [SwiftUI Beta](./swiftui-dynamics) ganha solturas que seguem a velocidade do dedo, gravidade, atrasos, `popOut` e nove presets de atenção, física de círculos, pinça e rotação nos grafos de interação, reordenação horizontal e em grade, e um relógio que pede até 120 Hz.

O arraste acompanha o dedo em layouts da direita para a esquerda, e soltar depois de uma pausa não arremessa mais a view. `JoltDragModel` e `JoltReorderModel` não derrubam mais o compilador do Xcode 16.4 no inicializador de uma propriedade.

Ao atualizar o pacote Swift, confira dois pontos. `.snap` agora usa a velocidade da soltura, então um arremesso pode passar da parada mais próxima. Um switch com todos os casos de `JoltTransition.Kind` precisa de `gravity` e `segments`.

## 0.1.0 — Primeira versão estável {#stable-010}

17 de dezembro de 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0)

O Jolt 0.1.0 inicia a série estável para Web e NativeScript. Os patches de 0.1.x preservam as APIs públicas e documentam as depreciações. Mudanças incompatíveis exigem uma nova versão menor e um guia de migração. SwiftUI, NitroUI e as entradas marcadas como Beta mantêm seus níveis de maturidade.

Todas as [entradas de sheet](./web-native-scrolling#entries) podem rodar no núcleo Web. Animações em grupo compartilham curvas iguais. A remoção do elemento libera a reprodução, a observação de geometria e os vínculos. O [compilador](./compile) reutiliza planos estáticos, aceita pedidos hápticos imediatos com animações elegíveis e pode indicar chamadas dinâmicas. Use [inspect](./web-interactions#inspect) para uma contagem pontual.

Em comparação com a RC.30, o pacote npm passou de 2.475.497 para 1.529.007 bytes. A entrada do painel com seleção automática caiu de 57.197 para 32.852 bytes em gzip. Uma animação dinâmica isolada cresceu 643 bytes em gzip com a nova lógica de limpeza. [Medições](https://github.com/rafaelaugustos/jolt/blob/v0.1.0/benchmarks/results/2026-12-17-stability.md)

Mantenha os imports da RC.30. Fixe a mesma versão nos pacotes npm, recompile os apps nativos e use a versão correspondente do pacote Swift. O pacote npm deixa de incluir mapas de código e fontes TypeScript da Web e do compilador. As declarações públicas e as fontes do NativeScript continuam incluídas. Para depurar as fontes, compile a tag correspondente com os mapas ativados.

[Instalação](./install) · [Limites por plataforma](./not-there-yet#current-limits) · [Laboratório de desempenho Web](./performance-lab)

## 0.1.0-rc.30 — Interações Web mais leves e fechamento do painel em duas etapas {#rc-30}

O núcleo Web executa [arraste, pinça e zoom opcional com a roda do mouse](./web-gestures#contacts) e [pedidos avulsos de vibração](./web-parity#haptics). Vite e webpack podem [compilar grafos de interação estáticos](./compile#compiled-graphs). Os grafos dinâmicos continuam sendo montados em tempo de execução.

Com [`dragDismiss: 'lowest'`](./bottom-sheet#drag-dismiss) na Web ou no NativeScript, só um novo arraste a partir da menor altura medida pode fechar o painel por gesto. O padrão continua sendo `'any'`. Recompile os apps nativos para usar as [mudanças nos indicadores de carregamento do Android](./loaders#busy-thread). O teste com a thread ocupada foi feito no emulador.

## 0.1.0-rc.29 — Arrasto em um eixo no núcleo Web {#rc-29}

Vincule o cartão e suas ações ao mesmo valor. `dragValue` acompanha o ponteiro em um eixo e usa uma mola para encaixar o cartão ao soltar. O gesto continua se outro recurso carregar o motor. Para dois eixos ou desaceleração por inércia, use `drag`.

[Gestos na Web](./web-gestures#drag) · [Playground](./web-playground)

## 0.1.0-rc.28 — Grafos controlados e pacotes Web menores {#rc-28}

Controle os destinos das molas pelo app e receba eventos de soltura e repouso. A resposta ao toque, os valores e a animação vinculada à rolagem usam o núcleo Web. Vite e webpack compilam mais integrações, sequências e linhas do tempo de rolagem. No iOS, o arraste passa a contar a distância desde o primeiro toque. Na Web, os grafos de interação agora medem gestos curtos a partir do primeiro contato para preservar a direção do gesto na velocidade de soltura.

[Grafos de interação](./interaction-graphs) · [Movimento compilado](./compile) · [Rolagem na Web](./web-native-scrolling)

## 0.1.0-rc.27 — Sheets no WebKit {#rc-27}

Um sheet na rolagem nativa fica estável no WebKit: um conteúdo que encolhe não gera mais um erro de loop do ResizeObserver, soltar o arraste logo depois de redimensionar a janela não é mais lido como um lançamento que dispensa o sheet, e uma linha revelada quando o sheet abre continua visível. No WebKit, tocar na superfície de pan de um interaction graph não inicia mais um arraste nativo depois que um arraste anterior deixou texto selecionado. Encontrado pelos testes de navegador da Mavis UI no WebKit.

[Rolagem nativa](./web-native-scrolling#sheet)

## 0.1.0-rc.26 — Sheet solto depois de um redimensionamento {#rc-26}

Um sheet na rolagem nativa se mede antes de um arraste com o mouse ser solto, então redimensionar a janela logo antes de soltar não o deixa mais quase fechado. Encontrado pelo teste do sheet em tela cheia da Mavis UI no Chromium do Linux; a 0.1.0-rc.24 e a 0.1.0-rc.25 se comportam da mesma forma.

[Rolagem nativa](./web-native-scrolling#sheet)

## 0.1.0-rc.25 — Correções de sheets {#rc-25}

Corrige dois problemas de sheets na Web da 0.1.0-rc.24. Um sheet na rolagem nativa volta a dar ao painel a altura da maior parada, então o conteúdo limitado pelo painel com `max-height: 100%` rola dentro dele; quando esse conteúdo cresce, chame `remeasure()` para aumentar uma parada `'content'`. Um sheet com gestos de ponteiro criado em um host oculto, como um `<dialog>` fechado, continua existindo durante mudanças no documento e entra com movimento quando o host aparece.

[Rolagem nativa](./web-native-scrolling#sheet) · [Sheets na Web](./web-platforms)

## 0.1.0-rc.24 — Movimento compilado e scroll nativo {#rc-24}

Movimento estático pode ser compilado durante o build do app. Os plugins de Vite e webpack transformam diretivas `v-motion` em CSS e chamadas estáticas de `animate()` num executor de 2,5 KB, então uma landing page toca suas entradas antes de o JavaScript chegar; no NativeScript, presets estáticos saem como tabelas de curva e nada é amostrado na inicialização. O código dos recursos Web agora é dividido por capacidade, então uma página empacota só o que chama: o chunk do Jolt numa página de guia caiu de 83,6 para 50,7 KB gzip.

Sheets, carrosséis e linhas com swipe para dispensar na Web podem se mover no scroll do próprio navegador e continuam se movendo com a thread principal bloqueada no Chromium e no Safari. Grafos de interação descrevem drags, toques, sheets e swipes como dados e os executam no iOS, no Android e na Web sem JavaScript a cada quadro. Drags podem seguir a previsão de toque da plataforma, e animações no NativeScript podem pedir a taxa de quadros de que o movimento precisa; os dois são opcionais.

Tudo o que é novo é opcional: sheets mantêm os gestos de ponteiro, a menos que passem `execution: 'auto'`. As medições com a thread ocupada e de atraso vêm do Chromium, do WebKit, de um emulador Android e de um simulador iOS; previsão de toque e taxa de quadros ainda não foram medidas num Android físico.

[Movimento compilado](./compile) · [Scroll nativo](./web-native-scrolling) · [Grafos de interação](./interaction-graphs) · [Previsão de toque](./drag#prediction) · [Taxa de quadros](./configure#frame-rate)

## 0.1.0-rc.23 — Runtimes menores {#rc-23}

Uma chamada de `animate()` na Web ocupa 9,8 KB gzip em vez de 134 KB, e uma chamada nativa ocupa 18,5 KB no iOS e 17,2 KB no Android em vez de 38,9 KB. `createWebRuntime()` agora toca o movimento num núcleo pequeno, pelo motor de animação do navegador, e cada um dos outros recursos vira uma função na sua própria entrada. A primeira entrada que a página usa traz o motor completo, e os elementos que já estão em movimento continuam de onde estão. No NativeScript, cada build mantém só o driver da sua plataforma.

Um stagger de 200 linhas começa em 40 ms num iPhone 17 Pro e em 44 ms num POCO M3 Pro; na RC.22 eram 77 e 113 ms. Linhas que compartilham uma trajetória compartilham uma curva amostrada e um objeto de curva nativo. O tamanho do pacote e o trabalho entregue ao código nativo são verificados no CI.

Esta versão quebra o código que chama métodos de recursos no runtime Web, `runtime.sequence()` ou `runtime.timeline()`, ou que usa camadas, caminhos, a opção `haptic` ou decorações no NativeScript sem `fullEngine()`. Os tempos nos celulares foram medidos em aparelhos físicos. O resto rodou no CI, em simuladores, emuladores e no Chromium, Firefox e WebKit.

[Núcleo Web e motor completo](./web-runtime#full-engine) · [Atualizando o runtime Web](./web-runtime#upgrading) · [Núcleo nativo e motor completo](./install#full-engine)

## 0.1.0-rc.22 — Telas SwiftUI e listas virtualizadas {#rc-22}

O SwiftUI ganha repetição infinita, escala de tempo por animação, resposta háptica, inclinação do aparelho e um compositor que acompanha o teclado no iOS. O cabeçalho pode atualizar a lista, e a transição de um item para o detalhe volta à linha de origem. Zoom de fotos, áreas de toque arredondadas, efeitos Metal, voos de câmera do MapKit e propriedades do SceneKit funcionam no iOS e no macOS.

Um único arrasto leva a primeira de 1.000 linhas até a última posição em uma lista lazy do SwiftUI ou em uma lista virtualizada na Web. Gradientes Web podem girar continuamente. Linhas em saída preservam controles estáticos, SVG embutido e texto gerado. AppKit e Windows XAML pausam a repetição quando a view sai da janela.

O mantenedor validou a inclinação em um iPhone físico e a pinça, a rotação e o zoom de fotos no trackpad do Mac. A validação do iPhone e a da foto no Mac foram aceitas sem gravação. Os guias identificam as gravações de replay no simulador, do trackpad físico e do navegador.

[Zoom de fotos no SwiftUI](./photo-zoom#swiftui-photo) · [Reordenação virtual na Web](./reorder#web-virtual-reorder) · [Repetição no desktop](./native-properties#desktop-detachment)

## 0.1.0-rc.21 — Regiões de desktop e animações no AppKit {#rc-21}

No AppKit e no Windows, os controles podem entrar em sequência, acompanhar mudanças de layout e responder à rolagem ou ao ponteiro. As duas plataformas aceitam repetições contínuas.

No macOS, uma view pode seguir uma mola, interromper a saída ou responder a pressão, hover e gestos do trackpad. A reordenação funciona com teclado e ações de acessibilidade. O AppKit também ganha timelines com seek, elementos compartilhados, sheets e navegação dentro da janela, efeitos de texto e imagem, resposta tátil pelo Force Touch e propriedades do MapKit e do SceneKit. Ocultar a janela pausa as animações. Ao voltar, as pausas manuais são preservadas.

[Regiões de desktop](./native-properties#desktop-regions) · [Gravações do AppKit](./native-properties#appkit-values-presence) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.21)

## 0.1.0-rc.20 — Causas no sheet, recusa do voltar, ordem de chegada no viewport Web e poses instantâneas no desktop {#rc-20}

A RC.20 informa aos callbacks do bottom sheet por que o sheet se moveu. `onChange(point, cause)` e `onDismiss(cause)` recebem `'drag'`, `'backdrop'`, `'back'`, `'accessibility'` ou `'program'` no NativeScript e na Web, e o `JoltSheetModel` do SwiftUI informa os mesmos casos com `JoltSheetCause`. No Android, `onBack` pode retornar `false` para manter o sheet aberto, e um voltar preditivo recusado devolve o painel ao seu ponto com o spring. O `viewportEnter()` da Web passa a escalonar só os alvos que chegam juntos, como o NativeScript, então um card que entra sozinho não espera mais a sua vez na lista. Nos owners de AppKit e Windows, uma animação que segue, no mesmo turno, uma mudança sem reprodução (`reducedMotion: true` ou `duration` 0) parte do valor posto. Antes, o AppKit lia o início da presentation layer, que guarda o valor antigo até o Core Animation confirmar a transação; o workflow do Windows roda o mesmo par.

[Causas das mudanças](./bottom-sheet#change-cause) · [Sheet na Web](./web-platforms#sheet) · [Sheet no SwiftUI](./swiftui-geometry) · [Entradas no viewport](./lists#viewport-enter) · [Viewport na Web](./web-lifecycle#viewport) · [Poses instantâneas no desktop](./native-properties#desktop-springs) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.20)

## 0.1.0-rc.19 — Reveal no Android, prévia do voltar no sheet, repetições sem fim na Web e springs no desktop {#rc-19}

A RC.19 fecha doze lacunas encontradas ao comparar cada guia com o código. O Android executa `reveal()` e `conceal()`, e o bottom sheet acompanha o gesto de voltar do Android antes de confirmá-lo. O entry NativeScript ganha `haptic()` chamável, `viewportEnter` para views dentro de um `ScrollView`, handles de efeito que pausam e os métodos de controller que a Web já tinha. O `animate()` da Web aceita `repeat: Infinity`, e os owners de AppKit e Windows tocam springs, propriedades agrupadas e delays. Shimmer e loaders passam a desenhar no Android, e os owners de desktop escalam e giram em torno do centro ou de uma `origin` escolhida. O anel de pull-to-refresh pode ser recolorido ou substituído, o texto de acessibilidade embutido do sheet Web e dos componentes SwiftUI pode ser traduzido, e o build da documentação confere os entries e as versões citados nos guias. O runtime Web e o adapter Vue deixam de ser marcados como experimentais; os adaptadores React DOM, Angular, Svelte e Solid e as ferramentas de inspeção e replay continuam em Beta.

[Reveal no Android](./reveal#android) · [Prévia do voltar no sheet](./bottom-sheet#android-predictive-back) · [Indicador de refresh](./scroll-header#refresh-indicator) · [Entradas no viewport](./lists#viewport-enter) · [Repetições sem fim](./web-runtime#endless-repeats) · [Springs no desktop](./native-properties#desktop-springs) · [Shimmer no Android](./shimmer) · [Loaders no Android](./loaders) · [Pivô no desktop](./native-properties#desktop-origin) · [Texto de acessibilidade](./accessibility-text) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.19)

## 0.1.0-rc.18.4 — Arrastar um cartão a partir da posição exibida {#rc-18-4}

A RC.18.4 corrige um salto no WebKit ao iniciar o arraste de um cartão enquanto o Jolt move sua coluna. Quando o mesmo runtime Web anima apenas a posição, o arraste começa no ponto em que o ponteiro pressionou o cartão. No Kanban do catálogo do Mavis, o cartão permanece sob o ponteiro parado até o quadro seguinte e depois é solto na coluna escolhida.

[Demonstração de Kanban no WebKit](./interaction-depth#moving-column-drag) · [Testes com o Mavis](https://github.com/rafaelaugustos/jolt/tree/v0.1.0-rc.18.4/benchmarks/mavis-consumer) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.4)

## 0.1.0-rc.18.3 — Soltar o painel e arrastar um cartão de uma coluna em movimento {#rc-18-3}

Na Web, o bottom sheet volta ao ponto de encaixe escolhido quando o usuário levanta o dedo sem arrastar, inclusive após um toque duplo em uma foto. Agora também é possível arrastar um cartão da posição em que ele aparece enquanto o layout do Jolt desloca a coluna. As outras colunas continuam em movimento e as áreas de destino usam a posição atual. Antes da publicação, o catálogo de uma revisão fixa do Mavis testa os mesmos arquivos npm no Chromium, Firefox, WebKit, simulador iOS e emulador Android.

[Bottom sheet](./web-platforms#sheet) · [Arraste em coluna em movimento](./interaction-depth#moving-column-drag) · [Testes com o Mavis](https://github.com/rafaelaugustos/jolt/tree/v0.1.0-rc.18.3/benchmarks/mavis-consumer) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.3)

## 0.1.0-rc.18.2 — Continuidade de desenho, layout, arraste e replay {#rc-18-2}

A RC.18.2 reúne retenção de desenhos no KeepAlive e correções de layout, gestos e replay de sensores. O `drawBatch` Web aceita `unload: 'pause'`; a recarga nativa preserva a pausa e redesenha os renderizadores Android. O layout com `size: false` mantém topo e borda inicial em LTR/RTL. Arrastes Web interrompidos por block voltam ao repouso imediatamente, e `dragFromPress` permite deslizar cartões interativos sem clicar. O `replaySensor` nativo ganha o handle da Web, incluindo relógio manual, parada apenas do replay e origem das amostras retidas.

[Retenção de desenhos](./portable-foundations#drawing-retention) · [Bordas do layout](./layout#leading-edge-resizing) · [Arraste sobre botões](./motion-contracts#pressable-drag-surfaces) · [Controles de replay](./device-sensors#portable-replay-controls) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.2)

## 0.1.0-rc.18.1 — Descarte do visualizador de fotos Web {#rc-18-1}

A RC.18.1 corrige o descarte síncrono do `zoomable` Web em `onSettled`, incluindo reset imediato e movimento reduzido com backdrop/chrome conectados. O visualizador pode fechar diretamente no callback e reabrir com um novo controlador.

[Demonstração no navegador](./web-gestures#zoom) · [#537](https://github.com/rafaelaugustos/jolt/issues/537) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.1)

## 0.1.0-rc.18 — Animação no desktop, transferências entre listas e correções no mobile {#rc-18}

A RC.18 traz animações finitas em AppKit e Windows, layouts de coleções medidos, transferências controladas e rolagem na borda da lista de destino. No iPad, o editor acompanha o teclado acoplado e volta à base quando ele flutua. No Android, o cabeçalho preserva a posição do cartão mesmo quando a inserção acontece logo após uma rolagem por código.

[AppKit / Windows](./native-properties) · [CollectionView / SwiftUI](./collections-scroll) · [#533](https://github.com/rafaelaugustos/jolt/issues/533) · [#534](https://github.com/rafaelaugustos/jolt/issues/534)

## 0.1.0-rc.17: Foco dos leitores nativos e instalação com frameworks {#rc-17}

A RC.17 publica as [correções de foco por chave nas listas nativas](./values-scroll-lists#native-reader-acceptance) do [PR #518](https://github.com/rafaelaugustos/jolt/pull/518) e a [instalação imperativa com Solid 2 e Svelte Native 4](./install#framework-versions) do [PR #520](https://github.com/rafaelaugustos/jolt/pull/520). Instale core/plugin nativo npm na mesma versão `0.1.0-rc.17` e recompile apps NativeScript; no Swift Package Manager, use `v0.1.0-rc.17` do [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift). Os bindings Solid continuam no Solid 1; Web e SwiftUI permanecem experimentais.

A navegação com VoiceOver e TalkBack reais cobre saídas e atualizações por chave de Core ListView/CollectionView, interrupção, foco externo, movimento reduzido e descarte. O mantenedor aprovou aceite emulado para #385, #415 e #494; precisão dos sensores, tempo por frame e desempenho em aparelhos físicos continuam sem validação. O aceite de ponteiros físicos (#492) segue separado. [Evidências e limites](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

<Clip name="collection-focus-voiceover-ios" caption="Simulador iOS 27: interação real com VoiceOver preserva o foco por chave na CollectionView durante reciclagem, interrupção e limpeza. Gravação sem áudio; as asserções de fala estão no relatório. Sem alegação de desempenho físico." />

<Clip name="list-focus-talkback-android" caption="Emulador Android API 36: interação real com TalkBack cobre foco por chave na Core ListView, atualizações interrompidas, foco externo e descarte. Gravação sem áudio; as evidências de navegação estão no relatório." />

## 0.1.0-rc.16: Continuidade de gestos, coleções e scroll {#rc-16}

A RC.16 reúne [coordenação de gestos, continuidade de velocidade e adições SwiftUI](./motion-contracts) com [mudanças/reordenação de CollectionView, reordenação horizontal/RTL e transferência contínua de scroll](./collections-scroll), pelos [PRs #509](https://github.com/rafaelaugustos/jolt/pull/509) e [#514](https://github.com/rafaelaugustos/jolt/pull/514). Instale core/plugin nativo npm na mesma versão `0.1.0-rc.16` e recompile apps NativeScript; use `v0.1.0-rc.16` do [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) no Swift Package Manager. As novas capacidades, a Web e o SwiftUI continuam experimentais.

Continuam pendentes as medições de alocações/tempo por frame em Android físico (#494), os acessórios de ponteiro físicos (#492) e a navegação/foco completos com VoiceOver/TalkBack nativos (#498/#499). A RC.16 conclui a matriz documentada horizontal/RTL/bounce/CollectionView e o timing apenas do produtor de #495; essas medições excluem a avaliação posterior do grafo e a renderização. Mudanças/reordenação de CollectionView suportam uma coluna vertical. Seções, grids e movimentos entre listas continuam fora dos adaptadores; a virtualização Web pertence ao app. Evidências em simulador/emulador não comprovam desempenho físico nem menor CPU/PSS do app.

<Clip name="collection-motion-ios" caption="NativeScript no simulador iOS: mudanças por chave de CollectionView, preservação de âncora e reordenação entre linhas recicladas. Interação na velocidade original; sem alegação de desempenho em aparelho físico." />

<Clip name="horizontal-reorder-web" caption="Chromium no macOS: reordenação horizontal RTL, scroll nas bordas e cancelamento após mudar as linhas realizadas. A virtualização Web continua sob responsabilidade do app." />

## 0.1.0-rc.15: Valores combinados, scroll e listas por chave {#rc-15}

A RC.15 adiciona [valores de movimento combinados, bindings de scroll nativo, saídas de layout, listas por chave e cabeçalhos SwiftUI](./values-scroll-lists), pelo [PR #506](https://github.com/rafaelaugustos/jolt/pull/506). A documentação organiza seus 109 links em 16 tópicos. Instale core/plugin nativo na mesma versão e recompile apps NativeScript; use `v0.1.0-rc.15` do [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) no Swift Package Manager. As novas capacidades, a Web e o SwiftUI continuam experimentais.

Continuam pendentes as medições de alocações/tempo por frame em Android físico (#494), a matriz completa de scroll horizontal/RTL/bounce/CollectionView de terceiros e o custo comparável por evento (#495), além da navegação e do foco completos com VoiceOver/TalkBack nativos (#498/#499). Essas issues permanecem abertas. As transições de Core ListView exigem linhas simples de altura fixa; transições de CollectionView, seções, grids e movimentos entre listas ficam fora deste primeiro adaptador. Evidências em simulador/emulador não comprovam menor CPU/PSS do app nem superioridade sobre Reanimated.

## 0.1.0-rc.14: Drop ordenado e paridade do SwiftUI {#rc-14}

A RC.14 adiciona [alças de arrasto, posição durante o movimento, alvos com padding e reancoragem](./interaction-depth) na Web, no NativeScript e no SwiftUI, e leva ao SwiftUI [rotação 3D e sombras](./swiftui-motion), [shimmer, loaders, reveal, gradientes e blur](./swiftui-advanced), [entrada de texto e números rolantes](./swiftui-text) e [atividade por janela no macOS](./swiftui), pelo PR #488. O PR #491 corrige um set imediato que substitui um path no Android (#479) e fecha as lacunas de [ponteiro](./portable-foundations) e de grupos SwiftUI das #412/#413. Web e SwiftUI continuam experimentais. Instale os pacotes npm na mesma versão e recompile apps NativeScript; use a tag `v0.1.0-rc.14` do [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) no Swift Package Manager. Os guias nos quatro idiomas incluem gravações nativas e Web revisadas. Acessórios de ponteiro físicos continuam sem verificação (#492): a evidência de ponteiro usa simulador, emulador e entrada injetada.

[0.1.0-rc.14](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.14)

## 0.1.0-rc.13: SwiftUI e ciclo de vida dos frameworks Web {#rc-13}

A RC.13 adiciona [SwiftUI independente para iOS 17+/macOS 14+](./swiftui), [adaptadores Web React/Angular/Svelte/Solid](./web-frameworks), [inspeção e replay portáteis](./portable-tools) e [painéis, reorder medido e curvas Bézier tipadas](./swiftui-geometry), pelo PR #436 (39 tasks). Web e SwiftUI continuam experimentais. Instale os pacotes npm na mesma versão e recompile apps NativeScript; use a tag `v0.1.0-rc.13` no Swift Package Manager. Os guias nos quatro idiomas incluem gravações nativas e Web revisadas. Sensores físicos, custo do inspector e comparações gerais de desempenho continuam separados.

[0.1.0-rc.13](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.13)

## 0.1.0-rc.12.1: Composição portável e preferências {#release-candidate}

A RC.12.1 adiciona [recursos Web retidos e ownership de shapes no Vue, coordenação de comportamentos, texto com gradiente, rigs 2D, helpers compartilhados e observação da preferência efetiva de movimento reduzido](./portable-composition). Os adaptadores de vetores do navegador compartilham aquisição e unidades compatíveis com o nativo; o campo magnético informa indisponibilidade explicitamente. Instale os pacotes na mesma versão e recompile os apps nativos. As APIs Web continuam experimentais.

Entrega e precisão dos sensores no navegador físico seguem pendentes na #385. A validação usa simuladores/emuladores e leituras injetadas no navegador, identificadas como tais. A publicação não comprova novos ganhos de desempenho nem playback durante bloqueios do JavaScript.

<Clip :autoplay="false" name="composition-behaviors-ios" caption="Simulador iOS 26.2, interface em inglês: gravações revisadas de interrupção, prioridades e retorno ao repouso no nativo e navegador. Interação real via XCTest/Playwright; sem alegação de aparelho físico." />

<Clip :autoplay="false" name="composition-behaviors-web" caption="Chromium no macOS, interface em inglês: gravações revisadas de interrupção, prioridades e retorno ao repouso no nativo e navegador. Interação real via XCTest/Playwright; sem alegação de aparelho físico." />

## 0.1.0-rc.12: Interação, desenho e profundidade portáveis {#rc-12}

A RC.12 adiciona [presença do ponteiro, propriedades coordenadas, atividade do renderer e desenho com limites](./portable-foundations), além de [drop targets, áudio/cues opcionais, inspeção/replay e paths, rotação 3D e sombras na Web](./interaction-depth). Recompile os apps nativos com pacotes na mesma versão. As entradas Web continuam experimentais.

A validação com acessório físico de ponteiro, o modo silencioso do iPhone e novas medições de inspector/desempenho em um Android mais recente seguem pendentes. O celular antigo fornece apenas evidência de compatibilidade. Latência/PSS (#405, #406) continuam como débito técnico; a publicação não comprova superioridade de desempenho nem reprodução durante bloqueios do JavaScript.

<Clip :autoplay="false" name="portable-groups-ios" caption="Simulador iOS 26.2, interface em inglês: propriedades nativas e uniforms SceneKit coordenados, pausa/retomada, substituição e remontagem. Gravação revisada reutilizada; não mede desempenho em aparelho físico." />

<Clip :autoplay="false" name="interaction-drop-android" caption="ASUS ZenFone 3 físico, Android 8, interface em inglês: arraste real com rejeição e aceitação, seguido de remontagem do scope. Gravação revisada de compatibilidade reutilizada." />

<Clip :autoplay="false" name="interaction-tools-web" caption="Chromium, interface em inglês: edição da animação do aplicativo e dois replays de um trace numérico, com validação do destino e nenhum recurso restante. Interação real; sem captura de entradas do sistema." />

## 0.1.0-rc.11.1: Ciclo de vida e composição nativa {#rc-11-1}

A RC.11.1 adiciona [recursos retidos e desenhos com ciclo de vida Vue, prioridades de comportamentos, partes 2D articuladas, texto com gradiente e eventos nomeados em timelines](./native-composition). As APIs nativas incluem interrupção, movimento reduzido e controle de ciclo de vida nos usos documentados.

[Instale a RC.11.1](./install), mantenha o pacote nativo opcional na mesma versão e recompile os apps. As investigações de latência e memória do processo seguem como débito técnico (#405, #406); esta versão não afirma novos ganhos de desempenho ou reprodução durante bloqueios do JavaScript da aplicação.

<Clip name="native-text-android" caption="ASUS ZenFone 3 físico, Android 8, interface em inglês: toques nativos reais mostram letras com gradiente, brilho em movimento, troca de texto, pausa/retomada e movimento reduzido. Velocidade original; não é medição de desempenho." />

## 0.1.0-rc.11: ajustes Web e playback nativo {#rc-11}

A RC.11 ajusta o [teclado mobile](./web-platforms), os [intervalos de scroll relativos ao elemento](./web-support) e o diagnóstico de conflitos entre superfícies. No nativo, inclui adapters opcionais, [sensores](./device-sensors), [shaders controlados por spring/scroll, máscaras líquidas e vídeo local sem áudio no iOS](./image-effects). O [playback Android](./android-performance) retém menos dados após as animações terminarem; o exportador de auditoria processa relatórios em um worker. O [estudo em aparelho físico](./performance-study) documenta CPU, memória e apresentação sem alterar os padrões dos aplicativos.

As APIs Web continuam experimentais. O site já usa o runtime Web na escultura, no movimento com scroll e no playground; as mudanças de shaders/vídeo nativos não se aplicam automaticamente ao DOM. [Instale a RC.11](./install), mantenha o pacote nativo opcional na mesma versão e recompile os apps nativos. [Changelog da versão](https://github.com/rafaelaugustos/jolt/blob/v0.1.0-rc.11/CHANGELOG.md).

<Clip name="shader-inputs-liquid-mask-ios" caption="Simulador de iPhone 17 Pro, iOS 26.2, interface em inglês. Toques e scroll reais via XCTest controlam fusão/separação, resize pausado e em reprodução e descarte. O fundo quadriculado mostra a transparência. Velocidade original; não é aparelho físico." />
<Clip name="web-element-range-chromium" caption="Chromium desktop, interface em inglês. Scroll e cliques reais mostram entrada/saída da seção, inserção acima dela, resize, diagnóstico de geometria e recuperação. Gravação do navegador em velocidade original; não é evidência de desempenho nativo ou em aparelho físico." />

## 0.1.0-rc.10: efeitos Web, sensores e retorno completo da galeria {#rc-10}

A RC.10 adiciona [gradientes, loading e texto](./web-effects), [partículas, blur, formas e efeitos de imagem](./web-surfaces), [teclado, sheets, navegação, física e ícones](./web-platforms) e [gravidade, haptics, sensores, glass e retorno à miniatura por chave](./web-parity). Apps nativos ganham [headers no Core ScrollView](./scroll-header#retained-scrollview) e [reordenação de linhas montadas](./reorder#retained-rows).

As APIs Web continuam experimentais. [Instale a RC.10](./install), mantenha os adapters nativos opcionais na mesma versão e recompile apps nativos. [Notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.10). A adoção no Mavis permanece separada.

## 0.1.0-rc.8: orquestração e ciclo de vida Web {#rc-8}

A RC.8 adiciona [playback de valores, decay, progresso, sequências, timelines, estados e desenho SVG](/pt-BR/guide/web-orchestration), além de [montagem Vue/Nuxt, entradas por identidade e scroll horizontal](/pt-BR/guide/web-collections). Os [estados nativos](/pt-BR/guide/motion-controllers#paused-replacement) agora retomam a view substituta depois de remover a anterior durante a pausa.

As APIs Web continuam experimentais, com limites documentados de coordenadas/captura; a adoção no Mavis é separada. [Instale a RC.8](/pt-BR/guide/install), mantenha o pacote nativo opcional na mesma versão e recompile apps nativos. Veja as [notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.8) e a [aceitação restante](/pt-BR/guide/not-there-yet).

## 0.1.0-rc.7: layout e interações completas na Web {#rc-7}

A RC.7 adiciona [cores, bordas, tamanho intrínseco, FLIP e cenas com seek](/pt-BR/guide/web-visual), [escopos, ponteiro/viewport e configuração contínua Vue](/pt-BR/guide/web-lifecycle), além de [geometria de overlays, elementos compartilhados, receitas e diagnóstico](/pt-BR/guide/web-interactions). O [showcase](/pt-BR/guide/showcase) apresenta exemplos nativos e envios da comunidade.

As APIs Web continuam experimentais, com limites documentados de coordenadas/captura; a adoção no Mavis é separada. [Instale a RC.7](/pt-BR/guide/install), mantenha o pacote nativo opcional na mesma versão e recompile apps nativos. Veja as [notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.7) e a [aceitação restante](/pt-BR/guide/not-there-yet).

## 0.1.0-rc.6: interação Web e movimento nativo {#rc-6}

A RC.6 adiciona [valores, springs contínuas e drag/snap Web](/pt-BR/guide/web-dynamic), além de [mapeamentos, geometria e scroll](/pt-BR/guide/web-support). No nativo, entrega [cores e raio em springs](/pt-BR/guide/live-springs), [cenas com seek](/pt-BR/guide/sequences), [tamanho em Flexbox](/pt-BR/guide/size) e [molas entre corpos](/pt-BR/guide/physics-attachments).

As APIs Web continuam experimentais; a integração Mavis é separada. [Instale a RC.6](/pt-BR/guide/install), recompile apps nativos e confira as [notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.6) e a [aceitação restante](/pt-BR/guide/not-there-yet).

## 0.1.0-rc.4: composição nativa, retomada e sheets {#rc-4}

A RC.4 toca [camadas infinitas sem período comum](/pt-BR/guide/layers) em compositores nativos em vez de reconstruir janelas de quatro segundos, então composições de 64 views passam de centenas de milissegundos por boundary para zero nos aparelhos medidos. Retoma [shapes, gradientes e blur do Android](/pt-BR/guide/shapes) do tempo em que estavam pausados, posiciona o [bottom sheet](/pt-BR/guide/bottom-sheet) pelos insets de safe area do host e oferece só as ações do handle que um stop pode executar.

O [preview](/pt-BR/guide/demo) tem **74 exemplos em quatro idiomas**. [Instale a RC.4](/pt-BR/guide/install) e recompile o app nativo. Confira as [notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.4) e as [validações pendentes em aparelhos físicos](/pt-BR/guide/not-there-yet) antes da estável.

## 0.1.0-rc.3: modais, formas e alvos {#_0-1-0-rc-3-modals-shapes-and-targets}

A RC.3 adiciona [modais interativos no iOS](/pt-BR/guide/interactive-navigation), constrói [keyframes numéricos do Android em uma única chamada nativa](/pt-BR/guide/motion-values), permite [criar formas antes de a view carregar](/pt-BR/guide/shapes) e aceita [refs de componente como alvos](/pt-BR/guide/vue). Ajusta a [galeria](/pt-BR/guide/gallery) e os [cabeçalhos de scroll](/pt-BR/guide/scroll-header) ao texto grande do sistema e conclui as auditorias físicas de [sensores](/pt-BR/guide/device-sensors) e de [bindings/camadas](/pt-BR/guide/motion-values).

O [preview](/pt-BR/guide/demo) tem **74 exemplos em quatro idiomas**. [Instale a RC.3](/pt-BR/guide/install) e recompile o app nativo. Confira as [notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.3) e as [validações pendentes em aparelhos físicos](/pt-BR/guide/not-there-yet) antes da estável.

## 0.1.0-rc.2: correções de ciclo de vida e composição {#_0-1-0-rc-2-lifecycle-and-composition-fixes}

A RC.2 corrige [âncoras de scroll durante resize e reload](/pt-BR/guide/scroll-header), [gestos de volta no iOS após background](/pt-BR/guide/interactive-navigation), [a soltura do press em camadas](/pt-BR/guide/press#layered-press) e [a sincronização da composição nativa](/pt-BR/guide/layers). Inclui [arraste nativo com mola no ponteiro](/pt-BR/guide/physics-attachments) e [validação do ciclo de vida da galeria no Android](/pt-BR/guide/gallery#android-rotation-and-resume).

O [preview](/pt-BR/guide/demo) agora tem **74 exemplos em quatro idiomas**. [Instale a RC.2](/pt-BR/guide/install) e recompile o app nativo. Confira as [notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.2) e as [validações pendentes em aparelhos físicos](/pt-BR/guide/not-there-yet) antes da estável.

## 0.1.0-rc.1: a primeira candidata a release

O escopo de funcionalidades da 0.1.0 está congelado. Esta candidata reúne [navegação compartilhada](/pt-BR/guide/shared-navigation) e uma [galeria conectada](/pt-BR/guide/gallery), [gestos nativos de voltar no iOS](/pt-BR/guide/interactive-navigation) e [predictive back no Android](/pt-BR/guide/predictive-back), [composição por scroll](/pt-BR/guide/scroll-header), [sensores](/pt-BR/guide/device-sensors), [gravidade](/pt-BR/guide/gravity) e [física de círculos com vínculos](/pt-BR/guide/physics-attachments).

[Desenho e morph de vetores](/pt-BR/guide/shapes), [blur animado](/pt-BR/guide/blur) e [Liquid Glass no iOS 26](/pt-BR/guide/glass) completam um [preview](/pt-BR/guide/demo) com **73 exemplos em português, inglês, espanhol e chinês simplificado**. Recompile o app nativo após atualizar. [Instale a RC.1](/pt-BR/guide/install), leia as [notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.1) ou confira as [validações pendentes antes da estável](/pt-BR/guide/not-there-yet). A fase de RC se concentra em correções, compatibilidade e testes em aparelhos físicos.

<div class="clips">
<Clip name="gallery-ios" caption="Simulador iOS, interface em inglês: pinch/pan reais, zoom interrompido, dispensa cancelada e retorno à miniatura atual após reordenação. Tempo original." />
<Clip name="physics-attachments-android" caption="Emulador Android, interface em inglês: arrasto e soltura reais com vínculos, molas, colisões e pontos de encaixe nativos. Tempo original; não mede desempenho em aparelho físico." />
<Clip name="shapes-android" caption="Emulador Android, interface em inglês: toques reais desenham um traço vetorial, transformam caminhos compatíveis, interrompem e pausam a animação. Tempo original." />
<Clip name="glass-ios" caption="Simulador iOS 26.2, interface em inglês: superfícies nativas de vidro se unem e separam, com troca de material, interrupção, pausa/retomada e Reduzir Movimento. Toques reais; tempo original." />
</div>

## Entregue na beta.18

[Layouts compartilhados](/pt-BR/guide/shared-layout) movem elementos com identidade estável entre layouts da mesma página. O [replay de interações](/pt-BR/guide/interaction-replay) transforma springs interrompidas, arrastos cancelados e transferências entre scroll e sheet em testes de regressão. A [amostragem adaptativa](/pt-BR/guide/transitions) concentra keyframes nativos onde a curva precisa, enquanto o [inspetor de movimento](/pt-BR/guide/motion-inspector) mostra quem controla cada propriedade, compara observações nativas, ajusta uma spring e copia o TypeScript. Aquela versão ampliou o preview para 59 exemplos em português e inglês. [Instale a versão](/pt-BR/guide/install) ou leia as [notas do release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-beta.18).

<div class="clips">
<Clip name="shared-layout-ios" caption="Indicador de aba compartilhado, expansão da capa do álbum e inversão rápida. Entrada real do SO em simulador iOS, na velocidade original." />
<Clip name="scroll-handoff-replay-android" caption="Gravação da transferência entre scroll e sheet, replay e detecção de checkpoint errado de propósito. Interação real via ADB no emulador Android; o replay de contato mantido não testa o reconhecedor do SO." />
<Clip name="curve-sampling-ios" caption="Curvas adaptativas e de taxa fixa pelo player nativo no simulador iOS. A spring rápida está quatro vezes mais lenta de propósito; os números descrevem erro da curva, não FPS." />
<Clip name="motion-inspector-android" caption="Inspeção de controle das propriedades, ajuste e pausa de uma spring, com cópia do TypeScript. Entrada real no emulador Android; observações da View nativa não medem apresentação da GPU nem FPS de aparelho físico." />
</div>

## Bottom sheet, listas e SceneKit

[Bottom sheet](/pt-BR/guide/bottom-sheet) coordena arrasto, scroll e teclado; [reordenação de listas](/pt-BR/guide/reorder) move itens entre células recicladas com rolagem automática nativa. No iOS, [ambiente e shaders](/pt-BR/guide/scene-shaders) recebem intensidade e uniforms tipados pelo player nativo. O preview também oferece aparência clara, escura ou do sistema.

<div class="clips">
<Clip name="bottom-sheet-ios" caption="Arrasto, transferência para o scroll, crescimento do conteúdo e teclado. Entrada real via XCTest em simulador iOS 26." />
<Clip name="reorder-android" caption="Reordenação de 200 itens com rolagem automática e reciclagem de células. Toques reais do SO em emulador Android, na velocidade original." />
<Clip name="scene-shaders-ios" caption="Iluminação ambiente e parâmetros escalares/vetoriais do shader pelo player nativo SceneKit. Toques reais em simulador iOS; não é uma medição em aparelho físico." />
<Clip name="showcase-appearance-ios" caption="Preview Jolt com temas claro/escuro e transição circular. Gravação real do simulador iOS." />
</div>

## Springs ao vivo e gestos nativos

<div class="clips">
<Clip name="live-springs-ios" caption="Seguidores nativos com inversões e uma camada independente. Interação real no simulador iOS; os eventos de toque desta demo passam por JavaScript." />
<Clip name="live-springs-android" caption="A mesma cadeia de springs com inversões e redução de movimento no emulador Android. Não é uma medição de desempenho em aparelho físico." />
<Clip name="gesture-composition-ios" caption="Pan, pinch e rotação simultâneos, seguidos de toques simples e duplos. Entrada real do SO no simulador iOS." />
<Clip name="gesture-handoff-android" caption="Um arrasto expande o painel e rola seu conteúdo; o arrasto inverso retorna ao painel sem soltar o dedo. Emulador Android, ScrollView vertical do Core." />
</div>

## Dimensões e câmera

<div class="clips">
<Clip name="size-ios" caption="Width/height e auto reais, com reorganização do texto, interrupção e alvos de toque funcionais. Simulador iPhone 17, iOS 26; o app seleciona velocidade 0,25× no trecho de interrupção." />
<Clip name="scene-camera-ios" caption="Zoom em perspectiva SceneKit coordenado com pintura e iluminação, incluindo pausa e inversão. Gravação em tempo real no simulador iPhone 17, iOS 26." />
</div>

## Mais movimento

<div class="clips">
<Clip name="assistant-flow" caption="O assistente da demo no iOS. Cada movimento é uma chamada do Jolt." />
<Clip name="presets" caption="Presets, springs e stagger no playground." />
</div>
