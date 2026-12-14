# Adaptadores para frameworks Web

Disponible en **0.1.0-rc.13 (Beta)**: adaptadores React DOM, Angular, Svelte y Solid sobre el runtime Web existente. Instale la versión npm correspondiente; las entradas nativas conservan su significado.

Los rangos de peers describen la instalación, no cada combinación de binding/runtime. Consulta la [compatibilidad de versiones](./install#framework-versions) para consumidores imperativos Solid 2, actions nativas Svelte 4, bindings compatibles y responsabilidad de los overrides temporales.

Los bindings empiezan después del renderizado cliente; el servidor no crea un runtime. Declaraciones equivalentes no reinician la animación. Un valor nuevo sustituye el movimiento desde la pose actual. Un elemento desconectado conserva la última declaración para reconectarse; la destrucción detiene sus animaciones y elimina sus listeners. La pausa manual sobrevive a la desconexión. Use un propietario por propiedad; la respuesta de presión compone su propia capa.

Los bindings predeterminados comparten un runtime por documento mientras están montados. Un runtime explícito es prestado: los bindings no lo configuran, liberan ni destruyen. La aplicación lo destruye después de sus componentes. React acepta `{ runtime }`; Angular usa `[joltRuntime]` o `runtime:` en `*joltIf`; Svelte usa `createActions({ runtime })`; Solid usa `createDirectives({ runtime })`.

Use keyframes y transiciones Web: traslación en píxeles CSS, rotación en grados, opacidad y escala sin unidad, duración en milisegundos. Reducir movimiento sigue la política del runtime; teclado y foco siguen siendo DOM. Ejecución e hilos difieren de NativeScript. Las declaraciones requieren objetos simples y arrays; una sustitución inválida montada conserva la animación anterior. El retorno del hook React permite reproducción explícita; los demás adaptadores actualizan declarativamente.

## React DOM

```tsx
import { useRef } from 'react'
import { useAnimate, usePress } from '@rafaelaugusto/jolt/web/react'
function Card({ x }: { x: number }) {
  const ref = useRef<HTMLButtonElement>(null)
  const replay = useAnimate(ref, [{ x }, { duration: 500 }])
  usePress(ref, { scale: 0.94 })
  return (
    <button ref={ref} onClick={() => replay('popIn')}>
      Jolt
    </button>
  )
}
```

<Clip name="web-react" caption="Chromium en macOS: ejecución DOM real, interacción de puntero, sustitución, eliminación/remontaje y Reducir movimiento. Interfaz en inglés; no es un benchmark de dispositivo." />

<Clip name="framework-react-ios" caption="Equivalente NativeScript existente: ejecución nativa real y toques XCTest en el simulador iOS 26.2. Esos adaptadores nativos ya fueron publicados; las entradas nuevas usan elementos DOM." />

## Angular DOM

```ts
import {
  JoltAnimateDirective,
  JoltPressDirective,
  JoltIfDirective,
} from '@rafaelaugusto/jolt/web/angular'
// @Component({ imports: [JoltAnimateDirective, JoltPressDirective, JoltIfDirective], ... })
```

```html
<button [joltAnimate]="{ x: position() }" [joltPress]="{ scale: 0.94 }">Jolt</button>
<div *joltIf="visible(); enter: 'fadeIn'; leave: 'fadeOut'">Jolt</div>
```

Angular conecta después de renderizar. `joltIf` conserva exactamente una raíz HTML hasta terminar su salida; la reentrada cancela la eliminación. Envuelva raíces hermanas. Los presets personalizados interrumpidos requieren keyframes explícitos; los nombres incluidos funcionan directamente. Angular conserva la propiedad estructural en servidor e hidratación.

<Clip name="web-angular" caption="Chromium en macOS: ejecución DOM real, interacción de puntero, sustitución, eliminación/remontaje y Reducir movimiento. Interfaz en inglés; no es un benchmark de dispositivo." />

<Clip name="framework-angular-ios" caption="Equivalente NativeScript existente: ejecución nativa real y toques XCTest en el simulador iOS 26.2. Esos adaptadores nativos ya fueron publicados; las entradas nuevas usan elementos DOM." />

## Svelte

```svelte
<script>
  import { animate, press } from '@rafaelaugusto/jolt/web/svelte'
  let x = $state(0)
</script>
<button use:animate={{ x }} use:press={{ scale: 0.94 }} onclick={() => x = x ? 0 : 80}>Jolt</button>
```

<Clip name="web-svelte" caption="Chromium en macOS: ejecución DOM real, interacción de puntero, sustitución, eliminación/remontaje y Reducir movimiento. Interfaz en inglés; no es un benchmark de dispositivo." />

<Clip name="framework-svelte-ios" caption="Equivalente NativeScript existente: ejecución nativa real y toques XCTest en el simulador iOS 26.2. Esos adaptadores nativos ya fueron publicados; las entradas nuevas usan elementos DOM." />

## Solid

```tsx
import { createSignal } from 'solid-js'
import {
  animate,
  press,
  type AnimateValue,
  type PressValue,
} from '@rafaelaugusto/jolt/web/solid'
declare module 'solid-js' {
  namespace JSX {
    interface Directives {
      animate: AnimateValue
      press: PressValue
    }
  }
}
function Card() {
  const [x, setX] = createSignal(0)
  return (
    <button
      use:animate={{ x: x() }}
      use:press={{ scale: 0.94 }}
      onClick={() => setX(x() ? 0 : 80)}
    >
      Jolt
    </button>
  )
}
```

<Clip name="web-solid" caption="Chromium en macOS: ejecución DOM real, interacción de puntero, sustitución, eliminación/remontaje y Reducir movimiento. Interfaz en inglés; no es un benchmark de dispositivo." />

<Clip name="framework-solid-ios" caption="Equivalente NativeScript existente: ejecución nativa real y toques XCTest en el simulador iOS 26.2. Esos adaptadores nativos ya fueron publicados; las entradas nuevas usan elementos DOM." />

Consumidores de tarball validados: React 19.3.1 con Strict Mode, Angular 22.2.4 con biblioteca parcialmente compilada e hidratación real, Svelte 5.57.3 y Solid 1.9.18 con JSX cliente/servidor. TypeScript NodeNext/Bundler y Chromium/Firefox/WebKit verifican imports, hidratación, cambios, accesibilidad y destrucción. Esto no valida Next, todas las versiones anteriores ni todos los modos Angular.

## Hover e in view

Disponible en el código fuente de la próxima versión. Todavía no está en un paquete publicado.

```tsx
// React
useHover(ref, { scale: 1.05, y: -2 })
useInView(ref, ['fadeInUp', { delay: 40 }])
```

```svelte
<!-- Svelte; Solid usa los mismos nombres de directiva -->
<button use:hover={[{ y: -4 }, 'snappy']} use:press>Jolt</button>
<section use:inView={'zoomIn'}>Planes</section>
```

```html
<!-- Angular, con JoltHoverDirective y JoltInViewDirective en imports -->
<button [joltHover]="{ scale: 1.05 }">Jolt</button>
<section [joltInView]="'zoomIn'">Planes</section>
```

Hover recibe valores, o `[values, transition]`, con `'snappy'` por defecto. Los aplica mientras un ratón o un lápiz está sobre el elemento, solo donde el dispositivo indica `(hover: hover)`; los toques nunca lo activan. Los transforms y la opacidad se animan en una capa propia, así que el hover se combina con una entrada u otra animación del elemento; los colores y otras propiedades se animan desde el valor propio del elemento y vuelven a él. El feedback de press en el mismo elemento toma las propiedades que ambos definen mientras está presionado, y el hover vuelve al soltar.

In view recibe lo mismo que `useAnimate`. Donde el navegador tiene view timelines, el movimiento sigue al elemento desde `entry 0%` hasta `cover 30%` del viewport, y volver con el scroll lo invierte. En los demás se reproduce una vez, en el tiempo, cuando entra un elemento que empezó por debajo del pliegue; un elemento que ya está en pantalla muestra sus valores finales.

Ambos se comportan como el CSS que los [plugins de build](./compile#react-solid-svelte-and-angular) generan para ellos, y las pruebas de navegador comparan los dos. Son bindings Web: los teléfonos no tienen hover, y las listas NativeScript usan [`viewportEnter`](./lists#viewport-enter) para el movimiento in-view.

<Clip name="web-hover-in-view" caption="Chromium en macOS: la landing page React compilada sin el plugin, así que useAnimate, useHover, usePress y useInView se ejecutan en el runtime. Hover y press en el botón, luego los planes siguen el scroll hasta entrar. Es la misma página de la grabación compilada en la guía de movimiento compilado." />

## Recursos propios y presencia retenida

Setup síncrono estable: useMotion(ref, setup) en React; JoltMotionDirective con [joltMotion]="setup" en Angular; use:motion={setup} en Svelte/Solid. Recibe (scope, element, runtime). Adopte recursos mediante scope o devuelva un recurso descartable; limpie listeners con scope.add(). Desanexar destruye el grafo; reconectar lo reconstruye. Memorice setup con useCallback en React. El app conserva runtimes prestados.

React usePresence devuelve la bandera de renderizado retenido. Svelte createPresence(initial, options) devuelve store, set() y action presence; cree durante inicialización y use {#if $owner}. Solid createPresence(accessor, options) devuelve show y presence para Show/directive. Angular conserva joltIf; Vue sus transiciones existentes. Preserve una raíz e identidad y renderice según presencia retenida. Salir aplica inert/aria-hidden; reentrada/limpieza los restaura. SSR respeta presencia inicial sin reloj. Options acepta enter/leave; presets personalizados interrumpidos necesitan keyframes explícitos.

<Clip name="web-expansion-react" caption="Chromium en macOS, React DOM: interacción y recursos reales. El mismo contrato se prueba en cuatro frameworks." />

<Clip name="web-expansion-angular" caption="Chromium en macOS, Angular DOM: interacción y recursos reales. El mismo contrato se prueba en cuatro frameworks." />

<Clip name="web-expansion-svelte" caption="Chromium en macOS, Svelte DOM: interacción y recursos reales. El mismo contrato se prueba en cuatro frameworks." />

<Clip name="web-expansion-solid" caption="Chromium en macOS, Solid DOM: interacción y recursos reales. El mismo contrato se prueba en cuatro frameworks." />
