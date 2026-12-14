# Jolt para NitroUI

La beta funciona con el renderer React oficial de NitroUI (SDK 0.4.0) y con NitroUI Vue 0.4.0 (SDK 0.3.0). Ambos usan el mismo módulo nativo. Jolt calcula la curva de cada propiedad y entrega los fotogramas clave a Core Animation en iOS y a ObjectAnimator en Android.

## Instalar la beta

Instala la beta desde npm en tu aplicación NitroUI, genera los enlaces nativos y vuelve a compilar la aplicación para iOS o Android.

```sh
bun add @rafaelaugusto/jolt-nitro@0.1.0-beta.1
bun run nitro-ui prepare
```

Para probar cambios locales, ejecuta los dos primeros comandos en el repositorio de Jolt. Ejecuta los dos últimos en tu aplicación NitroUI y vuelve a compilarla.

```sh
npm ci
npm pack ./packages/nitro --pack-destination /tmp

# NitroUI app
bun add /tmp/rafaelaugusto-jolt-nitro-0.1.0-beta.1.tgz
bun run nitro-ui prepare
```

## Usar una vista montada

En React, asigna la ref a la View nativa. En Vue, pasa la ref de la plantilla al composable. Ambos liberan el controlador anterior cuando se elimina o reemplaza la vista.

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

## Grafos de interacción {#interaction-graphs}

`nitroInteraction()` y los hooks `useNitroInteraction` para React y Vue ejecutan un [grafo de interacción declarativo](./interaction-graphs#nitro) sobre vistas de NitroUI. Los drags con anclaje, los presses, las filas de deslizar para descartar y las hojas se ejecutan de forma nativa en iOS y Android a partir de los mismos documentos que NativeScript, SwiftUI y la Web; solo los eventos declarados llaman a JavaScript.

## Kinetic Press

Kinetic Press presenta la misma galería en dos aplicaciones nativas. Jolt compone la marca en la primera pantalla. Sunsplice separa ocho franjas de tinta, Undertow cambia la escala de siete columnas y Night Bloom gira los pétalos de una flor. Se puede pausar la obra, pasar a la siguiente o abrir las notas para suspender la reproducción. Las notas permiten reducir el movimiento y volver a ver la introducción.

La introducción animada comienza al montar la primera pantalla. El sistema operativo controla la superficie de inicio anterior. [Ejecutar la galería desde el código fuente](https://github.com/rafaelaugustos/jolt/tree/main/examples/kinetic-press).

<Clip name="nitro-kinetic-press-comparison" :width="760" caption="React a la izquierda y Vue a la derecha. Toques reales en el simulador de iPhone 17 Pro con iOS 27.0 y el emulador de Pixel 6 con Android 15 controlan la apertura, la reproducción, las notas y el movimiento reducido. Ambos lados se reproducen a velocidad normal. Los cortes alinean el inicio de cada escena." />

## Reproducción

La traslación usa puntos en iOS y dp en Android. La opacidad va de 0 a 1, la escala debe ser positiva y la rotación se expresa en grados. La duración y el retraso se expresan en milisegundos. Al cambiar el destino de una propiedad se conservan la posición y la velocidad del resorte mientras las demás continúan. La promesa finished se resuelve con false tras reemplazar o cancelar. Cada animación admite pause, play y cancel. El controlador admite suspend, resume y dispose.

La beta consulta la preferencia de movimiento al iniciar o reanudar la reproducción. Configura reducedMotion en always para reducir el movimiento. Asigna una clave al elemento reciclado y detén el canal antes de cambiar su estilo. Un controlador creado con nitroMotion(view) requiere llamar a dispose. Los gestos de la demo pertenecen a NitroUI.

El método preset admite fadeIn, fadeInUp, popIn, fadeOut y fadeOutDown. Pasa index * 45 como segundo argumento para escalonar las entradas de 45 ms en 45 ms. En el navegador usa el [runtime Web](./web-runtime).

## Demostraciones nativas

El bloque invierte su dirección mientras la escala sigue animándose. Al quitarlo y restaurarlo se reemplaza la referencia nativa.

<Clip name="nitro-react-ios" caption="React oficial · simulador de iPhone 17 Pro con iOS 27.0. Un toque invierte el movimiento del resorte mientras continúa la animación de escala. El bloque se elimina, se restaura y se anima de nuevo." />

<Clip name="nitro-react-android" caption="React oficial · emulador de Pixel 6 con Android 15. Un toque invierte el movimiento del resorte mientras continúa la animación de escala. El bloque se elimina, se restaura y se anima de nuevo." />

<Clip name="nitro-vue-ios" caption="NitroUI Vue · simulador de iPhone 17 Pro con iOS 27.0. Un toque invierte el movimiento del resorte mientras continúa la animación de escala. El bloque se elimina, se restaura y se anima de nuevo." />

<Clip name="nitro-vue-android" caption="NitroUI Vue · emulador de Pixel 6 con Android 15. Un toque invierte el movimiento del resorte mientras continúa la animación de escala. El bloque se elimina, se restaura y se anima de nuevo." />
