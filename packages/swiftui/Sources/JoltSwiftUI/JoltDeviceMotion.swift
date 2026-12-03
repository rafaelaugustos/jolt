import Combine
import JoltCore
import Foundation
#if os(iOS)
  import CoreMotion
  import UIKit
  import simd
#endif

/// Device axes in portrait orientation. Rotation is relative XYZ in radians, gravity is in m/s².
public struct JoltSensorSample: Sendable {
  public let rotation: SIMD3<Double>
  public let gravity: SIMD3<Double>
  public init(rotation: SIMD3<Double>, gravity: SIMD3<Double>) throws {
    for axis in 0..<3 {
      guard rotation[axis].isFinite, gravity[axis].isFinite,
        abs(rotation[axis]) <= 1e12, abs(gravity[axis]) <= 1e12 else { throw JoltError.invalidMotion }
    }
    self.rotation = rotation
    self.gravity = gravity
  }
}

@MainActor public struct JoltSensorAxes {
  public let x, y, z: JoltMotionValue
  fileprivate init(clock: JoltClock) throws {
    x = try .init(0, clock: clock)
    y = try .init(0, clock: clock)
    z = try .init(0, clock: clock)
  }
  fileprivate func apply(_ axes: SIMD3<Double>) {
    try? x.set(axes.x)
    try? y.set(axes.y)
    try? z.set(axes.z)
  }
  fileprivate func dispose() { x.dispose(); y.dispose(); z.dispose() }
}

@MainActor public final class JoltDeviceMotion: ObservableObject, JoltResource {
  public enum Source: Sendable { case device, replay }
  public enum Status: String, Sendable { case stopped, live, replay, held, reduced, unavailable, disposed }
  public let source: Source
  public let rotation, gravity: JoltSensorAxes
  @Published public private(set) var status: Status = .stopped
  public var disposed: Bool { status == .disposed }
  private var requested = false
  private var paused = false
  private var suspended = false
  private var reduced = false
  private let clock: JoltClock
  #if os(iOS)
    private var manager: CMMotionManager?
    private var reference: simd_quatd?
    private var generation = 0
    private var foreground: Bool
    private var observations = Set<AnyCancellable>()
  #endif

  public init(source: Source = .device, clock: JoltClock = .shared) throws {
    self.source = source
    self.clock = clock
    rotation = try .init(clock: clock)
    gravity = try .init(clock: clock)
    #if os(iOS)
      foreground = UIApplication.shared.applicationState != .background
      let center = NotificationCenter.default
      for name in [UIApplication.didEnterBackgroundNotification,
        UIApplication.didBecomeActiveNotification, UIAccessibility.reduceMotionStatusDidChangeNotification] {
        center.publisher(for: name).receive(on: DispatchQueue.main).sink { [weak self] event in
          guard let self else { return }
          if event.name == UIApplication.didEnterBackgroundNotification { self.foreground = false }
          if event.name == UIApplication.didBecomeActiveNotification { self.foreground = true }
          self.sync()
        }.store(in: &observations)
      }
    #endif
  }
  public func start() { requested = true; sync() }
  public func stop() { requested = false; sync() }
  public func pause() { paused = true; sync() }
  public func play() { paused = false; sync() }
  public func suspend() { suspended = true; sync() }
  public func resume() { suspended = false; sync() }
  public func setReducedMotion(_ value: Bool) { reduced = value; sync() }
  /// Apply one recorded sample. The caller owns replay timing; held sources drop samples.
  public func replay(_ sample: JoltSensorSample) throws {
    guard !disposed else { throw JoltError.disposed }
    guard source == .replay else { throw JoltError.invalidMotion }
    sync()
    guard status == .replay else { return }
    apply(sample)
  }
  private func apply(_ sample: JoltSensorSample) {
    rotation.apply(sample.rotation)
    gravity.apply(sample.gravity)
  }
  private func sync() {
    guard !disposed else { return }
    var held = paused || suspended
    #if os(iOS)
      held = held || !foreground
    #endif
    let next: Status
    if !requested { next = .stopped }
    else if reduced || clock.reducedMotion { next = .reduced }
    else if held { next = .held }
    else if source == .replay { next = .replay }
    else {
      #if os(iOS)
        if manager == nil { manager = CMMotionManager() }
        next = manager?.isDeviceMotionAvailable == true &&
          (Bundle.main.object(forInfoDictionaryKey: "NSMotionUsageDescription") as? String)?.isEmpty == false
          ? .live : .unavailable
      #else
        next = .unavailable
      #endif
    }
    guard next != status else { return }
    endUpdates()
    status = next
    if next == .reduced { rotation.apply(.zero); gravity.apply(.zero) }
    #if os(iOS)
      if next == .live { beginUpdates() }
    #endif
  }
  private func endUpdates() {
    #if os(iOS)
      generation += 1
      manager?.stopDeviceMotionUpdates()
      reference = nil
    #endif
  }
  #if os(iOS)
    private func beginUpdates() {
      let epoch = generation
      manager?.deviceMotionUpdateInterval = 1.0 / 60
      manager?.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: .main) { [weak self] motion, error in
        MainActor.assumeIsolated {
          guard let self, self.status == .live, self.generation == epoch else { return }
          if error != nil {
            self.endUpdates()
            self.status = .unavailable
            return
          }
          guard let motion else { return }
          let q = motion.attitude.quaternion
          let attitude = simd_quatd(ix: -q.x, iy: -q.y, iz: -q.z, r: q.w).normalized
          let reference = self.reference ?? attitude
          self.reference = reference
          let v = (reference.inverse * attitude).vector
          let angles = SIMD3(
            atan2(2 * (v.w*v.x + v.y*v.z), 1 - 2 * (v.x*v.x + v.y*v.y)),
            asin(min(1, max(-1, 2 * (v.w*v.y - v.z*v.x)))),
            atan2(2 * (v.w*v.z + v.x*v.y), 1 - 2 * (v.y*v.y + v.z*v.z)))
          let g = motion.gravity
          if let sample = try? JoltSensorSample(rotation: angles, gravity: SIMD3(g.x, g.y, g.z) * 9.80665) {
            self.apply(sample)
          }
        }
      }
    }
  #endif
  public func dispose() {
    guard !disposed else { return }
    endUpdates()
    #if os(iOS)
      observations.removeAll()
      manager = nil
    #endif
    status = .disposed
    rotation.dispose()
    gravity.dispose()
  }
}
