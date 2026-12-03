import XCTest

@testable import JoltSwiftUI

final class RepeatTests: XCTestCase {
  @MainActor func testScalarRateIsCapturedAndReverseSettlesToRest() throws {
    let clock = JoltClock.testClock()
    let scope = JoltScope()
    let old = try scope.value(0, clock: clock)
    let new = try scope.value(0, clock: clock)
    let timing = try JoltTransition.tween(milliseconds: 100, ease: .linear)
    try old.animate(to: 100, transition: timing)
    try clock.setTimeScale(0.5)
    try new.animate(to: 100, transition: timing, repetition: .reverse)
    try clock.advance(by: 100)
    XCTAssertEqual(old.value, 100)
    XCTAssertEqual(new.value, 50, accuracy: 0.01)
    scope.suspend()
    XCTAssertEqual(clock.activeCount, 0)
    try clock.advance(by: 5000)
    XCTAssertEqual(new.value, 50, accuracy: 0.01)
    scope.resume()
    try clock.advance(by: 150)
    XCTAssertEqual(new.value, 75, accuracy: 0.01)
    XCTAssertLessThan(new.velocity, 0)
    clock.testingReducedMotion = true
    try clock.advance(by: 1)
    XCTAssertEqual(new.value, 0)
    XCTAssertEqual(clock.activeCount, 0)
    XCTAssertThrowsError(try clock.setTimeScale(0))
    XCTAssertThrowsError(try clock.setTimeScale(.infinity))
  }
  @MainActor func testEndlessKeyframePassResumesAtSamePhaseAndReleasesClock() throws {
    let clock = JoltClock.testClock()
    let v = try JoltMotionValue(0, clock: clock)
    let timeline = try JoltTimeline.keyframes(
      [.init(v, [try .init(4, at: 0), try .init(104, at: 1)])],
      duration: 100, clock: clock, repetition: .reverse)
    try clock.advance(by: 125)
    XCTAssertEqual(v.value, 79, accuracy: 0.01)
    timeline.suspend()
    timeline.resume()
    try clock.advance(by: 25)
    XCTAssertEqual(v.value, 54, accuracy: 0.01)
    clock.testingReducedMotion = true
    try clock.advance(by: 1)
    XCTAssertEqual(v.value, 4)
    XCTAssertEqual(clock.activeCount, 0)
    clock.testingReducedMotion = false
    try v.animate(to: 100, transition: .spring(.smooth), repetition: .loop)
    v.cancel()
    XCTAssertEqual(clock.activeCount, 0)
  }
}
