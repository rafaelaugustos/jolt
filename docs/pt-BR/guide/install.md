# Instalação

**O Jolt 0.1.3 é estável para Web e NativeScript.** O npm usa `latest` por padrão. A tag `next` fica reservada para pré-lançamentos. Para fixar esta versão no `package.json`, execute

```sh
npm install --save-exact @rafaelaugusto/jolt@0.1.3
```

Se você usa a RC.30, mantenha os imports. Confira [o que mudou](./release-history#stable-010) e os [limites por plataforma](./not-there-yet#current-limits).

## Entradas Web {#experimental-web-candidate}

Use `@rafaelaugusto/jolt/web` para elementos HTML. Uma aplicação Web sem framework precisa apenas do Jolt. Para a [integração com Vue no DOM](./web-vue), use `@rafaelaugusto/jolt/web/vue` e instale o Vue 3.5 ou superior da série 3.x se necessário.

```sh
npm install vue@^3.5.0
```

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

// O import é seguro em SSR. Crie o contexto após a montagem no navegador.
const card = document.querySelector<HTMLElement>('.card')
if (card) {
  const motion = createWebRuntime(document)
  try {
    await motion.animate(card, { x: 120, opacity: 1 }, 'snappy').finished
  } finally {
    motion.dispose()
  }
}
```

## NativeScript {#nativescript}

Para views nativas, importe `@rafaelaugusto/jolt` com `@nativescript/core` 8.9 ou superior. O [NativeScript-Vue](./vue) usa `@rafaelaugusto/jolt/vue`. Recompile o app iOS ou Android depois de instalar ou atualizar para incluir os recursos nativos no binário.

Se usar os [adaptadores de propriedades nativas externas](./native-properties), instale os dois pacotes na mesma versão antes de recompilar.

```sh
npm install --save-exact @rafaelaugusto/jolt@0.1.3 @rafaelaugusto/jolt-native@0.1.3
```

## SwiftUI e NitroUI {#swiftui-nitroui}

Para usar [SwiftUI (Beta)](./swiftui) de forma independente, selecione `JoltSwiftUI` na versão `0.1.3` no Swift Package Manager. O [NitroUI (Beta)](./nitro) tem distribuição e versão próprias.

## Pontos de entrada {#entries}

Todos os entries que o `package.json` exporta estão listados aqui.

| Import                                           | Onde roda                     | O que oferece e exige                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@rafaelaugusto/jolt`                            | NativeScript                  | A API principal; exige `@nativescript/core >=8.9.0`.                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/vue`                        | NativeScript-Vue              | [Diretivas, composables e componentes de transição](./vue); também exige `nativescript-vue >=3.0.0`.                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/engine`                     | NativeScript                  | [`fullEngine`](./install#full-engine): camadas, caminhos, a opção `haptic` e decorações em `animate()`.                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/gestures`                   | NativeScript                  | [Pan, pinça e rotação](./gestures), `gestureRelations` e `scrollHandoff`.                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/interaction`                | NativeScript                  | [Grafos de interação](./interaction-graphs) declarativos executados nativamente por `interaction`.                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/appkit`                     | macOS AppKit                  | [`appKitMotion`](./native-properties#desktop-motion); experimental, carregado pelo `@nativescript/macos-node-api`.                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/windows`                    | Windows XAML                  | [`windowsMotion`](./native-properties#desktop-motion); experimental, carregado pelo `@nativescript/windows-napi`.                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/native`                     | NativeScript                  | [Registro e adapters de propriedades nativas](./native-properties); os adapters compilados vêm do `@rafaelaugusto/jolt-native`.                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/bottom-sheet`               | NativeScript                  | [`bottomSheet`](./bottom-sheet).                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/reorder`                    | NativeScript                  | [`reorder`](./reorder) e seus adapters de lista.                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/shared-layout`              | NativeScript                  | [`sharedLayout`](./shared-layout).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/testing`                    | NativeScript, testes          | [Traces de interação e replay](./interaction-replay).                                                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/testing/native`             | NativeScript, testes          | [Driver controlado e adapters nativos de replay](./interaction-replay).                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/inspector`                  | NativeScript, desenvolvimento | [`createMotionInspector`](./motion-inspector).                                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/shared-navigation`          | NativeScript                  | [`sharedNavigation`](./shared-navigation), [`sharedNavigationEntry`](./shared-gestures) e [`resolveListTarget`](./return-targets).                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/interactive-navigation`     | NativeScript                  | [`interactiveNavigation`](./interactive-navigation), o swipe de borda do iOS, e `interactiveModal`.                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/predictive-back`            | NativeScript, Android 14+     | [`predictiveBack`](./predictive-back).                                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/sensors`                    | NativeScript                  | [`sensor`](./device-sensors).                                                                                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/physics`                    | NativeScript                  | [`physicsWorld`](./circle-physics).                                                                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/shapes`                     | NativeScript                  | [`shape` e `drawBatch`](./shapes).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/rig`                        | NativeScript                  | [`rig2d`](./native-composition).                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/blur`                       | NativeScript                  | [`blur`](./blur).                                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/glass`                      | NativeScript, iOS 26          | [`GlassContainer` e `GlassView`](./glass).                                                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web`                        | DOM do navegador              | [Runtime imperativo](./web-runtime); não exige instalar NativeScript, Vue ou React.                                                                                                                                                                                                                                               |
| `@rafaelaugusto/jolt/web/blur`                   | DOM do navegador              | [`blur`](./web-surfaces)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/bottom-sheet`           | DOM do navegador              | [`bottomSheet`](./web-platforms)                                                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/diagnostics`            | DOM do navegador              | [`diagnostics`](./web-interactions), [`inspect`](./web-interactions#inspect)                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/effects`                | DOM do navegador              | [`conceal`](./web-effects), [`confetti`](./web-effects), [`gradient`](./web-effects), [`gradientText`](./web-effects), [`imageEffect`](./web-effects), [`liquid`](./web-effects), [`loader`](./web-effects), [`particles`](./web-effects), [`reveal`](./web-effects), [`shimmer`](./web-effects), [`symbolEffect`](./web-effects) |
| `@rafaelaugusto/jolt/web/engine`                 | DOM do navegador              | [`fullEngine`](./web-runtime#full-engine)                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/gesture-sheet`          | DOM do navegador              | [`bottomSheet`](./web-native-scrolling#entries) só com gestos de ponteiro                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/value-drag`             | DOM do navegador              | [`dragValue`](./web-gestures#drag)                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/gestures`               | DOM do navegador              | [`drag`](./web-gestures), [`dropZones`](./web-gestures), [`gestures`](./web-gestures), [`pointerFollow`](./web-gestures)                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/interaction`            | DOM do navegador              | [Grafos de interação](./interaction-graphs#web) declarativos executados por `interaction` no runtime.                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/glass`                  | DOM do navegador              | [`glass`](./web-parity)                                                                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/haptics`                | DOM do navegador              | [`haptic`](./web-parity)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/interactive-navigation` | DOM do navegador              | [`interactiveModal`](./web-platforms), [`interactiveNavigation`](./web-platforms)                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/keyboard`               | DOM do navegador              | [`followKeyboard`](./web-platforms), [`onKeyboard`](./web-platforms)                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/layout`                 | DOM do navegador              | [`animateLayout`](./web-visual), [`animateSize`](./web-visual)                                                                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/web/lists`                  | DOM do navegador              | [`animateItems`](./web-collections), [`listChanges`](./web-collections)                                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/physics`                | DOM do navegador              | [`decay`](./web-orchestration), [`physicsWorld`](./web-orchestration)                                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/press`                  | DOM do navegador              | [`press`](./web-press)                                                                                                                                                                                                                                                                                                            |
| `@rafaelaugusto/jolt/web/property`               | DOM do navegador              | [`property`](./portable-foundations), [`propertyGroup`](./portable-foundations), [`renderActivity`](./portable-foundations)                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/reorder`                | DOM do navegador              | [`reorder`](./web-gestures)                                                                                                                                                                                                                                                                                                       |
| `@rafaelaugusto/jolt/web/rig`                    | DOM do navegador              | [`rig2d`](./portable-composition)                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/scroll`                 | DOM do navegador              | [`scrollHeader`](./web-support), [`scrollLinked`](./web-support), [`scrollValue`](./web-support), [`viewportEnter`](./web-support)                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/scroll-sheet`           | DOM do navegador              | [`bottomSheet`](./web-native-scrolling#entries) só com rolagem nativa, sem o engine Web                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/web/scroll-snap`            | DOM do navegador              | [`carousel`](./web-native-scrolling#carousel), [`swipeToDismiss`](./web-native-scrolling#swipe)                                                                                                                                                                                                                                   |
| `@rafaelaugusto/jolt/web/sensors`                | DOM do navegador              | [`sensor`](./web-parity)                                                                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/shapes`                 | DOM do navegador              | [`drawBatch`](./portable-foundations), [`shape`](./portable-foundations)                                                                                                                                                                                                                                                          |
| `@rafaelaugusto/jolt/web/shared-layout`          | DOM do navegador              | [`sharedLayout`](./web-interactions)                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/shared-navigation`      | DOM do navegador              | [`sharedNavigation`](./web-platforms), [`sharedNavigationEntry`](./web-platforms)                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/states`                 | DOM do navegador              | [`motionBehaviors`](./portable-composition), [`motionStates`](./portable-composition)                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/stroke`                 | DOM do navegador              | [`drawPath`](./web-orchestration)                                                                                                                                                                                                                                                                                                 |
| `@rafaelaugusto/jolt/web/text`                   | DOM do navegador              | [`animateText`](./web-effects), [`rollTo`](./web-effects)                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/timeline`               | DOM do navegador              | [`seekableTimeline`](./web-visual), [`timeline`](./web-orchestration#groups), [`withTimelineCues`](./web-visual)                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/web/values`                 | DOM do navegador              | [`bind`](./web-dynamic), [`motionValue`](./web-dynamic), [`playbackProgress`](./web-dynamic), [`springValue`](./web-dynamic)                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/zoom`                   | DOM do navegador              | [`zoomable`](./web-parity)                                                                                                                                                                                                                                                                                                        |
| `@rafaelaugusto/jolt/web/vue`                    | Vue 3 DOM                     | [Vue Web](./web-vue); exige `vue ^3.5.0`.                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/react`                      | React NativeScript            | [`useAnimate` e `usePress`](./frameworks); exige `react`.                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/svelte`                     | Svelte Native                 | [Actions `animate` e `press`](./frameworks); exige `svelte`.                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/solid`                      | Solid com DOMiNATIVE          | [Diretivas `animate` e `press`](./frameworks); exige `solid-js`.                                                                                                                                                                                                                                                                  |
| `@rafaelaugusto/jolt/angular`                    | NativeScript Angular          | [Diretivas de animação, press e presença](./frameworks); exige `@angular/core ^22.2.4`.                                                                                                                                                                                                                                           |
| `@rafaelaugusto/jolt/audio`                      | NativeScript                  | [`audioCue`](./interaction-depth).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/scene`                      | Web, NativeScript, Node       | Amostra um documento de movimento inteiro em qualquer instante: [`createScene`](./sampled-scenes).                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/scene/stage`                | Web, NativeScript, Node       | Dirige uma cena amostrada com seguidores, regras espaciais, câmera e áudio: [`stageScene`](./directed-scenes).                                                                                                                                                                                                                    |
| `@rafaelaugusto/jolt/scene/record`               | Web, NativeScript, Node       | Transforma valores capturados em um documento de movimento editável: [`createRecorder`](./motion-recording).                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/audio`                  | DOM do navegador              | [`audioCue`](./interaction-depth).                                                                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/web/record`                 | DOM do navegador              | Grava o que os elementos do DOM fazem: [`recordElements`](./motion-recording#web).                                                                                                                                                                                                                                                |
| `@rafaelaugusto/jolt/vite`                       | Build (Node)                  | Plugin [`jolt`](./compile) do Vite: `v-motion` para CSS, chamadas estáticas de `animate()` sem o runtime.                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/webpack`                    | Build (Node)                  | [`JoltWebpackPlugin`](./compile) para Web e NativeScript.                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/compiler`                   | Build (Node)                  | [Funções do compilador](./compile) usadas pelos plugins, como `planWebMotion` e `nativeCurveTables`.                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/compiled`                   | NativeScript                  | [`registerCurveTables`](./compile), chamada pelo módulo que o plugin do webpack gera.                                                                                                                                                                                                                                             |
| `@rafaelaugusto/jolt/web/compiled`               | DOM do navegador              | [`play`, `compiledRuntime` e `inViewFallback`](./compile), importados pelo código compilado.                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/inspector`              | Navegador, desenvolvimento    | [`createMotionInspector`](./portable-tools).                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/testing`                | Navegador, testes             | [Traces e replay](./portable-tools).                                                                                                                                                                                                                                                                                              |
| `@rafaelaugusto/jolt/web/react`                  | React DOM                     | [Hooks](./web-frameworks); exige `react`.                                                                                                                                                                                                                                                                                         |
| `@rafaelaugusto/jolt/web/angular`                | Angular                       | [Diretivas](./web-frameworks); exige `@angular/core ^22.2.4`.                                                                                                                                                                                                                                                                     |
| `@rafaelaugusto/jolt/web/svelte`                 | Svelte                        | [Actions](./web-frameworks); exige `svelte`.                                                                                                                                                                                                                                                                                      |
| `@rafaelaugusto/jolt/web/solid`                  | Solid                         | [Diretivas](./web-frameworks); exige `solid-js`.                                                                                                                                                                                                                                                                                  |

As faixas de peers e os pares de frameworks testados estão em [compatibilidade de versões dos frameworks](#framework-versions).

NativeScript e NativeScript-Vue são peers opcionais no pacote para que o consumidor Web não os instale. Continuam obrigatórios nas respectivas entradas nativas. Peers ausentes geram erros de resolução citando `@nativescript/core` ou `nativescript-vue`; instale a dependência indicada no app nativo. O app Web deve importar `/web`, inclusive em SSR. A raiz e `/vue` não trocam de plataforma automaticamente.

As entradas de desktop não têm peer dependency. `appKitMotion(view, options?)` usa os globais de AppKit e QuartzCore do host, e `windowsMotion(element, Windows, options?)` recebe o namespace `Windows` como argumento; os runtimes testados são `@nativescript/macos-node-api 0.5.0-beta.0` e `@nativescript/windows-napi 1.0.0-beta.20`. As duas usam `timeScale: 1`, `reducedMotion: 'user'` e `origin: 'center'` por padrão; a [referência da API](./api#desktop-entries) lista os padrões das transições.

A API Web expõe um runtime por documento com playback finito, movimento contínuo, scroll e tipos, sem registro de drivers, diagnósticos internos ou referências portáteis de componentes. `/core` e caminhos internos não são exportados; todo entry importável está na [tabela acima](#entries). A API browser exige tipos DOM; suas declarações alcançáveis não exigem globals nativos. Coordenadas usam pixels CSS, rotação usa graus e escala usa fatores. Veja [playback Web finito](./web-runtime) para capacidades, cleanup e limites de controle do CSS.

Os [checks do pacote instalado](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/package-consumers.md) cobrem Vite em desenvolvimento/produção, SSR, tipos NodeNext/Bundler e as entradas nativas existentes. A entrada Vue Web opcional tem consumidor próprio do tarball, com tipos, SSR direto/Vite, enter/leave e pressão reais em desenvolvimento e produção.

## Núcleo e motor completo {#full-engine}

`animate()`, `set()`, `stop()`, presets, molas, sequências e timelines de `@rafaelaugusto/jolt` rodam no núcleo: translação, escala, rotação, opacidade e cores. [Camadas](./layers), [caminhos](./paths), a [opção `haptic`](./haptics) e [cantos, bordas e sombras](./decorations) rodam no motor completo. Chame `fullEngine()` uma vez, antes da primeira animação que os usa:

```ts
import { fullEngine } from '@rafaelaugusto/jolt/engine'

fullEngine()
animate(card, { borderRadius: 24 }, { haptic: 'light' })
```

Sem ele, essas opções lançam um erro que cita `fullEngine()`, antes de interromper o que já está tocando. `haptic()` sob demanda, `press()` e as outras entradas funcionam sem ele; uma camada, uma decoração ou a opção `haptic` passadas a `press()`, e um motion value ligado a uma decoração, ainda precisam dele.

Uma chamada de `animate()` ocupa 18,5 KB gzip no iOS e 17,2 KB no Android, antes eram 30,2 KB, e o motor completo soma cerca de 9 KB. Os bundlers do NativeScript definem `__ANDROID__`, o que deixa o driver da outra plataforma fora do build. Um bundler que não o define mantém os dois drivers: 21,6 KB.

`press()`, motion values e movimento ligado ao scroll também rodam sem o motor completo. As fixtures de tamanho em `benchmarks/size/fixtures` medem cada uso com `npm run size:check`, em KB gzip para iOS, Android e um build que mantém os dois drivers. Os adaptadores de framework alcançavam o código de todos os recursos pelos seus escopos de motion privados, e o módulo de valores por uma checagem de tipo, então um componente com um único press pagava por tudo:

| Uso                                       | Fixture                |              Agora |              Antes |
| ----------------------------------------- | ---------------------- | -----------------: | -----------------: |
| `press(button, { scale: 0.96 })`          | `native-press`         | 20,4 / 19,4 / 23,9 | 20,4 / 19,4 / 23,8 |
| `motionValue`, `springValue` e `bind`     | `native-values`        | 28,9 / 27,9 / 32,3 | 28,8 / 27,9 / 32,2 |
| Uma barra de progresso com `scrollLinked` | `native-scroll`        | 33,5 / 32,6 / 37,0 | 33,5 / 32,6 / 36,9 |
| `v-press` de `@rafaelaugusto/jolt/vue`    | `native-vue-press`     |               24,2 |               59,1 |
| `useMotionValue` e `useBinding`           | `native-vue-values`    |               32,6 |               61,7 |
| `useScrollValue` e `useBinding`           | `native-vue-scroll`    |               33,5 |               62,8 |
| `usePress` de `@rafaelaugusto/jolt/react` | `native-react-press`   |               25,0 |               58,5 |
| A action `press` do Svelte                | `native-svelte-press`  |               24,9 |               58,3 |
| A diretiva `press` do Solid               | `native-solid-press`   |               25,0 |               58,5 |
| `JoltPressDirective`                      | `native-angular-press` |               25,9 |               59,3 |

### Atualizando {#upgrading}

Apps que usam camadas, `path`, a opção `haptic` ou propriedades de decoração acrescentam as duas linhas acima à inicialização, por exemplo em `app.ts`. Nada mais muda.

## ProMotion no iOS

No iOS 15 ou mais novo, o Jolt solicita até 120 Hz para suas animações nativas, respeitando o limite da tela da view. Para permitir taxas acima de 60 Hz no iPhone, adicione isto dentro do `<dict>` principal de `App_Resources/iOS/Info.plist` e recompile o app:

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

É uma preferência, não uma taxa fixa. O iOS pode escolher uma taxa menor por economia de energia, temperatura ou ajustes de acessibilidade. Versões anteriores do iOS mantêm o comportamento existente, e telas de 60 Hz recebem uma preferência de 60 Hz. Veja o [guia de ProMotion da Apple](https://developer.apple.com/documentation/quartzcore/optimizing-iphone-and-ipad-apps-to-support-promotion-displays).

Amostras da curva e frames da tela são coisas diferentes: o Core Animation interpola entre as amostras do Jolt na taxa escolhida pela tela. Renderizar a 120 Hz, por si só, não exige mais amostras.

Loops lentos e fades não precisam da taxa máxima. [`configure({ frameRate: 'motion' })`](./configure#frame-rate) faz cada animação pedir 60 ou 30 Hz quando o movimento permite.

## Primeira animação

```vue
<script setup lang="ts">
import { ref } from 'nativescript-vue'
import { animate } from '@rafaelaugusto/jolt'

const card = ref()
const open = () => animate(card.value, 'popIn')
</script>

<template>
  <GridLayout ref="card" @tap="open" />
</template>
```

## O app de demonstração

O repositório traz um app NativeScript-Vue em [`demo/`](https://github.com/rafaelaugustos/jolt/tree/main/demo) com todos os presets, os três springs numa bola que você pode interromper, stagger, efeitos de press, loops e uma sequência na abertura.

Com o [NativeScript CLI](https://docs.nativescript.org/setup/) instalado:

```sh
npm install
npm run dev        # compila o Jolt em modo watch

cd demo
npm install
ns run ios         # ou: ns run android
```

## Compatibilidade de versões dos frameworks {#framework-versions}

As dependências opcionais aceitam Solid `^1.9.18 || ^2.0.0` e Svelte `^4.2.20 || ^5.0.0`. Escolha a integração conforme as combinações testadas abaixo.

| Consumidor                            | Combinação testada                                                                                                 | Entrada suportada                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Solid Native 2, API imperativa        | Solid 2.0.0, renderer community 2.0.1, DOMiNATIVE 0.1.3, universal/compiler 2.0.0, NativeScript 9.1.3; Node 22.12+ | `@rafaelaugusto/jolt` e subentradas nativas; o componente controla o descarte        |
| Svelte Native estável, API imperativa | Svelte 4.2.20, renderer community 1.0.32, NativeScript 8.9.9                                                       | `@rafaelaugusto/jolt` e subentradas nativas                                          |
| Svelte 4 sem o renderer               | Svelte 4.2.20 e NativeScript 9.1.3                                                                                 | A instalação imperativa normal também passa                                          |
| Bindings nativos                      | Solid 1.9.18; Svelte 4.2.20                                                                                        | `/solid` mantém o ciclo de vida do Solid 1; `/svelte` mantém suas actions nativas    |
| Bindings Web                          | Solid 1.9.18; Svelte 5.57.3                                                                                        | `/web/solid` e `/web/svelte`; o range maior do pacote não amplia essa matriz testada |

O Solid 2 mudou o contrato dos efeitos. `/solid` e `/web/solid` rejeitam esse runtime antes de criar recursos dos bindings, indicando a API imperativa nativa ou Web. Esta correção de instalação não porta os bindings Solid. O Svelte Native 1.0.32 fixa Core 8.9.9; sua compatibilidade com Core 9 pertence ao renderer e é independente dos peers do Jolt.

As fixtures empacotadas usam resolução npm normal, verificam os tipos imperativos e geram bundles de produção iOS/Android sem carregar bindings Jolt não usados. Isso não estabelece aceite de runtime dos novos renderers. As gravações existentes mantêm suas versões e plataformas originais. Consulte o [relatório de aceite do pacote](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/native-peers.md).
