import SwiftUI
import XCTest

@testable import JoltSwiftUI

@MainActor final class DynamicMotionTests: XCTestCase {
  private func run(_ clock: JoltClock, _ milliseconds: Double, frame: Double = 10) throws {
    var left = milliseconds
    while left > 0 {
      try clock.advance(by: min(frame, left))
      left -= frame
    }
  }

  func testClockAsksForTheDisplayRateAndAcceptsALimit() throws {
    XCTAssertEqual(
      JoltFrameRate.maximum.range(maximum: 120), .init(minimum: 80, maximum: 120, preferred: 120))
    XCTAssertEqual(
      JoltFrameRate.maximum.range(maximum: 60), .init(minimum: 60, maximum: 60, preferred: 60))
    XCTAssertEqual(
      JoltFrameRate.upTo(30).range(maximum: 120), .init(minimum: 15, maximum: 30, preferred: 30))
    XCTAssertEqual(
      JoltFrameRate.upTo(120).range(maximum: 60), .init(minimum: 30, maximum: 60, preferred: 60))
    let clock = JoltClock()
    XCTAssertThrowsError(try clock.setFrameRate(.upTo(5)))
    XCTAssertThrowsError(try clock.setFrameRate(.upTo(.nan)))
    XCTAssertEqual(clock.frameRate, .maximum)
    try clock.setFrameRate(.upTo(30))
    XCTAssertEqual(clock.frameRate, .upTo(30))
    XCTAssertTrue(clock.frameRateRanges.isEmpty, "an idle clock has no display link")
  }

  func testDelayHoldsTheValueAndRunsOncePerRepetition() throws {
    let clock = JoltClock.testClock()
    let value = try JoltMotionValue(0, clock: clock)
    let timing = try JoltTransition.tween(milliseconds: 100, ease: .linear).delay(50)
    try value.animate(to: 100, transition: timing)
    try clock.advance(by: 40)
    XCTAssertEqual(value.value, 0)
    try clock.advance(by: 60)
    XCTAssertEqual(value.value, 50, accuracy: 0.01)
    try clock.advance(by: 50)
    XCTAssertEqual(value.value, 100)
    XCTAssertEqual(clock.activeCount, 0)
    try value.set(0)
    try value.animate(to: 100, transition: timing, repetition: .loop)
    try clock.advance(by: 100)
    XCTAssertEqual(value.value, 50, accuracy: 0.01)
    try clock.advance(by: 100)
    XCTAssertEqual(value.value, 50, accuracy: 0.01, "later passes do not wait again")
    value.dispose()
  }

  func testGravityLandsAndHandsItsVelocityOver() throws {
    let clock = JoltClock.testClock()
    let value = try JoltMotionValue(0, clock: clock)
    try value.animate(to: 200, transition: .gravity())
    try clock.advance(by: 200)
    XCTAssertEqual(value.value, 36, accuracy: 0.01)
    XCTAssertEqual(value.velocity, 360, accuracy: 0.01)
    try value.animate(to: 0, transition: .spring(.smooth))
    try clock.advance(by: 1)
    XCTAssertGreaterThan(value.value, 36, "the new spring starts with the fall's velocity")
    try run(clock, 3000)
    XCTAssertEqual(value.value, 0)
    try value.animate(to: 200, transition: .gravity())
    var highest = 0.0
    for _ in 0..<400 {
      try clock.advance(by: 10)
      highest = max(highest, value.value)
    }
    XCTAssertLessThanOrEqual(highest, 200, "it bounces on the target and never passes it")
    XCTAssertEqual(value.value, 200)
    XCTAssertEqual(clock.activeCount, 0)
  }

  private func track(
    _ clock: JoltClock, snaps: [Double] = [0, 100, 200, 300], release: JoltDragRelease = .snap,
    axis: JoltDragAxis = .x, rubberband: Bool = false
  ) throws -> JoltDragModel {
    try JoltDragModel(
      bounds: .init(x: 0...300, y: 0...0), snaps: snaps.map { .init(x: $0, y: 0) },
      release: release, axis: axis, rubberband: rubberband, clock: clock)
  }
  func testAFlickReachesTheStopItsVelocityProjects() throws {
    for (velocity, stop) in [(0.0, 0.0), (150, 100), (400, 200), (900, 300), (-600, 0)] {
      let clock = JoltClock.testClock()
      let model = try track(clock)
      model.begin()
      model.update(translation: .init(width: 40, height: 25))
      XCTAssertEqual(model.position, .init(x: 40, y: 0), "the locked axis does not move")
      model.end(velocity: .init(width: velocity, height: 900))
      if velocity > 0 {
        try clock.advance(by: 10)
        XCTAssertGreaterThan(model.position.x, 40, "\(velocity)")
      }
      try run(clock, 3000)
      XCTAssertEqual(model.position, .init(x: stop, y: 0), "\(velocity)")
      XCTAssertEqual(clock.activeCount, 0)
      model.dispose()
    }
  }
  func testARestBeforeTheLiftThrowsNothing() throws {
    for (rest, stop) in [(0.6, 100.0), (0.02, 200)] {
      let clock = JoltClock.testClock()
      let model = try track(clock)
      model.begin()
      model.update(translation: .init(width: 100, height: 0), time: 1)
      model.update(translation: .init(width: 100, height: 4), time: 1 + rest)
      model.end(
        cancelled: false, reducedMotion: false, velocity: .init(width: 150, height: 0),
        time: 1 + rest)
      try run(clock, 3000)
      XCTAssertEqual(model.position.x, stop)
    }
  }
  func testAnElasticEdgeResistsResumesAndReturns() throws {
    let clock = JoltClock.testClock()
    let model = try track(clock, snaps: [], rubberband: true)
    model.length = .init(width: 100, height: 100)
    model.begin()
    model.update(translation: .init(width: -80, height: 0))
    let stretched = model.position.x
    XCTAssertLessThan(stretched, -5)
    XCTAssertGreaterThan(stretched, -80)
    model.end()
    try clock.advance(by: 40)
    let caught = model.position.x
    XCTAssertGreaterThan(caught, stretched)
    XCTAssertLessThan(caught, 0)
    model.begin()
    model.update(translation: .zero)
    XCTAssertEqual(model.position.x, caught, accuracy: 1e-6, "a new contact holds the edge")
    model.end(cancelled: true)
    try run(clock, 3000)
    XCTAssertEqual(model.position.x, 0)
    let hard = try track(clock, snaps: [])
    hard.begin()
    hard.update(translation: .init(width: -80, height: 0))
    XCTAssertEqual(hard.position.x, 0)
    hard.end(velocity: .init(width: -900, height: 0))
    try run(clock, 100)
    XCTAssertEqual(hard.position.x, 0)
    XCTAssertEqual(clock.activeCount, 0)
  }
  func testInertiaCoastsBetweenBoundsAndCanLandOnStops() throws {
    let clock = JoltClock.testClock()
    let free = try track(clock, snaps: [], release: .inertia(friction: 0.99))
    free.begin()
    free.update(translation: .init(width: 50, height: 0))
    free.end(velocity: .init(width: 500, height: 0))
    try run(clock, 3000)
    XCTAssertEqual(
      free.position.x, JoltDragPhysicsProbe.landing(50, 500, 0.99), accuracy: 0.6)
    let stops = try track(clock, release: .inertia(friction: 0.99))
    stops.begin()
    stops.update(translation: .init(width: 50, height: 0))
    stops.end(velocity: .init(width: 1200, height: 0))
    try run(clock, 3000)
    XCTAssertEqual(stops.position.x, 200)
    XCTAssertThrowsError(try track(clock, release: .inertia(friction: 1)))
  }
  func testReducedMotionPlacesTheReleaseAtOnce() throws {
    let clock = JoltClock.testClock()
    let model = try track(clock)
    model.begin()
    model.update(translation: .init(width: 40, height: 0))
    model.end(reducedMotion: true, velocity: .init(width: 900, height: 0))
    XCTAssertEqual(model.position.x, 300)
    XCTAssertEqual(clock.activeCount, 0)
  }

  func testAttentionPlaysOnceReturnsToRestAndReleasesTheClock() throws {
    let clock = JoltClock.testClock()
    let player = JoltAttentionPlayer(clock: clock)
    var results: [Bool] = []
    try player.play(.shake, delay: 100) { results.append($0) }
    try clock.advance(by: 90)
    XCTAssertEqual(player.pose, .identity)
    try clock.advance(by: 100)
    XCTAssertNotEqual(player.pose.x, 0)
    player.suspend()
    let held = player.pose
    XCTAssertEqual(clock.activeCount, 0)
    try clock.advance(by: 5000)
    player.resume()
    try clock.advance(by: 0)
    XCTAssertEqual(player.pose.x, held.x, accuracy: 1e-9)
    try player.play(.pulse) { results.append($0) }
    XCTAssertEqual(results, [false], "a new preset replaces the running one")
    try run(clock, 5000)
    XCTAssertEqual(results, [false, true])
    XCTAssertEqual(player.pose, .identity)
    XCTAssertEqual(player.state, .completed)
    XCTAssertEqual(clock.activeCount, 0)
  }
  func testARepeatingAttentionEndsItsPassAndReducedMotionSkipsMovement() throws {
    let clock = JoltClock.testClock()
    let player = JoltAttentionPlayer(clock: clock)
    try player.play(.pulse, milliseconds: 200, repetition: .loop)
    try clock.advance(by: 1050)
    XCTAssertEqual(player.state, .running)
    player.finish()
    try clock.advance(by: 50)
    XCTAssertEqual(player.state, .running)
    XCTAssertNotEqual(player.pose, .identity)
    try clock.advance(by: 100)
    XCTAssertEqual(player.state, .completed)
    XCTAssertEqual(clock.activeCount, 0)
    var completed = 0
    try player.play(.tada, reducedMotion: true) { if $0 { completed += 1 } }
    XCTAssertEqual(completed, 1)
    XCTAssertEqual(clock.activeCount, 0)
    clock.testingReducedMotion = true
    try player.play(.flash)
    try clock.advance(by: 100)
    XCTAssertLessThan(player.pose.opacity, 1, "flash does not move the view")
    XCTAssertThrowsError(try player.play(.pulse, delay: -1))
    player.dispose()
    XCTAssertEqual(player.state, .disposed)
    XCTAssertEqual(clock.activeCount, 0)
    XCTAssertThrowsError(try player.play(.pulse))
  }

  func testReorderPreviewsHorizontalItemsAndGridCells() throws {
    let clock = JoltClock.testClock()
    let row = try JoltReorderModel(
      ["a", "b", "c", "d"], rowHeight: 80, spacing: 10, layout: .horizontal, clock: clock)
    let content = CGSize(width: 350, height: 60)
    XCTAssertEqual(row.frame(at: 2, content: content), .init(x: 180, y: 0, width: 80, height: 60))
    row.begin("a")
    row.hover(.init(x: 219, y: 900), width: 350)
    XCTAssertEqual(row.preview, ["b", "a", "c", "d"], "an item yields once its center is passed")
    row.hover(.init(x: 221, y: 900), width: 350)
    XCTAssertEqual(row.preview, ["b", "c", "a", "d"])
    XCTAssertEqual(row.end()?.beforeKey, "d")

    let grid = try JoltReorderModel(
      (0..<8).map(String.init), rowHeight: 80, spacing: 10, layout: .grid(columns: 3), clock: clock)
    let board = CGSize(width: 320, height: 260)
    XCTAssertEqual(grid.frame(at: 4, content: board), .init(x: 110, y: 90, width: 100, height: 80))
    grid.begin("0")
    grid.hover(.init(x: 165, y: 135), width: 320)
    XCTAssertEqual(grid.preview, ["1", "2", "3", "4", "0", "5", "6", "7"])
    grid.hover(.init(x: 170, y: 260), width: 320)
    XCTAssertEqual(grid.preview.last, "0")
    grid.cancel()
    XCTAssertEqual(grid.keys, (0..<8).map(String.init))
    grid.begin("7")
    XCTAssertNil(grid.end(), "no move without a new place")
    // Rows are 90 points apart; the viewport shows 200 of the 260 points.
    XCTAssertEqual(grid.clipped(past: 0, length: 200, toward: 1, width: 320), 6)
    XCTAssertNil(grid.clipped(past: 60, length: 200, toward: 1, width: 320), "the end is visible")
    XCTAssertEqual(grid.clipped(past: 60, length: 200, toward: -1, width: 320), 0)
    XCTAssertNil(grid.clipped(past: 0, length: 200, toward: -1, width: 320))
    XCTAssertEqual(row.clipped(past: 0, length: 200, toward: 1, width: 350), 2)
    XCTAssertEqual(row.clipped(past: 150, length: 200, toward: -1, width: 350), 1)
    XCTAssertNil(row.clipped(past: 150, length: 200, toward: 1, width: 350))
    XCTAssertThrowsError(try JoltReorderModel(["a"], layout: .grid(columns: 0), clock: clock))
    XCTAssertThrowsError(
      try JoltReorderModel(["a"], measuresRows: true, layout: .grid(columns: 2), clock: clock))
  }
}
private enum JoltDragPhysicsProbe {
  static func landing(_ from: Double, _ velocity: Double, _ friction: Double) -> Double {
    from + velocity / 1000 / -log(friction)
  }
}
