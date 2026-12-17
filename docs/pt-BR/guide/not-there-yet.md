# Status da versão e limites {#ainda-nao}

## 0.1.0 {#stable-010}

[Laboratório de desempenho Web](./performance-lab) · [0.1.0](./release-history#stable-010)

Todas as [entradas de sheet](./web-native-scrolling#entries) podem rodar no núcleo Web. Animações em grupo compartilham curvas iguais. A remoção do elemento libera a reprodução, a observação de geometria e os vínculos. O [compilador](./compile) reutiliza planos estáticos, aceita pedidos hápticos imediatos com animações elegíveis e pode indicar chamadas dinâmicas. Use [inspect](./web-interactions#inspect) para uma contagem pontual.

[RC.24 — Movimento compilado e scroll nativo](./release-history#rc-24). Plugins de build compilam movimento estático da Web para CSS e presets nativos para tabelas de curva. Sheets, carrosséis e linhas com swipe na Web podem se mover no scroll do navegador com a thread principal bloqueada, e grafos de interação executam drags e sheets sem JavaScript a cada quadro.

**RC.23** · Uma chamada de `animate()` na Web ocupa 9,8 KB gzip e uma chamada nativa, 18,5 KB no iOS. Os recursos Web viram funções em entradas próprias, e camadas, caminhos, hápticos e decorações no NativeScript precisam de `fullEngine()`. Um stagger de 200 linhas começa em 40 ms num iPhone 17 Pro. [RC.23](./release-history#rc-23)

Um único arrasto leva a primeira de 1.000 linhas até a última posição em uma lista lazy do SwiftUI ou em uma lista virtualizada na Web. Gradientes Web podem girar continuamente; linhas em saída preservam controles estáticos, SVG embutido e texto gerado. AppKit e Windows XAML pausam a repetição quando a view sai da janela. [RC.22](./release-history#rc-22)

No AppKit e no Windows, os controles podem entrar em sequência, acompanhar mudanças de layout e responder à rolagem ou ao ponteiro. As duas plataformas aceitam repetições contínuas. [RC.21](./release-history#rc-21)

A RC.20 informa aos callbacks do bottom sheet o que moveu ou fechou o sheet, no NativeScript, na Web e no SwiftUI, e permite que `onBack` mantenha o sheet aberto no Android. O `viewportEnter()` da Web escalona os alvos que chegam juntos, como o NativeScript. Nos owners de AppKit e Windows, uma animação iniciada no mesmo turno de uma mudança sem reprodução parte do valor posto. [RC.20](./release-history#rc-20)

A RC.19 leva a revelação circular ao Android, uma prévia do gesto de voltar ao bottom sheet, repetições sem fim ao runtime Web e springs aos owners de AppKit e Windows. O entry NativeScript ganha `haptic()` chamável, `viewportEnter` e handles de efeito que pausam. Shimmer e loaders agora desenham no Android, e os owners de desktop escalam e giram pelo centro. [RC.19](./release-history#rc-19)

A RC.18.4 corrige um salto no WebKit ao começar a arrastar um cartão em movimento. O arraste parte do ponto que o ponteiro pressionou, mesmo com a coluna ainda em movimento. [RC.18.4](./release-history#rc-18-4)

A RC.18.3 faz o bottom sheet da Web concluir o encaixe após um toque sem arraste e permite arrastar cartões de uma coluna em movimento. A publicação passa a exigir que o catálogo de uma revisão fixa do Mavis teste os dois pacotes candidatos. [RC.18.3](./release-history#rc-18-3)

A RC.18.2 reúne retenção de desenhos no KeepAlive e correções de layout, gestos e replay de sensores. O `drawBatch` Web aceita `unload: 'pause'`; a recarga nativa preserva a pausa e redesenha os renderizadores Android. O layout com `size: false` mantém topo e borda inicial em LTR/RTL. Arrastes Web interrompidos por block voltam ao repouso imediatamente, e `dragFromPress` permite deslizar cartões interativos sem clicar. O `replaySensor` nativo ganha o handle da Web, incluindo relógio manual, parada apenas do replay e origem das amostras retidas. [RC.18.2](./release-history#rc-18-2)

A RC.18.1 corrige o descarte síncrono do `zoomable` Web em `onSettled`, incluindo reset imediato e movimento reduzido com backdrop/chrome conectados. O visualizador pode fechar diretamente no callback e reabrir com um novo controlador. [RC.18.1](./release-history#rc-18-1)

A RC.18 traz animações finitas em AppKit e Windows, layouts de coleções medidos, transferências controladas e rolagem na borda da lista de destino. No iPad, o editor acompanha o teclado acoplado e volta à base quando ele flutua. No Android, o cabeçalho preserva a posição do cartão mesmo quando a inserção acontece logo após uma rolagem por código. [RC.18](./release-history#rc-18)

Em 20 de novembro de 2026, o mantenedor aceitou evidências emuladas para #385, #415 e #494. VoiceOver real no simulador iOS 27 e TalkBack real no emulador Android API 36 passaram na navegação de saídas e no foco por chave de Core ListView/CollectionView (#498/#499). A correção de foco nativo está incluída na RC.17; os artefatos RC.16 publicados permanecem inalterados. O aceite de ponteiros físicos (#492) continua separado. Mudanças/reordenação de CollectionView suportam uma coluna vertical; seções, grids e movimentos entre listas permanecem fora dos adaptadores, e a virtualização Web pertence ao app. Esses testes não comprovam precisão, tempo por frame ou menor CPU/PSS em aparelhos físicos. [Relatório](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

A RC.14 adiciona [alças de arrasto, posição durante o movimento, alvos com padding e reancoragem](./interaction-depth) na Web, no NativeScript e no SwiftUI, e leva ao SwiftUI [rotação 3D e sombras](./swiftui-motion), [shimmer, loaders, reveal, gradientes e blur](./swiftui-advanced), [entrada de texto e números rolantes](./swiftui-text) e [atividade por janela no macOS](./swiftui), pelo PR #488. O PR #491 corrige um set imediato que substitui um path no Android (#479) e fecha as lacunas de [ponteiro](./portable-foundations) e de grupos SwiftUI das #412/#413. O SwiftUI continua experimental. Instale os pacotes npm na mesma versão e recompile apps NativeScript; o Swift Package Manager instala pelo [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift). Os guias nos quatro idiomas incluem gravações nativas e Web revisadas. Acessórios de ponteiro físicos continuam sem verificação (#492): a evidência de ponteiro usa simulador, emulador e entrada injetada.

A RC.13 adiciona [SwiftUI independente para iOS 17+/macOS 14+](./swiftui), [adaptadores Web React/Angular/Svelte/Solid](./web-frameworks), [inspeção e replay portáteis](./portable-tools) e [painéis, reorder medido e curvas Bézier tipadas](./swiftui-geometry), pelo PR #436 (39 tasks). O SwiftUI continua experimental. Instale os pacotes npm na mesma versão e recompile apps NativeScript; use a tag `v0.1.0-rc.13` no Swift Package Manager. Os guias nos quatro idiomas incluem gravações nativas e Web revisadas. Sensores físicos, custo do inspector e comparações gerais de desempenho continuam separados.

A RC.12.1 adiciona [recursos Web retidos e ownership de shapes no Vue, coordenação de comportamentos, texto com gradiente, rigs 2D, helpers compartilhados e observação da preferência efetiva de movimento reduzido](./portable-composition). Os adaptadores de vetores do navegador compartilham aquisição e unidades compatíveis com o nativo; o campo magnético informa indisponibilidade explicitamente. Instale os pacotes na mesma versão e recompile os apps nativos.

A #385 usa o aceite emulado aprovado pelo mantenedor: o Chrome 157 recebe eventos de movimento confiáveis dos sensores virtuais do Android API 36, com unidades, permissão, pausa/retomada, background/foreground e descarte verificados. Esse caminho é distinto do replay sintético no DOM. Precisão, frequência e entrega em hardware físico continuam sem validação.

A RC.12 adiciona [presença do ponteiro, propriedades coordenadas, atividade do renderer e desenho com limites](./portable-foundations), além de [drop targets, áudio/cues opcionais, inspeção/replay e paths, rotação 3D e sombras na Web](./interaction-depth). Recompile os apps nativos com pacotes na mesma versão.

O aceite com ponteiros físicos e o modo silencioso do iPhone continuam pendentes. A #415 agora usa medições emuladas aprovadas de overhead do inspector; o celular antigo permanece como evidência histórica de compatibilidade. Latência/PSS (#405, #406) continuam como débito técnico. Os resultados não comprovam superioridade de desempenho nem reprodução durante bloqueios do JavaScript.

**Versão atual: 0.1.0.** Inclui [adapters para frameworks nativos](./frameworks), [fontes adicionais de sensores](./device-sensors#vector-sources), [correções de teclado mobile](./mobile-web), [scroll Web relativo ao elemento](./web-support#element-range), [entradas de shaders e vídeo local no iOS](./image-effects) e [melhorias de playback Android](./android-performance). [Instale os pacotes na mesma versão](./install) e recompile os apps nativos.

**Novidades da RC.10:** [gradientes, loading e texto Web](./web-effects), [partículas, blur, formas e efeitos de imagem](./web-surfaces), [teclado, sheets, navegação, física e ícones](./web-platforms), [gravidade, haptics, sensores, glass e retorno à miniatura por chave](./web-parity), além de [headers no Core ScrollView nativo](./scroll-header#retained-scrollview) e [reordenação de linhas montadas](./reorder#retained-rows). Recompile apps nativos. A adoção no Mavis permanece separada.

**Novidades da RC.9:** [gestos Web, zoom, scroll/refresh coordenado e reorder](./web-gestures), além de [canais nativos de pintura retida e composição de bindings](./live-springs#extended-live-paint). Recompile apps nativos após atualizar.

**Novidades da RC.8:** [orquestração Web e desenho SVG](./web-orchestration), [montagem Vue/Nuxt, identidade dos itens e scroll horizontal](./web-collections) e [retomada da substituição nativa pausada](./motion-controllers#paused-replacement).

**Também na RC.7:** [escopos, ponteiro/viewport e configuração contínua no Vue](./web-lifecycle), além de [geometria de overlays, elementos compartilhados, receitas e diagnóstico](./web-interactions). A adoção no Mavis permanece separada.

**Desde a RC.7:** [cores, bordas, pintura contínua, tamanho real, FLIP e cenas com seek](./web-visual) ampliam este runtime. A paridade completa segue na [#236](https://github.com/rafaelaugustos/jolt/issues/236).

O Jolt 0.1.0 inicia a série estável para Web e NativeScript. Os patches de 0.1.x preservam as APIs públicas e documentam as depreciações. Mudanças incompatíveis exigem uma nova versão menor e um guia de migração. SwiftUI, NitroUI e as entradas marcadas como Beta mantêm seus níveis de maturidade.

A RC.6 inclui [movimento contínuo na Web](./web-dynamic), com valores, followers e drag/snap, além de [mapeamentos numéricos, atualização de geometria e scroll vertical](./web-support).

A RC.6 também adiciona [bindings nativos de cor/raio](./live-springs), [cenas com seek](./sequences), [tamanho em Flexbox compatível](./size) e [molas entre corpos](./physics-attachments). Recompile apps nativos após atualizar.

A RC.5 adiciona [playback Web](./web-runtime), [press composto](./web-press) e o [adapter Vue DOM](./web-vue), corrige retomada após background e remoção de layers no Android e entrega [pull-to-refresh nativo](./scroll-header#pull-to-refresh) e correções de foco dos leitores no scroll/galeria. O Mavis concluiu a migração inicial de press/reveal e a prova de animação compartilhada da aplicação; a adoção dos recursos da RC.6 segue nas [issues de integração](https://github.com/getcortexlabs/mavis-ui/issues/137).

A RC.4 compõe as janelas de camadas em nós nativos, retoma shapes, gradientes e blur do Android do tempo em que estavam pausados, posiciona o bottom sheet pelos insets de safe area do host e oferece só as ações do handle que um stop pode executar. A RC.3 adicionou `interactiveModal()` no iOS, keyframes numéricos do Android em uma única chamada nativa, formas criadas antes de a view carregar e refs de componente como alvos.

A [auditoria de bindings/camadas](./motion-values#binding-measurements) inclui preparação/reprodução em iPhone e Android físicos, início da resposta a entradas automáticas e retenção em montagens/desmontagens repetidas. Os custos altos das janelas de composição, as falhas dos contadores aproximados de alocação e a falta de telemetria térmica no Android continuam explícitos nas evidências. Os resultados orientam os cenários medidos; não garantem capacidade universal nem frames apresentados. Desde a RC.4, as composições em janela tocam em compositores nativos sem submissões de boundary; o custo restante é o início síncrono de lotes grandes de keyframes, medido na mesma auditoria.

## Disponível na RC.11 {#available-in-rc-1}

- [Playback Web finito](./web-runtime), [press](./web-press) e [lifecycle Vue DOM](./web-vue), com peers nativos/framework opcionais e importação segura em SSR.
- [Navegação compartilhada](./shared-navigation), [gestos compartilhados](./shared-gestures), [retorno à célula atual](./return-targets) e [galeria conectada](./gallery), nas combinações documentadas de Frame/ListView/imagens estáticas.
- [Composição nativa de gestos](./gestures): pan, pinch e rotação, além da transferência de gesto compatível com o Core ScrollView vertical. As [restrições de arraste](./drag) e o [zoom de fotos](./photo-zoom) têm seus próprios contratos de interação.
- [Composição de scroll](./scroll-header) com Core ListView e [linhas montadas no Core ScrollView](./scroll-header#retained-scrollview), além de [sensores de rotação/gravidade](./device-sensors) alimentando valores de movimento nativos.
- [Dimensões reais](./size), [mudanças de layout](./layout), [valores de movimento](./motion-values), [progresso observável](./playback) e [controles conjuntos de timeline](./sequences).
- [Propriedades nativas externas](./native-properties), incluindo [luzes/materiais do SceneKit](./scene-lighting), [FOV da câmera](./scene-camera) e [ambiente/parâmetros de shaders](./scene-shaders), pelo plugin nativo opcional.
- [Gravidade](./gravity), [física de círculos com vínculos](./physics-attachments), [desenho e transformação de vetores](./shapes), [desfoque animado](./blur) e [Liquid Glass](./glass), com o suporte e as alternativas por plataforma documentados.

## Limites atuais {#current-limits}

- Conteúdo de snapshots, coordenadas, disponibilidade de hardware e alternativas por navegador mantêm limites explícitos. Os [adapters para frameworks nativos](./frameworks) estão na RC.11; referências portáteis estáveis continuam em outra frente.
- `animateSize()` suporta StackLayout/GridLayout e filhos diretos de FlexboxLayout row/column sem wrap, inclusive dentro de ScrollView. O filho animado no eixo principal exige `flexGrow=0` e `flexShrink=0`; a alocação do pai e o stretch transversal continuam determinantes. Medição/layout executa JavaScript por frame. Células recicladas e elementos compartilhados permanecem fora.
- `drag()` não oferece composição genérica de gestos com vários dedos. Use [`gestures()`](./gestures) para pan/pinch/rotação, ou [zoom de fotos](./photo-zoom) para seu controlador específico de pinch, pan e fechamento. Os [adaptadores de transferência de scroll](./collections-scroll#handoff) suportam Core ScrollView nos dois eixos, Core ListView vertical e CollectionView linear; outros contêineres exigem adaptadores e validação próprios.
- Adaptadores de propriedades externas exigem `@rafaelaugusto/jolt-native`. Os adaptadores incluídos de câmera, luzes e materiais do SceneKit são exclusivos do iOS; não há adaptador incluído de renderização 3D para Android. As unidades das câmeras de MapKit e MapLibre são distintas.
- O FOV da câmera SceneKit suporta projeção em perspectiva automática no iOS. Escala ortográfica, matrizes de projeção personalizadas e controles arbitrários de lente ficam fora desse adaptador.
- `seekableTimeline()` permite seek em cenas declarativas finitas de views/valores numéricos. Callbacks, haptics, followers contínuos e efeitos arbitrários de execução única ficam fora; timelines imperativas mantêm seus controles de participantes.
- A reprodução nativa tem [formas de execução](./how-it-works) específicas por API. Escritas de propriedades nativas não isolam um renderizador do JavaScript na thread principal. Layout, assinaturas opcionais, entrada e ciclo de vida mantêm seus custos documentados em JavaScript.

## Versões estáveis {#da-rc-a-0-1-0}

As issues de [galeria](https://github.com/rafaelaugustos/jolt/issues/117) e [rolagem](https://github.com/rafaelaugustos/jolt/issues/116) registram a cobertura por aparelho. A validação inclui VoiceOver no iPhone e TalkBack no emulador Android. O desempenho pode variar em outros aparelhos.

- **Galeria ([#117](https://github.com/rafaelaugustos/jolt/issues/117)):** zoom/retorno interrompido, alvos reciclados ou excluídos, rotação, acessibilidade e navegação repetida sem overlays retidos.
- **Composição de scroll ([#116](https://github.com/rafaelaugustos/jolt/issues/116)):** reversão/inércia, mudanças tardias de layout, preservação de âncora e limpeza com o adaptador suportado de Core ListView.

O aceite físico inicial de rotação/gravidade está documentado na [#114](https://github.com/rafaelaugustos/jolt/issues/114) e no [relatório de sensores](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md). Aceleração, aceleração linear, giroscópio e campo magnético estão na RC.11; [o aceite em simulador/emulador](./device-sensors#vector-sources) não comprova precisão nem custo em aparelhos físicos.

No Android, a navegação compartilhada pode exibir o destino antes da transição [#657](https://github.com/rafaelaugustos/jolt/issues/657) ou remover a cobertura cedo demais ao voltar pelo gesto preditivo [#658](https://github.com/rafaelaugustos/jolt/issues/658). A gravação dos indicadores sob carga usou um emulador. A medição física continua pendente na [#679](https://github.com/rafaelaugustos/jolt/issues/679).

## Depois da 0.1.0 {#after-0-1-0}

Mantenha os imports da RC.30. Fixe a mesma versão nos pacotes npm, recompile os apps nativos e use a versão correspondente do pacote Swift. O pacote npm deixa de incluir mapas de código e fontes TypeScript da Web e do compilador. As declarações públicas e as fontes do NativeScript continuam incluídas. Para depurar as fontes, compile a tag correspondente com os mapas ativados.

O [projeto comparativo](https://github.com/rafaelaugustos/jolt/issues/65) é separado da entrega do escopo atualmente suportado. As [issues de funcionalidades mais amplas](https://github.com/rafaelaugustos/jolt/issues) não expandem as combinações suportadas pela versão estável nem alteram as alternativas por plataforma e os custos de JavaScript documentados.
