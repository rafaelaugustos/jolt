# One scroll, a complete page

`scrollHeader()` connects a Core ListView to a measured hero, parallax artwork, a compact toolbar and one pinned section. Open **Made to scroll** in the bilingual preview: eighty recycled tracks, an asynchronously loaded cover with a taller title, insertion above the viewport and native scroll-to-item controls.

Available since **0.1.0-rc.1**. Rebuild the native app.

<Clip :autoplay="false" name="android-same-turn-anchor" caption="Android API 36 emulator. The highlighted card stays at the same viewport position after a direct prepend and a guarded refresh." />

<Clip name="scroll-header-ios" caption="iOS 26.2 simulator, English: real drag, overscroll stretch, reversal, fling, a taller cover/title, insertion and programmatic return. Original speed; simulator correctness, not physical-device performance." />
<Clip name="scroll-header-ios-pt" caption="iOS simulator, Portuguese: the same native composition with actual OS input and translated controls." />
<Clip name="scroll-header-android" caption="Android 16 emulator, English: real scrolling through recycled rows, anchored layout changes and native scroll-to-item. This adapter uses ordinary Android overscroll without decorative hero stretch." />
<Clip name="scroll-header-android-pt" caption="Android emulator, Portuguese: actual input and the same page in Portuguese. Touch indicators show real gestures; footage is not accelerated." />
<Clip name="scroll-header-lifecycle-ios" caption="iOS 26.2 simulator, English: taller cover, native list unload/reload, portrait/landscape rotation, leaving during a fling and reopening the page. Actual OS input at original speed; no physical-device performance claim." />
<Clip name="scroll-header-lifecycle-android" caption="Android 16 emulator, English: anchored cover resize, native unload/reload, rotation, fling followed by navigation and a fresh scroll after reentry. Actual ADB input at original speed; emulator correctness only." />

## Build the supported layout

Use a single flat **Core ListView**, with a non-accessible spacer as row zero and fixed-height data rows after it. The list fills a bounded GridLayout. Draw the retained hero, section and toolbar above it as siblings, in that order. The artwork and expanded title belong to the hero; the compact title belongs to the toolbar. Do not wrap this list in a vertical ScrollView.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt'

const page = scrollHeader(list, {
  header,
  artwork,
  title,
  toolbar,
  toolbarTitle,
  section,
  rowHeight: 76, // DIPs; every data row has this height
  setSpacerHeight(height) {
    spacerHeight = height
    list.refresh()
  },
  keys: () => tracks.map((track) => track.id), // excludes the spacer
  parallax: 48,
  titleFade: [0, 0.7], // fractions of the measured collapse range
  toolbarFade: [0.55, 0.95],
  stretch: true, // iOS; Android has a no-stretch fallback
  onState(state) {
    // Phase/layout boundaries, never an animation-frame driver.
    console.log(state.phase)
  },
})

await page.remeasure()
await page.preserveAnchor(() => {
  tracks.unshift(newTrack)
  list.refresh()
})
page.scrollToItem(35, true) // data index, excluding the spacer
page.scrollToTop(true)
// When the screen is no longer owned:
page.dispose()
```

The row template must actually enforce its size. Core 9.1.3 Android resets a root cell's `height` when the list has automatic row sizing: set the root's **minHeight and maxHeight** to the fixed row height, and the spacer's min/max to `spacerHeight`. Keep the ListView's own `rowHeight` automatic so row zero can have a different height. Do not add vertical row margins. The adapter includes Android divider pixels and physical-pixel rounding in its offset math.

See the complete [Vue screen](https://github.com/rafaelaugustos/jolt/blob/main/demo/src/components/ScrollHeaderLab.vue) and [recycled cell templates](https://github.com/rafaelaugustos/jolt/blob/main/demo/src/showcase/scroll-header-cells.ts). The composition supplies motion and scroll geometry; the app owns data, templates, imagery and routing. Overlay backgrounds should pass touches through except their controls; the reference uses `isPassThroughParentEnabled` and non-interactive decorative labels.

## Pull to refresh

Add `onRefresh` and use **ScrollHeaderSurface** as the existing parent of the list and overlays. It extends Core GridLayout; Android requires it to arbitrate the top-edge gesture without replacing Core's touch or item listeners. No extra ScrollView, reparenting or third-party refresh wrapper is needed. Keep `keys()` stable and unique.

```ts
import { ScrollHeaderSurface, scrollHeader } from '@rafaelaugusto/jolt'

// Vue: registerElement('ScrollHeaderSurface', () => ScrollHeaderSurface)
// Use this GridLayout subclass as the existing list/overlay parent.
const page = scrollHeader(list, {
  // ...the measured header, toolbar, section and spacer options above
  keys: () => tracks.map((track) => track.id),
  async onRefresh(refresh) {
    const latest = await loadTracks()
    await refresh.commit(async () => {
      tracks = latest
      list.refresh()
      // Vue: await nextTick() after changing reactive data.
    })
  },
  onRefreshError(error) {
    showRetryMessage(error)
  },
  refreshThreshold: 80, // DIPs
})

await page.refresh() // the same action from a button
page.cancelRefresh()
```

Pull past the threshold at the top and release to start. Releasing early cancels the pull. A native ring shows progress and loading; Reduce Motion keeps a static loading arc. iOS observes the table's existing pan recognizer and native bounce; Android intercepts only a downward top-edge pull. Ordinary scrolling and row activation remain owned by the list. An existing iOS `refreshControl` is rejected; other refresh wrappers are outside this adapter's contract.

`refresh()` returns the same promise while a request is pending: `true` on completion, `false` on failure, cancellation or unavailable input. `onRefreshError` handles failures; the next pull can retry. The sample uses bundled data with an asynchronous delay, not a network request.

Load data before calling `refresh.commit()`. The commit captures the **current** keyed anchor, so scrolling during loading does not restore the old request-time position. At the top it shows the new first row. Await the commit and any framework render inside it; serialize it with other `preserveAnchor()` updates. Keep the data mutation synchronous before that render wait. Cancellation cannot undo app mutations or stop arbitrary app-owned I/O.

Pause, backgrounding, list unload, replacement, disposal and `cancelRefresh()` invalidate the pending request and stop its indicator. `refresh.cancelled` reports cancellation; a late `commit()` returns `false` without running its callback. A new request can start after the controller is active again. `state.refresh` is `idle`, `pulling`, `armed` or `refreshing`; these are semantic callbacks, not per-frame JS updates.

<Clip name="scroll-header-refresh-ios" caption="Physical iPhone 17 Pro, iOS 27.2, English: actual pull/release, native loading, retry after failure, scroll during loading with the current row preserved, Reduce Motion and short/empty lists. Native XCTest recording at original speed; bundled demo data, no network or frame-rate benchmark." />
<Clip name="scroll-header-refresh-android" caption="Android 16 / API 36 emulator, English: real ADB pulls, one active update, error/retry, scrolling during loading with stable rows, Reduce Motion and short/empty content. Original speed; touch indicators show actual input. Emulator correctness, not physical-device performance." />

### Theme, replace and announce the indicator {#refresh-indicator}

**Since 0.1.0-rc.19.** The ring's colors are options, and they can change without recreating the controller:

```ts
const page = scrollHeader(list, {
  // ...
  refreshIndicator: { color: '#D7EDA8', backgroundColor: '#10261F' },
  refreshAnnouncements: {
    started: 'Refreshing',
    succeeded: 'Tracklist updated',
    failed: 'Could not refresh',
  },
})

// On a theme switch. Omitted colors keep their value.
page.setRefreshIndicator({ color: '#193D34', backgroundColor: '#F4F0E7' })
```

`color` paints the ring and `backgroundColor` the disc behind it. Both take a CSS color string or a Core `Color`; the defaults remain `#193D34` on `#F4F0E7`. `setRefreshIndicator()` repaints the existing ring, without recreating the controller or interrupting a refresh in progress.

`refreshIndicator: false`, or `setRefreshIndicator(false)`, hides the native ring and keeps the gesture, the threshold and the refresh lifecycle. `state.pull` is the current pull distance in DIPs. While the ring is hidden, `onState` is also called for each change of that value, so the app can draw its own indicator from `state.pull`, `refreshThreshold` and `state.refresh`:

```ts
scrollHeader(list, {
  // ...
  refreshIndicator: false,
  refreshThreshold: 80,
  onState(state) {
    mark.text =
      state.refresh === 'refreshing'
        ? 'Refreshing…'
        : state.refresh === 'armed'
          ? 'Release to refresh'
          : state.pull > 0
            ? `Pull ${Math.round((state.pull / 80) * 100)}%`
            : ''
  },
})
```

Those callbacks run on the JavaScript thread, one per pull sample. With the native ring visible, `onState` keeps reporting state transitions only.

<Clip name="scroll-header-indicator-android" caption="Android 16 (API 36) emulator: the default ring, the ring recoloured in place, then refreshIndicator: false with the app's own mark. Real ADB input, original speed." />

<Clip name="scroll-header-indicator-ios" caption="iPhone 17 Pro simulator, iOS 26.2: the same three states, each started with owner.refresh() by the demo's launch arguments. No pull gesture or finger is involved." />

#### What a screen reader hears {#refresh-announcements}

The ring is decorative and hidden from assistive technology, and Jolt does not choose words for the app. Without `refreshAnnouncements`, VoiceOver and TalkBack say nothing when a refresh starts or ends. Each text that is present is posted as a native announcement:

| Text        | Spoken when                                                             |
| ----------- | ----------------------------------------------------------------------- |
| `started`   | A pull is released past the threshold, or `refresh()` starts a request. |
| `succeeded` | `onRefresh` completed without an error.                                 |
| `failed`    | `onRefresh` threw or rejected, after `onRefreshError`.                  |

Cancellation is silent. Announcements use `UIAccessibilityAnnouncementNotification` on iOS and `announceForAccessibility` on Android, and are spoken only while a screen reader is running. An app that prefers to speak for itself calls Core's `view.accessibilityAnnouncement(text)` at the same moments: at the start of `onRefresh`, after `commit()` and in `onRefreshError`. Pulling needs a gesture that is not always available with a screen reader, so keep a button that calls `refresh()`.

#### Web {#refresh-web}

The Web [`scrollHeader`](./web-gestures#header) draws no indicator, so there is nothing to recolor or hide. `header.state.pull`, in CSS pixels, and `header.state.refreshing` describe the pull; the page draws its own indicator and themes it with CSS. It announces through a live region it owns:

```html
<p id="refresh-status" role="status" aria-live="polite"></p>
```

```ts
scrollHeader(scope, scroller, {
  // ...
  async onRefresh(context) {
    status.textContent = 'Refreshing'
    const next = await fetchRows()
    const done = await context.commit(() => replaceRows(next))
    if (done) status.textContent = 'Tracklist updated'
  },
  onRefreshError() {
    status.textContent = 'Could not refresh'
  },
})
```

## Offset, geometry and anchors

The hero height is measured after layout; the toolbar supplies its minimum height. Explicit `expandedHeight` and `minimumHeight` override these measurements. The collapse range is `expanded − minimum`, and row zero occupies `expanded + section`. The section moves from the hero's bottom to the toolbar's bottom. Once pinned, scrolling continues through the virtualized list without a second scroll owner.

The canonical offset is in DIPs. iOS uses `contentOffset.y + adjustedContentInset.top`, including negative bounce. Android derives it from the first visible row's index and top, padding, spacer height and row/divider stride. Keep the sibling overlays in the same safe-area-adjusted parent as the list. This first adapter expects no additional app-owned top content inset/padding inside that viewport; it does not take ownership of system bars or change the list's insets.

When a collapsed header resizes, the offset follows the change in collapse range (`expanded − minimum`), keeping the same row at the same distance below the pinned toolbar/section. A growing compact title therefore does not cover that row. While partially expanded, the spacer-height difference preserves the rows’ screen position. At the absolute top, the offset stays zero. `preserveAnchor()` additionally follows the stable key of the first row under the pinned section. If that key disappears, it uses the nearest surviving data index. Offsets clamp to the actual content bounds; short/empty content can therefore return toward the top. Changes are serialized; wait for one update before starting another. For reactive data, await the framework update inside the callback. A top-of-page insertion intentionally shows the new first item.

`remeasure()` also runs on relevant layout events, including wrapping and rotation. `pause()` disconnects the scroll source; `play()` samples its current position. List unload releases native listeners and the graph, and reload attaches a fresh owner. `dispose()` restores owned transforms, clipping, accessibility and delegate ownership, plus `originalSpacerHeight` (zero by default). Do not animate these same overlay properties from another controller while the composition owns them.

The `remeasure()` promise includes layout changes requested while a measurement is pending. If unloading cancels it, the promise rejects; a subsequent load still reconnects automatically. `ready` becomes true only after native anchor restoration has completed. On iOS, the adapter also disables automatic section header/footer estimates for this flat list and restores the previous values on disposal, unless the app has changed them.

## Large system text and long titles

The reference opts into iOS Dynamic Type with `iosAccessibilityAdjustsFontSize`. On Android, its Activity handles `fontScale` configuration changes; the screen reapplies each retained Label’s SP size after the Activity updates its resources, and does the same when recycling cells. This uses Android’s own nonlinear font scaling. The listener and pending update are removed on unmount. These are application setup choices, not global changes made by `scrollHeader()`.

The hero measures its full content even when taller than the viewport. Its existing bounded parent clips the native content; the ListView spacer provides the scroll extent. Hero descendants ignore additional iOS safe-area expansion because that parent already owns the safe area. Compact titles wrap, control rows size to content, and row-number/duration columns grow with their text. Data rows remain fixed at 76 DIPs: long track names use one-line ellipsis, with the full name in the accessibility label. Variable-height data rows remain unsupported.

Release checks change the actual system font from normal to an enlarged setting and back while track 36 stays immediately below the pinned section. They also change the cover/title, return to the top, drag, jump, tap the recycled row and leave the screen with zero native sources/nodes. iOS uses `large` → `accessibility-medium`; Android uses `font_scale` 1 → 2. These two settings do not establish coverage of every text size or VoiceOver/TalkBack traversal.

<Clip name="scroll-header-large-text-ios" caption="iOS 26.2, iPhone 17 simulator, English: actual system text enlargement, long-title wrapping, the same anchored track, drag, native jump/tap and restoration. Original speed; simulator validation only." />
<Clip name="scroll-header-large-text-android" caption="Android 16 / API 36 emulator, English: actual font_scale 1 → 2 → 1, wrapped compact title, anchored recycled row, drag and exact native jump. Real ADB input at original speed; no physical-device performance claim." />

## Scroll to an item {#scroll-to-item}

```ts
header.scrollToItem('message-42', true)
header.scrollToItem(3)
```

`scrollToItem(item, animated?)` accepts a data index or, as on the Web, the item's stable key from `keys()`. It returns `true` when the scroll was requested and `false` when the key is unknown or the composition is not ready yet. An invalid index still throws a `RangeError`, and a key on a composition without keys throws a `TypeError`. The item lands below the pinned toolbar and section. Animated scrolling becomes immediate under reduced motion.

## Screen readers

The native adapter transfers accessibility focus between the expanded and compact titles only when the disappearing title or toolbar owns it. Scrolling while reading another control does not pull focus back to the title. The covered hero, inactive title and toolbar controls leave the accessibility tree; fully covered realized rows are excluded until exposed again. Disposal restores the flags owned by the adapter.

The reference screen explicitly enables heading/button semantics, hides decorative artwork and diagnostics, and activates recycled rows through Core ListView's `itemTap`. On iOS, the native cell carries the current row's label and identifier. The overlay viewport provides a three-finger scroll action and an explicit reading order. Its Jump command takes VoiceOver to the requested track. Explicit `accessibilityHidden="false"` on the owned overlays prevents the showcase splash's inherited hidden state from becoming their saved baseline; an inaccessible ancestor still hides the whole screen during entry.

Keep custom title/toolbar fade intervals overlapping so a visible heading can receive focus throughout the transition.

<Clip name="scroll-header-voiceover-ios" caption="Physical iPhone 17 Pro, iOS 27.2, English: real VoiceOver focus, three-finger scrolling, title handoff, track navigation/activation and return. Native XCTest screen recording at original speed, without speech audio; spoken output and native focus are checked separately. Functional validation, not a frame-rate benchmark." />
<Clip name="scroll-header-talkback-android" caption="Android 16 / API 36 emulator, English: real TalkBack, two-finger scrolling, title handoff, double-tap activation of recycled track 36, touch exploration and return to the cover. Native screen recording at original speed, without speech audio; no physical Android performance claim." />

These runs cover the reference flat list at the recorded text size, not every reader setting, rotor mode, font size or third-party list adapter. Reproduction and native evidence are in the [validation notes](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/scroll-header.md#screen-readers-2026-10-31).

## Native inputs and limits

On iOS, KVO observes scroll geometry. A per-list delegate proxy supplies exact spacer/data heights and forwards Core's other delegate methods, preventing estimated-height corrections from moving an anchor during refresh. Disposal restores the previous delegate if the proxy still owns it. Android observes native scroll/layout changes without replacing Core's adapter, scroll listener or item callbacks. Neither platform adds a JS scroll handler. Both update the existing native live-value graph; JS is used for setup, layout/data changes, lifecycle and coarse state callbacks. Cell realization/binding remains normal Core ListView work and may enter JS.

`state` is an on-demand snapshot with `offset`, `phase`, native `updates`, semantic `callbacks` and visible/total row counts. An optional `diagnostic` Label shows those native counts without JS frame updates. This is diagnostic instrumentation, not a performance guarantee. In particular, Android's JS and view work share the UI thread: this API cannot make scrolling immune to UI-thread blocking.

Reduce Motion keeps pinning and scrolling, disables decorative parallax/stretch, uses an immediate title handoff and disables animated programmatic scroll. Only one title participates in accessibility at a time. Fixed-height data templates must be sized appropriately for the app's chosen large-text scale; this first adapter does not support variable-height data rows.

| Combination                                                                   | First adapter contract                                                                       |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Core 9.1.3 flat ListView, one spacer and fixed data rows                      | Supported reference on both platforms                                                        |
| Short/empty data                                                              | Real content extent; no forced phantom scroll space                                          |
| iOS bounce                                                                    | Optional artwork stretch; native list owns the gesture                                       |
| Android overscroll                                                            | Platform edge behavior, no decorative hero stretch                                           |
| Pull-to-refresh                                                               | Built-in `onRefresh` with ScrollHeaderSurface; app-owned refresh wrappers remain unsupported |
| Core sectioned/sticky-header/search modes                                     | Rejected; this composition owns the pinned geometry                                          |
| Other list plugins, variable data rows, nested vertical scrolling, paged tabs | Unsupported; no silent JS fallback                                                           |

The [native validation and reproduction notes](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/scroll-header.md) describe the recorded correctness checks. Physical-device performance measurements, additional reader/font configurations and other refresh adapters remain outside this correctness update; broader adapter work is tracked in #116.

## Retained Core ScrollView {#retained-scrollview}

**Available since 0.1.0-rc.10.** The additional overload accepts an existing vertical Core `ScrollView`, including subclasses, with `LayoutBase` content. Header, artwork, title, compact toolbar/title and pinned section are retained siblings/descendants as in the composition above. `items()` supplies stable string keys and real row views; rows can have different heights. There is no ListView spacer row or second scroll engine.

The content needs nonnegative numeric `paddingTop` in DIPs. Jolt adds its measured header/section space there and restores the original value on disposal if it still owns the write. Up to 1000 distinct mounted rows are supported; rows must be ordered, nonoverlapping descendants. This is not virtualization.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt'
const headerMotion = scrollHeader(scrollView, {
  header,
  artwork,
  title,
  toolbar,
  toolbarTitle,
  section,
  items: () =>
    tracks.map((track) => ({ key: track.id, target: rowViews.get(track.id)! })),
  async onRefresh(context) {
    const incoming = await loadTracks()
    if (context.cancelled) return
    await context.commit(async () => {
      tracks = incoming
      await nextTick()
    })
  },
})
await headerMotion.preserveAnchor(async () => {
  tracks = [newTrack, ...tracks]
  await nextTick()
})
// headerMotion.scrollToItem(7); headerMotion.dispose()
```

Attach after the views have loaded and completed layout. Await renderer reconciliation inside `preserveAnchor`/`commit`; a removed anchor falls back to the surviving position. Existing refresh cancellation, error/retry, pause, suspension, unload and reduced-motion rules apply. Native scroll observation, pull recognition and frame updates stay in Jolt. The app owns loading/error presentation and must check `cancelled` before writes after any additional await. This sample can share its ScrollView with [retained-row reorder](./reorder#retained-rows).

<Clip name="retained-scroll-ios" caption="iPhone 17 simulator, iOS 26, English Vue demo: actual XCTest scrolling, unequal-height keyed insertion, native handle drag/drop and guarded pull-to-refresh. Original speed; simulator correctness only." />

<Clip name="retained-scroll-android" caption="Android 16 / API 36 emulator, English Vue demo: real OS touches demonstrate collapse, anchored insertion, retained-row reorder and native pull-to-refresh. Debug app with production JavaScript, original speed; no physical-device performance claim." />

## Current emulator acceptance {#current-emulator-acceptance}

The 2026-11-03 candidate repeats interruption, return, rotation, enlarged-text and cleanup checks on iOS Simulator and Android Emulator, as requested by the maintainer. Repeated native interactions also retain process-memory samples. The 30-round scroll run shows allocation and collection rather than monotonic growth; finite samples do not prove absence of leaks. [Raw results and limits](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/acceptance-2026-11-03/README.md). Physical-device acceptance remains unverified for this candidate.

## SwiftUI {#swiftui-refresh}

Give the controller a `JoltHeaderRefresh`. On iOS the distance is the actual overscroll in points. Releasing beyond the threshold starts one async action. Returning before release cancels the pull. On macOS call `start()` from a button. Update `tint` while refreshing or set it to nil to hide the ring. Supply localized start and completion announcements for VoiceOver. Reduced motion shows a static ring. Suspending, unmounting or disposing cancels the task. The Web header uses its existing pull-to-refresh contract.

```swift
let refresh = try JoltHeaderRefresh(threshold: 64, tint: .teal,
    announcements: ("Refreshing trails", "Trails updated")) { await reload() }
let header = try scope.retain(JoltScrollHeaderController(geometry: geometry, refresh: refresh))
```

<Clip name="swiftui-refresh-ios" :autoplay="false" caption="iOS Simulator · touch. Trails refresh, the counter advances, and the controls change and hide the ring. Spoken announcements are not recorded." />

<Clip name="swiftui-refresh-macos" :autoplay="false" caption="macOS · mouse. Trails refresh, the counter advances, and the controls change and hide the ring. Spoken announcements are not recorded." />
