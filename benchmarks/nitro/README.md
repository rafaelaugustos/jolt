# Native NitroUI consumers

Both fixtures install the same Jolt tarball. React uses the official NitroUI SDK 0.4.0. Vue uses @getcortexlabs/nitroui-vue 0.4.0 and its NitroUI SDK 0.3.0. Install Bun 1.4.5 and the NitroUI iOS or Android build prerequisites.

From the Jolt checkout, run `npm ci`, then pack the package with `npm pack ./packages/nitro --pack-destination /tmp`. Use an empty directory per renderer.

```sh
node benchmarks/nitro/prepare.mjs react /tmp/jolt-react /tmp/rafaelaugusto-jolt-nitro-0.1.0-beta.1.tgz
node benchmarks/nitro/prepare.mjs vue /tmp/jolt-vue /tmp/rafaelaugusto-jolt-nitro-0.1.0-beta.1.tgz
```

In each directory run `bun run nitro-ui ios --release --device <simulator-id>` or `bun run nitro-ui android --release --device <adb-serial>`. Tap **Send right**, then **Catch left** before the tile settles. Its position reverses and the independent scale pulse continues. Remove the tile during another flight, then restore it and replay. The reference and its native channels are owned by the mounted component.

With the fixture installed, run `python3 benchmarks/nitro/check-android.py react <adb-serial>` or substitute `vue`. The check taps native controls, measures the position at interruption, checks completion and cancellation, and exercises removal and restoration.

For iOS, generate the XCTest project with `ruby benchmarks/docs-ios-ui.rb /tmp/jolt-nitro-tests benchmarks/nitro/PlaybackUITests.swift`. Run the matching test against the simulator where the fixture is installed.

```sh
xcodebuild test -project /tmp/jolt-nitro-tests/DocsTests.xcodeproj -scheme DocsTests \
  -destination "id=$SIMULATOR_UDID" -parallel-testing-enabled NO \
  -only-testing:DocsTests/PlaybackUITests/testReact
```

The Vue fixture uses `testVue`. Both tests perform OS taps, change the spring direction during playback and verify the control state after removing and restoring the tile.
