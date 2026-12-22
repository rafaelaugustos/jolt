import Foundation

/// Ballistic flights against one fixed boundary, solved up front. Same equations and limits as
/// `src/core/gravity.ts`.
public struct JoltGravityMotion: Sendable {
  private struct Flight: Sendable {
    let start: Double, end: Double, origin: Double, speed: Double
  }
  public let from: Double, to: Double, duration: Double
  private let acceleration: Double, direction: Double
  private let flights: [Flight]

  public init(
    from: Double, to: Double, velocity: Double = 0, acceleration: Double = 1800,
    restitution: Double = 0.55, precision: Double = 0.001
  ) throws {
    guard [from, to, velocity, acceleration, restitution, precision].allSatisfy(\.isFinite),
      acceleration > 0, restitution >= 0, restitution < 1, precision > 0
    else { throw JoltError.invalidMotion }
    let direction = to < from ? -1.0 : 1.0
    let distance = abs(to - from)
    var speed = velocity * direction
    let impact = hypot(speed, sqrt(2 * acceleration * distance))
    guard impact.isFinite else { throw JoltError.invalidMotion }
    // This form avoids cancellation when moving quickly toward a nearby boundary.
    let first =
      speed >= 0
      ? (distance == 0 ? 0 : 2 * distance / (impact + speed)) : (impact - speed) / acceleration
    var flights: [Flight] = []
    var duration = 0.0
    func add(_ origin: Double, _ initial: Double, _ seconds: Double) throws {
      let end = duration + seconds * 1000
      guard end.isFinite, end <= 60_000, flights.count < 512 else { throw JoltError.invalidMotion }
      flights.append(.init(start: duration, end: end, origin: origin, speed: initial))
      duration = end
    }
    try add(-distance, speed, first)
    speed = impact * restitution
    while speed > precision * 10 || speed * speed / (2 * acceleration) > precision {
      try add(0, -speed, 2 * speed / acceleration)
      speed *= restitution
    }
    self.from = from
    self.to = to
    self.duration = duration
    self.acceleration = acceleration
    self.direction = direction
    self.flights = flights
  }

  public func sample(at milliseconds: Double) -> JoltScalarSample {
    let time = milliseconds.isFinite ? max(0, milliseconds) : duration
    if time >= duration { return .init(position: to, velocity: 0, completed: true) }
    var low = 0
    var high = flights.count - 1
    while low < high {
      let middle = (low + high) / 2
      if time >= flights[middle].end { low = middle + 1 } else { high = middle }
    }
    let flight = flights[low]
    let t = (time - flight.start) / 1000
    let offset = min(0, flight.origin + flight.speed * t + acceleration * t * t / 2)
    return .init(
      position: time == 0 ? from : to + direction * offset,
      velocity: direction * (flight.speed + acceleration * t), completed: false)
  }
}
