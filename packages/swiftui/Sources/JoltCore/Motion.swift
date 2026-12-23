import Foundation

public enum JoltError: Error, Equatable {
  case invalidPose
  case invalidTransition
  case invalidMotion
  case invalidPreset
  case disposed
  case invalidTimeline
}

/// Immutable target values: points, scale factors, degrees and opacity 0...1.
/// `rotateX`/`rotateY` turn around the view's centre; `shadow` is one outer shadow.
public struct JoltPose: Equatable, Sendable {
  public let x: Double
  public let y: Double
  public let scaleX: Double
  public let scaleY: Double
  public let rotate: Double
  public let rotateX: Double
  public let rotateY: Double
  public let opacity: Double
  public let shadow: JoltShadow?
  public static let identity = JoltPose(unchecked: 0, 0, 1, 1, 0, 1)

  public init(
    x: Double = 0, y: Double = 0, scaleX: Double = 1, scaleY: Double = 1, rotate: Double = 0,
    rotateX: Double = 0, rotateY: Double = 0, opacity: Double = 1, shadow: JoltShadow? = nil
  ) throws {
    guard [x, y, scaleX, scaleY, rotate, rotateX, rotateY, opacity].allSatisfy(\.isFinite),
      (0...1).contains(opacity)
    else { throw JoltError.invalidPose }
    self.init(
      unchecked: x, y, scaleX, scaleY, rotate, opacity, rotateX: rotateX, rotateY: rotateY,
      shadow: shadow)
  }
  public init(
    x: Double = 0, y: Double = 0, scale: Double, rotate: Double = 0, rotateX: Double = 0,
    rotateY: Double = 0, opacity: Double = 1, shadow: JoltShadow? = nil
  ) throws {
    try self.init(
      x: x, y: y, scaleX: scale, scaleY: scale, rotate: rotate, rotateX: rotateX,
      rotateY: rotateY, opacity: opacity, shadow: shadow)
  }
  /// Transform channels in order: x, y, scaleX, scaleY, rotate, rotateX, rotateY.
  public var transform: [Double] { [x, y, scaleX, scaleY, rotate, rotateX, rotateY] }
  init(
    unchecked x: Double, _ y: Double, _ scaleX: Double, _ scaleY: Double, _ rotate: Double,
    _ opacity: Double, rotateX: Double = 0, rotateY: Double = 0, shadow: JoltShadow? = nil
  ) {
    self.x = x
    self.y = y
    self.scaleX = scaleX
    self.scaleY = scaleY
    self.rotate = rotate
    self.rotateX = rotateX
    self.rotateY = rotateY
    self.opacity = opacity
    self.shadow = shadow
  }
}

public enum JoltSpring: String, CaseIterable, Sendable { case smooth, snappy, bouncy }
public enum JoltEase: String, CaseIterable, Sendable {
  case linear, ease, easeIn, easeOut, easeInOut
}

/// Validated finite transition. Execution and interruption belong to the platform adapter.
public enum JoltHapticStyle: String, Sendable { case light, medium, heavy }
public struct JoltTransition: Equatable, Sendable {
  public private(set) var arrivalHaptic: JoltHapticStyle?
  public func haptic(_ style: JoltHapticStyle?) -> Self {
    var transition = self
    transition.arrivalHaptic = style
    return transition
  }
  /// Milliseconds the motion holds its start before it moves, 0...60 000.
  public private(set) var delay: Double = 0
  public func delay(_ milliseconds: Double) throws -> Self {
    guard milliseconds.isFinite, (0...60_000).contains(milliseconds) else {
      throw JoltError.invalidTransition
    }
    var transition = self
    transition.delay = milliseconds
    return transition
  }
  public enum Kind: Equatable, Sendable {
    case tween(milliseconds: Double, curve: [Double])
    case spring(mass: Double, stiffness: Double, damping: Double)
    /// Ballistic flights toward the target, which acts as a floor.
    case gravity(acceleration: Double, restitution: Double)
    /// Several eased segments; a stop can pass the target or go back past the start.
    case segments(milliseconds: Double, stops: [JoltProgressStop])
  }
  public let kind: Kind
  init(kind: Kind) { self.kind = kind }
  public static func tween(milliseconds: Double = 300, ease: JoltEase = .easeOut) throws -> Self {
    try cubicBezier(milliseconds: milliseconds, points: Definitions.curve(ease))
  }
  public static func cubicBezier(milliseconds: Double, points: [Double]) throws -> Self {
    guard milliseconds.isFinite, milliseconds >= 0, milliseconds <= 60_000,
      points.count == 4, points.allSatisfy(\.isFinite), (0...1).contains(points[0]),
      (0...1).contains(points[2])
    else { throw JoltError.invalidTransition }
    return Self(kind: .tween(milliseconds: milliseconds, curve: points))
  }
  public static func spring(_ name: JoltSpring) -> Self { Self(kind: Definitions.spring(name)) }
  public static func spring(mass: Double = 1, stiffness: Double, damping: Double) throws -> Self {
    guard [mass, stiffness, damping].allSatisfy(\.isFinite), mass > 0, stiffness > 0, damping > 0
    else { throw JoltError.invalidTransition }
    return Self(kind: .spring(mass: mass, stiffness: stiffness, damping: damping))
  }
  /// Falls to the target and bounces on it. `acceleration` is in units per second squared;
  /// `restitution` is the fraction of the impact speed each bounce keeps, 0 up to 1 (excluded).
  public static func gravity(acceleration: Double = 1800, restitution: Double = 0.55) throws
    -> Self
  {
    guard acceleration.isFinite, acceleration > 0, restitution.isFinite, restitution >= 0,
      restitution < 1
    else { throw JoltError.invalidTransition }
    return Self(kind: .gravity(acceleration: acceleration, restitution: restitution))
  }
  /// Eased segments between progress stops: 0 is the start, 1 the target. The first stop is
  /// 0 at 0 and the last one is 1 at 1.
  public static func segments(milliseconds: Double, stops: [JoltProgressStop]) throws -> Self {
    guard milliseconds.isFinite, milliseconds >= 0, milliseconds <= 60_000,
      (2...256).contains(stops.count), stops.first?.at == 0, stops.first?.progress == 0,
      stops.last?.at == 1, stops.last?.progress == 1,
      zip(stops, stops.dropFirst()).allSatisfy({ $0.at < $1.at })
    else { throw JoltError.invalidTransition }
    return Self(kind: .segments(milliseconds: milliseconds, stops: stops))
  }
}

/// One stop of `JoltTransition.segments`. `curve` eases the segment that starts here.
public struct JoltProgressStop: Hashable, Sendable {
  public let progress: Double
  public let at: Double
  public let curve: [Double]
  public init(_ progress: Double, at: Double, ease: JoltEase = .linear) throws {
    try self.init(progress, at: at, curve: Definitions.curve(ease))
  }
  public init(_ progress: Double, at: Double, curve: [Double]) throws {
    guard progress.isFinite, abs(progress) <= 1000, at.isFinite, (0...1).contains(at),
      curve.count == 4, curve.allSatisfy(\.isFinite), (0...1).contains(curve[0]),
      (0...1).contains(curve[2])
    else { throw JoltError.invalidTransition }
    self.init(unchecked: progress, at, curve)
  }
  init(unchecked progress: Double, _ at: Double, _ curve: [Double]) {
    self.progress = progress
    self.at = at
    self.curve = curve
  }
}

public enum JoltPreset: String, CaseIterable, Sendable {
  case fadeIn, fadeInUp, fadeInDown, fadeInLeft, fadeInRight, zoomIn, popIn, flipInX, flipInY
  case fadeOut, fadeOutUp, fadeOutDown, fadeOutLeft, fadeOutRight, zoomOut, popOut
  /// False is the explicit recipe start; true is its endpoint. This does not remove a view.
  public func pose(active: Bool) -> JoltPose {
    var x = 0.0, y = 0.0, scale = 1.0, rotateX = 0.0, rotateY = 0.0, opacity = 1.0
    for channel in Definitions.channels(self) {
      let value = active ? channel.to : channel.from
      switch channel.property {
      case .x: x = value ?? x
      case .y: y = value ?? y
      case .scale: scale = value ?? scale
      case .rotateX: rotateX = value ?? rotateX
      case .rotateY: rotateY = value ?? rotateY
      case .opacity: opacity = value ?? opacity
      }
    }
    return JoltPose(unchecked: x, y, scale, scale, 0, opacity, rotateX: rotateX, rotateY: rotateY)
  }
  public var transformTransition: JoltTransition {
    Definitions.channels(self).first(where: { $0.property != .opacity }).map {
      JoltTransition(kind: $0.kind)
    } ?? .spring(.smooth)
  }
  public var opacityTransition: JoltTransition {
    Definitions.channels(self).first(where: { $0.property == .opacity }).map {
      JoltTransition(kind: $0.kind)
    } ?? .spring(.smooth)
  }
}
