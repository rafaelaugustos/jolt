# Springs que seguem um alvo móvel

Disponível desde a **0.1.0-beta.16**, no pacote principal. Recompile o app nativo após atualizar. Não exige o plugin opcional de propriedades nativas.

`springValue()` mantém a posição e a velocidade de um spring nativo enquanto o alvo muda. Atualizar o alvo modifica o nó existente, sem reconstruir uma animação de keyframes. Um seguidor pode alimentar outro sem uma assinatura JavaScript entre eles.

```ts
import { bind, motionScope, motionValue, set, springValue } from '@rafaelaugusto/jolt'

const scope = motionScope()
const pointer = motionValue(0)
const first = scope.add(springValue(pointer, { stiffness: 260, damping: 24 }))
const second = scope.add(springValue(first, { stiffness: 260, damping: 24 }))
scope.use(() => bind(cursor, { x: first }))
scope.use(() => bind(trailingCursor, { x: second }))

set(pointer, 180)
set(pointer, -40) // preserva posição e velocidade de cada seguidor
// Ao descartar a página ou o componente:
scope.dispose()
```

<Clip name="live-springs-ios" caption="Três seguidores nativos no simulador iOS: inversões de alvo, arrastos reais, shake aditivo e redução de movimento. Reprodução em tempo real; a gravação não demonstra desempenho de 120 Hz em aparelho físico." />

<Clip name="live-springs-android" caption="A mesma cadeia no emulador Android, com toques e arrastos reais. O último seguidor também recebe uma camada de shake; a redução de movimento leva a cadeia diretamente ao alvo." />

## Fontes e bindings

A fonte pode ser um motion value, um mapeamento numérico ou outro spring value. `animate(pointer, ...)` envia a curva da fonte nas mudanças de playback, permitindo seguir uma timeline nativa. Mapeamentos numéricos com `to()`, inclusive intervalos decrescentes, pontos repetidos e extrapolação, rodam nativamente nos bindings e nas cadeias de seguidores.

O resultado aceita bindings em `x`, `y`, `scale`, `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY` e `opacity`. O conjunto estável exclui pintura e adaptadores compostos; a [extensão da RC.6](#live-paint) acrescenta cor de fundo e raio uniforme. O spring value é somente leitura: atualize a fonte em vez de passar o seguidor para `animate()` ou `set()`.

Camadas nomeadas de transformação e opacidade continuam compondo com a base:

```ts
bind(card, { x: first })
animate(card, { x: [0, -12, 12, 0] }, { layer: 'feedback', duration: 500 })
```

O mixer nativo soma translação/rotação e multiplica escala/opacidade. Pausar ou parar uma camada mantém o seguidor ativo. Uma animação comum que substitui o binding assume a posição atual da base; o seguidor continua alimentando seus outros bindings.

## Configuração e ciclo de vida

As opções aceitam `stiffness`, `damping`, `mass` ou a parametrização existente de `duration`/`bounce`. `initial` define a posição inicial; sem essa opção, o seguidor começa no valor atual da fonte. `duration: 0` segue imediatamente. A escala global de tempo é capturada na criação do seguidor.

Os padrões são **0,001 unidade da fonte** para `restDelta` e **0,01 unidade da fonte por segundo** para `restSpeed`. Ambos precisam ser positivos. Em repouso, o spring mantém exatamente o alvo e deixa de pedir frames quando nenhum outro seguidor ou camada precisa deles. Ele desperta na próxima mudança de alvo. Repouso não descarta a assinatura: ela permanece no escopo até `dispose()`.

`get()` e `getVelocity()` leem o estado nativo. `moving` indica movimento do spring, independentemente das camadas. `subscribe()` habilita explicitamente observação em JavaScript; bindings e cadeias não exigem callbacks JS por frame. O unload de uma view remove seu binding nativo, e o próximo load aplica o estado atual do seguidor.

`pause()` preserva posição e velocidade; `play()` retoma em direção ao alvo atual. O escopo pausa os springs na suspensão e retoma sem criar novos nós. Um spring pausado manualmente continua pausado após o app voltar do background. No Vue, use `useMotionScope().add(springValue(source, options))` junto de `useBinding()` para cuidar da ativação de componentes em cache e do unmount definitivo.

A redução de movimento leva a cadeia diretamente ao alvo atual. A suspensão do app preserva o estado; na retomada, o spring segue novamente a fonte atual. O agendador integra passos de até 1/240 de segundo e limita a integração a 64 ms após um frame atrasado, evitando um salto grande para compensar o tempo perdido. Chamadas de `animate()` com alvo fixo mantêm seus caminhos existentes de Core Animation / Android.

Nesta demo, os eventos de toque ainda atualizam a fonte pelo JavaScript. Para entrada de gestos nativa e transferência para rolagem, use a [API opcional de gestos](./gestures); `springValue()` não transforma o reconhecedor de gestos em nativo. Os núcleos C e Java têm testes de trajetórias equivalentes, incluindo passos de 60/120 Hz e frames atrasados. Esses testes não substituem medições de desempenho em aparelhos físicos.

## Parar e saltar {#stop-and-jump}

```ts
const follower = springValue(source)
follower.stop()
follower.play()
follower.jump()
```

`stop()` segura o seguidor onde ele está e descarta a velocidade, então um `play()` posterior parte do repouso em direção à fonte atual. `pause()`, por sua vez, mantém a velocidade. `jump()` assenta de imediato no valor atual da fonte, sem a mola, e continua seguindo depois; um seguidor retido continua retido no novo valor. Nenhum dos dois descarta o seguidor, e ambos não fazem nada depois de `dispose()`.

Descartar a velocidade exige um build nativo que inclua esta versão. Com um binário instalado mais antigo, `stop()` segura como `pause()`.

## RC.6: cores e cantos ao vivo {#live-paint}

Desde **0.1.0-rc.6**, o nativo oferece bindings de `backgroundColor` e `borderRadius` uniforme. Recompile o app para incluir o código nativo.

```ts
const target = motionValue(0)
const follower = springValue(target, { stiffness: 140, damping: 14 })
const release = bind(card, {
  backgroundColor: follower.to([0, 1], ['#8CB5FF', '#EFA26F']),
  borderRadius: follower.to([0, 1], [8, 70]),
})
set(target, 1)
```

O grafo nativo retido interpola cores em OKLab com alpha pré-multiplicado, limita a saída ao gamut sRGB e o progresso aos extremos da cor. Mapeamentos numéricos podem preceder o mapeamento final de cor. O raio não fica negativo; o renderizador limita os cantos ao espaço disponível. Alterar o alvo escalar mantém o nó e os bindings, sem observador JavaScript nem reconstrução de tracks por frame.

A base da RC.6 tinha estes limites; a [extensão abaixo](#extended-live-paint) os amplia. Use fundos sólidos, sem imagem ou gradiente. O raio exige cantos circulares uniformes e bordas uniformes compatíveis, sem clip path, corner shape ou box shadow CSS; use outra superfície para a sombra. Cor do texto, cor/largura da borda e outras decorações continuam fora desse conjunto. Um alvo incompatível é rejeitado antes de substituir seu binding atual.

Uma escrita direta no estilo assume o canal de pintura e solta seu binding. Mudanças na imagem de fundo, clipping ou estrutura da borda liberam os bindings afetados. Os outros canais continuam. O descarte normal preserva a pintura atual; um cleanup antigo nunca restaura valores sobre um estilo ou animação mais novos. Pausa, suspensão de escopo, background, unload/reload e redução de movimento seguem o ciclo de vida existente. Descarte o follower e libere seus bindings ao terminar o componente.

<Clip name="live-paint-ios" caption="Simulador iOS, interface em inglês: toques reais mudam cor e raio, interrompem a mola e pausam/retomam o movimento. Playback nativo, sem promessa de desempenho em aparelho físico." />
<Clip name="live-paint-android" caption="Emulador Android, interface em inglês: toques reais por ADB mudam e pausam a mola retida de cor/raio. Velocidade original da gravação." />

[Validação nativa e reprodução](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/native-capabilities.md).

## Pintura retida ampliada (RC.9) {#extended-live-paint}

A **0.1.0-rc.9** amplia a base da RC.6 descrita acima. Recompile o app: os bindings precisam das classes nativas atualizadas.

| Canal                                                                                              | Spring nativa contínua                                                           | Binding Web                    |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------ |
| `backgroundColor`, `borderColor`                                                                   | Fundo sólido; cor inicial uniforme nas bordas                                    | Suportado                      |
| `color`                                                                                            | Label/Button sem texto formatado no iOS; TextBase sem texto formatado no Android | Cor de texto CSS               |
| `borderWidth`, `borderRadius`                                                                      | Valores uniformes em DIPs                                                        | Comprimentos CSS               |
| `borderTopWidth`, `borderRightWidth`, `borderBottomWidth`, `borderLeftWidth`                       | Larguras independentes não negativas em DIPs                                     | Comprimentos CSS independentes |
| `borderTopLeftRadius`, `borderTopRightRadius`, `borderBottomRightRadius`, `borderBottomLeftRadius` | Raios circulares independentes em DIPs                                           | Raios CSS circulares/elípticos |

```ts
const progress = motionValue(0)
const follower = springValue(progress, { stiffness: 180, damping: 24 })
const release = bind(card, {
  backgroundColor: follower.to([0, 1], ['#8CB5FF', '#EFA26F']),
  borderColor: follower.to([0, 1], ['#17332B', '#993C56']),
  color: follower.to([0, 1], ['#17332B', '#6B203F']),
  borderTopLeftRadius: follower.to([0, 1], [8, 64]),
  borderBottomRightRadius: follower.to([0, 1], [8, 64]),
  borderTopWidth: follower.to([0, 1], [3, 12]),
  scale: follower.to([0, 1], [1, 1.1]),
})
set(progress, 1)
// Component teardown: release(); follower.dispose()
```

Nesta extensão, os canais nativos individuais aceitam mapeamentos de `springValue()`; isso não amplia o `animate()` nativo finito para lados/cantos individuais. As larguras mudam a pintura sem animar o espaço interno do conteúdo. A pintura usa a thread nativa de UI, sem loop JavaScript da aplicação por frame; não promete independência de uma thread de UI ocupada.

Use fundos sólidos e cantos circulares. Imagens/gradientes, clip paths, cantos squircle e texto formatado são rejeitados; a geometria contínua exige outra superfície para a sombra CSS. As diferenças de alvo entre iOS e Android permanecem explícitas. Lotes inválidos são rejeitados antes de substituir donos válidos.

Escolha a propriedade uniforme ou seus lados/cantos individuais na mesma chamada `bind()`. Uma propriedade uniforme posterior assume a família inteira; um canal individual posterior libera o binding uniforme existente, mantendo os demais lados nos valores atuais. Bindings individuais convivem. Escritas diretas no estilo assumem apenas o próprio canal. Outras alterações na borda agora reaplicam a pintura retida após o Core substituir o drawable/layer, preservando fundo, raio e escala. Cleanup antigo não sobrescreve um binding novo. Pausa, suspensão, unload/reload e redução de movimento mantêm o ciclo de vida existente.

<Clip name="live-paint-extended-ios" caption="Simulador iPhone 17 Pro, iOS 26.2, interface em inglês: toques reais de XCTest alteram cores do fundo, texto e borda, cantos/larguras independentes e escala; interrompem e pausam/retomam a mola. Velocidade original, sem medição de aparelho físico." />
<Clip name="live-paint-extended-android" caption="Emulador Android 16, interface em inglês: toques reais por ADB executam as mesmas mudanças de pintura independente, interrupção e pausa/retomada. Playback nativo na velocidade original; não é aparelho físico." />

[Validação e reprodução](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/live-paint-346.md).
