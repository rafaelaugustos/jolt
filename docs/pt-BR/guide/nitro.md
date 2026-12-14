# Jolt para NitroUI

O beta roda no renderer React oficial do NitroUI (SDK 0.4.0) e no NitroUI Vue 0.4.0 (SDK 0.3.0). Os dois usam o mesmo módulo nativo. O Jolt calcula a curva de cada propriedade e entrega os keyframes ao Core Animation no iOS e ao ObjectAnimator no Android.

## Instalar o beta

Instale o beta pelo npm no seu app NitroUI, gere os bindings nativos e recompile o app para iOS ou Android.

```sh
bun add @rafaelaugusto/jolt-nitro@0.1.0-beta.1
bun run nitro-ui prepare
```

Para testar mudanças locais, rode os dois primeiros comandos abaixo no checkout do Jolt. Rode os dois últimos no seu app NitroUI e recompile o app.

```sh
npm ci
npm pack ./packages/nitro --pack-destination /tmp

# NitroUI app
bun add /tmp/rafaelaugusto-jolt-nitro-0.1.0-beta.1.tgz
bun run nitro-ui prepare
```

## Usar uma view montada

No React, associe a ref à View nativa. No Vue, passe a ref do template ao composable. Os dois liberam o controlador anterior quando a view é removida ou substituída.

::: code-group

```tsx [React]
import { useEffect } from 'react'
import { View } from 'nitro-ui-renderer'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/react'

function Card() {
  const { ref, motion } = useNitroMotion()
  useEffect(() => {
    motion.current?.preset('popIn')
  }, [motion])
  return (
    <View
      ref={ref}
      layout={{ width: 80, height: 80 }}
      style={{ background: '#387448' }}
    />
  )
}
```

```vue [Vue]
<script setup lang="ts">
import { useTemplateRef, watchEffect } from '@vue/runtime-core'
import { View, type ViewHandle } from '@getcortexlabs/nitroui-vue'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/vue'

const card = useTemplateRef<ViewHandle>('card')
const motion = useNitroMotion(card)
watchEffect(() => {
  motion.value?.preset('popIn')
})
</script>

<template>
  <View
    ref="card"
    :layout="{ width: 80, height: 80 }"
    :style="{ background: '#387448' }"
  />
</template>
```

:::

## Grafos de interação

`nitroInteraction()` e os hooks `useNitroInteraction` para React e Vue executam um [grafo de interação declarativo](./interaction-graphs#nitro) em views NitroUI. Drags com encaixe, presses, linhas de deslizar para remover e folhas rodam nativamente no iOS e no Android a partir dos mesmos documentos do NativeScript, do SwiftUI e da Web; só os eventos declarados chamam o JavaScript.

## Kinetic Press

O Kinetic Press é a mesma galeria em dois apps nativos. Na primeira tela, o Jolt monta a marca da editora. Sunsplice separa oito faixas de tinta, Undertow muda a escala de sete colunas e Night Bloom gira as pétalas de uma flor. Dá para pausar a obra, avançar para outra ou abrir as notas para suspender a reprodução. Nas notas, você também pode reduzir o movimento ou rever a abertura.

A abertura animada começa quando o renderer monta a primeira tela. A imagem exibida antes disso pertence ao sistema operacional. [Rodar a galeria a partir do código](https://github.com/rafaelaugustos/jolt/tree/main/examples/kinetic-press).

<Clip name="nitro-kinetic-press-comparison" :width="760" caption="React à esquerda e Vue à direita. Toques reais no simulador de iPhone 17 Pro com iOS 27.0 e no emulador de Pixel 6 com Android 15 acionam a abertura, a reprodução, as notas e a redução de movimento. Os dois lados estão em velocidade normal, com cortes alinhados pelo início de cada cena." />

## Reprodução

A translação usa pontos no iOS e dp no Android. A opacidade vai de 0 a 1, a escala precisa ser positiva e a rotação usa graus. Duração e atraso usam milissegundos. Mudar o destino de uma propriedade preserva a posição e a velocidade da mola enquanto as outras continuam. A promessa finished resolve com false após substituição ou cancelamento. Cada animação oferece pause, play e cancel. O controlador oferece suspend, resume e dispose.

O beta consulta a preferência de movimento da plataforma ao iniciar ou retomar a reprodução. Use reducedMotion com o valor always para reduzir o movimento explicitamente. Vincule o conteúdo reciclado à chave do item. Pare a propriedade antes de alterar seu estilo reativo. Ao criar um controlador com nitroMotion(view), chame dispose ao desmontar. Os gestos da demo são do NitroUI.

O método preset aceita fadeIn, fadeInUp, popIn, fadeOut e fadeOutDown. Passe index * 45 como segundo argumento para espaçar as entradas em 45 ms. No navegador, use o [runtime Web](./web-runtime).

## Demonstrações nativas

O bloco inverte a direção enquanto a escala continua animando. Ao remover e restaurar o bloco, o renderer libera a referência anterior e conecta a nova.

<Clip name="nitro-react-ios" caption="React oficial · simulador de iPhone 17 Pro com iOS 27.0. Um toque inverte a mola enquanto a escala continua. O bloco é removido, restaurado e animado de novo." />

<Clip name="nitro-react-android" caption="React oficial · emulador de Pixel 6 com Android 15. Um toque inverte a mola enquanto a escala continua. O bloco é removido, restaurado e animado de novo." />

<Clip name="nitro-vue-ios" caption="NitroUI Vue · simulador de iPhone 17 Pro com iOS 27.0. Um toque inverte a mola enquanto a escala continua. O bloco é removido, restaurado e animado de novo." />

<Clip name="nitro-vue-android" caption="NitroUI Vue · emulador de Pixel 6 com Android 15. Um toque inverte a mola enquanto a escala continua. O bloco é removido, restaurado e animado de novo." />
