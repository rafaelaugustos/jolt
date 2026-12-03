import SceneKit
import SwiftUI

/// Adapter for an existing SceneKit scene. The app retains ownership of the scene and its nodes.
@MainActor public final class JoltSceneBinding: JoltResource {
  public enum Property: Hashable, Sendable {
    case x, y, z, pitch, yaw, roll, scale, fieldOfView, intensity, roughness, opacity
  }
  private weak var node: SCNNode?
  private weak var camera: SCNCamera?
  private weak var light: SCNLight?
  private weak var material: SCNMaterial?
  private let values: [Property: JoltMotionValue]
  private var observers: [JoltObservation] = []
  private var paused = false, suspended = false
  public private(set) var disposed = false
  public init(
    node: SCNNode, camera: SCNCamera? = nil, light: SCNLight? = nil,
    material: SCNMaterial? = nil, values: [Property: JoltMotionValue]
  ) throws {
    guard !values.isEmpty, values.values.allSatisfy({ !$0.disposed }),
      values[.fieldOfView] == nil || camera != nil, values[.intensity] == nil || light != nil,
      values[.roughness] == nil || material != nil
    else { throw JoltError.invalidMotion }
    self.node = node
    self.camera = camera
    self.light = light
    self.material = material
    self.values = values
    for value in values.values {
      observers.append(try value.subscribe { [weak self] _ in self?.apply() })
    }
    apply()
  }
  private func apply() {
    guard !disposed, !paused, !suspended, let node else { return }
    SCNTransaction.begin()
    SCNTransaction.disableActions = true
    defer { SCNTransaction.commit() }
    for (key, value) in values {
      let v = value.value
      switch key {
      case .x: node.simdPosition.x = Float(v)
      case .y: node.simdPosition.y = Float(v)
      case .z: node.simdPosition.z = Float(v)
      case .pitch: node.simdEulerAngles.x = Float(v)
      case .yaw: node.simdEulerAngles.y = Float(v)
      case .roll: node.simdEulerAngles.z = Float(v)
      case .scale: node.simdScale = .init(repeating: Float(max(0, v)))
      case .fieldOfView: camera?.fieldOfView = min(179, max(1, v))
      case .intensity: light?.intensity = max(0, v)
      case .roughness: material?.roughness.contents = NSNumber(value: min(1, max(0, v)))
      case .opacity: node.opacity = min(1, max(0, v))
      }
    }
  }
  public func pause() { paused = true }
  public func play() {
    paused = false
    apply()
  }
  public func suspend() { suspended = true }
  public func resume() {
    suspended = false
    apply()
  }
  public func dispose() {
    disposed = true
    for observer in observers { observer.dispose() }
    observers.removeAll()
  }
}
