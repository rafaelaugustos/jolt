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

Disponível no código-fonte da próxima versão. Ainda não está em um pacote publicado.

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

Quando todo uso de um runtime em um módulo é uma chamada de `animate()` com argumentos literais e valores iniciais explícitos, o plugin troca o runtime por um compilado. Cada chamada passa a tocar os efeitos capturados com `element.animate()`, e o módulo deixa de importar o runtime. Um runtime com qualquer outro uso, como `motion.animate(card, { x: offset })` ou passar `motion` adiante, mantém o runtime para todas as suas chamadas. As fixtures de tamanho medem os dois casos: duas chamadas compiladas ocupam 2,4 KB gzip incluindo seus keyframes, enquanto as fixtures que tocam as mesmas chamadas no runtime medem 9,8 KB.

Uma chamada compilada devolve o mesmo formato de handle. `finished` resolve como `true` quando o movimento termina e como `false` quando ele é parado ou outra chamada compilada assume uma de suas propriedades. `pause()`, `play()`, `progress` e `stop(properties)` se comportam como no runtime.

Limites das chamadas compiladas:

- Uma chamada compilada que interrompe uma spring em movimento começa dos próprios keyframes sem a velocidade recebida, enquanto o runtime repassa a velocidade. Mantenha o runtime para movimento interrompido no meio.
- Chamadas compiladas e chamadas do runtime não se coordenam no mesmo elemento. Não anime um elemento pelos dois.
- Repetições infinitas, valores relativos, valores que começam do atual, `layer` e presets próprios ficam com o runtime.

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

Com `platform: 'nativescript'`, o plugin lê os arquivos em `include` (pastas ou arquivos relativos ao contexto do webpack, por padrão `src` e `app`), encontra presets e chamadas de `animate()` com argumentos literais, incluindo `v-animate`, `v-motion`, `enter` e `leave` em templates Vue, e amostra suas curvas durante o build. Um pequeno módulo que roda antes do app as registra. Quando a propriedade, os keyframes, a curva e a velocidade inicial de uma track batem com uma tabela, ela toca os keyframes guardados em vez de amostrar. O resto é amostrado como antes, então o resultado é o mesmo com ou sem o plugin. Alterar um arquivo lido reconstrói as tabelas no modo watch.

Na Web, `new JoltWebpackPlugin()` faz o que o plugin do Vite faz. Ele adiciona um pre-loader para componentes Vue e Svelte e para módulos de script, então os vê antes dos loaders que transformam JSX ou TypeScript. Os testes do webpack cobrem `vue-loader` e módulos JSX.

As tabelas nativas cobrem opacidade, translação, escala e rotação com keyframes numéricos. Cores, movimento relativo e por trajetória, layers e movimento que começa do valor atual são amostrados em tempo de execução. Apps que nunca registram tabelas não incluem a busca.

## Suporte dos navegadores

| Recurso                               | Necessário para         | Sem ele                                                                                       |
| ------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------- |
| Easing `linear()`                     | Springs em CSS          | O navegador ignora o easing da regra e o movimento perde a forma de spring.                   |
| Propriedades individuais de transform | Hover e press           | O feedback de hover e press não aparece.                                                      |
| `animation-composition`               | Entradas com transforms | Os transforms da entrada substituem o transform do próprio elemento em vez de somar a ele.    |
| `animation-timeline: view()`          | Movimento in-view       | Com `runtimeFallback`, o runtime toca o movimento uma vez, no tempo, quando o elemento entra. |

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
| React     |                       69,2 KB |                    111,3 KB |                      1,9 KB |
| Solid     |                        6,6 KB |                     48,7 KB |                      1,9 KB |
| Svelte    |                       15,7 KB |                     57,2 KB |                      1,9 KB |
| Angular   |                      326,9 KB |                    369,9 KB |                      1,9 KB |

Nenhuma das páginas compiladas carrega o Jolt nos chunks iniciais. Onde faltam view timelines, o fallback in-view carrega um chunk de 10,2 KB. Os testes de navegador verificam que cada título se move antes de o JavaScript chegar e comparam as classes compiladas com `useAnimate`, `useHover`, `usePress` e `useInView`: entradas, hover, press e movimento in-view ficam a menos de 0,1 px e 0,001 de opacidade e escala de distância no Chromium, Firefox e WebKit nos tempos e posições de rolagem amostrados. Nas landing pages, roladas até posições arbitrárias, a view timeline e `useInView` mediram até 0,0012 de diferença na escala. A verificação de tamanho mede um componente React com quatro hooks em 1,6 KB gzip compilado, JavaScript e CSS juntos, e 43,0 KB no runtime.

Reproduza com `npm run web:compile:test`, `npm run size:check` e `npx vitest run test/compiler-native.spec.ts test/compiler-frameworks.spec.mjs`.
