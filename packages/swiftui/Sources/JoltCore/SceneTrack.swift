import Foundation

typealias SceneCurve = @Sendable (Double) -> Double

let sceneTransforms = ["x", "y", "scaleX", "scaleY", "rotate", "rotateX", "rotateY", "opacity"]
func sceneMultiplies(_ property: String) -> Bool {
  property == "opacity" || property.hasPrefix("scale")
}
func sceneIsColor(_ property: String) -> Bool {
  property == "color" || property.hasSuffix("Color")
}
private func scenePrecision(_ property: String) -> Double {
  switch property {
  case "x", "y": 0.25
  case "scaleX", "scaleY": 0.001
  case "opacity", "shadowOpacity": 0.002
  default: 0.1
  }
}
private func sceneClamp(_ property: String, _ value: Double) -> Double {
  if property == "shadowOpacity" { return min(1, max(0, value)) }
  let floors = property == "shadowRadius" || property == "elevation"
    || property.hasPrefix("border")
  return floors ? max(0, value) : value
}

/// Reads, merges and resolves transitions as `src/core/transition.ts` does.
struct SceneTransition {
  private static let springKeys = ["stiffness", "damping", "mass", "bounce", "velocity"]
  private static let curveKeys =
    ["type", "duration", "ease", "times", "easeTrack", "acceleration", "restitution"] + springKeys
  private static let timingKeys = ["delay", "repeat", "repeatType", "repeatDelay"]
  private static let named: [String: JoltJSONObject] = [
    "smooth": .init([("type", "spring"), ("duration", 500), ("bounce", 0)]),
    "snappy": .init([("type", "spring"), ("duration", 400), ("bounce", 0.15)]),
    "bouncy": .init([("type", "spring"), ("duration", 550), ("bounce", 0.4)]),
  ]

  let values: JoltJSONObject
  private var inherited: Set<String> = []

  init(_ reference: JoltJSON?, curves: JoltJSONObject?) throws {
    guard let reference else {
      values = .init()
      return
    }
    if let name = reference.string {
      guard let curve = Self.named[name] ?? curves?[name]?.object else {
        throw JoltSceneError("Unknown curve \"\(name)\".")
      }
      values = curve
    } else if let curve = reference.object {
      values = curve
    } else {
      throw JoltSceneError("A transition must be a curve or the name of one.")
    }
    if let key = values.keys.first(where: {
      !Self.curveKeys.contains($0) && !Self.timingKeys.contains($0)
    }) {
      throw JoltSceneError("\"\(key)\" is not a transition key.")
    }
  }
  private init(_ values: JoltJSONObject, inherited: Set<String>) {
    self.values = values
    self.inherited = inherited
  }

  private func has(_ keys: [String]) -> Bool { keys.contains(where: values.has) }
  private var isSpring: Bool { values["type"]?.string == "spring" || has(Self.springKeys) }

  func merged(with override: Self) -> Self {
    func timing(_ values: JoltJSONObject) -> JoltJSONObject {
      .init(values.entries.filter { Self.timingKeys.contains($0.key) }.map { ($0.key, $0.value) })
    }
    func over(_ base: JoltJSONObject, _ top: JoltJSONObject) -> JoltJSONObject {
      .init((base.entries + top.entries).map { ($0.key, $0.value) })
    }
    if !override.has(Self.curveKeys) {
      return .init(over(values, timing(override.values)), inherited: [])
    }
    let falls = [self, override].contains { $0.values["type"]?.string == "gravity" }
    if !has(Self.curveKeys) || falls || isSpring || override.isSpring {
      return .init(over(timing(values), override.values), inherited: [])
    }
    return .init(
      over(values, override.values),
      inherited: Set(Self.curveKeys.filter { values.has($0) && !override.values.has($0) }))
  }

  private static func easings(_ ease: JoltJSON?) -> [JoltJSON]? {
    guard let list = ease?.array, let first = list.first, first.number == nil else { return nil }
    return list
  }
  private func fitted(_ count: Int) -> JoltJSONObject {
    var fitted = values
    if inherited.contains("times"), let times = fitted["times"]?.array, times.count != count {
      fitted["times"] = nil
    }
    let segments = Self.easings(fitted["ease"])?.count
    if inherited.contains("ease"), (segments ?? count - 1) != count - 1 { fitted["ease"] = nil }
    if inherited.contains("easeTrack"), segments != nil { fitted["easeTrack"] = nil }
    return fitted
  }

  func track(
    _ property: String, _ frames: [Double], velocity: Double, wait: Double, seed: Double,
    reduced: Bool
  ) throws -> SceneTrack {
    let values = fitted(frames.count)
    let eased = property == "opacity" || !sceneTransforms.contains(property)
    let kind =
      values["type"]?.string
      ?? (Self.springKeys.contains(where: values.has)
        ? "spring"
        : Self.curveKeys.contains(where: values.has) || eased || frames.count > 2
          ? "tween" : "spring")
    func number(_ key: String, _ fallback: Double, _ valid: (Double) -> Bool) throws -> Double {
      guard let value = values[key] else { return fallback }
      guard let number = value.number, number.isFinite, valid(number) else {
        throw JoltSceneError("Invalid \(key) for \"\(property)\".")
      }
      return number
    }
    let delay = try number("delay", 0) { $0 >= 0 } + wait
    let plays: Double =
      values["repeat"]?.string == "infinite"
      ? .infinity : try number("repeat", 0) { $0 >= 0 && $0 == $0.rounded() }
    let reverse = values["repeatType"]?.string == "reverse"
    let pauses = values["repeatDelay"]?.array?.compactMap(\.number)
    let pause = try pauses == nil ? number("repeatDelay", 0) { $0 >= 0 } : 0
    let range = pauses ?? [pause, pause]
    guard range.count == 2, range[0] >= 0, range[0] <= range[1] else {
      throw JoltSceneError("Invalid repeatDelay for \"\(property)\".")
    }

    if reduced && property != "opacity" {
      let backwards = plays == .infinity || (reverse && plays.truncatingRemainder(dividingBy: 2) == 1)
      return .instant(sceneClamp(property, backwards ? frames[0] : frames[frames.count - 1]))
    }

    let precision = scenePrecision(property)
    var motion: SceneMotion
    switch kind {
    case "gravity":
      guard property == "x" || property == "y", frames.count == 2 else {
        throw JoltSceneError("Gravity moves x or y from a start to one landing position.")
      }
      let fall = try JoltGravityMotion(
        from: frames[0], to: frames[1], velocity: number("velocity", velocity) { _ in true },
        acceleration: number("acceleration", 1800) { $0 > 0 },
        restitution: number("restitution", 0.55) { $0 >= 0 && $0 < 1 }, precision: precision)
      motion = .init(
        duration: fall.duration, first: frames[0], last: frames[1],
        position: { fall.sample(at: $0).position }, velocity: { fall.sample(at: $0).velocity })
    case "spring":
      guard frames.count == 2 else {
        throw JoltSceneError("A spring goes from one value to another; \"\(property)\" needs a tween.")
      }
      let physical = ["stiffness", "damping", "mass"].contains(where: values.has)
      let omega = 2 * Double.pi / (try number("duration", 400) { $0 > 0 } / 1000)
      let bounce = min(max(try number("bounce", 0.15) { _ in true }, -0.99), 0.99)
      let ratio = bounce >= 0 ? 1 - bounce : 1 / (1 + bounce)
      motion = .spring(
        from: frames[0], to: frames[1], velocity: try number("velocity", velocity) { _ in true },
        mass: physical ? try number("mass", 1) { $0 > 0 } : 1,
        stiffness: physical ? try number("stiffness", 170) { $0 > 0 } : omega * omega,
        damping: physical ? try number("damping", 26) { $0 > 0 } : 2 * ratio * omega,
        precision: precision)
    case "tween":
      motion = try tween(values, property, frames, try number("duration", 300) { $0 >= 0 })
    default: throw JoltSceneError("Unknown curve type \"\(kind)\".")
    }
    let settles = kind == "spring" && plays == 0
    var repeats = plays
    var mirrored = reverse
    if range[1] > 0, plays > 0, motion.duration > 0 {
      motion = motion.pausing(range, repeats: plays, reverse: reverse, seed: seed)
      repeats = plays == .infinity ? .infinity : 0
      mirrored = false
    }
    return .init(
      motion, delay: delay, repeats: repeats, reverse: mirrored, settles: settles,
      carries: kind != "tween", clamp: { sceneClamp(property, $0) })
  }

  private func tween(
    _ values: JoltJSONObject, _ property: String, _ frames: [Double], _ duration: Double
  ) throws -> SceneMotion {
    let last = frames.count - 1
    var offsets = (0...last).map { Double($0) / Double(last) }
    if let times = values["times"] {
      offsets = times.array?.compactMap(\.number) ?? []
      guard offsets.count == frames.count, offsets.first == 0, offsets.last == 1,
        zip(offsets, offsets.dropFirst()).allSatisfy({ $0 <= $1 })
      else {
        throw JoltSceneError(
          "\"times\" needs one value per keyframe of \"\(property)\", going from 0 to 1.")
      }
    }
    let list = Self.easings(values["ease"])
    let starts = offsets
    @Sendable func index(_ progress: Double, _ limit: Int) -> Int {
      var index = 0
      while index < limit && progress > starts[index + 1] { index += 1 }
      return index
    }
    let position: SceneCurve
    if values["easeTrack"]?.bool == true {
      guard list == nil else { throw JoltSceneError("easeTrack takes a single ease.") }
      let ease = try sceneEasing(values["ease"])
      position = { time in
        let progress = ease(duration > 0 ? min(max(time / duration, 0), 1) : 1)
        let i = index(progress, last - 1)
        let span = starts[i + 1] - starts[i]
        if span <= 0 { return progress < starts[i] ? frames[i] : frames[i + 1] }
        return frames[i] + (frames[i + 1] - frames[i]) * (progress - starts[i]) / span
      }
    } else {
      let eases = try list?.map(sceneEasing) ?? Array(repeating: sceneEasing(values["ease"]), count: last)
      guard eases.count == last else {
        throw JoltSceneError("\"\(property)\" needs one easing per segment.")
      }
      position = { time in
        let progress = duration > 0 ? min(max(time / duration, 0), 1) : 1
        let i = index(progress, last - 1)
        let span = starts[i + 1] - starts[i]
        let local = span > 0 ? (progress - starts[i]) / span : 1
        return frames[i] + (frames[i + 1] - frames[i]) * eases[i](local)
      }
    }
    return .init(
      duration: duration, first: position(0), last: position(duration), position: position,
      velocity: { (position($0 + 0.5) - position($0 - 0.5)) * 1000 })
  }
}

func sceneEasing(_ description: JoltJSON?) throws -> SceneCurve {
  guard let description else { return try sceneEasing("easeOut") }
  if let points = description.array?.compactMap(\.number) {
    guard points.count == 4, (0...1).contains(points[0]), (0...1).contains(points[2]) else {
      throw JoltSceneError("A cubic Bézier easing needs four numbers.")
    }
    return { JoltCurve.bezier($0, points) }
  }
  if let samples = description["samples"]?.array?.compactMap(\.number), samples.count > 1 {
    return { progress in
      let position = min(1, max(0, progress)) * Double(samples.count - 1)
      let index = min(samples.count - 2, Int(position))
      return samples[index] + (samples[index + 1] - samples[index]) * (position - Double(index))
    }
  }
  let backIn: SceneCurve = { JoltCurve.bezier($0, [0.36, 0, 0.66, -0.56]) }
  let families: [String: SceneCurve] = [
    "circ": { 1 - sqrt(1 - min($0 * $0, 1)) },
    "back": backIn,
    "quad": { pow($0, 2) }, "cubic": { pow($0, 3) }, "quart": { pow($0, 4) },
    "quint": { pow($0, 5) },
    "sine": { $0 >= 1 ? 1 : 1 - cos($0 * .pi / 2) },
    "expo": { $0 <= 0 ? 0 : pow(2, 10 * $0 - 10) },
  ]
  let name = description.string ?? ""
  if let ease = JoltEase(rawValue: name) {
    let points = Definitions.curve(ease)
    return { JoltCurve.bezier($0, points) }
  }
  if name == "anticipate" {
    return { $0 <= 0.5 ? backIn(2 * $0) / 2 : $0 >= 1 ? 1 : 1 - pow(2, 10 - 20 * $0) / 2 }
  }
  for (suffix, form) in [("InOut", 2), ("Out", 1), ("In", 0)] where name.hasSuffix(suffix) {
    guard let ease = families[String(name.dropLast(suffix.count))] else { break }
    if form == 0 { return ease }
    if form == 1 { return { 1 - ease(1 - $0) } }
    return { $0 <= 0.5 ? ease(2 * $0) / 2 : (2 - ease(2 * (1 - $0))) / 2 }
  }
  throw JoltSceneError("Unknown easing \"\(name)\".")
}

struct SceneMotion: Sendable {
  let duration: Double
  let first: Double
  let last: Double
  let position: SceneCurve
  let velocity: SceneCurve

  static func spring(
    from: Double, to: Double, velocity: Double, mass: Double, stiffness: Double, damping: Double,
    precision: Double
  ) -> Self {
    let position: SceneCurve = {
      JoltScalarMotion.spring(
        time: $0, from: from, to: to, velocity: velocity, mass: mass, stiffness: stiffness,
        damping: damping
      ).position
    }
    // The portable core settles on this central difference, so durations agree step by step.
    let speed: SceneCurve = { (position($0 + 0.5) - position($0 - 0.5)) * 1000 }
    var duration = 0.0
    while duration < 10_000,
      abs(position(duration) - to) > precision || abs(speed(duration)) > precision * 10
    { duration += 1000.0 / 120 }
    let settled = duration.rounded(.up)
    return .init(
      duration: settled, first: from, last: to,
      position: { $0 >= settled ? to : position($0) }, velocity: { $0 >= settled ? 0 : speed($0) })
  }

  var arrival: Double {
    let steps = max(1, min(6000, Int((duration / 1000 * 60).rounded(.up))))
    func distance(_ step: Int) -> Double {
      abs(position(Double(step) / Double(steps) * duration) - last)
    }
    let tolerance = (0..<steps).reduce(0) { max($0, distance($1)) } * 0.05
    var step = steps
    while step > 0 && distance(step - 1) <= tolerance { step -= 1 }
    return Double(step) / Double(steps) * duration
  }

  private enum Part { case forward, backward, hold }
  func pausing(_ range: [Double], repeats: Double, reverse: Bool, seed: Double) -> Self {
    var draw = SceneRandom(seed)
    func pause() -> Double { range[0] + draw.next() * (range[1] - range[0]) }
    var parts: [(part: Part, duration: Double)] = []
    func play(_ backward: Bool) { parts.append((backward ? .backward : .forward, duration)) }
    if repeats.isFinite {
      for index in 0...Int(repeats) {
        if index > 0 { parts.append((.hold, pause())) }
        play(reverse && index % 2 == 1)
      }
    } else {
      for index in 0..<(range[0] == range[1] ? (reverse ? 2 : 1) : 16) {
        play(reverse && index % 2 == 1)
        parts.append((.hold, pause()))
      }
    }
    var starts: [Double] = []
    var total = 0.0
    for part in parts {
      starts.append(total)
      total += part.duration
    }
    let laid = parts
    let begins = starts
    let end = total
    let source = self
    let locate: @Sendable (Double) -> (Int, Double) = { requested in
      let time = max(0, min(end, requested))
      var index = 0
      while index < laid.count - 1 && time >= begins[index + 1] { index += 1 }
      return (index, time - begins[index])
    }
    let position: SceneCurve = { time in
      let (index, local) = locate(time)
      switch laid[index].part {
      case .forward: return source.position(local)
      case .backward: return source.position(source.duration - local)
      case .hold: return laid[index - 1].part == .forward ? source.last : source.first
      }
    }
    return .init(
      duration: end, first: first, last: position(end), position: position,
      velocity: { time in
        let (index, local) = locate(time)
        switch laid[index].part {
        case .forward: return source.velocity(local)
        case .backward: return -source.velocity(source.duration - local)
        case .hold: return 0
        }
      })
  }
}

/// Mulberry32, so a seed draws the same pauses here and in TypeScript.
struct SceneRandom {
  private var state: UInt32
  init(_ seed: Double) {
    let wrapped = (seed * 4_294_967_296).rounded(.down)
      .truncatingRemainder(dividingBy: 4_294_967_296)
    state = UInt32(wrapped < 0 ? wrapped + 4_294_967_296 : wrapped)
  }
  mutating func next() -> Double {
    state &+= 0x6d2b_79f5
    var t = (state ^ (state >> 15)) &* (state | 1)
    t ^= t &+ (t ^ (t >> 7)) &* (t | 61)
    return Double(t ^ (t >> 14)) / 4_294_967_296
  }
}

/// One property over time, with its delay and repeats.
struct SceneTrack: Sendable {
  let end: Double
  let arrival: Double
  let value: SceneCurve
  let velocity: SceneCurve

  init(end: Double, arrival: Double, value: @escaping SceneCurve, velocity: @escaping SceneCurve) {
    self.end = end
    self.arrival = arrival
    self.value = value
    self.velocity = velocity
  }
  static func instant(_ value: Double) -> Self {
    .init(end: 0, arrival: 0, value: { _ in value }, velocity: { _ in 0 })
  }
  init(
    _ motion: SceneMotion, delay: Double, repeats: Double, reverse: Bool, settles: Bool,
    carries: Bool, clamp: @escaping SceneCurve
  ) {
    let duration = motion.duration
    let active = duration == 0 ? 0 : duration * (repeats + 1)
    let backwards = reverse && repeats.truncatingRemainder(dividingBy: 2) == 1
    let local: @Sendable (Double) -> (Double, Double) = { elapsed in
      let time = elapsed - delay
      if time <= 0 { return (0, 1) }
      if time >= active { return (backwards ? 0 : duration, 1) }
      let play = (time / duration).rounded(.down)
      let within = time - play * duration
      return reverse && play.truncatingRemainder(dividingBy: 2) == 1
        ? (duration - within, -1) : (within, 1)
    }
    self.init(
      end: delay + active, arrival: settles ? delay + motion.arrival : delay + active,
      value: { clamp(motion.position(local($0).0)) },
      velocity: { elapsed in
        if elapsed < delay || (elapsed == delay && !carries) || elapsed >= delay + active {
          return 0
        }
        let (time, direction) = local(elapsed)
        return motion.velocity(time) * direction
      })
  }

  /// Follows a 0...1 progress along a path, on one of its coordinates.
  func along(_ path: JoltPath, _ axis: KeyPath<JoltPose, Double> & Sendable, offset: Double) -> Self {
    let at: SceneCurve = { ((try? path.sample($0)) ?? .identity)[keyPath: axis] }
    let (value, velocity, length) = (self.value, self.velocity, path.length)
    return .init(
      end: end, arrival: arrival, value: { at(value($0)) + offset },
      velocity: { elapsed in
        let position = value(elapsed)
        guard (0...1).contains(position) else { return 0 }
        let epsilon = min(1e-5, 0.01 / max(1, length))
        let (a, b) = (max(0, position - epsilon), min(1, position + epsilon))
        return (at(b) - at(a)) / (b - a) * velocity(elapsed)
      })
  }
}
