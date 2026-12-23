import Foundation

/// Shared presets that play around the resting pose and return to it.
public enum JoltAttention: String, CaseIterable, Sendable {
  case pulse, bounce, shake, wiggle, heartbeat, jelly, flash, tada, spin
}

/// One pass of an attention preset. `milliseconds` stretches the shared recipe.
public struct JoltAttentionMotion: Sendable {
  public let attention: JoltAttention
  public let duration: Double
  /// False when the preset only changes opacity, which Reduce Motion keeps.
  public let moves: Bool
  private let channels: [Definitions.AttentionChannel]

  public init(_ attention: JoltAttention, milliseconds: Double? = nil) throws {
    let definition = Definitions.attention(attention)
    let duration = milliseconds ?? definition.milliseconds
    guard duration.isFinite, duration > 0, duration <= 60_000 else {
      throw JoltError.invalidPreset
    }
    self.attention = attention
    self.duration = duration
    channels = definition.channels
    moves = definition.channels.contains { $0.property != .opacity }
  }

  /// The pose to compose over the view's own; it is the identity at both ends of a pass, except
  /// for `spin`, which ends on a full turn.
  public func pose(at milliseconds: Double) -> JoltPose {
    let progress = min(1, max(0, milliseconds.isFinite ? milliseconds / duration : 1))
    var x = 0.0, y = 0.0, scale = 1.0, scaleX = 1.0, scaleY = 1.0, rotate = 0.0, opacity = 1.0
    for channel in channels {
      let value = Self.value(channel, progress)
      switch channel.property {
      case .x: x = value
      case .y: y = value
      case .scale: scale = value
      case .scaleX: scaleX = value
      case .scaleY: scaleY = value
      case .rotate: rotate = value
      case .opacity: opacity = min(1, max(0, value))
      }
    }
    return JoltPose(unchecked: x, y, scale * scaleX, scale * scaleY, rotate, opacity)
  }

  private static func value(_ channel: Definitions.AttentionChannel, _ progress: Double) -> Double {
    let times = channel.times
    var index = 0
    while index < times.count - 2 && progress > times[index + 1] { index += 1 }
    let from = channel.values[index]
    let local = (progress - times[index]) / (times[index + 1] - times[index])
    let curve = channel.curves.count == 1 ? channel.curves[0] : channel.curves[index]
    return from + (channel.values[index + 1] - from) * JoltCurve.bezier(local, curve)
  }
}
