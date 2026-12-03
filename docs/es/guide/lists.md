# Filas de listas {#list-rows}

Disponible en **0.1.0-rc.16**. Consulte [contratos de movimiento](./motion-contracts) para gestos/velocidad y novedades SwiftUI, y [colecciones y scroll](./collections-scroll) para transferencia continua, CollectionView y reordenación horizontal/RTL.

RC.15 (Beta): consulte [valores combinados, scroll nativo, salidas y listas por clave](./values-scroll-lists) para las adiciones y sus límites.

Reproduzca una entrada en cada fila de un `ListView` a medida que se desplaza a la vista:

<Clip name="lists-android" caption="Filas que aparecen gradualmente a medida que se desplaza la lista, en Android." />

```ts
import { animateItems } from '@rafaelaugusto/jolt'

const unlink = animateItems(listView, 'fadeInUp')
```

Cada fila que entrega la lista reproduce la animación, con los mismos fotogramas clave, ajustes preestablecidos y transiciones que [`animate()`](./animating). Una fila que aún no está en la pantalla toma su primer fotograma clave de inmediato y se reproduce una vez que la lista lo presenta, por lo que nada parpadea primero con la opacidad total.

```ts
animateItems(listView, { opacity: [0, 1], x: [-16, 0] }, { duration: 250 })
animateItems(listView, 'popIn', 'bouncy')
```

Cada fila se anima sola cuando aparece, por lo que `stagger` no tiene nada que espaciar y se rechaza.

## Filas recicladas {#recycled-rows}

Las listas reutilizan un puñado de vistas de filas mientras te desplazas. Cuando se reutiliza una fila para otro elemento, Jolt detiene lo que aún se estaba reproduciendo y comienza la entrada nuevamente desde el primer fotograma clave. El resto de las animaciones de la fila, iniciadas con su propio código, se dejan solas.

Con `once`, cada elemento de datos se anima solo la primera vez que aparece. En su lugar, una fila reutilizada para un elemento que ya se mostró se asienta en los valores finales:

```ts
animateItems(listView, 'fadeInUp', { once: true })
```

Los elementos se rastrean por identidad: un objeto cuenta como el mismo elemento mientras se mantiene la misma referencia, y un elemento primitivo se recuerda por su índice. Reemplazar los elementos con nuevos objetos los anima nuevamente.

## ¿Qué listas {#which-lists}

El objetivo es el núcleo `ListView`, o cualquier cosa que notifique a `itemLoading` con las filas `index` y `view` y enumere sus filas realizadas a través de `eachChildView`, que también es el contrato de la comunidad CollectionView. Las listas seccionadas informan la sección con el índice. Los objetivos ajustados, como una referencia de plantilla NativeScript-Vue, funcionan de la misma manera que con `animate()`.

## Limpieza {#cleanup}

El valor de retorno es una función de limpieza idempotente:

```ts
unlink() // stop listening and settle every row at its end values
```

Descargar la lista también elimina el efecto, por lo que una página almacenada en caché necesita una nueva llamada cuando regresa. Las filas se detienen en los valores que muestran y luego se mueven a los valores finales que la animación habría alcanzado, de modo que ninguna fila quede medio desvanecida. Los valores finales que dependen de la vista, como los fotogramas clave `null`, las animaciones relativas y las rutas de movimiento, se dejan donde se detuvieron.

[Recetas nativas completas](recipes.md)

Cada fila libera su animación de entrada al descargarse y estabiliza sus propiedades. El vínculo no retiene celdas fuera de pantalla hasta descargar toda la lista.

## Vistas que entran en un ScrollView {#viewport-enter}

Las tarjetas, secciones y entradas de una línea de tiempo dentro de un `ScrollView` normal no son filas de lista. `viewportEnter()` reproduce una entrada cuando cada una aparece al desplazarse:

```ts
import { viewportEnter } from '@rafaelaugusto/jolt'

const entrance = viewportEnter(cards, 'fadeInUp', {
  amount: 0.3,
  transition: { type: 'spring', duration: 620, stagger: 70 },
})
```

<Clip name="viewport-enter-ios" caption="Simulador de iPhone 17 Pro, iOS 26.2: las tarjetas entran mientras la demo desplaza el ScrollView por código y repiten la entrada al volver con once: false. Sin dedo." />

<Clip name="viewport-enter-android" caption="Emulador Android 16 (API 36): las mismas tarjetas entrando con deslizamientos reales por ADB y repitiendo la entrada al volver con once: false. Velocidad original." />

Los objetivos son vistas o refs. La animación son keyframes o un preset, `fadeInUp` si se omite.

`stagger` separa los objetivos que entran en la misma pasada, según su orden en la lista que pasaste. Un objetivo que entra solo empieza de inmediato, por abajo que esté en la lista, y `from` cuenta dentro de la pasada. Los objetivos ya visibles cuando empieza la entrada forman la primera pasada y se escalonan entre sí. Desde 0.1.0-rc.20, el `viewportEnter()` de la Web sigue la misma regla, y cada callback del `IntersectionObserver` es una pasada.

<Clip name="web-viewport-arrival-chromium" caption="Chromium 156 en macOS arm64, desplazamiento real con la rueda del ratón en el laboratorio Web de ciclo de vida: las dos tarjetas visibles al inicio se escalonan, las que entran solas empiezan de inmediato y tres bloques que llegan juntos se suceden cada 160 ms. Velocidad original; entrada con rueda, no táctil." />

| Opción       | Por defecto                          | Significado                                                                                                         |
| ------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `root`       | el `ScrollView` ancestro más cercano | el ancestro desplazable que se observa                                                                              |
| `once`       | `true`                               | solo la primera vez; `false` repite cuando el objetivo sale por completo y vuelve                                   |
| `amount`     | `'some'`                             | parte del objetivo que debe estar dentro: de 0 a 1, `'some'` o `'all'`                                              |
| `margin`     | `0`                                  | DIPs añadidos a la caja del root, como un número o `{ top, right, bottom, left }`; los valores negativos la reducen |
| `transition` | ninguno                              | las opciones o el nombre de spring que acepta `animate()`                                                           |
| `disabled`   | `false`                              | empieza sin observar                                                                                                |

Cuentan los dos ejes, así que un `ScrollView` horizontal funciona igual. Un objetivo más grande que el root se mide respecto al área del root.

La visibilidad sale de los eventos de scroll del root y de los cambios de layout del objetivo y de sus ancestros. Las posiciones se miden una vez tras un cambio de layout y desde entonces se comparan con el desplazamiento; no hay temporizador ni trabajo por fotograma mientras nada se mueve. Un objetivo que sale en mitad de su entrada se asienta en los valores finales.

Descargar un objetivo libera sus listeners, y cargarlo otra vez vuelve a observarlo. Llama a `refresh()` después de mover un objetivo a otro padre, o cuando una transformación cambió su posición sin layout. El handle también informa y controla el observador:

```ts
entrance.pending
entrance.completed
entrance.update({ disabled: true })
entrance.refresh()
entrance.dispose()
```

`pending` cuenta las entradas en curso y `completed` los objetivos que terminaron la suya. Desactivar asienta lo que se está reproduciendo y cuenta los objetivos visibles como ya entrados.

Con movimiento reducido, las transformaciones saltan a sus valores finales, así que nada se desplaza; la opacidad conserva su tiempo, como en `animate()`.

Un ámbito de movimiento la posee como a sus otros helpers. La suspensión deja de observar y asienta lo que se reproduce, la reanudación mide de nuevo, y descartar el ámbito descarta la entrada:

```ts
const scope = motionScope()
scope.viewportEnter(cards, 'fadeInUp', { once: false })
```

Las filas recicladas de `ListView` siguen usando `animateItems()`. Las unidades son DIPs; el `viewportEnter()` de la Web recibe márgenes CSS y observa elementos con `IntersectionObserver`.
