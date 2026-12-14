import Foundation

/// A version 1 motion document, as `MotionDocument` in `@rafaelaugusto/jolt`. Only its
/// interactions run in Swift; motions and sequences are kept as data.
public struct JoltMotionDocument: Sendable, Equatable {
  public let json: JoltJSON
  public init(_ json: JoltJSON) { self.json = json }
  public init(json data: Data) throws { self.json = try JoltJSON(parsing: data) }
  public init(json text: String) throws { self.json = try JoltJSON(parsing: text) }

  /// Every problem in the parts of the document an interaction uses, with its path.
  public func issues() -> [JoltDocumentIssue] { DocumentCheck(json).run() }
}

public struct JoltDocumentIssue: Sendable, Equatable, CustomStringConvertible {
  public let path: String
  public let message: String
  public var description: String { "\(path.isEmpty ? "(root)" : path): \(message)" }
}

public enum JoltInteractionError: Error, Equatable, CustomStringConvertible {
  case invalidDocument([JoltDocumentIssue])
  case unsupported(String)
  case invalidParameter(String)
  public var description: String {
    switch self {
    case .invalidDocument(let issues):
      "Invalid motion description:\n" + issues.map { "  \($0)" }.joined(separator: "\n")
    case .unsupported(let message), .invalidParameter(let message): message
    }
  }
}

/// The graph a binding reads: one view property of one slot, optionally through a map.
public struct JoltGraphBinding: Sendable, Equatable {
  public enum Property: String, Sendable, CaseIterable {
    case x, y, scaleX, scaleY, rotate, rotateX, rotateY, opacity
  }
  public struct Mapping: Sendable, Equatable {
    public let input: [Double]
    public let output: [Double]
    public let clamp: Bool
    /// The piecewise linear map every executor applies to a bound value.
    public func sample(_ value: Double) -> Double {
      let last = input.count - 1
      if clamp && value <= input[0] { return output[0] }
      if clamp && value >= input[last] { return output[last] }
      var k = 0
      while k < last - 1 && value > input[k + 1] { k += 1 }
      let slope = (output[k + 1] - output[k]) / (input[k + 1] - input[k])
      return output[k] + (value - input[k]) * slope
    }
  }
  public let slot: Int
  public let property: Property
  public let node: Int
  public let map: Mapping?
}

public struct JoltGraphInput: Sendable, Equatable {
  public let name: String
  public enum Kind: String, Sendable { case pan, press, pinch, rotate }
  public enum Axis: String, Sendable { case x, y, both }
  public let kind: Kind
  /// The slot that receives touches: the pan handle, or the target.
  public let slot: Int
  public let axis: Axis
}

/// A graph ready to execute: `packed` is the program every executor reads.
public struct JoltCompiledInteraction: Sendable, Equatable {
  public static let format = 2.0
  public static let limit = 1e9
  public let packed: [Double]
  public let slots: [String]
  public let inputs: [JoltGraphInput]
  public let bindings: [JoltGraphBinding]
  public let events: [String]
  public let values: [String: Int]
  /// Where each drag value's starting position sits in `packed`, by node index.
  public let initials: [Int: Int]
  /// Every drag value, by node index. Only these accept app-set targets.
  public let drags: [Int: JoltGraphDrag]

  /// Resolve interaction `name` of a document into the executor program, as
  /// `compileInteraction` does in TypeScript.
  public init(
    _ document: JoltMotionDocument, interaction name: String,
    parameters: [String: Double] = [:], timeScale: Double = 1
  ) throws {
    self = try GraphCompiler(document, name, parameters, timeScale).compile()
  }
  init(
    packed: [Double], slots: [String], inputs: [JoltGraphInput], bindings: [JoltGraphBinding],
    events: [String], values: [String: Int], initials: [Int: Int], drags: [Int: JoltGraphDrag]
  ) {
    self.packed = packed
    self.slots = slots
    self.inputs = inputs
    self.bindings = bindings
    self.events = events
    self.values = values
    self.initials = initials
    self.drags = drags
  }
}

extension JoltCompiledInteraction {
  /// Throws when the graph needs input an adapter that runs only pan and press does not feed:
  /// pinch and rotate inputs, or a drag value that starts at the pointer.
  public func requirePanAndPress(_ adapter: String) throws {
    if let input = inputs.first(where: { $0.kind == .pinch || $0.kind == .rotate }) {
      throw JoltInteractionError.unsupported(
        "\(adapter) runs pan and press inputs; \"\(input.name)\" is a \(input.kind.rawValue).")
    }
    if drags.keys.contains(where: { packed[initials[$0]! - 1] == 1 }) {
      throw JoltInteractionError.unsupported(
        "\(adapter) does not run drag values that start at the pointer.")
    }
  }
}

/// What an adapter needs to know about a drag value to move it or describe it.
public struct JoltGraphDrag: Sendable, Equatable {
  public let input: Int
  public let min: Double
  public let max: Double
  /// The resolved `release.snap` stops, in declaration order.
  public let stops: [Double]
}

private let springNames: [String: (duration: Double, bounce: Double)] = [
  "smooth": (500, 0), "snappy": (400, 0.15), "bouncy": (550, 0.4),
]
private let defaultFriction = 0.998
private let channelCodes: [String: Double] = [
  "x": 0, "y": 1, "velocityX": 2, "velocityY": 3, "active": 4, "pressed": 5, "pointerX": 6,
  "pointerY": 7, "scale": 8, "velocity": 9, "rotation": 10,
]
private let inputCodes: [String: Double] = ["pan": 0, "press": 1, "pinch": 2, "rotate": 3]
private let dragAxes: [String: Double] = ["x": 0, "y": 1, "pinch": 2, "rotate": 3]
private let operationCodes: [String: Double] = [
  "input": 0, "constant": 1, "map": 2, "add": 3, "sub": 4, "mul": 5, "div": 6, "min": 7,
  "max": 8, "clamp": 9, "abs": 10, "sin": 11, "cos": 12, "velocity": 13,
]
private let graphProperties = [
  "x", "y", "scale", "scaleX", "scaleY", "rotate", "rotateX", "rotateY", "opacity",
]
private let inputChannels: [String: [String]] = [
  "pan": ["x", "y", "velocityX", "velocityY", "active", "pointerX", "pointerY"],
  "press": ["pressed"],
  "pinch": ["scale", "velocity", "active"], "rotate": ["rotation", "velocity", "active"],
  "scroll": ["offset", "velocity"],
]

private func parameterRef(_ value: JoltJSON) -> JoltJSONObject? {
  guard let object = value.object, object["param"]?.string != nil else { return nil }
  return object
}

private struct GraphCompiler {
  let document: JoltMotionDocument
  let name: String
  let parameters: [String: Double]
  let scale: Double
  init(_ document: JoltMotionDocument, _ name: String, _ parameters: [String: Double], _ scale: Double) {
    self.document = document
    self.name = name
    self.parameters = parameters
    self.scale = scale
  }

  func resolve(_ value: JoltJSON, defaults: JoltJSONObject) throws -> JoltJSON {
    if let ref = parameterRef(value) {
      let key = ref["param"]!.string!
      let base = parameters[key] ?? defaults[key]?.number
      guard let base, base.isFinite else {
        throw JoltInteractionError.invalidParameter("Parameter \"\(key)\" has no value.")
      }
      let scaled = base * (ref["scale"]?.number ?? 1) + (ref["offset"]?.number ?? 0)
      return .number(
        Swift.min(ref["max"]?.number ?? .infinity, Swift.max(ref["min"]?.number ?? -.infinity, scaled)))
    }
    if case .array(let items) = value {
      return .array(try items.map { try resolve($0, defaults: defaults) })
    }
    if case .object(let object) = value {
      var resolved = JoltJSONObject()
      for (key, item) in object.entries {
        resolved[key] = key == "parameters" ? item : try resolve(item, defaults: defaults)
      }
      return .object(resolved)
    }
    return value
  }

  func physics(_ ref: JoltJSON?, _ fallback: String, curves: JoltJSONObject) throws -> (
    stiffness: Double, damping: Double, mass: Double
  ) {
    var curve: JoltJSONObject
    if let ref, let key = ref.string {
      if let named = springNames[key] {
        curve = JoltJSONObject([
          ("type", "spring"), ("duration", .number(named.duration)), ("bounce", .number(named.bounce)),
        ])
      } else if let found = curves[key]?.object {
        curve = found
      } else {
        throw JoltInteractionError.unsupported("Unknown curve \"\(key)\".")
      }
    } else if let ref {
      guard let object = ref.object else {
        throw JoltInteractionError.unsupported("Unknown curve.")
      }
      curve = object
    } else {
      let named = springNames[fallback]!
      curve = JoltJSONObject([
        ("type", "spring"), ("duration", .number(named.duration)), ("bounce", .number(named.bounce)),
      ])
    }
    if curve["type"]?.string == "tween" || curve["type"]?.string == "gravity" {
      throw JoltInteractionError.unsupported("Interaction values follow springs, not tweens or gravity.")
    }
    let stiffness = curve["stiffness"]?.number, damping = curve["damping"]?.number
    let mass = curve["mass"]?.number
    var result: (stiffness: Double, damping: Double, mass: Double)
    if stiffness != nil || damping != nil || mass != nil {
      result = (stiffness ?? 170, damping ?? 26, mass ?? 1)
    } else {
      let omega = (2 * Double.pi) / ((curve["duration"]?.number ?? 400) / 1000)
      let b = Swift.min(Swift.max(curve["bounce"]?.number ?? 0.15, -0.99), 0.99)
      let ratio = b >= 0 ? 1 - b : 1 / (1 + b)
      result = (omega * omega, 2 * ratio * omega, 1)
    }
    return (result.stiffness / (scale * scale), result.damping / scale, result.mass)
  }

  func increasing(_ input: [Double], _ output: [Double], _ clamp: Bool) throws
    -> JoltGraphBinding.Mapping
  {
    guard input.count >= 2, input.count == output.count else {
      throw JoltInteractionError.unsupported("A mapping needs at least two input and output stops.")
    }
    if input.last! < input[0] {
      return .init(input: input.reversed(), output: output.reversed(), clamp: clamp)
    }
    return .init(input: input, output: output, clamp: clamp)
  }

  func compile() throws -> JoltCompiledInteraction {
    let issues = document.issues()
    if !issues.isEmpty { throw JoltInteractionError.invalidDocument(issues) }
    let root = document.json
    guard let source = root["interactions"]?.object?[name] else {
      throw JoltInteractionError.unsupported("The document has no interaction \"\(name)\".")
    }
    let defaults = root["parameters"]?.object ?? JoltJSONObject()
    let graph = try resolve(source, defaults: defaults)
    let curves = try resolve(root["curves"] ?? .object(.init()), defaults: defaults).object ?? .init()
    guard scale.isFinite, scale > 0 else {
      throw JoltInteractionError.unsupported("timeScale must be a positive number.")
    }

    var slots: [String] = []
    func slot(_ key: String) -> Int {
      if let index = slots.firstIndex(of: key) { return index }
      slots.append(key)
      return slots.count - 1
    }
    let inputObject = graph["inputs"]?.object ?? .init()
    let inputNames = inputObject.keys
    var inputs: [JoltGraphInput] = []
    for key in inputNames {
      let input = inputObject[key]!
      let kind = input["kind"]?.string ?? ""
      guard kind != "scroll" else {
        throw JoltInteractionError.unsupported(
          "Interaction input \"\(key)\" is a scroll; executors run pan, press, pinch and rotate inputs.")
      }
      let target = input["target"]!.string!
      if kind == "pan" { _ = slot(target) }
      let receiver = slot(kind == "pan" ? (input["handle"]?.string ?? target) : target)
      inputs.append(
        .init(
          name: key, kind: JoltGraphInput.Kind(rawValue: kind)!, slot: receiver,
          axis: kind == "pan" ? JoltGraphInput.Axis(rawValue: input["axis"]?.string ?? "both")! : .both))
    }

    var events: [String] = []
    func event(_ key: String) -> Double {
      if let index = events.firstIndex(of: key) { return Double(index) }
      events.append(key)
      return Double(events.count - 1)
    }

    let values = graph["values"]?.object ?? .init()
    var order: [String] = []
    var visiting = Set<String>()
    var channelsUsed: [String] = []
    func visitRef(_ ref: String) {
      if values.has(ref) { visit(ref) } else if !channelsUsed.contains(ref) { channelsUsed.append(ref) }
    }
    func visit(_ key: String) {
      if order.contains(key) || visiting.contains(key) { return }
      visiting.insert(key)
      let node = values[key]!
      if node["kind"]?.string == "spring" {
        visitRef(node["follow"]!.string!)
      } else if node["kind"]?.string == "program" {
        for ref in node["inputs"]!.array! { visitRef(ref.string!) }
      }
      visiting.remove(key)
      order.append(key)
    }
    let bindingList = graph["bindings"]?.array ?? []
    let eventObject = graph["events"]?.object ?? .init()
    for binding in bindingList { visitRef(binding["value"]!.string!) }
    for item in eventObject.values { visitRef(item["value"]!.string!) }
    for key in values.keys { visit(key) }

    var index: [String: Int] = [:]
    var nodes: [Double] = []
    var count = 0
    for ref in channelsUsed {
      let parts = ref.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
      let at = inputNames.firstIndex(of: parts[0])
      guard let at, parts.count > 1, let code = channelCodes[parts[1]],
        inputChannels[inputs[at].kind.rawValue]?.contains(parts[1]) == true
      else {
        throw JoltInteractionError.unsupported("Interaction channel \"\(ref)\" is not executed.")
      }
      nodes += [0, Double(at), code]
      index[ref] = count
      count += 1
    }
    var draggedAxes = Set<String>()
    var initials: [Int: Int] = [:]
    var drags: [Int: JoltGraphDrag] = [:]
    for key in order {
      let node = values[key]!
      switch node["kind"]?.string {
      case "drag":
        let input = node["input"]!.string!
        let at = inputNames.firstIndex(of: input)!
        let kind = inputs[at].kind
        let axis = node["axis"]?.string ?? "undefined"
        guard draggedAxes.insert("\(input).\(axis)").inserted else {
          throw JoltInteractionError.unsupported(
            kind == .pan
              ? "Two values drag the \(axis) axis of \"\(input)\"."
              : "Two values follow the \(kind.rawValue) \"\(input)\".")
        }
        let bounds =
          node["bounds"]?.array?.compactMap(\.number)
          ?? [-JoltCompiledInteraction.limit, JoltCompiledInteraction.limit]
        let (low, high) = (bounds[0], bounds[1])
        guard low <= high else {
          throw JoltInteractionError.unsupported("Value \"\(key)\" has unordered bounds.")
        }
        let initial = Swift.min(
          high, Swift.max(low, node["initial"]?.number ?? (kind == .pinch ? 1 : 0)))
        let release = node["release"]?.object
        let spring = try physics(release?["spring"], "smooth", curves: curves)
        let friction = release?["friction"]?.number ?? defaultFriction
        let projection = release != nil ? 1 / (1000 * -Foundation.log(friction)) : 0
        let snaps = release?["snap"]?.array?.compactMap(\.number) ?? []
        initials[count] = nodes.count + 4
        drags[count] = JoltGraphDrag(input: at, min: low, max: high, stops: snaps)
        nodes += [
          1, Double(at), kind == .pan ? dragAxes[axis]! : dragAxes[kind.rawValue]!,
          node["start"]?.string == "pointer" ? 1 : 0, initial, low, high,
          node["rubberband"]?.number ?? 0,
          spring.stiffness, spring.damping, spring.mass, projection, Double(snaps.count),
        ]
        nodes += snaps
        if let dismiss = release?["dismiss"]?.object {
          var smaller: Double?, larger: Double?
          if let pair = dismiss["to"]?.array {
            smaller = pair.count > 0 ? pair[0].number : nil
            larger = pair.count > 1 ? pair[1].number : nil
          } else {
            let to = dismiss["to"]!.number!
            let lowest = snaps.min() ?? initial, highest = snaps.max() ?? initial
            if to > highest {
              larger = to
            } else if to < lowest {
              smaller = to
            } else {
              throw JoltInteractionError.unsupported(
                "Value \"\(key)\" dismisses to \(to), which is not past its outermost stop.")
            }
          }
          nodes += [
            event(dismiss["event"]!.string!), smaller == nil ? 0 : 1, smaller ?? 0,
            larger == nil ? 0 : 1, larger ?? 0, dismiss["distance"]?.number ?? -1,
            dismiss["velocity"]?.number ?? -1,
          ]
        } else {
          nodes.append(-1)
        }
      case "spring":
        let spring = try physics(node["spring"], "smooth", curves: curves)
        let initial = node["initial"]?.number
        nodes += [
          2, Double(index[node["follow"]!.string!]!), initial == nil ? 0 : 1, initial ?? 0,
          spring.stiffness, spring.damping, spring.mass,
        ]
      default:
        let sources = node["inputs"]!.array!.map { Double(index[$0.string!]!) }
        let program = node["program"]!.array!
        nodes += [3, Double(sources.count)] + sources + [Double(program.count)]
        for instruction in program {
          let op = instruction["op"]!.string!
          let code = operationCodes[op]!
          if op == "constant" {
            nodes += [code, 0, -1, instruction["value"]!.number!]
          } else if op == "map" {
            let map = try increasing(
              instruction["input"]!.array!.compactMap(\.number),
              instruction["output"]!.array!.compactMap(\.number),
              instruction["clamp"]?.bool ?? false)
            nodes += [code, instruction["a"]!.number!, -1, 0, Double(map.input.count), map.clamp ? 1 : 0]
            nodes += map.input + map.output
          } else {
            nodes += [
              code, instruction["a"]!.number!, instruction["b"]?.number ?? -1,
              instruction["maximum"]?.number ?? 0,
            ]
          }
        }
      }
      index[key] = count
      count += 1
    }

    var crossings: [Double] = [], motions: [Double] = []
    var crossingCount = 0, motionCount = 0
    for (key, item) in eventObject.entries {
      if let on = item["on"]?.string {
        motions += [event(key), Double(index[item["value"]!.string!]!), on == "release" ? 0 : 1]
        motionCount += 1
        continue
      }
      crossingCount += 1
      let direction = item["direction"]?.string
      crossings += [
        event(key), Double(index[item["value"]!.string!]!), item["crosses"]!.number!,
        direction == "up" ? 1 : direction == "down" ? -1 : 0,
      ]
    }

    var bindings: [JoltGraphBinding] = []
    for binding in bindingList {
      let property = binding["property"]!.string!
      guard graphProperties.contains(property) else {
        throw JoltInteractionError.unsupported(
          "Interaction graphs bind transforms and opacity; \"\(property)\" is not executed.")
      }
      var map: JoltGraphBinding.Mapping?
      if let source = binding["map"]?.object {
        map = try increasing(
          source["input"]!.array!.compactMap(\.number), source["output"]!.array!.compactMap(\.number),
          source["clamp"]?.bool ?? true)
      }
      let target = slot(binding["target"]!.string!)
      let node = index[binding["value"]!.string!]!
      for each in property == "scale" ? ["scaleX", "scaleY"] : [property] {
        bindings.append(
          .init(slot: target, property: .init(rawValue: each)!, node: node, map: map))
      }
    }

    var packed: [Double] = [
      JoltCompiledInteraction.format, Double(inputs.count), Double(count),
      Double(crossingCount), Double(events.count), Double(motionCount),
    ]
    for input in inputs {
      packed += [inputCodes[input.kind.rawValue]!, input.axis == .x ? 0 : input.axis == .y ? 1 : 2]
    }
    packed += nodes + crossings + motions
    guard packed.allSatisfy(\.isFinite) else {
      throw JoltInteractionError.unsupported("An interaction resolved to a value that is not finite.")
    }
    let header = 6 + inputs.count * 2
    return .init(
      packed: packed, slots: slots, inputs: inputs, bindings: bindings, events: events,
      values: index, initials: initials.mapValues { $0 + header }, drags: drags)
  }
}

/// The checks `validateDocument` makes on the parts of a document an interaction uses.
private final class DocumentCheck {
  let root: JoltJSON
  var issues: [JoltDocumentIssue] = []
  init(_ root: JoltJSON) { self.root = root }

  func fail(_ path: String, _ message: String) { issues.append(.init(path: path, message: message)) }
  func finite(_ value: JoltJSON?) -> Double? {
    guard let number = value?.number, number.isFinite else { return nil }
    return number
  }

  func amount(_ path: String, _ value: JoltJSON?, _ rule: ((Double) -> Bool, String)? = nil) {
    if let value, let ref = parameterRef(value) {
      let key = ref["param"]!.string!
      if root["parameters"]?.object?.has(key) != true {
        fail(path, "Parameter \"\(key)\" is not declared.")
      }
      for name in ["scale", "offset", "min", "max"] where ref.has(name) && finite(ref[name]) == nil {
        fail("\(path).\(name)", "Must be a finite number.")
      }
      return
    }
    guard let number = finite(value) else {
      return fail(path, "Must be a finite number or a parameter.")
    }
    if let rule, !rule.0(number) { fail(path, "Must be \(rule.1).") }
  }

  func curve(_ path: String, _ value: JoltJSON?) {
    if let name = value?.string {
      if springNames[name] == nil && root["curves"]?.object?.has(name) != true {
        fail(path, "Unknown curve \"\(name)\".")
      }
      return
    }
    guard let curve = value?.object else { return fail(path, "Must be a curve or the name of one.") }
    let keys: Set<String> = [
      "type", "delay", "repeat", "repeatType", "repeatDelay", "duration", "ease", "times",
      "easeTrack", "stiffness", "damping", "mass", "bounce", "velocity", "acceleration",
      "restitution",
    ]
    for key in curve.keys where !keys.contains(key) { fail("\(path).\(key)", "Is not a curve key.") }
    let has = { (names: [String]) in names.contains { curve.has($0) } }
    let type = curve["type"]
    if let type, !["tween", "spring", "gravity"].contains(type.string ?? "") {
      fail("\(path).type", "Must be tween, spring or gravity.")
    }
    let springKeys = ["stiffness", "damping", "mass", "bounce"]
    let tweenKeys = ["ease", "times", "easeTrack"], gravityKeys = ["acceleration", "restitution"]
    if (type?.string == "spring" || has(springKeys)) && has(tweenKeys) {
      fail(path, "A spring has no ease, times or easeTrack.")
    }
    if type?.string == "gravity" && (has(springKeys) || has(tweenKeys)) {
      fail(path, "Gravity takes acceleration and restitution only.")
    }
    if type?.string != "gravity" && has(gravityKeys) {
      fail(path, "acceleration and restitution need type gravity.")
    }
    for key in ["delay", "duration"] where curve.has(key) {
      amount("\(path).\(key)", curve[key], ({ $0 >= 0 }, "zero or more"))
    }
    for key in ["stiffness", "mass", "acceleration"] where curve.has(key) {
      amount("\(path).\(key)", curve[key], ({ $0 > 0 }, "positive"))
    }
    if curve.has("damping") { amount("\(path).damping", curve["damping"], ({ $0 >= 0 }, "zero or more")) }
    if curve.has("bounce") {
      amount("\(path).bounce", curve["bounce"], ({ $0 >= -1 && $0 <= 1 }, "between -1 and 1"))
    }
    if curve.has("restitution") {
      amount("\(path).restitution", curve["restitution"], ({ $0 >= 0 && $0 < 1 }, "in [0, 1)"))
    }
    if curve.has("velocity") { amount("\(path).velocity", curve["velocity"]) }
  }

  func run() -> [JoltDocumentIssue] {
    guard let document = root.object else { return [.init(path: "", message: "Must be an object.")] }
    if document["version"] != .number(1) { fail("version", "Must be 1.") }
    let groups = ["parameters", "curves", "motions", "sequences", "interactions"]
    for key in document.keys where key != "version" && !groups.contains(key) {
      fail(key, "Is not a document key.")
    }
    for group in groups where document.has(group) && document[group]?.object == nil {
      fail(group, "Must be an object.")
    }
    for (name, value) in document["parameters"]?.object?.entries ?? []
    where value != .null && finite(value) == nil {
      fail("parameters.\(name)", "Must be a finite default or null.")
    }
    for (name, value) in document["curves"]?.object?.entries ?? [] {
      if springNames[name] != nil { fail("curves.\(name)", "Shadows a built-in spring.") }
      if value.string != nil {
        fail("curves.\(name)", "Must be a curve, not a reference.")
      } else {
        curve("curves.\(name)", value)
      }
    }
    for (name, value) in document["interactions"]?.object?.entries ?? [] {
      interaction("interactions.\(name)", value)
    }
    return issues
  }

  func interaction(_ path: String, _ value: JoltJSON) {
    guard let interaction = value.object else { return fail(path, "Must be an interaction.") }
    let inputs = interaction["inputs"]?.object ?? .init()
    let values = interaction["values"]?.object ?? .init()
    if interaction["inputs"]?.object == nil || inputs.isEmpty {
      fail("\(path).inputs", "Needs at least one input.")
    }
    for name in values.keys where inputs.has(name) {
      fail("\(path).values.\(name)", "Shares a name with an input.")
    }
    for (name, input) in inputs.entries {
      let at = "\(path).inputs.\(name)"
      guard let kind = input["kind"]?.string, inputChannels[kind] != nil else {
        fail(at, "Must be a pan, press, pinch, rotate or scroll input.")
        continue
      }
      if (kind == "scroll" ? input["source"]?.string : input["target"]?.string) == nil {
        fail(at, "Must name its target slot.")
      } else if kind == "pan", let axis = input["axis"],
        !["x", "y", "both"].contains(axis.string ?? "")
      {
        fail("\(at).axis", "Must be x, y or both.")
      }
    }
    func reference(_ at: String, _ ref: JoltJSON?) -> String? {
      guard let ref = ref?.string else {
        fail(at, "Must name a value or input channel.")
        return nil
      }
      if values.has(ref) { return ref }
      let parts = ref.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
      let channels = inputs[parts[0]]?["kind"]?.string.flatMap { inputChannels[$0] }
      if parts.count < 2 || channels?.contains(parts[1]) != true {
        fail(at, "Unknown value or input channel \"\(ref)\".")
      }
      return nil
    }
    var dependencies: [(String, [String])] = []
    for (name, node) in values.entries {
      let at = "\(path).values.\(name)"
      var uses: [String] = []
      guard let node = node.object else {
        fail(at, "Must be a value node.")
        dependencies.append((name, uses))
        continue
      }
      if node.has("initial") { amount("\(at).initial", node["initial"]) }
      switch node["kind"]?.string {
      case "drag":
        let source = node["input"]?.string.flatMap({ inputs[$0]?["kind"]?.string })
        let axis = node["axis"]
        if source == nil || !["pan", "pinch", "rotate"].contains(source!) {
          fail("\(at).input", "Must name a pan, pinch or rotate input.")
          if axis != nil && axis?.string != "x" && axis?.string != "y" {
            fail("\(at).axis", "Must be x or y.")
          }
        } else if source == "pan" {
          if axis?.string != "x" && axis?.string != "y" { fail("\(at).axis", "Must be x or y.") }
        } else {
          if axis != nil { fail("\(at).axis", "A \(source!) input has no axis.") }
          if node["start"]?.string == "pointer" {
            fail("\(at).start", "Only a pan can start at the pointer.")
          }
        }
        if let start = node["start"], start.string != "value" && start.string != "pointer" {
          fail("\(at).start", "Must be value or pointer.")
        }
        if node.has("bounds") {
          if let bounds = node["bounds"]?.array, bounds.count == 2 {
            for (i, bound) in bounds.enumerated() { amount("\(at).bounds.\(i)", bound) }
          } else {
            fail("\(at).bounds", "Must be [min, max].")
          }
        }
        if node.has("rubberband") {
          amount("\(at).rubberband", node["rubberband"], ({ $0 >= 0 && $0 <= 1 }, "between 0 and 1"))
        }
        if node.has("release") { release("\(at).release", node["release"]!) }
      case "spring":
        if let used = reference("\(at).follow", node["follow"]) { uses.append(used) }
        curve("\(at).spring", node["spring"])
      case "program":
        let sources = node["inputs"]?.array ?? []
        if sources.isEmpty {
          fail("\(at).inputs", "Needs at least one input.")
        } else {
          for (i, ref) in sources.enumerated() {
            if let used = reference("\(at).inputs.\(i)", ref) { uses.append(used) }
          }
        }
        if !scalarProgram(node["program"], inputs: sources.count) {
          fail("\(at).program", "Must be a valid scalar program.")
        }
      default: fail("\(at).kind", "Must be drag, spring or program.")
      }
      dependencies.append((name, uses))
    }
    let graph = Dictionary(dependencies, uniquingKeysWith: { first, _ in first })
    var visiting = Set<String>(), done = Set<String>()
    func cycles(_ name: String) -> Bool {
      if done.contains(name) { return false }
      if visiting.contains(name) { return true }
      visiting.insert(name)
      let found = (graph[name] ?? []).contains { cycles($0) }
      visiting.remove(name)
      done.insert(name)
      return found
    }
    for (name, _) in dependencies where !done.contains(name) && cycles(name) {
      fail("\(path).values.\(name)", "Depends on itself.")
    }
    if let bindings = interaction["bindings"]?.array, !bindings.isEmpty {
      for (i, binding) in bindings.enumerated() {
        let at = "\(path).bindings.\(i)"
        guard binding.object != nil else {
          fail(at, "Must be a binding.")
          continue
        }
        if binding["target"]?.string == nil { fail("\(at).target", "Must name a target slot.") }
        if let property = binding["property"]?.string {
          if !graphProperties.contains(property) {
            fail("\(at).property", "Interaction graphs bind transforms and opacity, not \"\(property)\".")
          }
        } else {
          fail("\(at).property", "Must name a property.")
        }
        _ = reference("\(at).value", binding["value"])
        if let map = binding["map"] { mapping("\(at).map", map) }
      }
    } else {
      fail("\(path).bindings", "Needs at least one binding.")
    }
    if let events = interaction["events"] {
      guard let events = events.object else { return fail("\(path).events", "Must be an object.") }
      var motions = Set<String>()
      for (name, event) in events.entries {
        let at = "\(path).events.\(name)"
        guard event.object != nil else {
          fail(at, "Must be an event.")
          continue
        }
        _ = reference("\(at).value", event["value"])
        if event.object!.has("on") {
          let on = event["on"]?.string
          if on != "release" && on != "settle" { fail("\(at).on", "Must be release or settle.") }
          if event.object!.has("crosses") || event.object!.has("direction") {
            fail(at, "A release or settle event takes no crossing.")
          }
          let name = event["value"]?.string
          if name.flatMap({ values[$0]?["kind"]?.string }) != "drag" {
            fail("\(at).value", "Release and settle events need a drag value.")
          }
          let key = "\(name ?? "undefined") \(on ?? "undefined")"
          if !motions.insert(key).inserted {
            fail(at, "\"\(name ?? "undefined")\" already has a \(on ?? "undefined") event.")
          }
          continue
        }
        amount("\(at).crosses", event["crosses"])
        if let direction = event["direction"], !["up", "down", "any"].contains(direction.string ?? "") {
          fail("\(at).direction", "Must be up, down or any.")
        }
      }
    }
  }

  func scalarProgram(_ value: JoltJSON?, inputs: Int) -> Bool {
    guard let program = value?.array, !program.isEmpty, program.count <= 1024 else { return false }
    for (index, node) in program.enumerated() {
      guard let op = node["op"]?.string, operationCodes[op] != nil else { return false }
      if op == "constant" {
        guard finite(node["value"]) != nil else { return false }
      } else {
        guard let a = node["a"]?.number, a == a.rounded(), a >= 0,
          a < Double(op == "input" ? inputs : index)
        else { return false }
      }
      if let b = node["b"] {
        guard let b = b.number, b == b.rounded(), b >= 0, b < Double(index) else { return false }
      }
      if op == "map" {
        guard let input = node["input"]?.array?.compactMap({ finite($0) }),
          let output = node["output"]?.array?.compactMap({ finite($0) }),
          input.count == node["input"]?.array?.count, output.count == node["output"]?.array?.count,
          input.count >= 2, input.count <= 1024, input.count == output.count
        else { return false }
        if let clamp = node["clamp"], clamp.bool == nil { return false }
        let x = input.last! < input[0] ? input.reversed() : input
        for i in 1..<x.count where x[i] <= x[i - 1] { return false }
      }
    }
    return true
  }

  func release(_ path: String, _ value: JoltJSON) {
    guard let release = value.object else { return fail(path, "Must be a release rule.") }
    if release.has("snap") {
      if let snap = release["snap"]?.array, !snap.isEmpty {
        for (i, stop) in snap.enumerated() { amount("\(path).snap.\(i)", stop) }
      } else {
        fail("\(path).snap", "Needs at least one stop.")
      }
    }
    if release.has("friction") {
      amount("\(path).friction", release["friction"], ({ $0 > 0 && $0 < 1 }, "between 0 and 1"))
    }
    if release.has("spring") { curve("\(path).spring", release["spring"]) }
    guard let dismiss = release["dismiss"] else { return }
    guard let rule = dismiss.object, rule["event"]?.string != nil else {
      return fail("\(path).dismiss", "Needs a target value and an event name.")
    }
    if let pair = rule["to"]?.array {
      if pair.count != 2 { fail("\(path).dismiss.to", "A pair is [smaller, larger].") }
      for (i, item) in pair.enumerated() { amount("\(path).dismiss.to.\(i)", item) }
    } else {
      amount("\(path).dismiss.to", rule["to"])
    }
    if !rule.has("distance") && !rule.has("velocity") {
      fail("\(path).dismiss", "Needs a distance, a velocity or both.")
    }
    if rule.has("distance") {
      amount("\(path).dismiss.distance", rule["distance"], ({ $0 > 0 }, "positive"))
    }
    if rule.has("velocity") {
      amount("\(path).dismiss.velocity", rule["velocity"], ({ $0 > 0 }, "positive"))
    }
  }

  func mapping(_ path: String, _ value: JoltJSON) {
    guard let map = value.object, let input = map["input"]?.array, let output = map["output"]?.array
    else { return fail(path, "Needs input and output ranges.") }
    if input.count < 2 || input.count != output.count {
      fail(path, "Input and output need the same length, at least two.")
    }
    for (i, item) in input.enumerated() { amount("\(path).input.\(i)", item) }
    for (i, item) in output.enumerated() { amount("\(path).output.\(i)", item) }
    let numbers = input.compactMap(\.number)
    if numbers.count == input.count, numbers.indices.contains(where: { $0 > 0 && numbers[$0] <= numbers[$0 - 1] }) {
      fail("\(path).input", "Must increase.")
    }
  }
}
