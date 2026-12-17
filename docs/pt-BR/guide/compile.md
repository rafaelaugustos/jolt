# Movimento compilado

Movimento cujos valores são todos literais pode ser resolvido durante o build do app. Os plugins de build do Jolt o transformam no que a plataforma reproduz diretamente: CSS e `element.animate()` na Web, tabelas de curvas no NativeScript. O movimento dinâmico continua usando o runtime, então você pode adotar os plugins sem mudar o código.

Disponível desde a **0.1.0-rc.24**.

<Clip name="compile-web" caption="Uma landing page Vue compilada com o plugin do Vite, gravada no Chromium com o JavaScript atrasado em 2,5 s. Entradas, stagger, hover e press tocam a partir do CSS enquanto o selo ainda diz que o JavaScript está carregando; os planos entram por uma view timeline durante o scroll." />
<Clip name="compile-web-react" caption="A mesma landing page em React, compilada com o plugin do Vite e gravada no Chromium com o JavaScript atrasado em 2,5 s. useAnimate, useHover, usePress e useInView viraram CSS: entradas, hover e press tocam enquanto o selo ainda diz que o JavaScript está carregando, e os planos entram por uma view timeline durante o scroll." />
<Clip name="compile-native-ios" caption="A fixture de stagger na inicialização (fadeInUp, 50 e 200 linhas) compilada com o plugin do webpack, no simulador do iPhone 17 Pro com iOS 27.0. Cada track toca uma tabela de curva registrada na inicialização; nenhuma foi amostrada no app." />

## Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), vue()] })
```

`jolt()` roda antes dos plugins dos frameworks. Ele compila `v-motion` em single-file components e os bindings estáticos de [React, Solid, Svelte e Angular](#react-solid-svelte-and-angular), e reescreve chamadas estáticas de `animate()` nos seus scripts. Arquivos em `node_modules` não são alterados.

| Opção             | Padrão                 | Efeito                                                                                                                            |
| ----------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `templates`       | `true`                 | Compila `v-motion` em arquivos `.vue` e os bindings dos frameworks.                                                               |
| `callSites`       | `true`                 | Reescreve chamadas estáticas de `animate()` em um runtime Web.                                                                    |
| `inViewRange`     | `'entry 0% cover 30%'` | O `animation-range` de `v-motion:inview` e dos bindings in-view.                                                                  |
| `runtimeFallback` | `true`                 | Em navegadores sem view timelines, carrega o runtime para elementos in-view. Com `false`, esses elementos aparecem sem movimento. |
| `report`          | `undefined`            | Recebe uma função para ler o [relatório de build](#build-report).                                                                 |

## Relatório de build {#build-report}

Use `report` para ver quais animações o compilador resolveu. Vite e webpack chamam a função uma vez por build. O cliente e o SSR geram relatórios separados. A função roda durante o build e não adiciona diagnósticos ao código da aplicação.

```ts
import { defineConfig } from 'vite'
import { jolt, type JoltBuildReport } from '@rafaelaugusto/jolt/vite'

function report({ dynamic, ...counts }: JoltBuildReport) {
  console.table(counts)
  if (dynamic.length) console.table(dynamic)
}

export default defineConfig({ plugins: [jolt({ report })] })
```

Use a mesma função em `new JoltWebpackPlugin({ report })`. Para analisar um arquivo, passe a função a `compileModule(source, file, { report })`.

- `css` conta os bindings compilados, incluindo hover, press e entrada na área visível. `waapi` conta as chamadas estáticas de `animate()` e cada passo das sequências. `timelines` conta as chamadas compiladas de `scrollLinked()`. Navegadores sem as timelines necessárias ainda podem carregar o fallback.
- `sequences` conta as sequências que agrupam esses passos. `presets` conta as definições de presets Web removidas no build. No exemplo de seis passos em `benchmarks/web-compile/repeated.js`, o plugin registra seis passos WAAPI, uma sequência, um preset e cinco reutilizações em `reusedPlans`. Os passos compartilham o mesmo plano e mantêm os próprios alvos e horários de início.
- `haptics` conta chamadas imediatas como `haptic(motion, 'light')` importadas de `@rafaelaugusto/jolt/web/haptics` junto a animações estáticas. Os estilos literais `light`, `medium` e `heavy` continuam no evento de entrada, com as mesmas verificações de visibilidade, ativação pelo usuário e movimento reduzido. Estilos calculados e sinais temporizados mantêm o runtime. O aceite do navegador não garante vibração.
- `graphs` conta as chamadas de grafos empacotadas para Web ou NativeScript. `nativeTables` conta as curvas distintas registradas na inicialização do NativeScript. Um arquivo analisado pode conter apenas definições de presets.
- `dynamic` lista os bindings e as chamadas Web que ficaram no runtime, além das decisões sobre grafos. Cada item traz arquivo, operação, motivo e linha do código quando disponível. Uma chamada dinâmica pode manter todas as chamadas daquele runtime. A lista cobre os casos reconhecidos pelas transformações habilitadas. A análise de curvas nativas informa apenas as tabelas registradas.

O compilador aceita literais entre parênteses e arrays de sequências com `as const`. Runtimes exportados, opções calculadas em tempo de execução, um `maxKeyframes` personalizado ou `timeScale` diferente de 1 mantêm o núcleo. As contagens vêm dos módulos de entrada, antes do tree shaking. Para medir bytes, compare os arquivos iniciais e os carregados sob demanda na mesma aplicação.

## Templates

```vue
<template>
  <h1 v-motion="'fadeInUp'">Lance mais rápido</h1>
  <li
    v-for="(item, i) in items"
    :key="item.id"
    :style="{ '--i': i }"
    v-motion="['fadeInUp', { stagger: 40 }]"
  >
    {{ item.title }}
  </li>
  <button v-motion:hover="{ scale: 1.05, y: -2 }" v-motion:press>Começar</button>
  <section v-motion:inview="'zoomIn'">Planos</section>
</template>
```

| Diretiva                 | Valor                                          | Saída                                                                                       |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `v-motion`               | Um preset, keyframes ou `[animation, options]` | `@keyframes` que tocam quando o elemento é renderizado.                                     |
| `v-motion` com `stagger` | O mesmo, com `stagger` nas opções              | O atraso de cada elemento lê `--i` (e `--n` para `last`, `center` ou um índice).            |
| `v-motion:hover`         | Valores, ou `{ values, transition }`           | Transições dentro de `@media (hover: hover)`.                                               |
| `v-motion:press`         | Valores, ou nada para `{ scale: 0.96 }`        | Transições em `:active`. A transição padrão é `'snappy'`, como no feedback de press na Web. |
| `v-motion:inview`        | Um preset, keyframes ou `[animation, options]` | O movimento acompanha o elemento entrando no viewport com `animation-timeline: view()`.     |

Cada diretiva vira uma classe com nome em hash, e o CSS é adicionado ao componente como um bloco `<style>`. Movimentos idênticos compartilham uma regra. Springs viram easings `linear()` com só os pontos necessários para ficar a menos de 0,05% da curva do runtime, `prefers-reduced-motion: reduce` recebe a mesma variante reduzida que o runtime toca, e os valores finais continuam aplicados como o runtime os deixa. Uma diretiva cujo valor não é literal, ou cujo movimento começa do valor atual do elemento, fica como está e o build mostra um aviso com a linha.

O compilador não reimplementa os keyframes. Ele roda o próprio player do runtime Web contra um documento que grava, e escreve os efeitos que o player cria. No Chromium, Firefox e WebKit, o CSS compilado e o runtime renderizam o mesmo transform, opacidade, cor e raio em todos os instantes amostrados.

Hover e press usam as propriedades individuais `translate`, `scale` e `rotate`, então combinam com uma entrada no mesmo elemento. O press vence o hover. O movimento in-view acompanha a posição do scroll: voltar o scroll o inverte, como uma view timeline faz. O fallback do runtime o toca uma vez.

## React, Solid, Svelte e Angular {#react-solid-svelte-and-angular}

Disponível desde a **0.1.0-rc.28**.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { jolt } from '@rafaelaugusto/jolt/vite'

export default defineConfig({ plugins: [jolt(), react()] })
```

O plugin compila os bindings dos [adapters de frameworks Web](./web-frameworks) cujos valores são literais. Sem o plugin, o mesmo código roda nesses bindings, então dá para adicioná-lo a um app existente.

| Adapter | Entrada                  | Hover                  | Press                                     | In view                 |
| ------- | ------------------------ | ---------------------- | ----------------------------------------- | ----------------------- |
| React   | `useAnimate(ref, value)` | `useHover(ref, value)` | `usePress(ref)` ou `usePress(ref, value)` | `useInView(ref, value)` |
| Solid   | `use:animate={value}`    | `use:hover={value}`    | `use:press={value}`                       | `use:inView={value}`    |
| Svelte  | `use:animate={value}`    | `use:hover={value}`    | `use:press` ou `use:press={value}`        | `use:inView={value}`    |
| Angular | `[joltAnimate]="value"`  | `[joltHover]="value"`  | `[joltPress]="value"`                     | `[joltInView]="value"`  |

```tsx
import { useRef } from 'react'
import { useAnimate, useHover, usePress } from '@rafaelaugusto/jolt/web/react'

export function Hero() {
  const title = useRef(null)
  const cta = useRef(null)
  useAnimate(title, 'fadeInUp')
  useHover(cta, { scale: 1.05, y: -2 })
  usePress(cta, { scale: 0.94 })
  return (
    <header>
      <h1 ref={title}>Lance mais rápido</h1>
      <button ref={cta} className="cta">
        Começar
      </button>
    </header>
  )
}
```

Um binding compilado é removido, o elemento ganha uma classe, e o import do adapter sai quando nada mais no módulo o usa. O CSS é o mesmo que `v-motion` gera: entradas viram `@keyframes`, hover e press viram transições, e o movimento in-view roda em uma view timeline com o mesmo fallback do runtime. O Vite serve o CSS como uma folha de estilo virtual. Com o webpack ele é uma requisição `.css` que passa pelas suas regras de CSS, como `css-loader` com `style-loader` ou `mini-css-extract-plugin`.

Um binding cujo valor não é literal fica como está. Um literal que não pode ser compilado também fica, e o build mostra um aviso com a linha e o motivo:

- O movimento começa do valor atual do elemento, ou o press usa opções além de `transition`, como `haptic`, `disabled` ou `loading`.
- React: o hook tem um terceiro argumento, o resultado dele é usado (`const replay = useAnimate(...)`), ou a ref não está em exatamente um elemento HTML do mesmo componente. Um elemento de componente, props espalhadas ou uma ref passada adiante mantêm o runtime.
- Solid e Svelte: o elemento tem atributos espalhados.
- Angular: o elemento define `[joltRuntime]`.

Templates Angular só são compilados onde o plugin lê o código do componente: uma string `template` inline em um build JIT que o Vite ou o webpack carregam como JavaScript, como um app que importa `@angular/compiler` na inicialização. O Angular CLI e o `@ngtools/webpack` compilam templates ahead of time a partir dos arquivos em disco antes de qualquer plugin rodar, e `templateUrl` aponta para outro arquivo, então esses bindings mantêm o runtime.

## Chamadas estáticas de `animate()`

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
export const enter = (rows: HTMLElement[]) =>
  motion.animate(rows, 'fadeInUp', { stagger: 30 })
export const pop = (card: HTMLElement) =>
  motion.animate(card, { scale: [0.9, 1], opacity: [0, 1] }, 'snappy')
```

Quando todo uso de um runtime em um módulo é uma chamada de `animate()` com argumentos literais e valores iniciais explícitos, o plugin troca o runtime por um compilado. Cada chamada passa a tocar os efeitos capturados com `element.animate()`, e o módulo deixa de importar o runtime. Um runtime com qualquer outro uso, como `motion.animate(card, { x: offset })` ou passar `motion` adiante, mantém o runtime para todas as suas chamadas. As fixtures de tamanho medem os dois casos: duas chamadas compiladas ocupam 2,4 KB gzip incluindo seus keyframes, enquanto as fixtures que tocam as mesmas chamadas no runtime medem 10,1 KB.

Uma chamada compilada devolve o mesmo formato de handle. `finished` resolve como `true` quando o movimento termina e como `false` quando ele é parado ou outra chamada compilada assume uma de suas propriedades. `pause()`, `play()`, `progress` e `stop(properties)` se comportam como no runtime.

Limites das chamadas compiladas:

- Uma chamada compilada que interrompe uma spring em movimento começa dos próprios keyframes sem a velocidade recebida, enquanto o runtime repassa a velocidade. Mantenha o runtime para movimento interrompido no meio.
- Chamadas compiladas e chamadas do runtime não se coordenam no mesmo elemento. Não anime um elemento pelos dois.
- Repetições infinitas, valores relativos, valores que começam do atual, `layer` e presets definidos em outro módulo ou a partir de valores conhecidos só em tempo de execução ficam com o runtime.

## Sequências e presets definidos {#sequences-and-defined-presets}

Disponível desde a **0.1.0-rc.28**.

<Clip name="compile-web-sequence" caption="Duas chamadas de sequence() compiladas pelos plugins de build (à esquerda) e as mesmas chamadas no núcleo Web (à direita), gravadas no Chromium no macOS. Sobreposição, um passo com stagger, um passo que começa junto com o anterior e presets que o módulo define com createPreset() começam juntos dos dois lados." />

```ts
import { createPreset, createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
motion.definePreset('rise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
export const intro = (logo: HTMLElement, rows: HTMLElement[], badge: HTMLElement) =>
  sequence(motion, [
    [logo, 'popIn'],
    [rows, 'rise', { stagger: 40, at: '-150' }],
    [badge, { opacity: [0, 1] }, { duration: 200, at: '<' }],
  ])
```

Uma chamada `sequence(motion, steps)` conta como um uso que o plugin consegue compilar quando `steps` é um array de tuplas `[target, animation, options]` com animações e opções literais, incluindo `at`. O build captura os efeitos de cada passo e o momento em que o movimento parece concluído, a chegada que uma sequência espera. Uma sequência compilada inicia cada passo por timers, como o núcleo faz: passos sem posição e deslocamentos positivos depois da chegada do passo anterior, deslocamentos negativos antes dela, `'<'` junto com o passo anterior e números a partir do início da sequência. Passos posteriores mantêm a aparência atual até começarem, como no núcleo. `finished` resolve quando todos os passos começaram, chegaram e terminaram, e `stop()` para os passos iniciados e cancela os demais.

`motion.definePreset(name, preset)` com um preset literal, ou com `createPreset()` e argumentos literais, é resolvido durante o build: a definição sai do módulo e as chamadas que usam o preset tocam os efeitos dele. Um nome definido duas vezes mantém o runtime.

No NativeScript, o plugin de webpack amostra os mesmos passos em tabelas de curva:

<Clip name="compile-native-sequence-ios" caption="Uma sequence() com presets nativos e definidos, um passo com stagger e uma posição absoluta, gerada com o plugin de webpack, no simulador do iPhone 17 Pro com iOS 27.0. A linha de status conta as tracks tocadas a partir das tabelas de curva registradas na inicialização e as amostradas no app." />
<Clip name="compile-native-sequence-android" caption="A mesma fixture em um emulador Pixel 7 (Android 16, API 36): toda track da sequência toca a partir de uma tabela de curva." />

O que mantém o núcleo para o runtime: um passo que é uma função, um passo ou posição conhecido só em tempo de execução, um preset definido em outro módulo e `timeline()`, cujo pause e play controlam a cena inteira.

## Movimento ligado à rolagem {#scroll-linked}

Disponível desde a **0.1.0-rc.28**.

<Clip name="compile-web-scroll" caption="As mesmas chamadas de scrollLinked() pelo runtime Web (azul) e compiladas pelos plugins de build (laranja), gravadas no Chromium no macOS com rolagem real da roda do mouse: um intervalo em pixels, tempos de keyframes, dois intervalos de âncora e um contêiner com rolagem." />

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'

const motion = createWebRuntime(document)
export const link = (header: HTMLElement, section: HTMLElement, ribbon: HTMLElement) => [
  scrollLinked(
    motion,
    document,
    header,
    { y: [0, -60], opacity: [1, 0.4] },
    { range: [0, 400] },
  ),
  scrollLinked(
    motion,
    document,
    ribbon,
    { x: [0, -220] },
    { range: { element: section } },
  ),
]
```

Uma chamada `scrollLinked(motion, source, target, keyframes, options)` de `@rafaelaugusto/jolt/web/scroll` conta como um uso que o plugin pode compilar quando seus keyframes e opções são literais. A origem, o alvo e a âncora de um intervalo de elemento continuam valores de runtime. O build compõe os keyframes que o runtime coloca na sua scroll timeline, com e sem movimento reduzido, e a chamada compilada os toca em uma `ScrollTimeline` com o mesmo intervalo em pixels, a forma em script de `animation-timeline: scroll()`. Um intervalo de elemento toca na view timeline da âncora, a forma em script de `animation-timeline: view()`: um alinhamento ao fim do viewport vira um deslocamento `entry-crossing` e um ao início vira `exit-crossing`, então o padrão `start end` a `end start` vai de `entry-crossing 0%` a `exit-crossing 100%`. O navegador acompanha as mudanças de layout sozinho, então `refresh()` não tem nada a medir de novo.

Navegadores sem scroll ou view timelines, entre eles o Firefox, carregam o runtime em um chunk separado e ligam os argumentos originais: o movimento é o mesmo, tocado pelo scheduler do runtime. O link informa `execution` como o do runtime, e descartá-lo mantém a pose atual, como o runtime faz.

O que mantém o runtime: keyframes ou opções conhecidos só em runtime, `execution: 'scheduler'`, alinhamentos ao meio do viewport, que um intervalo de view timeline não consegue posicionar para qualquer tamanho de âncora e de viewport, e escalas que chegam a zero, que o runtime mantém no scheduler porque a scroll timeline do WebKit não consegue interpolá-las. Um link compilado não reivindica o alvo: não verifica os estilos do alvo, não se coordena com movimento de runtime no mesmo elemento e não se libera quando o alvo ou a âncora saem do documento. Descarte-o como faria com o link do runtime.

## Grafos de interação estáticos {#compiled-graphs}

Instale `@babel/parser@^7.24.0` como dependência de desenvolvimento. Em módulos JS e TS, Vite e webpack compilam chamadas da função `interaction` importada por nome de `@rafaelaugusto/jolt/web/interaction`. No iOS e no Android, use webpack com `platform: 'nativescript'` e `@rafaelaugusto/jolt/interaction`. Use um documento literal na chamada ou numa `const` local declarada antes no módulo, um nome literal e parâmetros numéricos fixos. Os plugins compartilham cada programa distinto dentro do módulo. Continue chamando `interaction()` no app. O executor cuida dos gestos, das molas, do movimento reduzido, do cancelamento e do descarte.

Documentos importados ou alterados, parâmetros medidos, opções de acessibilidade que adicionam eventos e controles que podem sair do módulo ou chamar `update()` mantêm o construtor em tempo de execução. Sem o parser ou com `callSites: false`, as chamadas ficam intactas. Outra chamada dinâmica pode trazer o construtor para o mesmo bundle.

No exemplo de arrasto, a compilação reduziu o JS Web de 35,2 para 28,7 KiB gzip e o do NativeScript de 22,9 para 15,2 KiB. As tabelas de sequências nativas acrescentaram cerca de 1 KiB gzip e evitaram a amostragem das curvas na inicialização.

<Clip name="compile-graphs-chromium" caption="Chromium no macOS. Arrasto, encaixe, mudança de destino e pressão com o grafo montado em execução à esquerda e o compilado à direita." />
<Clip name="compile-graphs-ios" caption="Simulador de iOS. O programa compilado pelo webpack acima e o grafo montado no app abaixo seguem cinco destinos definidos pelo app." />
<Clip name="compile-graphs-android" caption="Emulador Android 16. Os dois grafos chegam aos mesmos cinco destinos programáticos sem eventos JS." />

## webpack e NativeScript

```js
// webpack.config.js (NativeScript)
const webpack = require('@nativescript/webpack')
const { JoltWebpackPlugin } = require('@rafaelaugusto/jolt/webpack')

module.exports = (env) => {
  webpack.init(env)
  webpack.chainWebpack((config) => {
    config.plugin('jolt').use(JoltWebpackPlugin, [{ platform: 'nativescript' }])
  })
  return webpack.resolveConfig()
}
```

Com `platform: 'nativescript'`, o plugin lê os arquivos em `include` (pastas ou arquivos relativos ao contexto do webpack, por padrão `src` e `app`), encontra presets e chamadas de `animate()` com argumentos literais, incluindo `v-animate`, `v-motion`, `enter` e `leave` em templates Vue, e amostra suas curvas durante o build. Os passos de `sequence([...])` e `timeline([...])` com animações e opções literais são amostrados da mesma forma, sem o `at`, assim como os presets que o app define com `definePreset(name, preset)` a partir de um literal ou de `createPreset()` com argumentos literais. Um pequeno módulo que roda antes do app as registra. Quando a propriedade, os keyframes, a curva e a velocidade inicial de uma track batem com uma tabela, ela toca os keyframes guardados em vez de amostrar. O resto é amostrado como antes, então o resultado é o mesmo com ou sem o plugin. Alterar um arquivo lido reconstrói as tabelas no modo watch.

Na Web, `new JoltWebpackPlugin()` faz o que o plugin do Vite faz. Ele adiciona um pre-loader para componentes Vue e Svelte e para módulos de script, então os vê antes dos loaders que transformam JSX ou TypeScript. Os testes do webpack cobrem `vue-loader` e módulos JSX.

As tabelas nativas cobrem opacidade, translação, escala e rotação com keyframes numéricos. Cores, movimento relativo e por trajetória, layers e movimento que começa do valor atual são amostrados em tempo de execução. Apps que nunca registram tabelas não incluem a busca.

## Suporte dos navegadores

| Recurso                               | Necessário para            | Sem ele                                                                                       |
| ------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| Easing `linear()`                     | Springs em CSS             | O navegador ignora o easing da regra e o movimento perde a forma de spring.                   |
| Propriedades individuais de transform | Hover e press              | O feedback de hover e press não aparece.                                                      |
| `animation-composition`               | Entradas com transforms    | Os transforms da entrada substituem o transform do próprio elemento em vez de somar a ele.    |
| `animation-timeline: view()`          | Movimento in-view          | Com `runtimeFallback`, o runtime toca o movimento uma vez, no tempo, quando o elemento entra. |
| `ScrollTimeline` e `ViewTimeline`     | `scrollLinked()` compilado | O runtime carrega em um chunk separado e liga o mesmo movimento.                              |

Os testes de navegador rodam nos builds do Playwright do Chromium 156, Firefox 157 e WebKit 27.2. Os três suportam `linear()` e `animation-composition`; o Firefox 157 não tem view timelines, então o teste in-view dele cobre o fallback.

## Medições

| Verificação                                    | Resultado                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| JavaScript da landing page para o movimento    | 0 bytes nos chunks iniciais. O fallback in-view só carrega onde faltam view timelines.                                                                                                                                                                                                     |
| Primeiro quadro da entrada antes da hidratação | Em uma execução com JavaScript atrasado em 2,5 s, o título se moveu aos 432 ms (Chromium), 268 ms (Firefox) e 140 ms (WebKit); a hidratação terminou aos 3.025, 2.750 e 2.528 ms.                                                                                                          |
| CSS compilado contra o runtime                 | Menos de 0,01 px e 0,01% de opacidade em todos os instantes amostrados nos três navegadores, com e sem movimento reduzido.                                                                                                                                                                 |
| Amostragem nativa na inicialização             | Na fixture de inicialização no simulador do iPhone 17 Pro (iOS 27.0) e em um emulador Pixel 7 (Android 16, API 36), nenhuma das 100 e 400 tracks de `fadeInUp` veio de amostragem, e duas buscas em tabela serviram a execução inteira. Compilada com `--env.noCurveTables`, todas vieram. |

A mesma landing page, compilada com o Vite 8 para React 19, Solid 1.9, Svelte 5 e Angular 22 (JIT), com o plugin e sem ele. Os tamanhos são gzip, medidos na saída do build:

| Framework | JavaScript inicial, compilado | JavaScript inicial, runtime | CSS de movimento adicionado |
| --------- | ----------------------------: | --------------------------: | --------------------------: |
| React     |                       67,6 KB |                     81,7 KB |                      1,9 KB |
| Solid     |                        6,5 KB |                     20,5 KB |                      1,9 KB |
| Svelte    |                       15,3 KB |                     28,8 KB |                      1,9 KB |
| Angular   |                      319,9 KB |                    334,8 KB |                      1,9 KB |

Nenhuma das páginas compiladas carrega o Jolt nos chunks iniciais. Onde faltam view timelines, o fallback in-view carrega um chunk de 10,2 KB. Os testes de navegador verificam que cada título se move antes de o JavaScript chegar e comparam as classes compiladas com `useAnimate`, `useHover`, `usePress` e `useInView`: entradas, hover, press e movimento in-view ficam a menos de 0,1 px e 0,001 de opacidade e escala de distância no Chromium, Firefox e WebKit. A verificação de tamanho mede um componente React com quatro hooks em 1,6 KB gzip compilado, JavaScript e CSS juntos, e 15,8 KB no runtime.

Sequências e presets definidos: a verificação de tamanho mede uma `sequence()` de dois passos em 2,5 KB gzip compilada e 12,1 KB no núcleo, e um módulo que define dois presets e os toca em 2,1 KB e 10,7 KB. No Chromium, Firefox e WebKit, cinco sequências compiladas iniciaram cada passo a até 14 ms do núcleo, ambos movidos por timers em uma máquina com load average entre 450 e 1.000, e os efeitos de cada passo ficaram a até 0,009 px, 0,0002 de escala e 0,0003 de opacidade dos do núcleo, com e sem movimento reduzido. Na fixture de sequência no simulador do iPhone 17 Pro (iOS 27.0) e em um emulador Pixel 7 (Android 16), as 16 tracks tocaram a partir de tabelas de curva e nenhuma foi amostrada no app. Sem as tabelas, o app amostrou as mesmas 16 tracks, e seus valores de keyframe coincidiram com as tabelas a menos de 1,2e-16.

Movimento ligado à rolagem: a verificação de tamanho mede um módulo com dois links, um intervalo em pixels e um de âncora, em 0,9 KB gzip compilado e 18,8 KB pelo runtime; o chunk de fallback tem 18,9 KB. No Chromium, Firefox e WebKit, cinco links compilados (um intervalo em pixels, tempos de keyframes, dois intervalos de âncora e um contêiner com rolagem) coincidiram com o runtime em 11 posições de rolagem a menos de 0,00002 px, sem diferença de escala ou opacidade, com e sem movimento reduzido e depois do descarte. Chromium e WebKit os tocaram em timelines, o Firefox pelo fallback.

Reproduza com `npm run web:compile:test`, `npm run size:check` e `npx vitest run test/compiler-native.spec.ts test/compiler-frameworks.spec.mjs test/compiler-web.spec.mjs`.
