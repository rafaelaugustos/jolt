import JoltCore
import SwiftUI

/// A guide drawn behind the bodies while its spring acts.
public struct JoltPhysicsLine: Equatable, Sendable {
  public var color: Color
  public var width: Double
  public init(color: Color = .gray, width: Double = 2) {
    self.color = color
    self.width = width
  }
}
/// Holds a body to a point of the board. The anchor scales with the board; `length` does not.
public struct JoltPhysicsAttachment: Equatable, Sendable {
  public var anchor: CGPoint
  public var length: Double, stiffness: Double, damping: Double
  public var line: JoltPhysicsLine?
  public init(
    anchor: CGPoint, length: Double = 0, stiffness: Double = 180, damping: Double = 24,
    line: JoltPhysicsLine? = nil
  ) {
    self.anchor = anchor
    self.length = length
    self.stiffness = stiffness
    self.damping = damping
    self.line = line
  }
}
/// 1...8 centers a released body can settle on. `projection` is how many seconds of the release
/// velocity count when it picks one.
public struct JoltPhysicsSnap: Equatable, Sendable {
  public var points: [CGPoint]
  public var stiffness: Double, damping: Double, projection: Double
  public init(
    _ points: [CGPoint], stiffness: Double = 180, damping: Double = 24, projection: Double = 0.12
  ) {
    self.points = points
    self.stiffness = stiffness
    self.damping = damping
    self.projection = projection
  }
}
public enum JoltPhysicsDrag: Equatable, Sendable {
  /// The body follows the finger and pushes the others.
  case direct
  /// A spring pulls the body to the finger, so it still collides and keeps its own momentum.
  case spring(
    length: Double = 0, stiffness: Double = 180, damping: Double = 24, line: JoltPhysicsLine? = nil)
}
/// A circle of the board. `x` and `y` are its initial center in the board's points.
public struct JoltPhysicsBody: Identifiable, Equatable, Sendable {
  public let id: String
  public var radius: Double, x: Double, y: Double, mass: Double
  public var velocity: CGVector
  public var attachment: JoltPhysicsAttachment?
  public var snap: JoltPhysicsSnap?
  public var drag: JoltPhysicsDrag
  public init(
    _ id: String, radius: Double, x: Double, y: Double, mass: Double = 1,
    velocity: CGVector = .zero, attachment: JoltPhysicsAttachment? = nil,
    snap: JoltPhysicsSnap? = nil, drag: JoltPhysicsDrag = .direct
  ) {
    self.id = id
    self.radius = radius
    self.x = x
    self.y = y
    self.mass = mass
    self.velocity = velocity
    self.attachment = attachment
    self.snap = snap
    self.drag = drag
  }
}
/// A spring between the centers of two bodies.
public struct JoltPhysicsLink: Identifiable, Equatable, Sendable {
  public let id: String
  public var from: String, to: String
  public var length: Double, stiffness: Double, damping: Double
  public var line: JoltPhysicsLine?
  public init(
    _ id: String, from: String, to: String, length: Double, stiffness: Double = 180,
    damping: Double = 24, line: JoltPhysicsLine? = nil
  ) {
    self.id = id
    self.from = from
    self.to = to
    self.length = length
    self.stiffness = stiffness
    self.damping = damping
    self.line = line
  }
}
public enum JoltPhysicsStatus: String, Sendable {
  case running, sleeping, paused, invalidBounds, disposed
}
/// What Reduce Motion does to a world: it stops it, or leaves it running for motion that the
/// person starts and that the content needs.
public enum JoltPhysicsReducedMotion: Sendable { case pause, ignore }

public struct JoltPhysicsSnapshot: Equatable, Sendable {
  public struct Body: Identifiable, Equatable, Sendable {
    public let id: String
    public let center: CGPoint
    public let velocity: CGVector
    public let radius: Double
    public let held: Bool
    public let snapIndex: Int?
  }
  public let status: JoltPhysicsStatus
  public let size: CGSize
  public let bodies: [Body]
  public let frames: Int, steps: Int, contacts: Int
  /// Time discarded after stalls longer than 100 ms; the world never runs to catch up.
  public let droppedMilliseconds: Double
}

/// Circles with gravity, collisions, springs and snap points, stepped at 240 Hz by the kernel of
/// the NativeScript iOS plugin. Show it with `JoltPhysicsBoard`. It sleeps when nothing moves.
@MainActor public final class JoltPhysicsWorld: ObservableObject, JoltResource {
  @MainActor final class Presentation: ObservableObject {
    @Published var center: CGPoint
    init(_ center: CGPoint) { self.center = center }
  }
  @MainActor final class Guides: ObservableObject {
    @Published var frame = 0
  }
  private struct Pointer {
    var offset: CGSize
    var location: CGPoint
    var moved: TimeInterval
  }

  public let bodies: [JoltPhysicsBody]
  public let clock: JoltClock
  @Published public private(set) var status: JoltPhysicsStatus = .running
  public private(set) var paused = false
  public private(set) var suspended = false
  public var disposed: Bool { status == .disposed }
  let presentations: [Presentation]
  let guides = Guides()
  private let kernel: JoltCircleWorld
  private let design: CGSize
  private let indices: [String: Int]
  private let policy: JoltPhysicsReducedMotion
  private var attachments: [Int: JoltPhysicsAttachment] = [:]
  private var links: [String: (slot: Int, link: JoltPhysicsLink)] = [:]
  private var pointers: [Int: Pointer] = [:]
  private var subscription: ClockSubscription?
  private var laidOut = false
  private var invalid = false
  private var reduced = false
  private var last = 0.0
  private var accumulator = 0.0
  private var frames = 0
  private var dropped = 0.0

  // `clock` is optional for the same reason as in `JoltDragModel`.
  /// `size` is the board that the positions are written for. A board of another size scales
  /// positions, anchors and snap points; radii and spring lengths stay in points.
  public init(
    size: CGSize, bodies: [JoltPhysicsBody], links: [JoltPhysicsLink] = [],
    gravity: CGVector = .init(dx: 0, dy: 750), restitution: Double = 0.65, damping: Double = 0.5,
    reducedMotion: JoltPhysicsReducedMotion = .pause, clock: JoltClock? = nil
  ) throws {
    let width = Double(size.width), height = Double(size.height)
    guard (1...JoltCircleWorld.bodyLimit).contains(bodies.count),
      Self.within(width, 1, 10_000), Self.within(height, 1, 10_000),
      Self.within(gravity.dx, -2000, 2000), Self.within(gravity.dy, -2000, 2000),
      Self.within(restitution, 0, 1), Self.within(damping, 0, 20),
      Set(bodies.map(\.id)).count == bodies.count, !bodies.contains(where: { $0.id.isEmpty }),
      Set(links.map(\.id)).count == links.count
    else { throw JoltError.invalidMotion }
    let kernel = try JoltCircleWorld(count: bodies.count, width: width, height: height)
    kernel.configure(
      gravityX: gravity.dx, gravityY: gravity.dy, restitution: restitution, damping: damping)
    for (index, body) in bodies.enumerated() {
      let r = body.radius
      guard Self.within(r, 12, 256), Self.within(body.mass, 0.1, 100),
        Self.within(body.x, r, width - r), Self.within(body.y, r, height - r),
        hypot(body.velocity.dx, body.velocity.dy) <= JoltCircleWorld.speedLimit,
        body.attachment == nil || body.snap == nil,
        !bodies[..<index].contains(where: {
          hypot($0.x - body.x, $0.y - body.y) < $0.radius + r
        })
      else { throw JoltError.invalidMotion }
      kernel.shape(index, radius: r, mass: body.mass)
      if case .spring(let length, let stiffness, let damping, let line) = body.drag {
        try Self.validate(length, stiffness, damping, line)
        kernel.springDrag(index, length: length, stiffness: stiffness, damping: damping)
      }
      if let snap = body.snap {
        try Self.validate(0, snap.stiffness, snap.damping, nil)
        guard (1...JoltCircleWorld.snapLimit).contains(snap.points.count),
          Self.within(snap.projection, 0, 0.3),
          snap.points.allSatisfy({
            Self.within($0.x, r, width - r) && Self.within($0.y, r, height - r)
          }), !snap.points.indices.contains(where: { snap.points[..<$0].contains(snap.points[$0]) })
        else { throw JoltError.invalidMotion }
        kernel.snapPoints(
          index, snap.points.map { ($0.x, $0.y) }, stiffness: snap.stiffness, damping: snap.damping,
          projection: snap.projection)
      }
      kernel.place(index, x: body.x, y: body.y, vx: body.velocity.dx, vy: body.velocity.dy)
    }
    guard kernel.fits(width: width, height: height) else { throw JoltError.invalidMotion }
    self.kernel = kernel
    self.bodies = bodies
    let clock = clock ?? .shared
    self.clock = clock
    design = size
    policy = reducedMotion
    indices = Dictionary(uniqueKeysWithValues: bodies.enumerated().map { ($1.id, $0) })
    presentations = bodies.map { Presentation(.init(x: $0.x, y: $0.y)) }
    for (index, body) in bodies.enumerated() {
      if let attachment = body.attachment { try attach(index, attachment) }
    }
    for link in links { try connect(link) }
    reduced = clock.reducedMotion && policy == .pause
  }

  private static func within(_ value: Double, _ low: Double, _ high: Double) -> Bool {
    value.isFinite && value >= low && value <= high
  }
  private static func validate(
    _ length: Double, _ stiffness: Double, _ damping: Double, _ line: JoltPhysicsLine?
  ) throws {
    guard within(length, 0, 10_000), within(stiffness, 1, 1000), within(damping, 0, 120),
      within(line?.width ?? 1, 0.1, 20)
    else { throw JoltError.invalidMotion }
  }
  private func index(_ id: String) throws -> Int {
    guard !disposed else { throw JoltError.disposed }
    guard let index = indices[id] else { throw JoltError.invalidMotion }
    return index
  }

  /// Back to the initial arrangement, scaled to the current board.
  public func reset() {
    guard !disposed else { return }
    releasePointers()
    let sx = kernel.width / design.width, sy = kernel.height / design.height
    for (index, body) in bodies.enumerated() {
      kernel.place(
        index, x: body.x * sx, y: body.y * sy, vx: body.velocity.dx, vy: body.velocity.dy)
    }
    kernel.separate()
    changed()
  }
  /// Mass × points per second. Ignored while the world does not run or the body is held.
  public func impulse(_ id: String, _ impulse: CGVector) throws {
    let index = try index(id)
    guard Self.within(impulse.dx, -120_000, 120_000), Self.within(impulse.dy, -120_000, 120_000)
    else { throw JoltError.invalidMotion }
    guard !blocked, !kernel[index].held else { return }
    kernel.impulse(index, x: impulse.dx, y: impulse.dy)
    changed()
  }
  /// Replaces or removes the body's anchor spring and keeps its velocity.
  public func attach(_ id: String, _ attachment: JoltPhysicsAttachment?) throws {
    let index = try index(id)
    if let attachment {
      try attach(index, attachment)
    } else {
      attachments[index] = nil
      kernel.detach(index)
    }
    changed()
  }
  private func attach(_ index: Int, _ attachment: JoltPhysicsAttachment) throws {
    try Self.validate(
      attachment.length, attachment.stiffness, attachment.damping, attachment.line)
    guard bodies[index].snap == nil, Self.within(attachment.anchor.x, 0, kernel.width),
      Self.within(attachment.anchor.y, 0, kernel.height)
    else { throw JoltError.invalidMotion }
    kernel.attach(
      index, x: attachment.anchor.x, y: attachment.anchor.y, length: attachment.length,
      stiffness: attachment.stiffness, damping: attachment.damping)
    attachments[index] = attachment
  }
  /// Adds a spring between two bodies, or replaces the one with the same id.
  public func link(_ link: JoltPhysicsLink) throws {
    guard !disposed else { throw JoltError.disposed }
    try connect(link)
    changed()
  }
  private func connect(_ link: JoltPhysicsLink) throws {
    try Self.validate(link.length, link.stiffness, link.damping, link.line)
    let a = try index(link.from), b = try index(link.to)
    let others = links.filter { $0.key != link.id }.values
    let used = Set(others.map(\.slot))
    guard !link.id.isEmpty, a != b, bodies[a].snap == nil, bodies[b].snap == nil,
      [link.from, link.to].allSatisfy({ end in
        others.filter { $0.link.from == end || $0.link.to == end }.count < 4
      }),
      let slot = links[link.id]?.slot
        ?? (0..<JoltCircleWorld.springLimit).first(where: { !used.contains($0) })
    else { throw JoltError.invalidMotion }
    kernel.spring(
      slot, from: a, to: b, length: link.length, stiffness: link.stiffness, damping: link.damping)
    links[link.id] = (slot, link)
  }
  public func unlink(_ id: String) {
    guard !disposed, let link = links.removeValue(forKey: id) else { return }
    kernel.removeSpring(link.slot)
    changed()
  }
  /// Sends a body to one of its snap points.
  public func snap(_ id: String, to point: Int) throws {
    let index = try index(id)
    guard bodies[index].snap?.points.indices.contains(point) == true else {
      throw JoltError.invalidMotion
    }
    kernel.snap(index, to: point)
    changed()
  }
  public func snapshot() -> JoltPhysicsSnapshot {
    .init(
      status: status, size: .init(width: kernel.width, height: kernel.height),
      bodies: bodies.enumerated().map { index, body in
        let state = kernel[index]
        return .init(
          id: body.id, center: .init(x: state.x, y: state.y),
          velocity: .init(dx: state.vx, dy: state.vy), radius: body.radius, held: state.held,
          snapIndex: state.snapIndex)
      }, frames: frames, steps: kernel.steps, contacts: kernel.contacts,
      droppedMilliseconds: dropped)
  }

  /// Ends every contact without a throw; a snapped body returns to its point.
  public func cancel() {
    guard !disposed else { return }
    releasePointers()
    changed()
  }
  public func pause() {
    guard !disposed, !paused else { return }
    paused = true
    cancel()
  }
  public func play() {
    guard !disposed, paused else { return }
    paused = false
    changed()
  }
  public func suspend() {
    guard !disposed, !suspended else { return }
    suspended = true
    cancel()
  }
  public func resume() {
    guard !disposed, suspended else { return }
    suspended = false
    changed()
  }
  public func dispose() {
    guard !disposed else { return }
    releasePointers()
    subscription?.cancel()
    subscription = nil
    status = .disposed
  }

  private var blocked: Bool { disposed || paused || suspended || invalid || reduced }

  func setReducedMotion(_ value: Bool) {
    let next = policy == .pause && (value || clock.reducedMotion)
    guard !disposed, next != reduced else { return }
    reduced = next
    if reduced { releasePointers() }
    changed()
  }
  func layout(_ size: CGSize) {
    guard !disposed, size.width > 0, size.height > 0 else { return }
    let width = Double(size.width), height = Double(size.height)
    invalid = !kernel.fits(width: width, height: height) || width > 10_000 || height > 10_000
    if invalid {
      releasePointers()
    } else if width != kernel.width || height != kernel.height {
      releasePointers()
      kernel.resize(width: width, height: height)
      if !laidOut { reset() }
    }
    if !invalid { laidOut = true }
    changed()
  }

  /// Contacts are in the board's points. A body keeps its distance to the finger.
  func pointerChanged(_ index: Int, location: CGPoint, start: CGPoint, time: TimeInterval) {
    guard !blocked, location.x.isFinite, location.y.isFinite else { return }
    var pointer: Pointer
    if let current = pointers[index] {
      pointer = current
      if current.location != location { pointer.moved = time }
    } else {
      let body = kernel[index]
      pointer = .init(
        offset: .init(width: body.x - start.x, height: body.y - start.y), location: start,
        moved: time)
    }
    pointer.location = location
    pointers[index] = pointer
    kernel.drag(
      index, x: location.x + pointer.offset.width, y: location.y + pointer.offset.height)
    changed()
  }
  func pointerEnded(_ index: Int, velocity: CGSize, time: TimeInterval, cancelled: Bool = false) {
    guard let pointer = pointers.removeValue(forKey: index), !disposed else { return }
    let still = joltRested(since: pointer.moved, at: time)
    if cancelled || blocked || !velocity.width.isFinite || !velocity.height.isFinite {
      kernel.cancel(index)
    } else {
      kernel.release(index, vx: still ? 0 : velocity.width, vy: still ? 0 : velocity.height)
    }
    changed()
  }
  private func releasePointers() {
    for index in pointers.keys { kernel.cancel(index) }
    pointers.removeAll()
  }

  private func changed() {
    guard !disposed else { return }
    publish()
    if blocked || kernel.sleeping {
      subscription?.cancel()
      subscription = nil
    } else if subscription == nil {
      last = clock.now
      accumulator = 0
      subscription = clock.subscribe { [weak self] time in self?.frame(time) }
    }
    let next: JoltPhysicsStatus =
      invalid ? .invalidBounds : blocked ? .paused : kernel.sleeping ? .sleeping : .running
    if status != next { status = next }
  }
  private func frame(_ time: Double) {
    guard !blocked else { return }
    if policy == .pause && clock.reducedMotion { return setReducedMotion(true) }
    frames += 1
    let elapsed = max(0, time - last) / 1000
    last = time
    let accepted = min(0.1, elapsed)
    dropped += (elapsed - accepted) * 1000
    accumulator += accepted
    let steps = min(24, Int((accumulator + 1e-12) / JoltCircleWorld.step))
    accumulator -= Double(steps) * JoltCircleWorld.step
    kernel.advance(steps)
    if kernel.sleeping { changed() } else { publish() }
  }
  private func publish() {
    for (index, presentation) in presentations.enumerated() {
      let body = kernel[index]
      let center = CGPoint(x: body.x, y: body.y)
      if presentation.center != center { presentation.center = center }
    }
    if drawsLines { guides.frame &+= 1 }
  }

  var drawsLines: Bool {
    attachments.values.contains { $0.line != nil } || links.values.contains { $0.link.line != nil }
      || bodies.contains {
        if case .spring(_, _, _, let line) = $0.drag { return line != nil }
        return false
      }
  }
  func lines() -> [(from: CGPoint, to: CGPoint, line: JoltPhysicsLine)] {
    var result: [(from: CGPoint, to: CGPoint, line: JoltPhysicsLine)] = []
    for (index, attachment) in attachments {
      guard let line = attachment.line, let anchor = kernel.anchor(index) else { continue }
      result.append((.init(x: anchor.x, y: anchor.y), presentations[index].center, line))
    }
    for (_, link) in links.values {
      guard let line = link.line, let a = indices[link.from], let b = indices[link.to] else {
        continue
      }
      result.append((presentations[a].center, presentations[b].center, line))
    }
    for (index, body) in bodies.enumerated() {
      guard case .spring(_, _, _, let line?) = body.drag else { continue }
      let state = kernel[index]
      if state.held {
        result.append(
          (.init(x: state.pointerX, y: state.pointerY), presentations[index].center, line))
      }
    }
    return result
  }
}

private struct PhysicsGuides: View {
  let world: JoltPhysicsWorld
  @ObservedObject var guides: JoltPhysicsWorld.Guides
  var body: some View {
    Canvas { context, _ in
      for guide in world.lines() {
        var path = Path()
        path.move(to: guide.from)
        path.addLine(to: guide.to)
        context.stroke(
          path, with: .color(guide.line.color),
          style: .init(lineWidth: guide.line.width, lineCap: .round))
      }
    }.allowsHitTesting(false).accessibilityHidden(true)
  }
}
private struct PhysicsBodyModifier: ViewModifier {
  let world: JoltPhysicsWorld
  let index: Int
  let space: UUID
  @ObservedObject var presentation: JoltPhysicsWorld.Presentation
  @Environment(\.isEnabled) private var enabled
  @GestureState private var held = false
  func body(content: Content) -> some View {
    let radius = world.bodies[index].radius
    content.frame(width: radius * 2, height: radius * 2).contentShape(Circle())
      .gesture(
        DragGesture(minimumDistance: 0, coordinateSpace: .named(space))
          .updating($held) { _, state, _ in state = true }
          .onChanged { event in
            guard enabled else { return }
            world.pointerChanged(
              index, location: event.location, start: event.startLocation,
              time: event.time.timeIntervalSinceReferenceDate)
          }
          .onEnded { event in
            world.pointerEnded(
              index, velocity: event.velocity, time: event.time.timeIntervalSinceReferenceDate)
          }
      )
      .onChange(of: held) { _, held in
        if !held { world.pointerEnded(index, velocity: .zero, time: 0, cancelled: true) }
      }
      .offset(x: presentation.center.x - radius, y: presentation.center.y - radius)
      .transaction(value: presentation.center) { $0.animation = nil }
  }
}

/// Shows a physics world in the space it is given. `content` draws the body with that id inside a
/// square of twice its radius; it is built once, not once per frame.
public struct JoltPhysicsBoard<Content: View>: View {
  @ObservedObject private var world: JoltPhysicsWorld
  private let content: (String) -> Content
  @State private var space = UUID()
  @JoltSceneActivity private var sceneActive
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  @Environment(\.layoutDirection) private var direction
  @State private var visible = false

  public init(_ world: JoltPhysicsWorld, @ViewBuilder content: @escaping (String) -> Content) {
    self.world = world
    self.content = content
  }
  private func synchronize() {
    if visible && sceneActive { world.resume() } else { world.suspend() }
  }
  public var body: some View {
    GeometryReader { geometry in
      ZStack(alignment: .topLeading) {
        if world.drawsLines { PhysicsGuides(world: world, guides: world.guides) }
        ForEach(Array(world.bodies.enumerated()), id: \.element.id) { index, body in
          content(body.id).environment(\.layoutDirection, direction)
            .modifier(
              PhysicsBodyModifier(
                world: world, index: index, space: space,
                presentation: world.presentations[index]))
        }
      }
      .frame(width: geometry.size.width, height: geometry.size.height, alignment: .topLeading)
      .coordinateSpace(name: space)
      // Positions are physical points: x grows to the right in every language.
      .environment(\.layoutDirection, .leftToRight)
      .onChange(of: geometry.size, initial: true) { _, size in world.layout(size) }
    }
    .onAppear {
      visible = true
      synchronize()
    }
    .onDisappear {
      visible = false
      synchronize()
    }
    .onChange(of: sceneActive) { _, _ in synchronize() }
    .onChange(of: reduced, initial: true) { _, value in world.setReducedMotion(value) }
    .modifier(JoltActivityProvider($sceneActive))
  }
}
