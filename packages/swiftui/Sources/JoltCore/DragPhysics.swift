import Foundation

/// Release and resistance math shared with the NativeScript and Web drags
/// (`src/core/drag-physics.ts`, `src/core/drag-resistance.ts`).
public enum JoltDragPhysics {
  /// Where a release would coast to: position plus the finite decay of its velocity.
  public static func projection(from: Double, velocity: Double, friction: Double = 0.998) -> Double {
    (try? JoltDecayMotion(from: from, velocity: velocity, friction: friction, precision: 0.25).to)
      ?? from
  }
  public static func clamp(_ value: Double, _ bounds: ClosedRange<Double>) -> Double {
    min(bounds.upperBound, max(bounds.lowerBound, value))
  }
  /// Position shown for a finger past a bound; it approaches, and never reaches, 0.55 × `length`.
  public static func resist(_ value: Double, _ bounds: ClosedRange<Double>, length: Double) -> Double {
    let edge = clamp(value, bounds)
    let distance = value - edge
    return edge + distance / (1 + abs(distance) / length) * 0.55
  }
  /// The finger position that shows `value`, so a new contact on a stretched view does not jump.
  public static func resume(_ value: Double, _ bounds: ClosedRange<Double>, length: Double) -> (
    origin: Double, length: Double
  ) {
    let edge = clamp(value, bounds)
    let distance = value - edge
    let length = max(length, abs(distance) * 4)
    return (edge + distance / (0.55 - abs(distance) / length), length)
  }
  /// Speed of the shown position for a finger speed at `value`.
  public static func resistance(_ value: Double, _ bounds: ClosedRange<Double>, length: Double)
    -> Double
  {
    let distance = abs(value - clamp(value, bounds))
    return distance == 0 ? 1 : 0.55 / pow(1 + distance / length, 2)
  }
}

/// One axis of a drag release: a spring to a chosen stop, or a coast that ends inside its bounds.
/// With `rubberband`, an edge absorbs the speed that is left; without it, the edge stops the view.
public struct JoltDragMotion: Sendable {
  public let from: Double, to: Double, duration: Double
  private let coast: JoltDecayMotion?
  private let collision: Double
  private let spring: JoltScalarMotion?
  private let bounds: ClosedRange<Double>?

  public init(
    from: Double, velocity: Double, bounds: ClosedRange<Double>, target: Double? = nil,
    friction: Double = 0.998, rubberband: Bool = false, transition: JoltTransition,
    precision: Double = 0.25
  ) throws {
    guard bounds.lowerBound.isFinite, bounds.upperBound.isFinite else {
      throw JoltError.invalidMotion
    }
    let edge = JoltDragPhysics.clamp(from, bounds)
    self.from = from
    self.bounds = rubberband ? nil : bounds
    if target != nil || from != edge {
      let to = target ?? edge
      let spring = try JoltScalarMotion(
        from: from, to: to, velocity: velocity, transition: transition, precision: precision)
      self.to = to
      self.spring = spring
      coast = nil
      collision = 0
      duration = spring.duration
      return
    }
    let coast = try JoltDecayMotion(
      from: from, velocity: velocity, friction: friction, precision: precision)
    let to = JoltDragPhysics.clamp(coast.to, bounds)
    self.coast = coast
    self.to = to
    if to == coast.to {
      collision = coast.duration
      spring = nil
      duration = coast.duration
      return
    }
    let rate = -log(friction)
    collision = max(0, -log1p(-(to - from) * rate * 1000 / velocity) / rate)
    guard rubberband else {
      spring = nil
      duration = collision
      return
    }
    let recovery = try JoltScalarMotion(
      from: to, to: to, velocity: coast.sample(at: collision).velocity, transition: transition,
      precision: precision)
    spring = recovery
    duration = collision + recovery.duration
  }

  public func sample(at milliseconds: Double) -> JoltScalarSample {
    let time = milliseconds.isFinite ? max(0, milliseconds) : duration
    if time >= duration { return .init(position: to, velocity: 0, completed: true) }
    if let coast, time < collision || spring == nil { return coast.sample(at: time) }
    let sample = spring!.sample(at: time - collision)
    guard let bounds else { return sample }
    let position = JoltDragPhysics.clamp(sample.position, bounds)
    return .init(
      position: position, velocity: position == sample.position ? sample.velocity : 0,
      completed: sample.completed)
  }
}
