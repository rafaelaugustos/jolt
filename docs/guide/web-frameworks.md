# Web framework adapters

Available in **0.1.0-rc.13 (Beta)**: React DOM, Angular, Svelte and Solid adapters over the existing Web runtime. Install the matching npm version; native framework entries retain their existing meaning.

Package peer ranges describe installation, not every binding/runtime pair. See [framework version compatibility](./install#framework-versions) for Solid 2 imperative consumers, Svelte 4 native actions, supported bindings and temporary override ownership.

Bindings start after client rendering; server rendering does not create a runtime. Equivalent declarations do not restart motion. A new value replaces motion from the current pose. A detached element keeps the latest declaration for reconnection; destruction stops owned animations and removes feedback listeners. Manual pause survives detachment. Use one binding per property owner; press feedback composes on its own layer.

The default bindings share a runtime per document while mounted. An explicit runtime is borrowed: bindings never configure, release or dispose it. The application disposes its runtime after its components. React accepts `{ runtime }`; Angular uses `[joltRuntime]` or `runtime:` in `*joltIf`; Svelte uses `createActions({ runtime })`; Solid uses `createDirectives({ runtime })`.

Use Web keyframes and transitions: translations are CSS pixels, rotation is degrees, opacity and scale are unitless, durations are milliseconds. Reduced Motion follows the runtime policy; the controls retain normal DOM keyboard/focus behavior. Browser execution and threading differ from NativeScript. Dynamic definitions must be plain objects/arrays; invalid mounted replacements preserve active motion. Replay explicitly through the React return function; Svelte/Solid/Angular update declaratively.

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

<Clip name="web-react" caption="Chromium on macOS: real DOM playback and pointer interaction, replacement, removal/remount and Reduced Motion. English UI; no device performance claim." />

<Clip name="framework-react-ios" caption="Existing NativeScript counterpart: actual iOS 26.2 simulator playback and XCTest touches. These native adapters were already published; the new entries target DOM elements." />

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

Angular attaches after rendering. `joltIf` retains exactly one HTML root until its leave animation finishes; reentry cancels pending removal. Wrap sibling roots. Interrupted custom presets must use explicit keyframes; built-in preset names work directly. Angular owns structural views on the server and during hydration.

<Clip name="web-angular" caption="Chromium on macOS: real DOM playback and pointer interaction, replacement, removal/remount and Reduced Motion. English UI; no device performance claim." />

<Clip name="framework-angular-ios" caption="Existing NativeScript counterpart: actual iOS 26.2 simulator playback and XCTest touches. These native adapters were already published; the new entries target DOM elements." />

## Svelte

```svelte
<script>
  import { animate, press } from '@rafaelaugusto/jolt/web/svelte'
  let x = $state(0)
</script>
<button use:animate={{ x }} use:press={{ scale: 0.94 }} onclick={() => x = x ? 0 : 80}>Jolt</button>
```

<Clip name="web-svelte" caption="Chromium on macOS: real DOM playback and pointer interaction, replacement, removal/remount and Reduced Motion. English UI; no device performance claim." />

<Clip name="framework-svelte-ios" caption="Existing NativeScript counterpart: actual iOS 26.2 simulator playback and XCTest touches. These native adapters were already published; the new entries target DOM elements." />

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

<Clip name="web-solid" caption="Chromium on macOS: real DOM playback and pointer interaction, replacement, removal/remount and Reduced Motion. English UI; no device performance claim." />

<Clip name="framework-solid-ios" caption="Existing NativeScript counterpart: actual iOS 26.2 simulator playback and XCTest touches. These native adapters were already published; the new entries target DOM elements." />

Validated packed consumers: React 19.3.1 (Strict Mode), Angular 22.2.4 (partial library compilation and actual hydration), Svelte 5.57.3 and Solid 1.9.18 (compiled client/server JSX). TypeScript NodeNext/Bundler and Chromium/Firefox/WebKit exercise imports, hydration, updates, replacement, Reduced Motion and teardown. This does not establish Next, every older framework version or every Angular rendering mode.

## Hover and in view

Available in the source of the next release. It is not in a published package yet.

```tsx
// React
useHover(ref, { scale: 1.05, y: -2 })
useInView(ref, ['fadeInUp', { delay: 40 }])
```

```svelte
<!-- Svelte; Solid uses the same directive names -->
<button use:hover={[{ y: -4 }, 'snappy']} use:press>Jolt</button>
<section use:inView={'zoomIn'}>Plans</section>
```

```html
<!-- Angular, with JoltHoverDirective and JoltInViewDirective in imports -->
<button [joltHover]="{ scale: 1.05 }">Jolt</button>
<section [joltInView]="'zoomIn'">Plans</section>
```

Hover takes values, or `[values, transition]`, with `'snappy'` by default. It applies them while a mouse or pen is over the element, only where the device reports `(hover: hover)`; touches never trigger it. Transforms and opacity animate on a layer of their own, so hover combines with an entrance or another animation on the element; colors and other properties animate from the element's own value and back. Press feedback on the same element takes over the properties both set while it is pressed, and hover returns on release.

In view takes what `useAnimate` takes. Where the browser has view timelines, the motion follows the element from `entry 0%` to `cover 30%` of the viewport, and scrolling back reverses it. Elsewhere it plays once, in time, when an element that started below the fold scrolls in; an element already on screen shows its final values.

Both behave as the CSS that the [build plugins](./compile#react-solid-svelte-and-angular) generate for them, and the browser tests compare the two. They are Web bindings: phones have no hover, and NativeScript lists use [`viewportEnter`](./lists#viewport-enter) for in-view motion.

<Clip name="web-hover-in-view" caption="Chromium on macOS: the React landing page built without the plugin, so useAnimate, useHover, usePress and useInView run on the runtime. Hover and press on the button, then the plans follow the scroll into view. Same page as the compiled recording in the compiled motion guide." />

## Owned resources and retained presence

Use a stable synchronous setup: useMotion(ref, setup) in React, [joltMotion]="setup" with JoltMotionDirective in Angular, use:motion={setup} in Svelte and use:motion={setup} in Solid. It receives (scope, element, runtime). Adopt resources through scope methods or return a disposable resource; register listener cleanup with scope.add(). Detachment destroys the graph; reconnection rebuilds it from the latest setup. Memoize React setup with useCallback. Borrowed runtimes remain application-owned.

React usePresence(ref, present, options) returns the retained render flag. Svelte createPresence(initial, options) returns a readable store with set() and a presence action; create during component initialization and use {#if $owner}. Solid createPresence(accessor, options) returns show and presence; use Show and its directive. Angular uses the existing joltIf; Vue keeps its existing transition support. Preserve one root and identity during exit; never condition rendering directly on the requested presence when using retention. Exiting roots become inert and aria-hidden, restored on reentry/cleanup. Server rendering follows initial presence without clocks. Options accept enter/leave recipes, with explicit keyframes for interrupted custom presets.

<Clip name="web-expansion-react" caption="Chromium on macOS, React DOM: actual pointer, drag, presence, scoped values, cues, layout and scroll. The same resource contract is tested in all four framework adapters." />

<Clip name="web-expansion-angular" caption="Chromium on macOS, Angular DOM: actual pointer, drag, presence, scoped values, cues, layout and scroll. The same resource contract is tested in all four framework adapters." />

<Clip name="web-expansion-svelte" caption="Chromium on macOS, Svelte DOM: actual pointer, drag, presence, scoped values, cues, layout and scroll. The same resource contract is tested in all four framework adapters." />

<Clip name="web-expansion-solid" caption="Chromium on macOS, Solid DOM: actual pointer, drag, presence, scoped values, cues, layout and scroll. The same resource contract is tested in all four framework adapters." />
