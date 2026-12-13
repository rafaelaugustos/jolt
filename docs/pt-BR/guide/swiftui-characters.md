# SwiftUI: keyframes, interação e personagens

Disponível desde a **0.1.0-rc.13 (Beta)** para iOS 17+ e macOS 14+, sem NativeScript ou JavaScript. Instale o produto `JoltSwiftUI` pelo repositório de pacote [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift), na release atual. Consulte [instalação](./swiftui), [ciclo de vida](./swiftui-motion) e [interação/geometria](./swiftui-geometry) para os limites.

## Keyframes finitos

JoltTimeline.keyframes compila paradas normalizadas na timeline existente. O easing de cada parada controla o segmento seguinte. São 2–256 paradas estritamente crescentes por canal, com início em 0 e fim em 1; valores finitos até ±10¹². Aceita 1–128 canais distintos no mesmo relógio, 1–100 passagens, até 10.000 segmentos expandidos e 60.000 ms no total. iterations:2 com autoreverses:true executa ida e volta, invertendo também a curva, e termina no valor inicial. Veja [repetição contínua](./swiftui-motion#repeat-clock-border).

A validação termina antes de trocar o dono dos valores. Outro escritor interrompe a timeline; cancel/dispose é terminal. Pause congela o progresso, suspensão preserva pausa manual e reducedMotion liquida a última passagem sem manter o relógio ativo. Passe a preferência do host em reducedMotion; o relógio também observa a preferência do sistema. Na Web, animate usa x:[-100,100,0], times:[0,0.6,1], ease:["easeIn","easeOut"], duration:1800, repeat:1 e repeatType:"reverse". repeat conta passagens adicionais.

```swift
let scope = JoltScope()
let x = try scope.value(0)
let scene = try scope.retain(JoltTimeline.keyframes([
    .init(x, [try .init(-100, at: 0, ease: .easeIn),
              try .init(100, at: 0.6, ease: .easeOut),
              try .init(0, at: 1)])
], duration: 1800, iterations: 2, autoreverses: true))
scene.pause()
try scene.seek(to: 0.5) // Pauses; no side effects.
scene.play()
// Bind: Capsule().joltBind(.x, to: x)
```

## Gestos combinados

JoltGestureModel possui x/y, escala uniforme e rotação. joltGestures conecta a entrada real e preserva o ponto focal ao mudar escala/rotação, permitindo a transição entre contatos. Translação usa pontos Apple, rotação usa graus e escala é adimensional e positiva. Defina limites finitos de x/y e intervalo de escala em (0,100]. Limites podem impedir a preservação exata do ponto focal. Use um pai sem transformações; ancestrais transformados e perspectiva estão fora deste contrato inicial. No iOS, recognizers da janela filtram pelo retângulo da região de entrada e não detectam oclusão por overlays SwiftUI. Desabilite a região de gestos coberta enquanto apresentar conteúdo sobreposto.

No macOS, arraste/pinça/rotação reconhecidos têm prioridade sobre o gesto do controle envolvido; cliques normais continuam disponíveis. A entrada direta interrompe a acomodação na posição amostrada. Cancel mantém a transformação atual; settle anima um destino validado. Desabilitar, remover ou passar para background cancela contatos e suspende movimento. Pausa manual permanece após resume. O modificador oferece ações acessíveis de zoom, rotação e reset; os botões da demo são outra alternativa. Quando duas regiões se sobrepõem no Mac, o SwiftUI seleciona a view elegível onde o gesto começa. O filtro de região do UIKit se aplica ao iOS. A Web reutiliza `gestures(scope, …)`, settleTo e contatos de ponteiro, com controles acessíveis explícitos.

```swift
let gesture = try scope.retain(JoltGestureModel(
    bounds: .init(x: -100...100, y: -70...70), scale: 0.6...2
))
// card.joltGestures(gesture)
try gesture.settle(to: .init(), reducedMotion: false)
```

<Clip name="swiftui-key-gesture-ios" caption="Simulador iOS, SwiftUI nativo: keyframes, pausa/retomada, arraste/pinch/rotação por toque, reset e movimento reduzido. Não é aparelho físico." />

<Clip name="swiftui-key-gesture-macos" caption="macOS, SwiftUI nativo: keyframes, arraste com mouse e botões de zoom/rotação. O vídeo não valida trackpad físico." />

<Clip name="swiftui-gesture-trackpad-macos" :autoplay="false" caption="Janela nativa no macOS. Pinças fora do centro em um trackpad físico chegam a 0,60× e 2,00×. A rotação com dois dedos gira a seta. Um clique de mouse em um segundo trecho aciona o botão na posição transformada." />

## Reordenação de linhas realizadas

JoltReorderModel possui até 1.000 IDs string únicos e estáveis, com 1–128 caracteres. JoltReorderList realiza linhas verticais de altura fixa entre 24–500 pontos, com espaçamento de 0–100. Não há virtualização. Apenas a alça inicia arraste; o conteúdo continua rolável. A prévia não altera keys até soltar. onMove entrega key, índice final e beforeKey; persistir os dados é responsabilidade da aplicação. replace valida todos os IDs antes de cancelar a entrada. A rolagem de borda só mantém trabalho ativo durante o arraste e para ao atingir o limite.

Altura fixa continua sendo o padrão. Use `measuresRows: true` para [alturas medidas](./swiftui-geometry); a lista continua realizada.

Cada linha expõe posição e ações acessíveis de subir/descer, com texto [substituível](./accessibility-text#swiftui), assim como os nomes das ações de `joltGestures` e dos modificadores de drop; macOS também aceita setas quando há foco. Movimento reduzido remove a animação da prévia sem impedir a reordenação. Pausa, desabilitação, background, substituição de dados e descarte cancelam sem commit. A Web reutiliza `reorder(scope, …)`, linhas DOM realizadas, teclado e rolagem de borda; o suporte Web a tamanhos variáveis não implica virtualização SwiftUI.

```swift
let order = try scope.retain(JoltReorderModel(["one", "two", "three"]) { move in
    // Persist the controlled application order using move.key / move.beforeKey.
})
// JoltReorderList(order) { key in Text(key) }
order.move("one", to: 2)
```

## Zonas de drop

JoltDropZones registra 1–64 destinos com IDs únicos de 1–64 caracteres, prioridade finita e aceitação síncrona. Maior prioridade vence; empates seguem a declaração. O teste pelo centro inclui bordas; overlap exige área positiva. A geometria vem das views reais no espaço global compartilhado: é drop dentro do app, sem importação de arquivos ou drag do sistema. Rejeição retorna à origem por mola, imediatamente com movimento reduzido. request(id) permite ação acessível/botão sem exigir sobreposição; o destino precisa continuar montado.

A próxima interação, remoção do destino, pausa/background ou descarte destrói o efeito aceito. Callbacks podem cancelar ou substituir a operação sem que a limpeza antiga sobrescreva a nova. Coordenadas e dimensões têm limite de ±1.000.000 pontos, com dimensões positivas. Não aplique outra translação à origem enquanto o controlador a possui. A Web reutiliza `dropZones(scope, …)` e a política compartilhada de prioridade, aceitação e efeitos. Drop não fornece a rolagem de borda de reorder.

```swift
let zones = try scope.retain(JoltDropZones([
    .init("basket", label: "Basket"),
    .init("locked", label: "Locked shelf", priority: 10, accepts: { false })
], onDrop: { event in
    // Apply app data; return an optional owned effect.
    JoltEffect { /* cancel that effect */ }
}))
// source.joltDropSource(zones)
// basket.joltDropTarget("basket", in: zones)
try zones.request("basket")
zones.cancel()
```

<Clip name="swiftui-transfer-ios" caption="Simulador iOS, SwiftUI nativo: drops aceitos/rejeitados, retorno e limpeza de efeito, reordenação e rolagem de borda em 12 linhas realizadas." />

<Clip name="swiftui-transfer-macos" caption="macOS, SwiftUI nativo: drops com mouse, alternativas por botão, reordenação por alça e rolagem de borda. Sem virtualização." />

Desde a **0.1.0-rc.14** ([PR #488](https://github.com/rafaelaugustos/jolt/pull/488)). Para inserção ordenada, `joltDropHandle(zones)` coloca o arrasto em uma view dentro da view com `joltDropSource`, como uma alça; a origem continua se movendo. Enquanto uma alça está na tela, o arrasto da própria origem fica restrito às subviews, então o resto da origem mantém botões, gestos e rolagem, e as ações de acessibilidade "Move to …" e "Return to origin" passam da origem para a alça. `JoltDropTarget` aceita `padding: JoltDropPadding`, que amplia o frame informado por borda, em pontos (0 a 1.000; outros valores lançam erro antes de o alvo existir). Centro e overlap usam o frame ampliado, pelo mesmo teste de acerto do JoltCore que as fixtures geradas comparam com o `dropHits` em TypeScript.

```swift
let board = try scope.retain(JoltDropZones([
    .init("backlog", label: "Backlog", padding: try .init(bottom: 60)),
    .init("done", label: "Done", padding: try .init(bottom: 60)),
], onDrop: { event in
    // Mova os dados do card para event.id; depois deste callback, board.cancel() zera o offset.
    nil
}))
// card.joltDropSource(board), with grip.joltDropHandle(board) inside the card
// column.joltDropTarget("done", in: board)
```

A posição durante o movimento já é publicada: `offset`, `hovered` e `dragging` permitem à aplicação posicionar um espaço sem gesto próprio. O frame de layout da origem é medido fora do offset do arrasto; quando ele muda durante o arrasto, por exemplo porque um espaço se abre acima da origem, o offset é compensado e a origem continua sob o dedo ou o ponteiro. Uma view de origem substituída quando muda de container mantém as drop zones ativas: a view mais recente é dona do frame, e as drop zones só suspendem quando nenhuma view de origem está visível, habilitada e em cena ativa. O cancelamento zera o offset, e com movimento reduzido uma soltura rejeitada retorna na hora. Web e NativeScript usam o mesmo contrato com `drag.handle`, `onMove` e `padding` em [drop, cues e profundidade](./interaction-depth).

<Clip name="swiftui-character-handle-ios" caption="Simulador iOS, SwiftUI nativo: toques reais. O corpo do card mantém o botão, a alça arrasta, um espaço se abre acima do card enquanto ele segue sob o dedo, soltar abaixo de Done acerta o padding de 60 pt, o alvo bloqueado rejeita e o movimento reduzido retorna na hora. Não é gravação em aparelho físico." />

<Clip name="swiftui-character-handle-macos" caption="macOS, SwiftUI nativo: o mesmo quadro com alça, arrastos com mouse e o botão Send, capturado da janela nativa. Gestos físicos de trackpad não são validados por esta gravação." />

## Partículas finitas

JoltParticles usa Canvas opcional: 1–2.000 partículas vivas, 1–32 cores, vida de 1–60.000 ms e tamanho de 1–128 pontos. burst e emit finito substituem a emissão atual. A taxa máxima é 1.000/s; emissão mais vida dura até 60 s. População excessiva é rejeitada antes da substituição. Velocidade/variação: 0–10.000 pontos/s; gravidade: ±10.000 pontos/s²; giro: ±3.600 graus/s; variação do giro: 0–3.600. Formas: círculo, retângulo ou anel; origem: centro, topo ou base. A seed permite repetição dos testes, sem prometer a mesma sequência aleatória da Web.

Não há relógio antes da primeira emissão ou depois de conclusão/cancelamento/descarte. Pause congela a idade; resize afeta nascimentos novos e preserva a origem dos existentes. Frames atrasados descartam nascimentos já expirados. Movimento reduzido do sistema ou da view suprime partículas e termina a emissão ativa. O Canvas é decorativo, não intercepta entrada e fica oculto da acessibilidade: preserve a mensagem semântica de sucesso/erro. Para reutilizar um emissor emprestado, retorne JoltEffect { particles.cancel() } do evento da timeline. A timeline precisa durar o suficiente; sua conclusão também limpa efeitos. A Web reutiliza particles/confetti existentes, compartilha a equação balística e mantém limites e aleatoriedade próprios.

```swift
let particles = try scope.retain(JoltParticles(.confetti))
// JoltParticlesView(particles).frame(width: 320, height: 330)
try particles.burst(count: 100, seed: 7)
particles.pause()
particles.play()
particles.cancel()
```

## Personagens articulados

JoltRigDefinition valida 1–64 partes, pais sem ciclos, até 128 poses e 256 sockets. Dimensões fixas: (0,10.000] pontos; pivôs fracionários até ±10; canais x/y/scaleX/scaleY/rotate e limites opcionais de rotação. Translação/rotação ficam em ±1.000.000; escala em ±100, inclusive durante overshoot da mola. Poses fornecem destinos absolutos. A mistura pondera desvios do repouso, divide por max(1,pesoTotal) por canal e usa o caminho angular curto em juntas sem limite. Partes desconhecidas, ciclos, pesos não finitos e matrizes inválidas são rejeitados antes de alterar a animação.

JoltRigView desenha símbolos SwiftUI em um Canvas. Acessórios ficam no mesmo contêiner sem transformação; sockets percorrem toda a hierarquia. O rig possui canais e playback; as views dos acessórios são emprestadas. Pause mantém a pose, movimento reduzido liquida o destino e o scope descarta observações/relógio. Forneça um rótulo acessível significativo e controles semânticos separados. Não inclui hit test por parte, cinemática inversa, deformação de malha ou física. Na Web, rig2d usa a hierarquia DOM: acessórios precisam ser filhos diretos da parte do socket, diferentemente do contêiner irmão em SwiftUI.

```swift
let rig = try scope.retain(JoltRig(.init(
    parts: ["arm": .init(width: 95, height: 28, pivotX: 0, rotation: -90...30)],
    poses: ["rest": [:], "wave": ["arm": .init([.rotate: -65])]],
    sockets: ["hand": .init(part: "arm", x: 0.95, y: 0.5, relative: true)]
)))
try rig.pose("wave")
try rig.blend([.init("wave", weight: 0.5)])
// JoltRigView(rig, accessibilityLabel: "Companion") { name in ... }
// flower.joltRigSocket("hand", in: rig)
```

<Clip name="swiftui-character-ios" caption="Simulador iOS, SwiftUI nativo: poses ponderadas, flor no socket da mão, confete da timeline, cancelamento e movimento reduzido. Sem alegação de desempenho físico." />

<Clip name="swiftui-character-macos" caption="macOS, SwiftUI nativo: poses articuladas e o mesmo ciclo de vida de sockets/efeitos. Reprodução real capturada na janela nativa." />

## Web

Os consumidores empacotados React, Angular, Svelte e Solid usam as APIs Web existentes no scope do framework. As gravações mostram interação real de mouse/teclado, poses e partículas Canvas. Testes Chromium/Firefox/WebKit verificam comportamento e limpeza ao desmontar. Não são gravações NativeScript nem de touchscreen físico; comprovam comportamento, sem equivalência de pixels, tempos, memória ou CPU.

<Clip name="web-characters-react" caption="React · Chromium: keyframes, interação real com mouse/teclado, sockets e partículas coordenadas em um consumidor empacotado." />

<Clip name="web-characters-angular" caption="Angular · Chromium: keyframes, interação real com mouse/teclado, sockets e partículas coordenadas em um consumidor empacotado." />

<Clip name="web-characters-svelte" caption="Svelte · Chromium: keyframes, interação real com mouse/teclado, sockets e partículas coordenadas em um consumidor empacotado." />

<Clip name="web-characters-solid" caption="Solid · Chromium: keyframes, interação real com mouse/teclado, sockets e partículas coordenadas em um consumidor empacotado." />

## Mover uma linha entre duas listas

Crie um controlador com `JoltDropZones.listTransfer` para a chave de origem e o ID de destino. Informe as chaves das duas listas e os centros das linhas visíveis em pontos globais, na ordem do destino. Use `axis` e `reverse` para listas horizontais ou invertidas. A prévia apenas mostra a inserção. Em `commit`, remova a linha da origem e insira uma vez em `toIndex`. Um destino vazio aceita o índice zero. Mudanças de revisão, remoção do destino, chaves duplicadas, cancelamento ou descarte invalidam a proposta. `request` insere no fim sem arrastar. Na Web, use `listTransferOptions` com as listas controladas pelo aplicativo.

<Clip :autoplay="false" name="swiftui-controlled-transfer-ios" caption="iOS 27 · iPhone Simulator · SwiftUI — transferência, recusa e destino vazio." />

<Clip :autoplay="false" name="swiftui-controlled-transfer-macos" caption="macOS · SwiftUI — transferência, recusa e destino vazio." />
