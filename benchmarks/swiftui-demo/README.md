# Standalone SwiftUI acceptance

This app consumes the repository's Swift Package, with no JavaScript or NativeScript dependency. The same source builds iOS 17+ and macOS 14+ targets. The actual reviewed runs use an iPhone 17 Pro / iOS 27.0 simulator and macOS 26.6.2 on Apple Silicon; neither is a performance comparison.

Install the `xcodeproj` Ruby gem, then generate the development project:

```sh
ruby benchmarks/swiftui-demo/project.rb
swift test
npm run build
npm run swiftui:check
```

To build the apps against the package SwiftPM users download, generate it and point the project at it. CI and the Release workflow run the UI cases this way:

```sh
npm run swift:package -- /tmp/jolt-swift
JOLT_SWIFT_PACKAGE=/tmp/jolt-swift ruby benchmarks/swiftui-demo/project.rb
```

Run XCTest against an explicitly selected simulator or the Mac:

```sh
xcodebuild test -project benchmarks/swiftui-demo/JoltSwiftUIDemo.xcodeproj -scheme JoltSwiftUIDemo -destination 'platform=iOS Simulator,id=YOUR_UUID' -parallel-testing-enabled NO CODE_SIGNING_ALLOWED=NO
xcodebuild test -project benchmarks/swiftui-demo/JoltSwiftUIDemo.xcodeproj -scheme JoltSwiftUIMac -destination 'platform=macOS,arch=arm64' -parallel-testing-enabled NO
```

`python3 benchmarks/swiftui-demo/ci.py ios` or `macos` runs one platform the way CI does: a disposable simulator for iOS, the Mac for macOS; without an argument it runs both. The Mac uses local ad-hoc signing. Its sandboxed test runner exchanges recorder acknowledgements in its own temporary directory. Capture actual test interaction after launch, with a unique output directory:

```sh
python3 benchmarks/swiftui-demo/record.py YOUR_UUID /tmp/jolt-swiftui-ios-review
python3 benchmarks/swiftui-demo/record.py macos /tmp/jolt-swiftui-mac-review
```

`testActivityExpansion` (`--activity-lab`) opens a second `WindowGroup` window, windows hosted by `NSHostingView` and `NSHostingController`, the `Settings` scene and a `MenuBarExtra` window, and records in the result bundle the scene phase and Jolt activity each one reads while another is key, minimized or covered, plus pointer follow while Finder is frontmost.

The macOS recorder requires screen-recording access and selects only the `JoltSwiftUIMac` window. The iOS recorder selects only the supplied simulator. Decode and visually inspect the resulting MP4 before copying it into documentation. The recording does not assert exact pause/resume, complete Jolt parity or real-device performance. Shared recipe definitions are compiled into `JoltCore` from `Definitions.swift`, which `scripts/generate-swiftui-definitions.mjs` writes; `npm run swiftui:check` fails when the checked-in file differs from the generator. `benchmarks/swiftui-demo/cli/run.sh` builds a release executable against the package and runs it from a directory that holds only that file.

## Stable release checks

For same-repository PRs from `perf/stable-010` and `release/X.Y.Z`, [CI](../../.github/workflows/ci.yml) requires three consecutive full passes on each platform. Each runner builds once, then uses `test-without-building` for passes two and three in the same isolated DerivedData directory. A failed pass stops that platform. Ordinary PRs, pushes to main and the tagged distribution test run one suite per selected platform.

The runner checks the XCTest result count after every successful exit. The baseline is 35 passing macOS cases and 37 passing iOS cases. The two extra VoiceOver tests depend on compiler and runtime support. Pass, failure, skip and total counts must match across runs. The runner keeps one `.xcresult` bundle per pass. Hosted runners upload the bundles, as does the reserved iOS simulator runner. Desktop results stay local when the maintainer opts into a specific PR commit.

On iOS 27 and later the CI simulator restores direct touch before ordinary input tests and after each VoiceOver test. A reader left active can turn a tap into a focus change on the next run. The guard applies only to the disposable or reserved iOS simulator selected by the CI harness. Manual XCTest runs, physical devices and the Mac keep the existing reader state.

To reproduce the sequence on a disposable iOS simulator, use a fresh results directory and run `JOLT_SWIFT_UI_PASSES=3 python3 benchmarks/swiftui-demo/ci.py ios`. Running the macOS suite controls the foreground desktop. See the [Mac runner requirements](../../CONTRIBUTING.md#device-and-desktop-tests-on-the-maintainers-mac) first. The orchestration tests run without a simulator or screen via `python3 -m unittest discover -s benchmarks/swiftui-demo -p test_ci.py`.

The badge test waits for completion of the corner radius, width and color animations before clicking the leaf once. The dynamics test sends each seek once and waits for SwiftUI to expose the requested progress through accessibility.

After npm publishing, the [Swift package workflow](../../.github/workflows/swift-package.yml) computes the Git tree of the generated distribution. Three jobs validate the same tree. They run on GitHub's macOS images, or on the maintainer's Mac under the conditions in [CONTRIBUTING](../../CONTRIBUTING.md#device-and-desktop-tests-on-the-maintainers-mac). One runs the Swift Debug and Release tests plus the isolated command-line consumer. The others run iOS and macOS interactions. The deploy job regenerates the distribution in a clean clone and requires the same tree before pushing. The tree covers the generated README, including the source commit.
