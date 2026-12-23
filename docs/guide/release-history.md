# Release history

## 0.1.3 — Motion recording and directed scenes {#v0-1-3}

23 December 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.3)

[`createRecorder()`](./motion-recording) turns a motion you perform once into an editable document that `animate()` and `createScene()` replay. On the Web, `recordElements()` reads the elements for you.

[`stageScene()`](./directed-scenes) directs a sampled scene with secondary motion, spatial rules, a camera and values driven by audio. It is all data, and every instant stays reproducible.

The SwiftUI Beta has both from the same JSON: `JoltRecorder` with `.joltRecord`, and `JoltSceneStaging` with `JoltScene.staged(_:)`.

Existing APIs do not change, and apps that do not import the new entries keep their bundle size.

## 0.1.2 — Sampled scenes {#v0-1-2}

23 December 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.2)

`createScene()` in [`@rafaelaugusto/jolt/scene`](./sampled-scenes) returns every node of a motion document at any instant, without a view, clock or animation frame. Use it for video export, editor playheads, thumbnails, reverse playback or a server render. It runs on Web, NativeScript, Node and workers.

The SwiftUI Beta reads the same document with `JoltScene` and draws a frame with `.joltFrame(_:)`, also inside `ImageRenderer`.

Existing APIs do not change, and apps that do not import the new entry keep their bundle size.

## 0.1.1 — More SwiftUI motion {#v0-1-1}

22 December 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.1)

The npm packages have no API changes. The [SwiftUI Beta](./swiftui-dynamics) gains drag releases that follow the finger's speed, gravity, delays, `popOut` and nine attention presets, circle physics, pinch and rotation in interaction graphs, horizontal and grid reorder, and a clock that requests up to 120 Hz.

Drags follow the finger in right-to-left layouts, and a release after a rest no longer throws the view. `JoltDragModel` and `JoltReorderModel` no longer crash the Xcode 16.4 compiler in a property initializer.

When you update the Swift package, check two things. `.snap` now uses the release speed, so a flick can pass the nearest stop. An exhaustive switch over `JoltTransition.Kind` needs the `gravity` and `segments` cases.

## 0.1.0 — First stable release {#stable-010}

17 December 2026 · [GitHub](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0)

Jolt 0.1.0 starts the stable line for Web and NativeScript. Patches within 0.1.x preserve public APIs and document deprecations. Breaking changes require a new minor version and a migration guide. SwiftUI, NitroUI and entries marked Beta keep their own maturity levels.

All [sheet entries](./web-native-scrolling#entries) can run on the Web core. A group of animations shares matching curves. Removing a target releases its playback, geometry leases and bindings. The [compiler](./compile) reuses static plans, handles immediate haptic requests alongside eligible animations and can report dynamic calls. Use [inspect](./web-interactions#inspect) for a one-time count.

Compared with RC.30, the npm archive shrank from 2,475,497 to 1,529,007 bytes. The automatic sheet entry went from 57,197 to 32,852 bytes gzip. A single dynamic animation grew by 643 bytes gzip with the new cleanup logic. [Measurements](https://github.com/rafaelaugustos/jolt/blob/v0.1.0/benchmarks/results/2026-12-17-stability.md)

Keep the RC.30 imports. Pin the matching npm packages, rebuild native apps and use the matching Swift package. The npm archive omits source maps and the Web and compiler TypeScript sources. Public declarations and NativeScript sources remain. For source debugging, check out the corresponding tag and build with source maps enabled.

[Installation](./install) · [Platform limits](./not-there-yet#current-limits) · [Web performance lab](./performance-lab)

## 0.1.0-rc.30 — Smaller Web interactions and two-stage sheet dismissal {#rc-30}

The Web core runs [pan, pinch and optional wheel zoom](./web-gestures#contacts) and [standalone haptic requests](./web-parity#haptics). Vite and webpack can [pack static interaction graphs](./compile#compiled-graphs). Dynamic graphs keep the runtime builder.

Set [`dragDismiss: 'lowest'`](./bottom-sheet#drag-dismiss) on Web or NativeScript to require a fresh drag from the lowest measured stop before a sheet can close by dragging. The default stays `'any'`. Rebuild native apps to pick up the [Android loader changes](./loaders#busy-thread). The busy-thread test used an emulator.

## 0.1.0-rc.29 — One-axis swipes on the Web core {#rc-29}

Bind a shared value to a card and its actions. `dragValue` tracks the pointer on one axis and springs to a snap point on release. A running gesture continues if another feature loads the engine. Use `drag` for two axes or decay.

[Web gestures](./web-gestures#drag) · [Playground](./web-playground)

## 0.1.0-rc.28 — Controlled graphs and smaller Web bundles {#rc-28}

Control spring targets from the app and receive release and settle events. Press, values and scroll-linked playback use the Web core. Vite and webpack compile more framework bindings, sequences and scroll timelines. On iOS, drags now count the distance from touch-down. Web interaction graphs now measure short pans from the initial contact so that release velocity keeps the direction of the gesture.

[Interaction graphs](./interaction-graphs) · [Compiled motion](./compile) · [Web scrolling](./web-native-scrolling)

## 0.1.0-rc.27 — Sheets in WebKit {#rc-27}

A sheet on native scrolling stays stable in WebKit: content that shrinks no longer raises a ResizeObserver loop error, a quick release right after a window resize no longer reads as a fling that dismisses the sheet, and a row revealed as the sheet opens stays in view. In WebKit, a press on an interaction graph's pan surface no longer starts a native drag after an earlier drag left a text selection. Found by Mavis UI's browser tests in WebKit.

[Native scrolling](./web-native-scrolling#sheet)

## 0.1.0-rc.26 — Sheet release after a resize {#rc-26}

A sheet on native scrolling measures itself before a mouse drag releases, so a window resize just before the release no longer leaves it almost closed. Found by Mavis UI's full-screen sheet test on Linux Chromium; 0.1.0-rc.24 and 0.1.0-rc.25 behave the same way.

[Native scrolling](./web-native-scrolling#sheet)

## 0.1.0-rc.25 — Sheet fixes {#rc-25}

Fixes two Web sheet problems in 0.1.0-rc.24. A sheet on native scrolling gives its panel the height of its largest stop again, so content bounded by the panel with `max-height: 100%` scrolls inside it; when that content grows, call `remeasure()` to grow a `'content'` stop. A sheet with pointer gestures created in a hidden host, such as a closed `<dialog>`, stays through document changes and enters with motion when the host appears.

[Native scrolling](./web-native-scrolling#sheet) · [Web sheets](./web-platforms)

## 0.1.0-rc.24 — Compiled motion and native scrolling {#rc-24}

Static motion can be compiled while the app builds. The Vite and webpack plugins turn `v-motion` directives into CSS and static `animate()` calls into a 2.5 KB executor, so a landing page plays its entrances before its JavaScript arrives; on NativeScript, static presets ship as curve tables and nothing is sampled at startup. Web feature code is now split per capability, so a page bundles only what it calls: the Jolt chunk on a guide page went from 83.6 to 50.7 KB gzip.

Web sheets, carousels and swipe-to-dismiss rows can move on the browser's own scrolling, and keep moving through a blocked main thread in Chromium and Safari. Interaction graphs describe drags, presses, sheets and swipes as data and run them on iOS, Android and the Web without JavaScript per frame. Drags can follow the platform's touch prediction, and NativeScript animations can ask for the frame rate their motion needs; both are opt-in.

Everything new is opt-in: sheets keep pointer gestures unless they pass `execution: 'auto'`. The busy-thread and lag measurements come from Chromium, WebKit, an Android emulator and an iOS simulator; touch prediction and frame rates haven't been measured on a physical Android phone yet.

[Compiled motion](./compile) · [Native scrolling](./web-native-scrolling) · [Interaction graphs](./interaction-graphs) · [Touch prediction](./drag#prediction) · [Frame rate](./configure#frame-rate)

## 0.1.0-rc.23 — Smaller runtimes {#rc-23}

One Web `animate()` call bundles to 9.8 KB gzip instead of 134 KB, and one native call to 18.5 KB on iOS and 17.2 KB on Android instead of 38.9 KB. `createWebRuntime()` now plays motion on a small core through the browser's animation engine, and every other capability is a function in its own entry. The first entry a page uses brings in the full engine, and elements already moving carry on from where they are. On NativeScript, each build keeps only its platform's driver.

A 200-row stagger starts in 40 ms on an iPhone 17 Pro and 44 ms on a POCO M3 Pro, down from 77 and 113 ms in RC.22. Rows that share a trajectory share one sampled curve and one native curve object. Package size and the work handed to native code are checked in CI.

This release breaks code that calls feature methods on the Web runtime, `runtime.sequence()` or `runtime.timeline()`, or that uses layers, motion paths, the `haptic` option or decorations on NativeScript without `fullEngine()`. The phone timings were measured on physical devices. Everything else ran in CI on simulators, emulators and Chromium, Firefox and WebKit.

[Web core and full engine](./web-runtime#full-engine) · [Upgrading the Web runtime](./web-runtime#upgrading) · [Native core and full engine](./install#full-engine)

## 0.1.0-rc.22 — SwiftUI screens and windowed lists {#rc-22}

SwiftUI gains endless playback, per-track time scaling, haptics, device tilt and a keyboard-following composer on iOS. Scroll headers can refresh, and a shared list row can open a detail and return to its source. Photo zoom, rounded hit regions, Metal image effects, MapKit camera flights and SceneKit properties run on iOS and macOS.

A single drag can move the first of 1,000 rows to the last position in a SwiftUI lazy list or a windowed browser list. Web gradients can rotate indefinitely. Departing Web rows preserve static controls, inline SVG and generated text. AppKit and Windows XAML hold endless playback while the animated view is detached.

The maintainer verified device tilt on a physical iPhone and pinch, rotation and photo zoom on a Mac trackpad. The phone and Mac photo checks were accepted without recording. The guides label simulator replay, physical trackpad and browser footage separately.

[SwiftUI photo zoom](./photo-zoom#swiftui-photo) · [Windowed Web reorder](./reorder#web-virtual-reorder) · [Desktop playback](./native-properties#desktop-detachment)

## 0.1.0-rc.21 — Desktop regions and AppKit motion {#rc-21}

AppKit and Windows can stagger keyed controls, animate layout changes and link motion to scrolling or the pointer. Both entries support endless repeats.

On macOS, spring followers and interruptible presence work alongside press, hover, trackpad gestures and accessible reordering. AppKit also gains seekable timelines, shared elements, in-window sheets and navigation, text and image effects, Force Touch feedback, and MapKit and SceneKit properties. A hidden window holds its animations and preserves manual pauses when it returns.

[Desktop regions](./native-properties#desktop-regions) · [AppKit recordings](./native-properties#appkit-values-presence) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.21)

## 0.1.0-rc.20 — Sheet change causes, refusing back, Web viewport arrival order and desktop instant poses {#rc-20}

RC.20 tells the bottom sheet callbacks why the sheet moved. `onChange(point, cause)` and `onDismiss(cause)` receive `'drag'`, `'backdrop'`, `'back'`, `'accessibility'` or `'program'` on NativeScript and the Web, and the SwiftUI `JoltSheetModel` reports the same cases through `JoltSheetCause`. On Android, `onBack` can return `false` to keep the sheet open, and a refused predictive back springs the panel back to its snap. The Web `viewportEnter()` now staggers only the targets that arrive together, as NativeScript does, so a card that scrolls in alone no longer waits for its place in the list. On the AppKit and Windows owners, an animation that follows a change without playback (`reducedMotion: true` or a `duration` of 0) in the same turn starts from the placed value. AppKit used to read the start from the presentation layer, which keeps the old value until Core Animation commits the transaction; the Windows workflow runs the same pair.

[Change causes](./bottom-sheet#change-cause) · [Web sheet](./web-platforms#sheet) · [SwiftUI sheet](./swiftui-geometry#in-app-snap-panels) · [Viewport entrances](./lists#viewport-enter) · [Web viewport](./web-lifecycle#viewport) · [Desktop instant poses](./native-properties#desktop-springs) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.20)

## 0.1.0-rc.19 — Android reveal, sheet back preview, endless Web repeats and desktop springs {#rc-19}

RC.19 closes twelve gaps found by reading every guide against the source. Android runs `reveal()` and `conceal()`, and a bottom sheet follows the Android back gesture before it commits. The NativeScript entry gains a callable `haptic()`, `viewportEnter` for views inside a `ScrollView`, pausable effect handles and the controller methods the Web already had. The Web `animate()` accepts `repeat: Infinity`, and the AppKit and Windows owners play springs, grouped properties and delays. Shimmer and loaders draw on Android, and the desktop owners scale and rotate around the centre or a chosen `origin`. The pull-to-refresh ring can be recoloured or replaced, the built-in accessibility text of the Web sheet and of the SwiftUI components can be translated, and the docs build checks the entries and versions the guides name. The Web runtime and its Vue adapter are no longer marked experimental; the React DOM, Angular, Svelte and Solid adapters and the inspection and replay tools remain Beta.

[Reveal on Android](./reveal#android) · [Sheet back preview](./bottom-sheet#android-predictive-back) · [Refresh indicator](./scroll-header#refresh-indicator) · [Viewport entrances](./lists#viewport-enter) · [Endless repeats](./web-runtime#endless-repeats) · [Desktop springs](./native-properties#desktop-springs) · [Android shimmer](./shimmer) · [Android loaders](./loaders) · [Desktop pivot](./native-properties#desktop-origin) · [Accessibility text](./accessibility-text) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.19)

## 0.1.0-rc.18.4 — Grab a moving card at its displayed position {#rc-18-4}

RC.18.4 fixes a WebKit jump when a pointer grabs a card while Jolt is animating its column. For translation-only layout motion in the same Web runtime, the drag starts at the position displayed at pointer-down. In the Mavis Kanban catalog, the card stays under the stationary pointer through the next frame and then drops into the selected column.

[WebKit Kanban demonstration](./interaction-depth#moving-column-drag) · [Mavis acceptance](https://github.com/rafaelaugustos/jolt/tree/v0.1.0-rc.18.4/benchmarks/mavis-consumer) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.4)

## 0.1.0-rc.18.3 — Catch a sheet and drag from a moving column {#rc-18-3}

A Web bottom sheet resumes its selected snap when a stationary contact lifts, including after a child handles a double tap. A drag that starts in a column moving under a translation-only Jolt layout animation follows the pointer from its displayed position. Other columns keep moving and drop targets use their live bounds. The release workflow tests the exact npm archives against a pinned Mavis catalog in Chromium, Firefox, WebKit, iOS Simulator and Android Emulator before publishing them.

[Bottom sheet](./web-platforms#sheet) · [Drag from a moving column](./interaction-depth#moving-column-drag) · [Mavis acceptance](https://github.com/rafaelaugustos/jolt/tree/v0.1.0-rc.18.3/benchmarks/mavis-consumer) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.3)

## 0.1.0-rc.18.2 — Drawing, layout, drag and replay continuity {#rc-18-2}

RC.18.2 combines retained drawings through KeepAlive with layout, gesture and sensor replay fixes. Web `drawBatch` supports `unload: 'pause'`; native reload preserves pause and redraws Android painters. `size: false` layout keeps top/inline-start edges in LTR and RTL. Block-preempted Web drags return to rest immediately, and `dragFromPress` lets pressable carousel cards swipe without a click. Native `replaySensor` gains the Web handle, including manual clocks, per-replay stop and retained sample provenance.

[Drawing retention](./portable-foundations#drawing-retention) · [Layout edges](./layout#leading-edge-resizing) · [Pressable drag surfaces](./motion-contracts#pressable-drag-surfaces) · [Replay controls](./device-sensors#portable-replay-controls) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.2)

## 0.1.0-rc.18.1 — Web photo viewer disposal {#rc-18-1}

RC.18.1 fixes synchronous disposal of Web `zoomable` from `onSettled`, including instant reset and reduced-motion settling with backdrop/chrome bindings. Viewers can close directly in the callback and reopen with a fresh controller.

[Browser demonstration](./web-gestures#zoom) · [#537](https://github.com/rafaelaugustos/jolt/issues/537) · [Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.18.1)

## 0.1.0-rc.18 — Desktop motion, collection transfers and mobile fixes {#rc-18}

RC.18 adds finite AppKit and Windows motion, measured collection layouts, controlled transfers and destination edge scrolling. The iPad bottom editor now follows a docked keyboard and returns to rest while the keyboard floats. Android scroll headers retain the visible card after a same-turn programmatic scroll.

[AppKit / Windows](./native-properties) · [CollectionView / SwiftUI](./collections-scroll) · [#533](https://github.com/rafaelaugustos/jolt/issues/533) · [#534](https://github.com/rafaelaugustos/jolt/issues/534)

## 0.1.0-rc.17: Native reader focus and framework installation {#rc-17}

RC.17 publishes [keyed native list focus corrections](./values-scroll-lists#native-reader-acceptance) from [PR #518](https://github.com/rafaelaugustos/jolt/pull/518) and [imperative installation with Solid 2 and Svelte Native 4](./install#framework-versions) from [PR #520](https://github.com/rafaelaugustos/jolt/pull/520). Install matching `0.1.0-rc.17` core/native npm packages and rebuild NativeScript apps; Swift Package Manager uses `v0.1.0-rc.17` of [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift). Solid bindings remain on Solid 1; Web and SwiftUI remain experimental.

Actual VoiceOver and TalkBack traversal covers exits and keyed Core ListView/CollectionView updates, interruption, outside focus, reduced motion and disposal. The maintainer approved emulator acceptance for #385, #415 and #494; physical sensor accuracy, frame pacing and device performance remain unverified. Physical pointer acceptance (#492) remains separate. [Evidence and limits](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

<Clip name="collection-focus-voiceover-ios" caption="iOS 27 simulator: actual VoiceOver interaction retains keyed CollectionView focus through recycled updates, interruption and cleanup. Silent recording; speech assertions are in the report. No physical-device performance claim." />

<Clip name="list-focus-talkback-android" caption="Android API 36 emulator: actual TalkBack interaction covers keyed Core ListView focus, interrupted updates, outside focus and disposal. Silent recording; navigation evidence is in the report." />

## 0.1.0-rc.16: Gesture continuity, collections and scroll {#rc-16}

RC.16 combines [gesture coordination, velocity continuity and SwiftUI motion additions](./motion-contracts) with [CollectionView changes/reorder, horizontal/RTL reorder and continuous scroll handoff](./collections-scroll), from [PR #509](https://github.com/rafaelaugustos/jolt/pull/509) and [PR #514](https://github.com/rafaelaugustos/jolt/pull/514). Install matching `0.1.0-rc.16` core/native npm packages and rebuild NativeScript apps; use `v0.1.0-rc.16` of [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) for Swift Package Manager. The new capabilities, Web and SwiftUI remain experimental.

Physical Android allocation/frame-time measurements (#494), physical pointer acceptance (#492) and full native VoiceOver/TalkBack traversal/focus (#498/#499) remain open. RC.16 completes the documented #495 horizontal/RTL/bounce/CollectionView matrix and producer-only timing; those measurements exclude later graph evaluation/rendering. CollectionView changes/reorder support one vertical span. Sections, grids and cross-list moves remain outside the adapters; Web virtualization stays application-owned. Simulator/emulator evidence does not establish physical-device performance or lower application CPU/PSS.

<Clip name="collection-motion-ios" caption="NativeScript on the iOS simulator: keyed CollectionView changes, anchor preservation and reorder through recycled rows. Original-speed interaction; no physical-device performance claim." />

<Clip name="horizontal-reorder-web" caption="Chromium on macOS: horizontal RTL reorder, edge scrolling and cancellation after the realized rows change. Browser virtualization remains application-owned." />

## 0.1.0-rc.15: Combined values, scroll and keyed lists {#rc-15}

RC.15 adds [combined motion values, native scroll bindings, layout exits, keyed list updates and SwiftUI scroll headers](./values-scroll-lists), from [PR #506](https://github.com/rafaelaugustos/jolt/pull/506). The documentation groups its 109 links into 16 topics. Install matching npm core/native packages and rebuild NativeScript apps; use `v0.1.0-rc.15` of [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) for Swift Package Manager. The new capabilities, Web and SwiftUI remain experimental.

Validation remains open: physical Android allocation/frame-time measurements (#494); the complete horizontal/RTL/bounce/third-party CollectionView scroll matrix and matched per-event cost (#495); and full native VoiceOver/TalkBack traversal and focus acceptance (#498/#499). Those issues remain open. Core list transitions require flat fixed-height rows; CollectionView transitions, sections, grids and cross-list moves are outside this first adapter. Simulator/emulator evidence does not establish lower application CPU/PSS or superiority over Reanimated.

## 0.1.0-rc.14: Ordered drop and SwiftUI parity {#rc-14}

RC.14 adds [drop handles, move positions, padded targets and re-anchoring](./interaction-depth#ordered-insertion) on Web, NativeScript and SwiftUI, and brings SwiftUI [3D rotation and shadows](./swiftui-motion#depth-and-shadow), [shimmer, loaders, reveal, gradients and blur](./swiftui-advanced#shimmer-loaders-and-circular-reveal), [text entrance and rolling numbers](./swiftui-text) and [window-aware activity on macOS](./swiftui#activity-suspension-and-the-clock), from PR #488. PR #491 fixes an immediate set replacing a path on Android (#479) and closes the [pointer](./portable-foundations) and SwiftUI group gaps of #412/#413. Web and SwiftUI remain experimental. Install matching npm packages and rebuild NativeScript apps; use tag `v0.1.0-rc.14` of [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift) for Swift Package Manager. Reviewed native/browser recordings are embedded in all four documentation languages. Physical pointer accessories remain unverified (#492): pointer evidence uses simulator, emulator and injected input.

[0.1.0-rc.14](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.14)

## 0.1.0-rc.13: SwiftUI and Web framework ownership {#rc-13}

RC.13 adds [standalone SwiftUI for iOS 17+/macOS 14+](./swiftui), [React/Angular/Svelte/Solid Web adapters](./web-frameworks), [portable inspection and replay](./portable-tools), and [snap panels, measured reorder and typed Bézier paths](./swiftui-geometry), from PR #436 (39 tasks). Web and SwiftUI remain experimental. Install matching npm packages and rebuild NativeScript apps; use tag `v0.1.0-rc.13` for Swift Package Manager. Reviewed native/browser recordings are embedded in all four documentation languages. Physical sensor delivery, inspector overhead and general performance comparisons remain separate.

[0.1.0-rc.13](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.13)

## 0.1.0-rc.12.1: Portable composition and preferences {#release-candidate}

RC.12.1 adds [retained Web resources and Vue shape ownership, behavior coordination, gradient text, 2D rigs, shared helpers and effective reduced-motion observation](./portable-composition). Browser vector adapters share acquisition and native-compatible units; magnetic-field input explicitly reports unavailable. Install matching packages and rebuild native apps. Web APIs remain experimental.

Physical browser sensor delivery and accuracy remain pending in #385. Acceptance uses simulators/emulators and labeled injected browser readings. Publication makes no new performance or blocked-JavaScript playback claim.

<Clip :autoplay="false" name="composition-behaviors-ios" caption="iOS 26.2 simulator, English UI: reviewed native and browser behavior interruption, priorities and return to rest. Actual XCTest/Playwright interaction; no physical-device claim." />

<Clip :autoplay="false" name="composition-behaviors-web" caption="Chromium on macOS, English UI: reviewed native and browser behavior interruption, priorities and return to rest. Actual XCTest/Playwright interaction; no physical-device claim." />

## 0.1.0-rc.12: Portable interaction, drawing and depth {#rc-12}

RC.12 adds [pointer presence, coordinated properties, renderer activity and bounded drawing](./portable-foundations), plus [drop targets, optional audio/cues, inspection/replay and Web paths, 3D rotation and shadows](./interaction-depth). Rebuild native apps with matching package versions. Web entries remain experimental.

Physical pointer-accessory acceptance, the iPhone silent switch and further inspector/performance validation on a newer Android remain open. The old phone supplies compatibility evidence only. Latency/PSS work (#405, #406) remains technical debt; publication does not establish performance superiority or playback through blocked application JavaScript.

<Clip :autoplay="false" name="portable-groups-ios" caption="iOS 26.2 simulator, English UI: coordinated native properties and SceneKit uniforms, pause/resume, replacement and remount. Reused reviewed recording; not physical-device performance evidence." />

<Clip :autoplay="false" name="interaction-drop-android" caption="Physical ASUS ZenFone 3, Android 8, English UI: real drag rejection and acceptance, followed by scoped remount. Reused reviewed compatibility recording." />

<Clip :autoplay="false" name="interaction-tools-web" caption="Chromium, English UI: edit application-owned playback and replay a numeric trace twice with endpoint checks and no remaining replay resources. Real browser input; no OS input capture." />

## 0.1.0-rc.11.1: Native resource lifetime and composition {#rc-11-1}

RC.11.1 adds [retained resources and Vue drawing ownership, behavior priorities, articulated 2D parts, gradient text and named timeline effects](./native-composition). These native APIs include interruption, reduced motion and lifecycle controls for their documented use cases.

[Install RC.11.1](./install), keep the optional native package at the matching version and rebuild native apps. Latency and process-memory investigations remain technical debt (#405, #406); this release does not claim new performance gains or playback through blocked application JavaScript.

<Clip name="native-text-android" caption="Physical ASUS ZenFone 3, Android 8, English UI: real native taps show gradient glyphs, moving light, text replacement, pause/resume and reduced motion. Original speed; not a performance measurement." />

## 0.1.0-rc.11: Web refinement and native playback {#rc-11}

RC.11 refines [mobile keyboard handling](./web-platforms), [element-relative scroll ranges](./web-support) and surface-conflict diagnostics. Native additions include optional framework adapters, [device inputs](./device-sensors), [spring/scroll-driven shaders, liquid masks and silent local iOS video textures](./image-effects). [Android playback](./android-performance) retains less settled animation data; the audit exporter moves report work to a worker. The [physical-device study](./performance-study) records CPU, memory and presentation tradeoffs without changing application defaults.

Web APIs remain experimental. The website already uses the Web runtime for its sculpture, scroll response and playground; the native shader/video changes do not automatically apply to the DOM. [Install RC.11](./install), match the optional native package version and rebuild native apps. [Versioned changelog](https://github.com/rafaelaugustos/jolt/blob/v0.1.0-rc.11/CHANGELOG.md).

<Clip name="shader-inputs-liquid-mask-ios" caption="iPhone 17 Pro simulator, iOS 26.2, English. Actual XCTest taps and scroll gestures drive fusion/separation, paused and playing resize, and cleanup. The checkerboard shows transparent mask edges. Original speed; no physical-device claim." />
<Clip name="web-element-range-chromium" caption="Chromium desktop, English. Real wheel and clicks show section entry/exit, insertion above the section, resizing, geometry diagnostics and recovery. Original-speed browser recording; not native or physical-device performance evidence." />

## 0.1.0-rc.10: Web effects, device inputs and complete gallery return {#rc-10}

RC.10 adds [gradients, loading and text](./web-effects), [particles, blur, shapes and image effects](./web-surfaces), [keyboard, sheets, navigation, physics and icons](./web-platforms), and [gravity, haptics, sensors, glass and keyed gallery return](./web-parity). Native apps gain [Core ScrollView headers](./scroll-header#retained-scrollview) and [reorder for mounted rows](./reorder#retained-rows).

Web APIs remain experimental. [Install RC.10](./install), keep optional native adapters at the matching version and rebuild native apps. [Release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.10). Mavis adoption remains separate.

## 0.1.0-rc.8: Web orchestration and lifecycle {#rc-8}

RC.8 adds [value playback, decay, progress, sequences, timelines, motion states and SVG drawing](/guide/web-orchestration), plus [Vue/Nuxt attachment, keyed item entrances and horizontal scroll](/guide/web-collections). Native [motion states](/guide/motion-controllers#paused-replacement) now resume a replacement view after detaching the previous view while paused.

Web APIs remain experimental, with documented coordinate/capture limits; Mavis adoption is separate. [Install RC.8](/guide/install), keep the optional native package at the matching version and rebuild native apps. Read the [release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.8) and [remaining acceptance](/guide/not-there-yet).

## 0.1.0-rc.7: Web layout and complete interactions {#rc-7}

RC.7 adds [colors, borders, intrinsic size, FLIP and seekable scenes](/guide/web-visual), [owned scopes, pointer/viewport helpers and continuous Vue setup](/guide/web-lifecycle), plus [overlay geometry, shared elements, interaction recipes and diagnostics](/guide/web-interactions). The [showcase](/guide/showcase) presents native examples and community submissions.

Web APIs remain experimental, with documented coordinate/capture limits; Mavis adoption is separate. [Install RC.7](/guide/install), keep the optional native package at the matching version and rebuild native apps. Read the [release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.7) and [remaining acceptance](/guide/not-there-yet).

## 0.1.0-rc.6: Web interaction and native motion {#rc-6}

RC.6 adds [continuous Web values, springs and drag/snap](/guide/web-dynamic) plus [mappings, geometry refresh and scroll](/guide/web-support). Native additions cover [live paint](/guide/live-springs), [seekable scenes](/guide/sequences), [Flexbox sizing](/guide/size) and [springs between bodies](/guide/physics-attachments).

The Web APIs remain experimental; Mavis integration is separate. [Install RC.6](/guide/install), rebuild native apps and read the [release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.6) and [remaining acceptance](/guide/not-there-yet).

## 0.1.0-rc.4: native composition, resume and sheets {#rc-4}

RC.4 plays [endless layers with no common period](/guide/layers) on native composers instead of rebuilding four-second windows, so 64-view compositions go from hundreds of milliseconds per boundary to none on the measured phones. It continues [Android shapes, gradients and blur](/guide/shapes) from the paused time on resume, places the [bottom sheet](/guide/bottom-sheet) by the host's safe-area insets, and offers only the handle actions a stop can take.

The [preview](/guide/demo) has **74 examples in four languages**. [Install RC.4](/guide/install) and rebuild the native app. Read the [release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.4) and the [remaining physical-device acceptance](/guide/not-there-yet) before stable.

## 0.1.0-rc.3: modals, shapes and targets {#_0-1-0-rc-3-modals-shapes-and-targets}

RC.3 adds [interactive iOS modals](/guide/interactive-navigation), builds [Android numeric keyframes in one native call](/guide/motion-values), lets [shapes be created before their view loads](/guide/shapes#draw-a-path) and accepts [component refs as targets](/guide/vue). It fits the [gallery](/guide/gallery) and [scroll headers](/guide/scroll-header) to enlarged system text and completes the [physical sensor](/guide/device-sensors) and [binding/layer](/guide/motion-values#binding-measurements) audits.

The [preview](/guide/demo) has **74 examples in four languages**. [Install RC.3](/guide/install) and rebuild the native app. Read the [release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.3) and the [remaining physical-device acceptance](/guide/not-there-yet) before stable.

## 0.1.0-rc.2: lifecycle and composition fixes {#_0-1-0-rc-2-lifecycle-and-composition-fixes}

RC.2 fixes [scroll anchors during resize and reload](/guide/scroll-header), [iOS return gestures after backgrounding](/guide/interactive-navigation), [layered press release](/guide/press#layered-press) and [native composition timing](/guide/layers). It includes [native pointer spring dragging](/guide/physics-attachments#pointer-spring-dragging-development-build) and [Android gallery lifecycle validation](/guide/gallery#android-rotation-and-resume).

The [preview](/guide/demo) now has **74 examples in four languages**. [Install RC.2](/guide/install) and rebuild the native app. Read the [release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.2) and the [remaining physical-device acceptance](/guide/not-there-yet) before stable.

## 0.1.0-rc.1: the first release candidate

The 0.1.0 feature scope is frozen. This candidate brings [shared navigation](/guide/shared-navigation) and a [connected photo gallery](/guide/gallery), native [iOS back gestures](/guide/interactive-navigation) and [Android predictive back](/guide/predictive-back), [scroll composition](/guide/scroll-header), [device sensors](/guide/device-sensors), [gravity](/guide/gravity) and [circle physics with attachments](/guide/physics-attachments).

[Vector drawing and morphing](/guide/shapes), [animated blur](/guide/blur) and [Liquid Glass on iOS 26](/guide/glass) join a [preview](/guide/demo) with **73 examples in English, Portuguese, Spanish and Simplified Chinese**. Rebuild the native app after upgrading. [Install RC.1](/guide/install), read the [release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.1), or check the [remaining acceptance work before stable](/guide/not-there-yet). The RC phase focuses on fixes, compatibility and validation on physical devices.

<div class="clips">
<Clip name="gallery-ios" caption="iOS simulator, English: real pinch/pan, interrupted zoom, cancelled dismissal and return to the current thumbnail after reordering. Original timing." />
<Clip name="physics-attachments-android" caption="Android emulator, English: real drag/release with native tethers, springs, collisions and snap points. Original timing; not a physical-device performance measurement." />
<Clip name="shapes-android" caption="Android emulator, English: real taps draw a vector stroke, morph compatible paths, interrupt and pause playback. Original timing." />
<Clip name="glass-ios" caption="iOS 26.2 simulator, English: native glass surfaces merge and split, with material changes, interruption, pause/resume and Reduce Motion. Real taps; original timing." />
</div>

## Earlier in beta.18

[Shared layouts](/guide/shared-layout) move stable elements between layouts within one page. [Interaction replay](/guide/interaction-replay) turns interrupted springs, cancelled drags and scroll-to-sheet handoffs into regression traces. [Adaptive sampling](/guide/transitions) places native keyframes where the curve needs them, while the [motion inspector](/guide/motion-inspector) shows ownership and native observations, tunes a spring and copies TypeScript. That release expanded the preview to 59 examples in English and Portuguese. [Install the release](/guide/install) or read the [release notes](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-beta.18).

<div class="clips">
<Clip name="shared-layout-ios" caption="Shared tab indicator, expanding album cover and rapid reversal. Real OS input on an iOS simulator, at original timing." />
<Clip name="scroll-handoff-replay-android" caption="Record a scroll-to-sheet handoff, replay it and detect an intentionally wrong checkpoint. Real ADB interaction on an Android emulator; held-contact replay is not an OS recognizer test." />
<Clip name="curve-sampling-ios" caption="Adaptive and fixed-rate curves through native playback on an iOS simulator. The fast spring is deliberately four times slower; numbers describe curve error, not FPS." />
<Clip name="motion-inspector-android" caption="Inspect ownership, tune and hold a spring, then copy its TypeScript. Actual Android emulator input; native View observations do not measure GPU presentation or physical-device FPS." />
</div>

## Bottom sheet, lists and SceneKit

[Bottom sheet](/guide/bottom-sheet) coordinates dragging, scrolling and the keyboard; [list reordering](/guide/reorder) moves items through recycled cells with native edge scrolling. On iOS, [environment and shaders](/guide/scene-shaders) receive intensity and typed uniforms through native playback. The preview also supports light/dark/system appearance.

<div class="clips">
<Clip name="bottom-sheet-ios" caption="Dragging, scroll handoff, content growth and keyboard following. Real XCTest input on an iOS 26 simulator." />
<Clip name="reorder-android" caption="Reorder 200 items with native edge scrolling and recycled cells. Real OS touches on an Android emulator, at original speed." />
<Clip name="scene-shaders-ios" caption="Environment lighting and scalar/vector shader inputs through native SceneKit playback. Real taps on an iOS simulator; not a physical-device performance measurement." />
<Clip name="showcase-appearance-ios" caption="Jolt preview with light/dark themes and a circular transition. Real iOS simulator recording." />
</div>

## Live springs and native gestures

<div class="clips">
<Clip name="live-springs-ios" caption="Native followers with reversals and an independent layer. Actual interaction on an iOS simulator; this demo's touch events enter JavaScript." />
<Clip name="live-springs-android" caption="The same spring chain with reversals and reduced motion on an Android emulator. This is not a physical-device performance measurement." />
<Clip name="gesture-composition-ios" caption="Simultaneous pan, pinch and rotation followed by single and double taps. Actual OS input on an iOS simulator." />
<Clip name="gesture-handoff-android" caption="One drag expands the panel and scrolls its content; the reverse drag returns to the panel without lifting the finger. Android emulator, vertical Core ScrollView." />
</div>

## Dimensions and camera

<div class="clips">
<Clip name="size-ios" caption="Real width/height and auto sizing, with text reflow, interruption and working touch targets. iPhone 17 simulator, iOS 26; the app selects 0.25× speed for the interruption segment." />
<Clip name="scene-camera-ios" caption="SceneKit perspective zoom coordinated with paint and lighting, including pause and reversal. Real-time iPhone 17 simulator recording, iOS 26." />
</div>

## More motion

<div class="clips">
<Clip name="assistant-flow" caption="The demo assistant on iOS. Every movement is a Jolt call." />
<Clip name="presets" caption="Presets, springs and stagger in the playground." />
</div>
