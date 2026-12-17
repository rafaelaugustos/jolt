# Laboratorio de rendimiento web

¿Cuánto cuesta iniciar mil animaciones? ¿Puede seguir abriéndose un panel mientras una tarea larga bloquea JavaScript? Medimos cada caso por separado. La primera prueba cronometra llamadas y callbacks. La segunda lee los píxeles del navegador mientras la página está bloqueada.

[Instrucciones, código y muestras](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/stable-web) · 17 de diciembre de 2026 · Jolt 0.1.0 en desarrollo · Apple M4 Max con 64 GiB · Playwright 1.64.1, navegadores sin interfaz gráfica. Los archivos incluyen los hashes de los paquetes de código. Usamos un Mac compartido y tres repeticiones por caso. Las diferencias pequeñas pueden cambiar de orden al repetir la prueba.

Esta medición precede a los ajustes finales de restauración de estilos y limpieza. Los [hashes y la etapa de medición](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/stable-web#recorded-samples) identifican el código probado.

## Inicio de una animación en grupo {#scale}

Chromium 156 desplaza cada elemento visible 120 px CSS en 600 ms a velocidad constante. Cada prueba comienza en un contexto nuevo. En la última fila se abre un diálogo y, tras 120 ms, se filtran 10.000 registros y se sustituyen 1.000 filas de una tabla. El caso simula la competencia por el hilo principal sin cargar Mavis.

| Elementos con Jolt | Llamada | Primer cambio |  p95 |  p99 |  Hilo | RAF en reposo |
| ------------------ | ------: | ------------: | ---: | ---: | ----: | ------------: |
| 1                  |     1,2 |          19,9 | 17,1 | 17,5 |  11,6 |             0 |
| 10                 |     1,6 |          18,8 | 17,2 | 17,5 |  12,9 |             0 |
| 100                |     2,8 |          23,3 | 17,2 | 17,4 |  25,6 |             0 |
| 500                |     7,6 |          22,2 | 16,8 | 16,8 |  72,2 |             0 |
| 1000               |    13,9 |          30,7 | 17,3 | 17,6 | 128,8 |             0 |
| Diálogo + tabla    |     1,2 |          16,5 | 17,2 | 17,5 |  23,5 |             0 |

Tiempos en milisegundos. **Llamada** mide la programación síncrona. **Primer cambio** va desde el clic sintético hasta la primera lectura de un desplazamiento de al menos 0,5 px en el primer elemento. La lectura puede forzar el cálculo de estilos. **Hilo** mide el tiempo de procesamiento del hilo de Chromium en toda la prueba, incluida la instrumentación. **RAF en reposo** cuenta los callbacks de fotograma de la biblioteca durante 250 ms a partir de 200 ms después del final previsto.

Cada columna muestra la mediana, salvo p95 y p99, calculados sobre todos los intervalos entre llamadas consecutivas de la sonda de `requestAnimationFrame` durante el movimiento. Estos intervalos indican la disponibilidad del hilo principal. No miden la latencia física de entrada ni cuentan los fotogramas perdidos en pantalla. El [informe completo](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/stable-web/results.md) incluye muestras de la memoria de JavaScript durante la animación y tras la recolección de basura, con los elementos aún montados.

## El mismo movimiento en 1.000 elementos {#comparison}

Cada fila incluye únicamente el código que manipula el DOM y sus dependencias, empaquetados con esbuild 0.28.2. CSS incluye el script que instala los fotogramas clave. Los bytes corresponden al código fuente minificado. **Evaluación** mide la configuración síncrona desde un script en memoria, sin transferencia de red. Una biblioteca puede aplazar parte del trabajo hasta después del retorno de la llamada. Un tiempo indicado como cero puede reflejar la resolución del reloj.

| Implementación | gzip B | Brotli B | Evaluación ms | Llamada ms | Primer cambio ms | Hilo ms |
| -------------- | -----: | -------: | ------------: | ---------: | ---------------: | ------: |
| CSS            |    198 |      144 |           0,2 |        0,8 |             30,9 |   134,1 |
| WAAPI          |    145 |      116 |           0,0 |        2,5 |             30,9 |   102,8 |
| Jolt           |  11193 |    10197 |           0,9 |       13,9 |             30,7 |   128,8 |
| Motion 15.0.2  |  30431 |    27735 |           2,0 |        8,2 |             26,7 |   109,7 |
| GSAP 3.15.1    |  27643 |    25046 |           2,3 |        0,3 |             17,5 |    74,2 |
| Anime.js 4.2.2 |  11106 |    10138 |           0,9 |        6,4 |             24,1 |    68,0 |

Con los mismos 1.000 elementos en [RC.30](https://github.com/rafaelaugustos/jolt/commit/0cbefddbb2db8b139abaab2d1765d2075bc370c1), Jolt registró 10.645 bytes gzip. La carga del Mac aumentó durante aquella serie. El mismo control con WAAPI tardó 55,5 ms hasta el primer cambio allí y 30,9 ms en esta serie. Estas mediciones no permiten atribuir una mejora de velocidad a la nueva versión. La nueva versión añade 548 bytes gzip en esta prueba. Los cambios incluyen la [limpieza automática tras retirar elementos del DOM](https://github.com/rafaelaugustos/jolt/blob/main/src/web/mounts.ts). La diferencia de tamaño abarca toda la implementación. Compara la llamada, el primer cambio y la prueba completa en conjunto. El montaje de frameworks y la descarga de npm quedan fuera de la prueba.

## Con el hilo principal ocupado {#busy-thread}

El movimiento empieza con una llamada del programa. Tras dos fotogramas, la página bloquea JavaScript. Cada celda indica **ejecuciones con movimiento / ejecuciones con suficientes datos**, en tres intentos. Exigimos al menos 3 px de desplazamiento entre dos fotogramas interiores, excluyendo 5 ms en cada extremo. Un marcador independiente confirma la llegada de imágenes nuevas. El guion indica que faltaron fotogramas válidos.

| Navegador    | Bloqueo | Panel con scroll | Panel con gestos | Carrusel con scroll | Carrusel con transform | Cabecera auto | Cabecera scheduler |
| ------------ | ------: | ---------------: | ---------------: | ------------------: | ---------------------: | ------------: | -----------------: |
| Chromium 156 |   50 ms |              2/2 |              0/2 |                 2/2 |                    1/1 |           3/3 |                0/3 |
| Chromium 156 |  100 ms |              3/3 |              0/3 |                 3/3 |                    3/3 |           3/3 |                0/3 |
| Chromium 156 |  300 ms |              3/3 |              0/3 |                 3/3 |                    3/3 |           3/3 |                0/3 |
| Chromium 156 |  500 ms |              3/3 |              0/3 |                 3/3 |                    3/3 |           3/3 |                0/3 |
| Chromium 156 | 1000 ms |              3/3 |              0/3 |                 3/3 |                    3/3 |           3/3 |                0/3 |
| WebKit 27.2  |   50 ms |                — |                — |                   — |                      — |             — |                  — |
| WebKit 27.2  |  100 ms |              3/3 |              0/3 |                 3/3 |                    3/3 |           3/3 |                0/3 |
| WebKit 27.2  |  300 ms |              3/3 |              0/3 |                 3/3 |                    3/3 |           3/3 |                0/3 |
| WebKit 27.2  |  500 ms |              3/3 |              0/3 |                 3/3 |                    3/3 |           3/3 |                0/3 |
| WebKit 27.2  | 1000 ms |              3/3 |              0/3 |                 3/3 |                    3/3 |           3/3 |                0/3 |
| Firefox 157  |   50 ms |                — |                — |                   — |                      — |             — |                  — |
| Firefox 157  |  100 ms |              3/3 |              0/3 |                 3/3 |                    0/3 |           0/3 |                0/3 |
| Firefox 157  |  300 ms |              3/3 |              0/3 |                 3/3 |                    0/3 |           0/3 |                0/3 |
| Firefox 157  |  500 ms |              3/3 |              0/3 |                 3/3 |                    0/3 |           0/3 |                0/3 |
| Firefox 157  | 1000 ms |              3/3 |              0/3 |                 2/2 |                    0/3 |           0/3 |                0/3 |

El panel con desplazamiento avanzó en las 38 ejecuciones válidas. El panel con gestos se quedó quieto en las 38. De 270 intentos en total, 41 bloqueos de 50 ms no dieron suficientes fotogramas. En una prueba de 1.000 ms del carrusel en Firefox, el marcador no avanzó lo suficiente para confirmar la lectura.

El panel solicita explícitamente el ajuste de desplazamiento. La cabecera automática usa `ScrollTimeline` en Chromium y WebKit y recurre al planificador en Firefox. El carrusel con transformación suelta el controlador de arrastre antes de llamar a `animate()`. Ese resultado no predice cómo se comporta un arrastre en curso. Consulta las [grabaciones y pruebas separadas con gestos táctiles y rueda del ratón](./web-native-scrolling#measurements). Las muestras indican si hubo avance en el intervalo capturado, sin cuantificar la fluidez.

<Clip name="web-native-scrolling-header-chromium" :width="920" caption="Grabación independiente en Chromium 156 sobre macOS, a velocidad original y con toque sintético. Durante el bloqueo de 2 s al final, la cabecera con línea temporal sigue a la lista mientras el planificador espera." />

## ¿Qué más puede seguir en movimiento? {#coverage}

- [El progreso y el paralaje](./web-support) pueden seguir la línea temporal del navegador con canales compatibles. Los observadores en JavaScript y los mapeos incompatibles necesitan el planificador. La posición sticky de CSS puede fijar la cabecera independientemente de sus efectos programados.
- [Descartar una fila deslizando](./web-native-scrolling) puede usar el ajuste de desplazamiento. Eliminar la fila sigue dependiendo del callback de la aplicación. Los [indicadores de carga](./loaders#busy-thread) tienen pruebas propias de 300 ms, con la validación en un Android físico pendiente.
- [Las transiciones de página](./web-parity) dependen del enrutamiento y los controladores de gestos. En las [listas virtualizadas](./web-collections) la aplicación debe renderizar y reciclar filas. Las transformaciones ya programadas pueden avanzar independientemente de este trabajo.

## Mediciones nativas {#native}

Un [estudio anterior en dispositivos físicos](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-10-native-playback.md) midió la llamada de una animación escalonada de 200 filas desde el reposo. Registró 40,4–40,6 ms en un iPhone 17 Pro y 44,2 ms en un POCO M3 Pro 5G. En el POCO hubo un solo par de ejecuciones. Consulta la [demo del hilo de interfaz en Android](./android-performance), la [comparación de aplicaciones](./comparison) y el [estudio de CPU y memoria](./performance-study). Estos estudios emplearon otras compilaciones y dispositivos. Este laboratorio no midió la batería, no realizó pruebas nuevas en teléfonos ni clasificó APIs nativas en condiciones equivalentes.

<Clip name="android-performance-compact" caption="Demo anterior en un emulador Android 15. Compara la reproducción normal, el bloqueo de 300 ms en JavaScript y el mismo trabajo en un worker." />
