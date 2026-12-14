internal import UIKit
internal import NitroModules
internal import NitroUIRenderer
internal import JoltMotionGraph

private struct GraphBinding {
  weak var view: UIView?
  let keyPath: String
  let node: Int32
  let radians: Bool
  let input: [Double]
  let output: [Double]
  let clamp: Bool

  func sample(_ value: Double) -> Double {
    guard input.count >= 2 else { return value }
    let last = input.count - 1
    if clamp && value <= input[0] { return output[0] }
    if clamp && value >= input[last] { return output[last] }
    var k = 0
    while k < last - 1 && value > input[k + 1] { k += 1 }
    return output[k] + (value - input[k]) * (output[k + 1] - output[k]) / (input[k + 1] - input[k])
  }
}

private final class FrameTarget: NSObject {
  weak var owner: HybridJoltInteraction?
  @objc func tick(_ link: CADisplayLink) { owner?.tick(link) }
}

/// The pan recognizer of JoltGestureSession: contact on touch down, activation after 8 points
/// along the axis, failure past 12 points across it, and the last move's velocity on release.
private final class GraphPan: UIGestureRecognizer, UIGestureRecognizerDelegate {
  weak var owner: HybridJoltInteraction?
  var input: Int32 = 0
  var axis = 1
  private var contacts = Set<UITouch>()
  private var previous = CGPoint.zero, origin = CGPoint.zero
  private(set) var delta = CGPoint.zero, velocity = CGPoint.zero
  private var previousTime = 0.0
  private var contact = false, active = false

  private func centroid() -> CGPoint {
    guard !contacts.isEmpty else { return .zero }
    var x = 0.0, y = 0.0
    for touch in contacts {
      let point = touch.location(in: nil)
      x += point.x
      y += point.y
    }
    return CGPoint(x: x / Double(contacts.count), y: y / Double(contacts.count))
  }
  private func rebase() {
    previous = centroid()
    previousTime = CACurrentMediaTime()
    delta = .zero
    velocity = .zero
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    let first = contacts.isEmpty
    contacts.formUnion(touches)
    rebase()
    if state == .possible { origin = previous }
    if first, let owner, owner.live {
      contact = true
      owner.contact(input, down: true)
    }
  }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    let point = centroid(), now = CACurrentMediaTime(), dt = max(0.001, now - previousTime)
    delta = CGPoint(x: point.x - previous.x, y: point.y - previous.y)
    velocity = CGPoint(x: delta.x / dt, y: delta.y / dt)
    previous = point
    previousTime = now
    if state == .possible {
      let dx = abs(point.x - origin.x), dy = abs(point.y - origin.y)
      if (axis == 1 && dy > 12) || (axis == 2 && dx > 12) {
        state = .failed
        return
      }
      let distance = axis == 1 ? dx : axis == 2 ? dy : hypot(dx, dy)
      if distance >= 8 { state = .began }
    } else if state == .began || state == .changed {
      state = .changed
    }
  }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    contacts.subtract(touches)
    if !contacts.isEmpty {
      rebase()
      return
    }
    if CACurrentMediaTime() - previousTime > 0.08 { velocity = .zero }
    state = state == .possible ? .failed : .ended
    finish(cancelled: false)
  }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    state = .cancelled
    finish(cancelled: true)
  }
  override func reset() {
    if !active { finish(cancelled: true) }
    super.reset()
    contacts.removeAll()
    delta = .zero
    velocity = .zero
  }

  @objc func panned() {
    guard let owner else { return }
    if state == .began || state == .changed {
      if !active {
        guard owner.live else { return }
        active = true
        owner.begin(input)
      }
      owner.move(
        input, dx: axis & 1 != 0 ? delta.x : 0, dy: axis & 2 != 0 ? delta.y : 0,
        vx: axis & 1 != 0 ? velocity.x : 0, vy: axis & 2 != 0 ? velocity.y : 0)
    }
  }

  func finish(cancelled: Bool) {
    let had = contact
    contact = false
    if !active {
      if had { owner?.contact(input, down: false, cancelled: cancelled) }
      return
    }
    active = false
    owner?.end(
      input, vx: axis & 1 != 0 ? velocity.x : 0, vy: axis & 2 != 0 ? velocity.y : 0,
      cancelled: cancelled)
  }

  func interrupt() {
    finish(cancelled: true)
    if isEnabled {
      isEnabled = false
      isEnabled = true
    }
  }

  func gestureRecognizer(
    _ first: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith second: UIGestureRecognizer
  ) -> Bool {
    !(first is UITapGestureRecognizer || second is UITapGestureRecognizer)
  }
  func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
    owner?.live ?? false
  }
}

/// The press recognizer of JoltPressInput: it observes contact without taking the touch.
private final class GraphPress: UIGestureRecognizer, UIGestureRecognizerDelegate {
  weak var owner: HybridJoltInteraction?
  var input: Int32 = 0
  private var contact = false

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    guard !contact, let owner, owner.live else { return }
    contact = true
    owner.press(input, down: true)
  }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    state = .recognized
  }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    release()
    state = .failed
  }
  override func reset() {
    super.reset()
    release()
  }
  @objc func recognized() { release() }
  func release() {
    if contact { owner?.press(input, down: false) }
    contact = false
  }
  func gestureRecognizer(
    _ first: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith second: UIGestureRecognizer
  ) -> Bool { true }
}

/// Runs one compiled interaction on the display link with the same C executor as the
/// NativeScript iOS plugin. Touches, springs and view writes stay native; only declared
/// events call into JavaScript.
final class HybridJoltInteraction: HybridJoltInteractionSpec {
  private var core: OpaquePointer?
  private var bindings: [GraphBinding] = []
  private var pans: [GraphPan] = []
  private var presses: [GraphPress] = []
  private var link: CADisplayLink?
  private var previousFrame = 0.0
  private var delivered = 0
  private var enabled = true
  private var disposed = false
  private var onEvent: (any Callback<(Double, Double), Void>)?

  var live: Bool { core != nil && !disposed && enabled }

  func platform() throws -> String { "ios" }
  func reducedMotion() throws -> Bool { UIAccessibility.isReduceMotionEnabled }

  func attach(
    program: [Double], inputs: [any HybridViewSpec], bindings: String,
    views: [any HybridViewSpec], reduced: Bool,
    onEvent: any Callback<(Double, Double), Void>
  ) throws {
    guard core == nil, !disposed else { throw RuntimeError("This Jolt interaction is already attached.") }
    guard
      let created = program.withUnsafeBufferPointer({ JoltExecutorCreate($0.baseAddress, Int32($0.count)) })
    else { throw RuntimeError("Invalid Jolt interaction program.") }
    guard Int(JoltExecutorInputCount(created)) == inputs.count else {
      JoltExecutorFree(created)
      throw RuntimeError("Every interaction input needs a view.")
    }
    let nodes = JoltExecutorNodeCount(created)
    guard
      let list = try? JSONSerialization.jsonObject(with: Data(bindings.utf8)) as? [[String: Any]],
      list.count == views.count
    else {
      JoltExecutorFree(created)
      throw RuntimeError("Every interaction binding needs a view.")
    }
    let paths = [
      "x": "transform.translation.x", "y": "transform.translation.y",
      "scaleX": "transform.scale.x", "scaleY": "transform.scale.y",
      "rotate": "transform.rotation.z", "rotateX": "transform.rotation.x",
      "rotateY": "transform.rotation.y", "opacity": "opacity",
    ]
    var bound: [GraphBinding] = []
    for (i, entry) in list.enumerated() {
      guard let node = (entry["node"] as? NSNumber)?.int32Value, node >= 0, node < nodes,
        let property = entry["property"] as? String, let path = paths[property]
      else {
        JoltExecutorFree(created)
        throw RuntimeError("Invalid Jolt interaction binding.")
      }
      let map = entry["map"] as? [String: Any]
      bound.append(
        GraphBinding(
          view: views[i].view, keyPath: path, node: node,
          radians: property.hasPrefix("rotate"),
          input: (map?["input"] as? [NSNumber])?.map(\.doubleValue) ?? [],
          output: (map?["output"] as? [NSNumber])?.map(\.doubleValue) ?? [],
          clamp: (map?["clamp"] as? Bool) ?? true))
    }
    JoltExecutorSetReduced(created, reduced ? 1 : 0)
    core = created
    self.bindings = bound
    self.onEvent = onEvent
    for (index, input) in inputs.enumerated() {
      let view = input.view
      if JoltExecutorInputKind(created, Int32(index)) == 0 {
        let pan = GraphPan()
        pan.owner = self
        pan.input = Int32(index)
        pan.axis = [1, 2, 3][Int(JoltExecutorInputAxis(created, Int32(index)))]
        pan.addTarget(pan, action: #selector(GraphPan.panned))
        pan.delegate = pan
        view.addGestureRecognizer(pan)
        pans.append(pan)
      } else {
        let press = GraphPress()
        press.owner = self
        press.input = Int32(index)
        press.cancelsTouchesInView = false
        press.delaysTouchesBegan = false
        press.delaysTouchesEnded = false
        press.addTarget(press, action: #selector(GraphPress.recognized))
        press.delegate = press
        view.addGestureRecognizer(press)
        presses.append(press)
      }
    }
    present()
  }

  func contact(_ input: Int32, down: Bool, cancelled: Bool = false) {
    guard live, let core else { return }
    JoltExecutorContact(core, input, down ? 1 : 0, cancelled ? 1 : 0)
    changed()
  }
  func begin(_ input: Int32) {
    guard live, let core else { return }
    JoltExecutorBegin(core, input)
    changed()
  }
  func move(_ input: Int32, dx: Double, dy: Double, vx: Double, vy: Double) {
    guard live, let core else { return }
    JoltExecutorMove(core, input, dx, dy, vx, vy)
    changed()
  }
  func end(_ input: Int32, vx: Double, vy: Double, cancelled: Bool) {
    guard !disposed, let core else { return }
    JoltExecutorEnd(core, input, vx, vy, cancelled || !enabled ? 1 : 0)
    changed()
  }
  func press(_ input: Int32, down: Bool) {
    guard live, let core else { return }
    JoltExecutorPress(core, input, down ? 1 : 0)
    changed()
  }

  private func present() {
    guard let core else { return }
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    for binding in bindings {
      guard let layer = binding.view?.layer else { continue }
      let value = binding.sample(JoltExecutorValue(core, binding.node))
      layer.setValue(binding.radians ? value * .pi / 180 : value, forKeyPath: binding.keyPath)
    }
    CATransaction.commit()
  }

  private func deliver() {
    guard let core else { return }
    let queued = Int(JoltExecutorQueued(core))
    guard queued > 0 else { return }
    var numbers = [Double](repeating: 0, count: queued)
    let count = numbers.withUnsafeMutableBufferPointer {
      Int(JoltExecutorDrain(core, $0.baseAddress, Int32(queued)))
    }
    var i = 0
    while i + 1 < count && !disposed {
      delivered += 1
      try? onEvent?.callSync(numbers[i], numbers[i + 1])
      i += 2
    }
  }

  private func changed() {
    guard !disposed else { return }
    present()
    deliver()
    wake()
  }

  private func wake() {
    guard let core, !disposed, JoltExecutorMoving(core) != 0 else { return }
    if let link {
      link.isPaused = false
      return
    }
    let target = FrameTarget()
    target.owner = self
    let next = CADisplayLink(target: target, selector: #selector(FrameTarget.tick(_:)))
    let maximum = Float(min(120, UIScreen.main.maximumFramesPerSecond))
    next.preferredFrameRateRange = CAFrameRateRange(
      minimum: min(80, maximum), maximum: maximum, preferred: maximum)
    next.add(to: .main, forMode: .common)
    previousFrame = 0
    link = next
  }

  fileprivate func tick(_ link: CADisplayLink) {
    guard let core, !disposed, JoltExecutorMoving(core) != 0 else {
      link.isPaused = true
      previousFrame = 0
      return
    }
    let seconds = previousFrame == 0 ? 1.0 / 120 : min(0.064, max(0, link.timestamp - previousFrame))
    previousFrame = link.timestamp
    let moving = JoltExecutorStep(core, seconds) != 0
    present()
    deliver()
    if !moving {
      link.isPaused = true
      previousFrame = 0
    }
  }

  func frames() throws -> Double { core.map { Double(JoltExecutorFrames($0)) } ?? 0 }
  func events() throws -> Double { Double(delivered) }
  func value(node: Double) throws -> Double {
    guard let core, node >= 0, Int32(node) < JoltExecutorNodeCount(core) else { return 0 }
    return JoltExecutorValue(core, Int32(node))
  }

  func setReduced(reduced: Bool) throws {
    guard let core, !disposed else { return }
    JoltExecutorSetReduced(core, reduced ? 1 : 0)
    changed()
  }

  func setEnabled(enabled: Bool) throws {
    guard !disposed, self.enabled != enabled else { return }
    self.enabled = enabled
    if !enabled { try cancel() }
  }

  func cancel() throws {
    guard let core, !disposed else { return }
    for pan in pans { pan.interrupt() }
    JoltExecutorCancel(core)
    changed()
  }

  func release() throws {
    guard !disposed else { return }
    for pan in pans {
      pan.finish(cancelled: true)
      pan.owner = nil
      pan.view?.removeGestureRecognizer(pan)
    }
    for press in presses {
      press.owner = nil
      press.view?.removeGestureRecognizer(press)
    }
    disposed = true
    link?.invalidate()
    link = nil
    pans.removeAll()
    presses.removeAll()
    onEvent = nil
  }

  deinit {
    link?.invalidate()
    if let core { JoltExecutorFree(core) }
  }
}
