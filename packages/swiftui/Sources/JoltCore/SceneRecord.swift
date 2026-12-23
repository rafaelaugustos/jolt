import Foundation

/// Turns values captured over time into a motion document. Samples that a straight line between
/// their neighbors already explains are dropped, so the result stays short enough to edit by
/// hand. Same rules and output as `createRecorder` in TypeScript.
public final class JoltRecorder: @unchecked Sendable {
  private struct Take {
    let properties: [String]
    var times: [Double] = []
    var values: [[Double]]
  }
  private static let recordable = [
    "x", "y", "scale", "scaleX", "scaleY", "rotate", "rotateX", "rotateY", "opacity",
    "borderRadius", "borderWidth",
  ]
  private static let units: [Double] = [1, 10, 100, 1000, 10000, 100000, 1_000_000]
  private static func round(_ value: Double, _ places: Int) -> Double {
    (value * units[places] + 0.5).rounded(.down) / units[places]
  }
  private static func fine(_ property: String) -> Bool {
    property == "opacity" || property.hasPrefix("scale")
  }
  private static func slack(_ property: String) -> Double {
    property == "opacity"
      ? 0.01 : property.hasPrefix("scale") ? 0.005 : property.hasPrefix("border") ? 0.25 : 0.5
  }

  /// Milliseconds on a clock that never runs backwards, the default time of a capture.
  public static var now: Double { ProcessInfo.processInfo.systemUptime * 1000 }

  private let lock = NSLock()
  private let tolerance: Double?
  private let tolerances: [String: Double]
  private let sequence: String
  private var takes: [String: Take] = [:]
  private var cues: [(name: String, time: Double)] = []
  private var count = 0

  /// - Parameters:
  ///   - tolerance: The largest error a dropped sample may leave, for every property.
  ///   - tolerances: The same per property. The rest keep their defaults: half a point for
  ///     positions and angles, 0.01 for opacity, 0.005 for scale.
  ///   - sequence: Name of the sequence in the document.
  public init(
    tolerance: Double? = nil, tolerances: [String: Double] = [:], sequence: String = "recording"
  ) throws {
    guard tolerance.map({ $0 > 0 }) ?? true, tolerances.values.allSatisfy({ $0 > 0 }) else {
      throw JoltSceneError("A recording tolerance must be positive.")
    }
    self.tolerance = tolerance
    self.tolerances = tolerances
    self.sequence = sequence
  }

  /// Samples taken so far, over every node.
  public var samples: Int { lock.withLock { count } }

  /// One instant for some nodes. Give every property of a node in its first sample; later ones
  /// may leave properties out to hold them.
  public func capture(_ nodes: [String: [String: Double]], at time: Double = JoltRecorder.now)
    throws
  {
    guard time.isFinite else { throw JoltSceneError("Invalid capture time: \(time).") }
    try lock.withLock {
      for (node, values) in nodes {
        var take: Take
        if let existing = takes[node] {
          take = existing
        } else {
          for property in values.keys where !Self.recordable.contains(property) {
            throw JoltSceneError("A recording keeps numbers, not \"\(property)\".")
          }
          let properties = Self.recordable.filter { values[$0] != nil }
          if properties.isEmpty { continue }
          take = .init(properties: properties, values: properties.map { _ in [] })
        }
        for property in values.keys where !take.properties.contains(property) {
          throw JoltSceneError(
            "\"\(node)\" started without \(property): capture every property from its first sample.")
        }
        let last = take.times.count - 1
        if last >= 0, time < take.times[last] {
          throw JoltSceneError("\"\(node)\" was captured at \(take.times[last]) before \(time).")
        }
        let repeated = last >= 0 && time == take.times[last]
        var row: [Double] = []
        for (column, property) in take.properties.enumerated() {
          let value = values[property] ?? take.values[column][last]
          guard value.isFinite else {
            throw JoltSceneError("\"\(node)\" needs a finite \(property).")
          }
          row.append(value)
        }
        for column in row.indices {
          if repeated {
            take.values[column][last] = row[column]
          } else {
            take.values[column].append(row[column])
          }
        }
        if !repeated {
          take.times.append(time)
          count += 1
        }
        takes[node] = take
      }
    }
  }

  public func cue(_ name: String, at time: Double = JoltRecorder.now) throws {
    guard time.isFinite else { throw JoltSceneError("Invalid cue time: \(time).") }
    lock.withLock { cues.append((name, time)) }
  }

  private func keep(_ take: Take) -> [Int] {
    let limits = take.properties.map { tolerance ?? tolerances[$0] ?? Self.slack($0) }
    let times = take.times
    var kept: Set<Int> = [0, times.count - 1]
    var open = [(0, times.count - 1)]
    while let (from, to) = open.popLast() {
      let span = times[to] - times[from]
      var worst = 1.0
      var index = -1
      if to - from > 1 {
        for sample in (from + 1)..<to {
          let progress = span > 0 ? (times[sample] - times[from]) / span : 0
          for column in take.values.indices {
            let track = take.values[column]
            let line = track[from] + (track[to] - track[from]) * progress
            let error = abs(track[sample] - line) / limits[column]
            if error > worst {
              worst = error
              index = sample
            }
          }
        }
      }
      if index < 0 { continue }
      kept.insert(index)
      open.append((from, index))
      open.append((index, to))
    }
    return kept.sorted()
  }

  /// An editable document: one motion per node and a sequence that replays them together.
  /// The recorder keeps its samples, so capturing may continue.
  public func finish() throws -> JoltMotionDocument {
    let (takes, cues, count) = lock.withLock { (self.takes, self.cues, self.count) }
    guard count > 0 else { throw JoltSceneError("Nothing was captured.") }
    let origin = takes.values.map { $0.times[0] }.min()!
    let ordered = takes.sorted {
      $0.value.times[0] != $1.value.times[0]
        ? $0.value.times[0] < $1.value.times[0]
        : $0.key.utf16.lexicographicallyPrecedes($1.key.utf16)
    }
    var motions = JoltJSONObject()
    var steps: [JoltJSON] = []
    for (node, take) in ordered {
      let times = take.times
      let span = times[times.count - 1] - times[0]
      func stop(_ index: Int) -> Double {
        span > 0 ? Self.round((times[index] - times[0]) / span, 6) : 0
      }
      let all = keep(take)
      var kept = all.indices.filter { $0 == all.count - 1 || stop(all[$0 + 1]) > stop(all[$0]) }
        .map { all[$0] }
      if kept.count < 2 { kept = [kept[0], kept[0]] }
      var keyframes = JoltJSONObject()
      for (column, property) in take.properties.enumerated() {
        let places = Self.fine(property) ? 4 : 2
        let frames = kept.map { Self.round(take.values[column][$0], places) }
        if frames.contains(where: { $0 != (Self.fine(property) ? 1 : 0) }) {
          keyframes[property] = .array(frames.map(JoltJSON.number))
        }
      }
      if keyframes.isEmpty { continue }
      var transition = JoltJSONObject([
        ("duration", .number(Self.round(span, 3))), ("ease", "linear"),
      ])
      if kept.count > 2 { transition["times"] = .array(kept.map { .number(stop($0)) }) }
      motions[node] = ["keyframes": .object(keyframes), "transition": .object(transition)]
      steps.append([
        "target": .string(node), "motion": .string(node),
        "at": .number(Self.round(times[0] - origin, 3)),
      ])
    }
    guard !motions.isEmpty else { throw JoltSceneError("Nothing moved while recording.") }
    for cue in cues.enumerated().sorted(by: {
      ($0.element.time, $0.offset) < ($1.element.time, $1.offset)
    }) {
      steps.append([
        "cue": .string(cue.element.name),
        "at": .number(Self.round(max(0, cue.element.time - origin), 3)),
      ])
    }
    return .init([
      "version": 1, "motions": .object(motions),
      "sequences": .object(.init([(sequence, ["steps": .array(steps)])])),
    ])
  }
}
