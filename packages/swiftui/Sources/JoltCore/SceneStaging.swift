import Foundation

public struct JoltStageSize: Decodable, Equatable, Sendable {
  public var width: Double
  public var height: Double
  public init(width: Double, height: Double) {
    self.width = width
    self.height = height
  }
}

public struct JoltStageRect: Decodable, Equatable, Sendable {
  public var x: Double
  public var y: Double
  public var width: Double
  public var height: Double
  public init(x: Double, y: Double, width: Double, height: Double) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }
}

/// Where a node rests on the stage. `z` is its depth behind the picture plane.
public struct JoltStageBox: Decodable, Equatable, Sendable {
  public var x: Double
  public var y: Double
  public var width: Double
  public var height: Double
  public var z: Double?
  public init(x: Double, y: Double, width: Double, height: Double, z: Double? = nil) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
    self.z = z
  }
}

public struct JoltAudioMark: Decodable, Equatable, Sendable {
  /// The word or phoneme, or the strength of a beat from 0 to 1.
  public enum Value: Decodable, Equatable, Sendable, ExpressibleByStringLiteral,
    ExpressibleByFloatLiteral
  {
    case text(String)
    case level(Double)
    public init(stringLiteral value: String) { self = .text(value) }
    public init(floatLiteral value: Double) { self = .level(value) }
    public init(from decoder: Decoder) throws {
      let container = try decoder.singleValueContainer()
      if let level = try? container.decode(Double.self) {
        self = .level(level)
      } else {
        self = .text(try container.decode(String.self))
      }
    }
    var key: String {
      switch self {
      case .text(let text): text
      case .level(let level): level == level.rounded() ? String(Int(level)) : String(level)
      }
    }
  }
  /// Milliseconds from the start of the audio.
  public var time: Double
  /// Any label: `word`, `phoneme`, `beat`, `pause`. A drive reads one type.
  public var type: String
  public var value: Value?
  public var duration: Double?
  public init(time: Double, type: String, value: Value? = nil, duration: Double? = nil) {
    self.time = time
    self.type = type
    self.value = value
    self.duration = duration
  }

  /// The silences between timed marks, such as words, that last at least `minimum` ms.
  public static func pauses(between marks: [JoltAudioMark], minimum: Double = 250) -> [JoltAudioMark]
  {
    let sorted = marks.enumerated().sorted {
      ($0.element.time, $0.offset) < ($1.element.time, $1.offset)
    }.map(\.element)
    var pauses: [JoltAudioMark] = []
    for index in sorted.indices.dropFirst() {
      let end = sorted[index - 1].time + (sorted[index - 1].duration ?? 0)
      let duration = sorted[index].time - end
      if duration >= minimum { pauses.append(.init(time: end, type: "pause", duration: duration)) }
    }
    return pauses
  }
}

public struct JoltAudioEnvelope: Decodable, Equatable, Sendable {
  /// Milliseconds between values.
  public var interval: Double
  /// Loudness from 0 to 1, starting at the first sample.
  public var values: [Double]
  public init(interval: Double, values: [Double]) {
    self.interval = interval
    self.values = values
  }

  /// Loudness of decoded samples over time, as the root mean square of each window, peak at 1.
  public init(samples: [Float], sampleRate: Double, interval: Double = 1000 / 60) throws {
    guard sampleRate > 0, interval > 0 else {
      throw JoltSceneError("An envelope needs a positive sample rate and interval.")
    }
    let size = max(1, Int((sampleRate * interval / 1000 + 0.5).rounded(.down)))
    var levels: [Double] = []
    levels.reserveCapacity(samples.count / size + 1)
    var peak = 0.0
    var start = 0
    while start < samples.count {
      let end = min(samples.count, start + size)
      var sum = 0.0
      for index in start..<end { sum += Double(samples[index]) * Double(samples[index]) }
      let level = (sum / Double(end - start)).squareRoot()
      levels.append(level)
      peak = max(peak, level)
      start += size
    }
    self.interval = Double(size) / sampleRate * 1000
    values = levels.map { peak > 0 ? $0 / peak : 0 }
  }

  /// Sudden rises in loudness, as `beat` marks whose value is the level reached.
  public func beats(sensitivity: Double = 1.5, gap: Double = 200) -> [JoltAudioMark] {
    let rise = values.indices.map { max(0, values[$0] - ($0 > 0 ? values[$0 - 1] : 0)) }
    let reach = max(1, Int((500 / interval + 0.5).rounded(.down)))
    var beats: [JoltAudioMark] = []
    var last = -Double.infinity
    for index in rise.indices {
      let from = max(0, index - reach)
      let to = min(rise.count, index + reach + 1)
      var sum = 0.0
      for near in from..<to { sum += rise[near] }
      let time = Double(index) * interval
      if rise[index] > sum / Double(to - from) * sensitivity + 0.02,
        rise[index] >= (index > 0 ? rise[index - 1] : 0),
        rise[index] > (index + 1 < rise.count ? rise[index + 1] : 0), time - last >= gap
      {
        beats.append(.init(time: time, type: "beat", value: .level(min(1, values[index]))))
        last = time
      }
    }
    return beats
  }
}

public struct JoltAudioDrive: Decodable, Equatable, Sendable {
  public enum Shape: String, Decodable, Sendable { case pulse, gate, table }
  public enum Mode: String, Decodable, Sendable { case add, multiply, set }
  public var node: String
  public var property: String
  /// `envelope` for loudness, or the type of the marks to read.
  public var source: String
  /// How marks become a value. Defaults to `table` with `values`, otherwise `gate`.
  public var shape: Shape?
  /// Scales the driver, which runs from 0 to 1. Defaults to 1.
  public var amount: Double?
  /// Defaults to `multiply` for scale and opacity, `add` for the rest.
  public var mode: Mode?
  /// Envelope: milliseconds of loudness averaged before each instant.
  public var smooth: Double?
  /// Pulse: milliseconds for a beat to fall to about a third.
  public var decay: Double?
  public var attack: Double?
  public var release: Double?
  /// Table: the driver for each mark value, such as one mouth opening per phoneme.
  public var values: [String: Double]?
  /// Table: milliseconds to move from one mark's value to the next.
  public var blend: Double?
  /// Table: the driver between marks and for values it does not list.
  public var rest: Double?
  public init(
    node: String, property: String, source: String, shape: Shape? = nil, amount: Double? = nil,
    mode: Mode? = nil, smooth: Double? = nil, decay: Double? = nil, attack: Double? = nil,
    release: Double? = nil, values: [String: Double]? = nil, blend: Double? = nil,
    rest: Double? = nil
  ) {
    self.node = node
    self.property = property
    self.source = source
    self.shape = shape
    self.amount = amount
    self.mode = mode
    self.smooth = smooth
    self.decay = decay
    self.attack = attack
    self.release = release
    self.values = values
    self.blend = blend
    self.rest = rest
  }
}

public struct JoltStageAudio: Decodable, Equatable, Sendable {
  public var envelope: JoltAudioEnvelope?
  public var marks: [JoltAudioMark]?
  public var drive: [JoltAudioDrive]
  public init(
    envelope: JoltAudioEnvelope? = nil, marks: [JoltAudioMark]? = nil, drive: [JoltAudioDrive]
  ) {
    self.envelope = envelope
    self.marks = marks
    self.drive = drive
  }
}

private enum StagingKey: String, CodingKey {
  case type, node, nodes, target, others, properties, property, axis, amount, delay, stiffness
  case damping, anticipate, lead, limit, period, phase, bounds, padding, gap, min, max, offset
  case align
}

public enum JoltSecondaryMotion: Decodable, Equatable, Sendable {
  public enum Axis: String, Decodable, Sendable { case x, y }
  /// Trails `target`: `delay` is milliseconds behind, `stiffness` adds a spring that overshoots
  /// unless `damping` is raised, `anticipate` moves against the coming motion first.
  case follow(
    node: String, target: String, properties: [String]? = nil, amount: Double? = nil,
    delay: Double? = nil, stiffness: Double? = nil, damping: Double? = nil,
    anticipate: Double? = nil, lead: Double? = nil)
  /// Leans by `amount` per unit of the target's speed, in units per second.
  case sway(
    node: String, target: String, axis: Axis? = nil, property: String? = nil, amount: Double,
    limit: Double? = nil, stiffness: Double? = nil, damping: Double? = nil)
  /// A sine of `amount` every `period` milliseconds.
  case breathe(node: String, property: String, amount: Double, period: Double, phase: Double? = nil)

  public init(from decoder: Decoder) throws {
    let values = try decoder.container(keyedBy: StagingKey.self)
    func number(_ key: StagingKey) throws -> Double? {
      try values.decodeIfPresent(Double.self, forKey: key)
    }
    let type = try values.decode(String.self, forKey: .type)
    let node = try values.decode(String.self, forKey: .node)
    switch type {
    case "follow":
      self = .follow(
        node: node, target: try values.decode(String.self, forKey: .target),
        properties: try values.decodeIfPresent([String].self, forKey: .properties),
        amount: try number(.amount), delay: try number(.delay), stiffness: try number(.stiffness),
        damping: try number(.damping), anticipate: try number(.anticipate),
        lead: try number(.lead))
    case "sway":
      self = .sway(
        node: node, target: try values.decode(String.self, forKey: .target),
        axis: try values.decodeIfPresent(Axis.self, forKey: .axis),
        property: try values.decodeIfPresent(String.self, forKey: .property),
        amount: try values.decode(Double.self, forKey: .amount), limit: try number(.limit),
        stiffness: try number(.stiffness), damping: try number(.damping))
    case "breathe":
      self = .breathe(
        node: node, property: try values.decode(String.self, forKey: .property),
        amount: try values.decode(Double.self, forKey: .amount),
        period: try values.decode(Double.self, forKey: .period), phase: try number(.phase))
    default: throw JoltSceneError("Unknown secondary motion \"\(type)\".")
    }
  }
}

public enum JoltStageConstraint: Decodable, Equatable, Sendable {
  public enum Align: String, Decodable, Sendable { case start, center }
  /// Keeps the node within `bounds`, or the viewport.
  case inside(node: String, bounds: JoltStageRect? = nil, padding: Double? = nil)
  /// Pushes the node out of the others along the shorter way.
  case avoid(node: String, others: [String], gap: Double? = nil)
  /// Holds the distance between centers within a range.
  case distance(node: String, target: String, min: Double? = nil, max: Double? = nil)
  /// Rotates the node so its right side points at the target.
  case lookAt(node: String, target: String, offset: Double? = nil)
  /// Lays the nodes out in rows that wrap at `bounds`, or the viewport.
  case flow(
    nodes: [String], bounds: JoltStageRect? = nil, gap: Double? = nil, align: Align? = nil)

  public init(from decoder: Decoder) throws {
    let values = try decoder.container(keyedBy: StagingKey.self)
    func number(_ key: StagingKey) throws -> Double? {
      try values.decodeIfPresent(Double.self, forKey: key)
    }
    func text(_ key: StagingKey) throws -> String { try values.decode(String.self, forKey: key) }
    let bounds = try values.decodeIfPresent(JoltStageRect.self, forKey: .bounds)
    let type = try text(.type)
    switch type {
    case "inside": self = .inside(node: try text(.node), bounds: bounds, padding: try number(.padding))
    case "avoid":
      self = .avoid(
        node: try text(.node), others: try values.decode([String].self, forKey: .others),
        gap: try number(.gap))
    case "distance":
      self = .distance(
        node: try text(.node), target: try text(.target), min: try number(.min),
        max: try number(.max))
    case "lookAt":
      self = .lookAt(node: try text(.node), target: try text(.target), offset: try number(.offset))
    case "flow":
      self = .flow(
        nodes: try values.decode([String].self, forKey: .nodes), bounds: bounds,
        gap: try number(.gap), align: try values.decodeIfPresent(Align.self, forKey: .align))
    default: throw JoltSceneError("Unknown constraint \"\(type)\".")
    }
  }
}

public struct JoltStageCamera: Decodable, Equatable, Sendable {
  /// A fixed distance into the stage, or the node property that animates it.
  public enum Travel: Decodable, Equatable, Sendable, ExpressibleByFloatLiteral,
    ExpressibleByIntegerLiteral
  {
    case fixed(Double)
    case node(String, property: String)
    public init(floatLiteral value: Double) { self = .fixed(value) }
    public init(integerLiteral value: Int) { self = .fixed(Double(value)) }
    private enum Key: String, CodingKey { case node, property }
    public init(from decoder: Decoder) throws {
      if let fixed = try? decoder.singleValueContainer().decode(Double.self) {
        self = .fixed(fixed)
        return
      }
      let values = try decoder.container(keyedBy: Key.self)
      self = .node(
        try values.decode(String.self, forKey: .node),
        property: try values.decode(String.self, forKey: .property))
    }
  }
  /// Keeps a node at the center; a stiffness lets the camera trail and catch up.
  public struct Follow: Decodable, Equatable, Sendable {
    public var node: String
    public var stiffness: Double?
    public var damping: Double?
    public init(node: String, stiffness: Double? = nil, damping: Double? = nil) {
      self.node = node
      self.stiffness = stiffness
      self.damping = damping
    }
  }
  /// Centers these nodes and zooms until they fit the viewport.
  public struct Frame: Decodable, Equatable, Sendable {
    public var nodes: [String]
    public var padding: Double?
    public var min: Double?
    public var max: Double?
    public init(nodes: [String], padding: Double? = nil, min: Double? = nil, max: Double? = nil) {
      self.nodes = nodes
      self.padding = padding
      self.min = min
      self.max = max
    }
  }
  /// Blurs nodes by their distance from a node or a depth. `aperture` is blur per 100 units.
  public struct Focus: Decodable, Equatable, Sendable {
    public var node: String?
    public var depth: Double?
    public var aperture: Double
    public var max: Double?
    public init(node: String? = nil, depth: Double? = nil, aperture: Double, max: Double? = nil) {
      self.node = node
      self.depth = depth
      self.aperture = aperture
      self.max = max
    }
  }

  /// A scene node that animates the camera: x and y pan, scale zooms, rotate rolls and rotateY
  /// orbits.
  public var node: String?
  public var x: Double?
  public var y: Double?
  public var zoom: Double?
  public var roll: Double?
  public var orbit: Double?
  public var dolly: Travel?
  public var follow: Follow?
  public var frame: Frame?
  /// Distance from the eye to the picture plane. Without it depth changes nothing but order.
  public var perspective: Double?
  /// Depth the orbit turns around.
  public var pivot: Double?
  public var focus: Focus?
  public init(
    node: String? = nil, x: Double? = nil, y: Double? = nil, zoom: Double? = nil,
    roll: Double? = nil, orbit: Double? = nil, dolly: Travel? = nil, follow: Follow? = nil,
    frame: Frame? = nil, perspective: Double? = nil, pivot: Double? = nil, focus: Focus? = nil
  ) {
    self.node = node
    self.x = x
    self.y = y
    self.zoom = zoom
    self.roll = roll
    self.orbit = orbit
    self.dolly = dolly
    self.follow = follow
    self.frame = frame
    self.perspective = perspective
    self.pivot = pivot
    self.focus = focus
  }
}

/// How a sampled scene is directed. The same JSON as `SceneStaging` in TypeScript.
public struct JoltSceneStaging: Decodable, Equatable, Sendable {
  public var viewport: JoltStageSize?
  public var nodes: [String: JoltStageBox]
  public var audio: JoltStageAudio?
  public var secondary: [JoltSecondaryMotion]
  public var constraints: [JoltStageConstraint]
  public var camera: JoltStageCamera?
  public init(
    viewport: JoltStageSize? = nil, nodes: [String: JoltStageBox] = [:],
    audio: JoltStageAudio? = nil, secondary: [JoltSecondaryMotion] = [],
    constraints: [JoltStageConstraint] = [], camera: JoltStageCamera? = nil
  ) {
    self.viewport = viewport
    self.nodes = nodes
    self.audio = audio
    self.secondary = secondary
    self.constraints = constraints
    self.camera = camera
  }

  private enum Key: String, CodingKey { case viewport, nodes, audio, secondary, constraints, camera }
  public init(from decoder: Decoder) throws {
    let values = try decoder.container(keyedBy: Key.self)
    viewport = try values.decodeIfPresent(JoltStageSize.self, forKey: .viewport)
    nodes = try values.decodeIfPresent([String: JoltStageBox].self, forKey: .nodes) ?? [:]
    audio = try values.decodeIfPresent(JoltStageAudio.self, forKey: .audio)
    secondary = try values.decodeIfPresent([JoltSecondaryMotion].self, forKey: .secondary) ?? []
    constraints =
      try values.decodeIfPresent([JoltStageConstraint].self, forKey: .constraints) ?? []
    camera = try values.decodeIfPresent(JoltStageCamera.self, forKey: .camera)
  }

  public init(json data: Data) throws {
    do {
      self = try JSONDecoder().decode(Self.self, from: data)
    } catch let error as JoltSceneError {
      throw error
    } catch let error as DecodingError {
      throw JoltSceneError("Invalid staging: \(Self.describe(error))")
    }
  }
  public init(json text: String) throws { try self.init(json: Data(text.utf8)) }

  private static func describe(_ error: DecodingError) -> String {
    func path(_ context: DecodingError.Context) -> String {
      let keys = context.codingPath.map { $0.intValue.map(String.init) ?? $0.stringValue }
      return keys.isEmpty ? "(root)" : keys.joined(separator: ".")
    }
    switch error {
    case .keyNotFound(let key, let context): return "\(path(context)) needs \"\(key.stringValue)\"."
    case .typeMismatch(_, let context), .valueNotFound(_, let context),
      .dataCorrupted(let context):
      if let inner = context.underlyingError as? JoltSceneError { return inner.description }
      return "\(path(context)): \(context.debugDescription)"
    @unknown default: return "\(error)"
    }
  }
}
