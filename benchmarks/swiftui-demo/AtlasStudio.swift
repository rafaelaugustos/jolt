import JoltSwiftUI
import MapKit
import SceneKit
import SwiftUI

@MainActor private final class ImageLabModel: ObservableObject {
  let scope = JoltScope()
  let phase: JoltMotionValue
  init() { phase = try! scope.value(0) }
  func start(_ effect: JoltImageEffect, reduced: Bool) {
    try? phase.set(0)
    try? phase.animate(
      to: 1, transition: .tween(milliseconds: effect == .liquid ? 1800 : 900, ease: .linear),
      repetition: effect == .liquid ? .loop : .once, reducedMotion: reduced)
  }
}
struct ImageStudio: View {
  @StateObject private var model = ImageLabModel()
  @State private var effect = JoltImageEffect.liquid
  @State private var center = UnitPoint.center
  @State private var reduced = false
  @State private var status = "Still"
  private let effects: [(String, JoltImageEffect)] = [
    ("Liquid", .liquid), ("Ripple", .ripple), ("Distort", .distortion), ("Dissolve", .dissolve),
  ]
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text("Water study").font(.largeTitle.bold())
      Text("Tap the photograph to set the origin.")
      GeometryReader { geo in
        CovePhoto().scaledToFill().frame(width: geo.size.width, height: geo.size.height)
          .clipped().joltImageEffect(effect, phase: model.phase, center: center, amplitude: 22)
          .contentShape(Rectangle())
          .onTapGesture { point in
            center = .init(x: point.x / geo.size.width, y: point.y / geo.size.height)
            model.start(effect, reduced: reduced)
            status = "At contact"
          }.accessibilityIdentifier("fx-image")
      }.frame(height: 290)
      HStack {
        ForEach(effects, id: \.0) { name, kind in
          Button(name) {
            effect = kind
            model.start(kind, reduced: reduced)
            status = name
          }.accessibilityIdentifier("fx-" + name)
        }
      }
      Toggle("Reduce motion", isOn: $reduced).fixedSize().accessibilityIdentifier("fx-reduce")
        .onChange(of: reduced) { _, on in
          if on {
            model.phase.cancel()
            status = "Still"
          }
        }
      Text(status).font(.caption).accessibilityIdentifier("fx-status")
    }.padding().buttonStyle(.bordered).joltScope(model.scope).joltReduceMotion(reduced)
  }
}

@MainActor private final class AtlasLabModel: ObservableObject {
  let scope = JoltScope()
  let camera: JoltMapCamera
  let latitude, longitude, yaw, light, roughness, fov: JoltMotionValue
  let scene = SCNScene()
  @Published var status = "Bay"
  private let first = try! JoltMapPose(
    latitude: 37.806, longitude: -122.426, distance: 4800, heading: 12, pitch: 30)
  private let second = try! JoltMapPose(
    latitude: 37.819, longitude: -122.478, distance: 7300, heading: 85, pitch: 52)
  init() {
    camera = try! scope.retain(JoltMapCamera(first))
    latitude = try! scope.value(first.latitude)
    longitude = try! scope.value(first.longitude)
    yaw = try! scope.value(0)
    light = try! scope.value(800)
    roughness = try! scope.value(0.2)
    fov = try! scope.value(38)
    let shape = SCNBox(width: 1.65, height: 1.15, length: 0.9, chamferRadius: 0.15)
    let material = SCNMaterial()
    #if os(macOS)
      material.diffuse.contents = NSColor.systemTeal
    #else
      material.diffuse.contents = UIColor.systemTeal
    #endif
    material.lightingModel = .physicallyBased
    shape.materials = [material]
    let node = SCNNode(geometry: shape)
    node.eulerAngles.x = 0.28
    scene.rootNode.addChildNode(node)
    let lens = SCNCamera()
    let cameraNode = SCNNode()
    cameraNode.camera = lens
    cameraNode.position.z = 5
    scene.rootNode.addChildNode(cameraNode)
    let source = SCNLight()
    let lightNode = SCNNode()
    source.type = .omni
    lightNode.light = source
    lightNode.position = SCNVector3(2, 3, 4)
    scene.rootNode.addChildNode(lightNode)
    _ = try! scope.retain(
      JoltSceneBinding(
        node: node, camera: lens, light: source, material: material,
        values: [.yaw: yaw, .intensity: light, .roughness: roughness, .fieldOfView: fov]))
  }
  func fly(_ outward: Bool) {
    let pose = outward ? second : first
    let timing = try! JoltTransition.tween(milliseconds: 1500, ease: .easeInOut)
    try? camera.fly(to: pose, transition: timing)
    try? latitude.animate(to: pose.latitude, transition: timing)
    try? longitude.animate(to: pose.longitude, transition: timing)
    try? yaw.animate(to: outward ? 1.8 : 0, transition: timing)
    try? light.animate(to: outward ? 1700 : 800, transition: timing)
    try? roughness.animate(to: outward ? 0.75 : 0.2, transition: timing)
    try? fov.animate(to: outward ? 52 : 38, transition: timing)
    status = outward ? "Bridge" : "Bay"
  }
}
struct AtlasStudio: View {
  @StateObject private var model = AtlasLabModel()
  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Bay atlas").font(.largeTitle.bold())
      JoltMap(
        camera: model.camera, latitude: model.latitude, longitude: model.longitude,
        label: "Destination"
      ) { Image(systemName: "mappin.circle.fill").font(.title).foregroundStyle(.orange) }
      .frame(height: 220)
      SceneView(scene: model.scene, options: []).frame(height: 175)
      HStack {
        Button("Fly to bridge") { model.fly(true) }.accessibilityIdentifier("atlas-out")
        Button("Return") { model.fly(false) }.accessibilityIdentifier("atlas-in")
      }.buttonStyle(.bordered)
      Text(model.status).accessibilityIdentifier("atlas-status")
    }.padding().joltScope(model.scope)
  }
}
