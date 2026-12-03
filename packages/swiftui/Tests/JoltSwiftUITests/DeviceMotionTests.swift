import XCTest
@testable import JoltSwiftUI

final class DeviceMotionTests: XCTestCase {
  @MainActor func testReplayRespectsScopePauseReductionAndDisposal() throws {
    let scope = JoltScope(), clock = JoltClock.testClock()
    let sensor = try scope.retain(JoltDeviceMotion(source: .replay, clock: clock))
    let sample = try JoltSensorSample(rotation: .init(0.2, 0.6, -0.5), gravity: .init(1, 2, -8))
    let rest = try JoltSensorSample(rotation: .zero, gravity: .zero)
    sensor.start()
    try sensor.replay(sample)
    XCTAssertEqual(sensor.rotation.y.value, 0.6)
    XCTAssertEqual(sensor.gravity.z.value, -8)
    scope.suspend()
    try sensor.replay(rest)
    XCTAssertEqual(sensor.rotation.x.value, 0.2)
    sensor.pause()
    scope.resume()
    XCTAssertEqual(sensor.status, .held)
    sensor.play()
    sensor.setReducedMotion(true)
    try sensor.replay(sample)
    XCTAssertEqual(sensor.gravity.y.value, 0)
    sensor.setReducedMotion(false)
    try sensor.replay(sample)
    XCTAssertEqual(sensor.gravity.x.value, 1)
    scope.dispose()
    XCTAssertThrowsError(try sensor.replay(rest))
    XCTAssertTrue(sensor.rotation.x.disposed)
    XCTAssertEqual(clock.activeCount, 0)
  }
  @MainActor func testUnavailableDeviceAndInvalidSample() throws {
    XCTAssertThrowsError(try JoltSensorSample(rotation: .init(.nan, 0, 0), gravity: .zero))
    #if os(macOS) || targetEnvironment(simulator)
      let sensor = try JoltDeviceMotion(clock: .testClock())
      sensor.start()
      XCTAssertEqual(sensor.status, .unavailable)
      sensor.dispose()
    #endif
  }
}
