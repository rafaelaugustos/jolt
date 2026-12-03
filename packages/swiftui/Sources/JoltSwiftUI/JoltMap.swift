import JoltCore
import MapKit
import SwiftUI

public struct JoltMapPose: Equatable, Sendable {
  public let latitude, longitude, distance, heading, pitch: Double
  public init(
    latitude: Double, longitude: Double, distance: Double, heading: Double = 0,
    pitch: Double = 0
  ) throws {
    guard (-90...90).contains(latitude), (-180...180).contains(longitude),
      distance.isFinite, distance > 0, distance <= 1e9, heading.isFinite,
      (0...90).contains(pitch)
    else { throw JoltError.invalidMotion }
    self.latitude = latitude
    self.longitude = longitude
    self.distance = distance
    self.heading = heading.truncatingRemainder(dividingBy: 360)
    self.pitch = pitch
  }
  var camera: MapCamera {
    .init(
      centerCoordinate: .init(latitude: latitude, longitude: longitude), distance: distance,
      heading: heading, pitch: pitch)
  }
  var channels: [String: Double] {
    [
      "latitude": latitude, "longitude": longitude, "distance": distance, "heading": heading,
      "pitch": pitch,
    ]
  }
}

@MainActor public final class JoltMapCamera: ObservableObject, JoltResource {
  @Published public private(set) var pose: JoltMapPose
  public let group: JoltPropertyGroup
  private let clock: JoltClock
  private var observations: [JoltObservation] = []
  private var presented: JoltMapPose?
  private var paused = false, suspended = false, preparing = false
  public var disposed: Bool { group.disposed }
  @Published public private(set) var active = true
  public init(_ pose: JoltMapPose, clock: JoltClock = .shared) throws {
    self.pose = pose
    self.clock = clock
    let values = try pose.channels.mapValues { try JoltMotionValue($0, clock: clock) }
    group = try .init(values, clock: clock)
    for value in values.values {
      observations.append(
        try value.subscribe { [weak self] _ in
          guard let self else { return }
          self.clock.derive(ObjectIdentifier(self)) { [weak self] in self?.publish() }
        })
    }
  }
  private static func wrap(_ angle: Double) -> Double {
    let a = angle.truncatingRemainder(dividingBy: 360)
    return a > 180 ? a - 360 : a < -180 ? a + 360 : a
  }
  private func publish() {
    guard !paused, !suspended, !disposed, !preparing else { return }
    let v = group.values
    if let next = try? JoltMapPose(
      latitude: min(90, max(-90, v["latitude"]!.value)),
      longitude: Self.wrap(v["longitude"]!.value), distance: max(1, v["distance"]!.value),
      heading: v["heading"]!.value, pitch: min(90, max(0, v["pitch"]!.value)))
    {
      pose = next
    }
  }
  public func presentedCamera(_ camera: MapCamera) {
    guard !paused, !suspended, !disposed else { return }
    presented = try? .init(
      latitude: camera.centerCoordinate.latitude, longitude: camera.centerCoordinate.longitude,
      distance: camera.distance, heading: camera.heading, pitch: camera.pitch)
  }
  public func fly(
    to destination: JoltMapPose, transition: JoltTransition = .spring(.smooth),
    reducedMotion: Bool = false
  ) throws {
    guard !disposed else { throw JoltError.disposed }
    let origin = presented ?? pose
    preparing = true
    group.cancel()
    defer {
      preparing = false
      publish()
    }
    for (key, value) in origin.channels { try group.values[key]!.set(value) }
    var targets = destination.channels
    targets["longitude"] = origin.longitude + Self.wrap(destination.longitude - origin.longitude)
    targets["heading"] = origin.heading + Self.wrap(destination.heading - origin.heading)
    try group.animate(to: targets, transition: transition, reducedMotion: reducedMotion)
  }
  public func pause() {
    paused = true
    active = false
    group.pause()
  }
  public func play() {
    paused = false
    active = !disposed && !suspended
    group.play()
    publish()
  }
  public func suspend() {
    suspended = true
    active = false
    group.suspend()
  }
  public func resume() {
    suspended = false
    active = !disposed && !paused
    group.resume()
    publish()
  }
  public func dispose() {
    active = false
    for observation in observations { observation.dispose() }
    observations.removeAll()
    group.dispose()
    for value in group.values.values { value.dispose() }
  }
}

public struct JoltMap<AnnotationContent: View>: View {
  @ObservedObject private var camera: JoltMapCamera
  @ObservedObject private var latitude: JoltMotionValue
  @ObservedObject private var longitude: JoltMotionValue
  @State private var position: MapCameraPosition
  @State private var annotation: CLLocationCoordinate2D
  @JoltSceneActivity private var active
  private let label: String, content: AnnotationContent
  public init(
    camera: JoltMapCamera, latitude: JoltMotionValue, longitude: JoltMotionValue,
    label: String, @ViewBuilder annotation: () -> AnnotationContent
  ) {
    self.camera = camera
    self.latitude = latitude
    self.longitude = longitude
    self.label = label
    self.content = annotation()
    _position = .init(initialValue: .camera(camera.pose.camera))
    _annotation = .init(
      initialValue: .init(
        latitude: min(90, max(-90, latitude.value)), longitude: min(180, max(-180, longitude.value))
      ))
  }
  private func updateAnnotation() {
    guard camera.active else { return }
    annotation = .init(
      latitude: min(90, max(-90, latitude.value)), longitude: min(180, max(-180, longitude.value)))
  }
  public var body: some View {
    Map(position: $position) {
      Annotation(label, coordinate: annotation) { content }
    }.onMapCameraChange(frequency: .continuous) { change in camera.presentedCamera(change.camera) }
      .onChange(of: latitude.value) { _, _ in updateAnnotation() }
      .onChange(of: longitude.value) { _, _ in updateAnnotation() }
      .onChange(of: camera.active) { _, _ in updateAnnotation() }
      .onChange(of: camera.pose) { _, pose in position = .camera(pose.camera) }
      .onAppear { if active { camera.resume() } else { camera.suspend() } }
      .onDisappear { camera.suspend() }.onChange(of: active) { _, on in
        if on { camera.resume() } else { camera.suspend() }
      }
      .modifier(JoltActivityProvider($active))
  }
}
