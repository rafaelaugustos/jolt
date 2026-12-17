# Closing a bottom sheet from its lowest stop

[Jolt #705](https://github.com/rafaelaugustos/jolt/issues/705) supports [Mavis #442](https://github.com/getcortexlabs/mavis-ui/issues/442) in NativeScript and both Web executions. The caller opts in with `dragDismiss: 'lowest'`. The default remains `'any'`. Compare the selected stop with the minimum resolved height when a new contact begins. Duplicate heights qualify together. Remeasurement can change the next contact's eligibility.

## Production size

Node 22.23.3, the same lockfile and the production esbuild settings from `scripts/check-size.mjs` on both revisions. Gzip level 9. Each row is a separate build. The entry rows retain all exports. The consumer rows use the unchanged fixtures under `benchmarks/size/fixtures`. No app code or media is included in the entry rows.

| Bundle                    | Main at `66de13ca` | With policy | Change in gzip bytes |
| ------------------------- | -----------------: | ----------: | -------------------: |
| Web bottom sheet          |             56,973 |      57,197 |                 +224 |
| Web gesture sheet         |             48,570 |      48,774 |                 +204 |
| Web scroll sheet          |             13,407 |      13,631 |                 +224 |
| NativeScript bottom sheet |             41,857 |      41,992 |                 +135 |
| AppKit                    |             43,596 |      43,624 |                  +28 |
| web-sheet                 |             63,575 |      63,771 |                 +196 |
| web-sheet-gestures        |             55,209 |      55,385 |                 +176 |
| web-sheet-scroll          |             23,160 |      23,400 |                 +240 |
| native-sheet              |             41,889 |      42,022 |                 +133 |

The eligibility check and validation ship with each sheet. The two Web executions share the handle commands. The scroll execution compiles its plan once at setup and updates markers when the closed stop changes eligibility. It adds no frame loop. The gesture backdrop reads the largest height calculated at measurement time instead of mapping all stops on every value change. AppKit uses the shared measured extrema for its existing bounds and retains its original dismissal API.

## Reproduction

- Run `npm run build` and `npm run size:check`. Run `npm test` for the 800 DIP host with stops 600 and 200, y 480 and 1,800 DIP/s at release. The projected y is 840. The first release selects 200, while a new downward drag can dismiss. The native controller tests cover contact without pan, content changing order during a contact, tied heights, disabled dismissal, back, backdrop, accessibility and explicit close.
- Run `npm run web:native-scroll:test` and `npm run web:native-scroll:split:test`. Both suites passed 246 tests with 24 platform skips each on macOS. Chromium, Firefox and WebKit exercise mouse, wheel, the default behavior, locked sheets, content resize, ties, reduced motion, Escape, backdrop and programmatic closure. The two trusted nested touch cases use Chromium CDP. Run `node benchmarks/web-native-scroll/record.mjs /tmp/jolt-sheet-video sheet-lowest-web` for [the browser recording](https://media.rafaelaugusto.dev/jolt/sheet-lowest-web.mp4).
- In the Playwright 1.64.1 Noble container, WebKit started a native drag on the backdrop during a second mouse pull. Without a guard the panel missed the release in three cases. The host now cancels that drag while the pointer is moving the panel. The three cases and a separate listener cleanup check passed on Linux.
- Build the regular NativeScript demo with `JOLT_BENCHMARK=1`, production JS and no HMR. On the iOS 27 simulator, `testLowestSheetDrag` in `benchmarks/docs-ios-ui.swift` opens at 90%, pulls twice, reopens and taps Close. [XCTest recording](https://media.rafaelaugusto.dev/jolt/sheet-lowest-ios.mp4).
- On the Android 16 emulator, launch the same demo with intent extras `bottom-sheet=true` and `sheet-drag-dismiss=lowest` as strings. Open stays, swipe the handle down, then swipe again from 35%. On a 1080 × 2400 display, the two swipes covered 1,440 px in 320 ms and 537 px in 208 ms. The demo reports a change to 35% and one drag dismissal. Reopen, then press Back from 90%. [Emulator recording](https://media.rafaelaugusto.dev/jolt/sheet-lowest-android.mp4).

The recordings show virtual devices and a browser. The suite does not measure physical input latency or provide a screen reader audit. The controlled Mavis component and its rejected changes require separate integration tests.
