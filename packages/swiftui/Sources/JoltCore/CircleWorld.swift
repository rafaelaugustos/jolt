import JoltCircleKernel

/// The fixed 240 Hz circle kernel of the NativeScript iOS plugin (`JoltCircleMath.h`). It has no
/// clock and validates nothing: the caller checks its input and steps it.
public final class JoltCircleWorld {
  public static let step = 1.0 / 240
  public static let bodyLimit = 16
  public static let snapLimit = 8
  public static let springLimit = 32
  public static let speedLimit = 1200.0
  public struct Body: Equatable, Sendable {
    public let x: Double, y: Double, vx: Double, vy: Double
    public let pointerX: Double, pointerY: Double
    public let held: Bool
    public let snapIndex: Int?
  }
  private let handle: OpaquePointer
  public let count: Int
  public private(set) var width: Double
  public private(set) var height: Double

  public init(count: Int, width: Double, height: Double) throws {
    guard let created = JoltCircleKernelCreate(Int32(clamping: count), width, height) else {
      throw JoltError.invalidMotion
    }
    handle = created
    self.count = count
    self.width = width
    self.height = height
  }
  deinit { JoltCircleKernelFree(handle) }

  public func configure(gravityX: Double, gravityY: Double, restitution: Double, damping: Double) {
    JoltCircleKernelConfigure(handle, gravityX, gravityY, restitution, damping)
  }
  public func shape(_ body: Int, radius: Double, mass: Double) {
    JoltCircleKernelShape(handle, Int32(body), radius, mass)
  }
  public func place(_ body: Int, x: Double, y: Double, vx: Double, vy: Double) {
    JoltCircleKernelPlace(handle, Int32(body), x, y, vx, vy)
  }
  public func springDrag(_ body: Int, length: Double, stiffness: Double, damping: Double) {
    JoltCircleKernelSpringDrag(handle, Int32(body), length, stiffness, damping)
  }
  public func snapPoints(
    _ body: Int, _ points: [(x: Double, y: Double)], stiffness: Double, damping: Double,
    projection: Double
  ) {
    JoltCircleKernelSnapPoints(
      handle, Int32(body), points.flatMap { [$0.x, $0.y] }, Int32(points.count), stiffness, damping,
      projection)
  }
  public func attach(
    _ body: Int, x: Double, y: Double, length: Double, stiffness: Double, damping: Double
  ) {
    JoltCircleKernelAttach(handle, Int32(body), true, x, y, length, stiffness, damping)
  }
  public func detach(_ body: Int) {
    JoltCircleKernelAttach(handle, Int32(body), false, 0, 0, 0, 180, 24)
  }
  public func anchor(_ body: Int) -> (x: Double, y: Double)? {
    var x = 0.0
    var y = 0.0
    return JoltCircleKernelAnchor(handle, Int32(body), &x, &y) ? (x, y) : nil
  }
  public func spring(
    _ slot: Int, from a: Int, to b: Int, length: Double, stiffness: Double, damping: Double
  ) {
    JoltCircleKernelSpring(handle, Int32(slot), true, Int32(a), Int32(b), length, stiffness, damping)
  }
  public func removeSpring(_ slot: Int) {
    JoltCircleKernelSpring(handle, Int32(slot), false, 0, 0, 0, 180, 24)
  }

  public func fits(width: Double, height: Double) -> Bool {
    JoltCircleKernelFits(handle, width, height)
  }
  public func resize(width: Double, height: Double) {
    JoltCircleKernelResize(handle, width, height)
    self.width = width
    self.height = height
  }
  public func separate() { JoltCircleKernelSeparate(handle) }
  public func wake() { JoltCircleKernelWake(handle) }
  public func advance(_ steps: Int) { JoltCircleKernelStep(handle, Int32(clamping: steps)) }

  public func drag(_ body: Int, x: Double, y: Double) {
    JoltCircleKernelDrag(handle, Int32(body), x, y)
  }
  public func release(_ body: Int, vx: Double, vy: Double) {
    JoltCircleKernelRelease(handle, Int32(body), vx, vy)
  }
  public func cancel(_ body: Int) { JoltCircleKernelCancel(handle, Int32(body)) }
  public func snap(_ body: Int, to index: Int) {
    JoltCircleKernelSnapTo(handle, Int32(body), Int32(clamping: index))
  }
  public func impulse(_ body: Int, x: Double, y: Double) {
    JoltCircleKernelImpulse(handle, Int32(body), x, y)
  }

  public subscript(_ body: Int) -> Body {
    let sample = JoltCircleKernelSample(handle, Int32(body))
    return Body(
      x: sample.x, y: sample.y, vx: sample.vx, vy: sample.vy, pointerX: sample.pointerX,
      pointerY: sample.pointerY, held: sample.held, snapIndex: sample.snap < 0 ? nil : Int(sample.snap))
  }
  public var sleeping: Bool { JoltCircleKernelSleeping(handle) }
  public var steps: Int { Int(JoltCircleKernelSteps(handle)) }
  public var contacts: Int { Int(JoltCircleKernelContacts(handle)) }
}
