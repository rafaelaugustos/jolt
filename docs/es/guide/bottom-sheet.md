# Panel inferior {#bottom-sheet}

`bottomSheet()` combina arrastre nativo, transferencia de desplazamiento, resortes, un fondo y teclado en una receta opcional en la página. Importarlo desde `@rafaelaugusto/jolt/bottom-sheet`; no agrega una hoja al punto de entrada principal.

Disponible desde **0.1.0-beta.17**, en el paquete principal. Después de [instalar o actualizar](./install), reconstruya la aplicación nativa para incluir las devoluciones de llamadas de contactos nativas. No se necesita ningún complemento opcional de propiedad nativa.

Coloque un `GestureSurface` directamente dentro de un `GridLayout` de una sola celda de tamaño completo. Coloque una manija separada y una NativeScript vertical `ScrollView` dentro del panel. El telón de fondo es un hermano detrás. La aplicación es propietaria de estas vistas y su apariencia.

```ts
import { bottomSheet } from '@rafaelaugusto/jolt/bottom-sheet'
import { motionScope } from '@rafaelaugusto/jolt'

const scope = motionScope()
const sheet = scope.add(
  bottomSheet(panel, {
    handle,
    scrollView: results,
    snap: ['content', '50%', '90%'],
    backdrop,
    returnFocus: openButton,
    keyboard: 'follow',
  }),
)

sheet.open('50%')
sheet.expand() // Next larger resolved stop
sheet.collapse() // Next smaller stop, then dismiss
sheet.dismiss()
// On component destruction:
scope.dispose()
```

El identificador es una vista accesible por separado, por lo que hacerlo procesable no colapsa los elementos secundarios de la hoja en un elemento de lector de pantalla. `GestureSurface` también se exporta desde el punto de entrada de la hoja inferior.

## Arrastrar, desplazar y mover paradas {#drag-scroll-and-moving-stops}

Los puntos de ajuste son alturas de DIP positivas, porcentajes hasta `100%` o `content`. Los porcentajes utilizan la altura utilizable del host después de la superposición de las áreas seguras y del teclado. `content` mide `scrollView.content` más el área sin desplazamiento del panel. Sin un ScrollView, proporcione una vista `content` de tamaño intrínseco que contenga el contenido de hoja deseado.

Los cambios de diseño vuelven a medir las paradas. Al hacer crecer el contenido, cambiar el tamaño del host o rotar la ventana, se reorienta la parada lógica seleccionada sin reiniciar el resorte nativo desde una nueva posición. La ventana gráfica tiene el tamaño adecuado para la parada más grande, por lo que las últimas filas permanecen accesibles cuando están completamente expandidas. `sheet.remeasure()` también está disponible para cambios basados ​​en aplicaciones.

Al arrastrar hacia arriba dentro de la lista, primero se expande el panel y luego se desplaza su contenido en el mismo contacto. Arrastrar hacia abajo primero regresa la lista a la parte superior y luego mueve el panel. Un toque interrumpe inmediatamente una aventura; soltar ese toque sin un paneo todavía selecciona una parada. El coordinador de gestos nativo maneja el movimiento y el consumo de desplazamiento. El panel y el fondo utilizan enlaces de valores de movimiento nativos. JavaScript maneja eventos de diseño/teclado y observa el cierre breve para ocultar las vistas después de establecerse.

<Clip name="bottom-sheet-ios" caption="Entrada real de XCTest en un simulador iOS 26: crecimiento de contenido, transferencia de arrastrar para desplazarse, un campo enfocado después del teclado del software y descarte. Esta es una grabación de simulador, no evidencia de rendimiento de un dispositivo físico o un lector de pantalla." />

<Clip name="bottom-sheet-android" caption="Entrada real del sistema operativo en un emulador Android: expandir antes de desplazarse, devolver la lista a su parte superior antes de mover el panel, crecimiento de contenido, seguimiento del teclado y descarte hacia atrás." />

## Cerrar desde la parada más baja {#drag-dismiss}

Con `snap: ['90%', '35%']` y `dragDismiss: 'lowest'`, un deslizamiento rápido desde el 90% puede bajar el panel al 35%. Solo un nuevo arrastre desde allí puede cerrarlo. El valor predeterminado `'any'` permite cerrar desde cualquier parada.

Al iniciar el contacto, Jolt compara la parada seleccionada con la menor altura medida. Una altura en DIP, un porcentaje y `'content'` pueden cambiar de orden al redimensionar. Si varias paradas tienen la altura mínima, todas permiten cerrar. Una nueva medición actualiza los destinos y el permiso se vuelve a calcular en el siguiente contacto. Al bajar el panel se informa de la nueva parada con causa `'drag'` sin solicitar el cierre.

Atrás, el fondo, las acciones de accesibilidad y las llamadas explícitas conservan su comportamiento. `dismissible: false` impide el cierre por el usuario y permite cambiar de parada. El movimiento reducido, las interrupciones, la pausa y la liberación de recursos siguen el ciclo de vida habitual. [En la Web](./web-native-scrolling#sheet) se usan píxeles CSS en lugar de DIP.

<Clip name="sheet-lowest-ios" caption="Simulador de iOS 27 con XCTest. El primer arrastre baja el panel y el segundo lo cierra. Al abrirlo de nuevo, el botón Close funciona desde el 90%." />

<Clip name="sheet-lowest-android" caption="Emulador de Android 16 con gestos automatizados. Dos arrastres bajan y cierran el panel. Después, Atrás lo cierra desde el 90%." />

## Teclado y despido {#keyboard-and-dismissal}

`keyboard: 'follow'` es el valor predeterminado. Mientras el teclado está visible, la hoja llena temporalmente el espacio utilizable encima de él, mantiene visible el campo enfocado y conserva el ajuste elegido. Cuando el teclado se oculta, se restaura el complemento seleccionado. Si Android ya ha cambiado el tamaño del host, el espacio del teclado no se resta nuevamente. Utilice `'none'` cuando la aplicación lo gestione por sí misma.

El fondo, una liberación hacia abajo, Android hacia atrás y la acción nativa de accesibilidad Descartar pueden cerrar la hoja. Configure `dismissible: false` para deshabilitar esas rutas de despido de usuarios; un `sheet.dismiss()` explícito todavía funciona. Un cierre interrumpido no llama a `onDismiss` ni restablece el enfoque prematuramente.

Desde **0.1.0-rc.4**, los insets del área segura provienen del host, en DIP. Core ya coloca los hijos del host dentro de esos insets, así que el panel empieza en el inset superior del host y la altura útil descuenta ambos insets. Bajo un indicador de inicio, el panel se extiende hasta el borde de la ventana mientras el contenido queda por encima del indicador; mientras el teclado cubre ese borde, el panel termina en el teclado. `safeArea: { top, bottom }` reemplaza los insets medidos cuando el diseño circundante ya los tiene en cuenta; un override superior solo se suma a la colocación del host. Mantenga el host de superposición en la misma ventana que el panel y el teclado.

<Clip name="bottom-sheet-safe-area-ios" caption="Entrada real de XCTest en un simulador de iPhone 17 Pro (iOS 26.0) con un host de ventana completa: el snap de contenido termina en el borde de la ventana con sus filas por encima del indicador de inicio, el snap completo empieza debajo de la barra de estado y el panel sigue al teclado. Grabación de simulador, no evidencia de dispositivo físico." />

## Retroceso predictivo de Android {#android-predictive-back}

**Desde 0.1.0-rc.19.** En Android 14 (API 34) o posterior, una hoja que puede cerrarse sigue el gesto de retroceso del sistema antes de que se confirme. La app debe activar el retroceso predictivo en su manifest y recompilarse con el código nativo de esta versión:

```xml
<application android:enableOnBackInvokedCallback="true">
```

La vista previa está activada por defecto donde el manifest la habilita: `predictiveBack` no necesita valor, y `false` mantiene el retroceso como un cierre único.

```ts
const sheet = bottomSheet(panel, {
  backdrop,
  predictiveBack: { distance: 72 }, // DIPs. El valor predeterminado, `true`, usa 56.
})
```

<Clip name="bottom-sheet-predictive-back-android" caption="Emulador Android 16 (API 36): el gesto de retroceso desplaza la hoja hacia el cierre y el fondo lo acompaña; al cancelar, el panel vuelve al punto del 50% y un segundo gesto confirma. Gestos del sistema inyectados, velocidad original." />

El progreso del gesto mueve el panel hacia su posición cerrada como máximo `distance`, sin superar el recorrido que queda hasta cerrarse. El fondo se atenúa en la misma proporción de ese recorrido. Cada evento de retroceso se aplica de forma nativa, sin una llamada JavaScript por muestra. Cancelar el gesto devuelve el panel al snap en el que estaba, con el resorte de la hoja. Confirmarlo continúa el cierre normal desde la posición de la vista previa: `onChange(null)` y después un único `onDismiss()` cuando el panel se asienta, ambos con la causa `'back'`. `onBack` todavía puede [rechazar el retroceso](#change-cause).

El retroceso cierra la hoja de una vez, como antes, cuando no hay nada que anticipar:

- por debajo de API 34, sin la opción en el manifest o sin el código nativo de esta versión;
- con Reducir movimiento, incluida una escala de duración de animación igual a cero;
- cuando el sistema no informa progreso, como al pulsar la tecla de retroceso;
- cuando el gesto empieza mientras el panel se arrastra o todavía se asienta;
- con `predictiveBack: false`.

`dismissible: false` no instala ningún callback de retroceso: no hay vista previa, la hoja no se cierra y la página gestiona el retroceso, como antes. Con el teclado visible, el callback queda desactivado, así que el primer retroceso cierra el teclado. Una hoja en pausa tampoco muestra vista previa.

En API 34 o posterior, la hoja abierta responde al retroceso mediante el `OnBackPressedDispatcher` de la activity, por delante de los callbacks registrados antes de abrirse. Un retroceso cierra solo la hoja abierta más recientemente. Un retroceso que mostró vista previa lo confirma la propia hoja, y los listeners de `activityBackPressedEvent` no reciben notificación en ese caso. Un retroceso sin vista previa se pasa al handler anterior, así que esos listeners se ejecutan como antes.

El [`bottomSheet`](./web-platforms#sheet) de Web no tiene equivalente. Los navegadores informan de una navegación hacia atrás cuando ya ocurrió y no exponen a la página el progreso del gesto del sistema. [`predictiveBack()`](./predictive-back) sigue siendo la API para las superficies que pertenecen a la app.

## Causas y rechazo del retroceso {#change-cause}

**Desde 0.1.0-rc.20.** `onChange(point, cause)` y `onDismiss(cause)` reciben lo que movió o cerró la hoja, para distinguir un retroceso con vista previa de un arrastre:

| `cause`           | Nativo                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `'drag'`          | Soltar un arrastre, o un toque que atrapa un panel que se cierra                         |
| `'backdrop'`      | Tocar el fondo                                                                           |
| `'back'`          | Retroceso de Android: vista previa confirmada, tecla atrás o navegación con tres botones |
| `'accessibility'` | Las acciones Expandir, Contraer y Descartar del handle                                   |
| `'program'`       | `open`, `snapTo`, `expand`, `collapse` o `dismiss`                                       |

`onDismiss` recibe la causa que inició el cierre que completa; un `dismiss()` durante ese cierre no la reemplaza. La causa es un argumento adicional al final, así que los callbacks sin parámetros o solo con `point` siguen funcionando en TypeScript y JavaScript. `SheetChangeCause` se exporta desde `@rafaelaugusto/jolt/bottom-sheet`.

`onBack` se ejecuta antes de que el retroceso cierre una hoja abierta que puede cerrarse. Devuelva `false` para mantenerla abierta, por ejemplo mientras un formulario o el enrutador de la aplicación reclama el retroceso:

```ts
const sheet = bottomSheet(panel, {
  backdrop,
  onBack: () => !draft.hasChanges, // false mantiene la hoja abierta
  onDismiss: (cause) => console.log('cerrada por', cause),
})
```

- Con vista previa, `onBack` se ejecuta una vez, cuando el gesto se confirma. Si devuelve `false`, el panel vuelve desde la posición de la vista previa a su snap con el resorte de la hoja, el fondo lo sigue, y no se ejecutan ni `onChange` ni `onDismiss`. Un gesto cancelado no lo llama.
- Sin vista previa (tecla atrás, navegación con tres botones, por debajo de la API 34, Reducir movimiento o `predictiveBack: false`), `onBack` se ejecuta cuando llega el retroceso. Si devuelve `false`, la hoja consume ese retroceso y se queda donde está: los listeners de `activityBackPressedEvent` y los handlers anteriores no reciben aviso, así que un retroceso rechazado no abandona también la página.
- Cualquier otro valor, incluido `undefined`, cierra con la causa `'back'`. Si `onBack` lanza un error, se escribe en `Trace` y la hoja se cierra, para que el retroceso nunca quede bloqueado.

`onBack` no se llama para una hoja cerrada o que no puede cerrarse, ni para el retroceso que oculta el teclado. iOS no tiene retroceso del sistema, así que allí nunca se ejecuta.

<Clip name="bottom-sheet-back-reason-android" caption="Emulador de Android 16 (API 36): con Hold back activado, onBack devuelve false y el panel de la vista previa vuelve al snap del 50 %; desactivado, el mismo retroceso se confirma e informa 'back'; después, un arrastre hacia abajo informa 'drag'. Gestos de retroceso del sistema inyectados y toques con adb, a velocidad original. No es un dispositivo físico." />

El [`bottomSheet`](./web-platforms#sheet) de Web informa las mismas causas. Escape en el handle informa `'back'`, y ArrowUp, ArrowDown, Home y End en el handle informan `'accessibility'`. No tiene `onBack`: el navegador no deja que una página rechace una navegación hacia atrás antes de que ocurra, y no hay gesto del sistema que previsualizar. Para mantener la hoja abierta con Escape, llame a `preventDefault()` desde un listener `keydown` de captura en un ancestro del handle; la hoja ignora una tecla cuyo comportamiento predeterminado se impidió.

El [`JoltSheetModel`](./swiftui-geometry) de SwiftUI acepta `onChange: { point, cause in }` con `JoltSheetCause` y los mismos cinco casos. El botón del handle, las acciones de accesibilidad y las flechas de macOS informan `.accessibility`, y Escape en macOS informa `.back`. El `onChange` de un parámetro sigue compilando. No hay `onDismiss`, ni `onBack`, porque iOS no tiene retroceso del sistema.

## Accesibilidad y propiedad {#accessibility-and-ownership}

Desde **0.1.0-rc.4** el identificador recibe acciones personalizadas nativas: expandir cuando existe un stop mayor, contraer cuando existe uno menor y descartar cuando la hoja puede cerrarse, así que una hoja de un solo snap ofrece solo descartar y el conjunto sigue al stop seleccionado. Se conservan las acciones personalizadas existentes. Localícelas con `accessibility: { label, expand, collapse, dismiss, value }`, donde `value(point)` formatea el valor hablado de cada stop y de `null` al cerrar ([texto de accesibilidad](./accessibility-text) lista los valores por defecto de cada plataforma); sin él se habla el nombre del stop, y nada con un solo stop; El reverso nativo solo se intercepta mientras la hoja está abierta y cargada. `returnFocus` identifica al abridor al que enfocarse después de un descarte completo. Sin él, la receta captura el enfoque nativo actual. Reduced Motion sigue la configuración de Jolt y la preferencia de plataforma.

El controlador proporciona `isOpen`, `snapPoint`, `visibleHeight`, `paused` y `disposed`, además de `open`, `snapTo`, `expand`, `collapse`, `dismiss`, `remeasure`, `pause`, `play` y `dispose`. `onChange(point, cause)` informa el snap seleccionado, o `null` en una solicitud de cierre, con [su causa](#change-cause); `onDismiss(cause)` espera a que se complete.

La descarga libera la sesión de gestos nativos, enlaces y suscripción de teclado; recargar se vuelve a adjuntar a las mismas vistas. Para una instantánea de contenido, el contenido medido se alinea en la parte superior para que una lista corta conserve su altura intrínseca. La eliminación restaura esa alineación y las otras propiedades de diseño/accesibilidad que posee la receta. No animes simultáneamente su panel Y o la opacidad del fondo con otro propietario.

La primera versión admite un panel en la página y el núcleo vertical `ScrollView`. La presentación modal nativa, los complementos de lista virtualizados y la transferencia de desplazamiento entre ventanas necesitan adaptadores separados. Los controles nativos ejercen acciones personalizadas y manejo de enfoque; una auditoría completa de navegación VoiceOver/TalkBack en dispositivos físicos es independiente de estas grabaciones del simulador.

[Recetas nativas completas](recipes.md)
