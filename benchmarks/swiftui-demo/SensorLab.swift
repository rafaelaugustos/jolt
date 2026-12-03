import JoltSwiftUI
import SwiftUI
@MainActor private final class SensorLabModel: ObservableObject {
  let scope = JoltScope()
  let sensor: JoltDeviceMotion
  init() {
    #if targetEnvironment(simulator)
      sensor = try! scope.retain(JoltDeviceMotion(source: .replay))
    #else
      sensor = try! scope.retain(JoltDeviceMotion())
    #endif
  }
}
private struct TiltCard: View {
  @ObservedObject var roll: JoltMotionValue
  @ObservedObject var pitch: JoltMotionValue
  @ObservedObject var gravity: JoltMotionValue
  var body: some View {
    ZStack {
      RoundedRectangle(cornerRadius: 28).fill(.indigo.gradient)
      Image(systemName: "gyroscope").font(.system(size: 64)).foregroundStyle(.white)
        .offset(x: gravity.value * 2)
    }.frame(width: 230, height: 165)
      .rotation3DEffect(.radians(pitch.value), axis: (x: 0, y: 1, z: 0))
      .rotation3DEffect(.radians(roll.value), axis: (x: 1, y: 0, z: 0))
      .accessibilityLabel("Tilt card")
  }
}
private struct SensorControls: View {
  @ObservedObject var sensor: JoltDeviceMotion
  @State private var right = false
  @State private var paused = false
  @State private var reduced = false
  var body: some View {
    VStack(spacing: 24) {
      Text("Device motion").font(.largeTitle.bold())
      Text(sensor.source == .device ? "Tilt your iPhone" : "Simulator · recorded sample input")
      TiltCard(roll: sensor.rotation.x, pitch: sensor.rotation.y, gravity: sensor.gravity.x)
      Text(sensor.status.rawValue.capitalized).accessibilityIdentifier("sensor-status")
      if sensor.source == .replay {
        Button("Replay tilt") {
          right.toggle()
          let n = right ? 1.0 : -1.0
          try? sensor.replay(.init(rotation: .init(0.3*n, 0.65*n, 0), gravity: .init(4*n, 2, -8)))
        }.accessibilityIdentifier("sensor-replay")
      }
      HStack {
        Button(paused ? "Resume" : "Pause") {
          paused.toggle()
          if paused { sensor.pause() } else { sensor.play() }
        }.accessibilityIdentifier("sensor-pause")
        Toggle("Reduce motion", isOn: $reduced).accessibilityIdentifier("sensor-reduce")
          .onChange(of: reduced) { _, value in sensor.setReducedMotion(value) }
      }
    }.buttonStyle(.bordered).padding(24)
  }
}
struct SensorLab: View {
  @StateObject private var model = SensorLabModel()
  var body: some View {
    SensorControls(sensor: model.sensor).onAppear { model.sensor.start() }
      .onDisappear { model.sensor.stop() }.joltScope(model.scope)
  }
}
