# Release status and limits {#not-there-yet}

## 0.1.0 {#stable-010}

[Web performance lab](./performance-lab) · [0.1.0](./release-history#stable-010)

All [sheet entries](./web-native-scrolling#entries) can run on the Web core. A group of animations shares matching curves. Removing a target releases its playback, geometry leases and bindings. The [compiler](./compile) reuses static plans, handles immediate haptic requests alongside eligible animations and can report dynamic calls. Use [inspect](./web-interactions#inspect) for a one-time count.

[RC.24 — Compiled motion and native scrolling](./release-history#rc-24). Build plugins compile static Web motion to CSS and native presets to curve tables. Web sheets, carousels and swipe rows can move on the browser's scrolling through a blocked main thread, and interaction graphs run drags and sheets without JavaScript per frame.

**RC.23** · One Web `animate()` call bundles to 9.8 KB gzip and one native call to 18.5 KB on iOS. Web features become functions in their own entries, and layers, paths, haptics and decorations on NativeScript need `fullEngine()`. A 200-row stagger starts in 40 ms on an iPhone 17 Pro. [RC.23](./release-history#rc-23)

A single drag can move the first of 1,000 rows to the last position in a SwiftUI lazy list or a windowed browser list. Web gradients can rotate indefinitely; departing Web rows preserve static controls, inline SVG and generated text. AppKit and Windows XAML hold endless playback while the animated view is detached. [RC.22](./release-history#rc-22)

AppKit and Windows can stagger keyed controls, animate layout changes and link motion to scrolling or the pointer. Both entries support endless repeats. [RC.21](./release-history#rc-21)

RC.20 tells the bottom sheet callbacks what moved or closed the sheet, on NativeScript, the Web and SwiftUI, and lets `onBack` keep the sheet open on Android. The Web `viewportEnter()` staggers the targets that arrive together, as NativeScript does. On the AppKit and Windows owners, an animation started in the same turn as a change without playback starts from the placed value. [RC.20](./release-history#rc-20)

RC.19 brings circular reveal to Android, a back gesture preview to the bottom sheet, endless repeats to the Web runtime and springs to the AppKit and Windows owners. The NativeScript entry gains a callable `haptic()`, `viewportEnter` and pausable effect handles. Shimmer and loaders now draw on Android, and the desktop owners pivot on the centre. [RC.19](./release-history#rc-19)

RC.18.4 fixes a WebKit jump when grabbing a moving card. The drag starts at the position the pointer hit, even when the column is still moving. [RC.18.4](./release-history#rc-18-4)

RC.18.3 fixes Web sheet settling after a stationary contact and lets a user drag a card from a moving column. Publication now depends on a pinned Mavis catalog exercising both candidate packages. [RC.18.3](./release-history#rc-18-3)

RC.18.2 combines retained drawings through KeepAlive with layout, gesture and sensor replay fixes. Web `drawBatch` supports `unload: 'pause'`; native reload preserves pause and redraws Android painters. `size: false` layout keeps top/inline-start edges in LTR and RTL. Block-preempted Web drags return to rest immediately, and `dragFromPress` lets pressable carousel cards swipe without a click. Native `replaySensor` gains the Web handle, including manual clocks, per-replay stop and retained sample provenance. [RC.18.2](./release-history#rc-18-2)

RC.18.1 fixes synchronous disposal of Web `zoomable` from `onSettled`, including instant reset and reduced-motion settling with backdrop/chrome bindings. Viewers can close directly in the callback and reopen with a fresh controller. [RC.18.1](./release-history#rc-18-1)

RC.18 adds finite AppKit and Windows motion, measured collection layouts, controlled transfers and destination edge scrolling. The iPad bottom editor now follows a docked keyboard and returns to rest while the keyboard floats. Android scroll headers retain the visible card after a same-turn programmatic scroll. [RC.18](./release-history#rc-18)

On 20 November 2026, the maintainer accepted emulator evidence for #385, #415 and #494. Actual VoiceOver on the iOS 27 simulator and TalkBack on the Android API 36 emulator pass exit traversal and keyed Core ListView/CollectionView focus (#498/#499). The native focus correction is included in RC.17; published RC.16 artifacts are unchanged. Physical pointer acceptance (#492) remains separate. CollectionView changes/reorder support one vertical span; sections, grids and cross-list moves remain outside the adapters, and Web virtualization stays application-owned. These runs do not establish physical-device accuracy, frame pacing or lower application CPU/PSS. [Report](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

RC.14 adds [drop handles, move positions, padded targets and re-anchoring](./interaction-depth#ordered-insertion) on Web, NativeScript and SwiftUI, and brings SwiftUI [3D rotation and shadows](./swiftui-motion#depth-and-shadow), [shimmer, loaders, reveal, gradients and blur](./swiftui-advanced#shimmer-loaders-and-circular-reveal), [text entrance and rolling numbers](./swiftui-text) and [window-aware activity on macOS](./swiftui#activity-suspension-and-the-clock), from PR #488. PR #491 fixes an immediate set replacing a path on Android (#479) and closes the [pointer](./portable-foundations) and SwiftUI group gaps of #412/#413. SwiftUI remains experimental. Install matching npm packages and rebuild NativeScript apps; Swift Package Manager installs from [`jolt-swift`](https://github.com/rafaelaugustos/jolt-swift). Reviewed native/browser recordings are embedded in all four documentation languages. Physical pointer accessories remain unverified (#492): pointer evidence uses simulator, emulator and injected input.

RC.13 adds [standalone SwiftUI for iOS 17+/macOS 14+](./swiftui), [React/Angular/Svelte/Solid Web adapters](./web-frameworks), [portable inspection and replay](./portable-tools), and [snap panels, measured reorder and typed Bézier paths](./swiftui-geometry), from PR #436 (39 tasks). SwiftUI remains experimental. Install matching npm packages and rebuild NativeScript apps; use tag `v0.1.0-rc.13` for Swift Package Manager. Reviewed native/browser recordings are embedded in all four documentation languages. Physical sensor delivery, inspector overhead and general performance comparisons remain separate.

RC.12.1 adds [retained Web resources and Vue shape ownership, behavior coordination, gradient text, 2D rigs, shared helpers and effective reduced-motion observation](./portable-composition). Browser vector adapters share acquisition and native-compatible units; magnetic-field input explicitly reports unavailable. Install matching packages and rebuild native apps.

#385 uses maintainer-approved emulated acceptance: Chrome 157 receives trusted motion events from Android API 36 virtual OS sensors, with units, permission, pause/resume, background/foreground and disposal checked. This route is distinct from synthetic DOM replay. Physical sensor accuracy, rate and delivery remain unverified.

RC.12 adds [pointer presence, coordinated properties, renderer activity and bounded drawing](./portable-foundations), plus [drop targets, optional audio/cues, inspection/replay and Web paths, 3D rotation and shadows](./interaction-depth). Rebuild native apps with matching package versions.

Physical pointer-accessory acceptance and the iPhone silent switch remain open. #415 now uses approved emulator measurements of inspector overhead; the old phone remains historical compatibility evidence. Latency/PSS (#405, #406) remains technical debt. These results do not establish performance superiority or playback through blocked application JavaScript.

**Current release: 0.1.0.** Includes [native framework adapters](./frameworks), [additional sensor sources](./device-sensors#vector-sources), [mobile keyboard fixes](./mobile-web), [element-relative Web scroll ranges](./web-support#element-range), [native shader inputs and local iOS video textures](./image-effects), and [Android playback improvements](./android-performance). [Install matching packages](./install) and rebuild native applications.

**New in RC.10:** [Web gradients, loading and text](./web-effects), [particles, blur, shapes and image effects](./web-surfaces), [keyboard, sheets, navigation, physics and icons](./web-platforms), [gravity, haptics, sensors, glass and keyed gallery return](./web-parity), plus native [Core ScrollView headers](./scroll-header#retained-scrollview) and [mounted-row reorder](./reorder#retained-rows). Rebuild native apps. Mavis adoption remains separate.

**New in RC.9:** [Web gestures, zoom, coordinated scroll/refresh and reorder](./web-gestures), plus [retained native paint channels and mixed ownership](./live-springs#extended-live-paint). Rebuild native apps after upgrading.

**New in RC.8:** [Web orchestration and SVG drawing](./web-orchestration), [Vue/Nuxt attachment, keyed items and horizontal scroll](./web-collections), and [paused native replacement recovery](./motion-controllers#paused-replacement).

**Also in RC.7:** [resource scopes, pointer/viewport helpers and continuous Vue setup](./web-lifecycle), plus [overlay geometry, shared elements, complete recipes and diagnostics](./web-interactions). Mavis adoption remains separate.

**Since RC.7:** [colors, borders, continuous paint, real size, FLIP and seekable scenes](./web-visual) extend this runtime. Full parity is tracked in [#236](https://github.com/rafaelaugustos/jolt/issues/236).

Jolt 0.1.0 starts the stable line for Web and NativeScript. Patches within 0.1.x preserve public APIs and document deprecations. Breaking changes require a new minor version and a migration guide. SwiftUI, NitroUI and entries marked Beta keep their own maturity levels.

RC.6 includes [continuous Web motion](./web-dynamic), with values, followers and drag/snap, plus [numeric mappings, geometry refresh and vertical scroll](./web-support).

RC.6 also adds native [live color/radius bindings](./live-springs), [seekable scenes](./sequences), [bounded Flexbox sizing](./size) and [body-to-body springs](./physics-attachments). Rebuild native applications after upgrading.

RC.5 adds [Web playback](./web-runtime), [composable press](./web-press) and the optional [Vue DOM adapter](./web-vue), fixes scoped background recovery and Android layer removal, and adds [native pull-to-refresh](./scroll-header#pull-to-refresh) plus scroll/gallery reader-focus fixes. Mavis completed its initial press/reveal migration and shared application-animation proof; adoption of the RC.6 capabilities is tracked in [its integration issues](https://github.com/getcortexlabs/mavis-ui/issues/137).

RC.4 composes rolling layer windows on native live nodes, continues Android shapes, gradients and blur from the paused time on resume, places the bottom sheet by the host's safe-area insets and offers only the handle actions a stop can take. RC.3 added `interactiveModal()` on iOS, one-call Android numeric keyframes, shapes created before their view loads and component refs as targets.

The [binding/layer audit](./motion-values#binding-measurements) includes physical iPhone and Android preparation/playback measurements, automated input onset and repeated mount/unmount retention checks. Expensive composition boundaries, approximate allocation-counter failures and unavailable Android thermal telemetry remain explicit in the evidence. These results provide workload-specific guidance, not a universal capacity or presented-frame guarantee. Since RC.4, windowed compositions play on native composers with no boundary submissions; the remaining cost is the synchronous start of large keyframe batches, measured in the same audit.

## Available in RC.11 {#available-in-rc-1}

- [Finite Web playback](./web-runtime), [press](./web-press) and [Vue DOM lifecycle](./web-vue), with optional framework/native peers and SSR-safe imports.
- [Shared navigation](./shared-navigation), [shared gestures](./shared-gestures), [current-cell returns](./return-targets) and the [connected gallery](./gallery), for the documented Frame/ListView/static-image combinations.
- [Native gesture composition](./gestures): pan, pinch and rotation, plus supported vertical Core ScrollView handoff. [Drag constraints](./drag) and [photo zoom](./photo-zoom) have their own interaction contracts.
- [Scroll composition](./scroll-header) with Core ListView and [mounted Core ScrollView rows](./scroll-header#retained-scrollview), and [rotation/gravity sensors](./device-sensors) feeding native motion values.
- [Real dimensions](./size), [layout changes](./layout), [motion values](./motion-values), [observable playback](./playback) and [joint timeline controls](./sequences).
- [External native properties](./native-properties), including [SceneKit lights/materials](./scene-lighting), [camera FOV](./scene-camera) and [environment/shader inputs](./scene-shaders), through the optional native plugin.
- [Gravity](./gravity), [circle physics with attachments](./physics-attachments), [vector drawing and morphing](./shapes), [animated blur](./blur) and [Liquid Glass](./glass), with their documented platform support and fallbacks.

## Current limits {#current-limits}

- Snapshot content, coordinate spaces, hardware availability and browser fallbacks retain explicit limits. [Native framework adapters](./frameworks) ship in RC.11; stable portable references remain separate work.
- `animateSize()` supports StackLayout/GridLayout and direct children of non-wrapping row/column FlexboxLayout, including inside ScrollView. Flex main-axis children require `flexGrow=0` and `flexShrink=0`; parent allocation and cross-axis stretch remain authoritative. Measurement/layout runs in JavaScript per frame. Recycled cells and shared elements remain outside this API.
- `drag()` does not provide general-purpose multi-finger composition. Use [`gestures()`](./gestures) for pan/pinch/rotation, or [photo zoom](./photo-zoom) for its dedicated pinch, pan and dismissal controller. The supported [scroll handoff adapters](./collections-scroll#handoff) cover Core ScrollView on either axis, vertical Core ListView and linear CollectionView; other containers require their own adapters and validation.
- External property adapters require `@rafaelaugusto/jolt-native`. The bundled SceneKit camera, light and material adapters are iOS-only; there is no bundled Android 3D renderer adapter. MapKit and MapLibre camera units are distinct.
- SceneKit camera FOV supports automatic perspective projection on iOS. Orthographic scaling, custom projection matrices and arbitrary lens controls are outside that adapter.
- `seekableTimeline()` scrubs finite declarative view/numeric-value scenes. Callbacks, haptics, live followers and arbitrary one-shot effects remain outside that contract; imperative timelines retain their participant controls.
- Native playback has API-specific [execution paths](./how-it-works). Native property writes do not isolate a renderer from main-thread JavaScript. Layout, opt-in subscriptions, input and lifecycle work retain their documented JavaScript costs.

## Stable releases {#from-rc-to-0-1-0}

The [gallery](https://github.com/rafaelaugustos/jolt/issues/117) and [scroll](https://github.com/rafaelaugustos/jolt/issues/116) issues record their own device coverage. Accessibility checks include VoiceOver on iPhone and TalkBack on an Android emulator. Neither establishes performance on every device.

- **Gallery ([#117](https://github.com/rafaelaugustos/jolt/issues/117)):** interrupted zoom/return, recycled or deleted targets, rotation, accessibility and repeated navigation without retained overlays.
- **Scroll composition ([#116](https://github.com/rafaelaugustos/jolt/issues/116)):** reversal/fling, late layout changes, anchor preservation and cleanup with the supported Core ListView adapter.

Initial physical rotation/gravity acceptance is documented in [#114](https://github.com/rafaelaugustos/jolt/issues/114) and the [sensor report](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md). Acceleration, linear acceleration, gyroscope and magnetic-field sources ship in RC.11; [their simulator/emulator acceptance](./device-sensors#vector-sources) does not establish physical-device accuracy or cost.

On Android, shared navigation may briefly show the destination before the flight [#657](https://github.com/rafaelaugustos/jolt/issues/657) or lose its cover early during predictive back [#658](https://github.com/rafaelaugustos/jolt/issues/658). The busy-loader recording used an emulator. Physical validation remains open in [#679](https://github.com/rafaelaugustos/jolt/issues/679).

## After 0.1.0 {#after-0-1-0}

Keep the RC.30 imports. Pin the matching npm packages, rebuild native apps and use the matching Swift package. The npm archive omits source maps and the Web and compiler TypeScript sources. Public declarations and NativeScript sources remain. For source debugging, check out the corresponding tag and build with source maps enabled.

The [comparison project](https://github.com/rafaelaugustos/jolt/issues/65) is separate from shipping the current supported scope. Broader [feature issues](https://github.com/rafaelaugustos/jolt/issues) do not expand the stable release's supported combinations or change the documented platform fallbacks and JavaScript costs.
