# Vue

```ts
import Jolt from '@rafaelaugusto/jolt/vue'

createApp(App).use(Jolt).start()
```

<Clip name="vue" caption="JoltTransition removendo e restaurando uma linha, v-animate trocando a entrada." />

O núcleo recebe uma view ou um elemento que contém uma, então `animate(card.value, 'popIn')` já funciona a partir de um template ref, em um elemento ou, desde a **0.1.0-rc.3**, em um componente cuja raiz é uma view. `@rafaelaugusto/jolt/vue` acrescenta o lado do template: `v-animate`, `v-press`, `v-gradient` e um componente `<JoltTransition>` para views que aparecem e somem. Precisa do NativeScript-Vue 3 e só é carregado pelos apps que o importam.

## Movimento com escopo

Use [`useMotionScope()`](./motion-controllers#integracao-vue) dentro de setup para controlar animações e subscriptions até o unmount, com suspensão/retomada no KeepAlive.

## Movimento reduzido

`useReducedMotion()` devolve um ref somente leitura que acompanha [a preferência de movimento reduzido](./configure#lendo-a-preferencia) até o componente desmontar:

```vue
<script setup lang="ts">
import { useReducedMotion } from '@rafaelaugusto/jolt/vue'

const reduced = useReducedMotion()
</script>

<template>
  <Image v-if="reduced" src="~/assets/still.png" />
  <Splash v-else />
</template>
```

## Teclado

`useKeyboard()` devolve um ref somente leitura com [o estado do teclado](./keyboard#estado-do-teclado), atualizado até o componente desmontar:

```vue
<script setup lang="ts">
import { useKeyboard } from '@rafaelaugusto/jolt/vue'

const keyboard = useKeyboard()
</script>

<template>
  <ScrollView>
    <StackLayout :paddingBottom="keyboard.height">...</StackLayout>
  </ScrollView>
</template>
```

## Valores de movimento

`useMotionValue()` cria um [valor de movimento](./motion-values) que para quando o componente desmonta, `useScrollValue()` segue um ScrollView pelo `ref` dele, e `useBinding()` devolve um template ref que liga um valor a um elemento:

```vue
<script setup lang="ts">
const progress = useMotionValue(0)
const sheet = useBinding({ y: progress.to([0, 1], [200, 0]) })
</script>

<template>
  <GridLayout :ref="sheet" />
</template>
```

## Registro

`app.use(Jolt)` registra as três diretivas, `JoltTransition` e `JoltTransitionGroup` para todos os templates. Um componente também pode importar só o que usa. Em `<script setup>`, importar `vAnimate`, `vPress` e `vGradient` com esses nomes deixa `v-animate`, `v-press` e `v-gradient` disponíveis naquele template:

```vue
<script setup lang="ts">
import { JoltTransition, vAnimate, vGradient, vPress } from '@rafaelaugusto/jolt/vue'
</script>
```

## v-animate

```vue
<Label v-animate="'fadeInUp'" />
<Label v-animate="{ opacity: [0, 1], y: [24, 0] }" />
<Label v-animate="['popIn', { delay: 200 }]" />
<Label v-animate="[entrance, 'bouncy']" />
```

O valor é o que [`animate()`](./animating) recebe: o nome de um preset ou keyframes, sozinhos ou em par com uma transição ou o nome de um spring. A animação toca quando o elemento é montado. A montagem acontece antes de a view estar na tela, então a view assume o primeiro keyframe na hora e toca quando carrega; nada pisca.

Quando o valor muda, o elemento anima de novo, pegando o valor e a velocidade na tela como em qualquer [interrupção](./interrupting). Os valores são comparados pelo conteúdo, então um objeto escrito no template não reinicia a animação a cada render. Desmontar o elemento para a animação.

## v-press

```vue
<GridLayout v-press />
<GridLayout v-press="{ scale: 0.95, opacity: 0.8 }" />
<GridLayout v-press="[{ scale: 0.9, rotate: -4 }, 'bouncy']" />
```

O mesmo que [`press()`](./press): a view anima até os valores pressionados enquanto um dedo está sobre ela, e volta quando ele levanta ou um scroll assume. Sem valor, escala para 0.96. Um valor diferente substitui o efeito; desmontar o elemento remove o efeito.

## v-gradient

```vue
<GridLayout
  v-gradient="{ type: 'radial', colors: ['#A78BFA', '#0F172A'], radius: 0.8 }"
/>
<GridLayout
  v-gradient="[{ type: 'linear', colors: mood.colors, angle: mood.angle }, 'smooth']"
/>
```

O mesmo que [`gradient()`](./gradients#escopos-e-vue): um gradiente nativo atrás dos filhos do elemento, pintado ao montar, animado até os novos valores quando eles mudam e removido ao desmontar.

## JoltTransition

```vue
<JoltTransition enter="popIn" leave="fadeOut">
  <Label v-if="saved" text="Salvo" />
</JoltTransition>

<JoltTransition :enter="['fadeInUp', { delay: 100 }]" leave="fadeOutDown" mode="out-in">
  <component :is="screen" />
</JoltTransition>
```

`JoltTransition` envolve o `BaseTransition` do Vue, então segue as regras do `<Transition>`: um único filho, alternado com `v-if` ou `v-show`, ou substituído por uma `key` ou um componente que muda. `enter` toca quando o filho é inserido e `leave` toca antes de ele ser removido. O Vue mantém o elemento até a animação de saída terminar, e é isso que torna as saídas possíveis: sem o componente, `v-if` remove a view antes de qualquer coisa tocar.

| Prop     | Significado                                                                |
| -------- | -------------------------------------------------------------------------- |
| `enter`  | Preset, keyframes ou um par com uma transição. Omita para inserir na hora. |
| `leave`  | As mesmas formas. Omita para remover na hora.                              |
| `appear` | Toca `enter` também no primeiro render.                                    |
| `mode`   | `out-in` espera a saída antes de inserir, `in-out` faz o contrário.        |

As interrupções seguem o motor. Mostrar um filho enquanto sua saída ainda toca cancela a saída, e a entrada começa de onde a view está. Uma entrada cancelada ainda libera o Vue, então nada fica travado pela metade. Sair de uma página cancela o que estiver tocando nela.

## JoltTransitionGroup

```vue
<JoltTransitionGroup tag="StackLayout" leave="fadeOut" move="snappy">
  <Label v-for="item in items" :key="item.id" :text="item.title" />
</JoltTransitionGroup>
```

`JoltTransitionGroup` anima uma lista de filhos diretos com chave, desde a **0.1.0-rc.15**. Antes de cada atualização ele inicia [`animateLayout()`](./layout) no contêiner: os filhos que ficam se movem para o novo lugar, os novos entram com fade e os removidos saem por uma cópia estática.

| Prop    | Significado                                                                                                                               |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `tag`   | O elemento contêiner. O padrão é `StackLayout`.                                                                                           |
| `enter` | `false` insere os novos filhos sem o fade. O padrão é `true`.                                                                             |
| `leave` | `'fadeOut'` (padrão), `false` ou `{ opacity, x, y, scale }`: o contrato de [saída de layout](./values-scroll-lists#exits-and-vue-groups). |
| `move`  | Um nome de spring ou opções de `animateLayout()` para os filhos que ficam. O padrão é `'snappy'`.                                         |

Dê a cada filho uma `key` estável. Desativar ou desmontar o componente interrompe a operação em andamento. As gravações e os limites das cópias de saída estão em [saídas e grupos Vue](./values-scroll-lists#exits-and-vue-groups).

## Transições de página

Navegar entre páginas é outro trabalho: o frame é dono dessa navegação. O [vue-router-ns](https://github.com/rafaelaugustos/vue-router-ns) combina com o Jolt para isso, e o `JoltTransition` cuida das views dentro de uma página.
