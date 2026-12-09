# Jolt para NitroUI

O beta roda no renderer React oficial do NitroUI (SDK 0.4.0) e no NitroUI Vue 0.4.0 (SDK 0.3.0). Os dois usam o mesmo módulo nativo. O Jolt calcula a curva de cada propriedade e entrega os keyframes ao Core Animation no iOS e ao ObjectAnimator no Android.

## Instalar o beta

Rode os dois primeiros comandos no checkout do Jolt. Depois, entre no seu app NitroUI, adicione o arquivo como dependência direta e recompile o app após gerar os bindings nativos.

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
