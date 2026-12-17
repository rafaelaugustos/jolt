# Runtime Web finito

RC.15 (Beta): consulte [valores combinados, scroll nativo, salidas y listas por clave](./values-scroll-lists) para las adiciones y sus límites.

Equivalente Web: [partículas, superficies e imágenes](./web-surfaces). Disponible desde RC.10.

**Soporte Web desde RC.10:** estos efectos también están disponibles mediante métodos del runtime y sus scopes en [`/web`](./web-effects). Estas APIs están incluidas en RC.10.

Disponible desde RC.9: [gestos, zoom de imágenes, scroll coordinado, refresh y reorder](./web-gestures).

Desde RC.8: [montaje Vue/Nuxt, entradas por identidad y scroll horizontal LTR/RTL](./web-collections).

**También en RC.7:** [ámbitos, puntero/viewport y configuración continua Vue](./web-lifecycle), además de [geometría de overlays, elementos compartidos, recetas y diagnóstico](./web-interactions). La adopción en Mavis sigue separada.

**Desde RC.7:** [colores, bordes, pintura continua, tamaño real, FLIP y escenas con seek](./web-visual) amplían este runtime. La paridad completa continúa en [#236](https://github.com/rafaelaugustos/jolt/issues/236).

Desde **0.1.0-rc.5**, la entrada `@rafaelaugusto/jolt/web` usa el compilador portátil de Jolt y WAAPI directamente sobre elementos HTML, sin depender de Vue, React o NativeScript. Consulta la [instalación](./install#experimental-web-candidate). Mavis completó la migración inicial de press/reveal y el ejemplo compartido de aplicación; la adopción de nuevas capacidades Web continúa [en Mavis](https://github.com/getcortexlabs/mavis-ui/issues/191).

RC.6 incluye [movimiento continuo Web](./web-dynamic), con valores, followers y drag/snap, además de [mapeos numéricos, geometría y scroll vertical](./web-support).

La entrada por puntero y teclado está en [Pulsación en Web](./web-press); la grabación siguiente sigue siendo la referencia del runtime finito.

<Clip name="web-runtime-chromium" :width="720" caption="Chromium 156 en macOS arm64, reproducción y clics reales a velocidad original: movimiento con opacidad, interrupción parcial, escala de la aplicación con contribución de presión, repetición inversa, pausa, seek, reanudación y movimiento reducido. Los botones ejercitan la contribución; el reconocimiento completo de puntero/teclado corresponde a #283." />

## Movimiento compatible {#supported-motion}

`x` e `y` usan píxeles CSS, `rotate` usa grados, `scaleX`/`scaleY` usan factores y `opacity` se limita a 0–1. `scale` se expande a ambos ejes; un eje explícito prevalece. El núcleo también anima `color`, `backgroundColor`, colores y anchos de borde y radios de esquina. Springs con destino definido, tweens, keyframes con `times` y `ease` por tramo, presets internos/personalizados, transiciones por propiedad, delay, stagger y repeticiones se ejecutan en el núcleo, a partir de la descripción portátil del movimiento de cada llamada. Las recetas numéricas nativas se comparten sin importar el runtime nativo.

Cada runtime pertenece a un documento. Configuración, presets, tokens de propiedad, efectos y limpieza pertenecen al contexto. Dos contextos no pueden controlar simultáneamente el mismo elemento. La entrada Web puede importarse sin DOM; crear el runtime exige un documento activo con WAAPI. No hay instalación global de driver.

```ts
// Entrada Web publicada.
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'

const motion = createWebRuntime(document)
// Las capas se ejecutan en el motor completo.
fullEngine(motion)
motion.set(card, { scale: 1.1 })
const move = motion.animate(card, { x: 240, opacity: 1 }, 'snappy')
motion.animate(card, { scale: 0.96 }, { layer: 'press', duration: 120 })
// La escala visual es 1.056. Soltar solo press conserva la escala de la aplicación.
motion.animate(card, { scale: 1 }, { layer: 'press', duration: 120 })
move.pause()
move.progress = 0.5
move.play()
const completed = await move.finished
motion.release(card)
motion.dispose()
```

## Núcleo y entradas de capacidades {#feature-entries}

`createWebRuntime()` devuelve el núcleo: `animate`, `set`, `stop`, `scope`, `configure`, `definePreset`, `release`, `dispose`, `refresh`, `observeGeometry`, `reducedMotion` y `onReducedMotion`. La misma entrada exporta `sequence(motion, steps)`. El núcleo convierte cada llamada en una descripción portátil del movimiento y la reproduce con WAAPI y easings `linear()`, sin bucle de frames. Una llamada a `animate()` ocupa 10,8 KiB gzip, frente a 30,8 KiB con el motor completo y 134 KiB cuando el runtime incluía todas las capacidades. Cada otra capacidad es una función en su propia entrada, listada en la [referencia de la API](./api#entries), y recibe el runtime o un scope como primer argumento. Cada función también está en su propio módulo, así que una página separada con code splitting que solo llama a `scrollLinked` no carga `drag` ni las demás funciones de gestos, aunque otra página las use. El scope sigue siendo dueño de lo que crea.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { press } from '@rafaelaugusto/jolt/web/press'
import { bind, motionValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
motion.animate(card, { opacity: [0, 1], y: [12, 0] }, 'smooth')
press(motion, button, { scale: 0.96 })
motion.scope((scope) => {
  const x = motionValue(scope, 0)
  bind(scope, card, { x })
})
```

El feedback de press, los motion values, los bindings y el movimiento ligado al scroll también se ejecutan en el núcleo: `press`, `motionValue`, `springValue`, `bind`, `scrollValue`, `scrollLinked` y `animate()` sobre un motion value no traen el motor completo. Los bindings escriben a través del mismo player, y un binding ligado al scroll se reproduce en una scroll timeline de CSS cuando el navegador la ofrece. Los ejemplos de `benchmarks/size/fixtures` comparan JavaScript de producción en KiB gzip, incluido el runtime. Usa `npm run size:check` para medir la versión local.

| Uso                                                      | Fixture                |    0.1.0 |    RC.30 |
| -------------------------------------------------------- | ---------------------- | -------: | -------: |
| Una llamada a `animate()`                                | `web-animate`          | 10,8 KiB | 10,1 KiB |
| `press(motion, button, { scale: 0.96 })`                 | `web-press`            | 13,8 KiB | 13,3 KiB |
| `motionValue`, `springValue` y `bind`                    | `web-values`           | 20,6 KiB | 20,4 KiB |
| Una barra de progreso con `scrollLinked`                 | `web-scroll`           | 19,5 KiB | 18,8 KiB |
| Una página con code splitting y una barra `scrollLinked` | chunk `scroll-linked`  | 25,6 KiB | 25,0 KiB |
| Press, valores y scroll con `usePress`/`useMotion`       | `web-react-features`   | 29,0 KiB | 28,5 KiB |
| Lo mismo con `useWebMotion().use()`                      | `web-vue-features`     | 29,5 KiB | 28,9 KiB |
| Lo mismo con las actions de Svelte                       | `web-svelte-features`  | 28,9 KiB | 28,4 KiB |
| Lo mismo con las directivas de Solid                     | `web-solid-features`   | 29,0 KiB | 28,5 KiB |
| Lo mismo con `joltPress` y `joltMotion`                  | `web-angular-features` | 31,2 KiB | 30,7 KiB |

Una animación dinámica cuesta 643 bytes gzip más que en RC.30. El núcleo observa las eliminaciones, conserva los estilos inline externos al liberar recursos y mantiene la cancelación parcial al cargar el motor. Para las llamadas estáticas compatibles, usa el [compilador](./compile).

### Motor completo {#full-engine}

Las funciones `gestures` y `haptic` ya funcionan en el núcleo junto con `press`, los valores y el movimiento vinculado al desplazamiento. `drag`, `timeline`, `scrollHeader`, `playbackProgress` y el layout aún cargan el motor completo. Los elementos que ya se mueven siguen desde su valor actual: los springs conservan su velocidad, los tweens desaceleran durante el tiempo que les queda, los bucles empiezan un ciclo nuevo y los delays pendientes conservan lo que falta. Handles, presets, scopes y observadores de geometría se transfieren, así que el código escrito para el núcleo sigue funcionando. El feedback de press, los bindings y los enlaces de scroll pasan al motor junto con sus elementos. Los motion values siguen reproduciéndose en el núcleo hasta que el motor instala su reproducción de valores, con `fullEngine()` o con una capacidad que anima valores por sí misma, y luego continúan allí con su velocidad.

El motor también reproduce lo que el núcleo deja fuera: [capas](./layers), trayectorias de movimiento y morphing de paths, gravedad, sombras, radios de esquina elípticos, `repeatDelay` y hápticos en elementos, y gravedad, `repeatDelay`, `easeTrack`, `acceleration` y `restitution` en motion values. En el núcleo, estas opciones lanzan un error que nombra `fullEngine()`, también después de `press()`, valores o enlaces de scroll, que no traen el motor. Trae el motor tú mismo cuando ninguna otra entrada lo haga:

```ts
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'

fullEngine(motion)
motion.animate(card, { scale: 0.96 }, { layer: 'press', duration: 120 })
```

Una página que usa una entrada que necesita el motor incluye ambos: el núcleo suma unos 7 KB gzip al motor. `fullEngine()` también instala la reproducción de valores, así que `@rafaelaugusto/jolt/web/engine` ocupa 33,1 KB, antes 31,6 KB.

### Actualización {#upgrading}

Cambia cada llamada de método por su función: `motion.reorder(list, options)` pasa a ser `reorder(motion, list, options)`, y `scope.drag(card)` pasa a ser `drag(scope, card)`. Los adaptadores de frameworks conservan `animate`, `press` y sus directivas. El helper `useWebMotion()` de Vue pierde `press`, `animateSize` y `animateLayout`; pasa `motion.scope()` a las funciones: `press(motion.scope(), el, { scale: 0.96 })`.

`motion.sequence(steps)` pasa a ser `sequence(motion, steps)` de `@rafaelaugusto/jolt/web`, y `motion.timeline(steps)` pasa a ser `timeline(motion, steps)` de `@rafaelaugusto/jolt/web/timeline`; pasa un scope de la misma forma. Las llamadas con capas, trayectorias de movimiento, gravedad, sombras o `repeatDelay` necesitan `fullEngine(motion)` antes, salvo que una entrada que necesita el motor ya lo haya traído. `press()`, los valores y los enlaces de scroll ya no lo traen: una página que dependía de ellos para capas o trayectorias llama a `fullEngine(motion)`.

Las compilaciones de producción también eliminan los mensajes de validación y lanzan un [código de error](./errors) corto cuando el bundler define `process.env.NODE_ENV` como `"production"`.

## Controles, composición y limpieza {#controls-and-cleanup}

Cada llamada controla sus canales lógicos y un reloj de origen. Traslación/rotación se suman; escala/opacidad se multiplican. Un efecto visual compuesto por superficie reproduce el resultado. Sustituir `x` conserva los demás canales y las contribuciones privadas. El handle anterior no recupera canales sustituidos al hacer seek o finalizar. Un fallo de preparación o del presupuesto de keyframes conserva la reproducción anterior.

`progress` abarca toda la timeline finita, incluidos delays y repeticiones. Buscar `1` en pausa permite retroceder; la reproducción termina al reanudarse. `stop()` mantiene los valores muestreados actuales y resuelve `finished` como `false`. La finalización natural conserva los valores finales y resuelve como `true`; una sustitución parcial hace que la llamada anterior resuelva como `false` al terminar sus canales restantes. Los handles terminados permanecen terminados. Efectos y relojes se eliminan al finalizar; los valores finales permanecen hasta que `release()` restaura los estilos inline originales. Se conservan los cambios inline externos al liberar.

Tanto el núcleo como el motor observan las eliminaciones del DOM, incluso en shadow roots. Los elementos se liberan sin esperar a la siguiente llamada. Los adapters de framework deben liberar las superficies al terminar su lifecycle. `dispose()` también elimina observers, listeners de preferencias y frames pendientes. En el motor, una timeline sin resolver mantiene la pose hasta activarse y `ready` resuelve al activarse o descartarse; en el núcleo, `ready` ya está resuelto. La reproducción finita normal no usa un bucle de frames de la biblioteca ni escrituras JavaScript de estilos por frame.

## Tiempo y movimiento reducido {#timing-and-reduced-motion}

La interrupción proyecta el inicio resuelto del reloj de origen sobre el reloj de performance del documento en el instante del comando. Ese timestamp ancla la composición y la nueva reproducción. Posición y velocidad proceden del modelo de origen; los movimientos pausados o pendientes transfieren velocidad cero. Esto evita usar un tick antiguo durante tareas largas. Presentación del navegador y precisión numérica se verifican por separado, incluida una interrupción a 2.000 px/s después de una tarea JavaScript ocupada en WebKit.

`reducedMotion: 'user'` sigue la preferencia activa del navegador. Activarla finaliza los canales de transform en sus valores finales; la opacidad continúa. Desactivarla permite movimientos futuros sin repetir canales terminados. `'always'` y `'never'` reemplazan la preferencia por contexto. `timeScale` afecta a tracks futuras. Las repeticiones normales/inversas aceptan 0–1.000 repeticiones, y `animate()` también acepta `repeat: Infinity` ([repeticiones sin fin](#endless-repeats)). El presupuesto predeterminado es de 6.001 keyframes preparados por track/superficie compuesta, configurable entre 2 y 60.001; superarlo rechaza la transacción. Este presupuesto rige en el motor; el núcleo muestrea como máximo 600 keyframes por efecto.

## Repeticiones sin fin {#endless-repeats}

`runtime.animate()` y el `animate()` de un scope aceptan `repeat: Infinity`, con `repeatType`, y con `repeatDelay` en el [motor completo](#full-engine). Los presets personalizados y un `motionValue()` numérico también lo aceptan.

```ts
const pulse = motion.animate(
  badge,
  { scale: [1, 1.12], opacity: [1, 0.7] },
  { duration: 800, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
)
pulse.pause() // mantiene la fase
pulse.play() // continúa desde ella
pulse.stop() // termina el bucle; finished se resuelve con false
```

<Clip name="web-endless-repeat-chromium" caption="Chromium en macOS, reproducción real en el navegador: un pulso con reverse, una flotación con reverse y un marquee en bucle. Pause detiene todos los bucles, Play continúa desde la fase retenida y Stop restaura los estilos originales." />

El bucle se reproduce hasta `stop()`, hasta que otra animación toma sus canales, hasta `release()` o hasta la eliminación. Ninguno deja un efecto, un timer o un estilo inline del bucle: `stop()` mantiene los valores muestreados como en cualquier reproducción y `release()` restaura los estilos inline originales. Como en nativo, `duration` es `Infinity`, leer o asignar `progress` lanza `RangeError` y `finished` sigue pendiente mientras el bucle se reproduce.

El navegador reproduce el bucle. En el núcleo, un bucle cuyos canales comparten el mismo timing se convierte en un solo efecto con iteraciones infinitas; los demás se muestrean en ventanas de dos segundos que se renuevan al terminar cada una. El motor prepara ciclos completos por delante del reloj, hasta 30 segundos o unos 256 keyframes y nunca menos de dos ciclos, y los renueva con un único timer antes de que se agoten. En ambos casos no hay bucle de frames ni escrituras de estilo por frame. En el motor, esos ciclos cuentan en el presupuesto de keyframes preparados, un bucle sin espacio para dos ciclos se rechaza y, con el documento oculto, el efecto queda detenido en la pose de ese instante, sin ningún timer programado. Cuando el documento vuelve a ser visible, el bucle continúa en la fase que alcanzó su reloj en ese intervalo. Un scope suspendido mantiene sus bucles en su fase hasta `resume()`.

Con movimiento reducido, los transforms quedan en reposo en su primer keyframe y `finished` se resuelve con `true`. La opacidad sigue en bucle, como en nativo. Activar la preferencia durante un bucle asienta sus canales de transform del mismo modo.

`sequence()`, `timeline()`, `press()` y `viewportEnter()` siguen siendo finitos y rechazan `repeat: Infinity`. La suite de navegador cubre transforms, opacidad, un color y un valor numérico en Chromium, Firefox y WebKit en macOS. No mide el consumo de batería ni el comportamiento del compositor durante horas de reproducción.

## Política de superficie y límites {#surface-policy-and-limits}

El runtime controla `transform` y `opacity` de una caja HTML montada y transformable. El orden es `base 2D estática × translate × rotate × scale`, conservando `transform-origin`. No admite transforms CSS individuales, bases 3D, animaciones/transiciones existentes ni estilos de movimiento inline con `!important`. Libere y recree antes de cambios CSS externos; no se monitorizan cambios arbitrarios de hojas de estilo/variables CSS. Use una superficie interna dedicada cuando otro código controle los estilos externos.

Los cambios admitidos de tamaño y pivote 2D conservan ownership con la [API de geometría de RC.6](./web-support#geometry); otros cambios externos siguen exigiendo release/recreación.

Esta guía cubre reproducción finita y repeticiones sin fin. Consulta [movimiento continuo](./web-dynamic) para valores, springs y drag/snap, y [soporte Web](./web-support) para mapeos, geometría y scroll vertical. Pan/pinch/rotación, zoom de imágenes, coordinación de scroll, encabezados/refresh y reorder interactivo están en [Gestos y scroll Web](./web-gestures). Las propiedades exclusivas del nativo y otros adapters quedan fuera de esta guía. Todavía no establece una API estable de referencias portátiles ni completa Mavis. WAAPI por sí sola no demuestra aceleración por compositor ni garantiza FPS.

## Referencia nativa y validación {#native-reference-and-validation}

El comportamiento nativo no cambia. Estas grabaciones nativas revisadas, en inglés, ilustran composición; no muestran el fixture Web ni una pantalla compartida de Mavis ejecutándose de forma nativa.

<Clip name="layers-ios" caption="Simulador iOS, demo nativa Layers existente: movimiento y feedback coexisten. Referencia nativa conservada, no es un dispositivo físico ni el nuevo runtime Web." />

<Clip name="layers-android" caption="Emulador Android, demo nativa Layers existente: movimiento y feedback coexisten. Referencia nativa conservada, no es un dispositivo físico ni el nuevo runtime Web." />

Con Node 22, ejecute `npm run web:runtime:typecheck`, `npm run web:runtime:test` y `npm run web:runtime` después de instalar las dependencias y Chromium/Firefox/WebKit de Playwright. El fixture abre en `http://127.0.0.1:4282`; deténgalo antes de los tests. El [informe de evidencias](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/web-runtime.md) describe relojes, referencias nativas compartidas, rollback, limpieza y comandos de grabación.

El [adapter Vue DOM opcional](./web-vue) ya ofrece refs declaradas y lifecycle de entrada/salida.
