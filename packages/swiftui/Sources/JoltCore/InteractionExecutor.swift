import JoltGraphExecutor

/// Runs a compiled interaction in the C executor the NativeScript iOS plugin runs
/// (`JoltInteractionCore.h`), so SwiftUI steps the same program as every other platform.
/// It does not own a clock: the caller feeds input and steps it once per frame.
public final class JoltInteractionExecutor {
  private let handle: OpaquePointer
  public let inputCount: Int
  public let nodeCount: Int

  public init(packed: [Double]) throws {
    let created = packed.withUnsafeBufferPointer {
      JoltExecutorCreate($0.baseAddress, Int32($0.count))
    }
    guard let created else {
      throw JoltInteractionError.unsupported("The executor cannot read this interaction program.")
    }
    handle = created
    inputCount = Int(JoltExecutorInputCount(created))
    nodeCount = Int(JoltExecutorNodeCount(created))
  }
  deinit { JoltExecutorFree(handle) }

  /// Where the contact is on a pan's view, in its own units from the top-left corner.
  public func locate(_ input: Int, x: Double, y: Double) { JoltExecutorLocate(handle, Int32(input), x, y) }
  public func contact(_ input: Int, down: Bool, cancelled: Bool = false) {
    JoltExecutorContact(handle, Int32(input), down ? 1 : 0, cancelled ? 1 : 0)
  }
  public func begin(_ input: Int) { JoltExecutorBegin(handle, Int32(input)) }
  public func move(_ input: Int, dx: Double, dy: Double, vx: Double, vy: Double) {
    JoltExecutorMove(handle, Int32(input), dx, dy, vx, vy)
  }
  public func end(_ input: Int, vx: Double, vy: Double, cancelled: Bool) {
    JoltExecutorEnd(handle, Int32(input), vx, vy, cancelled ? 1 : 0)
  }
  public func press(_ input: Int, down: Bool) { JoltExecutorPress(handle, Int32(input), down ? 1 : 0) }
  public func pinch(_ input: Int, factor: Double, velocity: Double) {
    JoltExecutorPinch(handle, Int32(input), factor, velocity)
  }
  public func rotate(_ input: Int, degrees: Double, velocity: Double) {
    JoltExecutorRotate(handle, Int32(input), degrees, velocity)
  }
  /// Moves a drag value to `target` within its bounds with its own spring. A `nil` velocity keeps
  /// the current one; `animated` false jumps. Returns false for a node that is not a drag value.
  @discardableResult public func to(
    _ node: Int, target: Double, velocity: Double? = nil, animated: Bool = true
  ) -> Bool {
    JoltExecutorTo(handle, Int32(node), target, velocity ?? .nan, animated ? 1 : 0) != 0
  }
  /// Ends every contact: drags return to the stop nearest where they started, without velocity.
  public func cancel() { JoltExecutorCancel(handle) }
  public func setReduced(_ reduced: Bool) { JoltExecutorSetReduced(handle, reduced ? 1 : 0) }

  /// Steps every value and returns whether anything still moves.
  @discardableResult public func step(_ seconds: Double) -> Bool { JoltExecutorStep(handle, seconds) != 0 }
  public var moving: Bool { JoltExecutorMoving(handle) != 0 }
  public var frames: Int { Int(JoltExecutorFrames(handle)) }
  public func value(_ node: Int) -> Double { JoltExecutorValue(handle, Int32(node)) }
  public func velocity(_ node: Int) -> Double { JoltExecutorVelocity(handle, Int32(node)) }

  /// Events since the last drain, as (event index, value) pairs.
  public func drain() -> [(event: Int, value: Double)] {
    let queued = Int(JoltExecutorQueued(handle))
    guard queued > 0 else { return [] }
    var numbers = [Double](repeating: 0, count: queued)
    let count = numbers.withUnsafeMutableBufferPointer {
      Int(JoltExecutorDrain(handle, $0.baseAddress, Int32(queued)))
    }
    return stride(from: 0, to: count - 1, by: 2).map { (Int(numbers[$0]), numbers[$0 + 1]) }
  }
}
