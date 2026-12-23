# Estado de la versión y límites {#not-there-yet}

Versión actual: 0.1.3. [Añade la grabación de movimiento y las escenas dirigidas](./release-history#v0-1-3) para npm y SwiftUI y no cambia ninguna API existente.

## 0.1.0 {#stable-010}

Jolt 0.1.0 inicia la serie estable para Web y NativeScript. Los parches de 0.1.x conservan las API públicas y documentan las retiradas previstas. Los cambios incompatibles requieren una nueva versión menor y una guía de migración. SwiftUI, NitroUI y las entradas Beta conservan sus niveles de madurez.

[Instalación](./install) · [Cambios de esta versión](./release-history#stable-010) · [Laboratorio de rendimiento web](./performance-lab)

Todas las [entradas de panel](./web-native-scrolling#entries) pueden ejecutarse en el núcleo web. Las animaciones en grupo comparten curvas idénticas. Al retirar un elemento, se liberan la reproducción, la observación de geometría y los vínculos. El [compilador](./compile) reutiliza planes estáticos, admite solicitudes hápticas inmediatas con animaciones compatibles e identifica llamadas dinámicas. Usa [inspect](./web-interactions#inspect) para obtener un recuento puntual.

## Funciones disponibles {#available-in-rc-1}

- [Playback Web finito](./web-runtime), [press](./web-press) y [lifecycle Vue DOM](./web-vue), con peers nativos/framework opcionales e imports seguros en SSR.
- [Navegación compartida](./shared-navigation), [gestos compartidos](./shared-gestures), [regreso a la celda actual](./return-targets) y [galería conectada](./gallery), para las combinaciones documentadas de Frame/ListView/imágenes estáticas.
- [Composición nativa de gestos](./gestures): desplazamiento, pellizco y rotación, además de la transferencia de gestos compatible con Core ScrollView vertical. Las [restricciones de arrastre](./drag) y el [zoom de fotos](./photo-zoom) tienen sus propios contratos de interacción.
- [Composición de desplazamiento](./scroll-header) con Core ListView y [filas montadas en Core ScrollView](./scroll-header#retained-scrollview), además de [sensores de rotación/gravedad](./device-sensors) que alimentan valores de movimiento nativos.
- [Dimensiones reales](./size), [cambios de diseño](./layout), [valores de movimiento](./motion-values), [progreso observable](./playback) y [controles conjuntos de línea de tiempo](./sequences).
- [Propiedades nativas externas](./native-properties), incluidas [luces/materiales de SceneKit](./scene-lighting), [campo de visión de la cámara](./scene-camera) y [entorno/parámetros de shaders](./scene-shaders), mediante el complemento nativo opcional.
- [Gravedad](./gravity), [física de círculos con anclajes](./physics-attachments), [trazado y transformación de vectores](./shapes), [desenfoque animado](./blur) y [Liquid Glass](./glass), con la compatibilidad y las alternativas por plataforma documentadas.

## Límites actuales {#current-limits}

En Android, la navegación compartida puede mostrar el destino antes de la transición [#657](https://github.com/rafaelaugustos/jolt/issues/657) o quitar la cubierta demasiado pronto al volver con el gesto predictivo [#658](https://github.com/rafaelaugustos/jolt/issues/658). Los indicadores bajo carga se grabaron en un emulador. Sigue pendiente la medición física en [#679](https://github.com/rafaelaugustos/jolt/issues/679).

- Consulta el [soporte de frameworks](./frameworks) y los límites de cada adaptador para capturas, sistemas de coordenadas y acceso al hardware. Las alternativas en el navegador dependen del dispositivo.
- `animateSize()` admite StackLayout/GridLayout y hijos directos de FlexboxLayout row/column sin wrap, incluso en ScrollView. El hijo animado en el eje principal necesita `flexGrow=0` y `flexShrink=0`; la asignación del padre y el stretch transversal siguen prevaleciendo. Medición/layout usa JavaScript por frame. Celdas recicladas y elementos compartidos quedan fuera.
- `drag()` no ofrece composición genérica de gestos con varios dedos. Usa [`gestures()`](./gestures) para desplazamiento/pellizco/rotación, o [zoom de fotos](./photo-zoom) para su controlador específico de pellizco, desplazamiento y cierre. Los [adaptadores de transferencia de scroll](./collections-scroll#handoff) admiten Core ScrollView en ambos ejes, Core ListView vertical y CollectionView lineal; otros contenedores requieren adaptadores y validación propios.
- Los adaptadores de propiedades externas requieren `@rafaelaugusto/jolt-native`. Los adaptadores incluidos de cámara, luces y materiales de SceneKit son exclusivos de iOS; no se incluye un adaptador de renderizado 3D para Android. Las unidades de cámara de MapKit y MapLibre son distintas.
- El campo de visión de la cámara SceneKit admite proyección en perspectiva automática en iOS. La escala ortográfica, las matrices de proyección personalizadas y los controles arbitrarios de lente quedan fuera de ese adaptador.
- `seekableTimeline()` permite seek en escenas declarativas finitas de vistas/valores numéricos. Callbacks, haptics, followers continuos y efectos arbitrarios de una sola ejecución quedan fuera; las timelines imperativas conservan controles de participantes.
- La reproducción nativa tiene [rutas de ejecución](./how-it-works) específicas de cada API. Las escrituras de propiedades nativas no aíslan un renderizador del JavaScript en el hilo principal. El diseño, las suscripciones opcionales, la entrada y el ciclo de vida conservan sus costes documentados de JavaScript.

## Validación en dispositivos {#from-rc-to-0-1-0}

Las incidencias de [galería](https://github.com/rafaelaugustos/jolt/issues/117) y [desplazamiento](https://github.com/rafaelaugustos/jolt/issues/116) detallan la cobertura por dispositivo. Se verificaron VoiceOver en iPhone y TalkBack en un emulador Android. El rendimiento puede variar en otros dispositivos.

- **Galería ([#117](https://github.com/rafaelaugustos/jolt/issues/117)):** zoom/regreso interrumpido, destinos reciclados o eliminados, rotación, accesibilidad y navegación repetida sin capas superpuestas retenidas.
- **Composición de desplazamiento ([#116](https://github.com/rafaelaugustos/jolt/issues/116)):** inversión/inercia, cambios tardíos de diseño, conservación del anclaje y limpieza con el adaptador admitido de Core ListView.

La aceptación física inicial de rotación/gravedad está documentada en [#114](https://github.com/rafaelaugustos/jolt/issues/114) y el [informe de sensores](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md). Aceleración, aceleración lineal, giroscopio y campo magnético están en RC.11; [su aceptación en simulador/emulador](./device-sensors#vector-sources) no demuestra precisión ni coste en dispositivos físicos.

El 20 de noviembre de 2026, el mantenedor aceptó evidencia emulada para #385, #415 y #494. VoiceOver real en el simulador iOS 27 y TalkBack real en el emulador Android API 36 superan la navegación de salidas y el foco por clave de Core ListView/CollectionView (#498/#499). La corrección de foco se incluye en RC.17; los artefactos RC.16 publicados no cambian. La aceptación de punteros físicos (#492) sigue separada. CollectionView admite una columna vertical; secciones, grids y movimientos entre listas quedan fuera, y la virtualización Web pertenece a la aplicación. Estas pruebas no demuestran precisión, tiempos de frames ni menor CPU/PSS en dispositivos físicos. [Informe](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

#385 utiliza aceptación emulada aprobada: Chrome 157 recibe eventos de movimiento de confianza desde los sensores virtuales de Android API 36, con unidades, permisos, pausa/reanudación, background/foreground y destrucción verificados. Este recorrido es distinto del replay sintético DOM. La precisión, frecuencia y entrega físicas siguen sin verificarse.

La aceptación con punteros físicos y el interruptor de silencio del iPhone siguen pendientes. #415 ahora utiliza mediciones emuladas aprobadas del coste del inspector; el teléfono antiguo sigue siendo evidencia histórica de compatibilidad. Latencia/PSS (#405, #406) siguen como deuda técnica. Los resultados no demuestran superioridad de rendimiento ni reproducción durante bloqueos de JavaScript.

La [auditoría de bindings/capas](./motion-values#binding-measurements) incluye preparación/reproducción en iPhone y Android físicos, inicio de respuesta a entradas automáticas y retención en montajes/desmontajes repetidos. Los costes altos de las ventanas de composición, los fallos de contadores aproximados de asignación y la falta de telemetría térmica en Android siguen explícitos en las pruebas. Los resultados orientan los escenarios medidos; no garantizan capacidad universal ni frames presentados. Desde RC.4, las composiciones en ventana se reproducen en compositores nativos sin envíos de frontera; el coste restante es el inicio síncrono de lotes grandes de keyframes, medido en la misma auditoría.

## Actualización desde RC.30 {#after-0-1-0}

Conserva las importaciones de RC.30. Fija la misma versión de los paquetes npm, recompila las apps nativas y usa el paquete Swift correspondiente. El archivo npm omite los mapas de código y las fuentes TypeScript de Web y del compilador. Conserva las declaraciones públicas y las fuentes de NativeScript. Para depurar las fuentes, compila la etiqueta correspondiente con los mapas activados.

El [proyecto comparativo](https://github.com/rafaelaugustos/jolt/issues/65) es independiente de la entrega del alcance actualmente admitido. Las [issues de funcionalidades más amplias](https://github.com/rafaelaugustos/jolt/issues) no amplían las combinaciones admitidas por la versión estable ni modifican las alternativas por plataforma y los costes de JavaScript documentados.
