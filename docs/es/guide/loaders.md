# Indicadores de carga {#loaders}

**Soporte Web desde RC.10:** estos efectos también están disponibles mediante métodos del runtime y sus scopes en [`/web`](./web-effects). Estas APIs están incluidas en RC.10.

Agregar un indicador de carga a una vista vacía:

<Clip name="loaders" caption="Puntos, barras y un anillo." />

```ts
import { loader } from '@rafaelaugusto/jolt'

const stopLoading = loader(slot, {
  style: 'dots',
  color: '#71717a',
  size: 48,
  duration: 1200,
})

stopLoading() // when the content is ready
```

El indicador permanece centrado en el objetivo. Utiliza un `CAReplicatorLayer` con una capa fuente animada: tres puntos pulsantes, cinco barras de ecualizador o doce puntos que se desvanecen alrededor de un anillo. Core Animation reproduce el bucle sin devoluciones de llamada JavaScript por fotograma ni vistas NativeScript adicionales. En Android, un drawable del overlay utiliza la misma geometría sin vistas adicionales ni callbacks JavaScript por fotograma.

## Opciones {#options}

| Opción     | Predeterminado | Significado                                                                        |
| ---------- | -------------- | ---------------------------------------------------------------------------------- |
| `style`    | `'dots'`       | `'dots'`, `'bars'` o `'ring'`.                                                     |
| `color`    | `'#71717a'`    | Una cadena de colores NativeScript.                                                |
| `size`     | `48`           | Ancho y alto máximos en DIPs. Se encoge para adaptarse a los límites del objetivo. |
| `duration` | `1200`         | Milisegundos por ciclo.                                                            |

El tamaño y la duración deben ser números finitos positivos. Se muestran opciones no válidas antes de reemplazar un cargador existente. El indicador sigue los cambios de diseño sin reiniciar su animación.

El objetivo necesita un ancho y alto distintos de cero; el cargador no le da un tamaño intrínseco. Agrega una capa sin cambiar el contenido existente, enmascarar, transformar o realizar pruebas de impacto. Un `GridLayout` vacío es una ranura adecuada. El recorte existente aún se aplica.

```vue
<GridLayout ref="slot" width="80" height="64" accessibilityLabel="Loading results" />
```

Establece una etiqueta accesible o proporciona un estado de carga cercano en la aplicación. Las capas decorativas no crean elementos de accesibilidad y Jolt deja la configuración de accesibilidad del objetivo sin cambios.

## Limpieza y ciclo de vida {#cleanup-and-lifecycle}

`loader()` acepta una vista o una referencia que contiene una y devuelve una función de limpieza idempotente. Iniciar otro cargador en el mismo objetivo reemplaza al anterior. Una función de limpieza anterior no puede eliminar su reemplazo. Utilice la función devuelta para detener el cargador; `stop(view)` controla las orugas `animate()`.

Las llamadas realizadas antes de la carga esperan una ventana y un diseño distinto de cero. La descarga, incluso cuando la aplicación pasa a segundo plano, elimina las capas nativas y el observador de Reducción de movimiento. La carga recrea el indicador. Un objetivo de tamaño cero lo elimina temporalmente hasta que vuelva a tener un diseño utilizable.

La limpieza explícita también elimina los oyentes y evita cualquier reinicio. Mantenga la función y llámela cuando se elimine el componente propietario.

## Pausar y reanudar {#pause-and-resume}

La función de limpieza devuelta también es un handle:

```ts
const busy = loader(indicator, { style: 'dots' })
busy.pause()
busy.play()
busy()
```

`pause()` detiene el indicador en su fotograma actual y `play()` continúa sin reiniciar el ciclo. `suspend()` y `resume()` son la misma retención para un propietario, como una pantalla en caché, y el indicador solo corre cuando ninguno lo retiene. `paused`, `suspended` y `disposed` informan el estado. Una retención pedida antes de que el objetivo cargue se aplica cuando se crea el indicador.

Adóptalo con `scope.add(loader(view))` para pausarlo durante la suspensión del ámbito y quitarlo al descartarse. iOS congela el reloj del replicador. Android conserva la posición mediante un animador ajustable.

## Reducir movimiento y plataformas {#reduce-motion-and-platforms}

Con Reducir movimiento habilitado, los puntos, barras o anillos permanecen visibles sin animación. El cargador responde a los cambios de preferencias mientras está cargado y reanuda el movimiento si la configuración está desactivada.

**Desde 0.1.0-rc.19.** Android dibuja puntos, barras y el anillo con las mismas opciones y valores predeterminados una vez que la app se recompila con el código nativo de esta versión; sin ese código, `loader()` devuelve un handle inerte que ya está `disposed`. El indicador se dibuja en el overlay del objetivo, por encima de sus hijos, y el objetivo conserva su drawable de fondo, el foreground, el tipo de capa y cualquier `RenderEffect`. El animator se detiene mientras el objetivo no se dibuja: oculto, desacoplado o en una activity detenida. Una escala de duración de animación igual a cero (Quitar animaciones) cuenta como Reducir movimiento, también cuando se activa con el loader en marcha.

<Clip name="loaders-android" caption="Emulador Android 16 (API 36): puntos, barras y anillo en los colores pedidos, ajustados a espacios de 28 DIPs y de vuelta, y luego detenidos e iniciados de nuevo. Toques reales por ADB, velocidad original; no es evidencia de un dispositivo físico." />

## Cuando JavaScript está ocupado {#busy-thread}

Tras recompilar la app, las vistas Android con aceleración de hardware en API 25 o superior usan `AnimatedVectorDrawable` para el ciclo predeterminado de 1200 ms. El color y el tamaño siguen las opciones. Otras duraciones, API 24, renderizado por software y recursos ausentes usan `ValueAnimator` en el hilo de interfaz. Solo el bucle vectorial en curso es independiente. Iniciar, detener y pausar dependen del hilo de interfaz. Como Android no permite ajustar la posición del vector, al pausar u ocultar la vista el animador de interfaz toma la fase estimada. El vector vuelve al inicio del siguiente ciclo tras reanudar.

Los tres indicadores vectoriales cambiaron durante cada uno de los seis bloqueos de 300 ms en un emulador Android 16. Los controles de 1201 ms quedaron inmóviles. Los indicadores Web actuales cambiaron en las seis ventanas de cada navegador (Chromium, Firefox y WebKit), mientras el control JavaScript por fotograma quedó inmóvil. La prueba muestra avance visible. Falta medir la fluidez en un teléfono.

<Clip name="loader-busy-emulator" caption="Emulador Android 16, compilación de producción. La marca amarilla precede a cada bloqueo de 300 ms. Compara la fila superior con los controles del hilo de interfaz debajo. Falta la validación en un teléfono físico." />
