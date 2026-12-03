# Propriedades nativas externas

Veja [ambiente e parâmetros de shader](./scene-shaders) para os adaptadores de iluminação e uniforms disponíveis desde a beta.17.

Anime coordenadas de mapas, câmeras, luzes e materiais de cor sólida SceneKit sem criar um laço por quadro em JavaScript. A entrada opcional `@rafaelaugusto/jolt/native` oferece registro de propriedades, reprodução nativa compilada e adaptadores de referência. Importar a entrada principal JavaScript não inicializa esse registro nem carrega um SDK de mapas.

<Clip name="native-map-ios" caption="Annotation e câmera MapKit, pausadas e retomadas juntas no simulador iOS. Escritas nativas das propriedades, em tempo real." />
<Clip name="native-map-android" caption="Marcador e câmera MapLibre 11.8.0 no emulador Android. O SDK é dependência da demo; escritas nativas das propriedades, em tempo real." />
<Clip name="native-camera-ios" caption="Uma câmera SceneKit real muda posição e orientação, pausa e continua no simulador iOS. Este adaptador é exclusivo do iOS." />

## Instalação opcional

O registro e os adaptadores de mapas e pose de câmera estão disponíveis desde o Jolt **0.1.0-beta.13**. [Luzes e materiais SceneKit](./scene-lighting) exigem **0.1.0-beta.14** ou mais recente. Use o core e o pacote nativo opcional na mesma versão.

Instale `@rafaelaugusto/jolt-native` junto com o Jolt e recompile o aplicativo nativo. O registro JavaScript fica na entrada `/native`; os fontes compilados e os frameworks MapKit/SceneKit ficam exclusivamente nesse plugin opcional. Apps com somente o pacote principal não incluem esses helpers. A ausência do plugin produz um erro explícito ao criar uma propriedade.

```sh
npm install @rafaelaugusto/jolt @rafaelaugusto/jolt-native
```

MapLibre continua sendo uma dependência separada do app Android. A demo usa um plugin local de desenvolvimento para fixar o SDK 11.8.0; `npm install` em `demo` instala os dois plugins locais.

## Usando um adaptador

```ts
import { timeline } from '@rafaelaugusto/jolt'
import { mapKitCoordinate, mapKitCamera } from '@rafaelaugusto/jolt/native'

const marker = mapKitCoordinate(annotation)
const camera = mapKitCamera(mapView)
const scene = timeline([
  {
    at: 0,
    run: () =>
      marker.animate(
        { latitude: 37.78, longitude: -122.415 },
        { duration: 4000, ease: 'linear' },
      ),
  },
  {
    at: 0,
    run: () =>
      camera.animate(
        {
          latitude: 37.78,
          longitude: -122.415,
          altitude: 1300,
          pitch: 45,
          heading: 50,
        },
        { duration: 4000, ease: 'sineInOut' },
      ),
  },
])
scene.pause()
scene.play()
// Antes de destruir/substituir os alvos nativos:
scene.stop()
marker.dispose()
camera.dispose()
```

Cada propriedade oferece `get()`, `set(value)`, `animate(to, transition)`, `bind(value, map)`, `stop()` e `dispose()`. `animate()` retorna `PlaybackAnimation`, com pausa, retomada, progresso finito e conclusão. Wrappers do mesmo objeto e propriedade compartilham a posse da animação. Parar ou descartar um wrapper antigo não para o trabalho de um wrapper mais recente. O descarte é definitivo e deve acontecer antes da destruição do alvo pelo SDK.

```ts
const release = marker.bind(progress, (p) => ({
  latitude: 37.772 + p * 0.008,
  longitude: -122.423 + p * 0.008,
}))
// progress pode ser um motion value ou playbackProgress(animation).
// map roda na preparação das amostras, não em cada quadro nativo.
release()
```

O mapeamento deve ser puro, sem efeitos colaterais nem leituras de estado externo variável. O Jolt o amostra na configuração e nas mudanças da origem, com até 60 amostras por segundo, limitadas a 6000 intervalos uniformes mais os keyframes existentes. Mudanças da origem recompilam a ligação nativa. Eventos de gestos e reconstruções das janelas de composição mantêm os [limites dos motion values](./motion-values); entradas JavaScript arbitrárias não se tornam fontes nativas.

## Alvos e unidades

| Adaptador            | Alvo                                   | Valor                                                        | Plataforma |
| -------------------- | -------------------------------------- | ------------------------------------------------------------ | ---------- |
| `mapKitCoordinate`   | `MKAnnotation` com coordenada gravável | `{ latitude, longitude }`, graus                             | iOS        |
| `mapKitCamera`       | `MKMapView`                            | Coordenada, `altitude` em metros, `pitch`/`heading` em graus | iOS        |
| `mapLibreCoordinate` | `Marker` do MapLibre                   | `{ latitude, longitude }`, graus                             | Android    |
| `mapLibreCamera`     | `MapLibreMap`                          | Coordenada, nível `zoom`, `tilt`/`bearing` em graus          | Android    |
| `sceneKitPose`       | `SCNNode`, incluindo o nó da câmera    | `{ position: [x,y,z], orientation: [x,y,z,w] }`              | iOS        |

Para zoom de câmera em perspectiva, use [`sceneKitFieldOfView(camera)`](./scene-camera): ângulo de uma `SCNCamera` entre 1–179 graus, com playback nativo e binding a motion values. Esse adaptador exige versões correspondentes do core/plugin **0.1.0-beta.15** ou mais recentes e recompilação nativa.

Os cinco [adaptadores de aparência SceneKit](./scene-lighting#propriedades-e-unidades) aceitam `SCNLight` ou `SCNMaterial`: `sceneKitLightIntensity`, `sceneKitLightColor`, `sceneKitMaterialTransparency`, `sceneKitMaterialDiffuse` e `sceneKitMaterialEmission`. Todos são exclusivos do iOS; o guia inclui demo nativa e migração do loop JS por frame.

O pacote mantém NativeScript 8.9+ como mínimo; as demos de referência são verificadas com NativeScript 9.1, iOS 26 e Android 16. MapLibre é opcional e deve ser adicionado ao aplicativo; a demo fixa `org.maplibre.gl:android-sdk:11.8.0`. Isso não representa suporte automático a todas as versões ou plugins de mapas. SceneKit não tem adaptador Android. Um renderer Android compilado pode implementar o mesmo contrato.

Coordenadas interpolam latitude linearmente e usam a menor diferença de longitude, inclusive ao cruzar ±180°. É uma aproximação local, não uma geodésica nem uma promessa de velocidade constante sobre o solo. Orientações do mapa usam o menor ângulo. Altitude MapKit e zoom MapLibre têm unidades distintas. Pitch MapKit aceita 0–80°; tilt MapLibre, 0–60°; zoom, 0–24. O SDK pode impor limites adicionais. MapLibre limita a latitude à projeção Mercator. Coordenada e estado da câmera são atualizados como valores compostos.

Poses SceneKit usam o caminho mais curto entre quaternions unitários e normalização nativa entre amostras. A posição usa unidades da cena. Na interrupção, o adaptador lê o [nó de apresentação](https://developer.apple.com/documentation/scenekit/scnnode/presentation); escritas desativam ações implícitas. Remova constraints/actions concorrentes das propriedades controladas pelo Jolt. MapKit usa [`setCamera(..., animated: false)`](<https://developer.apple.com/documentation/mapkit/mkmapview/setcamera(_:animated:)>); MapLibre usa uma atualização imediata, evitando uma segunda curva do SDK. Pare a propriedade antes de devolver o controle ao gesto do usuário ou a outro controlador do renderer.

## Registrando uma propriedade

```ts
const reveal = registerNativeProperty<number>({
  name: 'acme.chart/reveal',
  units: ['fração'],
  platforms: ['ios', 'android'],
  encode: (n) => [n],
  decode: (components) => components[0],
  create: (chart) => createCompiledChartSink(chart),
})
const amount = reveal(nativeChart)
amount.animate(1, 'snappy')
```

O plugin fornece `createCompiledChartSink`. Implemente `JoltPropertySink` em Objective-C/Swift ou `org.rafaelaugusto.jolt.PropertySink` em Java/Kotlin. Os métodos nativos `read()`/`write()` usam vetores numéricos finitos correspondentes a `units`; o sink guarda uma referência fraca e informa se o alvo ainda existe. Escritas compostas devem ser atômicas. As fábricas escalares incluídas aceitam um key path numérico Objective-C ou getter/setter JavaBean float/double. O registro rejeita nomes duplicados, plataformas indisponíveis, vetores inválidos e implementações de sink geradas por JavaScript. `validate` e `interpolate` personalizados rodam ao preparar as amostras.

O player escreve na thread principal/UI nativa. Um renderer com outra fila deve encaminhar as escritas com segurança no sink compilado e definir a sincronização das leituras de apresentação; não deve chamar um setter JavaScript por quadro. Não existe fallback JavaScript implícito. Os helpers nativos são distribuídos separadamente em `@rafaelaugusto/jolt-native`; as dependências dos SDKs continuam opcionais.

Adaptadores espaciais declaram `spatial: true` e aplicam o destino imediatamente com movimento reduzido. Propriedades escalares genéricas mantêm a duração. Não há camadas aditivas diretamente no adaptador; quando fizer sentido, ligue um [motion value escalar com camadas](./motion-values#camadas-em-um-valor). Uma pose quaternion não herda a soma de escalares.

## Validação e descarte

**Run native checks** na demo exercita a view compilada de exemplo com a propriedade `reveal`, incluindo tween, mola, pausa/seek/retomada, valores compartilhados, camadas, observação de progresso, timeline, interrupção e descarte nas duas plataformas. Confere a quantidade de players nativos e que ligações nativas não solicitam quadros de observação JavaScript. Testes unitários cobrem registro, amostragem composta, ângulos e quaternions. Autores de plugins devem repetir os cenários com seu próprio sink e SDK, incluindo destruição do SDK e background/foreground.

Use `scope.add(property.animate(...))` e `scope.use(() => property.bind(...))` para gerenciar os recursos. Descarte a propriedade quando o alvo for realmente destruído. Callbacks de `subscribe()` continuam em JavaScript. Escritas nativas usam a thread UI, então JavaScript na thread principal pode atrasá-las; veja [desempenho Android](./android-performance). Reprodução nativa não promete isolamento de uma thread UI ocupada.

O exemplo compilado está em `demo/native-fixture`, e a suíte reutilizável em `benchmarks/playback-adapters.ts`. Ela também verifica escopo, invalidação do alvo, movimento lento e amostragem durante JavaScript ocupado.

Para migrar de `value.subscribe(n => nativeTarget.setValue(n))`, registre o sink nativo e use `property.bind(value, n => n)`. Guarde e chame a função de liberação no mesmo ponto do antigo unsubscribe.

O wrapper preserva a identidade do alvo até `dispose()`, que também libera sua referência JavaScript. O sink nativo usa referência fraca. Descarte antes de destruir o objeto no SDK; não use coleta de lixo como substituto do ciclo de vida explícito.

## Bases portáveis (trabalho da RC.12)

[Bases portáveis (trabalho da RC.12)](./portable-foundations): Presença do ponteiro, grupos de propriedades, atividade do renderer, desenhos com limites e correções nativas de press/shape.

## Animação experimental no desktop {#desktop-motion}

Use a entrada AppKit com uma NSView que tenha camada e a entrada Windows com um UIElement XAML. Ambas animam opacidade (0–1) e translação x/y (pontos no macOS e DIPs no Windows). Core Animation e XAML Storyboard executam os quadros. A duração é expressa em milissegundos.

Carregue AppKit e QuartzCore com @nativescript/macos-node-api 0.5.0-beta.0. O exemplo Windows usa @nativescript/windows-napi 1.0.0-beta.20, um TranslateTransform dedicado e um executável Node 22 com o manifesto de compatibilidade do XAML Islands. O XAML Islands exige Windows 10 versão 1903 ou posterior. A gravação foi feita no Windows Server 2025. [Microsoft Learn](https://learn.microsoft.com/pt-br/windows/uwp/xaml-islands/xaml-islands)

```ts
import { appKitMotion } from '@rafaelaugusto/jolt/appkit'
import { windowsMotion } from '@rafaelaugusto/jolt/windows'

const owner = appKitMotion(nsView)
// Windows: const owner = windowsMotion(xamlElement, Windows)
const move = owner.animate('x', 80, { duration: 350, ease: 'easeOut' })
const completed = await move.finished
```

Crie um controlador por alvo. Uma substituição começa no valor que está na tela. Cancelar mantém o valor atual. A promessa finished resolve para false em uma interrupção e true ao concluir. O controlador segue a preferência do sistema por movimento reduzido; `reducedMotion: true` em uma chamada aplica seus valores sem reprodução. Chame `suspend()` ao suspender o host, `resume()` quando a janela voltar e `dispose()` ao remover a janela ou a view.

<Clip name="appkit-desktop-motion" caption="Janela AppKit no macOS. O botão se move, troca de destino, mantém a opacidade interrompida e volta à opacidade total." />

<Clip name="windows-xaml-motion" caption="Janela XAML no Windows Server 2025. O botão troca de destino, interrompe a transição de opacidade e volta a ficar opaco." />

## Escala, rotação e controles de reprodução

AppKit e Windows XAML também animam `scaleX`, `scaleY` (fatores positivos, com 1 para o tamanho original) e `rotate` (graus). Cada propriedade tem seu canal. Substituir a rotação preserva a translação e ambas as escalas. Use `pause()` no controle retornado para segurar o valor exibido e `resume()` para continuar pela duração e pela curva restantes. A mesma promessa `finished` resolve ao concluir ou interromper. `owner.suspend()` segura todos os canais em execução e `owner.resume()` continua cada um; um controle pausado com `pause()` continua pausado depois de `resume()`.

<Clip :autoplay="false" name="desktop-transforms-appkit" caption="macOS · AppKit — transformações independentes, pausa e retomada pela duração restante." />

<Clip :autoplay="false" name="desktop-transforms-windows" caption="Windows Server 2025 · XAML — transformações independentes, pausa e retomada pela duração restante." />

## Pivô {#desktop-origin}

Escala e rotação giram em torno do centro da view ou do elemento, como `transformOrigin` nas outras superfícies. A opção `origin` move o pivô: `'center'` (o padrão) ou um ponto `{ x, y }` em frações da largura e da altura, medidas a partir do canto superior esquerdo, as mesmas coordenadas unitárias de `originX` e `originY` no NativeScript. Valores fora de 0–1 colocam o pivô fora dos limites.

```ts
const owner = appKitMotion(nsView) // origin: 'center'
owner.animate('scaleX', 0.5) // estreita em direção ao centro

// Pivô no canto superior esquerdo. Também pode ser passado para appKitMotion() ou windowsMotion().
owner.configure({ origin: { x: 0, y: 0 } })
```

Trocar a origem não move a view; a próxima escala ou rotação gira em torno do novo ponto.

- **AppKit** move o `anchorPoint` da layer e desloca `position` na mesma medida, de modo que o frame fica onde estava. O AppKit devolve a âncora à origem do frame e limpa o transform da layer quando o frame de uma view com layer muda; por isso o controlador observa `NSViewFrameDidChangeNotification` e restaura a âncora e o último transform que aplicou. Uma view redimensionada com escala aplicada mantém a escala e gira em torno do novo centro; um canal em execução continua tocando. O controlador liga `postsFrameChangedNotifications` na view. Se algo redefinir a âncora sem mudar o frame, o próximo `animate()` a restaura. A fração vertical é convertida para superviews com e sem flip.
- **Windows** define o `RenderTransformOrigin` do elemento, que é relativo ao tamanho renderizado e acompanha um redimensionamento sem evento. O controlador restaura o valor anterior em `dispose()` e não altera `CenterX` e `CenterY` de um `CompositeTransform` do host.

<Clip name="desktop-origin-appkit" caption="macOS 26.6, AppKit, janela real: scaleX, scale e rotação de 90° em torno do ponto central, redimensionamento para 300 × 120 com escala aplicada mantendo o novo centro e, por fim, origem no canto superior esquerdo. O Windows é coberto por testes unitários e pelo workflow de CI, não por esta gravação." />

Os casos de AppKit rodaram em uma janela real no macOS 26.6 com `benchmarks/desktop-motion/appkit-origin.mjs`, que lê o frame apresentado da layer a cada 12 ms durante a reprodução. Uma view de 200 × 80 em (100, 100) mede [150, 100, 100, 80] depois de `scaleX` 0,5, [150, 120, 100, 40] depois de `scale` 0,5 e [160, 40, 80, 200] depois de `rotate` 90; redimensionada para 300 × 120 com escala 0,5, mede [175, 130, 150, 60]. O pivô no Windows é coberto por testes unitários com um host XAML falso e por `windows-origin.mjs` no workflow do Windows Server 2025; não foi executado em um host Windows local. Na Web, o pivô é o `transform-origin` CSS do elemento, cujo valor inicial é o centro.

## Springs, grupos e tempo {#desktop-springs}

Passe um objeto para mover várias propriedades sob um único controle, com um único `finished`. O segundo argumento é uma transição ou o nome de uma spring, como em `animate()` nas outras superfícies. As curvas vêm do compilador compartilhado, então uma receita escrita para mobile ou Web gera os mesmos keyframes aqui.

```ts
const owner = appKitMotion(nsView, { timeScale: 1, reducedMotion: 'user' })

// Um reveal: opacity e y juntos, depois de um delay.
const reveal = owner.animate(
  { opacity: 1, y: 0 },
  { duration: 300, delay: 80, ease: [0.2, 0, 0, 1] },
)
await reveal.finished

// Um press solto em uma spring. scale define scaleX e scaleY.
owner.animate({ scale: 1 }, { duration: 350, bounce: 0.35 })
owner.animate({ x: 240 }, 'bouncy')
```

<Clip name="desktop-springs-appkit" caption="macOS 26.6, AppKit, janela real: revelação agrupada após um delay, spring por nome, spring assumindo um botão em movimento, scale, suspend e resume do owner, a troca de reduced motion e meio time scale. O owner do Windows não aparece." />

- **Springs**: `'smooth'`, `'snappy'`, `'bouncy'`, `{ duration, bounce }` ou `{ stiffness, damping, mass }`. Uma spring que substitui um canal em execução parte do valor e da velocidade exibidos.
- **Tweens**: `duration` em milissegundos, com `ease` sendo qualquer nome de [easing do core](./transitions#tweens) ou uma tupla cubic-bezier `[x1, y1, x2, y2]`.
- **Tempo**: `delay`, e `repeat` de 0 a 1.000 com `repeatType` e `repeatDelay`. Desde a RC.21, `repeat: Infinity` reproduz um loop nativo. Os controladores de desktop rejeitam `type: 'gravity'`.
- **Valores**: um número, ou keyframes em que `null` representa o valor exibido. `scale` define os dois eixos; um `scaleX` ou `scaleY` explícito na mesma chamada prevalece.

| Configuração                 | Padrão                                                                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chamada agrupada sem curva   | `opacity`: tween de 300 ms com `easeOut`. Translação, escala e rotação: spring com stiffness 170, damping 26, mass 1. Listas de keyframes: tween de 300 ms com `easeOut`. |
| Chamada posicional sem curva | Tween de 240 ms com `easeOut`, sem mudança.                                                                                                                               |
| `delay`, `repeat`            | 0                                                                                                                                                                         |
| `timeScale`                  | 1                                                                                                                                                                         |
| `reducedMotion`              | `'user'`                                                                                                                                                                  |
| `origin`                     | `'center'`                                                                                                                                                                |

Com movimento reduzido, translação, escala e rotação saltam para os valores finais e a opacidade mantém sua duração, como em [mobile e Web](./configure). `reducedMotion: 'user'` segue a configuração do sistema e a observa enquanto o controlador existe: o AppKit escuta a notificação de acessibilidade do workspace e o Windows escuta `UISettings.AnimationsEnabledChanged`, e os dois leem a configuração de novo a cada `animate()`, `play()` e `resume()`. Uma mudança durante a reprodução conclui os canais espaciais em execução nos valores finais; a opacidade continua. `'always'` e `'never'` substituem a configuração. `reducedMotion: true` em uma chamada aplica todos os valores dela, inclusive a opacidade, sem reprodução.

Desde a 0.1.0-rc.20, uma mudança sem reprodução, por `reducedMotion: true` em uma chamada ou `duration` 0, pode ser seguida de uma animação no mesmo turno. A animação parte do valor posto, então uma view que já está na tela pode ser reposicionada e entrar em movimento sem esperar um quadro.

```ts
label.stringValue = '2'
owner.animate({ y: -36, opacity: 0 }, { reducedMotion: true })
owner.animate({ y: 0, opacity: 1 }, { duration: 420, ease: 'easeOut' })
```

O Core Animation só mostra uma mudança do modelo na camada de apresentação depois que a transação é confirmada. Enquanto nenhuma animação roda em uma propriedade, o AppKit lê o início na camada de modelo. Enquanto uma animação do Jolt ou do host roda na camada, ele lê a camada de apresentação, e as springs continuam assumindo o valor e a velocidade apresentados. O Windows não precisa disso: lê a propriedade XAML, que guarda o novo valor assim que é atribuída, e passa o início ao storyboard como primeiro quadro-chave.

<Clip name="desktop-instant-pose-appkit" caption="macOS 26.6, AppKit, janela real: cinco vezes, um número é posto abaixo do lugar e transparente e uma palavra à esquerda, e os dois voltam no mesmo turno. O owner do Windows não aparece." />

`benchmarks/desktop-motion/appkit-instant.mjs` repete o caso relatado em uma janela fora da tela no macOS 26.6, depois de uma mudança de frame. `animate('x', 40, { reducedMotion: true })` seguido de `animate('x', 0, { duration: 400 })` gera os quadros-chave 40, 32,06, 24,87… em vez de 0, 0. Um teste unitário do driver cobre as duas entradas. `windows-recipes.mjs` roda o mesmo par no workflow do Windows Server 2025; não foi executado em um host Windows local.

`timeScale` é uma opção do controlador: `0.5` reproduz os canais na metade da velocidade. `owner.configure({ timeScale, reducedMotion })` altera qualquer uma das duas; uma nova escala de tempo vale para os canais criados depois. O `configure()` do mobile não é compartilhado com as entradas de desktop.

`owner.suspend()` segura cada canal em execução no valor exibido e `owner.resume()` reproduz o tempo restante de cada um. Canais criados durante a suspensão esperam por `resume()`. Um controle pausado com `pause()` continua pausado. `finished` continua pendente enquanto um canal está seguro. `owner.stop()` cancela todos os canais, `owner.stop(['x', 'scale'])` cancela os listados, e `dispose()` cancela tudo e remove o observador do sistema.

Os casos de AppKit acima rodaram em uma janela real no macOS 26.6 com `benchmarks/desktop-motion/appkit-recipes.mjs`, lendo a camada de apresentação durante a reprodução. A redução durante a reprodução foi acionada com `configure({ reducedMotion: 'always' })`; a troca da configuração do sistema em si não foi automatizada. Os casos de Windows são cobertos por testes unitários do driver e rodam no workflow do Windows Server 2025 com `windows-recipes.mjs`; não foram executados em um host Windows local. Valores, gestos, layout e presença não fazem parte das entradas de desktop.

## SwiftUI {#swiftui-atlas}

Controle um Map do SwiftUI com `JoltMapCamera`. Latitude, longitude, direção e inclinação usam graus, e a distância usa metros. `JoltMap` informa a câmera apresentada e recebe valores para a anotação. Um novo voo parte da posição visível. Em cenas SceneKit existentes, `JoltSceneBinding` recebe nó, câmera, luz e material. A posição usa unidades da cena, os ângulos de Euler usam radianos, o campo de visão usa graus e a rugosidade varia de zero a um. Retenha o binding e os valores no escopo. A Apple descontinuou o SceneKit e recomenda RealityKit para novos projetos. Este adaptador atende apps com objetos SCNNode existentes. Renderizadores Web podem expor os canais numéricos com propriedades e grupos do escopo. [Documentação da Apple](https://developer.apple.com/documentation/scenekit).

```swift
let camera = try scope.retain(JoltMapCamera(initialPose))
try camera.fly(to: destination)
let binding = try scope.retain(JoltSceneBinding(node: node, camera: lens, light: light,
    material: material, values: [.yaw: angle, .intensity: intensity, .roughness: roughness]))
```

<Clip name="swiftui-atlas-ios" :autoplay="false" caption="Simulador de iOS · toque. Voo MapKit interrompido, anotação em movimento e objeto SceneKit com alterações de câmera e luz." />

<Clip name="swiftui-atlas-macos" :autoplay="false" caption="macOS · mouse. Voo MapKit interrompido, anotação em movimento e objeto SceneKit com alterações de câmera e luz." />

## Regiões de desktop na RC.21 {#desktop-regions}

As entradas AppKit e Windows agrupam os owners dos controles. Os intervalos de stagger e os tempos da sequência são em milissegundos. O grupo oferece `suspend()`, `resume()`, `stop()` e `finished`. O host descarta cada owner ao remover seu controle.

```ts
const arrival = stagger(cards, { opacity: [0, 1], y: [12, 0] }, { stagger: 60 })
const source = scrollSource(scrollView)
const enter = viewportEnter(source, cards, { opacity: [0, 1] }, { amount: 0.5 })
const unlink = scrollLinked(source, title, { opacity: [1, 0] }, { range: [0, 160] })
const unfollow = pointerFollow(pointerSource(panel), artwork, { x: 12, y: 8 })
```

Capture o layout antes de alterar os filhos e meça novamente depois do layout nativo. Mantenha a view que sai até `onExit`. Uma nova captura lê a translação em exibição. Para filhos do mesmo contêiner, use `layoutFrame(view)` no AppKit e `layoutFrame(element, Windows)` no Windows.

Passe um NSScrollView ou ScrollViewer para `scrollSource`. Deslocamentos e margens usam pontos no macOS e DIPs no Windows. A entrada é avaliada na rolagem ou em `refresh()`. A fração visível (`amount`) e as margens se aplicam a cada filho. Com `once: false`, sair e entrar pode repetir a animação. Só os filhos que entram juntos compartilham o stagger. A vinculação à rolagem recebe eventos enquanto a posição muda.

Com Reduzir Movimento, a repetição infinita fica no primeiro keyframe. Ocultar a janela ou suspender o owner pausa a repetição. O seguidor acompanha o ponteiro e volta ao repouso na saída. Chame as funções de limpeza ao remover a região.

<Clip name="desktop-region-appkit" caption="macOS 26.6.2, AppKit. Os itens entram em sequência, mudam de ordem, rolam, flutuam e seguem o mouse movido por script. O Windows tem um teste XAML separado." />

<Clip name="desktop-region-windows" caption="Windows Server 2025, XAML Islands. O CI rola e reordena a lista, pausa um loop nativo e injeta eventos de caneta sobre a região azul." />

## Valores, presença e entrada no AppKit {#appkit-values-presence}

Um motion value controla uma ou mais propriedades. Vinculá-lo interrompe a animação anterior na propriedade. Iniciar outra animação solta esse vínculo. `springValue` acompanha a origem preservando a velocidade. `to(input, output)` mapeia intervalos numéricos. Passe uma view para acompanhar a janela. Springs e decay com limites compartilham o display link do macOS 14 ou posterior enquanto há movimento. Reduzir Movimento coloca o valor no destino. Descarte valores e followers ao remover a view.

```ts
const source = motionValue(0, { view })
const follower = springValue(source, { view, duration: 420, bounce: 0.2 })
const off = bind(owner, { x: follower, opacity: follower.to([0, 100], [0.5, 1]) })
source.set(100)
const coast = source.decay(260, { bounds: [0, 160] })
```

Use `presence(owner, { enter, exit, onRemove })` para mostrar ou ocultar uma view. Mostrá-la durante a saída cancela a remoção pendente. Passe um preset ou uma receita de `createPreset` a `owner.animate`. Propriedades incompatíveis são rejeitadas antes da reprodução.

<Clip name="appkit-values-presence" caption="macOS 26.6.2, AppKit. Alterações por script movem um follower e acionam o decay limitado. O botão reaparece durante a saída e é ocultado após uma saída completa." />

Use `interactionSurface(owner, { pressed, hover })` para animar um NSControl. Chame `dispose()` ao remover a view. `press(owner, values)` devolve uma função de limpeza. Com Reduzir Movimento, o controle preserva a ação nativa e dispensa a mudança de escala.

<Clip name="appkit-press-hover" caption="macOS 26.6.2, NSButton. O mouse e a barra de espaço acionam o botão. Desabilitar o botão impede a ação e removê-lo encerra o hover." />

### Gestos do trackpad e retorno tátil {#appkit-trackpad}

Use `drag(owner, { axis, bounds, snap })`, `pinch(owner, [minScale, maxScale])` e `rotate(owner)` na view. A translação usa pontos do AppKit e a rotação usa graus. Cada chamada devolve uma função de limpeza. Em um evento de pressão, `haptic('medium', { view, event })` solicita o pulso e devolve o estado da solicitação.

<Clip name="appkit-trackpad-gestures" caption="macOS 26.6.2. Pinça e rotação em um trackpad físico Force Touch. O app recebeu a pressão e solicitou o retorno tátil. O participante confirmou o teste no Mac. O vídeo não registra a sensação do pulso." />

<Clip name="appkit-drag" caption="macOS 26.6.2, AppKit. Um mouse movido por script arrasta o cartão até os dois limites. Ele encaixa ao soltar e o botão interno recebe o clique." />

### Texto, carregamento e superfícies {#appkit-surfaces}

`animateText(field, { by: 'word' })` anima trechos de texto. Use `pause()` e `play()` para pausar e retomar, ou `replay()` para repetir. `rollTo(field, value)` usa dígitos de largura fixa. `gradientText(field, { colors })` permite passar um brilho pelas letras. As cores aceitam ARGB numérico e hexadecimal CSS. A camada também anima cantos, bordas, sombras, cores e rotações em perspectiva, em graus.

<Clip name="appkit-type-and-style" caption="macOS 26.6.2, AppKit. Entrada de palavras e letras, interrupção do contador e brilho nas letras. O cartão pausa durante a transição. A janela passa do tema claro ao escuro." />

`shimmer(view)`, `loader(view, { style })`, `particles(view)` e `confetti(view)` devolvem funções de limpeza com pausa e suspensão independentes. `reveal` e `conceal` usam uma máscara circular. Os efeitos acompanham a janela e a preferência Reduzir Movimento.

<Clip name="appkit-loading" caption="macOS 26.6.2, AppKit. Placeholder, loaders de pontos, barras e anel, indicadores estáticos com movimento reduzido, máscara circular, partículas e confete." />

`gradient` anima cores e ângulo. `blur` recebe um raio em pontos. `shape` desenha caminhos SVG e interpola comandos compatíveis. `imageEffect` recebe uma NSImageView carregada e oferece ondulação, distorção e dissolução. Passe uma segunda imagem para dissolver. `liquid` deforma a imagem atual. Chame `dispose()` para restaurar a superfície.

<Clip name="appkit-surfaces" caption="macOS 26.6.2, AppKit. Rotação do gradiente, raio de blur, desenho e interpolação do traçado e filtros Core Image sobre imagens carregadas. Reprodução por script." />

### MapKit e SceneKit {#appkit-map-scene}

Use `propertyGroup({ camera, pose })` para validar as duas propriedades antes de aplicar a mudança. Passe todos os membros nomeados a `set` ou `animate`.

`mapKitCamera(map)` usa latitude, longitude, altitude em metros, inclinação e rumo. `sceneKitPose(node, scnView)` controla posição e orientação por quaternion. Passe a NSView que contém o alvo quando ele não tem janela. Libere as propriedades ao remover os alvos. A Apple mantém o SceneKit para apps existentes. [WWDC25](https://developer.apple.com/videos/play/wwdc2025/288/)

<Clip name="appkit-map-scene" caption="macOS 26.6.2, AppKit. A câmera se aproxima de São Francisco enquanto um cubo muda de orientação, material e enquadramento no SceneKit. Animação por script em uma janela nativa." />

### Interação, tempo e ciclo de vida da janela {#appkit-window-interactions}

Instale `reorder(owner, { key, rows, onCommit, scrollView })` em uma linha. Devolva a ordem atual em `rows()` e altere o modelo uma vez em `onCommit`. A linha oferece ações de acessibilidade para subir e descer. `dropZones(owner, { targets, onDrop })` compara views na mesma janela e devolve um item recusado à origem. Use `request(id)` como alternativa de teclado.

<Clip name="appkit-lists" caption="macOS 26.6.2, AppKit. Um mouse movido por script reordena uma linha e testa um drop recusado e outro aceito. A demo também aciona o comando de subir." />

`seekableTimeline(steps, { paused: true })` aceita etapas finitas. Defina `progress` entre 0 e 1 e chame `play()`. `withTimelineCues` coordena os efeitos com a reprodução. `animateSize` altera o frame real. `sharedElement(source, destination)` usa uma cópia visual na mesma janela para `present()` e `dismiss()`. Use `seek(ms)` para ir a uma posição em milissegundos. Assine `progressValue` para acompanhar a reprodução e as mudanças de posição.

<Clip name="appkit-timeline-layout" caption="macOS 26.6.2, AppKit. Dois tracks avançam juntos, um cue marca o segundo item e seu frame cresce. O elemento compartilhado inverte o sentido no meio da animação e o estado nomeado pausa e retoma." />

Passe a alteração do modelo a `tableChanges` ou `collectionChanges` para manter o lote nativo e a fonte de dados em acordo. O app configura as células reutilizadas e gerencia seus recursos.

<Clip name="appkit-table-collection" caption="macOS 26.6.2, AppKit. Inserção, movimento e remoção por script de linhas e itens nativos de coleção." />

`scrollHeader` lê a posição em pontos. Chame `remeasure` quando mudar a geometria. `bottomSheet` compartilha o gesto com a rolagem interna e aceita pontos, percentuais e a altura do conteúdo. `interactiveNavigation` recebe a rolagem horizontal por fases e confirma o histórico ao terminar a transição. Use `scrollToTop()` para expandir o cabeçalho. Passe o controlador `incoming` a `interactiveNavigation` para animar a tela de destino junto com a de saída.

<Clip name="appkit-containers" caption="macOS 26.6.2, AppKit. Rolagem e arrasto por script encolhem o header, mudam a altura da sheet e a fecham com Escape. A navegação é cancelada e depois concluída." />

Um controlador AppKit independente pausa animações finitas e em loop quando a janela é minimizada, fica encoberta ou o app é ocultado. Ao voltar, ele preserva a pausa manual.

`motionScope(view).own(resource)` controla a atividade e a liberação de recursos. Use `configure({ timeScale, reducedMotion })` para os padrões do AppKit e `motionBehaviors` para comportamentos exclusivos. Passe `haptic: 'light'` na transição para solicitar retorno na chegada. O pulso requer contato com pressão, janela ativa e movimento habilitado. Os estilos light, medium e heavy correspondem aos padrões generic, alignment e level change.

<Clip name="appkit-window-activity" caption="macOS 26.6.2, AppKit. A janela é minimizada e restaurada por script. O vídeo fica escuro enquanto ela está fora da tela. O botão superior retoma sozinho. O de baixo mantém a pausa manual até a chamada a play." />

## Repetição quando a view sai da janela {#desktop-detachment}

Na RC.21, AppKit e XAML já aceitam `repeat: Infinity`. A mudança da RC.22 pausa a animação nativa também quando a view sai de uma janela que continua visível. Reinserir a view retoma a passagem em andamento. Uma pausa manual sobrevive à remoção. Cancelar durante a pausa resolve `finished` como false. Reduzir Movimento acomoda o loop e libera a reprodução nativa.

<Clip name="desktop-repeat-appkit" :autoplay="false" caption="macOS · AppKit. Uma linha repete, pausa, sai da janela durante uma mola e volta. A demo então cancela o handle pausado." />

<Clip name="desktop-repeat-windows" :autoplay="false" caption="Windows · XAML. Uma linha repete, pausa, sai da janela durante uma mola e volta. A demo então cancela o handle pausado." />
