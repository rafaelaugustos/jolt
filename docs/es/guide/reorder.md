# Reordenar listas {#reorder-a-list}

Disponible en **0.1.0-rc.16**. Consulte [contratos de movimiento](./motion-contracts) para gestos/velocidad y novedades SwiftUI, y [colecciones y scroll](./collections-scroll) para transferencia continua, CollectionView y reordenación horizontal/RTL.

RC.13 corrige la geometría Web tras FLIP seguido de cambios de altura del texto y añade [filas SwiftUI medidas](./swiftui-geometry).

Sostenga un identificador de fila, muévalo a través de una lista y suéltelo. Los vecinos hacen espacio mientras la lista se desplaza cerca de sus bordes. La fila elevada permanece en una instantánea nativa incluso después de que su celda original abandone la ventana gráfica reciclada.

Disponible desde **0.1.0-beta.17**, en el paquete principal. Después de [instalar o actualizar](./install), reconstruya la aplicación nativa para incluir las clases de entrada y representación. No se necesita ningún complemento opcional de propiedad nativa.

<Clip name="reorder-ios" caption="Simulador de iOS, entrada real de XCTest: arrastra entre filas de altura desigual, muévete con botones y mantén presionado en el borde inferior para continuar a través de celdas recicladas. Sincronización original; sin reclamo de dispositivo físico." />

<Clip name="reorder-android" caption="Emulador Android, entrada táctil real del sistema operativo: reordene un Core ListView de 200 elementos y mantenga la fila levantada debajo del dedo mientras el desplazamiento de borde recicla su celda de origen. Velocidad original." />

## Un movimiento comprometido {#one-committed-move}

Importar desde `@rafaelaugusto/jolt/reorder`. El primer adaptador admite un **vertical plano NativeScript Núcleo ListView con alturas de fila variables**. Coloque la lista como el único hijo directo de un `ReorderSurface`; en Android, esto retiene el flujo del puntero sobre las celdas recicladas sin reemplazar el oyente táctil de Core. En iOS la superficie es una GridLayout normal y corriente.

Registre `ReorderSurface` y `ReorderHandle` una vez al iniciar la aplicación Vue:

```ts
import { registerElement } from 'nativescript-vue'
import { ReorderSurface, ReorderHandle } from '@rafaelaugusto/jolt/reorder'

registerElement('ReorderSurface', () => ReorderSurface)
registerElement('ReorderHandle', () => ReorderHandle)
```

En el componente, mantenga la matriz en estado de aplicación:

```ts
import { ref, onUnmounted } from 'nativescript-vue'
import type { EventData, ListView } from '@nativescript/core'
import { reorder, type Reorder } from '@rafaelaugusto/jolt/reorder'

type Track = { id: string; title: string }
const tracks = ref<Track[]>(/* your tracks */ [])
let sorting: Reorder<string> | undefined

function loaded(event: EventData) {
  sorting?.dispose()
  sorting = reorder<Track, string>(event.object as ListView, {
    key: (track) => track.id,
    handle: 'dragHandle',
    onCommit({ key, beforeKey }) {
      const moved = tracks.value.find((track) => track.id === key)!
      const next = tracks.value.filter((track) => track.id !== key)
      const index =
        beforeKey === null
          ? next.length
          : next.findIndex((track) => track.id === beforeKey)
      next.splice(index, 0, moved)
      tracks.value = next
    },
  })
}
onUnmounted(() => sorting?.dispose())
```

```vue
<ReorderSurface>
  <ListView :items="tracks" @loaded="loaded">
    <template #default="{ item }">
      <GridLayout columns="*,44" padding="12">
        <Label :text="item.title" textWrap="true" />
        <ReorderHandle
          id="dragHandle"
          col="1"
          text="☷"
          :accessibilityLabel="`Reorder ${item.title}`"
        />
      </GridLayout>
    </template>
  </ListView>
</ReorderSurface>
```

Para obtener una altura explícita por artículo, dimensione un contenedor interno como lo hace la demostración; Core posee la raíz de la fila y restablece su altura en Android cuando `rowHeight` es automático. Las alturas naturales basadas en texto también funcionan.

Las claves deben ser cadenas únicas o números finitos. Identifican datos, no instancias de vistas recicladas o posiciones actuales de la matriz. `onCommit` se ejecuta una vez para una entrega modificada y suministra `{ key, beforeKey, fromIndex, toIndex }`. `beforeKey: null` significa agregar; Los índices describen la posición original y la posición final después de la eliminación. Jolt nunca reorganiza la matriz de aplicaciones durante el movimiento del puntero. Aplique el movimiento sincrónicamente para obtener un resultado inmediato o mantenga el orden existente para rechazarlo.

Después de un movimiento confirmado, el adaptador Core resuelve la clave estable nuevamente, la revela con desplazamiento nativo si es necesario (centrado en iOS cuando se recorta en un borde) y devuelve el foco a su identificador. Esto sucede una vez después de que la aplicación se vuelve a vincular, incluso cuando cambian las alturas de fila estimadas iOS.

## Cancelaciones y cambios {#cancellation-and-changes}

Reemplazar `list.items`, o una fuente observable que emita `change`, cancela un arrastre pendiente antes de que se pueda confirmar un índice obsoleto. Eliminando los informes de identidad levantados `removed`; Informe de filtrado, sustitución, inserción o cambios de contenido `data-changed`. Para **cambios in situ a una matriz simple**, actualice/actualice la lista y llame a `sorting.refresh()`. Llámelo también cuando cambie la geometría de la fila sin cambiar los elementos. Las identidades se verifican nuevamente en el momento de la confirmación.

```ts
sorting.cancel() // keep the application order
sorting.pause() // cancel and disable input
sorting.play() // enable input again
sorting.dispose() // restore cells and remove native input/actions
```

Una caída sin cambios no emite ninguna confirmación. `onStart(key)` y `onCancel({ key, reason })` son devoluciones de llamada de ciclo de vida opcionales. Los motivos de cancelación también incluyen `cancelled`, `unchanged`, `unloaded`, `disposed`, `disabled` y `geometry-changed`. Salir de la página, poner la aplicación en segundo plano, cambiar el tamaño de la ventana gráfica o eliminarla libera la superposición y el marco nativo. Un controlador sobrevive a una descarga/recarga adjuntándose a la lista nativa recién cargada; `dispose()` es definitivo.

## Teclado y accesibilidad {#keyboard-and-accessibility}

Los identificadores reciben acciones de accesibilidad nativas **Subir** y **Mover hacia abajo**. Suministro de etiquetas traducidas a través de `accessibility: { moveUp, moveDown }`. Un `ReorderHandle` enfocado admite **Opción/Alt + ↑/↓**. El controlador también expone `moveUp(key)`, `moveDown(key)` y `move(key, beforeKey)`, por lo que una aplicación puede ofrecer botones normales enfocables en el teclado sin necesidad de arrastrar. Estos siguen el mismo contrato de confirmación y devuelven `false` para un elemento faltante o sin cambios.

Los resortes vecinos y la transición de caída respetan la configuración de Movimiento reducido de Jolt. El seguimiento directo de los dedos y el desplazamiento de bordes siguen estando disponibles. Configure la activación y el comportamiento del flanco con `longPress` (150–2000 ms, valor predeterminado 350) y `edge: { size, speed }` (valor predeterminado 72 DIPs y 640 DIPs/segundo).

## Mover a un índice {#move-to}

```ts
controller.moveTo('row-7', 0)
```

`moveTo(key, index)` coloca un elemento en su índice final, que es lo que necesita una acción "enviar arriba" o un selector de posición. Sigue el mismo contrato de commit que los demás movimientos: `onCommit` recibe el movimiento y la app lo aplica. Devuelve `false` para una clave inexistente, el índice actual del elemento, un índice fuera de la lista, un número no entero o un controlador en pausa.

## Reordenar una lista virtualizada en la Web {#web-virtual-reorder}

Pasa `virtual` a `reorder()` cuando una lista vertical monte solo las filas cercanas al área visible. `items()` devuelve los pares de clave y elemento montados. `virtual.keys()` devuelve todas las claves en el orden de los datos. `offsetAt(index)` e `indexAt(offset)` convierten entre posiciones lógicas y píxeles CSS del contenido desplazable, incluido el espacio entre filas. Pueden usar alturas medidas. Limita el índice al intervalo de los datos.

`retain(key)` mantiene la fila arrastrada en su posición lógica original y devuelve una función para liberarla. Las demás filas se pueden reciclar. Aplica `onCommit` a los datos de forma síncrona. `moveUp`, `moveDown` y `moveTo` admiten claves fuera de pantalla. Un cambio de orden, la pérdida del elemento retenido, la pausa o la eliminación del controlador cancela el arrastre. El adaptador admite listas verticales.

<Clip name="web-gestures-virtual-chromium" :autoplay="false" caption="Chromium en macOS con ratón. Un solo arrastre lleva la ruta 1 hasta la posición 1.000 mientras el renderizador recicla las filas visibles." />

## Límite nativo y contenido admitido {#native-boundary-and-supported-content}

Seguimiento de gestos, instantáneas, desplazamiento de resorte y desplazamiento de borde se ejecutan en código compilado UIKit/Android. Decisiones sobre el ciclo de vida, cambios de datos, accesibilidad/movimientos de teclado y creación/vinculación normal de células centrales utilizan JavaScript. No hay ninguna suscripción de puntero/trama Jolt a JavaScript; esto hace que **no** haga que la interfaz de usuario sea inmune a que JavaScript bloquee su hilo principal.

La ruta inicial admite texto estático, imágenes y contenedores de filas normales. Una instantánea es una imagen fija: no utilice cámaras en vivo/vídeo/superficies metálicas como vistas previas de arrastre. Jolt posee la traducción y opacidad del contenedor de filas realizado durante la operación; Coloque animaciones no relacionadas en una vista interior. Se rechazan las secciones integradas, los encabezados fijos y la búsqueda. Las cuadrículas, las listas horizontales, el arrastre entre listas y los complementos CollectionView de terceros no son compatibles con este adaptador.

`ReorderAdapter<T>` es el contrato de extensión para otra implementación de lista: proporcione `view`, `items()`, `subscribe(changed)` y `attach(config)`. Su controlador posee entrada nativa, geometría medida, duración de la instantánea, restauración y desplazamiento de celdas recicladas, y emite solo eventos de inicio/confirmación/cancelación del ciclo de vida. La publicación de un adaptador requiere validar el comportamiento de accesibilidad y reciclaje de esa lista; aceptar una visión arbitraria no equivale a apoyarla.

## Filas montadas dentro de ScrollView {#retained-rows}

**Disponible desde 0.1.0-rc.10.** Pasa una colección `LayoutBase` montada dentro de un Core `ScrollView` vertical existente. `items()` devuelve claves estables, vistas de filas y handles descendientes opcionales. `scroll` es opcional si el ancestro ScrollView más cercano es la fuente deseada. Esta sobrecarga no necesita `ReorderSurface`. Conserva el adaptador ListView para colecciones recicladas.

Admite hasta 100 filas distintas, ordenadas, sin solapamiento y con alturas variables. Los snapshots nativos tienen un límite de 16 millones de píxeles de origen; se rechaza el pickup si se supera. Las filas permanecen montadas. Define un fondo en la fila cuando su preview deba ser opaco; capturar vídeo en directo/superficies nativas queda fuera del adaptador. Conserva los transforms independientes de la app; solo posee snapshots y opacidad temporal.

```ts
import { reorder } from '@rafaelaugusto/jolt/reorder'
const sorting = reorder(contentLayout, {
  scroll: scrollView,
  items: () =>
    tracks.map((track) => ({
      key: track.id,
      target: rowViews.get(track.id)!,
      handle: handleViews.get(track.id),
    })),
  onCommit({ key, beforeKey }) {
    const item = tracks.find((track) => track.id === key)!
    const next = tracks.filter((track) => track.id !== key)
    next.splice(
      beforeKey === null
        ? next.length
        : next.findIndex((track) => track.id === beforeKey),
      0,
      item,
    )
    tracks = next
  },
})
sorting.move('track-3', 'track-1')
// sorting.moveUp(key); sorting.moveDown(key); sorting.cancel(); sorting.dispose()
```

El host aplica cada commit a sus propios datos con claves. Tras cambios externos, espera el layout del renderer y llama a `refresh()`; los destinos nativos pendientes se resuelven después de la reconciliación. Long press, preview, springs vecinos, drop y scroll en los bordes se ejecutan en código nativo sin callbacks JS por frame. Pausa, cancelación, cambios de datos/geometría y unload liberan el preview. `ReorderHandle` ofrece Alt/Option + ↑/↓; se añaden acciones nativas traducidas para subir/bajar. El foco vuelve a la clave movida después del layout. La voz de lectores de pantalla y combinaciones arbitrarias de transforms requieren validación del consumidor; los vídeos comprueban interacción en simulador/emulador, sin medir rendimiento en dispositivos físicos.

<Clip name="retained-scroll-ios" caption="Simulador de iPhone 17, iOS 26, demo Vue en inglés: scroll real con XCTest, inserción con claves y alturas distintas, arrastre/drop nativo y pull-to-refresh protegido. Velocidad original; validación solo en simulador." />

<Clip name="retained-scroll-android" caption="Emulador Android 16 / API 36, demo Vue en inglés: toques reales del sistema muestran colapso, inserción anclada, reordenación de filas montadas y pull-to-refresh nativo. App debug con JavaScript de producción, velocidad original; sin medición de rendimiento físico." />

## SwiftUI {#swiftui-lazy}

Usa `JoltLazyReorderList` con hasta 1.000 claves estables. Solo se crean las filas cercanas al área visible. La franja de asas conserva el contacto mientras se recicla la fila de origen y una copia visual sigue el arrastre. Mantén la posición en el borde para desplazar. El modelo estima la altura hasta medirla y conserva los valores por clave. Confirma una sola vez con `onMove`. Usa `model.move(key,to:)` para acciones fuera de pantalla. Las acciones accesibles mueven las filas montadas hacia arriba o abajo. Reemplazar, suspender o retirar la lista cancela el arrastre.

```swift
let list = try scope.retain(JoltReorderModel(keys, rowHeight: 44, measuresRows: true, onMove: commit))
JoltLazyReorderList(list) { key in RowView(key: key) }
```

Para una lista horizontal o una cuadrícula, usa [`JoltReorderCollection`](./swiftui-dynamics#reorder).

<Clip name="swiftui-lazy-ios" :autoplay="false" caption="Simulador de iOS · entrada táctil. Un arrastre continuo lleva la primera fila a la posición 1.000 a través de filas recicladas." />

<Clip name="swiftui-lazy-macos" :autoplay="false" caption="macOS · ratón. Un arrastre continuo lleva la primera fila a la posición 1.000 a través de filas recicladas." />
