public import JoltCore
import SwiftUI

public typealias JoltJSON = JoltCore.JoltJSON
public typealias JoltMotionDocument = JoltCore.JoltMotionDocument
public typealias JoltCompiledInteraction = JoltCore.JoltCompiledInteraction
public typealias JoltInteractionError = JoltCore.JoltInteractionError

/// Runs one interaction of a motion document: the same packed program and C executor as the
/// NativeScript iOS plugin, stepped on the Jolt clock. Touch input, springs, release velocity,
/// snaps, bounds, mappings and bindings stay in the executor; application code is called only
/// for the events the document declares. Attach views with `joltInteraction(_:slot:)`.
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
    try compiled.requirePanAndPress("JoltInteractionGraph")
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

  func panChanged(
    _ input: Int, location: CGPoint, start: CGPoint, velocity: CGSize, time: TimeInterval? = nil
  ) {
    guard accepting, compiled.inputs.indices.contains(input) else { return }
    guard var contact = pans[input] else {
      pans[input] = Contact(origin: start, last: start)
      executor.contact(input, down: true)
      changed()
      return panChanged(input, location: location, start: start, velocity: velocity, time: time)
    }
    if contact.failed { return }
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
      if (axis == .both ? hypot(dx, dy) : along) < 8 { return }
      contact.active = true
      executor.begin(input)
    }
    let dx = location.x - contact.last.x, dy = location.y - contact.last.y
    executor.move(
      input, dx: axis == .y ? 0 : dx, dy: axis == .x ? 0 : dy, vx: velocity.width,
      vy: velocity.height)
    #if os(macOS)
      if (axis != .y && dx != 0) || (axis != .x && dy != 0) { contact.lastMovement = time }
    #endif
    contact.last = location
    pans[input] = contact
    changed()
  }

  func panEnded(
    _ input: Int, velocity: CGSize, cancelled: Bool, time: TimeInterval? = nil
  ) {
    guard let contact = pans.removeValue(forKey: input), !disposed else { return }
    if contact.active {
      var release = cancelled ? CGSize.zero : velocity
      #if os(macOS)
        // SwiftUI can retain the last mouse velocity throughout a stationary
        // hold. Match the Web sampling window and keep a fresh fling intact.
        if let time, let moved = contact.lastMovement, time - moved > 0.080 {
          release = .zero
        }
      #endif
      executor.end(
        input, vx: release.width, vy: release.height, cancelled: cancelled || !accepting)
    } else if !contact.failed {
      executor.contact(input, down: false)
    }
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

private struct InteractionSlot: ViewModifier {
  @ObservedObject var graph: JoltInteractionGraph
  let slot: String
  @JoltSceneActivity private var sceneActive
  @Environment(\.isEnabled) private var enabled
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  @GestureState private var panning = false
  @GestureState private var pressing = false

  private var index: Int? { graph.compiled.slots.firstIndex(of: slot) }
  private var pan: Int? {
    graph.compiled.inputs.firstIndex { $0.kind == .pan && $0.slot == index }
  }
  private var press: Int? {
    graph.compiled.inputs.firstIndex { $0.kind == .press && $0.slot == index }
  }
  private var accepting: Bool { enabled && sceneActive }

  private var panGesture: some Gesture {
    DragGesture(minimumDistance: 0, coordinateSpace: .global)
      .updating($panning) { _, state, _ in state = true }
      .onChanged { event in
        guard let pan, accepting else { return }
        graph.panChanged(
          pan, location: event.location, start: event.startLocation, velocity: event.velocity,
          time: event.time.timeIntervalSinceReferenceDate)
      }
      .onEnded { event in
        guard let pan else { return }
        graph.panEnded(
          pan, velocity: event.velocity, cancelled: false, time: event.time.timeIntervalSinceReferenceDate)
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
      .gesture(panGesture, including: pan == nil ? .subviews : .all)
      .simultaneousGesture(pressGesture, including: press == nil ? .subviews : .all)
      .onChange(of: panning) { _, active in
        if !active, let pan { graph.panEnded(pan, velocity: .zero, cancelled: true) }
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

extension View {
  /// Present one slot of an interaction graph: its bindings become this view's transform and
  /// opacity, and the pan or press inputs that target the slot take their touches from it. The
  /// graph owns its lifecycle; a slot that leaves the screen or the active scene cancels input.
  public func joltInteraction(_ graph: JoltInteractionGraph, slot: String) -> some View {
    modifier(InteractionSlot(graph: graph, slot: slot))
  }
}
