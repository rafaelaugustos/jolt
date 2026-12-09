# Record the Kinetic Press comparison

Prepare the two Kinetic Press consumers and install one release build per renderer on the same iOS simulator and Android emulator. The [gallery](../../../examples/kinetic-press) lists the build commands. The recordings use English UI and the default system motion preference.

Install ffmpeg, ffprobe, Pillow and NumPy. For iOS, generate the tap test with `ruby benchmarks/docs-ios-ui.rb /tmp/press-tests benchmarks/nitro/kinetic-press/PlaybackUITests.swift`. Build the generated DocsTests scheme for testing using the same simulator destination and note the resulting xctestrun path.

```sh
python3 benchmarks/nitro/kinetic-press/record.py ios react "$SIMULATOR_UDID" /tmp/press-film/ios/react --xctestrun "$XCTESTRUN"
python3 benchmarks/nitro/kinetic-press/record.py ios vue "$SIMULATOR_UDID" /tmp/press-film/ios/vue --xctestrun "$XCTESTRUN"
python3 benchmarks/nitro/kinetic-press/record.py android react "$ANDROID_SERIAL" /tmp/press-film/android/react
python3 benchmarks/nitro/kinetic-press/record.py android vue "$ANDROID_SERIAL" /tmp/press-film/android/vue
python3 benchmarks/nitro/kinetic-press/compose.py /tmp/press-film .local/media/nitro-kinetic-press-comparison.mp4
```

The recorder locates native controls before it terminates and relaunches the app. Each raw capture includes the cold start, taps and visible response, at the device's playback speed. The compositor recognizes each print by its ink, aligns pairs at scene cuts and applies the platform and renderer labels outside the native screens. Review the resulting footage before uploading it.
