# Reorder a list

Available in **0.1.0-rc.16**. See [motion contracts](./motion-contracts) for gesture/velocity and SwiftUI additions, and [collections and scroll](./collections-scroll) for continuous handoff, CollectionView and horizontal/RTL reorder.

RC.13 fixes Web row geometry after FLIP followed by a text-height change and adds [measured SwiftUI rows](./swiftui-geometry#realized-rows-with-measured-heights).

Hold a row handle, move it through a list, and let go. Neighbours make room while the list scrolls near its edges. The lifted row stays in a native snapshot even after its original cell leaves the recycled viewport.

Available since **0.1.0-beta.17**, in the core package. After [installing or upgrading](./install), rebuild the native app to include the input and rendering classes. No optional native-property plugin is needed.

<Clip name="reorder-ios" caption="iOS simulator, real XCTest input: drag between unequal-height rows, move with buttons, and hold at the bottom edge to continue through recycled cells. Original timing; no physical-device claim." />

<Clip name="reorder-android" caption="Android emulator, real OS touch input: reorder a 200-item Core ListView and keep the lifted row under the finger while edge scrolling recycles its source cell. Original timing." />

## One committed move

Import from `@rafaelaugusto/jolt/reorder`. The first adapter supports a **flat vertical NativeScript Core ListView with variable row heights**. Put the list as the only direct child of a `ReorderSurface`; on Android this retains the pointer stream above the recycled cells without replacing Core's touch listener. On iOS the surface is an ordinary GridLayout.

Register `ReorderSurface` and `ReorderHandle` once at Vue app startup:

```ts
import { registerElement } from 'nativescript-vue'
import { ReorderSurface, ReorderHandle } from '@rafaelaugusto/jolt/reorder'

registerElement('ReorderSurface', () => ReorderSurface)
registerElement('ReorderHandle', () => ReorderHandle)
```

In the component, keep the array in application state:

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

For an explicit height per item, size an inner container as the demo does; Core owns the row root and resets its height on Android when `rowHeight` is automatic. Natural text-driven heights also work.

Keys must be unique strings or finite numbers. They identify data, not recycled view instances or current array positions. `onCommit` runs once for a changed drop and supplies `{ key, beforeKey, fromIndex, toIndex }`. `beforeKey: null` means append; indices describe the original position and the final position after removal. Jolt never rearranges the application array during pointer movement. Apply the move synchronously for an immediate result, or keep the existing order to reject it.

After a committed move, the Core adapter resolves the stable key again, reveals it with native scrolling if needed (centred on iOS when clipped at an edge), and returns focus to its handle. This happens once after the app rebinds, including when estimated iOS row heights change.

## Cancellation and changes

Replacing `list.items`, or an observable source emitting `change`, cancels a pending drag before a stale index can commit. Removing the lifted identity reports `removed`; filtering, replacement, insertion or content changes report `data-changed`. For **in-place changes to a plain array**, update/refresh the list and call `sorting.refresh()`. Also call it when changing row geometry without changing the items. The identities are checked again at commit.

```ts
sorting.cancel() // keep the application order
sorting.pause() // cancel and disable input
sorting.play() // enable input again
sorting.dispose() // restore cells and remove native input/actions
```

An unchanged drop emits no commit. `onStart(key)` and `onCancel({ key, reason })` are optional lifecycle callbacks. Cancellation reasons also include `cancelled`, `unchanged`, `unloaded`, `disposed`, `disabled` and `geometry-changed`. Leaving the page, backgrounding the app, changing the viewport size, or disposing releases the overlay and native frame work. A controller survives an unload/reload by attaching to the newly loaded native list; `dispose()` is final.

## Keyboard and accessibility

Handles receive native **Move up** and **Move down** accessibility actions. Supply translated labels through `accessibility: { moveUp, moveDown }`. A focused `ReorderHandle` supports **Option/Alt + ↑/↓**. The controller also exposes `moveUp(key)`, `moveDown(key)` and `move(key, beforeKey)`, so an app can offer ordinary keyboard-focusable buttons without requiring drag input. These follow the same commit contract and return `false` for an unchanged or missing item.

Neighbour springs and the drop transition respect Jolt's Reduced Motion setting. Direct finger tracking and edge scrolling remain available. Configure the activation and edge behaviour with `longPress` (150–2000 ms, default 350) and `edge: { size, speed }` (defaults 72 DIPs and 640 DIPs/second).

## Move to an index {#move-to}

```ts
controller.moveTo('row-7', 0)
```

`moveTo(key, index)` places an item at its final index, which is what a "send to top" action or a position picker needs. It follows the same commit contract as the other moves: `onCommit` receives the move and the app applies it. It returns `false` for a missing key, the item's current index, an index outside the list, a non-integer, or a paused controller.

## Reorder a windowed browser list {#web-virtual-reorder}

Pass `virtual` to `reorder()` when a vertical list mounts only the rows near its scroll viewport. `items()` returns the currently mounted key/element pairs. `virtual.keys()` returns all keys in data order. `offsetAt(index)` and `indexAt(offset)` translate between logical rows and CSS pixels in the scroll content, including row spacing. They may use measured heights. Clamp the returned index to the data range.

`retain(key)` keeps the picked row mounted at its original logical offset, and returns a function that releases it. Other rows can recycle during the drag. Apply `onCommit` synchronously to your data. `moveUp`, `moveDown` and `moveTo` work with offscreen keys. A data-order change, loss of the pinned node, pause, or disposal cancels an active drag. The adapter supports vertical lists.

<Clip name="web-gestures-virtual-chromium" :autoplay="false" caption="Chromium on macOS, mouse. One held drag moves Trail 1 to position 1,000 while the renderer recycles the visible rows." />

## Native boundary and supported content

Gesture tracking, snapshots, spring displacement and edge scrolling run in compiled UIKit/Android code. Lifecycle decisions, data changes, accessibility/keyboard moves and normal Core cell creation/binding use JavaScript. There is no Jolt pointer/frame subscription to JavaScript; this does **not** make the UI immune to JavaScript blocking its main thread.

The initial path supports static text, images and ordinary row containers. A snapshot is a still image: do not use live camera/video/Metal surfaces as drag previews. Jolt owns the realized row container's translation and opacity during the operation; put unrelated animations on an inner view. Built-in sections, sticky headers and search are rejected. Grids, horizontal lists, cross-list dragging and third-party CollectionView plugins are outside this adapter's support.

`ReorderAdapter<T>` is the extension contract for another list implementation: provide `view`, `items()`, `subscribe(changed)` and `attach(config)`. Its driver owns native input, measured geometry, snapshot lifetime, recycled-cell restoration and scrolling, and emits only start/commit/cancel lifecycle events. Publishing an adapter requires validating that list's recycling and accessibility behaviour; accepting an arbitrary view is not equivalent to supporting it.

## Retained rows inside ScrollView {#retained-rows}

**Available since 0.1.0-rc.10.** Pass a mounted `LayoutBase` collection inside an existing vertical Core `ScrollView`. `items()` returns stable keys, row views and optional descendant handles. `scroll` is optional when the closest ScrollView ancestor is the intended source. No `ReorderSurface` is needed for this overload. Keep the ListView adapter for recycled collections.

This adapter supports at most 100 distinct, ordered, nonoverlapping rows of variable height. Native snapshots are capped at 16 million source pixels; pickup is declined when that budget is exceeded. Rows remain mounted. Use a row background when its preview should be opaque; live video/native surface capture is outside this adapter. Independent application transforms are left intact; the adapter owns snapshots and temporary opacity only.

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

The host applies each commit to its own keyed data. After external data changes, await renderer layout and call `refresh()`; pending native targets are resolved after host reconciliation. Native long press, lifted preview, neighbor springs, drop and edge scrolling run without per-frame JS callbacks. Pause, cancellation, data/geometry changes and unload release the preview. `ReorderHandle` provides Alt/Option + ↑/↓; localized native move-up/down actions are attached to each handle. Focus is restored to the moved key after layout. Screen-reader speech and arbitrary transform combinations need consumer-specific validation; the recordings establish simulator/emulator interaction correctness, not physical-device performance.

<Clip name="retained-scroll-ios" caption="iPhone 17 simulator, iOS 26, English Vue demo: actual XCTest scrolling, unequal-height keyed insertion, native handle drag/drop and guarded pull-to-refresh. Original speed; simulator correctness only." />

<Clip name="retained-scroll-android" caption="Android 16 / API 36 emulator, English Vue demo: real OS touches demonstrate collapse, anchored insertion, retained-row reorder and native pull-to-refresh. Debug app with production JavaScript, original speed; no physical-device performance claim." />

## SwiftUI {#swiftui-lazy}

Use `JoltLazyReorderList` with a stable set of up to 1,000 row keys. Only rows near the viewport are realized. A stationary trailing handle strip keeps the drag alive while the source row recycles, and a separate overlay follows the contact. Hold at the edge to scroll. The model uses its estimated row height until measured and keeps known heights by key. Commit once with `onMove`. Use `model.move(key,to:)` for offscreen actions. Named accessibility actions move mounted rows up and down. Replacement, suspension or removal cancels the active drag.

```swift
let list = try scope.retain(JoltReorderModel(keys, rowHeight: 44, measuresRows: true, onMove: commit))
JoltLazyReorderList(list) { key in RowView(key: key) }
```

For a horizontal list or a grid, use [`JoltReorderCollection`](./swiftui-dynamics#reorder).

<Clip name="swiftui-lazy-ios" :autoplay="false" caption="iOS Simulator · touch. One sustained drag moves the first row to position 1,000 across recycled rows." />

<Clip name="swiftui-lazy-macos" :autoplay="false" caption="macOS · mouse. One sustained drag moves the first row to position 1,000 across recycled rows." />
