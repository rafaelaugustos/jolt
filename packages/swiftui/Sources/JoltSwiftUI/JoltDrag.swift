import JoltCore
import SwiftUI

public struct JoltDragBounds: Equatable, Sendable {
  public let x: ClosedRange<Double>
  public let y: ClosedRange<Double>
  public init(x: ClosedRange<Double>, y: ClosedRange<Double>) throws {
    guard
      [x.lowerBound, x.upperBound, y.lowerBound, y.upperBound].allSatisfy({
        $0.isFinite && abs($0) <= 1e12
      })
    else { throw JoltError.invalidMotion }
    self.x = x
    self.y = y
  }
  func clamp(_ point: CGPoint) -> CGPoint {
    .init(
      x: min(x.upperBound, max(x.lowerBound, point.x)),
      y: min(y.upperBound, max(y.lowerBound, point.y)))
  }
}
/// SwiftUI keeps reporting the last speed while a finger or a mouse rests before it lifts. Like the
/// Web's sampling window, a release this long after the last movement throws nothing.
func joltRested(since movement: TimeInterval?, at time: TimeInterval?) -> Bool {
  guard let movement, let time else { return false }
  return time - movement > 0.080
}

public enum JoltDragRelease: Sendable {
  /// Springs to the stop nearest to where the release would coast to; without stops, the view
  /// stays where it was left.
  case snap
  /// Coasts and stops at the bounds. With stops, it springs to the one nearest to the landing
  /// that `friction` projects.
  case inertia(friction: Double = 0.998)
}
/// The directions a drag follows. The other axis keeps its position.
public enum JoltDragAxis: Sendable { case x, y, both }

/// Direct manipulation uses points, and x grows from the leading edge. Spring settlement is sampled, so a new drag starts at the visible position.
@MainActor public final class JoltDragModel: ObservableObject, JoltResource {
  @Published public private(set) var position: CGPoint
  @Published public private(set) var dragging = false
  public private(set) var bounds: JoltDragBounds
  public private(set) var snaps: [CGPoint]
  public private(set) var disposed = false
  public private(set) var suspended = false
  private var paused = false
  private let x: JoltMotionValue, y: JoltMotionValue
  private var observations: [JoltObservation] = []
  private var origin = CGPoint.zero
  private var finger = CGPoint.zero
  private var movement: TimeInterval?
  private var stretch = CGSize(width: 200, height: 200)
  /// Size the elastic edge scales with: the view's own, or 200 points until it is measured.
  var length = CGSize(width: 200, height: 200)
  public let transition: JoltTransition
  public let release: JoltDragRelease
  public let axis: JoltDragAxis
  /// True lets the view pass its bounds with growing resistance and spring back.
  public let rubberband: Bool
  // Swift 6.1 crashes on a property initializer that skips a default, passes a later argument and
  // leaves out a main-actor default such as `.shared`, so `clock` is optional.
  public init(
    at position: CGPoint = .zero, bounds: JoltDragBounds, snaps: [CGPoint] = [],
    transition: JoltTransition = .spring(.snappy), release: JoltDragRelease = .snap,
    axis: JoltDragAxis = .both, rubberband: Bool = false, clock: JoltClock? = nil
  ) throws {
    guard position.x.isFinite, position.y.isFinite, snaps.count <= 10_000,
      snaps.allSatisfy({ $0.x.isFinite && $0.y.isFinite && bounds.clamp($0) == $0 })
    else { throw JoltError.invalidMotion }
    if case .inertia(let friction) = release {
      guard friction.isFinite, friction > 0, friction < 1 else { throw JoltError.invalidMotion }
    }
    self.release = release
    self.axis = axis
    self.rubberband = rubberband
    self.bounds = bounds
    self.snaps = snaps
    self.transition = transition
    let initial = bounds.clamp(position)
    self.position = initial
    let clock = clock ?? .shared
    x = try JoltMotionValue(initial.x, clock: clock)
    y = try JoltMotionValue(initial.y, clock: clock)
    observations = [
      try x.subscribe { [weak self] _ in self?.publish() },
      try y.subscribe { [weak self] _ in self?.publish() },
    ]
  }
  public func updateBounds(_ next: JoltDragBounds, snaps: [CGPoint]) throws {
    guard !disposed, snaps.count <= 10_000,
      snaps.allSatisfy({ $0.x.isFinite && $0.y.isFinite && next.clamp($0) == $0 })
    else { throw JoltError.invalidMotion }
    self.bounds = next
    self.snaps = snaps
    dragging = false
    let point = next.clamp(position)
    try x.set(point.x)
    try y.set(point.y)
  }
  private func publish() {
    let next = CGPoint(x: x.value, y: y.value)
    let shown = rubberband ? next : bounds.clamp(next)
    if position != shown { position = shown }
  }
  public func begin() {
    guard !disposed, !paused, !suspended else { return }
    x.cancel()
    y.cancel()
    stretch = .init(width: max(1, length.width), height: max(1, length.height))
    if rubberband {
      let h = JoltDragPhysics.resume(position.x, bounds.x, length: stretch.width)
      let v = JoltDragPhysics.resume(position.y, bounds.y, length: stretch.height)
      origin = .init(x: h.origin, y: v.origin)
      stretch = .init(width: h.length, height: v.length)
    } else {
      origin = bounds.clamp(position)
    }
    finger = origin
    movement = nil
    dragging = true
  }
  public func update(translation: CGSize) { update(translation: translation, time: nil) }
  func update(translation: CGSize, time: TimeInterval?) {
    guard dragging, !disposed, !suspended, translation.width.isFinite, translation.height.isFinite
    else { return }
    let previous = finger
    defer { if finger != previous { movement = time } }
    if axis != .y {
      finger.x = origin.x + translation.width
      try? x.set(shown(finger.x, bounds.x, stretch.width))
    }
    if axis != .x {
      finger.y = origin.y + translation.height
      try? y.set(shown(finger.y, bounds.y, stretch.height))
    }
  }
  private func shown(_ value: Double, _ bounds: ClosedRange<Double>, _ length: Double) -> Double {
    rubberband
      ? JoltDragPhysics.resist(value, bounds, length: length) : JoltDragPhysics.clamp(value, bounds)
  }
  /// Speed the view has under the finger: slower past an elastic edge, none at a hard one.
  private func speed(
    _ velocity: Double, _ finger: Double, _ bounds: ClosedRange<Double>, _ length: Double
  ) -> Double {
    if rubberband { return velocity * JoltDragPhysics.resistance(finger, bounds, length: length) }
    return bounds.contains(finger) ? velocity : 0
  }
  public func end(cancelled: Bool = false, reducedMotion: Bool = false, velocity: CGSize = .zero) {
    end(cancelled: cancelled, reducedMotion: reducedMotion, velocity: velocity, time: nil)
  }
  func end(cancelled: Bool, reducedMotion: Bool, velocity: CGSize, time: TimeInterval?) {
    guard dragging else { return }
    dragging = false
    let velocity = joltRested(since: movement, at: time) ? .zero : velocity
    guard !disposed, !paused, !suspended else { return }
    let finite = velocity.width.isFinite && velocity.height.isFinite && !cancelled
    let vx = finite && axis != .y ? speed(velocity.width, finger.x, bounds.x, stretch.width) : 0
    let vy = finite && axis != .x ? speed(velocity.height, finger.y, bounds.y, stretch.height) : 0
    if cancelled {
      // An interrupted contact leaves the view where it is, back inside an elastic edge.
      if rubberband, bounds.clamp(position) != position {
        move(to: position, reducedMotion: reducedMotion)
      }
      return
    }
    var friction = 0.998
    var coasts = false
    if case .inertia(let value) = release {
      friction = value
      coasts = true
    }
    var target: CGPoint?
    if !snaps.isEmpty {
      let landing = CGPoint(
        x: JoltDragPhysics.projection(from: position.x, velocity: vx, friction: friction),
        y: JoltDragPhysics.projection(from: position.y, velocity: vy, friction: friction))
      target = snaps.min {
        hypot($0.x - landing.x, $0.y - landing.y) < hypot($1.x - landing.x, $1.y - landing.y)
      }
    } else if !coasts {
      target = bounds.clamp(position)
    }
    if axis != .y {
      settle(x, vx, bounds.x, target.map { Double($0.x) }, friction, reducedMotion)
    }
    if axis != .x {
      settle(y, vy, bounds.y, target.map { Double($0.y) }, friction, reducedMotion)
    }
  }
  private func settle(
    _ value: JoltMotionValue, _ velocity: Double, _ bounds: ClosedRange<Double>, _ target: Double?,
    _ friction: Double, _ reducedMotion: Bool
  ) {
    try? value.release(
      velocity: snaps.isEmpty && target == value.value ? 0 : velocity, bounds: bounds,
      target: target, friction: friction, rubberband: rubberband, transition: transition, reducedMotion: reducedMotion)
  }
  public func move(to point: CGPoint, reducedMotion: Bool = false) {
    guard !disposed, !paused, !suspended, point.x.isFinite, point.y.isFinite else { return }
    dragging = false
    let target = bounds.clamp(point)
    try? x.animate(to: target.x, transition: transition, reducedMotion: reducedMotion)
    try? y.animate(to: target.y, transition: transition, reducedMotion: reducedMotion)
  }
  public func adjust(forward: Bool, reducedMotion: Bool = false) {
    let choices = snaps.sorted { $0.x == $1.x ? $0.y < $1.y : $0.x < $1.x }
    if let nearest = choices.indices.min(by: {
      hypot(choices[$0].x - position.x, choices[$0].y - position.y)
        < hypot(choices[$1].x - position.x, choices[$1].y - position.y)
    }) {
      move(
        to: choices[min(choices.count - 1, max(0, nearest + (forward ? 1 : -1)))],
        reducedMotion: reducedMotion)
    } else {
      move(
        to: .init(x: position.x + (forward ? 10 : -10), y: position.y), reducedMotion: reducedMotion
      )
    }
  }
  public func pause() {
    paused = true
    dragging = false
    x.pause()
    y.pause()
  }
  public func play() {
    guard !disposed else { return }
    paused = false
    x.play()
    y.play()
  }
  public func suspend() {
    suspended = true
    dragging = false
    x.suspend()
    y.suspend()
  }
  public func resume() {
    guard !disposed else { return }
    suspended = false
    x.resume()
    y.resume()
  }
  public func dispose() {
    guard !disposed else { return }
    disposed = true
    dragging = false
    for observation in observations { observation.dispose() }
    observations.removeAll()
    x.dispose()
    y.dispose()
  }
}
private struct DragModifier: ViewModifier {
  @ObservedObject var model: JoltDragModel
  let accessibilityValue: @MainActor (CGPoint) -> String
  @JoltSceneActivity private var sceneActive
  @Environment(\.isEnabled) private var enabled
  @Environment(\.accessibilityReduceMotion) private var reduced
  @Environment(\.joltReduceMotion) private var appReduced
  @Environment(\.layoutDirection) private var direction
  @GestureState private var gestureActive = false
  @State private var visible = false
  private func synchronize() {
    if visible && enabled && sceneActive { model.resume() } else { model.suspend() }
  }
  /// SwiftUI mirrors the offset in right-to-left layouts, but not the finger.
  private func logical(_ size: CGSize) -> CGSize {
    direction == .rightToLeft ? .init(width: -size.width, height: size.height) : size
  }
  func body(content: Content) -> some View {
    content
      .background {
        if model.rubberband {
          GeometryReader { geometry in
            Color.clear.onChange(of: geometry.size, initial: true) { _, size in
              model.length = size
            }
          }
        }
      }
      .offset(x: model.position.x, y: model.position.y).transaction { $0.animation = nil }
      .gesture(
        DragGesture(minimumDistance: 1, coordinateSpace: .global).updating($gestureActive) {
          _, state, _ in state = true
        }.onChanged { event in
          guard enabled, sceneActive else { return }
          if !model.dragging { model.begin() }
          model.update(
            translation: logical(event.translation),
            time: event.time.timeIntervalSinceReferenceDate)
        }.onEnded { event in
          model.end(
            cancelled: false, reducedMotion: reduced || appReduced,
            velocity: logical(event.velocity), time: event.time.timeIntervalSinceReferenceDate)
        }
      )
      .accessibilityValue(accessibilityValue(model.position))
      .accessibilityAdjustableAction { direction in
        model.adjust(forward: direction == .increment, reducedMotion: reduced || appReduced)
      }
      .onChange(of: gestureActive) { _, active in if !active { model.end(cancelled: true) } }
      .onAppear {
        visible = true
        synchronize()
      }.onDisappear {
        visible = false
        synchronize()
      }
      .onChange(of: sceneActive) { _, _ in synchronize() }
      .onChange(of: enabled) { _, _ in synchronize() }
      .modifier(JoltActivityProvider($sceneActive))
  }
}
extension View {
  /// `accessibilityValue` formats the spoken position; the default reads the rounded offsets.
  public func joltDrag(
    _ model: JoltDragModel,
    accessibilityValue: @escaping @MainActor (CGPoint) -> String = { "\(Int($0.x)), \(Int($0.y))" }
  ) -> some View {
    modifier(DragModifier(model: model, accessibilityValue: accessibilityValue))
  }
}
