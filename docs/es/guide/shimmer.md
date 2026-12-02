# Brillo deslizante {#shimmer}

**Soporte Web desde RC.10:** estos efectos también están disponibles mediante métodos del runtime y sus scopes en [`/web`](./web-effects). Estas APIs están incluidas en RC.10.

Barra una banda de luz a lo largo de un marcador de posición de carga:

<Clip name="shimmer" caption="Un brillo sobre la carga de marcadores de posición." />

```ts
import { shimmer } from '@rafaelaugusto/jolt'

const stopShimmer = shimmer(placeholder)
// Once the content is ready:
stopShimmer()
```

Pasar una vista o un árbitro que tenga una. Aplíquelo a un recipiente para barrer todas sus formas de esqueleto juntas. La máscara cambia su opacidad, por lo que sus colores y el fondo determinan el contraste; las formas claras sobre un fondo oscuro crean un barrido brillante.

## Sincronización {#timing}

```ts
const stopShimmer = shimmer(placeholder, { duration: 2000 })
```

`duration` son milisegundos por barrido, incluida la banda que entra y sale de la vista. El valor predeterminado es `1500`. Debe ser un número finito positivo.

En iOS, una máscara `CAGradientLayer` anima su `locations` en Core Animation. La reproducción se repite de forma nativa, sin devolución de llamada JavaScript por cuadro. Los cambios de diseño cambian el tamaño de la máscara sin reiniciar el barrido.

## Limpieza {#cleanup}

La función devuelta elimina el brillo y sus oyentes. Llamarlo de nuevo es inofensivo. Iniciar otro shimmer en la misma vista reemplaza al anterior; su antigua función de limpieza no puede detener el nuevo efecto.

Las llamadas realizadas antes de cargar esperan la vista y un diseño distinto de cero. Al descargar la vista se elimina la máscara nativa y el observador de accesibilidad; cargarlo nuevamente inicia un nuevo barrido. Esto también maneja el fondo y el regreso a la aplicación. Llame a la función devuelta para finalizar el brillo de forma permanente, incluso mientras la vista está descargada.

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import { shimmer } from '@rafaelaugusto/jolt'

const placeholder = ref()
let stop: (() => void) | undefined

onMounted(() => {
  stop = shimmer(placeholder.value)
})
onUnmounted(() => stop?.())
</script>

<template>
  <StackLayout ref="placeholder" />
</template>
```

Las máscaras existentes, incluidas las rutas de clip NativeScript, permanecen en su lugar. La limpieza elimina solo el gradiente de Jolt. Shimmer no cambia las propiedades de opacidad, transformación, interacción o accesibilidad de la vista. Utilice `stopShimmer()` para detenerlo; `stop(view)` controla las orugas `animate()`.

## Pausar y reanudar {#pause-and-resume}

La función de limpieza devuelta también es un handle, así que el barrido puede esperar mientras su pantalla está en caché o cubierta:

```ts
const placeholder = shimmer(card)
placeholder.pause()
placeholder.play()
placeholder()
```

<Clip name="effect-handles-ios" caption="Simulador de iPhone 17 Pro, iOS 26.2: Pause detiene el shimmer, el loader, la entrada del texto y el número rodante en el mismo fotograma; Play los continúa." />

`pause()` detiene el barrido en su fotograma actual y `play()` continúa desde ahí. `suspend()` y `resume()` son la misma retención para un propietario, como una pantalla en caché; el barrido solo corre cuando ninguno lo retiene. `paused`, `suspended` y `disposed` informan el estado, y `cancel()` y `dispose()` hacen lo mismo que llamar al handle. Una retención pedida antes de que la vista cargue se aplica cuando el barrido empieza y sobrevive a descargar y recargar.

`scope.add(shimmer(view))` permite que un ámbito de movimiento pause el barrido durante la suspensión y lo quite al descartarse. En Android, donde el shimmer no se ejecuta, el handle es inerte y ya está `disposed`.

## Compatibilidad {#compatibility}

Esta primera implementación es **Solo iOS**. En Android, el marcador de posición permanece sin cambios y la función de limpieza no hace nada.

Con Reducir movimiento habilitado, el marcador de posición permanece estático en su opacidad normal. Cambiar esa preferencia mientras el brillo está activo elimina o reanuda el barrido automáticamente.
