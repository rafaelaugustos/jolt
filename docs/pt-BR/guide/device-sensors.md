# Movimento que vem do celular

`sensor()` fornece rotação e gravidade ao grafo nativo de valores do Jolt. Uma fonte pode inclinar um cartão, mover o reflexo e deslocar o fundo, com springs nativos suavizando o resultado. Importe pela entrada opcional `@rafaelaugusto/jolt/sensors`. Disponível desde a **0.1.0-rc.1**; recompile o app nativo.

<Clip name="device-sensors-physical-ios" caption="iPhone 17 Pro físico, iOS 27.2, demo Release: rotação e gravidade reais do Core Motion movem cartão, reflexo e paralaxe com suavização por springs nativos. Interface em inglês, captura da tela por USB na velocidade original. O vídeo mostra a resposta ao movimento; não mede precisão dos eixos ou desempenho." />

<Clip name="device-sensors-physical-android" caption="ASUS_Z017DC físico, Android 8 / API 26, diagnóstico em inglês: os sensores reais inclinam o card nativo. Tempo original, gravação reaproveitada do teste manual. Demonstra resposta ao movimento; os nomes das poses não comprovam calibração dos eixos nem desempenho." />

<Clip name="device-sensors-ios" caption="Simulador iOS 26.2: views nativas reais recebem entradas de sensores explicitamente simuladas, com toques reais para pausar, retomar, centralizar e reduzir movimento. Velocidade original. O simulador não tem sensores físicos; não é evidência de desempenho ou coleta em aparelho real." />
<Clip name="device-sensors-ios-pt" caption="Simulador iOS, português: a mesma prévia nativa e controles de ciclo de vida. A tela identifica a entrada simulada." />
<Clip name="device-sensors-android" caption="Emulador Android 16: cartão, luz e paralaxe nativos seguem amostras de teste explícitas. Toques reais por ADB exercitam pausa, retomada e redução de movimento. Velocidade original; não comprova desempenho em aparelho físico." />
<Clip name="device-sensors-android-pt" caption="Emulador Android, português: reprodução nativa com entradas identificadas como simuladas e controles traduzidos." />

## Background e reentrada na tela {#background-and-reentry}

A auditoria de ciclo de vida executa cinco ciclos reais de Home/retorno em três instâncias separadas da tela **Move the light**. Verifica valores dos sensores e poses nativas do card e reflexo preservados no instante da retomada, continuidade das atualizações, manutenção da pausa explícita e zero registros de sensores, fontes e nós de valores nativos após descartar cada rota.

O primeiro ciclo usa a aquisição da plataforma: o emulador Android remove seus dois registros de sensores em background e os restaura na volta; o simulador iOS mantém corretamente o fallback de hardware indisponível. Os ciclos seguintes usam o preview nativo com entradas simuladas, identificado na tela. Isso valida o ciclo de vida, sem medir precisão física, latência ou bateria. A auditoria confirmou a implementação existente sem alterar a API pública de sensores. Veja o [registro, verificador e procedimento de reprodução](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md#background-and-reentry-audit-2026-10-29).

<Clip name="sensor-lifecycle-ios" caption="Simulador iOS 26.2, demo em inglês: Home/retorno reais, pausa explícita e três entradas na tela com reprodução nativa de entradas de sensores identificadas como simuladas. Tempo original. O simulador não oferece aquisição Core Motion; é evidência de ciclo de vida, não de desempenho físico." />
<Clip name="sensor-lifecycle-android" caption="Emulador Android 16 / API 36, demo em inglês: Home/retorno e navegação repetida reais. O primeiro ciclo verifica assinaturas de sensores emulados; os ciclos com movimento do card usam entradas identificadas como simuladas. Tempo original; sem alegação de precisão ou desempenho em aparelho físico." />

## Intervalos de amostragem no aparelho físico {#physical-sampling-intervals}

Uma segunda auditoria no iPhone físico verifica doze janelas: `auto`, 16/33/100 ms, fontes com frequências solicitadas diferentes, remoção de bindings individuais e do consumidor mais rápido, reconexão e descarte. A aquisição compartilhada cai de cerca de 66 para 10 amostras/s quando o consumidor rápido sai e para quando o último binding é removido. Todas as janelas medidas têm zero callbacks JavaScript. Veja as [taxas capturadas e o procedimento de reprodução](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md#physical-sampling-intervals-2026-10-29). São verificações curtas de correção em um aparelho; commits nativos não equivalem a FPS apresentados.

<Clip name="sensor-intervals-physical-ios" caption="iPhone 17 Pro físico, iOS 27.2, demo Release com diagnóstico em inglês: doze janelas reais de amostragem do Core Motion, aquisição compartilhada, remoção de bindings e descarte. Captura USB no tempo original; sem entradas simuladas ou necessidade de inclinar o aparelho. Contadores mostram amostragem e commits nativos, não FPS apresentados." />

## Conectar uma fonte

```ts
import { bind, motionScope, springValue } from '@rafaelaugusto/jolt'
import { sensor } from '@rafaelaugusto/jolt/sensors'

const scope = motionScope()
const rotation = sensor('rotation', { scope })
const gravity = sensor('gravity', { scope, interval: 'auto' })
const tilt = scope.add(springValue(rotation.y, { stiffness: 155, damping: 23 }))

// use() recria o binding após suspensão; add(cleanup) o removeria definitivamente.
scope.use(() => bind(card, { rotateY: tilt.to([-0.6, 0.6], [-20, 20]) }))
scope.use(() => bind(highlight, { x: tilt.to([-0.6, 0.6], [-90, 90]) }))
scope.use(() => bind(background, { x: gravity.x.to([-6, 6], [-35, 35]) }))

rotation.recenter()
scope.suspend()
scope.resume()
// Ao liberar a tela definitivamente:
scope.dispose()
```

A coleta começa quando um binding em uma view carregada ou uma assinatura JS explícita precisa da fonte. A demanda percorre as cadeias de springs nativos. Pausar o último seguidor, descarregar a última view ou remover seu binding interrompe a coleta. Mantenha a fonte em um escopo e descarte-a ao terminar. `get()` e `snapshot()` leem o último valor sem iniciar sensores.

## Valores e coordenadas

| Fonte                 | Valores            | Contrato                                                                                                                                                                            |
| --------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rotation`            | `x`, `y`, `z`      | Ângulos Euler relativos XYZ extrínsecos, em radianos; equivalentes a ZYX intrínsecos. A primeira leitura válida é a identidade. Converta para os graus usados nas rotações do Jolt. |
| `rotation.quaternion` | `x`, `y`, `z`, `w` | Quaternion de Hamilton normalizado, com continuidade de sinal entre amostras. Relativo à postura inicial, não ao norte magnético.                                                   |
| `gravity`             | `x`, `y`, `z`      | Aceleração gravitacional para baixo, em m/s². Um celular deitado com a tela para cima tem z próximo de −9,80665. Não representa aceleração total nem aceleração linear.             |

O padrão `coordinates: 'interface'` usa x para a direita, y para cima e z para fora da tela visível. O código nativo remapeia os eixos ao girar a interface. `'device'` mantém os eixos do hardware; no Android eles seguem a orientação natural do aparelho, inclusive tablets cuja orientação natural é paisagem. A base da rotação acompanha os eixos: mudar a orientação da interface não transforma a identidade em uma rotação artificial de 90°.

A referência de rotação é arbitrária e não magnética: `XArbitraryZVertical` do Core Motion no iOS e `TYPE_GAME_ROTATION_VECTOR` no Android. Pode haver deriva de yaw. `recenter()` transforma a próxima postura válida na identidade. A retomada reajusta a referência relativa para preservar a postura anterior; gravidade retoma a medição real. Use `springValue()` para suavizar mudanças da gravidade. Ângulos Euler têm descontinuidades e gimbal lock: use faixas pequenas para tilt. Interpolação 3D completa exige tratamento de quaternion; aplicar springs independentes aos quatro componentes não equivale a slerp.

## Coleta e ciclo de vida

`interval` aceita `'auto'` (intervalo informado pelo display) ou 5–1000 milissegundos. A solicitação respeita limites do hardware e não garante cadência exata. Rotação/gravidade no iOS compartilham uma assinatura de Core Motion; as fontes adicionais abaixo usam grupos de hardware separados. O Android compartilha um listener nativo por tipo disponível. Consumidores compatíveis usam o menor intervalo solicitado, e cada fonte agrupa as leituras conforme seu intervalo e os frames do display. Vários bindings usam os mesmos valores retidos.

Ao ir para segundo plano, a coleta para nativamente e também pelos hooks de ciclo de vida do Jolt. `pause()` mantém os valores e interrompe a coleta daquela fonte; `play()` retoma e permite tentar uma assinatura que falhou novamente. `dispose()` é idempotente, desconecta bindings, libera valores e assinaturas. Outra fonte ativa pode manter o hardware compartilhado ligado.

O padrão `reducedMotion: 'pause'` interrompe a coleta decorativa e mantém a postura atual. Funções não decorativas podem escolher `'continue'` explicitamente. A demo **Mova a luz** usa o padrão e oferece pausa, centralização e redução de movimento em inglês, português, espanhol e chinês simplificado.

## Disponibilidade e configuração

No iOS, inclua uma descrição apropriada em `NSMotionUsageDescription` no Info.plist. A ausência produz `error: 'missing-motion-usage-description'` antes de iniciar Core Motion. No Android, o limite de 200 Hz dispensa a permissão de alta frequência. Não há fallback de acelerômetro apresentado como sensor de gravidade ou de rotação.

`available` informa a existência do hardware necessário. `status` distingue `idle`, `starting`, `active`, `paused`, `unavailable`, `error`, `replaying` e `disposed`. `snapshot().error` informa falhas de acesso/inicialização ou `no-data` após três segundos sem medições válidas (ou três intervalos solicitados). Valores inválidos e timestamps de hardware fora de ordem são ignorados. Sem hardware, os valores permanecem em zero/identidade e o app pode apresentar uma composição estática.

`onStatus` é opcional e roda somente nas mudanças de estado. `snapshot()` retorna os valores atuais, timestamp (milissegundos desde o boot para o dispositivo ou relativos para replay, identificados por `sampleSource`), amostras recebidas, frames publicados, callbacks nativos e milissegundos acumulados no processamento de publicação. É uma leitura diagnóstica explícita, não uma assinatura nem uma medida de desempenho de ponta a ponta. `.subscribe()` opta pela observação em JS; `bind()` comum não precisa de chamadas JS por leitura.

## Prévia reproduzível e validações restantes

O botão **Ver movimento** usa `replaySensor()` de `@rafaelaugusto/jolt/testing`. Uma sequência finita de amostras canônicas de quaternion/gravidade é entregue uma vez ao código nativo. A coleta de hardware se desconecta durante a reprodução; a mesma matemática, agrupamento, grafo de valores e springs renderizam o resultado. A tela identifica a entrada simulada. Isso é um recurso de teste e não altera a disponibilidade física informada.

O caminho nativo ainda depende da thread de UI. Trabalho JavaScript síncrono nessa thread pode bloquear atualizações visuais; eliminar chamadas JS por amostra não torna a UI imune a bloqueios.

As auditorias em iPhone e Android físicos cobrem rotação e gravidade reais, aquisição compartilhada, intervalos solicitados, pausa/redução de movimento, retorno do background e descarte. Todas as janelas estáveis medidas tiveram zero callbacks JavaScript dos sensores. O funcionamento da demo manual no Android foi confirmado; os testes nativos canônicos cobrem unidades e remapeamento da interface. Veja o [aceite físico, registros e custos medidos do processo](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md#physical-acceptance-2026-10-30). Falhas controladas do serviço nativo recuperam com `play()`; o erro de callback injetado no iPhone não é um teste de revogação de permissão pelo sistema.

Isso conclui o escopo inicial de rotação/gravidade da #114 sem mudar a API de produção. Acelerômetro com gravidade, aceleração linear, giroscópio e campo magnético seguem na [#256](https://github.com/rafaelaugustos/jolt/issues/256). Os perfis curtos do processo incluem o custo do diagnóstico e não comprovam calibração dos eixos, FPS apresentado, latência entre entrada e exibição, bateria ou capacidade sustentada.

Contratos das plataformas: [Core Motion](https://developer.apple.com/documentation/coremotion/getting-processed-device-motion-data), [sensores de movimento Android](https://developer.android.com/develop/sensors-and-location/sensors/sensors_motion) e [coordenadas e limites Android](https://developer.android.com/develop/sensors-and-location/sensors/sensors_overview).

## Fontes vetoriais adicionais (RC.11) {#vector-sources}

A **0.1.0-rc.11** adiciona quatro fontes vetoriais nativas, além de rotação e gravidade. Cada fonte expõe `x`, `y`, `z` e `unit` somente para leitura e mantém os contratos de demanda, pausa/retomada, escopo, movimento reduzido, segundo plano e descarte. O aceite desta entrega usa simuladores/emuladores, conforme solicitado; precisão e custo em aparelhos físicos continuam sem validação.

| Fonte                | Unidade | Significado                                                                                                         |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------- |
| `acceleration`       | `m/s²`  | Aceleração própria incluindo a força de apoio: um telefone parado, com a tela para cima, tem Z próximo de +9,80665. |
| `linearAcceleration` | `m/s²`  | Translação física sem gravidade; aproximadamente zero em repouso.                                                   |
| `gyroscope`          | `rad/s` | Velocidade angular pela regra da mão direita, não um ângulo integrado.                                              |
| `magneticField`      | `µT`    | Vetor do campo magnético do aparelho; sem garantia de rumo ou precisão de calibração.                               |

A gravidade canônica aponta para baixo. Assim, `linearAcceleration = acceleration + gravity` para leituras simultâneas compatíveis; não subtraia novamente essa gravidade. As acelerações do Core Motion são convertidas de g com o sinal apropriado. Giroscópio e campo magnético preservam os eixos nativos da mão direita. O remapeamento dispositivo/interface vale para todos os vetores. Rotação, gravidade e aceleração linear compartilham o Core Motion processado; aceleração bruta, giroscópio e campo magnético têm demanda independente. O Android compartilha cada tipo disponível. Disponibilidade e erros continuam explícitos.

```ts
const owner = motionScope()
const rate = sensor('gyroscope', { scope: owner })
owner.use(() => bind(indicator, { x: rate.z.to([-4, 4], [-80, 80]) }))
console.log(rate.unit) // rad/s
owner.dispose()
```

<Clip name="vector-sensors-ios" caption="Simulador iOS 26.2, interface em inglês: seis fontes nativas usam amostras de teste identificadas na tela, com toques reais para pausar, retomar, recriar e mostrar a ausência de hardware. Tempo original; não comprova precisão ou desempenho de sensores físicos." />
<Clip name="vector-sensors-android" caption="Emulador Android 16 / API 36, interface em inglês: toques reais por ADB exercitam seis fontes, reprodução nativa de entradas de teste, pausa/retomada e retorno aos serviços de sensores emulados. Timestamps originais do vídeo; não é evidência de aparelho físico." />

## Controles portáveis de replay {#portable-replay-controls}

Disponível em **0.1.0-rc.18.2**.

`replaySensor(source, samples, options?)` agora retorna `SensorReplay` no NativeScript, com os mesmos controles de `@rafaelaugusto/jolt/web/testing`. `finished` resolve `true` somente após entregar a última amostra; parar, substituir o replay ou descartar sua fonte resolve `false`. `stop()` e `dispose()` afetam apenas aquele replay e restauram a entrada do dispositivo quando há demanda e disponibilidade. Os outros consumidores do sensor continuam ativos.

O handle expõe `paused`, `disposed`, `time` e `duration`. A reprodução automática nativa usa o relógio de exibição nativo, sem timers JS por amostra. `{ manual: true }` habilita `advanceTo(ms)`: o tempo deve ser finito, crescente e estar dentro da duração. `pause()`/`play()`, pausa da fonte, ausência de consumidores e suspensão do app seguram o replay. Avançar exige um consumidor ativo e uma fonte sem pausa. Mantenha um binding carregado ou uma assinatura explícita durante o teste.

```ts
import { sensor } from '@rafaelaugusto/jolt/sensors'
import { bind } from '@rafaelaugusto/jolt'
import { replaySensor, type SensorReplay } from '@rafaelaugusto/jolt/testing'

const source = sensor('acceleration', { coordinates: 'device' })
const off = bind(indicator, { x: source.x })
const replay: SensorReplay = replaySensor(
  source,
  [
    { time: 0, values: [0, 0, 0] },
    { time: 600, values: [60, 0, 0] },
    { time: 1200, values: [120, 0, 0] },
  ],
  { manual: true },
)
replay.advanceTo(0)
replay.advanceTo(600)
replay.pause()
replay.play()
replay.advanceTo(1200)
const completed = await replay.finished
console.log(completed, source.snapshot().sampleSource) // true, 'replay'
off()
source.dispose()
```

`snapshot().sampleSource` é `'none'`, `'replay'` ou `'device-event'`. Após concluir ou parar, os valores retidos continuam marcados como `'replay'` até que uma leitura do dispositivo seja aplicada. `timestamp` usa milissegundos relativos no replay e milissegundos desde o boot para leituras do dispositivo. A entrada sintética nunca muda a disponibilidade do hardware nem concede permissão.

<Clip name="portable-lifecycle-ios" caption="iPhone 16 Pro, simulador iOS 26.2: toques reais por XCTest verificam tamanho LTR/RTL, movimento, replay manual/automático, pausa/retomada, substituição e descarte. Amostras sintéticas; sem alegação de precisão em dispositivo físico. Interface em inglês e tempo original." />

<Clip name="portable-lifecycle-android" caption="Emulador Android API 36: toques reais por ADB verificam os mesmos controles de layout e replay, com retorno ao sensor do emulador enquanto outro consumidor continua ativo. Entradas sintéticas; sem alegação de precisão física. Interface em inglês e tempo original." />

<Clip name="sensor-replay-web" caption="Chromium: cliques reais avançam um replay manual, pausam, retomam e concluem mantendo os valores identificados como replay. Entradas sintéticas, interface em inglês e tempo original." />

## SwiftUI no iOS {#swiftui}

Adicione `NSMotionUsageDescription` ao app e explique por que ele usa movimento. Inicie a fonte no escopo da view. Observe `rotation.x/y/z` em radianos relativos e `gravity.x/y/z` em m/s². Suspender o escopo ou mandar o app para segundo plano interrompe a coleta. Ao retomar, a primeira amostra recalibra a rotação. Reduzir Movimento zera os dois vetores. O status é `.unavailable` em Macs e aparelhos sem o hardware necessário. Para um replay determinístico, use `source: .replay` e passe um `JoltSensorSample` a `replay(_:)`.

```swift
let sensor = try scope.retain(JoltDeviceMotion())
sensor.start()
// sensor.rotation.y, sensor.gravity.x
```

<Clip name="swiftui-sensor-ios" :autoplay="false" caption="Simulador de iPhone 17 Pro, SwiftUI. Amostras de replay inclinam o cartão e deslocam o brilho. A pausa mantém a posição e Reduzir Movimento traz o cartão de volta ao repouso. O mantenedor também confirmou a inclinação ao vivo no iPhone 17 Pro físico." />
