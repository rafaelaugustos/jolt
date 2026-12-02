# Instalação

```sh
npm install @rafaelaugusto/jolt@next
```

A RC.6 inclui [movimento contínuo na Web](./web-dynamic), com valores, followers e drag/snap, além de [mapeamentos numéricos, atualização de geometria e scroll vertical](./web-support). As APIs Web continuam experimentais.

Este guia cobre a **0.1.0-rc.18.4**. As versões candidatas usam a tag `next`. O escopo nativo da 0.1.0 está congelado enquanto continuam as validações de compatibilidade e de release. Consumidores NativeScript exigem `@nativescript/core` 8.9 ou mais novo. Não depende de framework: recebe uma view, ou um elemento que contém uma, então funciona com NativeScript-Vue, Angular, Svelte ou NativeScript puro. Apps NativeScript-Vue também podem importar `@rafaelaugusto/jolt/vue` para [diretivas e um componente de transição](./vue).

O Jolt inclui helpers nativos no iOS e no Android. Recompile o app nativo após instalar ou atualizar o Jolt; uma atualização só de JavaScript não instala código nativo.

A candidata atual é **0.1.0-rc.18.4**. Para fixá-la, use `npm install @rafaelaugusto/jolt@0.1.0-rc.18.4`. Para [adaptadores de propriedades nativas externas](./native-properties), instale também `@rafaelaugusto/jolt-native@0.1.0-rc.18.4` e recompile o aplicativo nativo.

## Entradas Web experimentais {#experimental-web-candidate}

A partir da **0.1.0-rc.5**, o pacote inclui as entradas experimentais `/web` e `/web/vue`. Instale a candidata publicada diretamente; adicione Vue somente ao usar o adapter Vue DOM. O import raiz e `/vue` continuam sendo entradas nativas.

```sh
npm install @rafaelaugusto/jolt@0.1.0-rc.18.4
# Somente para o adapter Vue DOM opcional:
npm install vue@^3.5.0
```

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

// O import é seguro em SSR. Crie o contexto após a montagem no navegador.
const motion = createWebRuntime(document)
const animation = motion.animate(card, { x: 120, opacity: 1 }, 'snappy')
await animation.finished
motion.dispose() // libere ao encerrar a aplicação ou desmontar o componente
```

| Import                        | Plataforma e dependências                                                                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `@rafaelaugusto/jolt`         | NativeScript; exige `@nativescript/core >=8.9.0`.                                                                                            |
| `@rafaelaugusto/jolt/native`  | Adapters de propriedades nativas; exige NativeScript.                                                                                        |
| `@rafaelaugusto/jolt/vue`     | NativeScript-Vue; também exige `nativescript-vue >=3.0.0`.                                                                                   |
| `@rafaelaugusto/jolt/web`     | Runtime DOM imperativo; não exige instalar NativeScript, Vue ou React.                                                                       |
| `@rafaelaugusto/jolt/web/vue` | Adapter Vue DOM opcional; exige `vue ^3.5.0`. Veja [Vue Web](./web-vue).                                                                     |
| `@rafaelaugusto/jolt/appkit`  | Controlador AppKit experimental; o host carrega AppKit e QuartzCore. Veja [animação no desktop](./native-properties#desktop-motion).         |
| `@rafaelaugusto/jolt/windows` | Controlador Windows XAML experimental; o host passa seu namespace `Windows`. Veja [animação no desktop](./native-properties#desktop-motion). |

NativeScript e NativeScript-Vue são peers opcionais no pacote para que o consumidor Web não os instale. Continuam obrigatórios nas respectivas entradas nativas. Peers ausentes geram erros de resolução citando `@nativescript/core` ou `nativescript-vue`; instale a dependência indicada no app nativo. O app Web deve importar `/web`, inclusive em SSR. A raiz e `/vue` não trocam de plataforma automaticamente.

As entradas de desktop não têm peer dependency. `appKitMotion(view, options?)` usa os globais de AppKit e QuartzCore do host, e `windowsMotion(element, Windows, options?)` recebe o namespace `Windows` como argumento; os runtimes testados são `@nativescript/macos-node-api 0.5.0-beta.0` e `@nativescript/windows-napi 1.0.0-beta.20`. As duas usam `timeScale: 1` e `reducedMotion: 'user'` por padrão; a [referência da API](./api#desktop-entries) lista os padrões das transições.

A API Web é experimental: expõe um runtime por documento com playback finito, movimento contínuo, scroll e tipos, sem registro de drivers, diagnósticos internos ou referências portáteis de componentes. `/core`, caminhos internos e `/web/react` não são exportados. A API browser exige tipos DOM; suas declarações alcançáveis não exigem globals nativos. Coordenadas usam pixels CSS, rotação usa graus e escala usa fatores. Veja [playback Web finito](./web-runtime) para capacidades, cleanup e limites de controle do CSS.

Os [checks do pacote instalado](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/package-consumers.md) cobrem Vite em desenvolvimento/produção, SSR, tipos NodeNext/Bundler e as entradas nativas existentes. A entrada Vue Web opcional tem consumidor próprio do tarball, com tipos, SSR direto/Vite, enter/leave e pressão reais em desenvolvimento e produção.

## ProMotion no iOS

No iOS 15 ou mais novo, o Jolt solicita até 120 Hz para suas animações nativas, respeitando o limite da tela da view. Para permitir taxas acima de 60 Hz no iPhone, adicione isto dentro do `<dict>` principal de `App_Resources/iOS/Info.plist` e recompile o app:

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

É uma preferência, não uma taxa fixa. O iOS pode escolher uma taxa menor por economia de energia, temperatura ou ajustes de acessibilidade. Versões anteriores do iOS mantêm o comportamento existente, e telas de 60 Hz recebem uma preferência de 60 Hz. Veja o [guia de ProMotion da Apple](https://developer.apple.com/documentation/quartzcore/optimizing-iphone-and-ipad-apps-to-support-promotion-displays).

Amostras da curva e frames da tela são coisas diferentes: o Core Animation interpola entre as amostras do Jolt na taxa escolhida pela tela. Renderizar a 120 Hz, por si só, não exige mais amostras.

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

**Incluído na RC.17.** Os peers opcionais do pacote agora aceitam Solid `^1.9.18 || ^2.0.0` e Svelte `^4.2.20 || ^5.0.0`. São ranges de instalação: um framework não usado não deve impedir um app NativeScript imperativo de instalar Jolt. Escolha os imports conforme o suporte abaixo.

| Consumidor                            | Combinação testada                                                                                                 | Entrada suportada                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Solid Native 2, API imperativa        | Solid 2.0.0, renderer community 2.0.1, DOMiNATIVE 0.1.3, universal/compiler 2.0.0, NativeScript 9.1.3; Node 22.12+ | `@rafaelaugusto/jolt` e subentradas nativas; o componente controla o descarte        |
| Svelte Native estável, API imperativa | Svelte 4.2.20, renderer community 1.0.32, NativeScript 8.9.9                                                       | `@rafaelaugusto/jolt` e subentradas nativas                                          |
| Svelte 4 sem o renderer               | Svelte 4.2.20 e NativeScript 9.1.3                                                                                 | A instalação imperativa normal também passa                                          |
| Bindings nativos                      | Solid 1.9.18; Svelte 4.2.20                                                                                        | `/solid` mantém o ciclo de vida do Solid 1; `/svelte` mantém suas actions nativas    |
| Bindings Web                          | Solid 1.9.18; Svelte 5.57.3                                                                                        | `/web/solid` e `/web/svelte`; o range maior do pacote não amplia essa matriz testada |

O Solid 2 mudou o contrato dos efeitos. `/solid` e `/web/solid` rejeitam esse runtime antes de criar recursos dos bindings, indicando a API imperativa nativa ou Web. Esta correção de instalação não porta os bindings Solid. O Svelte Native 1.0.32 fixa Core 8.9.9; sua compatibilidade com Core 9 pertence ao renderer e é independente dos peers do Jolt.

As fixtures empacotadas usam resolução npm normal, verificam os tipos imperativos e geram bundles de produção iOS/Android sem carregar bindings Jolt não usados. Isso não estabelece aceite de runtime dos novos renderers. As gravações existentes mantêm suas versões e plataformas originais. Consulte o [relatório de aceite do pacote](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/native-peers.md).

Apps que permanecem na RC.16 mantêm seus overrides pontuais existentes. A RC.17 inclui a correção. No Mavis, o app raiz é responsável pelos overrides `solid-js` e `svelte` dentro de `@rafaelaugusto/jolt`; remova apenas esses mapeamentos após atualizar para uma versão verificada que contenha [#517](https://github.com/rafaelaugustos/jolt/issues/517). O override separado de Svelte Native/Core não é resolvido por esta mudança. Um override não valida bindings incompatíveis; as fixtures não usam `--force` nem `--legacy-peer-deps`.
