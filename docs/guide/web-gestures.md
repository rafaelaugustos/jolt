# Web gestures, zoom and scroll

Available in **0.1.0-rc.16**. See [motion contracts](./motion-contracts) for gesture/velocity and SwiftUI additions, and [collections and scroll](./collections-scroll) for continuous handoff, CollectionView and horizontal/RTL reorder.

Capabilities available since **0.1.0-rc.9**, tracked by #340–#345. The six capabilities belong to the same document runtime and resource scopes. NativeScript and framework runtimes are absent from the Web import graph. The existing native implementations remain available; their recordings below are references, not footage of this Web implementation.

Create the runtime after mounting. Coordinates are CSS pixels, rotation is degrees and velocities are units per second. Keep the declared input surface untransformed and animate its child; the existing rendered/top-layer coordinate boundary still applies. The application owns markup, semantics, data and routing.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { motionValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
const scope = motion.scope()
const x = motionValue(scope, 0)
```

## Inertial drag and values {#drag}

Opt into `release: "decay"` for the native drag solver: friction, projected snap and bounded edge recovery. `rubberband` resists movement outside bounds. The existing default remains spring return to the attachment position or snap points. Supply `value` with one axis to drive a borrowed motion value; omitting it moves the input element. `dragging`, `settling`, `position`, `animation`, `paused` and `disposed` expose lifecycle. Start/move/release/cancel/settle callbacks belong to this controller. Cancel freezes owned motion; disposing never destroys a borrowed value. Finite element release uses WAAPI.

```ts
const dragging = drag(scope, handle, {
  axis: 'x',
  value: x,
  release: 'decay',
  bounds: { left: -200, right: 200 },
  rubberband: true,
  friction: 0.998,
  snap: [-200, 0, 200],
  onRelease: ({ animation }) => animation.finished.then(onFinished),
})
dragging.pause()
dragging.play()
dragging.cancel()
```

<Clip name="web-gestures-drag-chromium" :width="760" caption="Chromium on macOS, real mouse drag/release: bounded inertia, reversal and a borrowed motion value. Original speed; browser footage." />

`predict: true` draws the element at the browser's predicted pointer position, the last entry of `getPredictedEvents()`, while the pointer moves. `onMove`, release velocity, snapping and the release use the real pointer, as in the [native drag](./drag#prediction). Chromium returned predictions for mouse input in our tests. The Firefox and WebKit builds that ship with Playwright 1.64 have the method but returned no predicted events, so the element follows the real pointer there; a browser without the method behaves the same way. Prediction is off by default.

<Clip name="web-gestures-predict-chromium" :width="760" caption="Chromium on macOS, real mouse input through Playwright: the same circle and zigzag with prediction off, then on. The ring is the real pointer. Original speed; Web recording." />

<Clip name="drag-ios" caption="iOS simulator reference: existing bounded drag, rubberband and snap demo, recorded with real native input. Native playback is unchanged." />

### One axis with a spring on the Web core

**Available since 0.1.0-rc.29.** When a drag drives one existing number and springs back or snaps, import only the value driver. It uses the same pointer sampling, admission, prediction and cancellation as a value drag from `/web/gestures`. It needs no full engine. The same input and number survive another feature bringing in the engine.

```ts
import { dragValue } from '@rafaelaugusto/jolt/web/value-drag'
import { bind } from '@rafaelaugusto/jolt/web/values'

bind(scope, card, { x })
const input = dragValue(scope, card, { axis: 'x', value: x, snap: [0, 160] })
```

<Clip name="value-drag-web" :width="568" caption="Chromium on macOS. An automated mouse drag snaps the tile to either side. The keyboard moves it right and resets it to the center. This recording uses CSS pixels and no touch prediction." />

The element receives pointer events. Bind the value to paint a translation in CSS pixels. Release velocity uses pixels per second. Use a button or keyboard action for the same decision. Reduced motion applies to the release spring. Call `input.cancel()` to interrupt contact, `input.dispose()` to detach input, or dispose the scope to release the whole group. The input borrows its number. For decay, two axes or automatic element translation, use `drag` from `/web/gestures`.

## Composed contacts {#contacts}

On the Web core, import only `gestures` from `@rafaelaugusto/jolt/web/gestures`. The same controller, contacts and relations stay live when an engine-only feature such as drag attaches later. Keep a fixed input viewport and bind its centered child. Use buttons or a keyboard alternative for zoom.

Pan, pinch and rotation recognize together. Adding/removing contacts rebases their measurements without a centroid jump. Values remain observable without framework renders; `settleTo`, `jumpTo`, `updateBounds`, pause/play/cancel/dispose control the interaction. Pan accepts axis, threshold, failOffset and bounds; a bounds function can use the current pose. Single tap waits when double tap is enabled. Gesture focal coordinates are viewport CSS coordinates. Only work with active input or settling schedules frames.

```ts
const gesture = gestures(scope, inputSurface, {
  pan: true,
  pinch: { min: 0.5, max: 4 },
  rotate: true,
  onTap: select,
  onDoubleTap: reset,
})
bind(scope, card, {
  x: gesture.x,
  y: gesture.y,
  scale: gesture.scale,
  rotate: gesture.rotate,
})
gesture.settleTo({ x: 0, y: 0, scale: 1, rotate: 0 })
```

Wheel zoom is off by default and needs pinch. `wheel: true` accepts vertical wheel deltas over the surface. `wheel: 'ctrl'` accepts only Ctrl+wheel, including trackpad pinch where the browser sends it that way. Only a cancelable event that changes the scale is consumed. Outside the surface, on excluded controls or at the scale limit, scrolling stays with the browser. The cursor anchors enabled pan axes. A burst ends after 120 ms of silence and reports zero physical contacts. A line counts as 16 CSS pixels and a page as one viewport height.

`pan.resistance` ranges from 0 (clamp) to 1 and softens overshoot before a spring returns to the bounds. Use it without nested scroll handoff. Release velocity is in CSS pixels per second. A new contact interrupts settlement. Reduced motion settles immediately. Resize, disabled input or cancellation end the gesture. Dispose the scope to remove listeners and timers.

```ts
import { gestures } from '@rafaelaugusto/jolt/web/gestures'

const crop = gestures(scope, viewport, {
  pan: {
    resistance: 0.45,
    bounds: ({ scale }) => {
      const dx = (viewport.clientWidth * (scale - 1)) / 2
      const dy = (viewport.clientHeight * (scale - 1)) / 2
      return { left: -dx, right: dx, top: -dy, bottom: dy }
    },
  },
  pinch: { min: 1, max: 4 },
  wheel: 'ctrl',
})
```

<Clip name="web-core-gestures" :width="840" caption="Chromium on macOS, automated input. A refused time triggers a shake and a browser request. A two-contact pinch, resisted pan, wheel zoom and valid edit follow. Desktop playback cannot establish physical vibration." />

<Clip name="web-gestures-gesture-chromium" :width="760" caption="Chromium on macOS: browser-trusted CDP two-contact pinch/rotation, one-contact continuation, mouse pan and double tap. This is browser input automation, not physical touch hardware." />

<Clip name="gesture-composition-ios" caption="iOS simulator reference: existing native simultaneous contact composition and tap demo. Not a physical-device performance measurement." />

## Panel and nested scroll {#scroll}

Declare a bounded single-axis pan and its scroll descendant. Upward movement expands the panel before scrolling; the reverse drains eligible nested content before collapsing. Each delta is consumed once, including direction reversal. Release uses the existing decay solver. Horizontal coordination accounts for browser RTL scroll offsets. Wheel, keyboard and focus scrolling remain browser operations. The coordinated touch axis is controlled by Jolt: Pointer Events resolves touch-action before contact, so changing CSS during a gesture cannot return it to browser panning. Inputs inside the region retain their own interactions.

```ts
const gesture = gestures(scope, inputSurface, {
  pan: { axis: 'y', bounds: { top: 0, bottom: 240 } },
  initial: { y: 240 },
  scroll: { element: content },
})
bind(scope, panel, { y: gesture.y })
```

<Clip name="web-gestures-scroll-chromium" :width="760" caption="Chromium on macOS: one held pointer expands the panel, scrolls content and reverses without lifting, followed by browser wheel scrolling." />

<Clip name="gesture-handoff-ios" caption="iOS simulator reference: existing native panel/content handoff in one contact. Native playback is unchanged." />

## Photo zoom and dismissal {#zoom}

Use a centered image box in its direct viewport parent, normally `width:100%; height:100%; object-fit:contain`. The image receives its own transform contribution. Focal pinch, bounded pan, double tap, wheel zoom, keyboard +/−/0/arrows and Escape share the same controller. Browser page zoom remains available through its own shortcuts. Read `ready`, `error` and `state`; source loading, resize, pause and disposal belong to the controller. Optional backdrop/chrome opacity uses independent contributions. Dismissal is a guarded intent: the app/router decides navigation; obsolete cancel/complete calls return false.

A photo in a hidden host, such as a closed `<dialog>` or a `display: none` tab, keeps its controller, pose and backdrop/chrome contributions. While the viewport has no size, `ready` is false, `zoomTo()` and `reset()` do nothing and an animation in progress stops where it is; the controller measures again once the viewport has a size. A photo created in a closed dialog sets itself up when the dialog opens. Removing the image or the viewport still disposes it. The published 0.1.0-rc.27 package disposes it at the next document change after its host hides ([#662](https://github.com/rafaelaugustos/jolt/issues/662)).

```ts
const photo = zoomable(scope, image, {
  viewport,
  scale: [1, 5],
  doubleTap: 2.5,
  backdrop,
  chrome,
  onDismiss(intent) {
    closeRoute().then(
      (closed) => (closed ? intent.complete() : intent.cancel()),
      () => intent.cancel(),
    )
  },
})
photo.zoomTo(2, { x: 180, y: 120 })
photo.reset()
```

**Fixed in 0.1.0-rc.18.1 (#537):** `onSettled` may dispose the photo controller synchronously, including when `backdrop` and `chrome` are attached. This is safe after `reset(false)`, ordinary animated settling and settling under reduced motion. The controller stops its remaining work when the callback disposes it; no microtask deferral is required with this fix. The application still owns closing the viewer and may create a fresh controller when reopening it.

<Clip name="web-gestures-zoom-close-chromium" :width="760" caption="Chromium 156 on macOS: actual button clicks zoom, close directly from onSettled after instant, animated and reduced-motion reset, then reopen the photo. Backdrop and chrome are attached. Original speed; browser footage, not native or physical-device evidence." />

<Clip name="web-gestures-zoom-chromium" :width="760" caption="Chromium on macOS: double tap, pan, browser-trusted pinch, reset, cancelled dismissal and keyboard zoom. Original speed." />

<Clip name="photo-zoom-ios" caption="iOS simulator reference: existing native photo pinch, pan, reset and cancelled dismissal." />

## Header, anchors and refresh {#header}

Declare the cover, optional artwork/titles/pinned section and the actual scrolling container. Jolt owns a removable content spacer and motion contributions. The minimum height can be measured dynamically. `preserveAnchor` records a keyed visible row around synchronous or asynchronous renderer changes; a removed row falls back to its surviving position. `scrollToItem`, `scrollToTop`, remeasure and controls use the same source. Expanded/compact title visibility and focus handoff avoid two simultaneously reachable titles. Refresh is optional: one active promise, pull threshold, cancellation and retry/error. `commit` checks the request before invoking a change and before restoring its anchor. An asynchronous change must check `cancelled` before any writes it performs after awaiting. Cancellation resolves the refresh result immediately.

In releases after 0.1.0-rc.27 the collapse, parallax and title fades run on a scroll timeline where the browser has one, so they keep following the list while the main thread is busy. `execution: 'scheduler'` keeps the per-frame implementation, and `header.execution` reports `'scroll-timeline'` or `'scheduler'`. With `onRefresh`, the list gets `overscroll-behavior-y: none`. See [native scrolling](./web-native-scrolling#headers).

A header in a hidden host, such as a closed `<dialog>` or a `display: none` tab, keeps its bindings and last geometry, and follows its scroll source again when the host appears. Its input is unavailable while hidden, so the next document change cancels a pull or refresh in progress. A header created in a hidden host needs an explicit `expanded`, because the cover has no measured height there. Removing the source or a surface still disposes it. The published 0.1.0-rc.27 package releases the header's bindings at the next document change after its host hides, so it stops following the scroll without being disposed ([#662](https://github.com/rafaelaugustos/jolt/issues/662)).

```ts
const header = scrollHeader(scope, scroller, {
  header: cover,
  artwork,
  title,
  toolbarTitle,
  section,
  expanded: () => cover.offsetHeight,
  minimum: () => toolbar.offsetHeight,
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  async onRefresh(context) {
    const next = await fetchRows()
    await context.commit(() => replaceRows(next))
  },
  onRefreshError: showRetry,
})
await header.preserveAnchor(() => insertRows())
header.scrollToItem('album-6')
header.cancelRefresh()
```

<Clip name="web-gestures-header-chromium" :width="760" caption="Chromium on macOS: collapse, anchored insertion, actual pull/release, failure/retry and completion. Revised recording includes the motion-value velocity correction." />

<Clip name="scroll-header-refresh-ios" caption="Physical iPhone 17 Pro / iOS 27.2 reference: existing native pull-to-refresh, failure/retry and anchored updates. Preserved original recording; it does not show the Web implementation." />

## Interactive keyed reorder {#reorder}

The host provides stable string/number keys and realized DOM targets, then commits a keyed move. Jolt previews variable-height neighbors in private layers and uses FLIP for renderer reconciliation. Application transforms and press contributions remain separate. Mouse, touch long press, edge scrolling and keyboard pickup/move/commit/cancel are available. Prefer dedicated handles so other content retains normal browser scrolling. Space/Enter picks up or commits, arrows/Home/End move and Escape cancels. Programmatic move/moveTo/moveUp/moveDown share the same commit. Data, identity, removal, geometry and lifecycle changes cancel stale work. Reorder does not own the data renderer or virtualization.

```ts
const ordering = reorder(scope, list, {
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  handle: '[data-reorder-handle]',
  onCommit: ({ key, beforeKey }) => moveItemBefore(key, beforeKey),
  edge: { size: 72, speed: 640 },
})
ordering.moveDown('album-1')
ordering.move('album-1', null)
ordering.refresh()
```

<Clip name="web-gestures-reorder-chromium" :width="760" caption="Chromium on macOS: mouse reorder, keyboard commit, edge scrolling and a programmatic move through real controls." />

<Clip name="reorder-ios" caption="iOS simulator reference: existing native variable-height reorder, buttons and edge scrolling. Preserved original recording." />

## Lifecycle and evidence {#lifecycle}

All controllers support explicit disposal and scoped pause/resume. In Vue, put setup in `useWebMotion(ref).use((scope, element) => ...)` so replacement, KeepAlive and unmount retire the correct resources. Keep input and animated surfaces separate in the component. Reduced motion preserves final state while avoiding optional settling motion; the scheduler becomes idle when there is no work. These APIs do not replace application semantics or establish frame-rate guarantees.

Run `npm run web:gestures:typecheck`, `npm run web:gestures:test` and `npm run web:gestures`. Tests distinguish synthetic recognition conformance from Chromium’s trusted multi-contact injection. See the [evidence report](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/web-gestures.md). Mavis adoption is tracked separately in [#234](https://github.com/getcortexlabs/mavis-ui/issues/234), [#235](https://github.com/getcortexlabs/mavis-ui/issues/235), [#236](https://github.com/getcortexlabs/mavis-ui/issues/236) and [#237](https://github.com/getcortexlabs/mavis-ui/issues/237).
