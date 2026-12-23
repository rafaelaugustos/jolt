import Foundation

public struct JoltSceneError: Error, Equatable, CustomStringConvertible {
  public let description: String
  init(_ description: String) { self.description = description }
}

/// One node at one instant: numbers for motion and shape, colors for paint.
public struct JoltSceneNode: Equatable, Sendable {
  public internal(set) var numbers: [String: Double] = [:]
  public internal(set) var colors: [String: JoltColor] = [:]

  /// Transforms, opacity and shadow, ready for `joltFrame(_:)`.
  public var pose: JoltPose {
    func number(_ key: String, _ fallback: Double = 0) -> Double { numbers[key] ?? fallback }
    let hasShadow = numbers.keys.contains { $0.hasPrefix("shadow") }
    return .init(
      unchecked: number("x"), number("y"), number("scaleX", 1), number("scaleY", 1),
      number("rotate"), number("opacity", 1), rotateX: number("rotateX"),
      rotateY: number("rotateY"),
      shadow: hasShadow
        ? .clamped(
          opacity: number("shadowOpacity"), radius: number("shadowRadius"),
          x: number("shadowOffsetX"), y: number("shadowOffsetY")) : nil)
  }
}

public struct JoltSceneFrame: Equatable, Sendable {
  /// Milliseconds, clamped to the scene.
  public let time: Double
  public let nodes: [String: JoltSceneNode]
  /// Set by a staged scene with a camera.
  public internal(set) var camera: JoltSceneCamera? = nil
  public subscript(node: String) -> JoltSceneNode? { nodes[node] }
}

public struct JoltSceneCue: Equatable, Sendable {
  public let name: String
  public let at: Double
}

/// A document's sequence, planned once and answered at any instant. It needs no view, clock or
/// display link, so it can run off the main actor. Same rules as `createScene` in TypeScript.
public struct JoltScene: Sendable {
  private struct Clip: Sendable {
    let start: Double
    let track: SceneTrack
    var mix: [JoltColor]?
  }
  private struct Channel: Sendable {
    let property: String
    let layer: String?
    var initial: Double?
    var initialColor: JoltColor?
    var clips: [Clip] = []

    func clip(at time: Double) -> Clip? {
      var (low, high) = (0, clips.count)
      while low < high {
        let middle = (low + high) / 2
        if clips[middle].start <= time { low = middle + 1 } else { high = middle }
      }
      return low > 0 ? clips[low - 1] : nil
    }
    func number(at time: Double) -> Double? {
      clip(at: time).map { $0.track.value(time - $0.start) } ?? initial
    }
    func color(at time: Double) -> JoltColor? {
      guard let clip = clip(at: time), let colors = clip.mix else { return initialColor }
      let position = min(Double(colors.count - 1), max(0, clip.track.value(time - clip.start)))
      let segment = min(colors.count - 2, Int(position))
      return try? colors[segment].mixed(
        to: colors[segment + 1], progress: position - Double(segment))
    }
  }
  private struct Key: Hashable {
    let node: String, property: String, layer: String?
  }

  /// Milliseconds until everything settles; infinite when a step repeats forever.
  public let duration: Double
  public let cues: [JoltSceneCue]
  private let channels: [String: [Channel]]

  /// - Parameters:
  ///   - sequence: Optional when the document has only one.
  ///   - nodes: Values before the first step, such as `["card": ["x": 40, "color": "#fff"]]`.
  ///   - targets: The nodes behind a target slot, in stagger order. A slot defaults to one node
  ///     with its name.
  ///   - seed: Fixes the pauses drawn from a `repeatDelay` range.
  public init(
    _ document: JoltMotionDocument, sequence: String? = nil,
    nodes: [String: [String: JoltJSON]] = [:], targets: [String: [String]] = [:],
    parameters: [String: Double] = [:], reducedMotion: Bool = false, seed: Double = 0
  ) throws {
    guard document.json["version"]?.number == 1 else {
      throw JoltSceneError("A scene reads version 1 motion documents.")
    }
    guard seed.isFinite else { throw JoltSceneError("The seed must be finite.") }
    let sequences = document.json["sequences"]?.object ?? .init()
    guard let name = sequence ?? (sequences.keys.count == 1 ? sequences.keys[0] : nil) else {
      throw JoltSceneError(
        "Choose a sequence: \(sequences.isEmpty ? "the document has none" : sequences.keys.joined(separator: ", ")).")
    }
    guard let steps = sequences[name]?["steps"]?.array, !steps.isEmpty else {
      throw JoltSceneError("Unknown or empty sequence \"\(name)\".")
    }
    let defaults = document.json["parameters"]?.object ?? .init()
    let curves = document.json["curves"]?.object
    var channels: [Key: Channel] = [:]
    var cues: [JoltSceneCue] = []

    func channel(_ key: Key) throws -> Channel {
      if let channel = channels[key] { return channel }
      guard Self.known(key.property) else {
        throw JoltSceneError("Unknown property \"\(key.property)\".")
      }
      return .init(
        property: key.property, layer: key.layer,
        initial: sceneIsColor(key.property) ? nil : sceneMultiplies(key.property) ? 1 : 0)
    }
    for (node, values) in nodes {
      for (property, value) in values {
        for expanded in Self.expand(property) {
          let key = Key(node: node, property: expanded, layer: nil)
          var entry = try channel(key)
          if sceneIsColor(expanded) {
            entry.initialColor = try Self.color(expanded, value)
          } else {
            entry.initial = try Self.number(expanded, value)
          }
          channels[key] = entry
        }
      }
    }

    func launch(_ index: Int, _ start: Double) throws -> Double {
      let step = steps[index]
      if let cue = step["cue"]?.string {
        cues.append(.init(name: cue, at: start))
        return start
      }
      guard let slot = step["target"]?.string else {
        throw JoltSceneError("Step \(index) must name a target slot or a cue.")
      }
      let motionName = step["motion"]?.string
      guard
        let source = motionName.map({ document.json["motions"]?[$0] }) ?? step["motion"],
        case .object(let motion) = try resolveDocument(
          source, parameters: parameters, defaults: defaults)
      else { throw JoltSceneError("Unknown motion \"\(motionName ?? "")\".") }
      func transition(_ reference: JoltJSON?) throws -> SceneTransition {
        guard let name = reference?.string, let curve = curves?[name] else {
          return try .init(reference, curves: nil)
        }
        let resolved = try resolveDocument(curve, parameters: parameters, defaults: defaults)
        return try .init(reference, curves: .init([(name, resolved)]))
      }
      let base = try transition(motion["transition"])
      let overrides = motion["properties"]?.object ?? .init()
      func timing(_ keys: [String]) throws -> SceneTransition {
        guard let override = keys.lazy.compactMap({ overrides[$0] }).first else { return base }
        return try base.merged(with: transition(override))
      }
      let layer = motion["layer"]?.string
      let relative = motion["relative"]?.bool ?? false
      let orient = motion["orient"]?.bool ?? false
      let keyframes = motion["keyframes"]?.object ?? .init()
      let path = try motion["path"]?.string.map { try JoltPath(svg: $0) }
      guard path != nil || !keyframes.isEmpty else {
        throw JoltSceneError("Step \(index) needs at least one property or a path.")
      }
      if path != nil, layer != nil || (orient ? ["x", "y", "rotate"] : ["x", "y"]).contains(where: keyframes.has) {
        throw JoltSceneError(Self.pathOwnership)
      }
      let group = targets[slot] ?? [slot]
      let draw = seed + Double(index + 1) / Double(steps.count + 1)
      var arrival = start

      for (position, node) in group.enumerated() {
        let wait = try Self.stagger(motion["stagger"], position, group.count)
        func add(_ key: Key, _ entry: Channel, _ track: SceneTrack, mix: [JoltColor]? = nil) {
          var entry = entry
          entry.clips.append(.init(start: start, track: track, mix: mix))
          channels[key] = entry
          arrival = max(arrival, start + track.arrival)
        }
        if let path {
          let progress = try timing(["path"]).track(
            "opacity", [0, 1], velocity: 0, wait: wait, seed: draw, reduced: false)
          let axes: [(String, KeyPath<JoltPose, Double> & Sendable)] =
            [("x", \.x), ("y", \.y)] + (orient ? [("rotate", \.rotate)] : [])
          for (property, axis) in axes {
            let key = Key(node: node, property: property, layer: nil)
            let entry = try channel(key)
            let offset = relative ? entry.number(at: start)! : 0
            let track = progress.along(path, axis, offset: offset)
            add(key, entry, reducedMotion ? .instant(track.value(progress.end)) : track)
          }
        }
        for (source, value) in keyframes.entries {
          for property in Self.expand(source) where property == source || !keyframes.has(property) {
            guard layer == nil || sceneTransforms.contains(property) else {
              throw JoltSceneError("\"\(property)\" cannot play on a named layer.")
            }
            let key = Key(node: node, property: property, layer: layer)
            let entry = try channel(key)
            var frames = value.array ?? [value]
            guard !frames.isEmpty else {
              throw JoltSceneError("\"\(property)\" needs at least one keyframe.")
            }
            if frames.count == 1 { frames.insert(.null, at: 0) }
            let curve = try timing([property, source])
            if sceneIsColor(property) {
              let from = entry.color(at: start)
              let colors = try frames.map { frame in
                if frame != .null { return try Self.color(property, frame) }
                guard let from else {
                  throw JoltSceneError(
                    "\"\(node)\" needs a starting \(property): give it in nodes or as the first keyframe.")
                }
                return from
              }
              let track = try curve.track(
                "opacity", colors.indices.map(Double.init), velocity: 0, wait: wait, seed: draw,
                reduced: false)
              add(key, entry, track, mix: colors)
              continue
            }
            let from = entry.number(at: start)!
            let values = try frames.map { frame in
              if frame == .null { return from }
              let number = try Self.number(property, frame)
              if !relative { return number }
              return sceneMultiplies(property) ? from * number : from + number
            }
            let previous = entry.clip(at: start)
            add(
              key, entry,
              try curve.track(
                property, values,
                velocity: previous.map { $0.track.velocity(start - $0.start) } ?? 0, wait: wait,
                seed: draw, reduced: reducedMotion))
          }
        }
      }
      return arrival
    }

    // Steps launch in time order, as playback would, so each one continues from the value and
    // velocity it interrupts even when an absolute position jumps the queue.
    let positions = try steps.map { try Position($0["at"]) }
    var waiting: [Int: Double] = [:]
    for (index, position) in positions.enumerated() {
      if case .time(let time) = position {
        waiting[index] = time
      } else if index == 0 {
        if case .offset(let offset) = position { waiting[0] = max(0, offset) } else { waiting[0] = 0 }
      }
    }
    while let (index, start) = waiting.min(by: { ($0.value, $0.key) < ($1.value, $1.key) }) {
      guard start.isFinite else {
        throw JoltSceneError("Step \(index) never starts: the one before it repeats forever.")
      }
      waiting[index] = nil
      let arrival = try launch(index, start)
      guard index + 1 < steps.count else { continue }
      switch positions[index + 1] {
      case .time: break
      case .together: waiting[index + 1] = start
      case .offset(let offset): waiting[index + 1] = max(start, arrival + offset)
      }
    }

    var grouped: [String: [Channel]] = [:]
    for node in nodes.keys { grouped[node] = [] }
    var end = cues.last?.at ?? 0
    for (key, channel) in channels {
      grouped[key.node, default: []].append(channel)
      if let last = channel.clips.last { end = max(end, last.start + last.track.end) }
    }
    self.channels = grouped
    self.cues = cues
    duration = end
  }

  /// The whole scene at one instant, in milliseconds. Order, direction and earlier calls make no
  /// difference.
  public func sample(at milliseconds: Double) -> JoltSceneFrame {
    let requested = milliseconds.isNaN ? 0 : max(0, milliseconds)
    let time = min(duration, requested.isFinite ? requested : 0)
    let settled = requested.isFinite || duration.isInfinite ? time : duration
    return .init(
      time: settled,
      nodes: channels.mapValues { channels in
        var node = JoltSceneNode()
        for channel in channels {
          let property = channel.property
          if sceneIsColor(property) {
            if let color = channel.color(at: settled) { node.colors[property] = color }
          } else if let value = channel.number(at: settled) {
            let under = node.numbers[property]
            node.numbers[property] =
              under.map { sceneMultiplies(property) ? $0 * value : $0 + value } ?? value
          }
        }
        if let opacity = node.numbers["opacity"] {
          node.numbers["opacity"] = min(1, max(0, opacity))
        }
        return node
      })
  }

  /// Every frame at a fixed rate, from the start until the scene has settled.
  public func frames(fps: Double) throws -> some Sequence<JoltSceneFrame> {
    guard fps.isFinite, fps > 0 else { throw JoltSceneError("Invalid rate: \(fps).") }
    guard duration.isFinite else {
      throw JoltSceneError("This scene repeats forever. Call sample(at:) for a range.")
    }
    let count = Int(((duration * fps / 1000 * 1e6).rounded() / 1e6).rounded(.up))
    return (0...count).lazy.map { sample(at: Double($0) * 1000 / fps) }
  }

  private enum Position {
    case time(Double), offset(Double), together
    init(_ value: JoltJSON?) throws {
      switch value {
      case nil: self = .offset(0)
      case .string("<"): self = .together
      case .number(let time) where time >= 0 && time.isFinite: self = .time(time)
      case .string(let text)
      where text.wholeMatch(of: /[+-]\d+(\.\d+)?/) != nil: self = .offset(Double(text)!)
      default:
        throw JoltSceneError("A step position must be milliseconds, \"<\", \"+ms\" or \"-ms\".")
      }
    }
  }

  private static let pathOwnership =
    "A path owns x and y, and rotate when it orients; it cannot play on a named layer."
  private static let paint = [
    "color", "backgroundColor", "borderColor", "shadowColor", "borderRadius", "borderWidth",
    "shadowOpacity", "shadowRadius", "shadowOffsetX", "shadowOffsetY", "elevation", "translationZ",
  ]
  private static func known(_ property: String) -> Bool {
    sceneTransforms.contains(property) || paint.contains(property)
      || property.wholeMatch(
        of: /border((Top|Right|Bottom|Left)(Color|Width)|(TopLeft|TopRight|BottomRight|BottomLeft)Radius[XY]?)/
      ) != nil
  }
  private static func expand(_ property: String) -> [String] {
    property == "scale" ? ["scaleX", "scaleY"] : [property]
  }
  private static func number(_ property: String, _ value: JoltJSON) throws -> Double {
    guard let number = value.number, number.isFinite else {
      throw JoltSceneError("\"\(property)\" needs a finite number: a scene has no layout.")
    }
    return number
  }
  private static func color(_ property: String, _ value: JoltJSON) throws -> JoltColor {
    guard let text = value.string, let color = JoltColor(css: text) else {
      throw JoltSceneError("\"\(property)\" needs a hex or rgb() color.")
    }
    return color
  }
  private static func stagger(_ value: JoltJSON?, _ index: Int, _ count: Int) throws -> Double {
    guard let value else { return 0 }
    guard let each = value.number ?? value["each"]?.number, each >= 0, each.isFinite else {
      throw JoltSceneError("Stagger requires a finite nonnegative spacing.")
    }
    let origin: Double
    switch value["from"] {
    case nil, .string("first"): origin = 0
    case .string("last"): origin = Double(count - 1)
    case .string("center"): origin = Double(count - 1) / 2
    case .number(let index): origin = index
    default: throw JoltSceneError("Stagger starts from first, last, center or an index.")
    }
    return each * abs(Double(index) - origin)
  }
}

extension JoltColor {
  /// Hex, `rgb()`/`rgba()` or `transparent`, as motion documents write colors.
  public init?(css: String) {
    let text = css.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if text == "transparent" {
      self.init(argb: 0)
      return
    }
    if text.hasPrefix("#") {
      var hex = String(text.dropFirst())
      guard [3, 4, 6, 8].contains(hex.count), hex.allSatisfy({ $0.isASCII && $0.isHexDigit }) else {
        return nil
      }
      if hex.count < 6 { hex = hex.map { "\($0)\($0)" }.joined() }
      let alpha = hex.count == 8 ? String(hex.suffix(2)) : "ff"
      self.init(argb: UInt32(alpha + hex.prefix(6), radix: 16)!)
      return
    }
    guard let match = text.wholeMatch(of: /rgba?\(([^()]+)\)/) else { return nil }
    let parts = match.1.split { " ,/\t\n".contains($0) }
    guard parts.count == 3 || parts.count == 4 else { return nil }
    var bytes: [UInt32] = []
    for (index, part) in parts.enumerated() {
      let percent = part.hasSuffix("%")
      guard let number = Double(percent ? part.dropLast() : part), number.isFinite else { return nil }
      let value = percent ? number / 100 * 255 : index == 3 ? number * 255 : number
      bytes.append(UInt32((min(255, max(0, value)) + 0.5).rounded(.down)))
    }
    self.init(
      argb: (bytes.count == 4 ? bytes[3] : 255) << 24 | bytes[0] << 16 | bytes[1] << 8 | bytes[2])
  }
}

extension JoltPath {
  /// One drawn contour of an SVG path.
  init(svg: String) throws {
    let path = try JoltSVGPath(svg)
    guard path.contours == 1 else {
      throw JoltSceneError("A motion path needs one contour without jumps.")
    }
    var values = path.points[...]
    func point() throws -> JoltPoint { try .init(values.removeFirst(), values.removeFirst()) }
    var start: JoltPoint?
    var segments: [JoltPathSegment] = []
    for command in path.commands {
      switch command {
      case "M": start = try point()
      case "L": segments.append(.line(to: try point()))
      case "Q": segments.append(.quadratic(control: try point(), to: try point()))
      case "C":
        segments.append(.cubic(control1: try point(), control2: try point(), to: try point()))
      default: segments.append(.line(to: start!))
      }
    }
    try self.init(from: start!, segments: segments)
  }
}
