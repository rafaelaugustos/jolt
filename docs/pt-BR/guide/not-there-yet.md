# Status da versão e limites {#ainda-nao}

Versão atual: 0.1.3. Ela [adiciona a gravação de movimento e as cenas dirigidas](./release-history#v0-1-3) para npm e SwiftUI e não muda nenhuma API existente.

## 0.1.0 {#stable-010}

O Jolt 0.1.0 inicia a série estável para Web e NativeScript. Os patches de 0.1.x preservam as APIs públicas e documentam as depreciações. Mudanças incompatíveis exigem uma nova versão menor e um guia de migração. SwiftUI, NitroUI e as entradas marcadas como Beta mantêm seus níveis de maturidade.

[Instalação](./install) · [Novidades da versão](./release-history#stable-010) · [Laboratório de desempenho Web](./performance-lab)

Todas as [entradas de sheet](./web-native-scrolling#entries) podem rodar no núcleo Web. Animações em grupo compartilham curvas iguais. A remoção do elemento libera a reprodução, a observação de geometria e os vínculos. O [compilador](./compile) reutiliza planos estáticos, aceita pedidos hápticos imediatos com animações elegíveis e pode indicar chamadas dinâmicas. Use [inspect](./web-interactions#inspect) para uma contagem pontual.

## Recursos disponíveis {#available-in-rc-1}

- [Playback Web finito](./web-runtime), [press](./web-press) e [lifecycle Vue DOM](./web-vue), com peers nativos/framework opcionais e importação segura em SSR.
- [Navegação compartilhada](./shared-navigation), [gestos compartilhados](./shared-gestures), [retorno à célula atual](./return-targets) e [galeria conectada](./gallery), nas combinações documentadas de Frame/ListView/imagens estáticas.
- [Composição nativa de gestos](./gestures): pan, pinch e rotação, além da transferência de gesto compatível com o Core ScrollView vertical. As [restrições de arraste](./drag) e o [zoom de fotos](./photo-zoom) têm seus próprios contratos de interação.
- [Composição de scroll](./scroll-header) com Core ListView e [linhas montadas no Core ScrollView](./scroll-header#retained-scrollview), além de [sensores de rotação/gravidade](./device-sensors) alimentando valores de movimento nativos.
- [Dimensões reais](./size), [mudanças de layout](./layout), [valores de movimento](./motion-values), [progresso observável](./playback) e [controles conjuntos de timeline](./sequences).
- [Propriedades nativas externas](./native-properties), incluindo [luzes/materiais do SceneKit](./scene-lighting), [FOV da câmera](./scene-camera) e [ambiente/parâmetros de shaders](./scene-shaders), pelo plugin nativo opcional.
- [Gravidade](./gravity), [física de círculos com vínculos](./physics-attachments), [desenho e transformação de vetores](./shapes), [desfoque animado](./blur) e [Liquid Glass](./glass), com o suporte e as alternativas por plataforma documentados.

## Limites atuais {#current-limits}

No Android, a navegação compartilhada pode exibir o destino antes da transição [#657](https://github.com/rafaelaugustos/jolt/issues/657) ou remover a cobertura cedo demais ao voltar pelo gesto preditivo [#658](https://github.com/rafaelaugustos/jolt/issues/658). A gravação dos indicadores sob carga usou um emulador. A medição física continua pendente na [#679](https://github.com/rafaelaugustos/jolt/issues/679).

- Confira o [suporte aos frameworks](./frameworks) e os limites de cada adaptador para capturas, espaços de coordenadas e acesso ao hardware. As alternativas disponíveis no navegador dependem do dispositivo.
- `animateSize()` suporta StackLayout/GridLayout e filhos diretos de FlexboxLayout row/column sem wrap, inclusive dentro de ScrollView. O filho animado no eixo principal exige `flexGrow=0` e `flexShrink=0`; a alocação do pai e o stretch transversal continuam determinantes. Medição/layout executa JavaScript por frame. Células recicladas e elementos compartilhados permanecem fora.
- `drag()` não oferece composição genérica de gestos com vários dedos. Use [`gestures()`](./gestures) para pan/pinch/rotação, ou [zoom de fotos](./photo-zoom) para seu controlador específico de pinch, pan e fechamento. Os [adaptadores de transferência de scroll](./collections-scroll#handoff) suportam Core ScrollView nos dois eixos, Core ListView vertical e CollectionView linear; outros contêineres exigem adaptadores e validação próprios.
- Adaptadores de propriedades externas exigem `@rafaelaugusto/jolt-native`. Os adaptadores incluídos de câmera, luzes e materiais do SceneKit são exclusivos do iOS; não há adaptador incluído de renderização 3D para Android. As unidades das câmeras de MapKit e MapLibre são distintas.
- O FOV da câmera SceneKit suporta projeção em perspectiva automática no iOS. Escala ortográfica, matrizes de projeção personalizadas e controles arbitrários de lente ficam fora desse adaptador.
- `seekableTimeline()` permite seek em cenas declarativas finitas de views/valores numéricos. Callbacks, haptics, followers contínuos e efeitos arbitrários de execução única ficam fora; timelines imperativas mantêm seus controles de participantes.
- A reprodução nativa tem [formas de execução](./how-it-works) específicas por API. Escritas de propriedades nativas não isolam um renderizador do JavaScript na thread principal. Layout, assinaturas opcionais, entrada e ciclo de vida mantêm seus custos documentados em JavaScript.

## Validação em dispositivos {#da-rc-a-0-1-0}

As issues de [galeria](https://github.com/rafaelaugustos/jolt/issues/117) e [rolagem](https://github.com/rafaelaugustos/jolt/issues/116) registram a cobertura por aparelho. A validação inclui VoiceOver no iPhone e TalkBack no emulador Android. O desempenho pode variar em outros aparelhos.

- **Galeria ([#117](https://github.com/rafaelaugustos/jolt/issues/117)):** zoom/retorno interrompido, alvos reciclados ou excluídos, rotação, acessibilidade e navegação repetida sem overlays retidos.
- **Composição de scroll ([#116](https://github.com/rafaelaugustos/jolt/issues/116)):** reversão/inércia, mudanças tardias de layout, preservação de âncora e limpeza com o adaptador suportado de Core ListView.

O aceite físico inicial de rotação/gravidade está documentado na [#114](https://github.com/rafaelaugustos/jolt/issues/114) e no [relatório de sensores](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md). Aceleração, aceleração linear, giroscópio e campo magnético estão na RC.11; [o aceite em simulador/emulador](./device-sensors#vector-sources) não comprova precisão nem custo em aparelhos físicos.

Em 20 de novembro de 2026, o mantenedor aceitou evidências emuladas para #385, #415 e #494. VoiceOver real no simulador iOS 27 e TalkBack real no emulador Android API 36 passaram na navegação de saídas e no foco por chave de Core ListView/CollectionView (#498/#499). A correção de foco nativo está incluída na RC.17; os artefatos RC.16 publicados permanecem inalterados. O aceite de ponteiros físicos (#492) continua separado. Mudanças/reordenação de CollectionView suportam uma coluna vertical; seções, grids e movimentos entre listas permanecem fora dos adaptadores, e a virtualização Web pertence ao app. Esses testes não comprovam precisão, tempo por frame ou menor CPU/PSS em aparelhos físicos. [Relatório](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

A #385 usa o aceite emulado aprovado pelo mantenedor: o Chrome 157 recebe eventos de movimento confiáveis dos sensores virtuais do Android API 36, com unidades, permissão, pausa/retomada, background/foreground e descarte verificados. Esse caminho é distinto do replay sintético no DOM. Precisão, frequência e entrega em hardware físico continuam sem validação.

O aceite com ponteiros físicos e o modo silencioso do iPhone continuam pendentes. A #415 agora usa medições emuladas aprovadas de overhead do inspector; o celular antigo permanece como evidência histórica de compatibilidade. Latência/PSS (#405, #406) continuam como débito técnico. Os resultados não comprovam superioridade de desempenho nem reprodução durante bloqueios do JavaScript.

A [auditoria de bindings/camadas](./motion-values#binding-measurements) inclui preparação/reprodução em iPhone e Android físicos, início da resposta a entradas automáticas e retenção em montagens/desmontagens repetidas. Os custos altos das janelas de composição, as falhas dos contadores aproximados de alocação e a falta de telemetria térmica no Android continuam explícitos nas evidências. Os resultados orientam os cenários medidos; não garantem capacidade universal nem frames apresentados. Desde a RC.4, as composições em janela tocam em compositores nativos sem submissões de boundary; o custo restante é o início síncrono de lotes grandes de keyframes, medido na mesma auditoria.

## Atualização da RC.30 {#after-0-1-0}

Mantenha os imports da RC.30. Fixe a mesma versão nos pacotes npm, recompile os apps nativos e use a versão correspondente do pacote Swift. O pacote npm deixa de incluir mapas de código e fontes TypeScript da Web e do compilador. As declarações públicas e as fontes do NativeScript continuam incluídas. Para depurar as fontes, compile a tag correspondente com os mapas ativados.

O [projeto comparativo](https://github.com/rafaelaugustos/jolt/issues/65) é separado da entrega do escopo atualmente suportado. As [issues de funcionalidades mais amplas](https://github.com/rafaelaugustos/jolt/issues) não expandem as combinações suportadas pela versão estável nem alteram as alternativas por plataforma e os custos de JavaScript documentados.
