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

En iOS, una máscara `CAGradientLayer` anima su `locations` en Core Animation. En Android, un drawable en el overlay de la vista aplica la misma máscara con un `LinearGradient` que mueve un `ValueAnimator`. En ambas plataformas la reproducción se repite de forma nativa, sin callbacks JavaScript por fotograma. Los cambios de diseño cambian el tamaño de la máscara sin reiniciar el barrido.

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

<Clip name="effect-handles-android" caption="Emulador Android 16 (API 36): Pause detiene el shimmer, el loader, la entrada del texto y el número rodante en el mismo fotograma; Play los continúa. Toques reales por ADB, velocidad original; no es evidencia de un dispositivo físico." />

`pause()` detiene el barrido en su fotograma actual y `play()` continúa desde ahí. `suspend()` y `resume()` son la misma retención para un propietario, como una pantalla en caché; el barrido solo corre cuando ninguno lo retiene. `paused`, `suspended` y `disposed` informan el estado, y `cancel()` y `dispose()` hacen lo mismo que llamar al handle. Una retención pedida antes de que la vista cargue se aplica cuando el barrido empieza y sobrevive a descargar y recargar.

`scope.add(shimmer(view))` permite que un ámbito de movimiento pause el barrido durante la suspensión y lo quite al descartarse. iOS congela el reloj de la máscara y Android pausa su animator.

## Compatibilidad {#compatibility}

**Código posterior a RC.18.4, aún no publicado.** Android dibuja el mismo barrido, con la misma opción y el mismo valor predeterminado, una vez que la app se recompila con el código nativo de esta versión. Sin ese código, `shimmer()` devuelve un handle inerte que ya está `disposed`.

<Clip name="shimmer-android" caption="Emulador Android 16 (API 36): la banda recorre la tarjeta de esqueleto, sigue un cambio de tamaño, Stop devuelve la tarjeta a su estado normal y Start reanuda el barrido. Toques reales por ADB, velocidad original; no es evidencia de un dispositivo físico." />

La banda se dibuja en el overlay de la vista, así que la vista conserva su drawable de fondo, el foreground, los bordes, el recorte y cualquier `RenderEffect`. No se reemplaza nada; un `RenderEffect` de desenfoque también suaviza la banda, porque se aplica a todo lo que dibuja la vista. La máscara necesita el contenido de la vista en una capa fuera de pantalla: una vista sin tipo de capa recibe una capa de hardware mientras dura el barrido, y la limpieza, la descarga o Reducir movimiento la devuelven a su estado anterior. Una vista que ya tiene una capa de hardware o de software la conserva.

El animator se detiene mientras la vista no se dibuja: oculta, desacoplada o en una activity detenida. La descarga, que NativeScript también hace cuando la app pasa a segundo plano, quita el overlay, y la carga inicia un nuevo barrido. Una escala de duración de animación igual a cero (Quitar animaciones) cuenta como Reducir movimiento, también cuando se activa durante el barrido.

Con Reducir movimiento habilitado, el marcador de posición permanece estático en su opacidad normal. Cambiar esa preferencia mientras el brillo está activo elimina o reanuda el barrido automáticamente.
