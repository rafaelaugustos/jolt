# Native scrolling on the Web

Available since **0.1.0-rc.24**. Issue [#635](https://github.com/rafaelaugustos/jolt/issues/635), part of the [performance roadmap](https://github.com/rafaelaugustos/jolt/issues/628). Sheets, carousels and swipe-to-dismiss rows can move by the browser's own scrolling, and collapsing headers can follow it. The browser scrolls them on its compositor (Chromium) or scrolling thread (Safari and WebKit), with the platform's inertia, edge limits, wheel, trackpad and keyboard scrolling. Values tied to the position, such as a backdrop fade or a slide's scale, run as scroll-driven animations. JavaScript reads state only when a scroll settles, so a busy main thread does not stop the motion.

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/bottom-sheet'
import { carousel, swipeToDismiss } from '@rafaelaugusto/jolt/web/scroll-snap'

const motion = createWebRuntime(document)
const sheet = bottomSheet(motion, panel, {
  host,
  handle,
  backdrop,
  snap: [160, '75%'],
  execution: 'auto',
})
sheet.execution // 'scroll' in Chromium and Safari, 'gestures' in Firefox
const slides = carousel(motion, track, {
  label: 'Featured albums',
  effect: { scale: [0.86, 1], opacity: [0.6, 1] },
  onChange: (index, cause) => console.log(index, cause),
})
const row = swipeToDismiss(motion, message, {
  direction: 'left',
  onDismiss: () => message.parentElement!.remove(),
})
```

<Clip name="web-native-scrolling-chromium" :width="920" caption="Chromium 156 on macOS, original speed, with touch synthesized through the DevTools protocol. A tap opens the sheet; touch drags and flings expand it, scroll its list, collapse and dismiss it, page the carousel and swipe two rows away. The white dot marks the touch point. Not a phone recording." />

<Clip name="web-native-scrolling-busy-chromium" :width="920" caption="Chromium 156 on macOS, original speed. Both sheets get the same call, then the main thread is blocked for 2 s and the script clock stops. The pointer-gesture sheet waits for the block to end; the native-scrolling sheet moves through it. Synthesized touch flings repeat the comparison on each sheet, with a new block starting 60 ms after each touch begins." />

<Clip name="web-native-scrolling-webkit" :width="920" caption="WebKit 27.2, the engine Safari uses, on macOS at original speed. Playwright wheel, keyboard and mouse input move the sheet, carousel and rows; a short wheel toward the closed stop dips the sheet and returns it to its stop. The last part blocks the main thread for 2 s twice: the native-scrolling sheet keeps moving on WebKit's scrolling thread while the pointer-gesture sheet waits." />

## How it works {#how}

Each surface sits in a scroll container with mandatory [scroll snapping](https://developer.mozilla.org/docs/Web/CSS/CSS_scroll_snap). Jolt adds one hidden, 1 px snap marker per stop and leaves the motion to the browser. The stops and the values that follow the position come from the same [interaction description](./portable-foundations) that native backends use: a drag value with snap and dismiss stops, and bindings mapped from it. Each binding becomes a keyframe effect on a `ScrollTimeline` over a pixel range, so the browser evaluates it while it scrolls.

JavaScript runs when a scroll settles: on `scrollsnapchange` where the browser has it (Chromium), otherwise on `scrollend`. Calls such as `open()`, `expand()`, `goTo()` and `dismiss()` start a smooth `scrollTo`, which the browser also animates off the main thread. Mice and pens do not drag-scroll in browsers, so their drags move the offset from script and release onto the nearest stop with their velocity. Touch, wheels, trackpads and keyboards stay with the browser.

## Bottom sheet {#sheet}

[`bottomSheet()`](./web-platforms#sheet) takes `execution: 'auto' | 'scroll' | 'gestures'`. The default is `'gestures'`, so existing sheets, their gesture relations and their spring keep working. `'auto'` uses native scrolling when the browser has scroll snapping, `scrollend` and scroll-driven animations, and the host contains only the panel and the optional backdrop. In Safari and other WebKit browsers on iPhone and iPad, it also needs a backdrop (see [limits](#limits)). Otherwise it keeps pointer gestures. `sheet.execution` reports the result: under `'auto'`, `'scroll'` in Chromium and Safari and `'gestures'` in Firefox, which has no `ScrollTimeline`. `'scroll'` requires only scroll snapping and `scrollend`; without scroll timelines the backdrop follows from script. `'gestures'` keeps the pointer implementation everywhere.

Set `dragDismiss: 'lowest'` to require a second pull after collapsing from a higher stop. The default is `'any'`. Both executions compare the selected stop with the lowest resolved CSS pixel height at contact start, including ties. A change to `'content'` or the host size can change which stop qualifies next. `dismissible: false` still blocks user dismissal. Escape, backdrop, slider keys and programmatic calls keep their existing behavior.

Native scrolling omits the closed snap target during a protected pull or wheel gesture. Pointer gestures route vertical touch through the declared `scrollView` and restore its touch style on disposal. The policy adds no frame loop. See the [NativeScript examples](./bottom-sheet#drag-dismiss).

<Clip name="sheet-lowest-web" :width="920" caption="Chromium with automated touch input. Native scrolling first, then pointer gestures. A fling starting in the list collapses to 160 CSS pixels. A second pull from the handle closes the sheet." />

The API, snap geometry, change causes, keyboard actions, focus return, safe areas, keyboard coverage and lifecycle are the same in both executions. Both keep a sheet created inside a hidden host, such as a closed `<dialog>`: it measures itself when the host appears and enters with motion if it opens while hidden or as the host appears ([hidden hosts](./web-platforms#sheet)). On native scrolling:

- The host becomes the scroll container while the sheet is open, with hidden scrollbars. A host with a backdrop receives pointer input while the sheet is open, which the backdrop covers anyway, and lets it through while the sheet is closed. A host without one always lets it through, so the page around the panel stays usable; the panel still receives it. The panel is positioned below the host and takes the height of the largest stop, so content bounded by it, such as a body with `overflow: auto`, scrolls inside the sheet. A `'content'` stop still measures the content at its own height; content held to the panel's height cannot report that it grew, so call `sheet.remeasure()` after such a change. Disposal restores every style and attribute.
- The browser's snap and smooth-scroll curves settle the sheet. `spring` is not used.
- `onChange(point, 'drag')` reports scrolling input when the scroll settles, not while the finger moves.
- A `scrollView` inside the panel scrolls first. Once it reaches its edge, the next gesture moves the sheet, because browsers keep one scroller per gesture. Pointer gestures hand the rest of the same contact to the sheet.
- Wheels and trackpads over the panel move the sheet. A wheel settles on the stop nearest to where it took the sheet, like a release without velocity, so a short turn toward the closed stop returns to the open stop. WebKit snaps a wheel to the next stop in its direction; Jolt redirects that snap as it begins, and the sheet can dip a few pixels first.
- Input right after a call cancels it only if it moves the sheet. An opening sheet stays closed until its smooth scroll starts, even when the browser scrolls to reveal an element that just received focus, such as the first focusable element after `showModal()`, so it always enters with motion. A sheet with `dismissible: false` that comes to rest closed while it opens goes back to the stop it was opening to.
- A resize or a content change remeasures the sheet. It keeps its stop, a call in flight goes to the stop's new position, and a mouse drag continues from there; its release velocity counts only the movement after the change.
- While the host has no box, such as a closed `<dialog>` or a `display: none` tab, it cannot scroll, so calls take effect at once, as with pointer gestures: `onDismiss` runs without waiting for the host, an open sheet keeps its stop and `visibleHeight`, and a sheet opened while hidden enters with motion once the host appears. Browsers restore or re-snap a scroll container's offset when it appears; the sheet writes its own offset before that first frame, so an entrance starts at the closed position and a sheet dismissed while hidden stays closed, without an `onChange`. The published 0.1.0-rc.27 package can paint the open stop for one frame before such an entrance, and can bring back a sheet dismissed while its host was hidden ([#661](https://github.com/rafaelaugustos/jolt/issues/661)).
- `gestureRelations()` needs recognizers: relating a sheet on native scrolling throws and names `execution: 'gestures'`.
- Under reduced motion, calls and keys jump to the stop and the backdrop still follows. User scrolling keeps the browser's own snapping.

<Clip name="web-native-scrolling-hidden-host-chromium" :width="920" caption="Chromium 156 on macOS, Playwright mouse clicks. Left: the 0.1.0-rc.27 source; right: this release. A native-scrolling sheet in a dialog: the first open, a dismissal followed by reopening the closed dialog in the same task, then close, dismiss and reopen. Before, the first frame shows the open stop, the dismissal reports a drag to the open stop and back, and the last sheet comes back open. The end repeats the first open at 1/8 speed; the rest plays at original speed." />

## Smallest sheet {#entries}

`@rafaelaugusto/jolt/web/bottom-sheet` ships both executions, because `'auto'` chooses one when the sheet is created. A sheet that always uses one execution can import `bottomSheet` from an entry that carries only that one. The function, its options and its controller are the same; `execution` can be left out or set to the entry's own value, and any other value throws a `TypeError` that names `./web/bottom-sheet`.

| Entry                                   | `execution`                                  | Page with `createWebRuntime()` and one sheet |
| --------------------------------------- | -------------------------------------------- | -------------------------------------------: |
| `@rafaelaugusto/jolt/web/bottom-sheet`  | `'gestures'` (default), `'scroll'`, `'auto'` |                                 60.8 KB gzip |
| `@rafaelaugusto/jolt/web/gesture-sheet` | `'gestures'` (default)                       |                                 52.8 KB gzip |
| `@rafaelaugusto/jolt/web/scroll-sheet`  | `'scroll'` (default)                         |                                 22.3 KB gzip |

```ts
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/scroll-sheet'

const sheet = bottomSheet(createWebRuntime(document), panel, {
  host,
  handle,
  backdrop,
  snap: [160, '75%'],
})
sheet.execution // 'scroll'
```

- `./web/scroll-sheet` doesn't load the Web engine or the pointer recognizers. Its sheet runs on the core that `createWebRuntime()` returns, like `carousel()` and `swipeToDismiss()`; the same page with a carousel instead of the sheet is 17.8 KB. Once another feature has loaded the engine, a new sheet runs on the engine, as one from `./web/bottom-sheet` does. Either way `release(panel)`, its scope, removing the panel or the host, and `dispose()` of the runtime end it. Like a carousel, a sheet on the core doesn't appear in `diagnostics()`. Like `execution: 'scroll'`, it needs scroll snapping and `scrollend` and throws without them; `'auto'` from `./web/bottom-sheet` falls back to gestures instead. Without scroll timelines, as in Firefox, the backdrop follows from script.
- `./web/gesture-sheet` leaves out the native-scrolling sheet, the scroll-snap helpers and the scroll plan. Gesture relations and `spring` work as they do with `./web/bottom-sheet`.
- `'auto'` stays in `./web/bottom-sheet`. It chooses while `bottomSheet()` runs, and the controller it returns opens, reports `execution` and takes gesture relations straight away, so the execution it didn't choose can't be fetched later without making the call asynchronous.
- Nothing moved. Imports of `./web/bottom-sheet` keep their behaviour and options; to ship one execution, change only the import. The published 0.1.0-rc.27 package has only `./web/bottom-sheet` ([#681](https://github.com/rafaelaugustos/jolt/issues/681)).

## Carousel {#carousel}

`carousel(motion, scroller, options)` turns a horizontal container into a snapping carousel. Its element children are the slides unless `items` names them. Give the container leading and trailing space, such as a margin on the first and last slide, so the edge slides can reach their alignment.

| Option     | Default    | Meaning                                                                                       |
| ---------- | ---------- | --------------------------------------------------------------------------------------------- |
| `align`    | `'center'` | Where a resting slide sits: `'start'`, `'center'` or `'end'`.                                 |
| `stop`     | `'normal'` | `'always'` stops a fling at the next slide.                                                   |
| `effect`   | none       | Per property, `[away, rest]` or `[start, rest, end]` values by distance from the rest offset. |
| `label`    | none       | Accessible name of the carousel.                                                              |
| `keyboard` | `true`     | Arrow keys follow the reading direction; Home and End go to the first and last slide.         |
| `onChange` | none       | `(index, cause)`, with `cause` `'drag'`, `'accessibility'` or `'program'`.                    |

`effect` accepts `opacity`, `x`, `y`, `scale`, `scaleX`, `scaleY`, `rotate`, `rotateX` and `rotateY`; values between neighbouring slides interpolate. The controller exposes `index`, `count`, `execution`, `goTo(index, { behavior })`, `next()`, `previous()`, `remeasure()`, `pause()`, `play()`, `cancel()` and `dispose()`. `execution` is `'scroll-timeline'`, or `'scheduler'` where effects follow from script.

The container gets `aria-roledescription="carousel"`, the optional label and a tab stop. Slides stay in the document and in reading order; the application owns their labels, such as "2 of 7". Right-to-left containers scroll and page in their own direction. Under reduced motion, calls jump and spatial effects stop; opacity effects remain.

## Swipe to dismiss {#swipe}

`swipeToDismiss(motion, row, options)` lets a row leave sideways. Its parent becomes the scroller and must contain only the row. The row keeps its own text direction.

`direction` is `'left'`, `'right'` or `'both'` (default). `fade` (default `true`) fades the row with its distance. `onDismiss(direction)` runs once the row has settled outside; remove the row there, or call `reset()` to bring it back. The controller also exposes `dismissed`, `dismiss(direction?)`, `remeasure()`, `execution`, `pause()`, `play()`, `cancel()` and `dispose()`. Swiping should not be the only way to remove an item: give the row a visible action that calls `dismiss()`.

## Collapsing headers {#headers}

In releases after 0.1.0-rc.27, [`scrollHeader`](./web-gestures#header) plays its collapse from the list's scroll position. The cover's translation, the artwork's parallax and the fades of the large and compact titles become keyframe effects on a `ScrollTimeline` over the collapse range. They keep following the list while the main thread is busy, and no script runs per frame while the list scrolls.

```ts
import { scrollHeader } from '@rafaelaugusto/jolt/web/scroll'

const header = scrollHeader(motion, list, {
  header: cover,
  artwork,
  title,
  toolbarTitle,
  section,
  minimum: 64,
  items: () => rows.map((row) => ({ key: row.id, target: row.element })),
  onRefresh: reload,
})
header.execution // 'scroll-timeline' in Chromium and Safari, 'scheduler' in Firefox
```

`execution` takes `'auto'`, the default, or `'scheduler'`. `'auto'` uses a scroll timeline where the browser has one. `'scheduler'` keeps the per-frame implementation, which reads the offset on every scroll and writes the values from script. `header.execution` reports which one runs. Options, geometry, `state`, anchors, refresh, title handoff and lifecycle are the same in both. On a scroll timeline:

- The compact title takes over at the same offset. An `IntersectionObserver` reports when the large title reaches the handoff point, so the title visibility and focus handoff need no script while the list scrolls.
- Pull-to-refresh still runs from script, because a scroll timeline stops at the top edge. Jolt binds the pull to the header only while it is away from rest. Touch scrolling stays with the browser: the list keeps `touch-action: auto`, and a touch that starts with the list at its top and moves down pulls. Mice and pens pull with the gesture recognizer, as before.
- With `onRefresh`, the header sets `overscroll-behavior-y: none` on the list, so the page and the browser's own pull-to-refresh do not take the pull. Wheels and touches at the list's edges then stop at the list instead of scrolling the page. Without `onRefresh`, scroll chaining is unchanged. Disposal restores the style.
- `pause()` holds the header where it is while the list keeps scrolling, and `play()` returns it to the scroll position.
- Under reduced motion the parallax stops, while the collapse and fades still follow the list, as before.
- `preserveAnchor()`, `scrollToItem()` and `scrollToTop()` run once from script, as before, and the browser does the scrolling.

<Clip name="web-native-scrolling-header-chromium" :width="920" caption="Chromium 156 on macOS, original speed, with touch synthesized through the DevTools protocol. Touch scrolls collapse and expand the header, a pull at the top refreshes, and calls scroll to a row and back to the top. Then two headers scroll toward their next rows and the main thread is blocked for 2 s: the per-frame header waits for the block to end, and the scroll-timeline header follows its list through it. Not a phone recording." />

<Clip name="web-native-scrolling-header-webkit" :width="920" caption="WebKit 27.2, the engine Safari uses, on macOS at original speed. Wheel and keyboard scrolling collapse and expand the header, a mouse pull refreshes, and the same 2 s block follows: the scroll-timeline header keeps up with its list on WebKit's scrolling thread." />

## Under a busy main thread {#measurements}

The [frame-timing benchmark](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-14-native-scrolling.md) starts a move, then holds the main thread for 2 s, and reads the painted frames from the browser's screencast. Three runs per row on an Apple M4 Max with headless Chromium 156 and WebKit 27.2, and with real touch in Chrome 133 on an Android 16 emulator and Safari on an iOS 27.0 simulator. The share is the part of the whole move that happened during the block. The control is the current implementation: pointer gestures for the sheet and carousel, and the per-frame header (`execution: 'scheduler'`) for the header.

| Move                              | Control | Native scrolling | Motion 15.0.2 | GSAP 3.15.1 |
| --------------------------------- | ------: | ---------------: | ------------: | ----------: |
| Sheet call, Chromium              |      0% |             100% |        97–98% |          0% |
| Sheet call, WebKit                |    0–2% |          98–100% |          100% |       0–18% |
| Carousel call, Chromium           |     99% |             100% |        97–98% |          0% |
| Carousel call, WebKit             |    100% |          98–100% |          100% |       0–19% |
| Header call, Chromium             |      0% |             100% |          100% |          0% |
| Header call, WebKit               |      0% |             100% |       94–100% |          0% |
| Sheet touch fling, Chromium       |   6–12% |           80–84% |            6% |          6% |
| Carousel touch fling, Chromium    |      4% |           89–90% |            4% |        4–6% |
| Header touch fling, Chromium      |  37–63% |           54–56% |        35–57% |         37% |
| Sheet touch, Chrome on Android    |   0–10% |           15–51% |            0% |          0% |
| Carousel touch, Chrome on Android |      0% |           41–64% |            0% |       0–17% |
| Sheet touch, Safari on iOS        |      0% |            0–66% |            0% |          0% |
| Carousel touch, Safari on iOS     |      0% |            1–69% |            0% |          0% |

Every native-scrolling and scroll-timeline run in Chromium and WebKit had reached its stop before the block ended; the rest of a touch fling's travel happened before the block started. In the header touch fling, the per-frame header and GSAP moved in the block's first two frames and then stood still for about 1,975 ms while the list kept scrolling; the scroll-timeline header and Motion reached the collapsed header inside the block. The pointer-gesture carousel's call uses `animate()`, which the browser also runs off the main thread, and so do Motion's calls. Drags with pointer events wait for the main thread in every library, on the phones too. The machine was heavily loaded (load averages of 700–1,010), which makes the phone rows noisy; a share of 0% there with the move resting after the block means the move waited for it. The benchmark page lists the method, the wheel and Firefox rows, the phone runs and the limits.

## Touch on phones {#touch}

Playwright cannot drive a phone browser, so `benchmarks/native-scrolling/devices.py check` drives the test fixture with the operating system's own touch input: XCUITest drags and taps in Safari on an iOS simulator, and `adb` input in Chrome on an Android emulator. Each step checks the state its gesture leaves:

- Sheet: a tap opens it; a drag on its list scrolls the list and keeps the stop, then scrolls it back to the top; a drag on the handle expands the sheet; a fling down from the list's top moves the sheet down; a tap on the backdrop dismisses it. A sheet without a backdrop runs on pointer gestures in Safari and on native scrolling in Chrome, and a fling on its handle dismisses it.
- Carousel: a slow swipe past half a slide moves one slide, a fling moves further, a slow swipe back returns one slide, a shorter one returns to its slide, and a vertical drag leaves it in place.
- Swipe to dismiss: rows at rest are fully opaque; flings left and right dismiss rows; a short slow swipe and a vertical drag leave a row in place.
- Header: a slow drag moves the cover with the list, a touch fling collapses it on its scroll timeline, flings down return it to the top without a refresh, a short pull at the top does nothing and a longer one refreshes once.

| Browser                                        | Checks passed |
| ---------------------------------------------- | ------------: |
| Safari on an iOS 27.0 simulator, iPhone 17 Pro |       27 / 27 |
| Chrome 133 on an Android 16 emulator, Pixel 7  |       27 / 27 |

<Clip name="web-native-scrolling-touch-ios" caption="Safari on an iPhone 17 Pro simulator, iOS 27.0, original speed, one take with XCUITest touch. A tap opens the sheet; drags expand it, scroll its list and pull it down, and a tap on the backdrop dismisses it. Both sheets then get the same call and the main thread is blocked for 2 s: the native-scrolling sheet moves through the block. A carousel pages, two rows are swiped away, the header collapses, returns and refreshes, and two headers scroll through a block. Simulator recording, not a physical iPhone." />

<Clip name="web-native-scrolling-touch-android" caption="Chrome 133 on a Pixel 7 emulator, Android 16, original speed, with adb touch input and the touch indicator on. The same scenes, each recorded from the emulator host as its own take and joined in order. Emulator recording, not a physical phone." />

The first Safari run found that a drag on a sheet's handle scrolled the page instead of the sheet. A sheet with a backdrop now gives its host pointer input while it is open, and `'auto'` keeps pointer gestures for a sheet without a backdrop there ([limits](#limits)). The first Chrome recording showed invisible swipe rows, which the checks had passed: Chrome 133 on Android read a scroll timeline's pixel range in device pixels, which also collapsed the header too early. Jolt now writes those ranges with `calc()`, which Chrome reads in CSS pixels, and the checks cover row opacity and the cover's position during a slow drag. These are a simulator and an emulator on a shared Mac, not physical phones; the emulator image ships Chrome 133.

## Limits {#limits}

- The browser chooses the snap and smooth-scroll curves; they differ between engines and from native springs. Jolt does not promise identical pixels.
- WebKit on Linux (WebKitGTK and WPE, the engine Playwright's Linux WebKit uses) doesn't scroll the host of a sheet without a backdrop from a wheel over the panel, because that host keeps `pointer-events: none`. Touch, keyboard and calls still move it, and Safari on macOS and iOS scrolls it. A sheet with a backdrop gives its host pointer input while it is open, so wheels scroll it there too. Use `'gestures'` for a sheet without a backdrop if a Linux WebKit browser matters to you.
- Firefox 157 has no `ScrollTimeline`. Sheets keep pointer gestures under `'auto'`, carousel and swipe effects follow from script while Firefox still scrolls on its own thread, and a collapsing header follows its list from script every frame.
- Safari and the other WebKit browsers on iPhone and iPad start no touch scroll in a scroller with `pointer-events: none`, even from a child that takes pointer input. A sheet with a backdrop gives its host pointer input while it is open, so its panel scrolls the sheet there. A sheet without a backdrop keeps pointer gestures under `'auto'` in those browsers. With `'scroll'` and no backdrop, its panel does not move it by touch there, while a `scrollView` inside it still scrolls and hands off at its edge.
- Only Chromium has `scrollsnapchange`; other browsers report on `scrollend`.
- Browsers re-snap after layout changes. Jolt starts a call's smooth scroll a frame after its own geometry changes, and an opening sheet's two frames after the call, once the browser has revealed an element that just received focus. It resumes a scroll that stops short and hands the position back on pointer, wheel or key input that moves the scroller.
- WebKit decides a wheel's snap on its scrolling thread. Jolt redirects it from the main thread, so a long task delays the correction. The sheet closes only when the wheel itself went past the halfway point to the closed stop.
- Mouse and pen drags run on the main thread, and so does a collapsing header's pull-to-refresh. The header's collapse, parallax and fades do not.
