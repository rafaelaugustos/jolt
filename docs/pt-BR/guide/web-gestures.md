# Gestos, zoom e scroll na Web

Disponível na **0.1.0-rc.16**. Consulte [contratos de movimento](./motion-contracts) para gestos/velocidade e adições SwiftUI, e [coleções e scroll](./collections-scroll) para transferência contínua, CollectionView e reordenação horizontal/RTL.

Recursos disponíveis desde a **0.1.0-rc.9**, acompanhados nas #340–#345. Os seis recursos pertencem ao mesmo runtime do documento e aos seus escopos. O grafo de imports Web não depende de NativeScript nem de frameworks. As implementações nativas continuam disponíveis; as gravações nativas abaixo são referências, não demonstrações desta implementação Web.

Crie o runtime após a montagem. Coordenadas usam pixels CSS, rotação usa graus e velocidades usam unidades por segundo. Mantenha a superfície de entrada sem transforms e anime um filho; a fronteira de coordenadas renderizadas/top-layer existente continua válida. A aplicação cuida de marcação, semântica, dados e navegação.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { motionValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
const scope = motion.scope()
const x = motionValue(scope, 0)
```

## Arraste com inércia e valores {#drag}

Use `release: "decay"` para o solver nativo de arraste: fricção, snap projetado e recuperação nas bordas. `rubberband` oferece resistência fora dos limites. O padrão existente continua retornando por spring à posição inicial ou aos pontos de snap. Informe `value` com um eixo para controlar um motion value emprestado; sem ele, o elemento de entrada se move. `dragging`, `settling`, `position`, `animation`, `paused` e `disposed` expõem o ciclo de vida. Há callbacks de início, movimento, soltura, cancelamento e repouso. Cancelar congela o movimento controlado; dispose preserva o valor emprestado. A soltura finita de elementos usa WAAPI.

```ts
const dragging = drag(scope, handle, {
  axis: 'x',
  value: x,
  release: 'decay',
  bounds: { left: -200, right: 200 },
  rubberband: true,
  friction: 0.998,
  snap: [-200, 0, 200],
  onRelease: ({ animation }) => animation.finished.then(onFinished),
})
dragging.pause()
dragging.play()
dragging.cancel()
```

<Clip name="web-gestures-drag-chromium" :width="760" caption="Chromium no macOS, arraste e soltura reais por mouse: inércia limitada, inversão e motion value emprestado. Velocidade original; gravação Web." />

`predict: true` desenha o elemento na posição prevista pelo navegador, a última entrada de `getPredictedEvents()`, enquanto o ponteiro se move. `onMove`, a velocidade de soltura, o snap e a soltura usam o ponteiro real, como no [arraste nativo](./drag#prediction). O Chromium retornou previsões para o mouse nos nossos testes. As versões de Firefox e WebKit que acompanham o Playwright 1.64 têm o método, mas não retornaram eventos previstos, então o elemento segue o ponteiro real nelas; um navegador sem o método se comporta da mesma forma. A previsão vem desligada por padrão.

<Clip name="web-gestures-predict-chromium" :width="760" caption="Chromium no macOS, mouse real via Playwright: o mesmo círculo e zigue-zague com a previsão desligada e depois ligada. O anel é o ponteiro real. Velocidade original; gravação Web." />

<Clip name="drag-ios" caption="Referência no simulador iOS: demo nativa existente de drag com limites, rubberband e snap, com input real. Playback nativo preservado." />

### Um eixo com mola no núcleo Web

**Disponível desde a 0.1.0-rc.29.** Para arrastar um valor numérico existente e voltar ou encaixar com mola, importe só o recurso de arrasto de valor. Ele usa a mesma amostragem, admissão, previsão e cancelamento do arrasto de valor de `/web/gestures`. O motor completo fica fora do pacote inicial. Se outro recurso o carregar, o gesto e o valor continuam ativos.

```ts
import { dragValue } from '@rafaelaugusto/jolt/web/value-drag'
import { bind } from '@rafaelaugusto/jolt/web/values'

bind(scope, card, { x })
const input = dragValue(scope, card, { axis: 'x', value: x, snap: [0, 160] })
```

<Clip name="value-drag-web" :width="568" caption="Chromium no macOS. O arrasto automatizado com mouse encaixa o bloco nos dois lados. O teclado o leva à direita e de volta ao centro. A gravação usa pixels CSS e não ativa a previsão de toque." />

O elemento recebe os eventos de ponteiro. Vincule o valor para deslocá-lo em pixels CSS. A velocidade de soltura usa pixels por segundo. Ofereça um botão ou uma ação de teclado equivalente. A mola respeita a preferência por movimento reduzido. Use `input.cancel()` para interromper o contato, `input.dispose()` para remover a entrada ou descarte o escopo inteiro. O valor continua pertencendo ao chamador. Para inércia, dois eixos ou translação automática, use `drag` de `/web/gestures`.

## Composição de contatos {#contacts}

No núcleo Web, importe apenas `gestures` de `@rafaelaugusto/jolt/web/gestures`. O controlador mantém os contatos e as relações quando um recurso como o arrasto ativa o motor completo. Mantenha fixa a área de entrada e mova o filho centralizado. Ofereça zoom por botões ou teclado.

Pan, pinch e rotação reconhecem juntos. Adicionar ou remover um contato refaz a referência sem saltar o centroide. Os valores podem ser observados sem renders do framework; `settleTo`, `jumpTo`, `updateBounds`, pause/play/cancel/dispose controlam a interação. Pan aceita eixo, threshold, failOffset e limites, inclusive uma função da posição atual. O toque simples espera quando existe toque duplo. O ponto focal usa coordenadas CSS da viewport. Só há frames enquanto existe input ou movimento ativo.

```ts
const gesture = gestures(scope, inputSurface, {
  pan: true,
  pinch: { min: 0.5, max: 4 },
  rotate: true,
  onTap: select,
  onDoubleTap: reset,
})
bind(scope, card, {
  x: gesture.x,
  y: gesture.y,
  scale: gesture.scale,
  rotate: gesture.rotate,
})
gesture.settleTo({ x: 0, y: 0, scale: 1, rotate: 0 })
```

O zoom pela roda vem desligado e exige pinça. `wheel: true` aceita deslocamentos verticais sobre a área. `wheel: 'ctrl'` aceita apenas Ctrl+roda, inclusive a pinça do trackpad quando o navegador a envia assim. Só um evento cancelável que altera a escala é consumido. Fora da área, sobre controles excluídos ou no limite da escala, a rolagem fica com o navegador. O cursor serve de âncora nos eixos de deslocamento ativos. A sequência termina após 120 ms sem eventos e informa zero contatos físicos. Uma linha vale 16 pixels CSS e uma página equivale à altura da área.

`pan.resistance` varia de 0 (limite rígido) a 1 e suaviza o excesso antes de a mola voltar ao limite. Use sem transferência para a rolagem interna. A velocidade de soltura é dada em pixels CSS por segundo. Um novo contato interrompe o retorno. Com movimento reduzido, o ajuste é imediato. Redimensionar, desativar ou cancelar encerra o gesto. Descarte o escopo para remover ouvintes e temporizadores.

```ts
import { gestures } from '@rafaelaugusto/jolt/web/gestures'

const crop = gestures(scope, viewport, {
  pan: {
    resistance: 0.45,
    bounds: ({ scale }) => {
      const dx = (viewport.clientWidth * (scale - 1)) / 2
      const dy = (viewport.clientHeight * (scale - 1)) / 2
      return { left: -dx, right: dx, top: -dy, bottom: dy }
    },
  },
  pinch: { min: 1, max: 4 },
  wheel: 'ctrl',
})
```

<Clip name="web-core-gestures" :width="840" caption="Chromium no macOS com entrada automatizada. Uma hora inválida faz o campo tremer e solicita vibração. Em seguida aparecem pinça com dois contatos, arrasto com resistência, zoom pela roda e correção da hora. A gravação em desktop não comprova vibração física." />

<Clip name="web-gestures-gesture-chromium" :width="760" caption="Chromium no macOS: pinch/rotação com dois contatos confiáveis via CDP, continuação com um contato, pan e toque duplo. Automação de input do navegador, não hardware touch físico." />

<Clip name="gesture-composition-ios" caption="Referência no simulador iOS: composição nativa de contatos e toques. Não é medição de desempenho em aparelho físico." />

## Painel e scroll aninhado {#scroll}

Declare um pan de eixo único com limites e seu descendente de scroll. O movimento para cima expande o painel antes de rolar; o sentido contrário esvazia o scroll dos descendentes elegíveis antes de recolher. Cada delta é consumido uma vez, inclusive na inversão de direção. A soltura reutiliza o solver de decay. O eixo horizontal considera os offsets RTL do navegador. Roda, teclado e foco continuam usando o scroll do browser. O eixo de toque coordenado pertence ao Jolt: Pointer Events resolve touch-action antes do contato; trocar CSS durante o gesto não devolve o pan ao navegador. Campos dentro da região preservam suas interações.

```ts
const gesture = gestures(scope, inputSurface, {
  pan: { axis: 'y', bounds: { top: 0, bottom: 240 } },
  initial: { y: 240 },
  scroll: { element: content },
})
bind(scope, panel, { y: gesture.y })
```

<Clip name="web-gestures-scroll-chromium" :width="760" caption="Chromium no macOS: um contato mantido expande o painel, rola o conteúdo e inverte sem soltar; depois, scroll pela roda do browser." />

<Clip name="gesture-handoff-ios" caption="Referência no simulador iOS: passagem nativa entre painel e conteúdo em um contato. Playback preservado." />

## Zoom de imagem e fechamento {#zoom}

Use a caixa da imagem centralizada no pai direto que representa a viewport, normalmente com `width:100%; height:100%; object-fit:contain`. A imagem recebe uma contribuição própria de transform. Pinch focal, pan com limites, toque duplo, zoom pela roda, teclas +/−/0/setas e Escape usam o mesmo controlador. Os atalhos de zoom da página continuam pertencendo ao browser. Consulte `ready`, `error` e `state`; carregamento, resize, pausa e descarte pertencem ao controlador. Backdrop/chrome opcionais recebem contribuições de opacidade independentes. O fechamento é uma intenção protegida: a aplicação decide a navegação; cancel/complete obsoletos retornam false.

Uma foto em um host oculto, como um `<dialog>` fechado ou uma aba com `display: none`, mantém o controlador, a pose e as contribuições de backdrop/chrome. Enquanto a viewport não tem tamanho, `ready` é false, `zoomTo()` e `reset()` não fazem nada e uma animação em andamento para onde está; o controlador volta a medir quando a viewport tem tamanho. Uma foto criada em um dialog fechado se configura quando o dialog abre. Remover a imagem ou a viewport ainda a descarta. O pacote publicado 0.1.0-rc.27 a descarta na mudança seguinte do documento depois que o host se oculta ([#662](https://github.com/rafaelaugustos/jolt/issues/662)).

```ts
const photo = zoomable(scope, image, {
  viewport,
  scale: [1, 5],
  doubleTap: 2.5,
  backdrop,
  chrome,
  onDismiss(intent) {
    closeRoute().then(
      (closed) => (closed ? intent.complete() : intent.cancel()),
      () => intent.cancel(),
    )
  },
})
photo.zoomTo(2, { x: 180, y: 120 })
photo.reset()
```

**Corrigido na 0.1.0-rc.18.1 (#537):** `onSettled` pode destruir o controlador da foto de forma síncrona, inclusive com `backdrop` e `chrome` conectados. Isso é seguro após `reset(false)`, o término da animação normal e o término com movimento reduzido. O controlador interrompe o trabalho restante quando o callback o destrói; esta correção dispensa o adiamento por microtask. A aplicação continua responsável por fechar o visualizador e pode criar um novo controlador ao reabri-lo.

<Clip name="web-gestures-zoom-close-chromium" :width="760" caption="Chromium 156 no macOS: cliques reais ampliam a foto, fecham diretamente em onSettled após reset instantâneo, animado e com movimento reduzido, e reabrem a foto. Backdrop e chrome conectados. Velocidade original; gravação de navegador, não é evidência nativa ou de aparelho físico." />

<Clip name="web-gestures-zoom-chromium" :width="760" caption="Chromium no macOS: toque duplo, pan, pinch confiável, reset, cancelamento de fechamento e zoom pelo teclado." />

<Clip name="photo-zoom-ios" caption="Referência no simulador iOS: pinch, pan, reset e fechamento cancelado da imagem nativa." />

## Cabeçalho, âncoras e refresh {#header}

Declare capa, artwork/títulos/seção fixa opcionais e o container real de scroll. O Jolt cuida de um espaçador removível e das contribuições de movimento. A altura mínima pode ser medida dinamicamente. `preserveAnchor` guarda uma linha visível por chave durante alterações síncronas ou assíncronas do renderer; se ela sair, usa uma posição sobrevivente. `scrollToItem`, `scrollToTop`, remeasure e controles usam a mesma fonte. Visibilidade e transferência de foco entre os títulos evitam dois títulos acessíveis ao mesmo tempo. Refresh é opcional: uma promise ativa, limiar de soltura, cancelamento e erro/retry. `commit` confere a requisição antes de executar a mudança e antes de restaurar a âncora. Uma mudança assíncrona deve conferir `cancelled` antes de escrever após um await. Cancelar resolve imediatamente o resultado do refresh.

Nas versões posteriores à 0.1.0-rc.27, o recolhimento, o parallax e os esmaecimentos dos títulos rodam em uma scroll timeline onde o navegador oferece uma, então continuam acompanhando a lista enquanto a thread principal está ocupada. `execution: 'scheduler'` mantém a implementação por quadros, e `header.execution` informa `'scroll-timeline'` ou `'scheduler'`. Com `onRefresh`, a lista recebe `overscroll-behavior-y: none`. Veja [rolagem nativa](./web-native-scrolling#headers).

Um cabeçalho em um host oculto, como um `<dialog>` fechado ou uma aba com `display: none`, mantém seus bindings e a última geometria e volta a seguir a fonte de rolagem quando o host aparece. A entrada fica indisponível enquanto oculto, então a mudança seguinte do documento cancela um puxão ou refresh em andamento. Um cabeçalho criado em um host oculto precisa de `expanded` explícito, porque a capa não tem altura medida ali. Remover a fonte ou uma superfície ainda o descarta. O pacote publicado 0.1.0-rc.27 libera os bindings do cabeçalho na mudança seguinte do documento depois que o host se oculta, então ele deixa de seguir a rolagem sem ser descartado ([#662](https://github.com/rafaelaugustos/jolt/issues/662)).

```ts
const header = scrollHeader(scope, scroller, {
  header: cover,
  artwork,
  title,
  toolbarTitle,
  section,
  expanded: () => cover.offsetHeight,
  minimum: () => toolbar.offsetHeight,
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  async onRefresh(context) {
    const next = await fetchRows()
    await context.commit(() => replaceRows(next))
  },
  onRefreshError: showRetry,
})
await header.preserveAnchor(() => insertRows())
header.scrollToItem('album-6')
header.cancelRefresh()
```

<Clip name="web-gestures-header-chromium" :width="760" caption="Chromium no macOS: recolhimento, inserção ancorada, pull/release reais, erro/retry e conclusão. Gravação revisada após corrigir a velocidade dos motion values." />

<Clip name="scroll-header-refresh-ios" caption="Referência no iPhone 17 Pro físico / iOS 27.2: pull-to-refresh nativo, erro/retry e atualização ancorada. Gravação original preservada; não mostra o backend Web." />

## Reordenação interativa por identidade {#reorder}

A aplicação fornece chaves estáveis string/number e alvos DOM realizados, depois confirma um movimento por identidade. O Jolt posiciona vizinhos de alturas diferentes em layers privados e usa FLIP na reconciliação. Transforms da aplicação e press continuam separados. Há mouse, toque longo, scroll nas bordas e pickup/move/commit/cancel por teclado. Prefira handles dedicados para manter o scroll normal no restante do conteúdo. Espaço/Enter inicia ou confirma; setas/Home/End movem; Escape cancela. move/moveTo/moveUp/moveDown programáticos usam o mesmo commit. Mudanças de dados, identidade, remoção, geometria e ciclo de vida cancelam trabalho obsoleto. O renderer e a virtualização continuam fora do controlador.

```ts
const ordering = reorder(scope, list, {
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  handle: '[data-reorder-handle]',
  onCommit: ({ key, beforeKey }) => moveItemBefore(key, beforeKey),
  edge: { size: 72, speed: 640 },
})
ordering.moveDown('album-1')
ordering.move('album-1', null)
ordering.refresh()
```

<Clip name="web-gestures-reorder-chromium" :width="760" caption="Chromium no macOS: reordenação por mouse, confirmação por teclado, scroll nas bordas e movimento programático por controles reais." />

<Clip name="reorder-ios" caption="Referência no simulador iOS: reordenação nativa com alturas diferentes, botões e scroll nas bordas. Gravação original preservada." />

## Ciclo de vida e evidências {#lifecycle}

Todos os controladores aceitam dispose e pausa/retomada pelo escopo. No Vue, use `useWebMotion(ref).use((scope, element) => ...)` para acompanhar troca de ref, KeepAlive e desmontagem. Separe a superfície de entrada da superfície animada no componente. Movimento reduzido preserva o destino e evita springs opcionais; o scheduler fica ocioso sem trabalho. Essas APIs não substituem a semântica da aplicação nem prometem FPS.

Execute `npm run web:gestures:typecheck`, `npm run web:gestures:test` e `npm run web:gestures`. Os testes distinguem reconhecimento sintético de input multitouch confiável no Chromium. Veja o [relatório de evidências](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/web-gestures.md). A adoção no Mavis está nas [#234](https://github.com/getcortexlabs/mavis-ui/issues/234), [#235](https://github.com/getcortexlabs/mavis-ui/issues/235), [#236](https://github.com/getcortexlabs/mavis-ui/issues/236) e [#237](https://github.com/getcortexlabs/mavis-ui/issues/237).
