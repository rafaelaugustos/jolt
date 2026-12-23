public import JoltCore
import SwiftUI

public typealias JoltJSON = JoltCore.JoltJSON
public typealias JoltMotionDocument = JoltCore.JoltMotionDocument
public typealias JoltCompiledInteraction = JoltCore.JoltCompiledInteraction
public typealias JoltInteractionError = JoltCore.JoltInteractionError

/// Runs one interaction of a motion document: the same packed program and C executor as the
/// NativeScript iOS plugin, stepped on the Jolt clock. Pan, press, pinch and rotate input,
/// springs, release velocity, snaps, bounds, mappings and bindings stay in the executor;
/// application code is called only for the events the document declares. Attach views with `joltInteraction(_:slot:)`.
@MainActor public final class JoltInteractionGraph: ObservableObject, JoltResource {
  public let document: JoltMotionDocument
  public let name: String
  public let clock: JoltClock
  public private(set) var parameters: [String: Double]
  public private(set) var compiled: JoltCompiledInteraction
  public private(set) var disposed = false
  public private(set) var paused = false
  public private(set) var suspended = false
  /// Events delivered to application code.
  public private(set) var events = 0
  /// Frames the executor has stepped.
  public var frames: Int { framesBefore + executor.frames }

  private var executor: JoltInteractionExecutor
  private var handlers: [String: @MainActor (Double) -> Void]
  private var subscription: ClockSubscription?
  private var last: Double?
  private var framesBefore = 0
  private var reduced: Bool
  private var appReduced = false
  private var pans: [Int: Contact] = [:]
  private var presses = Set<Int>()
  private var twoFingers: [Int: TwoFingers] = [:]

  private struct TwoFingers {
    var total: Double
    var lastMovement: TimeInterval?
  }
  struct Contact {
    var origin: CGPoint
    var last: CGPoint
    var active = false
    var failed = false
    var lastMovement: TimeInterval?
  }

  public init(
    _ document: JoltMotionDocument, interaction name: String, parameters: [String: Double] = [:],
    clock: JoltClock = .shared, on handlers: [String: @MainActor (Double) -> Void] = [:]
  ) throws {
    let compiled = try JoltCompiledInteraction(
      document, interaction: name, parameters: parameters, timeScale: clock.timeScale)
    for event in handlers.keys where !compiled.events.contains(event) {
      throw JoltInteractionError.unsupported("The interaction declares no \"\(event)\" event.")
    }
    self.document = document
    self.name = name
    self.clock = clock
    self.parameters = parameters
    self.compiled = compiled
    self.handlers = handlers
    executor = try JoltInteractionExecutor(packed: compiled.packed)
    reduced = clock.reducedMotion
    executor.setReduced(reduced)
  }

  /// The current value of a named value or `input.channel`.
  public func value(_ key: String) throws -> Double {
    guard let node = compiled.values[key] else {
      throw JoltInteractionError.unsupported("The interaction has no value \"\(key)\".")
    }
    return executor.value(node)
  }
  /// The current velocity of a named value, in its units per second.
  public func velocity(_ key: String) throws -> Double {
    guard let node = compiled.values[key] else {
      throw JoltInteractionError.unsupported("The interaction has no value \"\(key)\".")
    }
    return executor.velocity(node)
  }

  /// Move a drag value to `target`, inside its bounds, with its own release spring. It takes the
  /// value from a contact that holds it and keeps its velocity unless one is given; `animated`
  /// false jumps. Snap points do not apply, and Reduce Motion settles it at once.
  public func move(
    _ key: String, to target: Double, velocity: Double? = nil, animated: Bool = true
  ) throws {
    guard let node = compiled.values[key], compiled.drags[node] != nil else {
      throw JoltInteractionError.unsupported("\"\(key)\" is not a drag value of the interaction.")
    }
    guard target.isFinite, velocity?.isFinite != false else {
      throw JoltInteractionError.unsupported("The target and the velocity must be finite.")
    }
    guard !disposed else { return }
    executor.to(node, target: target, velocity: velocity, animated: animated)
    changed()
  }

  /// Handle a declared event. Replaces the previous handler of that event.
  public func on(_ event: String, _ handler: @escaping @MainActor (Double) -> Void) throws {
    guard compiled.events.contains(event) else {
      throw JoltInteractionError.unsupported("The interaction declares no \"\(event)\" event.")
    }
    handlers[event] = handler
  }

  /// Resolve the parameters again, keeping each dragged value where it is.
  public func update(parameters next: [String: Double]) throws {
    guard !disposed else { return }
    let merged = parameters.merging(next) { $1 }
    let replacement = try JoltCompiledInteraction(
      document, interaction: name, parameters: merged, timeScale: clock.timeScale)
    cancelInput()
    var packed = replacement.packed
    for (node, at) in replacement.initials { packed[at] = executor.value(node) }
    let next = try JoltInteractionExecutor(packed: packed)
    framesBefore += executor.frames
    parameters = merged
    compiled = replacement
    executor = next
    executor.setReduced(reduced)
    last = nil
    changed()
  }

  /// End every contact: drags return to the stop nearest where they started, without velocity.
  public func cancel() {
    guard !disposed else { return }
    cancelInput()
    changed()
  }
  public func pause() {
    guard !disposed, !paused else { return }
    paused = true
    cancel()
  }
  public func play() { paused = false }
  public func suspend() {
    guard !disposed, !suspended else { return }
    suspended = true
    cancel()
  }
  public func resume() { suspended = false }
  public func dispose() {
    guard !disposed else { return }
    cancelInput()
    disposed = true
    subscription?.cancel()
    subscription = nil
    handlers.removeAll()
  }

  var accepting: Bool { !disposed && !paused && !suspended }

  func setAppReducedMotion(_ value: Bool) {
    appReduced = value
    let next = clock.reducedMotion || value
    guard next != reduced, !disposed else { return }
    reduced = next
    executor.setReduced(next)
    changed()
  }

  // MARK: Input, in the units and thresholds of the native pan sessions.

  /// `point` is the contact in the slot's own points, from its top-left corner.
  func panChanged(
    _ input: Int, location: CGPoint, start: CGPoint, velocity: CGSize, time: TimeInterval? = nil,
    point: CGPoint? = nil
  ) {
    guard accepting, compiled.inputs.indices.contains(input) else { return }
    guard var contact = pans[input] else {
      pans[input] = Contact(origin: start, last: start)
      if let point { executor.locate(input, x: point.x, y: point.y) }
      executor.contact(input, down: true)
      changed()
      return panChanged(
        input, location: location, start: start, velocity: velocity, time: time, point: point)
    }
    if contact.failed { return }
    if let point { executor.locate(input, x: point.x, y: point.y) }
    let axis = compiled.inputs[input].axis
    if !contact.active {
      let dx = location.x - contact.origin.x, dy = location.y - contact.origin.y
      let along = axis == .x ? abs(dx) : axis == .y ? abs(dy) : 0
      let across = axis == .x ? abs(dy) : axis == .y ? abs(dx) : 0
      if axis != .both && across > 12 && along < 8 {
        contact.failed = true
        pans[input] = contact
        executor.contact(input, down: false, cancelled: true)
        changed()
        return
      }
      if (axis == .both ? hypot(dx, dy) : along) < 8 {
        if point != nil { changed() }
        return
      }
      contact.active = true
      executor.begin(input)
    }
    let dx = location.x - contact.last.x, dy = location.y - contact.last.y
    executor.move(
      input, dx: axis == .y ? 0 : dx, dy: axis == .x ? 0 : dy, vx: velocity.width,
      vy: velocity.height)
    if (axis != .y && dx != 0) || (axis != .x && dy != 0) { contact.lastMovement = time }
    contact.last = location
    pans[input] = contact
    changed()
  }

  func panEnded(
    _ input: Int, velocity: CGSize, cancelled: Bool, time: TimeInterval? = nil
  ) {
    guard let contact = pans.removeValue(forKey: input), !disposed else { return }
    if contact.active {
      let release =
        cancelled || joltRested(since: contact.lastMovement, at: time) ? CGSize.zero : velocity
      executor.end(
        input, vx: release.width, vy: release.height, cancelled: cancelled || !accepting)
    } else if !contact.failed {
      executor.contact(input, down: false)
    }
    changed()
  }

  /// `total` is the whole gesture's scale (1 at the start) or rotation in degrees (0 at the
  /// start); `velocity` is its change per second.
  func twoFingersChanged(
    _ input: Int, total: Double, velocity: Double, time: TimeInterval? = nil
  ) {
    guard accepting, compiled.inputs.indices.contains(input), total.isFinite else { return }
    let pinch = compiled.inputs[input].kind == .pinch
    guard !pinch || total > 0 else { return }
    var contact = twoFingers[input] ?? .init(total: pinch ? 1 : 0)
    if twoFingers[input] == nil { executor.begin(input) }
    let speed = velocity.isFinite ? velocity : 0
    if pinch {
      executor.pinch(input, factor: total / contact.total, velocity: speed)
    } else {
      executor.rotate(input, degrees: total - contact.total, velocity: speed)
    }
    if total != contact.total { contact.lastMovement = time }
    contact.total = total
    twoFingers[input] = contact
    changed()
  }
  func twoFingersEnded(
    _ input: Int, velocity: Double, cancelled: Bool, time: TimeInterval? = nil
  ) {
    guard let contact = twoFingers.removeValue(forKey: input), !disposed else { return }
    let rested = joltRested(since: contact.lastMovement, at: time)
    let release = cancelled || rested || !velocity.isFinite ? 0 : velocity
    executor.end(input, vx: release, vy: 0, cancelled: cancelled || !accepting)
    changed()
  }

  func pressChanged(_ input: Int, down: Bool) {
    guard !disposed, compiled.inputs.indices.contains(input) else { return }
    if down {
      guard accepting, presses.insert(input).inserted else { return }
    } else {
      guard presses.remove(input) != nil else { return }
    }
    executor.press(input, down: down)
    changed()
  }

  private func cancelInput() {
    pans.removeAll()
    presses.removeAll()
    twoFingers.removeAll()
    executor.cancel()
  }

  // MARK: Frames

  private func changed() {
    guard !disposed else { return }
    deliver()
    objectWillChange.send()
    if executor.moving && subscription == nil {
      subscription = clock.subscribe { [weak self] time in self?.frame(time) }
    }
  }

  private func frame(_ time: Double) {
    guard !disposed else { return }
    let seconds = last.map { Swift.min(0.064, Swift.max(0, (time - $0) / 1000)) } ?? 1.0 / 120
    last = time
    guard executor.moving else { return idle() }
    executor.step(seconds)
    deliver()
    objectWillChange.send()
    if !executor.moving { idle() }
  }

  private func idle() {
    last = nil
    subscription?.cancel()
    subscription = nil
  }

  private func deliver() {
    for (event, value) in executor.drain() where !disposed {
      events += 1
      handlers[compiled.events[event]]?(value)
    }
  }

  /// The transform and opacity the bindings give a slot right now.
  func presentation(_ slot: String) -> (channels: JoltDepthChannels, opacity: Double, tilts: Bool) {
    guard let index = compiled.slots.firstIndex(of: slot) else { return (.init(), 1, false) }
    var values: [JoltGraphBinding.Property: Double] = [:]
    for binding in compiled.bindings where binding.slot == index {
      let raw = executor.value(binding.node)
      values[binding.property] = binding.map?.sample(raw) ?? raw
    }
    let channels = JoltDepthChannels(
      x: values[.x] ?? 0, y: values[.y] ?? 0, scaleX: values[.scaleX] ?? 1,
      scaleY: values[.scaleY] ?? 1, rotate: values[.rotate] ?? 0, rotateX: values[.rotateX] ?? 0,
      rotateY: values[.rotateY] ?? 0)
    return (
      channels, Swift.min(1, Swift.max(0, values[.opacity] ?? 1)),
      values[.rotateX] != nil || values[.rotateY] != nil
    )
  }
}

extension JoltInteractionGraph {
  /// A point of the slot's frame in the slot's own points, undoing its movement, scale and turn.
  func point(_ slot: String, _ location: CGPoint, size: CGSize) -> CGPoint {
    let c = presentation(slot).channels.storage
    let width = Double(size.width), height = Double(size.height)
    let angle: Double = -c[4] * Double.pi / 180
    let cosine: Double = cos(angle), sine: Double = sin(angle)
    let x: Double = Double(location.x) - width / 2 - c[0]
    let y: Double = Double(location.y) - height / 2 - c[1]
    return .init(
      x: (x * cosine - y * sine) / (c[2] == 0 ? 1 : c[2]) + width / 2,
      y: (x * sine + y * cosine) / (c[3] == 0 ? 1 : c[3]) + height / 2)
  }
}

/// Where a slot is on screen. A plain object: scrolling must not invalidate the slot.
@MainActor private final class SlotFrame {
  var frame = CGRect.zero
}
private struct InteractionSlot: ViewModifier {
  @ObservedObject var graph: JoltInteractionGraph
  let slot: String
  @JoltSceneActivity private var sceneActive
  @Environment(\.isEnabled) private var enabled
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  @GestureState private var panning = false
  @GestureState private var pressing = false
  @GestureState private var pinching = false
  @GestureState private var turning = false
  @State private var place = SlotFrame()

  private var index: Int? { graph.compiled.slots.firstIndex(of: slot) }
  private func input(_ kind: JoltGraphInput.Kind) -> Int? {
    graph.compiled.inputs.firstIndex { $0.kind == kind && $0.slot == index }
  }
  private var pan: Int? { input(.pan) }
  private var press: Int? { input(.press) }
  private var pinch: Int? { input(.pinch) }
  private var turn: Int? { input(.rotate) }
  private var accepting: Bool { enabled && sceneActive }

  private var panGesture: some Gesture {
    DragGesture(minimumDistance: 0, coordinateSpace: .global)
      .updating($panning) { _, state, _ in state = true }
      .onChanged { event in
        guard let pan, accepting else { return }
        let frame = place.frame
        graph.panChanged(
          pan, location: event.location, start: event.startLocation, velocity: event.velocity,
          time: event.time.timeIntervalSinceReferenceDate,
          point: graph.point(
            slot,
            .init(x: event.location.x - frame.minX, y: event.location.y - frame.minY),
            size: frame.size))
      }
      .onEnded { event in
        guard let pan else { return }
        graph.panEnded(
          pan, velocity: event.velocity, cancelled: false, time: event.time.timeIntervalSinceReferenceDate)
      }
  }
  private var pinchGesture: some Gesture {
    MagnifyGesture()
      .updating($pinching) { _, state, _ in state = true }
      .onChanged { event in
        guard let pinch, accepting else { return }
        graph.twoFingersChanged(
          pinch, total: event.magnification, velocity: event.velocity,
          time: event.time.timeIntervalSinceReferenceDate)
      }
      .onEnded { event in
        guard let pinch else { return }
        graph.twoFingersEnded(
          pinch, velocity: event.velocity, cancelled: false,
          time: event.time.timeIntervalSinceReferenceDate)
      }
  }
  private var turnGesture: some Gesture {
    RotateGesture()
      .updating($turning) { _, state, _ in state = true }
      .onChanged { event in
        guard let turn, accepting else { return }
        graph.twoFingersChanged(
          turn, total: event.rotation.degrees, velocity: event.velocity.degrees,
          time: event.time.timeIntervalSinceReferenceDate)
      }
      .onEnded { event in
        guard let turn else { return }
        graph.twoFingersEnded(
          turn, velocity: event.velocity.degrees, cancelled: false,
          time: event.time.timeIntervalSinceReferenceDate)
      }
  }
  private var pressGesture: some Gesture {
    DragGesture(minimumDistance: 0, coordinateSpace: .global)
      .updating($pressing) { _, state, _ in state = true }
      .onChanged { _ in
        guard let press, accepting else { return }
        graph.pressChanged(press, down: true)
      }
      .onEnded { _ in
        guard let press else { return }
        graph.pressChanged(press, down: false)
      }
  }

  func body(content: Content) -> some View {
    let shown = graph.presentation(slot)
    content
      .modifier(JoltDepthModifier(channels: shown.channels, consumes: shown.tilts))
      .opacity(shown.opacity)
      .transaction { $0.animation = nil }
      .modifier(SlotProbe(place: pan == nil ? nil : place))
      .gesture(panGesture, including: pan == nil ? .subviews : .all)
      .simultaneousGesture(pinchGesture, including: pinch == nil ? .subviews : .all)
      .simultaneousGesture(turnGesture, including: turn == nil ? .subviews : .all)
      .simultaneousGesture(pressGesture, including: press == nil ? .subviews : .all)
      .onChange(of: panning) { _, active in
        if !active, let pan { graph.panEnded(pan, velocity: .zero, cancelled: true) }
      }
      .onChange(of: pinching) { _, active in
        if !active, let pinch { graph.twoFingersEnded(pinch, velocity: 0, cancelled: true) }
      }
      .onChange(of: turning) { _, active in
        if !active, let turn { graph.twoFingersEnded(turn, velocity: 0, cancelled: true) }
      }
      .onChange(of: pressing) { _, active in
        if !active, let press { graph.pressChanged(press, down: false) }
      }
      .onChange(of: accepting) { _, active in if !active { graph.cancel() } }
      .onChange(of: reduced, initial: true) { _, value in graph.setAppReducedMotion(value) }
      .onDisappear { graph.cancel() }
      .modifier(JoltActivityProvider($sceneActive))
  }
}

private struct SlotProbe: ViewModifier {
  let place: SlotFrame?
  func body(content: Content) -> some View {
    if let place {
      content.onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: {
        place.frame = $0
      }
    } else {
      content
    }
  }
}

extension View {
  /// Present one slot of an interaction graph: its bindings become this view's transform and
  /// opacity, and the pan, press, pinch or rotate inputs that target the slot take their touches
  /// from it. The graph owns its lifecycle; a slot that leaves the screen or the active scene
  /// cancels input.
  public func joltInteraction(_ graph: JoltInteractionGraph, slot: String) -> some View {
    modifier(InteractionSlot(graph: graph, slot: slot))
  }
}
