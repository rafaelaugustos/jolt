# Release status and limits {#not-there-yet}

Current version: 0.1.3. It [adds motion recording and directed scenes](./release-history#v0-1-3) for npm and SwiftUI and changes no existing API.

## 0.1.0 {#stable-010}

Jolt 0.1.0 starts the stable line for Web and NativeScript. Patches within 0.1.x preserve public APIs and document deprecations. Breaking changes require a new minor version and a migration guide. SwiftUI, NitroUI and entries marked Beta keep their own maturity levels.

[Installation](./install) · [Changes in this release](./release-history#stable-010) · [Web performance lab](./performance-lab)

All [sheet entries](./web-native-scrolling#entries) can run on the Web core. A group of animations shares matching curves. Removing a target releases its playback, geometry leases and bindings. The [compiler](./compile) reuses static plans, handles immediate haptic requests alongside eligible animations and can report dynamic calls. Use [inspect](./web-interactions#inspect) for a one-time count.

## Supported features {#available-in-rc-1}

- [Finite Web playback](./web-runtime), [press](./web-press) and [Vue DOM lifecycle](./web-vue), with optional framework/native peers and SSR-safe imports.
- [Shared navigation](./shared-navigation), [shared gestures](./shared-gestures), [current-cell returns](./return-targets) and the [connected gallery](./gallery), for the documented Frame/ListView/static-image combinations.
- [Native gesture composition](./gestures): pan, pinch and rotation, plus supported vertical Core ScrollView handoff. [Drag constraints](./drag) and [photo zoom](./photo-zoom) have their own interaction contracts.
- [Scroll composition](./scroll-header) with Core ListView and [mounted Core ScrollView rows](./scroll-header#retained-scrollview), and [rotation/gravity sensors](./device-sensors) feeding native motion values.
- [Real dimensions](./size), [layout changes](./layout), [motion values](./motion-values), [observable playback](./playback) and [joint timeline controls](./sequences).
- [External native properties](./native-properties), including [SceneKit lights/materials](./scene-lighting), [camera FOV](./scene-camera) and [environment/shader inputs](./scene-shaders), through the optional native plugin.
- [Gravity](./gravity), [circle physics with attachments](./physics-attachments), [vector drawing and morphing](./shapes), [animated blur](./blur) and [Liquid Glass](./glass), with their documented platform support and fallbacks.

## Current limits {#current-limits}

On Android, shared navigation may briefly show the destination before the flight [#657](https://github.com/rafaelaugustos/jolt/issues/657) or lose its cover early during predictive back [#658](https://github.com/rafaelaugustos/jolt/issues/658). The busy-loader recording used an emulator. Physical validation remains open in [#679](https://github.com/rafaelaugustos/jolt/issues/679).

- Check [framework support](./frameworks) and each adapter’s limits for snapshots, coordinate spaces and hardware access. Browser fallbacks depend on the capabilities of the device.
- `animateSize()` supports StackLayout/GridLayout and direct children of non-wrapping row/column FlexboxLayout, including inside ScrollView. Flex main-axis children require `flexGrow=0` and `flexShrink=0`; parent allocation and cross-axis stretch remain authoritative. Measurement/layout runs in JavaScript per frame. Recycled cells and shared elements remain outside this API.
- `drag()` does not provide general-purpose multi-finger composition. Use [`gestures()`](./gestures) for pan/pinch/rotation, or [photo zoom](./photo-zoom) for its dedicated pinch, pan and dismissal controller. The supported [scroll handoff adapters](./collections-scroll#handoff) cover Core ScrollView on either axis, vertical Core ListView and linear CollectionView; other containers require their own adapters and validation.
- External property adapters require `@rafaelaugusto/jolt-native`. The bundled SceneKit camera, light and material adapters are iOS-only; there is no bundled Android 3D renderer adapter. MapKit and MapLibre camera units are distinct.
- SceneKit camera FOV supports automatic perspective projection on iOS. Orthographic scaling, custom projection matrices and arbitrary lens controls are outside that adapter.
- `seekableTimeline()` scrubs finite declarative view/numeric-value scenes. Callbacks, haptics, live followers and arbitrary one-shot effects remain outside that contract; imperative timelines retain their participant controls.
- Native playback has API-specific [execution paths](./how-it-works). Native property writes do not isolate a renderer from main-thread JavaScript. Layout, opt-in subscriptions, input and lifecycle work retain their documented JavaScript costs.

## Device coverage {#from-rc-to-0-1-0}

The [gallery](https://github.com/rafaelaugustos/jolt/issues/117) and [scroll](https://github.com/rafaelaugustos/jolt/issues/116) issues record their own device coverage. Accessibility checks include VoiceOver on iPhone and TalkBack on an Android emulator. Neither establishes performance on every device.

- **Gallery ([#117](https://github.com/rafaelaugustos/jolt/issues/117)):** interrupted zoom/return, recycled or deleted targets, rotation, accessibility and repeated navigation without retained overlays.
- **Scroll composition ([#116](https://github.com/rafaelaugustos/jolt/issues/116)):** reversal/fling, late layout changes, anchor preservation and cleanup with the supported Core ListView adapter.

Initial physical rotation/gravity acceptance is documented in [#114](https://github.com/rafaelaugustos/jolt/issues/114) and the [sensor report](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/device-sensors.md). Acceleration, linear acceleration, gyroscope and magnetic-field sources ship in RC.11; [their simulator/emulator acceptance](./device-sensors#vector-sources) does not establish physical-device accuracy or cost.

On 20 November 2026, the maintainer accepted emulator evidence for #385, #415 and #494. Actual VoiceOver on the iOS 27 simulator and TalkBack on the Android API 36 emulator pass exit traversal and keyed Core ListView/CollectionView focus (#498/#499). The native focus correction is included in RC.17; published RC.16 artifacts are unchanged. Physical pointer acceptance (#492) remains separate. CollectionView changes/reorder support one vertical span; sections, grids and cross-list moves remain outside the adapters, and Web virtualization stays application-owned. These runs do not establish physical-device accuracy, frame pacing or lower application CPU/PSS. [Report](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/acceptance-closure).

#385 uses maintainer-approved emulated acceptance: Chrome 157 receives trusted motion events from Android API 36 virtual OS sensors, with units, permission, pause/resume, background/foreground and disposal checked. This route is distinct from synthetic DOM replay. Physical sensor accuracy, rate and delivery remain unverified.

Physical pointer-accessory acceptance and the iPhone silent switch remain open. #415 now uses approved emulator measurements of inspector overhead; the old phone remains historical compatibility evidence. Latency/PSS (#405, #406) remains technical debt. These results do not establish performance superiority or playback through blocked application JavaScript.

The [binding/layer audit](./motion-values#binding-measurements) includes physical iPhone and Android preparation/playback measurements, automated input onset and repeated mount/unmount retention checks. Expensive composition boundaries, approximate allocation-counter failures and unavailable Android thermal telemetry remain explicit in the evidence. These results provide workload-specific guidance, not a universal capacity or presented-frame guarantee. Since RC.4, windowed compositions play on native composers with no boundary submissions; the remaining cost is the synchronous start of large keyframe batches, measured in the same audit.

## Upgrading from RC.30 {#after-0-1-0}

Keep the RC.30 imports. Pin the matching npm packages, rebuild native apps and use the matching Swift package. The npm archive omits source maps and the Web and compiler TypeScript sources. Public declarations and NativeScript sources remain. For source debugging, check out the corresponding tag and build with source maps enabled.

The [comparison project](https://github.com/rafaelaugustos/jolt/issues/65) is separate from shipping the current supported scope. Broader [feature issues](https://github.com/rafaelaugustos/jolt/issues) do not expand the stable release's supported combinations or change the documented platform fallbacks and JavaScript costs.
