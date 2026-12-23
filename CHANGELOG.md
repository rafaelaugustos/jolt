# Changelog

## Unreleased

## 0.1.3 (2026-12-23)

- Record motion into an editable document with `createRecorder()` from `@rafaelaugusto/jolt/scene/record` and, on the Web, `recordElements()` from `@rafaelaugusto/jolt/web/record`. A recorded motion replays with `animate()` and `createScene()`. SwiftUI (Beta) records with `JoltRecorder` and `.joltRecord` (#717).
- Direct a sampled scene with `stageScene()` from `@rafaelaugusto/jolt/scene/stage`: secondary motion, spatial rules, a 2.5D camera and values driven by audio, all as data and reproducible at any instant. SwiftUI (Beta) reads the same staging with `JoltSceneStaging` and `JoltScene.staged(_:)` (#717).

## 0.1.2 (2026-12-23)

- Sample a whole motion document at any instant with `createScene()` from `@rafaelaugusto/jolt/scene`, without a view, clock or animation frame. It runs on Web, NativeScript, Node and workers. SwiftUI (Beta) reads the same document with `JoltScene` and draws frames with `joltFrame(_:)` (#714).

## 0.1.1 (2026-12-22)

- Extend the SwiftUI Beta. Drags settle with the release velocity, with elastic edges and an axis lock. Add gravity, delays, `popOut`, nine attention presets, circle physics, horizontal and grid reorder, and pinch, rotation, pointer starts and app-set targets in interaction graphs. The clock requests the display's maximum rate, up to 120 Hz. The npm packages have no API changes. See [releases, physics and gestures](https://jolt.rafaelaugusto.dev/guide/swiftui-dynamics) (#711).
- Follow the finger in right-to-left SwiftUI layouts, and drop the release velocity of drags and graphs after 80 ms without movement.
- Stop `JoltDragModel` and `JoltReorderModel` from crashing the Swift 6.1 compiler in property initializers. `clock` is now optional; calls that pass a clock still compile.
- When you update the Swift package, note that `.snap` can pass the nearest stop on a flick, and that an exhaustive switch over `JoltTransition.Kind` needs `gravity` and `segments`.

## 0.1.0 (2026-12-17)

- Begin the stable Web and NativeScript line. Patch releases in 0.1.x preserve public APIs. Keep the RC.30 imports, pin matching packages and rebuild native apps. SwiftUI, NitroUI and designated Beta features retain their existing maturity levels.
- Run the automatic and gesture bottom sheets on the Web core. Keep gesture state and private layers across upgrades. Compute native scroll stops and opacity from measured geometry without interpreting a general graph for each resize.
- Share matching animation curves within a group, release removed targets and geometry observations without waiting for another animation, and index bindings by target. Read aggregate state with `inspect(motion)` from `@rafaelaugusto/jolt/web/diagnostics`.
- Report compiler decisions, reuse identical plans and compile eligible static animations with immediate haptic requests. Keep the scroll fallback out of unrelated webpack builds.
- Ship declarations, NativeScript sources and platform helpers. Drop redundant Web and compiler TypeScript sources and maps from npm. See the [performance lab](https://jolt.rafaelaugusto.dev/guide/performance-lab) for reproducible Web measurements and [platform limits](https://jolt.rafaelaugusto.dev/guide/not-there-yet) for remaining device coverage.

## 0.1.0-rc.30 (2026-12-16)

- Run standalone `haptic` requests and composed `gestures` on the Web core. Add optional wheel zoom to pinch and resistance to pan. The browser can decline a haptic request (#701, #702, #703).
- Pack fixed `interaction()` graphs at build time with Vite or webpack on Web and webpack on NativeScript. Keep dynamic graphs on the runtime builder. Release stale mouse velocity after a stationary hold in SwiftUI on macOS (#682, #703).
- Keep default Android loaders moving during JavaScript work on hardware-accelerated views from API 25. Rebuild the native app. The busy-thread check used an Android emulator (#679, #703).
- Let Web and NativeScript bottom sheets close by drag only from their lowest measured stop with `dragDismiss: 'lowest'`. The default remains `'any'`. Back, Escape, backdrop, accessibility and programmatic dismissal keep their existing behavior (#705, #706).

## 0.1.0-rc.29 (2026-12-14)

- Drive a one-axis Web swipe from a borrowed motion value with `dragValue` from `@rafaelaugusto/jolt/web/value-drag`. Keep the same input and spring when another feature loads the engine. Try the Value drag playground with a mouse or arrow keys.

## 0.1.0-rc.28 (2026-12-14)

- Drive interaction graphs from application state, retain velocity when changing spring targets, and receive release and settle events. Program format 2 adds gesture relations, pointer, pinch and rotation inputs, and accessibility actions. Rebuild native apps with matching binaries. SwiftUI supports the pan and press subset (#687, #691). Web graphs measure short pans from the first contact so that a quick swipe left or up retains its direction (#698).
- Use Web press, values and scroll-linked motion without loading the full engine. The gzip fixtures measure 13.3, 20.4 and 18.8 KiB respectively. Call `fullEngine(motion)` before using application layers, paths, gravity or other advanced options if your page previously relied on one of those features to attach it. NativeScript adapters also import less code (#694).
- Compile static React, Solid, Svelte and Angular motion, sequences, presets and scroll-linked animations with Vite or webpack. Dynamic calls and unsupported scroll timelines retain runtime playback (#690, #696, #697).
- Let a Web header follow browser scrolling while the main thread is busy. Keep controllers through hidden hosts, fix touch in mobile browsers and import just the scrolling or gesture implementation for sheets that use one mode (#684, #685, #688).
- Count the full distance from touch-down on iOS while keeping UIKit recognition and release velocity. Keep prediction opt-in and the maximum frame rate as the default. Support the NativeScript compiler on native entries (#693, #689, #695, #686).

## 0.1.0-rc.27 (2026-12-13)

- Keep native-scrolling sheets stable in WebKit through resizes and reveals (#672). Content that shrinks no longer raises a ResizeObserver loop error: a change in the host still remeasures at once, while a change only in the content remeasures on the next frame. A mouse release right after a resize takes its velocity only from the movement after the change, so the sheet no longer reads the shift as a fling and dismisses itself. A `'content'` stop already held at the full height skips its unbounded measurement, and the `scrollView` keeps its scroll position when the measurement runs, so a row revealed as the sheet opens stays in view. Found by Mavis UI's browser tests in WebKit.
- Keep a dragged interaction graph from starting a native drag (#670). In WebKit, a text selection left by an earlier drag could make the next press on a pan surface start a native drag, after which the page received no further moves or the release. Pan inputs now cancel `dragstart` while they hold a contact, as `gestures()` targets already do.

## 0.1.0-rc.26 (2026-12-13)

- Measure a native-scrolling sheet before a mouse drag releases. A resize the ResizeObserver had not reported yet left the release choosing a stop from the old geometry after the browser had clamped the scroll position, so the sheet settled almost closed; a shifted drag also keeps the position the pointer meant (#668).

## 0.1.0-rc.25 (2026-12-13)

- Give a native-scrolling sheet's panel the height of its largest stop again. In 0.1.0-rc.24 the panel only had a minimum height, so content limited to it with `max-height: 100%` grew to its natural height and a scrolling body inside it never scrolled. A `'content'` stop measures its content in full, and grows with content bounded by the panel after `remeasure()` (#666).
- Keep a gesture-driven Web sheet created in a hidden host, such as a closed `<dialog>` or a `display: none` container. The runtime no longer disposes it at the next document change, and it enters with motion when the host appears (#655, #659).
- Cache Gradle dependencies and resolve Maven Central through Google's mirror in the Android CI jobs, and scroll the macOS SwiftUI panel test back by the distance it moved (#660, #665).

## 0.1.0-rc.24 (2026-12-13)

- Compile static motion while the app builds. `@rafaelaugusto/jolt/vite` and `@rafaelaugusto/jolt/webpack` turn `v-motion` directives into CSS and static `animate()` calls into a 2.5 KB executor from `@rafaelaugusto/jolt/web/compiled`; dynamic calls keep the runtime. On NativeScript the webpack plugin embeds curve tables that `@rafaelaugusto/jolt/compiled` registers at startup, so static presets are not sampled in the app (#633, #634).
- Web feature entries no longer pull each other into shared chunks: a code-split page with `scrollLinked` went from 53.3 to 48.1 KB gzip, and the Jolt chunk on a guide page from 83.6 to 50.7 KB (#652).
- Move sheets, carousels and swipe-to-dismiss rows on the browser's scrolling: `bottomSheet(..., { execution: 'auto' })`, and `carousel()` and `swipeToDismiss()` from `@rafaelaugusto/jolt/web/scroll-snap`. In Chromium and WebKit they kept moving through a 2 s main-thread block. Sheets keep pointer gestures by default; on native scrolling `spring` is unused and gesture relations throw (#635).
- Describe drags, presses, sheets and swipes as interaction graphs in a motion document and run them with `interaction()` from `@rafaelaugusto/jolt/interaction` and `@rafaelaugusto/jolt/web/interaction`. iOS, Android and the Web step them without calling JavaScript per frame (#636).
- Draw a dragged view where the platform predicts the finger with `drag(view, { predict: true })` on iOS, Android 6.0+ (with `androidx.input`) and Chromium. Let NativeScript animations request the frame rate their motion needs on iOS 15+ and Android 15+ with `configure({ frameRate: 'motion' })`. Both are opt-in (#637, #638).
- Record which Android paths keep animating while JavaScript blocks; view properties stay on the main thread (#639).
- Hydrate the home playground near the viewport, describe the Web feature functions in every guide and give the docs build a 2 GiB heap (#649–#651, #653).

## 0.1.0-rc.23 (2026-12-13)

- **Breaking:** `createWebRuntime()` returns a core that plays motion through the browser's animation engine. One Web `animate()` call bundles to 9.8 KB gzip, from 133.7 KB. Every other capability is a function in its own entry that takes the runtime or a scope first: `motion.reorder(list)` becomes `reorder(motion, list)` from `@rafaelaugusto/jolt/web/reorder`, and `sequence()` and `timeline()` become functions too. The first feature entry a page uses brings in the full engine and elements already moving carry on from where they are. Layers, motion paths, gravity, shadows and `repeatDelay` need `fullEngine(motion)` from `@rafaelaugusto/jolt/web/engine` when no entry has brought it in. The Vue `useWebMotion()` helper drops `press`, `animateSize` and `animateLayout` (#645, #646).
- **Breaking:** the NativeScript `animate()` runs on a core too, and a NativeScript build keeps only its platform's driver: one call bundles to 18.5 KB gzip on iOS and 17.2 KB on Android, from 38.9 KB. Layers, motion paths, the `haptic` option and decorations need `fullEngine()` from `@rafaelaugusto/jolt/engine`. Motion values load only when an app imports them (#645, #647).
- A 200-row stagger starts in 40 ms on an iPhone 17 Pro and 44 ms on a POCO M3 Pro 5G, from 77 and 113 ms. Rows that share a trajectory sample it once, one `animate()` call reaches native code in a single call, and each shared curve is created there once: 4 arrays with 76 values instead of 800 arrays with 15,200 entries (#643, #645).
- Web springs that follow one curve play as two keyframes with a CSS `linear()` easing where browsers support it (#645).
- Production builds throw short `Jolt J…` codes that link to the [error page](https://jolt.rafaelaugusto.dev/guide/errors). Development builds keep the full messages (#645).
- CI fails when a package entry or usage outgrows its gzip budget, or when a stagger sends more to native code than its recorded count. Internally, each call is described as versioned JSON data, which the Web core plays (#640, #641).
- The NitroUI renderers for React and Vue shipped separately as `@rafaelaugusto/jolt-nitro` 0.1.0-beta.1 (#624, #626, #627).

## 0.1.0-rc.22 (2026-12-03)

- SwiftUI gains endless playback, per-track time scaling, arrival and callable haptics, iOS device motion and software keyboard tracking (#597–600).
- Refresh a scroll header, navigate interactively between a list and its detail, zoom and dismiss photos, or drive Metal, MapKit and SceneKit from motion values. Rounded borders share their clipping and hit shape (#601–606).
- Reorder 1,000 rows in a SwiftUI lazy list or a windowed Web list. Keep the active browser row mounted while neighboring nodes recycle. Physical Mac trackpad acceptance covers focal pinch and rotation (#607, #608).
- Hold endless desktop playback across view detachment on AppKit and XAML. Web gradients support endless angles. Static controls, inline SVG and generated text survive a keyed layout exit (#610–612).

## 0.1.0-rc.21 (2026-12-03)

- Stagger and sequence groups of AppKit and Windows controls. Capture native layout before inserting, moving or removing children, reveal views as they enter a scroll container, and bind motion to scrolling or the pointer. Both desktop entries support endless repeats (#580).
- Add motion values, spring followers, interruptible presence and presets to AppKit. Native buttons support press and hover, and views can drag, pan, magnify or rotate. Reorder supports keyboard and accessibility actions, edge scrolling and drop targets (#581–585).
- Seek a timeline, schedule cues, animate a view’s frame or a shared element, and update table and collection rows. Scroll headers collapse, sheets share gestures with an inner scroll view, and horizontal swipes drive in-window navigation (#586–589).
- Animate text and rolling numbers, draw gradients and paths, and apply blur, image effects, shimmer, loaders and particles. AppKit adds color, border, shadow and perspective channels and can request Force Touch feedback on a supported trackpad (#590–594).
- Animate MapKit and SceneKit properties and group validated property writes. AppKit scopes and standalone owners follow window visibility and preserve manually paused tracks (#595–596).

## 0.1.0-rc.20 (2026-12-03)

- Start an AppKit or Windows owner animation from the value placed earlier in the same turn by a change without playback (`reducedMotion: true` or a `duration` of 0). AppKit read the start from `presentationLayer()`, which keeps the old value until Core Animation commits the transaction; it now reads the model value the driver set while no animation runs on the property. The Windows workflow runs the same pair (#573).
- Tell the bottom sheet's `onChange(point, cause)` and `onDismiss(cause)` what moved or closed it: `'drag'`, `'backdrop'`, `'back'`, `'accessibility'` or `'program'`, on NativeScript, the Web (Escape on the handle is `'back'`) and in SwiftUI through `JoltSheetCause`. On Android, `onBack` can return `false` to keep the sheet open, including after a predictive back preview (#574).
- Stagger the targets of the Web `viewportEnter()` by arrival, as on NativeScript: targets that enter in the same `IntersectionObserver` callback follow one another in list order, and a target that scrolls in alone starts at once instead of waiting for its place in the list (#576).

## 0.1.0-rc.19 (2026-12-02)

- Run `reveal()` and `conceal()` on Android through the platform's circular reveal, with the options, cancellation and Reduce Motion behaviour of iOS (#558).
- Let the AppKit and Windows owners animate several properties under one handle, with springs that start from the presented value and velocity, `delay`, the core easings and `scale`. Opacity keeps its timing under reduced motion, `timeScale` applies and `owner.resume()` continues what `owner.suspend()` held; `suspend()` no longer resolves `finished` with `false` (#559).
- Export a callable `haptic(style, { view? })` from the NativeScript entry and `scope.haptic()`, returning what happened under the gating of the transition option (#560).
- Add `viewportEnter` and `scope.viewportEnter()` for NativeScript views inside a Core `ScrollView`, driven by scroll and layout events (#561).
- Let `scrollHeader()` recolour its pull-to-refresh ring, follow a theme switch with `setRefreshIndicator()`, hide the ring with `refreshIndicator: false` and announce refreshes through `refreshAnnouncements` (#562).
- Accept `accessibility: { label, value(point) }` on the Web bottom sheet and take the spoken text of `JoltBottomSheet`, `JoltReorderList`, `joltGestures` and the drop modifiers as SwiftUI parameters (#563).
- Accept `repeat: Infinity` with `repeatType` and `repeatDelay` in the Web `animate()` and the scope, pausing in hidden documents and suspended scopes and leaving no style behind on stop (#564).
- Bring the guides back in step with the source, list every public entry in the install table and the API reference, and fail the docs build when a guide names an entry that is not exported or an older release in an install command (#565).
- Return callable handles with `pause`, `play`, `suspend` and `resume` from native `shimmer`, `loader`, `particles` and `confetti`; pause and resume `animateText` and `rollTo`; add `springValue.stop()` and `jump()`, `gestures()` `onMove` and `onSettled`, `reorder().moveTo()`, key-based `scrollToItem` and an exported `currentKeyboard()` (#566).
- Preview a bottom sheet dismissal with the Android 14 back gesture through the `predictiveBack` option. A back with nothing to preview still reaches `activityBackPressedEvent` listeners (#567).
- Draw `shimmer()` and `loader()` on Android with the options and defaults of iOS, as an overlay drawable repeated by a native animator that stops while the view is not drawn; the effect handles now pause and resume there too (#557).
- Scale and rotate the AppKit and Windows owners around the centre by default, with an `origin` option on the owner and in `configure()` (#570).
- The Web runtime (`/web`) and its Vue adapter (`/web/vue`) are no longer marked experimental in the guides. The React DOM, Angular, Svelte and Solid Web adapters and the inspection and replay tools remain Beta.

## 0.1.0-rc.18.4 (2026-11-30)

- When a pointer grabs a card in a column moving under Jolt’s Web layout animation, hold the translation displayed at pointer-down. This fixes a WebKit jump before the first drag movement. The pinned Mavis Kanban check compares the column’s position at contact with its position after capture (#550).

## 0.1.0-rc.18.3 (2026-11-30)

- Let a Web bottom sheet finish its selected snap after a tap, long press or child double tap catches the moving panel. A contact that becomes a drag takes over from the displayed position (#548).
- Keep a Web card under the pointer when dragging it from a column moving under the same Jolt runtime's translation-only layout animation. Other columns keep moving and drop targets use their current geometry (#550).
- Gate npm publication on the exact core and native archives tested by a pinned Mavis catalog in Chromium, Firefox, WebKit, iOS Simulator and Android Emulator (#551).
- Link CoreLocation in the optional iOS native package so NativeScript release builds resolve the coordinate functions used by the MapKit property adapters (#551).

## 0.1.0-rc.18.2 (2026-11-29)

- Preserve the top and inline-start edge when `animateLayout` resizes a child with `size: false`, including RTL native layout; retain move-only animation and scale-mode behavior (#540).
- Restore a Web drag preempted by `block` to its contact origin while the winner keeps moving; preserve explicit cancel freeze semantics (#541).
- Add opt-in Web `dragFromPress` for buttons/links inside drag surfaces, cancelling press feedback and the post-drag click while preserving taps, keyboard activation and editable controls (#544).
- Return the shared `SensorReplay` handle from native `replaySensor`, with manual advancement, native-clock pause/play, per-replay stop/disposal and completion. Retain replay provenance until a committed device reading and separate device/replay timestamp domains (#542).
- Retain Web `drawBatch` surfaces across KeepAlive with opt-in `unload: 'pause'`, preserving SVG nodes and applying cached edits on return. Keep native drawing data across unload/load, defer painter creation while paused and invalidate Android drawings when resumed after reload (#543).

## 0.1.0-rc.18.1 (2026-11-29)

- Allow Web photo viewers to dispose `zoomable` synchronously from `onSettled`, including `reset(false)` and reduced-motion settling with backdrop/chrome bindings (#537).

## 0.1.0-rc.18 (2026-11-24)

- Ship experimental AppKit and Windows XAML motion with finite opacity, translation, independent scale, rotation and pause/resume (#516, #519, #531, #532).
- Support recycled horizontal carousels, regular vertical grids, measured-height Core ListView anchoring and sheet-to-grid drag handoff (#523, #524, #525, #528).
- Transfer keyed items between two controlled lists, scroll the destination edge during a drag, and use controlled transfers in SwiftUI (#526, #529, #530).
- Trace iOS press actions across suspension and document the downstream Hexdrop reset and app-level controls (#401).
- Keep a bottom editor at rest when the iPad keyboard floats. Reapply its translation when the keyboard docks and restore it when editing ends (#533).
- Read the live Android Core ScrollView offset for same-turn anchor transactions after a programmatic scroll, including guarded refresh commits (#534).

## 0.1.0-rc.17 (2026-11-20)

- Publish matching core/native npm packages and the matching `jolt-swift` tag with #518 and #520. Rebuild NativeScript apps after upgrading; Web and SwiftUI remain experimental.
- Preserve logical native reader focus by row key and descendant across interrupted Core ListView and CollectionView updates. Restore iOS focus after actual motion completion/cleanup and Android focus after layout; invalidate pending work on unload, suspension and disposal (#499).
- Complete actual VoiceOver/TalkBack exit traversal, cancellation, reinsertion, keyed focus, outside-focus, reduced-motion and disposal acceptance on iOS 27 simulator and Android API 36 emulator (#498/#499). Include six reviewed native recordings in four documentation languages.
- Accept the maintainer-approved emulated sensor route (#385), inspector off/on measurements (#415) and shared arithmetic graph driving 16 native views (#494). Physical sensor accuracy, frame pacing and device performance remain unverified. Reconcile #414/#416 with their existing RC.12 implementation and historical evidence; physical pointer acceptance (#492) remains separate.
- Allow normal imperative native installation with Solid `^1.9.18 || ^2.0.0` and Svelte `^4.2.20 || ^5.0.0` (#517). Validate clean maintained Solid Native 2 and stable Svelte Native 4 consumers, types and iOS/Android bundles without Jolt peer overrides. Native Svelte actions retain their Svelte 4 contract; Solid bindings remain on Solid 1 and reject Solid 2 before allocating resources.
- Document exact renderer/Core versions and temporary application-owned overrides. After upgrading to RC.17 and validating its native apps, Mavis can remove its two Jolt peer mappings; its separate Svelte Native/Core override is unchanged.

## 0.1.0-rc.16 (2026-11-19)

- Publish matching core/native npm packages and the matching `jolt-swift` tag with the twelve issues from #509 and #514. Rebuild NativeScript apps after upgrading. New capabilities, Web and SwiftUI remain experimental.
- Add setup-time simultaneous, wait-for and block relations between Jolt gesture controllers on NativeScript and Web, with cycle rejection, native recognition decisions and disposal (#497). OS navigation and arbitrary Android detectors remain outside this contract.
- Add SwiftUI custom-grip reorder edge scrolling (#502), bounded continuous particles (#503), retained SVG styles/trim and compatible path morphing (#504), and construction-time spring velocity inheritance/override for timelines (#505). Reuse the existing Web equivalents.
- Make paused, hidden and stopped Web spring velocity and derived graphs report zero while preserving momentum for resume, matching native behavior (#508).
- Complete horizontal/RTL/bounce and actual CollectionView scroll-source acceptance, with matched five-property producer timing (#495). Measurements exclude later graph evaluation/rendering and do not establish end-to-end frame cost or physical-device performance.
- Add continuous scroll handoff for Core ListView, linear CollectionView and horizontal Core ScrollView, including a bottom-sheet descriptor (#496), plus continuous SwiftUI sheet/content ownership transfer (#510). The final consumer owns release velocity; native cancellation releases pending scroll leases.
- Add optional community CollectionView 6.1.3 adapters for keyed list changes/anchoring (#511) and recycled reorder with native edge scrolling (#512). Support one vertical span; grids, sections and cross-list moves remain outside the adapters.
- Add horizontal/RTL realized native reorder and correct Web RTL edge behavior (#513). Web cancels active contacts when realized keys, DOM targets or direction change; applications own virtualization and must pin the realized window for a continuous drag.
- Include 19 reviewed native/browser recordings in four documentation languages. Validate 1,884 TypeScript tests, 142 Swift tests, native baseline/negative controls, browser and packed-framework consumers, and standalone iOS/macOS SwiftUI UI scenarios. All 11 checks passed on each merged feature PR.
- Keep physical Android allocation/frame-time work (#494), physical pointer acceptance (#492) and full native screen-reader traversal/focus (#498/#499) separate. Existing reduced-motion and accessibility alternatives remain; no new accessibility acceptance is claimed.

## 0.1.0-rc.15 (2026-11-13)

- Publish matching core/native npm packages and the matching `jolt-swift` tag from #506. Rebuild NativeScript apps after upgrading. The new capabilities, Web and SwiftUI remain experimental.
- Add arithmetic, velocity and math graphs over motion values on NativeScript, Web and SwiftUI, sharing evaluator vectors and native live execution (#494).
- Drive eligible view bindings and paused tracks from native scroll sources; eligible mapped Web bindings use ScrollTimeline with an explicit fallback (#495). This does not isolate NativeScript's UI thread from application JavaScript.
- Add bounded static exit copies and Vue transition groups on native/Web (#498), plus keyed flat fixed-height Core ListView changes and explicit Web DOM/virtualizer adapters (#499). Preserve visible anchors and avoid stealing accessibility focus after the user leaves the list. CollectionView transitions, sections, grids and cross-list moves are outside this first adapter.
- Add SwiftUI scroll-header controllers, programmatic scroll, remeasurement and anchor preservation (#500), independent scroll ranges, structural reduced-motion roles and the effective app/system preference (#501).
- Organize all 109 documentation links into 16 localized topic groups, with page counts, current-page expansion, release badges and reviewed desktop/mobile browser recordings.
- Validate 1,871 TypeScript tests, 127 Swift tests, 26 shared evaluator vectors, browser and packed-consumer suites, Native CI and 18 standalone SwiftUI UI scenarios. All 11 checks passed on the merged feature PR. Keep XCTest interruption inputs adjacent and confirm each loader activation without retrying missed input.
- Keep #494 physical Android allocations/frame-time measurements, #495 horizontal/RTL/bounce/third-party CollectionView matrix and matched event cost, and #498/#499 full native VoiceOver/TalkBack traversal/focus open. Simulator/emulator evidence is not physical-device proof. No claim of lower application CPU/PSS or superiority over Reanimated.

## 0.1.0-rc.14 (2026-11-11)

- Publish matching core and optional native packages with #488 and #491, and the matching `JoltSwiftUI` tag in [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift). Rebuild NativeScript apps after upgrading. Web and SwiftUI APIs remain experimental.
- Add drop handles, `onMove` with the source's visual bounds and hovered target, per-edge target `padding` and re-anchoring when layout moves the source during a drag, on Web, NativeScript and SwiftUI (#480). The Web now decides a drop before creating the return motion, so an accepted drop under reduced motion no longer hit-tests the source at its origin. On Android a drop source clipped by an ancestor counts as hidden and cancels the drag; containers need `setClipChildren(false)` and `setClipToPadding(false)`.
- Add SwiftUI `rotateX`/`rotateY` with `joltPerspective`, animated and bound shadows, shimmer, loaders and circular reveal, linear gradients and blur, text entrance and rolling numbers (#481–#485). `flipInX`/`flipInY` now come from the shared recipes, so `createPreset` accepts them on Web and NativeScript. `joltScrollLinked` composes in the shared order (scale, rotation, then translation); up to 0.1.0-rc.13 translation was scaled.
- Generate `JoltCore/Definitions.swift` instead of loading a resource bundle (#486). On macOS, the JoltSwiftUI clock and suspension follow the hosting window instead of the main screen and focus, and apps can read the same value through `joltActive` and `joltActivity()` (#487).
- Fix an immediate `animate` or `set` that replaced a running or paused path on Android leaving the native view at the path's last frame (#479).
- Close the remaining #412/#413 gaps after an acceptance audit: Web pointer `available`, presence that returns to rest when hover capability or the Android input device goes away, Android hover over rotated and scaled targets, SwiftUI groups and timelines that cancel as soon as another writer takes a member, and `joltPointerFollow` returning the centered inactive sample when disabled or outside its bounds.
- Distribute JoltSwiftUI from `jolt-swift`, generated and tagged by the release workflow (#476); `jolt.git` keeps resolving the same tags. Serve documentation recordings from object storage (#474), bound the docs build memory and patch vulnerable tooling (#471).
- Run only the CI suites a pull request can affect, run browser jobs in the Playwright image and split SwiftUI CI into iOS and macOS legs (#472, #489, #491). Stabilize hidden-time spring and synthetic pointer tests (#478, #490).
- Validate 1,818 TypeScript tests, 115 Swift Debug/Release tests, Playwright interaction-depth, effects and portable suites in Chromium, Firefox and WebKit, Native CI on an iOS 27 simulator and Android 16 emulator, and 17 standalone SwiftUI UI cases on iOS 27 and macOS 26.6.2. Physical pointer accessories remain unverified (#492); simulator, emulator and injected input are not physical-device evidence, and this release makes no performance claim.

## 0.1.0-rc.13 (2026-11-10)

- Publish matching core and optional native packages from #436 (39 tasks: #430–#435 and #437–#469). Rebuild NativeScript apps after upgrading. Web and SwiftUI APIs remain experimental.
- Add standalone `JoltSwiftUI` through Swift Package Manager for iOS 17+ and macOS 14+, without NativeScript or JavaScript. The version tag contains the Swift package; npm supplies the JavaScript packages.
- Add React DOM, Angular, Svelte and Solid lifecycle adapters over the existing Web runtime, with SSR-safe mounting, shared runtime ownership, cancellation, retained resources and disposal.
- Add SwiftUI values/springs, presence, press/hover/pointer, bounded drag/inertia, scroll, composition/cues/seeking, shared layout, mappings/colors, property groups, motion states, priority behaviors, paths, retained drawing, gradient text, viewport and rendering activity.
- Add finite keyframes, composed gestures, accessible realized-row reorder, in-app drop targets, finite particles and articulated 2D rigs with sockets and pose blending. Add snap panels with host-relative keyboard overlap, nested scrolling, focus/Escape and suspension/resume; measured row heights; and typed quadratic/cubic paths with bounded arc-length sampling.
- Add portable inspector plots and canonical synthetic sensor replay. Fix Web row geometry observation after FLIP plus text-height changes, reduced-motion reconciliation and retained panel focus/settlement after remount.
- Add localized New/Updated/Beta documentation navigation. Preserve reviewed native/browser recordings and guides in English, Portuguese, Spanish and Simplified Chinese.
- Validate 1,789 TypeScript tests, 64 Swift Debug/Release tests, 147 packed framework browser cases and 24 native UI cases across iOS simulator/macOS. Physical sensor delivery (#385), inspector overhead (#415) and latency/PSS investigations (#405/#406) remain separate; this release establishes no general performance superiority. SwiftUI does not include full SVG parsing/morphing, virtualized lists or system-modal presentation.

## 0.1.0-rc.12.1 (2026-11-07)

- Publish matching core and optional native packages with portable composition from #428. Rebuild native applications after upgrading. Web APIs remain experimental.
- Add retained Web scope resources and Vue `useShape` ownership, including KeepAlive suspension, ref replacement and final cleanup (#424).
- Share `motionBehaviors` priority/interruption/rest policy, `gradientText` definitions and `rig2d` pose math between native and Web adapters (#425, #426, #427). Browser text remains selectable and accessible; rigs have explicit 2D DOM hierarchy and geometry limits.
- Export existing easing/spring/preset helpers on Web and add runtime-aware reduced-motion observers, including Vue/SSR lifecycle (#386).
- Add browser acceleration, linear acceleration and gyroscope event adapters with native-compatible units and shared acquisition. Magnetic-field input reports unavailable. Physical browser sensor delivery and accuracy remain pending in #385; injected recordings do not validate hardware.
- Include 11 reviewed native/browser recordings in EN/PT/ES/ZH guides, 1,780 unit tests, cross-browser acceptance, packed consumers, native CI and playground validation. Native evidence uses an iOS simulator and Android emulator; this release makes no new CPU/PSS, rendering-isolation or performance-superiority claim.

## 0.1.0-rc.12 (2026-11-07)

- Publish matching core and optional native packages with the portable capability batches from #421 and #422. Rebuild native applications after upgrading. Web entries remain experimental.
- Add native pointer position/presence and extend the existing Web pointer source, coordinated custom-property groups, explicit renderer activity and bounded retained drawing surfaces (#412, #413, #414, #416). Fix iOS shape sizing under transformed layout and duplicate press touch forwarding (#400, #401); the original action-while-already-suspended report remains unconfirmed.
- Add native/Web in-app drop targets with priorities, synchronous acceptance, accessible requests, owned effects and final-input geometry before return motion (#399).
- Add optional local one-shot audio through `/audio` and `/web/audio`, plus shared named timeline cues with cancellation, pause/mute and scope lifecycle (#402). Audio has one voice per cue, fixed rate 1 and no seeking or streaming; seeking the visual timeline cancels effects without firing at the destination.
- Add bounded, opt-in adapter ownership and JS-cost inspection, optional Web playback editing and semantic replay through application-owned adapters/clocks (#415, #383). This does not measure native sampling, GPU time or total allocations.
- Add Web motion paths with tangent orientation, rotateX/Y with explicit parent CSS perspective, and one outer zero-spread shadow with color/radius/offset channels (#380, #381, #382). Android elevation/translationZ remain native-specific; projective baselines and 3D FLIP are unsupported.
- Include reviewed native/browser recordings in EN/PT/ES/ZH guides, 60 Web playground experiments, 1,776 unit tests, packed consumers, native builds and cross-browser acceptance. Linux audio checks use real decoding/playback through a clocked virtual output.
- Keep physical pointer-accessory acceptance, physical iPhone silent-switch behavior and further inspector/performance validation on newer Android hardware open. The old ASUS device is compatibility evidence only. Latency/PSS work (#405, #406) remains deferred; this release makes no general CPU/PSS, presented-frame latency, blocked-JavaScript or Reanimated superiority claim.

## 0.1.0-rc.11.1 (2026-11-06)

- Publish matching core and optional native packages with the native composition additions from #418. Rebuild native applications after upgrading, including the new Android gradient-text helper.
- Add retained scope resources and Vue `useShape()` ownership, with drawing lifetime independent from playback, KeepAlive suspension and unmount cleanup (#410).
- Add `motionBehaviors()` for priority, interruption, conditions, exclusions and restoration to rest (#407), plus the optional `/rig` entry with `rig2d()` for articulated native parts, sockets, rotation limits and pose blending (#408).
- Add `gradientText()` for native Label gradients and moving light on iOS and Android, preserving accessible text and reduced-motion fill (#409). Formatted spans remain unsupported.
- Add `withTimelineCues()` for named effects on an existing playback clock, with cancellation and late-delivery policy (#411). Effect callbacks still run in JavaScript; audio remains application-adapted.
- Include reviewed English recordings from physical Android and the iOS simulator, embedded in all four documentation languages. Latency and process-memory investigations (#405, #406) remain deferred technical debt; their experimental branch is not included, and this release makes no new CPU/PSS or blocked-JavaScript performance claim.

## 0.1.0-rc.11 (2026-11-03)

- Publish matching core and optional native packages. Rebuild native applications after upgrading to include the updated Android playback and shader helpers. Web APIs remain experimental.
- Add optional Angular, React NativeScript, Svelte Native and Solid adapters with native lifecycle acceptance, and native acceleration, linear acceleration, gyroscope and magnetic-field sources with explicit units and shared acquisition (#384). Include complete gallery, sheet and recycled-list recipes, mobile Web keyboard fixes, element-relative scroll ranges and actionable surface conflict diagnostics.
- Reduce Android sampled playback work and release settled animation data (#387). Move audit report export work off the application runtime and retain reproducible CPU/PSS profiling (#393). This does not introduce a general RenderThread backend or remove the NativeScript main-thread blocking limitation.
- Add native spring/scroll inputs for image shader parameters, reversible liquid masks, resize continuity and silent local iOS video textures (#392). Preserve interruption, pause state and resource cleanup; Android/Web video, streaming and audio are outside this release.
- Include repeated physical Android measurements of frame latency and opt-in V8 memory profiles, with raw evidence and reviewed recordings (#395). The memory-saving profile remains a benchmark option, not an application default: its lower PSS trades off allocation throughput and does not eliminate frame stalls. Results from one device and the emulator comparison do not establish a universal advantage over Reanimated or Flutter.
- Preserve reviewed native/browser recordings and platform limitations in English, Portuguese, Spanish and Simplified Chinese documentation. Allow tagged npm publication through the release workflow before creating a GitHub release.

## 0.1.0-rc.10 (2026-11-03)

- Publish matching core and optional native packages with the four Web capability batches below and native Core ScrollView composition adapters. Rebuild native applications to include the new header/reorder helpers. Web APIs remain experimental; Mavis adoption and physical-device stable acceptance remain separate.
- Add Web gradients, shimmer/loaders, circular reveal/conceal, text entrance and rolling values (#352–#357, #358). Preserve scoped ownership, interruption, reduced motion and cleanup. Add native `scrollHeader(ScrollView, ...)` and `reorder(LayoutBase, ...)` for existing mounted-row compositions, with anchored updates, guarded refresh and native interaction/accessibility actions (#348, #349).
- Add bounded Web particles/confetti, controlled blur, filled shapes/path morphing, liquid displacement, ripple, pointer distortion and dissolve (#359–#364, #365). Preserve actual image ownership, replacement, reverse/cancel behavior and browser fallbacks.
- Add Web keyboard geometry/following, bottom sheets, interactive dialogs, asynchronous shared navigation, bounded circle physics and application-owned icon effects (#366–#371, #372). Reuse portable geometry/physics and existing gesture/scope lifecycle handling; preserve held icon scale across lifecycle refreshes.
- Add finite Web gravity in `animate()`, opt-in haptic requests/cues, demand-driven rotation/gravity sensors, controlled browser glass, interactive route return and complete shared gallery entries with stable keyed virtualized thumbnail resolution (#373–#378, #379). Preserve interruption velocity, explicit device permissions/availability, screen-orientation remapping, cancellation, deleted-item focus fallback and scoped cleanup. This advances #117 without closing its remaining native physical-device acceptance.
- Include reviewed native and browser recordings in English, Portuguese, Spanish and Simplified Chinese documentation, with explicit hardware/rendering limitations. Validate 1,665 unit tests and 1,041 browser cases (12 existing skips), packed consumers, portable/native sensor and physics math, and iOS/Android native CI.

## 0.1.0-rc.9 (2026-11-02)

- Publish matching core and optional native packages with Web gestures, image zoom, coordinated scroll/refresh, interactive reorder and expanded retained native paint. Rebuild native applications to include the updated compiled helpers.

- Extend native retained spring paint to border/text colors, border widths and independent corners (#346). Preserve live background/radius when another border channel rebuilds Core paint; add native lifecycle/ownership checks and reviewed iOS/Android recordings. Rebuild native apps after upgrading.
- Cancel Web shared transitions when destination geometry changes even if WebKit does not deliver ResizeObserver notifications. Observe host style/class geometry changes without a permanent frame loop.

- Add Web inertial/value drag, composed pan/pinch/rotation, image zoom with cancellable dismissal, nested gesture/scroll coordination, collapsing headers with anchored refresh, and interactive keyed reorder (#340–#345). Reuse portable solvers, context scheduling and ownership; preserve RC.8 spring-return defaults and application transforms. Include scope controls, keyboard paths, browser/native recordings and Mavis adoption follow-ups.
- Correct explicit spring velocity normalization for Web motion values and preserve momentum when a spring returns to the same value. This prevents a refresh or gesture handoff from multiplying its release velocity by the animation range.

## 0.1.0-rc.8 (2026-11-02)

- Publish matching core and optional native packages with Web orchestration, controlled SVG drawing, deferred Vue/Nuxt attachment, keyed item entrances and horizontal scroll. Fix paused native motion-state replacement in TypeScript; compiled native helpers are unchanged from RC.7.

- Wait for actual DOM insertion in Vue Web setup and enter hooks, and add an SSR-safe `createViewportEnterDirective()` for Nuxt out-in/Suspense branches (#334). Preserve imperative mounted-target validation and cancel pending observers on ref/lifecycle changes.
- Add identity-aware Web `animateItems()` for changing/recycled rows, with collection updates, explicit once-history eviction and scoped cleanup (#336). Extend scroll values/linked playback to horizontal LTR/RTL sources with normalized logical offsets and equivalent ScrollTimeline/scheduler behavior (#337).
- Fix native `motionStates()` completion when a participant is detached/unloaded and replaced while paused (#338). Replacements join the active completion barrier, resume correctly and retire only the former participant's owned channels. Include native regression tests and reviewed iOS/Android runtime recordings.

- Add owned Web SVG stroke drawing with measured/pathLength geometry, normalized keyframes, interruption/reversal, playback controls, progress observation, geometry refresh, reduced motion and scope cleanup (#333). Replace application-specific CSS drawing timers while keeping host SVG markup and framework choreography. Reuse the portable native path validator and document native/browser recordings.

- Add direct Web numeric-value playback with additive layers, finite playback progress, velocity/friction/snap decay, sequences, imperative timelines and named motion states with replaceable references (#327–#332). Reuse portable scheduling/transition rules and existing context clocks; preserve independent channels and scope/Vue cleanup. Include three-browser conformance, packed imperative/Vue/SSR/native consumers and reviewed browser/native-reference recordings in four languages.

## 0.1.0-rc.7 (2026-11-02)

- Publish matching core and optional native packages with Web paint/layout/scenes, owned input and Vue lifecycles, shared transitions and integration diagnostics. The native runtime is unchanged from RC.6; rebuild native applications after upgrading to keep installed packages aligned.
- Publish the four-language showcase with reviewed native examples and Orbit-backed app submissions (#319).

- Add Web child resource scopes, bounded pointer followers, viewport entrances with owned observers/stagger, and continuous Vue setup with ref replacement, borrowed contexts and KeepAlive cleanup (#314–#317). Reuse existing values, springs, playback and the shared scheduler; preserve unrelated channels and component press.
- Respect top-layer modal/popover geometry for Web drag and FLIP, accept identity ancestor transforms, and release closed-dialog surfaces safely (#320). Keep invalid affecting transforms explicit and leave focus/selection/dismissal with the host application.
- Add Web shared-layout identities with inert presentation copies, interruption/reversal, missing-target results, reduced motion and owned cleanup (#321); executable drag-return, intrinsic-panel and keyed-list recipes (#322); and opt-in bounded ownership/interruption/resource diagnostics without polling (#323). Include three-engine checks, packed consumers, reviewed browser/native-reference footage and four-language documentation. Mavis adoption and full parity #236 remain separate.
- Extend experimental Web playback with shared OKLab colors, independent border sides and elliptical per-corner radii (#308, #309), plus continuous color/decoration bindings driven by the existing value graph (#310). Preserve partial ownership, application/press composition, controls, reduced motion and authored-style cleanup.
- Add Web `animateSize()` for real numeric/auto width and height with content reflow, interruption, pause/resume and normal Grid/Flexbox allocation (#311), and direct-child `animateLayout()` for position/size FLIP, entry, reorder and interruption (#312). The Vue DOM adapter exposes both operations with scope cleanup.
- Add Web `seekableTimeline()` with element and numeric-value tracks, nested offsets, paused endpoint rewind and independent channel replacement (#313). Keep eligible element playback on WAAPI and numeric observation on the shared scheduler. Include real browser and packed-consumer checks, native references and reviewed recordings in four documentation languages. Full Web/native functional parity remains tracked in #236; Mavis adoption is separate (#191–#194 in its repository).

## 0.1.0-rc.6 (2026-11-02)

- Publish matching core and optional native packages with four native extensions and experimental Web continuous motion, mappings, geometry refresh and scroll. Rebuild native applications after upgrading. Mavis adoption remains a separate integration task.

- Add experimental readonly numeric Web mappings with bounded mapping/follower chains (#302), explicit or observed surface geometry refresh that preserves ownership and playback (#303), and vertical scroll values/declarative playback with capability-detected ScrollTimeline and shared-scheduler fallback (#304). Includes partial channel replacement, press composition, reduced motion, lifecycle cleanup, real browser tests, packed consumers and recordings. Mavis adoption is tracked separately.

- Extend retained native `springValue()` bindings to solid `backgroundColor` and uniform `borderRadius` (#297, #301). Native mappings use premultiplied OKLab colors with alpha and bounded radius writes, preserving transform composition, external style ownership and lifecycle cleanup without a JavaScript observer per frame.
- Add `seekableTimeline()` for finite declarative native scenes (#298, #301): explicit view/numeric-value tracks, overlapping and nested descriptors, named view layers, paused endpoint rewind and per-channel takeover. Playback uses native clocks; callbacks, haptics and live followers remain outside the seekable contract.
- Support real `animateSize()` transitions for direct children of non-wrapping row/column FlexboxLayout (#299, #301). Text reflows and siblings participate in real layout; the animated main-axis child requires `flexGrow=0` and `flexShrink=0`. Replacements inherit current velocity on shared axes, while parent allocation and cross-axis stretch remain authoritative.
- Add native body-to-body springs through `PhysicsOptions.springs` and `world.spring()` (#300, #301): center-to-center elastic forces, mass-aware damping, optional guides and velocity-preserving replacement. The bounded world supports at most 32 links and four per body; removing an endpoint disposes its linked world. Includes compiled solver checks, iOS/Android native validation and reviewed recordings in four documentation languages. Rebuild native apps after upgrading.
- Add experimental Web numeric motion values/bindings, a demand-driven context scheduler, analytic springs following changing inputs, and one-pointer 2D drag with velocity-preserving finite WAAPI snap (#293–#295). Live bindings use per-frame composition only on their surface; unbound finite surfaces retain WAAPI. Includes cancellation, reduced motion, lifecycle cleanup, packed consumers and browser/native-reference recordings. Mavis integration remains separate.

## 0.1.0-rc.5 (2026-11-01)

- Publish matching core and optional native packages. Rebuild native applications after upgrading for the scroll-header and accessibility helpers. The Web entries remain experimental; the Mavis component migration and shared application-animation proof are still tracked separately in #236.
- Add the experimental `@rafaelaugusto/jolt/web` entry with framework-independent finite WAAPI playback: 2D transforms, opacity, fixed-target springs, tweens/keyframes, compatible presets/stagger, controls, per-channel interruption and cleanup (#279–#283, #287–#290). It uses the portable TypeScript compiler without installing NativeScript or a framework; imports are SSR-safe and dependencies are verified through actual tarballs.
- Add composable Web pointer/keyboard press and the optional `@rafaelaugusto/jolt/web/vue` adapter for declared DOM refs, enter/leave cancellation and scope disposal (#283–#285, #290, #291). Application scale and press contributions coexist. Document the Chromium/Firefox/WebKit matrix, preparation/allocation limits and a Chromium presentation trace during main-thread blocking; these are not universal GPU or mobile frame-rate guarantees.
- Fix Android presentation after removing a feedback layer during release (#286, #291). Commit the settled channel even when its NativeScript model value is unchanged, without resetting unrelated channels, a moving base or other layers. Preserve iOS behavior, with native presentation checks and a failing Android negative control.
- Preserve scoped playback through app background/foreground (#273, #274): pause before temporary root unload and resume the same handles, while keeping manual/KeepAlive suspension independent. Stopped, reset, disposed and already-paused work does not restart.
- Add native `scrollHeader()` pull-to-refresh for the supported Core ListView/ScrollHeaderSurface adapter (#116, #278): one pending request, error/retry, current-anchor commits, reduced motion and lifecycle cancellation. Demo data is bundled; arbitrary refresh wrappers remain unsupported.
- Preserve screen-reader focus and activation in scroll headers and gallery returns, including recycled/deleted targets and enlarged text (#116, #117, #275–#277). Evidence includes real VoiceOver on an iPhone and TalkBack on an Android emulator; broader physical-device performance and acceptance remain open.

## 0.1.0-rc.4 (2026-10-31)

- Publish matching core and optional native packages with 74 preview examples in four languages. Rebuild native applications after upgrading: the live nodes gained summed sampled inputs on both platforms, and the Android shape, gradient and blur clocks are rebuilt on resume.
- Compose rolling windows on native live nodes (#260): endless layers and motion-value runs whose periods share no loop under 30 seconds, and finite compositions longer than four seconds, play on a native composer instead of being resampled into four-second tracks for every bound property. On the same phones before and after, boundary submissions went from 384 to 0 and the worst callback gaps for 64 views with three properties from 437–679 ms to 17.5 ms on an ASUS Z017DC and from 100–141 ms to 17–27 ms on an iPhone 17 Pro; both full matrices are accepted. The iPhone composer costs 12–14% of one core for 192 bindings; an app binary without the native classes keeps the sampled windows.
- Continue Android shapes, gradients and blur from the paused time on resume (#264): the native clock is rebuilt after a seek instead of resumed, which Android shifted by the pause duration. The shape audit pauses a stroke mid-flight on both platforms.
- Place the bottom sheet by the host's safe-area insets in DIPs (#267): Core reports them in device pixels on iOS and already lays a host's children out inside them. The panel ignores Core's own adjustment, extends under the home indicator with padding when the host leaves that edge reachable, and ends at the keyboard. The demo gains full-window and edge-to-edge variants with native checks and an iOS recording.
- Offer only the handle actions a stop can take (#268): Expand and Collapse follow the selected stop, Dismiss stays while the sheet is dismissible, and `accessibility.value(point)` formats the spoken value, with none for a single stop.

## 0.1.0-rc.3 (2026-10-31)

- Publish matching core and optional native packages with 74 preview examples in four languages. Rebuild native applications after upgrading. Physical-device acceptance remains open for the gallery, scroll composition and sensors; composition-window rebuild cost is tracked in #260.
- Create shapes before the view loads (#254): `shape()` attaches when the view loads, with the frame it holds at that point, and an animation requested before that starts once the surface attaches. Export `toView()`. The shape lab creates its surfaces on mount, with native audits and launch recordings on both platforms.
- Accept NativeScript-Vue component instances as targets through their `$el` (#255), and describe an unsupported target without stringifying it.

- Complete the bounded physical binding/layer audit (#242) with OS-input-to-native-pose onset, calibrated delay controls, process allocator snapshots and 15 repeated mount/unmount cycles on each phone. Preserve failed/inconclusive attempts and prior diagnostic failures, enforce evidence with offline negative controls, and document workload guidance in four locales. These measurements do not establish input-to-photon latency, universal capacity or unbounded leak freedom.

- Build Android numeric keyframe tracks in one native call (#242), retaining the prior path for older app binaries. Preserve native interpolation, units and playback controls, with on-device equivalence checks and physical workload evidence. Rebuild Android to use the optimization.

- Record physical Android binding/composition observations for #242: all 22 workloads and 66 trials, with 20 verified workloads and two retained sparse-window failures, plus four automated real-input checks. Label unavailable pre-29 thermal telemetry explicitly and allow collection to resume without restarting the app. Preserve existing recordings and document the evidence in four locales. No production animation change; capacity, sparse-window diagnosis, presentation/input latency and heap acceptance remain open.

- Complete the initial rotation/gravity physical acceptance for #114: Android lifecycle and intervals, real iPhone/Android recovery after controlled native service failures, process-cost observations, raw traces and offline negative controls. Reuse the reviewed physical recordings in all four guide locales. No production API/runtime change; deferred sensor types are tracked in #256. Calibrated axis accuracy, presented-frame latency, battery and sustained capacity are not established by these checks.

- Measure existing binding/layer workloads on a physical iPhone and validate them on an Android emulator (#242), with real input, raw evidence, bounded offline checks and reviewed recordings in all four guide locales. Document composition-window costs and cleanup; physical Android capacity, presented-frame/input latency and heap-allocation acceptance remain open. No public API or library runtime change.

- Add `interactiveModal()` to the optional interactive-navigation entry (#26): custom full-window iOS modals follow a downward native pan and settle with Jolt spring physics. Preserve Core/Vue ownership on cancellation, queue an early close, coalesce duplicate requests, respect gesture gates and Reduce Motion, and release native resources on close/disposal. Include simulator input/lifecycle evidence and reviewed English recordings in all four guide locales. Verified with Core 9.1.3 and NativeScript-Vue 3.1.2; rebuild the native app. Native sheet detents, popovers and scroll-to-dismiss handoff are outside this API.

- Make the gallery reference fit enlarged system text (#117): measure its chrome, wrap titles and controls, and bound the scrolling control panel while keeping a separate photo gesture viewport. Opt into iOS Dynamic Type and refresh retained Android SP sizes after configuration changes. Add simulator/emulator text, zoom, rotation and return evidence plus reviewed recordings in all four guide locales. Physical-device and screen-reader acceptance remain open.

- Preserve collapsed scroll-header rows below a growing compact title or pinned section (#116), enforce the iOS native viewport clip, and use an exact Android item/offset target for animated scrolling. Update the reference layout for large system fonts and long titles, with native simulator/emulator checks and recordings in all four guide locales. Rebuild the native app; physical-device and screen-reader acceptance remain open.

- Validate sensor sampling intervals on a physical iPhone (#114): twelve windows cover `auto`, 16/33/100 ms, shared acquisition at different rates, binding removal, resumption and disposal. Add the captured trace, 22 offline negative controls and a reviewed English recording in all four guide locales. This confirms existing native behavior; broader physical acceptance remains open.

- Validate real Core Motion rotation/gravity on a physical iPhone 17 Pro (#114), including shared acquisition, pause/Reduce Motion, background recovery, repeated screen disposal and native commit counters without steady-state JS callbacks. Add the physical trace, offline negative controls and a reviewed English recording in all four guide locales. Android physical evidence and broader axis/access/performance acceptance remain open.

- Validate sensor background/resume and repeated screen reentry (#114) on iOS Simulator and Android emulator. Add fresh lifecycle observations, strict continuity/cleanup verification and reviewed English recordings in all four guide locales. This confirms existing sensor behavior without changing the public API; physical acquisition and performance acceptance remain open.

## 0.1.0-rc.2 (2026-10-29)

- Publish matching core and optional native packages with 74 preview examples in four languages. Rebuild native applications after upgrading. Physical-device acceptance remains open for the gallery, scroll composition, sensors and binding/layer capacity.
- Preserve Core ListView scroll anchors through asynchronous remeasurement, unload/reload and rotation on iOS/Android (#116); include lifecycle and reentry evidence.
- Add Spanish and Simplified Chinese documentation and refresh the homepage demonstrations.

- Validate the Android gallery lifecycle (#117) with actual zoomed rotation, Home/resume, fresh gestures and repeated shared returns. Add reproducible native observations, an offline verifier and a reviewed English recording in all four guide locales. This audit confirms the existing behavior; broader gallery acceptance remains open.

- Fix layered `press()` release/cancellation on a nonzero translation or non-unit scale: restore only the press contribution to neutral and clear it when the effect is removed. Catch compiled view-layer tracks up after native keyframe allocation so preparation time does not shift their phase. Consolidate #152 with real iOS/Android input evidence and four-language execution-path documentation; physical-device capacity measurements remain in #242.

- Preserve the iOS interactive navigation owner across NativeScript's temporary background unload (#26). A held return cancels without changing history; after resume, the same Jolt transition accepts another gesture. Frames or routes actually removed are still cleaned up. Add native suspension/rotation evidence and reviewed recordings in all four documentation locales.

- Add opt-in native spring dragging to `physicsWorld()` (#238): a pointer moves a temporary spring anchor while the body retains finite mass and collision response. Release preserves simulated body velocity for snapping or the resting attachment; cancellation restores the previous dock and clears velocity. Includes a four-language preview, real iOS/Android interaction audits and recordings. Rebuild the native application.

- Consolidate the three delivered physics milestones from #39: finite gravity, native circle collisions, and fixed-point attachments/release snapping. Correct their status across all four documentation locales and index the existing native evidence. The opt-in pointer spring extension is included in this candidate (#238).

## 0.1.0-rc.1 (2026-10-26)

- Start the 0.1.0 release-candidate phase with matching core and optional native packages and 73 preview examples in English, Portuguese, Spanish and Simplified Chinese. Freeze the feature scope; focus subsequent candidates on fixes, compatibility and physical-device acceptance. Rebuild native applications after upgrading from beta.18.
- Keep the declared platform/adapter limits. Physical-device validation for the gallery, scroll composition and sensors remains open in #117, #116 and #114 before stable acceptance; simulator recordings do not establish device performance. Additional frameworks, shader effects, sensor types and general physics remain later work.

- Add optional `@rafaelaugusto/jolt/glass`: native iOS 26 glass containers and surfaces that merge through existing transform playback, with ordinary blur on older iOS and unchanged layouts on Android. Include the four-language Better as one preview, native lifecycle checks and English recordings in both guides.
- Add optional `@rafaelaugusto/jolt/blur`: animated native material intensity on iOS and content blur on Android 12+, with interruption, playback/lifecycle controls and a no-effect fallback. Include the four-language Soft focus preview and English recordings in both guides. Rebuild both platforms to load the helpers.

- Add optional `@rafaelaugusto/jolt/shapes`: native SVG stroke drawing and compatible-path morphing on iOS/Android, presentation-based interruption, playback controls and lifecycle cleanup. Include the 71st four-language preview and English native recordings in both guides. Rebuild Android to load the compiled renderer.

- Extend native circle physics with fixed-anchor springs, velocity-aware release snap points, native tether drawing and `attach()` / `snapTo()` commands. Preserve collisions, cancellation, bounds, sleep and lifecycle ownership. Include the 70th four-language preview and English iOS/Android recordings in both guides. Rebuild the native app; body-to-body joints and general constraints remain outside this #39 milestone.

- Add optional `@rafaelaugusto/jolt/physics` for up to 16 native circles: pair/wall collisions, native drag/release, impulses, bounded fixed-step work, sleep and lifecycle cleanup on iOS/Android. Include the four-language **Better together** preview and English native recordings in both guides. Rebuild the native app. General physics remains tracked in #39.

- Add `{ type: 'gravity' }` for finite ballistic fall and bounce on translations and motion values, with native sampled playback, exact impact seams, inherited velocity and existing playback/scope controls. Include the localized **A softer landing** preview and real iOS/Android recordings. Circle collisions use the optional physics entry; broader physics remains in #39.

- Add optional native rotation/gravity sources through `@rafaelaugusto/jolt/sensors`, with shared hardware subscriptions, demand-driven collection, frame coalescing, quaternion/interface coordinates, scope lifecycle and native spring bindings. Add the localized **Move the light** preview and explicit native sensor test-input playback. Physical-device sensor/performance validation and other sensor types remain tracked in #114.

- Translate the preview into Spanish and Simplified Chinese, including catalog/search, controls, accessibility, status text and the map illustration. Extend automatic phone-language selection and the saved language picker to four languages.

- Add `scrollHeader()` for flat Core ListView: a measured collapsing hero, native parallax/title handoff, pinned section, anchored resizing/insertion and lifecycle cleanup. Include the 66th bilingual preview and real EN/PT iOS/Android recordings. Fixed data rows plus a spacer are the initial supported adapter; physical-device acceptance remains open in #116. Rebuild the native app.

- Added a connected gallery recipe combining native photo zoom/dismiss with current-cell returns. `entry.returnToSource()` captures held/clipped image poses and translation velocity before routing; the 65th EN/PT preview demonstrates the complete interaction with real iOS/Android recordings.

- Resolve shared return targets by stable item key after scrolling, recycling and reordering, with bounded async preparation, cancellation, deleted-item fade and current-item accessibility focus. Add a Core ListView adapter, the 64th bilingual preview and real EN/PT native recordings. Android resolves the live destination after system commitment; iOS defers the shared pair until ready. Rebuild the native app. Physical-device gallery acceptance remains open in #117.

- Add optional `sharedNavigation()` for programmatic image/plain-card transitions between pages in one NativeScript Frame, with native geometry and crop interpolation, rounded clipping, scoped tags, bounded fallback and cleanup.

- Add `sharedNavigationEntry` in the optional shared-navigation entry: native interactive image/card return on stable iOS and Android 14+ pages, cancellable gestures, guarded single commits, bounded snapshots and lifecycle cleanup. Include the 63rd bilingual preview and real EN/PT iOS/Android recordings. Rebuild the native app. Combine with the current-cell resolver and connected gallery included in this candidate.

- Add optional `@rafaelaugusto/jolt/predictive-back` for Android 14+: system-owned edge progress and commit decisions, native Jolt spring settlement, one guarded application commit, reduced motion and lifecycle cleanup. Include the 62nd bilingual preview, real Android recordings and a tracked demo manifest opt-in. Rebuild the native application.

- Add optional `@rafaelaugusto/jolt/interactive-navigation` for iOS Frame pages: native edge-swipe progress, cancellable return and velocity-preserving Jolt spring completion through Core's existing delegate. Include router integration, nested-entry cleanup, reduced motion, the 61st bilingual preview and real iOS recordings. Rebuild the native app. Use shared navigation for image/card morphs and the separate predictive-back entry on Android; arbitrary modals remain unsupported.

- Stabilize native curve sampling checks by waiting past NativeScript's initial macrotask and two display callbacks before reading a held presentation. Preserve the 0.28-DIP assertion and negative controls; add bounded cancellation/timeout tests and structured seek diagnostics to native CI reports. Animation drivers and curve generation are unchanged.

## 0.1.0-beta.18 (2026-10-25)

- Publish matching core and optional native packages with 59 bilingual preview examples and reviewed iOS/Android recordings. Rebuild the native application after upgrading.

- Add the optional development-only `@rafaelaugusto/jolt/inspector` entry: read-only view selection, property ownership/timing, binding graphs, bounded native observation batches, explicit finite-playback scrubbing and reproducible spring tuning. Include the 59th bilingual preview, native overhead/cleanup checks and real iOS/Android recordings. Rebuild the native app for the new dormant probe classes.

- Adapt numeric native keyframes to property error budgets. Use analytical spring/decay bounds, preserve authored seams, cap setup work with an explicit fallback, and keep settlement, interruption velocity and sequence arrival unchanged. Include the bilingual curve comparison, dense-reference/native benchmarks and iOS/Android videos.

- Complete scroll-to-sheet interaction replay with an independent headless contract and the production native consumption policy on iOS/Android. Capture numeric OS contacts, check both owners and cancellation, preserve fractional Android deltas, audit disposal and reject an intentionally wrong scroll checkpoint. Extend preview 57 with EN/PT controls and reviewed videos; reuse the existing native CI group. Rebuild the native app.

- Add optional development interaction traces and controlled-clock replay under `@rafaelaugusto/jolt/testing` and `/testing/native`. Cover interrupted springs and cancelled drags, native presentation tolerances, cleanup, deterministic seeds and failure plots. Preserve incoming spring velocity at the exact handoff instant. Include the 57th bilingual preview, native recordings and a bounded group in the existing native CI.

- Add the optional `@rafaelaugusto/jolt/shared-layout` entry for stable identities within one page: native image/container snapshots, window-relative geometry and corner clips, content crossfades and rapid reversal. Include lifecycle/fallback cleanup, Reduced Motion, the 56th bilingual preview experiment, and real iOS/Android recordings. Rebuild the native app.
- Defer the Android preview’s initial system-appearance lookup until its Application context is available on cold launch.

## 0.1.0-beta.17 (2026-10-24)

- Add the optional `@rafaelaugusto/jolt/bottom-sheet` in-page recipe: native drag/scroll handoff, content and percentage snaps, spring interruption, keyboard following, backdrop/back dismissal, accessibility actions and lifecycle cleanup. Include real iOS/Android recordings and English/Portuguese guides. Native contact callbacks require rebuilding the app.
- Add optional iOS SceneKit environment-intensity and typed shader-modifier uniform adapters. Support scalar/vector schemas, native playback, shared value bindings, per-uniform ownership and source invalidation. Include a real native demo, recording and EN/PT guides; requires rebuilding the matching optional native plugin.

- Add the optional `@rafaelaugusto/jolt/reorder` entry for flat vertical Core ListView lists with variable heights: native long-press snapshots, neighbour springs and edge autoscroll through recycled cells, stable keys and one application-owned commit. Include cancellation/removal/resize handling, Reduced Motion, native accessibility actions, Option/Alt+arrow commands and real iOS/Android recordings. Rebuild the native app.
- Redesign the Jolt preview with an animated splash, 55 examples, English/Portuguese selected from the device or in-app settings, and light/dark/system appearance. Preserve a native root during Android startup.
- Update the iOS CI runner to overlap simulator first boot with setup and compilation, and bound launch diagnostics. Remove the obsolete GitHub Pages deployment workflow.
- Include English/Portuguese guides and reviewed native recordings for the new features, with native validation reports for bottom sheet, SceneKit shader inputs and reordering.

## 0.1.0-beta.16 (2026-10-23)

- Add the optional `@rafaelaugusto/jolt/gestures` entry with `GestureSurface` and `gestures()`: simultaneous native pan/pinch/rotation, single/double-tap arbitration, axis thresholds, pointer rebasing and handoff with a descendant vertical Core ScrollView. Read-only outputs bind to views and live spring followers; native settling preserves release velocity and supports updated bounds, cancellation and scope cleanup. Include six reviewed iOS/Android recordings and English/Portuguese guides. Rebuild native apps; third-party list adapters and arbitrary external recognizer graphs are not included.
- Preserve the layout origin of iOS views with a nonzero initial live binding when NativeScript lays out or resizes them. Add a native regression that measures their actual location.

- Add `springValue()` with retained native position/velocity, follower chains, numeric mappings, transform/opacity bindings and named layers. The live path uses native display callbacks; fixed-target animations retain their existing playback path. Include scoped cleanup, rest/wake behavior, reduced motion, bounded delayed-frame integration, native checks and reviewed iOS/Android demo recordings in English/Portuguese guides. Rebuild the native app to include the new core classes.

- Add a native CI gate with production JavaScript on iOS simulators and Android emulators: 11 behavior groups, 20 real-size checks and a deliberate geometry failure that must be detected.
- Refresh the website, installation instructions and English/Portuguese guides with eight new reviewed native recordings.

## 0.1.0-beta.15 (2026-10-23)

- Add `animateSize()` for real width, height and intrinsic `auto` transitions in StackLayout/GridLayout, including inside ScrollView. Text reflows and neighboring controls follow the actual bounds. Support combined axes, content changes, interrupted retargeting, pause/resume, hold/restore cancellation, motion scopes and Reduced Motion. This API performs JavaScript measurement/layout on the UI thread each frame; existing `animateLayout()` keeps its FLIP behavior.
- Add the iOS `sceneKitFieldOfView(camera)` adapter for perspective camera angles, with native playback, motion-value bindings, timeline coordination, ownership validation and lifecycle cleanup. Requires matching core/native beta.15 packages and a native app rebuild. Orthographic/custom projections are unsupported; native writes share the main thread.
- Add an SVG opacity/rotation reproduction and regression evidence for iOS. The reported neighboring-image copies were not reproducible in the tested scenarios; this release does not claim a driver fix for that report.
- Include four inspected native recordings with English/Portuguese guides and validation reports. Refresh the website's release highlights, installation instructions and execution-cost descriptions.

## 0.1.0-beta.14 (2026-10-22)

- Add Android haptics at spring arrival or explicit playback points, respecting system/view feedback settings, pause/resume, seek, interruption, reduced motion and Animator duration scale. Native timing markers dispatch discrete JS boundary callbacks; there is no haptic frame loop. Styles depend on device hardware and are not calibrated intensity levels.
- Bind gradient angle, center, radius, colors and stops to motion/derived values and observable playback on iOS and Android. Share source timing, support scalar layers and scope lifecycle, and extend the Vue directive. Native playback uses bounded sampled windows; setup, gestures and window rebuilds still use JavaScript.
- Add native Android `particles()` and `confetti()` with circles, rings and rectangles, continuous/finite emission, gravity, spin, resize and window-relative bursts. Native simulation and cleanup require no per-frame JS callback. Preserve touch input, cancel on background/unload/reduced motion, and respect disabled Android animators. Rebuild Android apps to include the bundled Java classes and bridge metadata.
- Add five iOS SceneKit adapters in `@rafaelaugusto/jolt/native`: light intensity/color, material transparency and solid diffuse/emission colors. Support common playback, shared motion-value bindings, scalar charge layers, timeline controls and explicit scope lifecycle. Validate native targets/contents, preserve shared-property ownership and disable implicit SceneKit actions. Install matching `@rafaelaugusto/jolt-native` beta.14 and rebuild; camera FOV, textures and Android 3D renderer adapters are not included.
- Document native execution and lifecycle limits, including UI-thread contention, gradient sampling windows, hardware-dependent haptics and SceneKit model-value reads. Add eight new inspected recordings and refresh the iOS haptics recording, with English/Portuguese guides and physical Android, emulator and iOS simulator validation reports.

## 0.1.0-beta.13 (2026-10-22)

- Observe motion values and their numeric/color derivations with `subscribe()`, using one shared observation clock and opt-in JavaScript callbacks. Add scope-owned subscriptions and document how they differ from native view bindings.
- Add named additive layers to scalar motion values, preserving the base animation while a pulse or offset runs. Compose before derived mappings, preserve short pulses over long animations, and keep bound views aligned with the source clock.
- Accept descending input ranges in `to()`, including numeric/color mappings and chained derivations, with defined duplicate-stop behavior and clearer validation.
- Add `playbackProgress(animation)` to derive values, bind views or subscribe to an existing finite animation's progress without an application polling loop.
- Add `timeline()` to pause and resume views, motion values, image effects, nested timelines and native properties together, including pending and overlapping steps. Motion-value animations now expose playback controls. Arbitrary whole-timeline scrubbing remains unsupported.
- Add the optional `@rafaelaugusto/jolt/native` entry and `@rafaelaugusto/jolt-native` runtime package for registered external native properties. Include MapKit coordinate/camera adapters, Android MapLibre coordinate/camera adapters, and SceneKit node/camera position and orientation. Install the optional package and rebuild the native app to use them; MapLibre remains a separate app dependency and SceneKit is iOS-only.
- Preserve explicitly paused iOS view/image animations through the temporary root-view unload caused by backgrounding, while keeping normal navigation cleanup.
- Document the rolling-label height investigation: explicit `rows="auto"` fixes the model's implicit GridLayout row constraints; the rolling engine did not cause the inflated height.
- Add thirteen inspected native recordings across iOS and Android, plus native playback/binding/lifecycle checks and English/Portuguese guides. Native property setters remove per-frame JavaScript callbacks but still share the UI thread; opted-in subscriptions execute in JavaScript.

## 0.1.0-beta.12 (2026-10-22)

- Add motion values: `motionValue(initial)` is a number that animates natively and drives every view property bound to it with `bind(views, bindings)`. `to(input, output)` maps it like React Native's `interpolate`, to numbers or colors. `animate()`, `set()` and `stop()` take a value, interruptions carry its velocity to every bound view, and a value outlives its views. Add `useMotionValue()` and `useBinding()` to `/vue`.
- Add layered motion on one property: `animate(view, keyframes, { layer })` plays on top of the property's other animations, translations and rotations adding and scale and opacity multiplying, and `stop(view, properties, { layer })` takes one layer away. While a property has layers they play as one composite native track. `drag()` works with layers.
- Add `scrollValue(scrollView, { axis })` and `useScrollValue()` in `/vue`: a ScrollView's offset as a value that bindings follow. A value at rest now writes its bound properties directly, one write per property per event.
- Add `drag(view, { axis, value })` to drive a motion value with a gesture instead of moving the view. The release plays natively on every bound view, and grabbing during a release or an `animate(value)` stops the value where it is.
- Let a per-property transition over a tween change only what it sets, so `opacity: { times }` keeps the main duration and easing instead of falling back to 300 ms. Options passed to a preset merge the same way, so a preset with a new duration keeps its rhythm. Over a spring, a property's transition still replaces the curve.
- Add the `quad`, `cubic`, `quart`, `quint`, `sine` and `expo` easings with `In`, `Out` and `InOut` variants, and lead the transitions guide with the 300 ms `easeOut` tween default.
- Let a `motionStates` transition set targets apart by name, so one controller can spring one target in while another tweens in later.
- Add the `v-gradient` directive and `motionScope().gradient()`, which removes the gradient with the scope.
- Keep iOS linear gradient bands square to the angle on views that aren't square, matching Android and CSS.
- Report the keyboard with `onKeyboard()` and move views with `followKeyboard()` on Android 7 to 10, from the window's visible frame and the keyboard's measured timing. Rebuild Android apps to include the new native classes.
- Accept a `[min, max]` range in `repeatDelay` to draw a new wait before each repeat. An endless loop draws sixteen and loops them natively, and every property and view of one `animate()` call shares the draw.
- Explain why a group that draws outside its bounds can't fade as one image on Android, and how to fade it as one by fading a larger container.
- Record demos for motion values, layers, scroll values, drag values, easing curves, per-target transitions, gradients, the gradient directive, the Android 9 keyboard and random pauses on the iOS simulator and the Android emulators.

## 0.1.0-beta.11 (2026-10-21)

- Add `gradient(view, options)` for native linear, radial and conic gradients behind a layout's children, with animated colors, stops, angle, center and radius on springs, tweens and repeats. Angles follow CSS and colors mix in OKLab. iOS uses a `CAGradientLayer` with Core Animation keyframes; Android uses a new native drawable and animator. Rebuild Android apps to include it.
- Keep motion state when a view is recreated: `motionStates` targets can start as `null`, `attach(target, view)` gives a new view the current state at once or joins the transition in progress, and `ref(target)` returns a stable callback for template refs.
- Add `origamiSpring({ friction, tension })` with React Native's Origami conversion and defaults, and a guide for coming from React Native Animated.
- Record demos for gradients, recreated views and Origami springs on the iOS simulator and the Android emulator.

## 0.1.0-beta.10 (2026-10-21)

- Add `set(target, values)` to apply values at once, stopping whatever animates those properties, so the next animation starts from them. Works with colors, decorations, several targets and views that aren't loaded yet.
- Export `reducedMotion()` and add `onReducedMotion(callback)` to read and watch the preference Jolt applies, following `configure()`, Reduce Motion's notification on iOS and a fresh check on resume on Android. Add `useReducedMotion()` to `/vue`.
- Add `onKeyboard(callback)` and `useKeyboard()` in `/vue`, reporting how much of the window the keyboard covers, its duration and a transition that moves in step with it: the keyboard's own spring on iOS, measured on the simulator, and the IME animation's sampled interpolator on Android 11+ through a new native observer. Rebuild Android apps to include it.
- Animate `followKeyboard()` on iOS: the keyboard notification's duration and curve arrive as plain numbers, and the view used to jump to its position instead of moving with the keyboard.
- Add `repeatDelay` to hold the end value between repeats, never before the first play or after the last, and at both ends with `repeatType: 'reverse'`. The wait is part of the native keyframes.
- Add `easeTrack: true` to run one `ease` over a whole keyframe track with straight lines between keyframes, like React Native's `interpolate`.
- Keep children that draw outside a fading Android container visible: skip the hardware layer for containers with `setClipChildren(false)` and turn off their overlapping-rendering buffer on Android 7+, so a glow larger than its container stays round during and after the fade.
- Move npm's `latest` tag along with each pre-release until a stable version is out.
- Record demos for the keyboard state, repeat delay, track easing and fade overflow, plus the guides that had no recording, in English and Portuguese, and require a recording for every visual change.

## 0.1.0-beta.9 (2026-10-19)

- Add `animateLayout()` and `motionScope().animateLayout()` for direct-child insertion, removal, reorder and resize using native FLIP playback. Preserve existing transforms, coordinate rapid changes, settle temporary offsets on cancellation, and retain newer animation owners. Include optional size scaling and opacity entrances, Reduced Motion, lifecycle cleanup, an interactive Vue demo and English/Portuguese guides. Recycled lists and retained exit animations remain separate work.
- Keep iOS interactive geometry correct when NativeScript assigns a new layout frame while a transform animates toward identity; remove instance hooks when the tracks finish.

## 0.1.0-beta.8 (2026-10-19)

- Add `interactionSurface()` to keep native touch geometry aligned with animated content. Opt-in iOS playback updates actual transforms/opacity through a shared native display link; Android keeps its existing native property driver. Preserve native controls, clipping and gesture delivery; support playback controls and cancellation. Enable it in the drag demo and add OS touch/lifecycle probes and English/Portuguese guides. Rebuild iOS apps to include the native helper.

- Add `drag()` and `motionScope().drag()` with axis constraints, bounds, velocity-based snap selection, rubberband, bounded decay, native release keyframes, callbacks, cancellation and reload/scope lifecycle. Add card/panel demos and English/Portuguese guides. Tracking uses synchronous JS pan updates; gesture composition and nested-scroll handoff remain separate work.
- Add `motionScope()` ownership for animations and subscriptions, pause/resume, recycling reset and idempotent disposal; add Vue `useMotionScope()` lifecycle integration.
- Add `motionStates()` with inferred names, absolute visual targets, coordinated interruption and cancellation, plus an upload/retry demo and English/Portuguese guides.
- Clean up active press feedback and older disjoint `v-animate` tracks at unmount without cancelling newer owners.

## 0.1.0-beta.7 (2026-10-19)

- Add native `imageEffect()` ripple, touch distortion and deterministic dissolve for raster images, with playback controls, lifecycle cleanup and reduced-motion fallback. Uses Metal on iOS and AGSL on Android 13+.
- Add optional native `zoomable()` photo gestures with focal pinch, double-tap zoom, bounded pan, dismissal intents, accessible programmatic controls and lifecycle cleanup.
- Coordinate image ownership across `liquid()`, `imageEffect()` and `zoomable()`; replacing an image controller disposes the previous one.
- Add the optional image lab and standalone photo viewer demo, including native gesture checks, transparent/mixed-aspect fixtures and English/Portuguese guides. Rebuild native iOS and Android apps after upgrading to include the new native classes.
- Bring the assistant demo to Android and expand the playground and demo recordings.

## 0.1.0-beta.6 (2026-10-17)

- Add `configure({ reducedMotion })` with `'user'` (default), `'always'` and `'never'`. With Reduce Motion on iOS or Remove animations on Android, translation, scale, rotation, paths, decorations and decay now jump to their end values while opacity and colors still animate; set `'never'` to keep the previous behavior. The iOS effects follow the same preference. Add the controls to the playground and English/Portuguese guides.
- Add `configure({ timeScale })` to slow down or speed up every engine animation on iOS and Android: durations, delays, stagger, sequence positions and spring time stretch together, keyframe density follows playback time, and interruptions keep the value and velocity on screen. Add speed controls to the playground and English/Portuguese guides.
- Add `rollTo()` to change a Label's number and roll only the digits that differ, aligned on the units digit, with a spring, optional stagger and an automatic or explicit direction. Play it with temporary glyph layers on iOS and a native span animator on Android, keep the final text and accessibility in the label throughout, and request tabular figures. Add a balance demo and English/Portuguese guides. Rebuild Android apps to include the native class.
- Animate text on Android with `animateText()`: spans that only affect drawing fade and lift each letter or word under one native animator, while the TextView keeps its layout, truncation, formatted-text spans and accessible text. Disabled animators skip the entrance like Reduce Motion. Rebuild Android apps after upgrading to include the native class.
- Add the `@rafaelaugusto/jolt/vue` entry for NativeScript-Vue 3: `v-animate` plays on mount and on value changes, `v-press` wraps `press()`, and `JoltTransition` animates children in and out through Vue's `BaseTransition`, keeping the element until the leave settles. Register with `app.use()` or import per component; the core stays framework free. Add a playground section and English/Portuguese guides.
- Add `followKeyboard()` to lift a view by its overlap with the software keyboard at the platform's own timing: iOS uses the keyboard notification's duration and curve, and Android 11+ follows the IME frame by frame through a native `WindowInsetsAnimation` callback that works with `adjustResize` and `adjustPan`. The effect writes `translateY`, stops Jolt animations on `y` first and returns a cleanup function. Add a composer to the playground and English/Portuguese guides. Rebuild Android apps to include the native class.
- Add `animateItems()` to play an entrance on ListView rows as they appear, restarting recycled rows or settling them at the end values once an item was shown with `once`. Rows are matched through `itemLoading` and the list's realized views, so CollectionView and sectioned lists work too. Add a list demo and English/Portuguese guides.
- Add SVG motion paths to `animate()` with optional tangent orientation, shared arc-length progress, tween/spring timing, native translation/rotation tracks, playback controls and relative/staggered targets on iOS and Android. Support line, Bézier and arc commands with bounded geometry work; add a flight/orbit demo and English/Portuguese guides.
- Add `at` positions to `sequence()`: signed offsets from the previous arrival, `"<"` for its start, and absolute milliseconds. Preserve early spring arrivals, native Android duration scale, stagger, loading, interruption and cancellation of future steps. Add a timeline demo and English/Portuguese guides.
- Add `scrollLinked()` on iOS and Android to scrub one paused animation from a ScrollView offset, with clamped or descending DIP ranges, horizontal support, restored offsets and unload cleanup. Add a parallax heading and fixed-title crossfade to the playground, plus English and Portuguese guides.
- Keep exact paused endpoints visible on iOS instead of wrapping to the first frame, including colors, decorations, reverse repeats and shorter properties in a longer timeline.

## 0.1.0-beta.5 (2026-10-15)

- Add `pause()`, `play()` and writable `progress` to `animate()` and `decay()`, with native clocks, controlled interruption, delayed and repeated timelines, grouped stagger, unload cleanup and paused haptics. Add a slider demo and English/Portuguese playback guides. Layers keep their own timing on iOS; Android animations share one native elapsed-time marker while active.
- Animate uniform `borderRadius` and `borderWidth` on iOS and Android, iOS outer-shadow opacity, radius and offsets, and Android elevation and translation Z. Preserve interruption, selective stop and native playback. Add a morph demo and English/Portuguese guides with geometry and layout limits. Rebuild Android to include the new native target.
- Add an Android busy-JavaScript demo and repeatable benchmark comparing Jolt, `withLayer()` and a native reveal, with the same 300 ms CPU task on the main thread or a worker. Document the UI-thread limit and worker mitigation in English and Portuguese.

## 0.1.0-beta.4 (2026-10-15)

- Animate background, border and text colors on iOS and Android through `animate()`, with OKLab interpolation, native keyframes, interruption and selective stopping. Add a palette demo and native Android color target. Rebuild Android apps after upgrading to include the native code.
- Add iOS `liquid()` texture deformation for raster images, with native looping, pause/resume, image restoration, lifecycle cleanup and Reduce Motion support. Use it on the assistant's voice orb.
- Add an interactive iOS assistant demo with animated text, spring-driven tool cards, voice and chat transitions, document previews and a replay of the full flow. Keep the animation playground available on both platforms.

## 0.1.0-beta.3 (2026-10-15)

- Keep Android sequence arrivals and interrupted velocity on the native animation clock, respecting animator duration scale, delays, repeats and disabled animations.
- Temporarily cache eligible Android containers in hardware layers during opacity animations, restoring them on completion, stop, replacement or unload. Preserve app-configured layers and skip oversized content trees.
- Apply the view's perspective and display density to Android X/Y rotation animations, including flips ending at zero.
- Add `decay()` with exponential translation, projected snap points and shared interruption and stopping with `animate()`.
- Add iOS `reveal()` and `conceal()` with circular masks, native completion, continuous reversal and Reduce Motion support.
- Add iOS `loader()` indicators with dots, bars and ring styles, native replication, layout updates and a static Reduce Motion fallback.
- Add iOS `animateText()` entrances by composed letter or word, with native glyph playback, one accessible Label, cancellation and Reduce Motion support.

## 0.1.0-beta.2 (2026-10-14)

- Add iOS `confetti()` and configurable `particles()` emitters, with native playback, automatic burst cleanup and Reduce Motion support.
- Add opt-in iOS haptic feedback at animation arrival or explicit progress points, with cancellation on interruption, stop and unload.
- Add `shimmer()` for iOS loading placeholders, with native looping, layout updates, mask preservation and Reduce Motion support.
- Add `symbolEffect()` for iOS 17+ SF Symbols: bounce, pulse, scale, variable color and animated replacement, with native completion and cancellation.
- Request up to 120 Hz for native iOS animations on compatible displays. iPhone apps must enable `CADisableMinimumFrameDurationOnPhone` in Info.plist; iOS chooses the actual refresh rate.
- Add an on-device iOS startup benchmark for 50 and 200 staggered views, with recorded iPhone measurements.

## 0.1.0-beta.1 (2026-10-14)

- Make attention presets relative to the view's current values, preserving existing position, rotation, scale and opacity. Custom animations can opt in with `relative: true`; `relative: false` keeps absolute keyframes.
- Register custom presets with `definePreset` and extend `Presets` to use typed names in `animate()` and `sequence()`.
- Stop selected properties with `stop(view, ['x', 'scale'])` while the others keep animating. `scale` stops both axes.
- Keep infinite animations running after returning from the background on iOS. Their `finished` promise stays pending until they are stopped or replaced.
- Add the documentation site with English and Portuguese guides.

## 0.1.0-beta.0 (2026-10-13)

First release. It's a beta: the engine is covered by tests against a fake platform driver, and has been checked on the iOS simulator and the Android emulator, but hasn't been through real apps yet.

- `animate()` for opacity, translation, scale and rotation (2D and 3D), with keyframes and `null` for the current value.
- Tweens with named easings, cubic beziers or any function, an easing per segment and keyframe `times`.
- Springs with real physics, described by `bounce` and `duration` or by stiffness, damping and mass, plus `smooth`, `snappy` and `bouncy`.
- Curves are computed once and played as native keyframes: Core Animation on iOS, `ObjectAnimator` on Android.
- An animation that takes over a property starts from the value on screen, with its velocity.
- 25 presets, from `fadeInUp` and `popIn` to `shake`, `jelly` and `spin`.
- `delay`, `repeat` (including `Infinity`) and `repeatType: 'reverse'`, played natively.
- Several targets at once, with `stagger`.
- `sequence()`, which moves on once a step looks done and keeps later steps in their starting state.
- `press()` for touch feedback.
- Views that aren't loaded yet take their first keyframe and play once on screen.
