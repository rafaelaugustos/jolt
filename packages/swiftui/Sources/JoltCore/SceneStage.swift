import Foundation

/// Where the camera of a staged scene is at one instant.
public struct JoltSceneCamera: Equatable, Sendable {
  public let x: Double
  public let y: Double
  public let zoom: Double
  public let rotate: Double
  public let orbit: Double
  public let dolly: Double
}

private typealias StageNodes = [String: JoltSceneNode]

private let stageRate = 120.0
private let stageStep = 1000.0 / 120.0
private let stageSubsteps = 4
private let stageLimit = 120 * 600
private let stageTick = 1.0 / (120.0 * 4.0)
private let stageRadians = Double.pi / 180

private func neutral(_ property: String) -> Double { sceneMultiplies(property) ? 1 : 0 }
private func expand(_ property: String) -> [String] {
  property == "scale" ? ["scaleX", "scaleY"] : [property]
}
private func lerp(_ from: Double, _ to: Double, _ progress: Double) -> Double {
  from + (to - from) * progress
}
private func clamp(_ value: Double, _ low: Double, _ high: Double) -> Double {
  min(high, max(low, value))
}
private func read(_ nodes: StageNodes, _ node: String, _ property: String) -> Double {
  nodes[node]?.numbers[property] ?? neutral(property)
}
private func write(_ nodes: inout StageNodes, _ node: String, _ property: String, _ value: Double) {
  nodes[node, default: JoltSceneNode()].numbers[property] = value
}
private func add(_ nodes: inout StageNodes, _ node: String, _ property: String, _ amount: Double) {
  let current = read(nodes, node, property)
  write(&nodes, node, property, sceneMultiplies(property) ? current * (1 + amount) : current + amount)
}
private func settle(_ damping: Double) -> Double {
  damping > 0 ? min(5000, 13815.5 / damping) : 5000
}
private func need(_ valid: Bool, _ message: @autoclosure () -> String) throws {
  if !valid { throw JoltSceneError(message()) }
}
private func amount(_ value: Double?, _ name: String, _ low: Double = -.infinity) throws {
  try need(
    value.map { $0.isFinite && $0 >= low } ?? true,
    "\(name) must be a finite number\(low == 0 ? ", zero or more" : "").")
}
private func numeric(_ property: String) throws {
  try need(
    !property.lowercased().hasSuffix("color"), "Staging moves numbers, not \"\(property)\".")
}
private func spring(_ stiffness: Double?, _ damping: Double?) throws {
  try need(
    stiffness.map { $0 > 0 && $0 <= 20000 } ?? true,
    "A stiffness runs from just above 0 to 20000.")
  try amount(damping, "A damping", 0)
}
private func before(_ times: [Double], _ time: Double) -> Int {
  var (low, high) = (0, times.count)
  while low < high {
    let middle = (low + high) / 2
    if times[middle] <= time { low = middle + 1 } else { high = middle }
  }
  return low - 1
}

private func driver(_ audio: JoltStageAudio, _ drive: JoltAudioDrive) throws
  -> @Sendable (Double) -> Double
{
  if drive.source == "envelope" {
    guard let envelope = audio.envelope else {
      throw JoltSceneError("An envelope drive needs audio.envelope.")
    }
    try need(envelope.interval > 0, "An envelope needs a positive interval.")
    let interval = envelope.interval
    let values = envelope.values
    let level: @Sendable (Double) -> Double = { time in
      let position = time / interval
      guard time >= 0, position < Double(values.count) else { return 0 }
      let index = Int(position)
      let next = index + 1 < values.count ? values[index + 1] : 0
      return lerp(values[index], next, position - Double(index))
    }
    let smooth = drive.smooth ?? 0
    guard smooth != 0, !smooth.isNaN else { return level }
    return { time in
      var sum = 0.0
      for index in 0..<8 { sum += level(time - smooth * Double(index) / 7) }
      return sum / 8
    }
  }
  let marks = (audio.marks ?? []).filter { $0.type == drive.source }.enumerated().sorted {
    ($0.element.time, $0.offset) < ($1.element.time, $1.offset)
  }.map(\.element)
  let times = marks.map(\.time)
  switch drive.shape ?? (drive.values == nil ? .gate : .table) {
  case .table:
    let rest = drive.rest ?? 0
    let blend = drive.blend ?? 60
    var stops: [(time: Double, value: Double)] = []
    for (index, mark) in marks.enumerated() {
      stops.append((mark.time, mark.value.flatMap { drive.values?[$0.key] } ?? rest))
      guard let duration = mark.duration else { continue }
      let end = mark.time + duration
      if index + 1 >= marks.count || marks[index + 1].time > end { stops.append((end, rest)) }
    }
    let stopTimes = stops.map(\.time)
    let stopValues = stops.map(\.value)
    return { time in
      let index = before(stopTimes, time)
      if index < 0 { return rest }
      let from = index > 0 ? stopValues[index - 1] : rest
      let progress = blend > 0 ? clamp((time - stopTimes[index]) / blend, 0, 1) : 1
      return lerp(from, stopValues[index], progress)
    }
  case .pulse:
    let decay = max(drive.decay ?? 180, 0.001)
    let strengths = marks.map { mark -> Double in
      if case .level(let level) = mark.value { level } else { 1 }
    }
    return { time in
      var level = 0.0
      let latest = before(times, time)
      var index = latest
      while index >= 0, index > latest - 4 {
        level = max(level, strengths[index] * exp(-(time - times[index]) / decay))
        index -= 1
      }
      return level
    }
  case .gate:
    let attack = max(drive.attack ?? 40, 0.001)
    let release = max(drive.release ?? 80, 0.001)
    let ends = marks.map { $0.time + ($0.duration ?? 0) }
    return { time in
      var level = 0.0
      let latest = before(times, time)
      var index = latest
      while index >= 0, index > latest - 2 {
        level = max(
          level,
          clamp(min((time - times[index]) / attack, (ends[index] + release - time) / release), 0, 1))
        index -= 1
      }
      return level
    }
  }
}

private struct Body: Sendable {
  var x: Double
  var y: Double
  var w: Double
  var h: Double
}

private struct Mover: Sendable {
  let sway: Bool
  let node: String
  let property: String
  let target: String
  let source: String
  let amount: Double
  let delay: Double
  let lead: Int
  let anticipate: Double
  let limit: Double
  let stiffness: Double
  let damping: Double
}
private struct Breath: Sendable {
  let node: String
  let properties: [String]
  let amount: Double
  let period: Double
  let phase: Double
}
private enum Part: Sendable {
  case mover(Mover, Int)
  case breath(Breath)
}
private struct Drive: Sendable {
  let drive: JoltAudioDrive
  let level: @Sendable (Double) -> Double
}
private struct Chase: Sendable {
  let node: String
  let stiffness: Double
  let damping: Double
}

private final class Simulation: @unchecked Sendable {
  struct State {
    var seen: [Double] = []
    var out: [Double] = []
    var x = 0.0
    var v = 0.0
  }
  let lock = NSLock()
  var computed = 0
  var states: [State]
  var ahead: [Int: StageNodes] = [:]
  var x = 0.0
  var y = 0.0
  var vx = 0.0
  var vy = 0.0
  var xs: [Double] = []
  var ys: [Double] = []
  init(movers: Int) { states = .init(repeating: .init(), count: movers) }
}

/// A sampled scene with audio drives, secondary motion, constraints and a camera. Every instant
/// stays a function of time, so frames can be read in any order and off the main actor. Same
/// rules as `stageScene` in TypeScript.
public struct JoltStagedScene: Sendable {
  /// Milliseconds until the scene, its springs and its audio have ended.
  public let duration: Double
  public var cues: [JoltSceneCue] { scene?.cues ?? [] }

  private let scene: JoltScene?
  private let boxes: [String: JoltStageBox]
  private let viewport: JoltStageSize?
  private let drives: [Drive]
  private let parts: [Part]
  private let rules: [JoltStageConstraint]
  private let shift: [String: Body]
  private let moved: [String]
  private let lens: JoltStageCamera?
  private let chase: Chase?
  private let deep: Bool
  private let peeks: Bool
  private let simulation: Simulation?

  /// Directs an interface that has no animation of its own: constraints and a camera for
  /// `resolve`, breathing and audio for `sample(at:)`.
  public init(staging: JoltSceneStaging) throws { try self.init(scene: nil, staging: staging) }
  public init(_ scene: JoltScene, staging: JoltSceneStaging) throws {
    try self.init(scene: scene, staging: staging)
  }

  private init(scene: JoltScene?, staging: JoltSceneStaging) throws {
    let boxes = staging.nodes
    let viewport = staging.viewport
    let rules = staging.constraints
    let lens = staging.camera
    try need(
      viewport.map { $0.width > 0 && $0.height > 0 } ?? true,
      "A viewport needs a positive width and height.")
    for (node, box) in boxes {
      try need(
        box.x.isFinite && box.y.isFinite && (box.z ?? 0).isFinite && box.width >= 0
          && box.height >= 0,
        "\"\(node)\" needs a finite box with a width and height of zero or more.")
    }
    func boxOf(_ node: String) throws -> JoltStageBox {
      guard let box = boxes[node] else {
        throw JoltSceneError("\"\(node)\" needs a box in staging.nodes.")
      }
      return box
    }
    func areaOf(_ bounds: JoltStageRect?) throws -> JoltStageRect {
      if let bounds { return bounds }
      guard let viewport else { throw JoltSceneError("This staging needs a viewport.") }
      return .init(x: 0, y: 0, width: viewport.width, height: viewport.height)
    }

    var drives: [Drive] = []
    var audioEnd = 0.0
    if let audio = staging.audio {
      for drive in audio.drive {
        try numeric(drive.property)
        try amount(drive.amount, "A drive amount")
        drives.append(.init(drive: drive, level: try driver(audio, drive)))
      }
      if let envelope = audio.envelope {
        audioEnd = Double(envelope.values.count) * envelope.interval
      }
      for mark in audio.marks ?? [] {
        try need(mark.time.isFinite, "An audio mark needs a finite time.")
        audioEnd = max(audioEnd, mark.time + (mark.duration ?? 0))
      }
    }

    var parts: [Part] = []
    var movers = 0
    var tail = 0.0
    var peeks = false
    func mover(
      sway: Bool, node: String, target: String, pairs: [(String, String)], size: Double,
      delay: Double, lead: Double, anticipate: Double, limit: Double, stiffness: Double?,
      damping: Double?
    ) throws {
      try spring(stiffness, damping)
      try need(size.isFinite, "A secondary amount must be a finite number.")
      let stiffness = stiffness ?? (sway ? 120 : 0)
      let damping = damping ?? (sway ? 14 : stiffness.squareRoot())
      try amount(delay, "A delay", 0)
      try amount(lead, "A lead", 0)
      tail = max(tail, delay + (stiffness != 0 ? settle(damping) : 0))
      for (property, source) in pairs {
        try numeric(property)
        if anticipate != 0 { peeks = true }
        parts.append(
          .mover(
            .init(
              sway: sway, node: node, property: property, target: target, source: source,
              amount: size, delay: delay / stageStep,
              lead: Int((lead / stageStep + 0.5).rounded(.down)), anticipate: anticipate,
              limit: limit, stiffness: stiffness, damping: damping), movers))
        movers += 1
      }
    }
    for motion in staging.secondary {
      switch motion {
      case .breathe(let node, let property, let size, let period, let phase):
        try numeric(property)
        try amount(size, "A breathing amount")
        try need(period > 0, "A breathing period must be positive.")
        parts.append(
          .breath(
            .init(
              node: node, properties: expand(property), amount: size, period: period,
              phase: phase ?? 0)))
      case .follow(
        let node, let target, let properties, let size, let delay, let stiffness, let damping,
        let anticipate, let lead):
        try mover(
          sway: false, node: node, target: target,
          pairs: (properties ?? ["x", "y"]).flatMap(expand).map { ($0, $0) }, size: size ?? 1,
          delay: delay ?? 0, lead: lead ?? 120, anticipate: anticipate ?? 0, limit: 0,
          stiffness: stiffness, damping: damping)
      case .sway(
        let node, let target, let axis, let property, let size, let limit, let stiffness,
        let damping):
        try mover(
          sway: true, node: node, target: target,
          pairs: [(property ?? "rotate", (axis ?? .x).rawValue)], size: size, delay: 0, lead: 0,
          anticipate: 0, limit: limit ?? 30, stiffness: stiffness, damping: damping)
      }
    }

    var shift: [String: Body] = [:]
    var moved: [String] = []
    func moves(_ node: String) throws {
      _ = try boxOf(node)
      if !moved.contains(node) { moved.append(node) }
    }
    for rule in rules {
      switch rule {
      case .inside(let node, let bounds, _):
        try moves(node)
        _ = try areaOf(bounds)
      case .avoid(let node, let others, _):
        try moves(node)
        for other in others { _ = try boxOf(other) }
      case .distance(let node, let target, let min, let max):
        try moves(node)
        _ = try boxOf(target)
        try amount(min, "A distance", 0)
        try amount(max, "A distance", 0)
      case .lookAt(let node, let target, _):
        _ = try boxOf(node)
        _ = try boxOf(target)
      case .flow(let nodes, let bounds, let gap, let align):
        let area = try areaOf(bounds)
        let gap = gap ?? 0
        var rows: [(nodes: [String], width: Double, height: Double)] = []
        for node in nodes {
          try moves(node)
          let box = try boxOf(node)
          if rows.isEmpty || rows[rows.count - 1].width + gap + box.width > area.width {
            rows.append(([], -gap, 0))
          }
          rows[rows.count - 1].nodes.append(node)
          rows[rows.count - 1].width += gap + box.width
          rows[rows.count - 1].height = max(rows[rows.count - 1].height, box.height)
        }
        var top = area.y
        for row in rows {
          var left = area.x + (align == .center ? (area.width - row.width) / 2 : 0)
          for node in row.nodes {
            let box = boxes[node]!
            shift[node] = .init(x: left - box.x, y: top - box.y, w: 0, h: 0)
            left += box.width + gap
          }
          top += row.height + gap
        }
      }
    }

    var chase: Chase?
    if let lens {
      _ = try areaOf(nil)
      try need(
        lens.frame == nil || lens.follow == nil,
        "A camera frames nodes or follows one, not both.")
      for node in lens.frame?.nodes ?? [] { _ = try boxOf(node) }
      if let follow = lens.follow { _ = try boxOf(follow.node) }
      if let node = lens.focus?.node { _ = try boxOf(node) }
      try need(lens.focus.map { $0.aperture >= 0 } ?? true, "An aperture must be zero or more.")
      try spring(lens.follow?.stiffness, lens.follow?.damping)
      let settings: [(String, Double?, Double)] = [
        ("x", lens.x, -.infinity), ("y", lens.y, -.infinity), ("zoom", lens.zoom, 0),
        ("roll", lens.roll, -.infinity), ("orbit", lens.orbit, -.infinity),
        ("perspective", lens.perspective, 0), ("pivot", lens.pivot, -.infinity),
      ]
      for (name, value, low) in settings { try amount(value, "The camera's \(name)", low) }
      if let follow = lens.follow, let stiffness = follow.stiffness {
        chase = .init(
          node: follow.node, stiffness: stiffness,
          damping: follow.damping ?? 2 * stiffness.squareRoot())
        tail = max(tail, settle(chase!.damping))
      }
    }
    self.scene = scene
    self.boxes = boxes
    self.viewport = viewport
    self.rules = rules
    self.lens = lens
    self.drives = drives
    self.parts = parts
    self.peeks = peeks
    self.shift = shift
    self.moved = moved
    self.chase = chase
    deep =
      lens.map { ($0.perspective ?? 0) > 0 || boxes.values.contains { ($0.z ?? 0) != 0 } } ?? false
    simulation = movers > 0 || chase != nil ? Simulation(movers: movers) : nil
    duration = max((scene?.duration ?? 0) + tail.rounded(.up), audioEnd)
  }

  private func driven(_ time: Double) -> StageNodes {
    var nodes = scene?.sample(at: time).nodes ?? [:]
    for item in drives {
      let drive = item.drive
      let level = (drive.amount ?? 1) * item.level(time)
      for property in expand(drive.property) {
        let current = read(nodes, drive.node, property)
        switch drive.mode ?? (sceneMultiplies(property) ? .multiply : .add) {
        case .set: write(&nodes, drive.node, property, level)
        case .multiply: write(&nodes, drive.node, property, current * (1 + level))
        case .add: write(&nodes, drive.node, property, current + level)
        }
      }
    }
    return nodes
  }

  private func bodyOf(_ nodes: StageNodes, _ node: String, placed: Bool) -> Body {
    let box = boxes[node]!
    let offset = placed ? nil : shift[node]
    let turn = read(nodes, node, "rotate") * stageRadians
    let cosine = abs(cos(turn))
    let sine = abs(sin(turn))
    let w = box.width * abs(read(nodes, node, "scaleX"))
    let h = box.height * abs(read(nodes, node, "scaleY"))
    return .init(
      x: box.x + box.width / 2 + (offset?.x ?? 0) + read(nodes, node, "x"),
      y: box.y + box.height / 2 + (offset?.y ?? 0) + read(nodes, node, "y"),
      w: w * cosine + h * sine, h: w * sine + h * cosine)
  }

  private func region(_ bounds: JoltStageRect?) -> JoltStageRect {
    bounds ?? .init(x: 0, y: 0, width: viewport?.width ?? 0, height: viewport?.height ?? 0)
  }

  private func solve(_ nodes: inout StageNodes) {
    if rules.isEmpty { return }
    var bodies: [String: Body] = [:]
    func find(_ node: String) -> Body {
      if let found = bodies[node] { return found }
      let found = bodyOf(nodes, node, placed: false)
      bodies[node] = found
      return found
    }
    func fit(_ center: Double, _ size: Double, _ low: Double, _ high: Double) -> Double {
      high - low < size ? (low + high) / 2 : clamp(center, low + size / 2, high - size / 2)
    }
    for _ in 0..<4 {
      for rule in rules {
        switch rule {
        case .inside(let node, let bounds, let padding):
          var own = find(node)
          let area = region(bounds)
          let padding = padding ?? 0
          own.x = fit(own.x, own.w, area.x + padding, area.x + area.width - padding)
          own.y = fit(own.y, own.h, area.y + padding, area.y + area.height - padding)
          bodies[node] = own
        case .avoid(let node, let others, let gap):
          var own = find(node)
          for name in others {
            let other = find(name)
            let dx = (own.w + other.w) / 2 + (gap ?? 0) - abs(own.x - other.x)
            let dy = (own.h + other.h) / 2 + (gap ?? 0) - abs(own.y - other.y)
            if dx <= 0 || dy <= 0 { continue }
            if dx < dy {
              own.x += own.x < other.x ? -dx : dx
            } else {
              own.y += own.y < other.y ? -dy : dy
            }
          }
          bodies[node] = own
        case .distance(let node, let target, let low, let high):
          var own = find(node)
          let target = find(target)
          var dx = own.x - target.x
          var dy = own.y - target.y
          let length = (dx * dx + dy * dy).squareRoot()
          let wanted = clamp(length, low ?? 0, high ?? .infinity)
          if wanted == length { continue }
          if length > 0 {
            dx /= length
            dy /= length
          } else {
            dx = 1
          }
          own.x = target.x + dx * wanted
          own.y = target.y + dy * wanted
          bodies[node] = own
        case .lookAt, .flow: break
        }
      }
    }
    for node in moved {
      let own = find(node)
      let box = boxes[node]!
      write(&nodes, node, "x", own.x - box.x - box.width / 2)
      write(&nodes, node, "y", own.y - box.y - box.height / 2)
    }
    for rule in rules {
      guard case .lookAt(let node, let target, let offset) = rule else { continue }
      let from = find(node)
      let to = find(target)
      write(
        &nodes, node, "rotate",
        atan2(to.y - from.y, to.x - from.x) / stageRadians + (offset ?? 0))
    }
  }

  private func locate(_ time: Double) -> (Int, Double) {
    let position = min(time / stageStep, Double(stageLimit))
    let low = min(Int(position), stageLimit - 1)
    return (low, position - Double(low))
  }

  private func future(_ simulation: Simulation, _ step: Int) -> StageNodes {
    if let nodes = simulation.ahead[step] { return nodes }
    if simulation.ahead.count > 512 {
      simulation.ahead = simulation.ahead.filter { $0.key >= simulation.computed }
    }
    let nodes = driven(Double(step) * stageStep)
    simulation.ahead[step] = nodes
    return nodes
  }

  private func advance(_ simulation: Simulation, to: Int) {
    while simulation.computed <= to {
      let step = simulation.computed
      let time = Double(step) * stageStep
      var nodes = peeks ? future(simulation, step) : driven(time)
      for part in parts {
        switch part {
        case .breath(let breath): breathe(&nodes, breath, time)
        case .mover(let mover, let slot):
          var state = simulation.states[slot]
          let leader = read(nodes, mover.target, mover.source) - neutral(mover.source)
          state.seen.append(leader)
          var goal: Double
          if mover.sway {
            let speed = step > 0 ? (leader - state.seen[step - 1]) * stageRate : 0
            goal = clamp(-mover.amount * speed, -mover.limit, mover.limit)
          } else {
            let at = max(0, Double(step) - mover.delay)
            let index = Int(at)
            goal =
              mover.amount
              * lerp(state.seen[index], state.seen[min(step, index + 1)], at - Double(index))
            if mover.anticipate != 0 {
              let origin = neutral(mover.source)
              let now = read(future(simulation, step), mover.target, mover.source) - origin
              let next =
                read(future(simulation, step + mover.lead), mover.target, mover.source) - origin
              goal -= mover.anticipate * (next - now)
            }
          }
          if mover.stiffness == 0 || step == 0 {
            state.x = goal
            state.v = 0
          } else {
            for _ in 0..<stageSubsteps {
              state.v += (mover.stiffness * (goal - state.x) - mover.damping * state.v) * stageTick
              state.x += state.v * stageTick
            }
          }
          state.out.append(state.x)
          simulation.states[slot] = state
          add(&nodes, mover.node, mover.property, state.x)
        }
      }
      if let chase {
        solve(&nodes)
        let goal = bodyOf(nodes, chase.node, placed: true)
        if step == 0 {
          simulation.x = goal.x
          simulation.y = goal.y
        } else {
          for _ in 0..<stageSubsteps {
            simulation.vx +=
              (chase.stiffness * (goal.x - simulation.x) - chase.damping * simulation.vx)
              * stageTick
            simulation.vy +=
              (chase.stiffness * (goal.y - simulation.y) - chase.damping * simulation.vy)
              * stageTick
            simulation.x += simulation.vx * stageTick
            simulation.y += simulation.vy * stageTick
          }
        }
        simulation.xs.append(simulation.x)
        simulation.ys.append(simulation.y)
      }
      simulation.computed += 1
    }
  }

  private func breathe(_ nodes: inout StageNodes, _ breath: Breath, _ time: Double) {
    let wave = breath.amount * sin(2 * Double.pi * (time / breath.period + breath.phase))
    for property in breath.properties { add(&nodes, breath.node, property, wave) }
  }

  private func project(_ nodes: inout StageNodes, trailing: (x: Double, y: Double)?)
    -> JoltSceneCamera?
  {
    guard let lens, let view = viewport else { return nil }
    var x = view.width / 2
    var y = view.height / 2
    var zoom = lens.zoom ?? 1
    if let frame = lens.frame {
      var (left, top, right, bottom) = (Double.infinity, Double.infinity, -Double.infinity, -Double.infinity)
      for node in frame.nodes {
        let body = bodyOf(nodes, node, placed: true)
        left = min(left, body.x - body.w / 2)
        right = max(right, body.x + body.w / 2)
        top = min(top, body.y - body.h / 2)
        bottom = max(bottom, body.y + body.h / 2)
      }
      let padding = frame.padding ?? 0
      let fits = min(
        right > left ? (view.width - 2 * padding) / (right - left) : .infinity,
        bottom > top ? (view.height - 2 * padding) / (bottom - top) : .infinity)
      zoom *= clamp(fits.isFinite ? fits : 1, frame.min ?? 0.1, frame.max ?? 4)
      x = (left + right) / 2
      y = (top + bottom) / 2
    } else if let trailing {
      (x, y) = trailing
    } else if let follow = lens.follow {
      let body = bodyOf(nodes, follow.node, placed: true)
      (x, y) = (body.x, body.y)
    }
    let rig = lens.node
    x += (lens.x ?? 0) + (rig.map { read(nodes, $0, "x") } ?? 0)
    y += (lens.y ?? 0) + (rig.map { read(nodes, $0, "y") } ?? 0)
    if let rig { zoom *= read(nodes, rig, "scaleX") }
    let roll = (lens.roll ?? 0) + (rig.map { read(nodes, $0, "rotate") } ?? 0)
    let orbit = (lens.orbit ?? 0) + (rig.map { read(nodes, $0, "rotateY") } ?? 0)
    let dolly: Double =
      switch lens.dolly {
      case .node(let node, let property): read(nodes, node, property)
      case .fixed(let fixed): fixed
      case nil: 0
      }
    let eye = lens.perspective ?? 0
    let pivot = lens.pivot ?? 0
    let (yawCos, yawSin) = (cos(orbit * stageRadians), sin(orbit * stageRadians))
    let (rollCos, rollSin) = (cos(-roll * stageRadians), sin(-roll * stageRadians))
    let center = x
    func place(_ nodes: StageNodes, _ node: String, _ box: JoltStageBox) -> (Double, Double) {
      let across = box.x + box.width / 2 + read(nodes, node, "x") - center
      let away = (box.z ?? 0) - pivot
      return (across * yawCos - away * yawSin, across * yawSin + away * yawCos + pivot - dolly)
    }
    var sharp = 0.0
    if let focus = lens.focus {
      sharp =
        focus.node.map { place(nodes, $0, boxes[$0]!).1 } ?? (focus.depth ?? 0) - dolly
    }
    for (node, box) in boxes where node != rig {
      let (across, depth) = place(nodes, node, box)
      if eye > 0, eye + depth <= 1 {
        write(&nodes, node, "opacity", 0)
        continue
      }
      let size = (eye > 0 ? eye / (eye + depth) : 1) * zoom
      let px = across * size
      let py = (box.y + box.height / 2 + read(nodes, node, "y") - y) * size
      write(&nodes, node, "x", view.width / 2 + px * rollCos - py * rollSin - box.x - box.width / 2)
      write(&nodes, node, "y", view.height / 2 + px * rollSin + py * rollCos - box.y - box.height / 2)
      write(&nodes, node, "scaleX", read(nodes, node, "scaleX") * size)
      write(&nodes, node, "scaleY", read(nodes, node, "scaleY") * size)
      write(&nodes, node, "rotate", read(nodes, node, "rotate") - roll)
      if let focus = lens.focus {
        write(
          &nodes, node, "blur", min(focus.max ?? 24, focus.aperture * abs(depth - sharp) / 100))
      }
      if deep { write(&nodes, node, "zIndex", -depth) }
    }
    return .init(x: x, y: y, zoom: zoom, rotate: roll, orbit: orbit, dolly: dolly)
  }

  /// The directed scene at one instant, in milliseconds. Springs are simulated from the start
  /// once and kept, for at most ten minutes of scene time; after that they hold.
  public func sample(at milliseconds: Double) -> JoltSceneFrame {
    let requested = milliseconds.isNaN ? 0 : max(0, milliseconds)
    let time = min(duration, requested.isFinite ? requested : 0)
    let settled = requested.isFinite || duration.isInfinite ? time : duration
    var nodes = driven(settled)
    var offsets: [Double] = []
    var trailing: (x: Double, y: Double)?
    if let simulation {
      let (low, mix) = locate(settled)
      simulation.lock.lock()
      advance(simulation, to: low + 1)
      offsets = simulation.states.map { lerp($0.out[low], $0.out[low + 1], mix) }
      if chase != nil {
        trailing = (
          lerp(simulation.xs[low], simulation.xs[low + 1], mix),
          lerp(simulation.ys[low], simulation.ys[low + 1], mix)
        )
      }
      simulation.lock.unlock()
    }
    for part in parts {
      switch part {
      case .breath(let breath): breathe(&nodes, breath, settled)
      case .mover(let mover, let slot): add(&nodes, mover.node, mover.property, offsets[slot])
      }
    }
    solve(&nodes)
    let camera = project(&nodes, trailing: trailing)
    return .init(time: settled, nodes: nodes, camera: camera)
  }

  /// Applies the constraints and the camera to values you supply, such as a drag in progress.
  /// Audio and secondary motion need a time, so they stay in `sample(at:)`.
  public func resolve(_ values: [String: [String: Double]], time: Double = 0) -> JoltSceneFrame {
    var nodes: StageNodes = [:]
    for (node, properties) in values {
      var entry = JoltSceneNode()
      for (property, value) in properties {
        for expanded in expand(property) { entry.numbers[expanded] = value }
      }
      nodes[node] = entry
    }
    solve(&nodes)
    let camera = project(&nodes, trailing: nil)
    return .init(time: time, nodes: nodes, camera: camera)
  }

  /// Every frame at a fixed rate, from the start until everything has settled.
  public func frames(fps: Double) throws -> some Sequence<JoltSceneFrame> {
    guard fps.isFinite, fps > 0 else { throw JoltSceneError("Invalid rate: \(fps).") }
    guard duration.isFinite else {
      throw JoltSceneError("This scene repeats forever. Call sample(at:) for a range.")
    }
    let count = Int(((duration * fps / 1000 * 1e6).rounded() / 1e6).rounded(.up))
    return (0...count).lazy.map { sample(at: Double($0) * 1000 / fps) }
  }
}

extension JoltScene {
  /// Directs this scene with audio drives, secondary motion, constraints and a camera.
  public func staged(_ staging: JoltSceneStaging) throws -> JoltStagedScene {
    try JoltStagedScene(self, staging: staging)
  }
}
