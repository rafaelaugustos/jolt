# Runtime Web finito

RC.15 (Beta): veja [valores combinados, scroll nativo, saídas e listas por chave](./values-scroll-lists) para as adições e os limites por plataforma.

Equivalente na Web: consulte [partículas, superfícies e imagens](./web-surfaces). Disponível desde a RC.10.

**Suporte Web desde a RC.10:** estes efeitos também estão disponíveis nos métodos do runtime e dos escopos de [`/web`](./web-effects). Estas APIs estão incluídas na RC.10.

Disponível desde a RC.9: [gestos, zoom de imagens, scroll coordenado, refresh e reorder](./web-gestures).

Desde a RC.8: [montagem Vue/Nuxt, entradas por identidade e scroll horizontal LTR/RTL](./web-collections).

**Também na RC.7:** [escopos, ponteiro/viewport e configuração contínua no Vue](./web-lifecycle), além de [geometria de overlays, elementos compartilhados, receitas e diagnóstico](./web-interactions). A adoção no Mavis permanece separada.

**Desde a RC.7:** [cores, bordas, pintura contínua, tamanho real, FLIP e cenas com seek](./web-visual) ampliam este runtime. A paridade completa segue na [#236](https://github.com/rafaelaugustos/jolt/issues/236).

Desde a **0.1.0-rc.5**, a entrada `@rafaelaugusto/jolt/web` usa o compilador portátil do Jolt e WAAPI diretamente em elementos HTML, independentemente de Vue, React ou NativeScript. Veja a [instalação](./install#experimental-web-candidate). O Mavis concluiu a migração inicial de press/reveal e o exemplo compartilhado da aplicação; a adoção dos novos recursos Web continua [no Mavis](https://github.com/getcortexlabs/mavis-ui/issues/191).

A RC.6 inclui [movimento contínuo na Web](./web-dynamic), com valores, followers e drag/snap, além de [mapeamentos numéricos, atualização de geometria e scroll vertical](./web-support).

A entrada por ponteiro e teclado está em [Press na Web](./web-press); a gravação abaixo permanece como referência do runtime finito.

<Clip name="web-runtime-chromium" :width="720" caption="Chromium 156 no macOS arm64, playback e cliques reais na velocidade original: movimento com opacidade, interrupção parcial, escala da aplicação com contribuição de pressão, repetição reversa, pausa, seek, retomada e movimento reduzido. Os botões exercitam a contribuição; o reconhecimento completo de ponteiro/teclado fica na #283." />

## Movimento suportado {#supported-motion}

`x` e `y` usam pixels CSS, `rotate` usa graus, `scaleX`/`scaleY` usam fatores e `opacity` fica limitada a 0–1. `scale` expande para os dois eixos; um eixo explícito prevalece sobre o atalho. O núcleo também anima `color`, `backgroundColor`, cores e larguras de borda e raios de canto. Springs com destino definido, tweens, keyframes com `times` e `ease` por trecho, presets internos/personalizados, transições por propriedade, delay, stagger e repetições rodam no núcleo, a partir da descrição portátil de movimento de cada chamada. As receitas numéricas nativas são compartilhadas sem importar o runtime nativo.

Cada runtime pertence a um documento. Configuração, presets, tokens de ownership, efeitos e cleanup ficam nesse contexto. Dois contextos não podem controlar simultaneamente o mesmo elemento. A entrada Web pode ser importada sem DOM; criar o runtime exige um documento ativo com WAAPI. Não há instalação global de driver.

```ts
// Entrada Web publicada.
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'

const motion = createWebRuntime(document)
// Camadas rodam no motor completo.
fullEngine(motion)
motion.set(card, { scale: 1.1 })
const move = motion.animate(card, { x: 240, opacity: 1 }, 'snappy')
motion.animate(card, { scale: 0.96 }, { layer: 'press', duration: 120 })
// A escala visual é 1.056. Soltar apenas press preserva a escala da aplicação.
motion.animate(card, { scale: 1 }, { layer: 'press', duration: 120 })
move.pause()
move.progress = 0.5
move.play()
const completed = await move.finished
motion.release(card)
motion.dispose()
```

## Núcleo e entradas de recursos {#feature-entries}

`createWebRuntime()` retorna o núcleo: `animate`, `set`, `stop`, `scope`, `configure`, `definePreset`, `release`, `dispose`, `refresh`, `observeGeometry`, `reducedMotion` e `onReducedMotion`. A mesma entrada exporta `sequence(motion, steps)`. O núcleo transforma cada chamada numa descrição portátil de movimento e a toca com WAAPI e easings `linear()`, sem loop de frames. Uma chamada de `animate()` gera 10,8 KiB gzip, contra 30,8 KiB no motor completo e 134 KiB quando o runtime trazia todos os recursos. Cada outro recurso é uma função na sua própria entrada, listada na [referência da API](./api#entries), e recebe o runtime ou um escopo como primeiro argumento. Cada função também fica no seu próprio módulo, então uma página separada por code splitting que só chama `scrollLinked` não carrega `drag` nem as outras funções de gesto, mesmo quando outra página as usa. O escopo continua dono do que cria.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { press } from '@rafaelaugusto/jolt/web/press'
import { bind, motionValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
motion.animate(card, { opacity: [0, 1], y: [12, 0] }, 'smooth')
press(motion, button, { scale: 0.96 })
motion.scope((scope) => {
  const x = motionValue(scope, 0)
  bind(scope, card, { x })
})
```

Feedback de press, motion values, bindings e movimento ligado ao scroll também rodam no núcleo: `press`, `motionValue`, `springValue`, `bind`, `scrollValue`, `scrollLinked` e `animate()` sobre um motion value não trazem o motor completo. Os bindings escrevem pelo mesmo player, e um binding ligado ao scroll toca numa scroll timeline do CSS quando o navegador oferece uma. Os exemplos em `benchmarks/size/fixtures` comparam o JavaScript de produção em KiB gzip, incluindo o runtime. Use `npm run size:check` para medir a versão local.

| Uso                                                      | Fixture                |    0.1.0 |    RC.30 |
| -------------------------------------------------------- | ---------------------- | -------: | -------: |
| Uma chamada de `animate()`                               | `web-animate`          | 10,8 KiB | 10,1 KiB |
| `press(motion, button, { scale: 0.96 })`                 | `web-press`            | 13,8 KiB | 13,3 KiB |
| `motionValue`, `springValue` e `bind`                    | `web-values`           | 20,6 KiB | 20,4 KiB |
| Uma barra de progresso com `scrollLinked`                | `web-scroll`           | 19,5 KiB | 18,8 KiB |
| Uma página com code splitting e uma barra `scrollLinked` | chunk `scroll-linked`  | 25,6 KiB | 25,0 KiB |
| Press, valores e scroll com `usePress`/`useMotion`       | `web-react-features`   | 29,0 KiB | 28,5 KiB |
| O mesmo com `useWebMotion().use()`                       | `web-vue-features`     | 29,5 KiB | 28,9 KiB |
| O mesmo com as actions do Svelte                         | `web-svelte-features`  | 28,9 KiB | 28,4 KiB |
| O mesmo com as diretivas do Solid                        | `web-solid-features`   | 29,0 KiB | 28,5 KiB |
| O mesmo com `joltPress` e `joltMotion`                   | `web-angular-features` | 31,2 KiB | 30,7 KiB |

Uma animação dinâmica custa 643 bytes gzip a mais que na RC.30. O núcleo agora observa remoções, preserva estilos inline externos na limpeza e mantém o cancelamento parcial ao carregar o motor. Para chamadas estáticas elegíveis, use o [compilador](./compile).

### Motor completo {#full-engine}

As funções nomeadas `gestures` e `haptic` agora rodam no núcleo junto com `press`, valores e vínculos de rolagem. `drag`, `timeline`, `scrollHeader`, `playbackProgress` e layout ainda carregam o motor completo. Elementos que já estão em movimento seguem do valor atual: springs mantêm a velocidade, tweens desaceleram no tempo que falta, loops começam um novo ciclo e delays pendentes guardam o que resta. Handles, presets, escopos e observadores de geometria são transferidos, então o código escrito para o núcleo continua funcionando. Feedback de press, bindings e links de scroll passam para o motor junto com seus elementos. Motion values continuam tocando no núcleo até o motor instalar sua reprodução de valores, com `fullEngine()` ou com um recurso que anima valores por conta própria, e então seguem nele com a velocidade que tinham.

O motor também toca o que o núcleo deixa de fora: [camadas](./layers), caminhos de movimento e morphing de path, gravidade, sombras, raios de canto elípticos, `repeatDelay` e hápticos em elementos, e gravidade, `repeatDelay`, `easeTrack`, `acceleration` e `restitution` em motion values. No núcleo, essas opções lançam um erro que cita `fullEngine()`, também depois de `press()`, valores ou links de scroll, que não trazem o motor. Traga o motor você mesmo quando nenhuma outra entrada o fizer:

```ts
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'

fullEngine(motion)
motion.animate(card, { scale: 0.96 }, { layer: 'press', duration: 120 })
```

Uma página que usa uma entrada que precisa do motor carrega os dois: o núcleo soma cerca de 7 KB gzip ao motor. `fullEngine()` também instala a reprodução de valores, então `@rafaelaugusto/jolt/web/engine` ocupa 33,1 KB, antes 31,6 KB.

### Atualizando {#upgrading}

Troque cada chamada de método pela função: `motion.reorder(list, options)` vira `reorder(motion, list, options)`, e `scope.drag(card)` vira `drag(scope, card)`. Os adaptadores de framework mantêm `animate`, `press` e suas diretivas. O helper `useWebMotion()` do Vue perde `press`, `animateSize` e `animateLayout`; passe `motion.scope()` para as funções: `press(motion.scope(), el, { scale: 0.96 })`.

`motion.sequence(steps)` vira `sequence(motion, steps)` de `@rafaelaugusto/jolt/web`, e `motion.timeline(steps)` vira `timeline(motion, steps)` de `@rafaelaugusto/jolt/web/timeline`; passe um escopo do mesmo jeito. Chamadas com camadas, caminhos de movimento, gravidade, sombras ou `repeatDelay` precisam de `fullEngine(motion)` antes, a menos que uma entrada que precisa do motor já o tenha trazido. `press()`, valores e links de scroll não trazem mais: uma página que dependia deles para camadas ou caminhos chama `fullEngine(motion)`.

Builds de produção também removem as mensagens de validação e lançam um [código de erro](./errors) curto quando o bundler define `process.env.NODE_ENV` como `"production"`.

## Controles, composição e cleanup {#controls-and-cleanup}

Cada chamada controla seus canais lógicos e um relógio de origem. Translação/rotação se somam; escala/opacidade se multiplicam. Um efeito visual composto por superfície reproduz o resultado. Substituir `x` preserva os outros canais e as contribuições privadas. O handle antigo não retoma os canais substituídos, mesmo ao fazer seek ou concluir depois. Falhas de preparação ou de orçamento de keyframes preservam o playback anterior.

`progress` abrange a timeline finita inteira, incluindo delays e repetições. Seek pausado para `1` continua pausado e permite voltar; a reprodução conclui ao retomar. `stop()` mantém os valores amostrados atuais e resolve `finished` como `false`. A conclusão natural mantém os valores finais e resolve como `true`; uma substituição parcial faz a chamada anterior resolver como `false` quando seus canais restantes terminam. Handles encerrados permanecem encerrados. Efeitos e relógios são removidos na conclusão; os valores finais ficam até `release()` restaurar os estilos inline originais. Alterações inline externas são preservadas na liberação.

Tanto o núcleo quanto o motor observam remoções do DOM, inclusive em shadow roots. Os alvos removidos são liberados sem esperar outra chamada. Adapters de framework ainda devem liberar as superfícies no fim de seu lifecycle. `dispose()` também remove observers, listeners de preferência e frames pendentes. No motor, uma timeline de documento não resolvida mantém a pose até a ativação e `ready` resolve na ativação ou no descarte; no núcleo, `ready` já vem resolvido. Playback finito normal não usa loop de frames da biblioteca nem escrita JavaScript de estilos por frame.

## Tempo e movimento reduzido {#timing-and-reduced-motion}

A interrupção projeta o início resolvido do relógio de origem no relógio de performance do documento no instante do comando. O mesmo timestamp ancora a composição e a nova reprodução. Posição e velocidade vêm do modelo de origem. Movimento pausado ou pendente transfere velocidade zero. Isso evita usar o tick de renderização antigo durante uma tarefa longa. Apresentação do browser e precisão numérica da curva são verificadas separadamente, incluindo interrupção a 2.000 px/s após uma tarefa JavaScript ocupada no WebKit.

`reducedMotion: 'user'` acompanha a preferência ao vivo do navegador. Ativar a redução conclui os canais ativos de transform nos valores finais; opacidade continua. Desativar permite movimentos futuros sem repetir os canais concluídos. `'always'` e `'never'` substituem a preferência por contexto. `timeScale` afeta tracks futuras. Repetições normais/reversas aceitam 0–1.000 repetições, e `animate()` também aceita `repeat: Infinity` ([repetições sem fim](#endless-repeats)). O orçamento padrão é 6.001 keyframes preparados por track/superfície composta, configurável de 2 a 60.001; ultrapassá-lo rejeita a transação. Esse orçamento vale no motor; o núcleo amostra no máximo 600 keyframes por efeito.

## Repetições sem fim {#endless-repeats}

`runtime.animate()` e o `animate()` de um scope aceitam `repeat: Infinity`, com `repeatType`, e com `repeatDelay` no [motor completo](#full-engine). Presets personalizados e um `motionValue()` numérico também aceitam.

```ts
const pulse = motion.animate(
  badge,
  { scale: [1, 1.12], opacity: [1, 0.7] },
  { duration: 800, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
)
pulse.pause() // mantém a fase
pulse.play() // continua a partir dela
pulse.stop() // encerra o loop; finished resolve com false
```

<Clip name="web-endless-repeat-chromium" caption="Chromium no macOS, reprodução real no navegador: um pulso com reverse, uma flutuação com reverse e um marquee em loop. Pause segura todos os loops, Play continua da fase em que pararam e Stop restaura os estilos originais." />

O loop roda até `stop()`, até outra animação assumir seus canais, até `release()` ou até o descarte. Nenhum deles deixa efeito, timer ou estilo inline do loop para trás: `stop()` mantém os valores amostrados como em qualquer playback e `release()` restaura os estilos inline originais. Como no nativo, `duration` é `Infinity`, ler ou definir `progress` lança `RangeError` e `finished` continua pendente enquanto o loop roda.

Quem toca o loop é o navegador. No núcleo, um loop cujos canais têm o mesmo timing vira um único efeito com iterações infinitas; os demais são amostrados em janelas de dois segundos, renovadas quando cada uma termina. O motor prepara ciclos inteiros à frente do relógio, até 30 segundos ou cerca de 256 keyframes e nunca menos de dois ciclos, e os renova com um único timer antes que acabem. Nos dois casos não há loop de frames nem escrita de estilo por frame. No motor, esses ciclos contam no orçamento de keyframes preparados, um loop sem espaço para dois ciclos é rejeitado e, com o documento oculto, o efeito fica parado na pose daquele instante, sem nenhum timer agendado. Quando o documento volta a ficar visível, o loop continua na fase que seu relógio alcançou nesse intervalo. Um scope suspenso mantém seus loops na fase em que estavam até `resume()`.

Com movimento reduzido, transforms ficam em repouso no primeiro keyframe e `finished` resolve com `true`. A opacidade continua em loop, como no nativo. Ativar a preferência durante um loop assenta seus canais de transform do mesmo modo.

`sequence()`, `timeline()`, `press()` e `viewportEnter()` continuam finitos e rejeitam `repeat: Infinity`. A suíte de navegador cobre transforms, opacidade, uma cor e um valor numérico em Chromium, Firefox e WebKit no macOS. Ela não mede consumo de bateria nem o comportamento do compositor ao longo de horas de playback.

## Política da superfície e limites {#surface-policy-and-limits}

O runtime controla `transform` e `opacity` de uma caixa HTML montada e transformável. A ordem é `base 2D estática × translate × rotate × scale`, preservando `transform-origin`. Transforms CSS individuais, bases 3D, animações/transições existentes e estilos de movimento inline com `!important` não são suportados. Libere e recrie antes de mudanças CSS externas; alterações arbitrárias de stylesheet/variáveis CSS não são monitoradas. Use uma superfície interna dedicada quando outro código controla o estilo do elemento externo.

Mudanças suportadas de tamanho e pivô 2D podem preservar esse ownership com a [API de geometria da RC.6](./web-support#geometry); outras mudanças externas continuam exigindo release/recriação.

Este guia cobre playback finito e repetições sem fim. Veja [movimento contínuo](./web-dynamic) para valores, springs e drag/snap, e [suporte Web](./web-support) para mapeamentos, geometria e scroll vertical. Pan/pinch/rotação, zoom de imagens, coordenação de scroll, cabeçalhos/refresh e reorder interativo estão em [Gestos e scroll na Web](./web-gestures). Propriedades exclusivas do nativo e outros adapters de framework ficam fora deste guia. Ela ainda não estabelece uma API estável de referências portáteis nem completa a integração do Mavis. WAAPI por si só não comprova aceleração pelo compositor ou garante FPS.

## Referência nativa e validação {#native-reference-and-validation}

O comportamento do playback nativo permanece igual. Estas gravações nativas revisadas, em inglês, ilustram composição; não mostram o fixture Web nem uma tela compartilhada do Mavis rodando nativamente.

<Clip name="layers-ios" caption="Simulador iOS, demo nativa Layers existente: movimento e feedback coexistem. Referência nativa preservada, não é gravação de aparelho físico nem do novo runtime Web." />

<Clip name="layers-android" caption="Emulador Android, demo nativa Layers existente: movimento e feedback coexistem. Referência nativa preservada, não é gravação de aparelho físico nem do novo runtime Web." />

Com Node 22, execute `npm run web:runtime:typecheck`, `npm run web:runtime:test` e `npm run web:runtime` após instalar as dependências e Chromium/Firefox/WebKit do Playwright. O fixture abre em `http://127.0.0.1:4282`; pare o servidor antes dos testes. O [relatório de evidências](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/web-runtime.md) detalha relógios, referências nativas compartilhadas, rollback, cleanup e comandos de gravação.

O [adapter Vue DOM opcional](./web-vue) agora oferece refs declaradas e lifecycle de entrada/saída.
