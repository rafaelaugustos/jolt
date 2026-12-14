# Escala de tiempo y movimiento reducido {#time-scale-and-reduced-motion}

`configure()` cambia la configuración global. Cada uno aplica a animaciones que inician después de la llamada; lo que ya se está reproduciendo mantiene su ritmo. Los valores no válidos se lanzan antes de que algo cambie.

<Clip name="tuning" caption="El patio de recreo a una quinta parte de la velocidad." />

```ts
import { configure } from '@rafaelaugusto/jolt'

configure({ timeScale: 0.2 }) // everything five times slower
configure({ reducedMotion: 'always' }) // transforms jump, opacity still fades
```

## Escala de tiempo {#time-scale}

Afinar un resorte a toda velocidad es una conjetura. En su lugar, ralentice todo:

```ts
configure({ timeScale: 0.2 })
configure({ timeScale: 1 }) // back to normal
```

La escala de tiempo debe ser un número finito positivo. Amplía toda la línea de tiempo de cada animación del motor: duraciones, retrasos, escalonamiento, repeticiones, tiempo de asentamiento del resorte, decaimiento y posiciones de secuencia. `animate()`, `decay()`, `sequence()`, `press()`, `scrollLinked()` y `animateText()` lo siguen, tanto en iOS como en Android, porque Jolt calcula la curva en JavaScript y le entrega a la plataforma su duración.

```ts
configure({ timeScale: 0.5 })
const animation = animate(card, { x: 100 }, { duration: 300, delay: 100 })
animation.duration // 800: the delay and the motion both doubled
```

La trayectoria sigue siendo la misma, solo que más lenta. Los fotogramas clave se muestrean por segundo de reproducción, por lo que un resorte ralentizado mantiene el detalle cerca de su exceso. Una animación que interrumpe una ralentizada aún comienza desde el valor en pantalla, a la velocidad en pantalla. `progress` sigue funcionando de 0 a 1; `duration` informa los milisegundos extendidos.

Las animaciones vinculadas al desplazamiento establecen el progreso a partir del desplazamiento del desplazamiento, por lo que su apariencia no cambia. Los puntos hápticos son fracciones de la línea de tiempo y se mueven con ella.

Los bucles nativos mantienen su propia sincronización: [brillar](./shimmer), [cargadores](./loaders), [imágenes líquidas](./liquid), [partículas](./particles), [Efectos SF Symbol](./symbol-effects) y [revelaciones circulares](./reveal). Las animaciones de la plataforma fuera de Jolt tampoco se modifican.

La configuración de animaciones lentas del simulador iOS solo ralentiza el Core Animation, y el Android no tiene equivalente por aplicación. La escala de tiempo es la misma en ambas plataformas y funciona en dispositivos, lo que la hace útil para compararlos.

## Movimiento reducido {#reduced-motion}

iOS tiene Reducir movimiento y Android tiene Eliminar animaciones. Jolt los sigue por defecto:

```ts
configure({ reducedMotion: 'user' }) // the default: follow the platform setting
configure({ reducedMotion: 'always' }) // reduce regardless, to check the result
configure({ reducedMotion: 'never' }) // play everything
```

Con movimiento reducido, traslación, escala, rotación, [rutas de movimiento](./paths), [esquinas, bordes y sombras](./decorations) y [decadencia](./decay) saltan a sus valores finales en lugar de animarse. Opacity y [colores](./colors) aún se animan, de la misma manera que lo maneja Framer Motion, por lo que el contenido sigue apareciendo y desapareciendo. No hay cambios en la API: `finished` se resuelve con `true`, una secuencia pasa al siguiente paso de inmediato, `press()` se rompe y un grupo escalonado aterriza junto.

```ts
await animate(card, 'fadeInUp') // the card is in place, the fade still plays
```

Repeticiones infinitas y los ajustes preestablecidos de atención permanecen en reposo en lugar de repetirse. La preferencia se lee cuando comienza cada animación, por lo que se aplica un cambio a partir de la siguiente. Los efectos que verifican la plataforma por sí solos siguen la misma preferencia, incluidos `always` y `never`: [texto](./text), [brillar](./shimmer), [cargadores](./loaders), [imágenes líquidas](./liquid), [partículas](./particles), [Efectos SF Symbol](./symbol-effects) y [revelaciones circulares](./reveal).

En iOS la configuración proviene de `UIAccessibilityIsReduceMotionEnabled()`. En Android, Eliminar animaciones establece la escala de duración del animador en cero, que Jolt lee hasta `ValueAnimator.areAnimatorsEnabled()` en Android 8 y versiones posteriores, y desde la configuración global anterior.

## Leyendo la preferencia {#reading-the-preference}

Una pantalla puede hacer más que omitir el movimiento: mostrar una ilustración fija o dejar caer un chapoteo por completo. Lea la misma preferencia que utiliza Jolt:

```ts
import { onReducedMotion, reducedMotion } from '@rafaelaugusto/jolt'

reducedMotion() // true or false, right now
const off = onReducedMotion((reduced) => {
  // called with the new value when it changes
})
off()
```

`reducedMotion()` informa lo que aplica Jolt: la configuración de plataforma con `user`, `true` con `always`, `false` con `never`. `onReducedMotion()` vuelve a llamar solo cuando ese valor cambia, desde `configure()` o desde la plataforma. En iOS, el cambio llega de inmediato, a través de la notificación de Reducir movimiento, incluidos los cambios desde el Centro de control. El observador general Android vuelve a comprobar cuando la aplicación vuelve al primer plano. [Partículas](./particles#platforms-and-timing) también observa la escala del animador de forma nativa: cambiarla a cero cancela los efectos activos inmediatamente, incluso cuando la preferencia de Jolt es `never`.

En Vue, [`useReducedMotion()`](./vue#reduced-motion) proporciona una referencia que se mantiene actualizada hasta que se desmonta el componente.

Para jugar todo y aun así decidir tú mismo, elige `never` y lee la configuración de la plataforma en la aplicación.

## Frecuencia de fotogramas {#frame-rate}

Por defecto, cada animación de Jolt pide la frecuencia máxima de la pantalla, hasta 120 Hz en un iPhone con ProMotion. Un bucle lento o un fundido largo no necesita tantos fotogramas. `frameRate: 'motion'` hace que cada animación pida la frecuencia que necesita su movimiento:

```ts
configure({ frameRate: 'motion' }) // el valor por defecto es 'maximum'
```

Jolt lee el tramo más rápido de cada curva muestreada, así que una curva con easing o spring se juzga por su velocidad máxima, no por su media:

| Movimiento                                                                          | Petición en iOS             | Petición en Android |
| ----------------------------------------------------------------------------------- | --------------------------- | ------------------- |
| Se mueve a más de 240 DIP/s, o escala o gira una vista que aún no tiene tamaño      | 80–120 Hz, como por defecto | `HIGH`              |
| Se mueve entre 30 y 240 DIP/s                                                       | 30–60 Hz                    | `NORMAL`            |
| Se mueve a hasta 30 DIP/s                                                           | 15–30 Hz                    | `LOW`               |
| Opacidad, opacidad de sombra o color que cambia hasta su rango completo por segundo | 15–30 Hz                    | `LOW`               |
| Opacidad, opacidad de sombra o color que cambia más rápido                          | 30–60 Hz                    | `NORMAL`            |

La traslación y las decoraciones medidas en DIPs (radio de esquinas, ancho de borde, radio y desplazamiento de sombra, elevación) cuentan su propio cambio. Una escala cuenta la mitad del ancho o del alto de la vista por unidad, y una rotación cuenta la distancia que recorre su esquina, así que ambas usan el tamaño ya medido cuando empieza la animación. Los colores cuentan el mayor cambio entre canales. Los umbrales mantienen el paso de cada fotograma en como máximo 1 DIP a 30 Hz y 4 DIP a 60 Hz.

Cada animación se juzga por separado. En iOS, cada animación de Core Animation lleva su propio `preferredFrameRateRange`: un nivel menor prefiere 60 o 30 Hz y deja que el sistema baje hasta la mitad, y el sistema dibuja a la frecuencia más alta que pida una animación visible. En Android la petición pertenece a la vista: pide el nivel más alto entre sus animaciones en curso y recupera su propia petición cuando la última termina o se detiene. Los gestos, el scroll y las animaciones fuera de Jolt mantienen sus propias frecuencias, y cada plataforma puede elegir una frecuencia menor por energía, temperatura o accesibilidad.

La petición necesita iOS 15 o Android 15 (API 35). Las versiones anteriores la ignoran. Las frecuencias por encima de 60 Hz en iPhone también necesitan [`CADisableMinimumFrameDurationOnPhone`](./install#promotion-on-ios). Los navegadores no tienen una API para pedir una frecuencia: `requestAnimationFrame` y Web Animations siguen la pantalla, así que el runtime web no tiene la opción `frameRate`.

<Clip name="configure-frame-rate-ios" :width="420" caption="iPhone 17 Pro físico, toques hechos por XCTest: el laboratorio de frecuencia en maximum y luego en motion, con la frecuencia que pide cada bucle bajo su nombre. ReplayKit graba a 60 fotogramas por segundo, así que el vídeo muestra las peticiones, no la frecuencia que eligió la pantalla." />

`'maximum'` sigue siendo el valor por defecto y `'motion'` sigue siendo opcional, porque ningún teléfono físico ha mostrado todavía que `'motion'` ahorre fotogramas o energía. En un iPhone 17 Pro físico, iOS ya dibujó los seis bucles lentos de la demo a unos 48 Hz con el valor por defecto, y `'motion'` los dibujó a la misma frecuencia. No se pudo leer la energía porque el teléfono estaba cargando. En un POCO M3 Pro 5G físico (Android 16), las peticiones llegaron al sistema, pero ese teléfono no tiene frecuencia de actualización adaptativa: su pantalla de 90 Hz se quedó en 90 Hz y la app dibujó unos 90 fotogramas por segundo con ambas políticas. En un emulador de Android 15, el laboratorio de frecuencia de la demo pidió `LOW` para sus bucles lentos de flotar, respirar, latir y teñir, y `NORMAL` para los de desplazar y girar. Un emulador muestra qué peticiones se hacen, no cuánto ahorran.
