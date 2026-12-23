import SwiftUI
import XCTest

@testable import JoltSwiftUI

@MainActor final class PhysicsTests: XCTestCase {
  private let size = CGSize(width: 300, height: 400)
  private func world(
    _ clock: JoltClock, bodies: [JoltPhysicsBody]? = nil, links: [JoltPhysicsLink] = [],
    reducedMotion: JoltPhysicsReducedMotion = .pause
  ) throws -> JoltPhysicsWorld {
    try JoltPhysicsWorld(
      size: size,
      bodies: bodies ?? [
        .init("a", radius: 30, x: 80, y: 60), .init("b", radius: 40, x: 200, y: 100, mass: 2),
      ], links: links, reducedMotion: reducedMotion, clock: clock)
  }
  private func run(_ clock: JoltClock, frames: Int) throws {
    for _ in 0..<frames { try clock.advance(by: 1000.0 / 60) }
  }

  func testBodiesFallSleepAndWakeWithoutAnIdleClock() throws {
    let clock = JoltClock.testClock()
    let world = try world(clock)
    XCTAssertEqual(clock.activeCount, 0, "a world without a board does not run")
    world.layout(size)
    XCTAssertEqual(world.status, .running)
    try run(clock, frames: 1200)
    XCTAssertEqual(world.status, .sleeping)
    XCTAssertEqual(clock.activeCount, 0)
    let rest = world.snapshot()
    XCTAssertEqual(rest.bodies[0].center.y, 370, accuracy: 0.6)
    XCTAssertEqual(rest.bodies[1].center.y, 360, accuracy: 0.6)
    XCTAssertGreaterThan(rest.contacts, 0)
    XCTAssertEqual(world.presentations[0].center, rest.bodies[0].center)
    try world.impulse("a", .init(dx: 0, dy: -600))
    XCTAssertEqual(world.status, .running)
    try run(clock, frames: 6)
    XCTAssertLessThan(world.snapshot().bodies[0].center.y, 340)
    world.dispose()
    XCTAssertEqual(world.status, .disposed)
    XCTAssertEqual(clock.activeCount, 0)
    XCTAssertThrowsError(try world.impulse("a", .zero))
  }

  func testAHeldBodyFollowsTheFingerAndIsThrown() throws {
    let clock = JoltClock.testClock()
    let world = try world(clock)
    world.layout(size)
    world.pointerChanged(0, location: .init(x: 90, y: 60), start: .init(x: 90, y: 60), time: 1)
    world.pointerChanged(0, location: .init(x: 130, y: 200), start: .init(x: 90, y: 60), time: 1.01)
    try run(clock, frames: 3)
    XCTAssertLessThan(world.snapshot().bodies[0].center.y, 125, "it follows at 1200 pt/s at most")
    try run(clock, frames: 9)
    let held = world.snapshot().bodies[0]
    XCTAssertTrue(held.held)
    XCTAssertEqual(held.center.x, 120, accuracy: 0.5, "the body keeps its distance to the finger")
    XCTAssertEqual(held.center.y, 200, accuracy: 0.5)
    try world.impulse("a", .init(dx: 900, dy: 0))
    world.pointerEnded(0, velocity: .init(width: 0, height: -600), time: 1.02)
    try run(clock, frames: 3)
    XCTAssertLessThan(world.snapshot().bodies[0].center.y, 190)

    world.pointerChanged(1, location: .init(x: 200, y: 100), start: .init(x: 200, y: 100), time: 2)
    world.pointerChanged(1, location: .init(x: 200, y: 90), start: .init(x: 200, y: 100), time: 2.01)
    world.pointerEnded(1, velocity: .init(width: 800, height: 0), time: 2.5)
    XCTAssertEqual(world.snapshot().bodies[1].velocity.dx, 0, "a finger that stopped does not throw")
    world.dispose()
  }

  func testSnapPointsCatchAReleaseAndACancelReturns() throws {
    let clock = JoltClock.testClock()
    let points = [CGPoint(x: 50, y: 60), .init(x: 250, y: 60), .init(x: 150, y: 340)]
    let world = try world(
      clock, bodies: [.init("chip", radius: 24, x: 50, y: 60, snap: .init(points))])
    world.layout(size)
    world.pointerChanged(0, location: .init(x: 50, y: 60), start: .init(x: 50, y: 60), time: 1)
    world.pointerChanged(0, location: .init(x: 140, y: 70), start: .init(x: 50, y: 60), time: 1.01)
    try run(clock, frames: 4)
    world.pointerEnded(0, velocity: .init(width: 700, height: 0), time: 1.02)
    try run(clock, frames: 600)
    XCTAssertEqual(world.snapshot().bodies[0].center.x, 250, accuracy: 0.6)
    XCTAssertEqual(world.snapshot().bodies[0].snapIndex, 1)
    XCTAssertEqual(world.status, .sleeping)
    world.pointerChanged(0, location: .init(x: 250, y: 60), start: .init(x: 250, y: 60), time: 3)
    world.pointerChanged(0, location: .init(x: 60, y: 60), start: .init(x: 250, y: 60), time: 3.01)
    try run(clock, frames: 4)
    world.cancel()
    try run(clock, frames: 600)
    XCTAssertEqual(world.snapshot().bodies[0].center.x, 250, accuracy: 0.6)
    try world.snap("chip", to: 2)
    try run(clock, frames: 600)
    XCTAssertEqual(world.snapshot().bodies[0].center.y, 340, accuracy: 0.6)
    XCTAssertThrowsError(try world.snap("chip", to: 3))
    world.dispose()
  }

  func testPauseSuspensionAndReducedMotionStopTheWorld() throws {
    let clock = JoltClock.testClock()
    let world = try world(clock)
    world.layout(size)
    try run(clock, frames: 5)
    let moving = world.snapshot().bodies[0].center
    world.pause()
    world.suspend()
    world.resume()
    XCTAssertEqual(world.status, .paused)
    XCTAssertEqual(clock.activeCount, 0)
    world.pointerChanged(0, location: .zero, start: .zero, time: 1)
    try run(clock, frames: 5)
    XCTAssertEqual(world.snapshot().bodies[0].center, moving)
    world.play()
    try run(clock, frames: 2)
    XCTAssertGreaterThan(world.snapshot().bodies[0].center.y, moving.y)
    world.setReducedMotion(true)
    XCTAssertEqual(world.status, .paused)
    XCTAssertEqual(clock.activeCount, 0)
    world.setReducedMotion(false)
    XCTAssertEqual(world.status, .running)
    clock.testingReducedMotion = true
    try run(clock, frames: 1)
    XCTAssertEqual(world.status, .paused)
    world.dispose()
    let essential = try self.world(clock, reducedMotion: .ignore)
    essential.layout(size)
    try run(clock, frames: 5)
    XCTAssertEqual(essential.status, .running)
    essential.dispose()
  }

  func testTheBoardScalesPositionsAndRejectsASizeThatDoesNotFit() throws {
    let clock = JoltClock.testClock()
    let world = try world(
      clock,
      bodies: [
        .init(
          "a", radius: 30, x: 80, y: 60, velocity: .init(dx: 120, dy: 0),
          attachment: .init(anchor: .init(x: 80, y: 20), length: 40, line: .init())),
        .init("b", radius: 40, x: 200, y: 100),
      ])
    world.layout(.init(width: 600, height: 400))
    XCTAssertEqual(world.presentations[0].center, .init(x: 160, y: 60))
    XCTAssertEqual(world.snapshot().bodies[0].velocity.dx, 120)
    XCTAssertEqual(world.lines().first?.from, .init(x: 160, y: 20))
    world.layout(.init(width: 60, height: 60))
    XCTAssertEqual(world.status, .invalidBounds)
    XCTAssertEqual(clock.activeCount, 0)
    world.layout(size)
    XCTAssertEqual(world.status, .running)
    try run(clock, frames: 200)
    world.reset()
    XCTAssertEqual(world.presentations[0].center, .init(x: 80, y: 60))
    try world.attach("a", nil)
    XCTAssertFalse(world.drawsLines)
    world.dispose()
  }

  func testLinksPullTheirBodiesAndStallsAreNotCaughtUp() throws {
    let clock = JoltClock.testClock()
    let world = try world(clock)
    world.layout(size)
    try world.link(.init("rope", from: "a", to: "b", length: 80, stiffness: 300, line: .init()))
    XCTAssertTrue(world.drawsLines)
    XCTAssertEqual(world.lines().count, 1)
    try run(clock, frames: 1200)
    let bodies = world.snapshot().bodies
    XCTAssertEqual(
      hypot(
        bodies[0].center.x - bodies[1].center.x, bodies[0].center.y - bodies[1].center.y), 80,
      accuracy: 3)
    world.unlink("rope")
    XCTAssertFalse(world.drawsLines)
    world.reset()
    let steps = world.snapshot().steps
    try clock.advance(by: 5000)
    XCTAssertEqual(world.snapshot().steps - steps, 24)
    XCTAssertEqual(world.snapshot().droppedMilliseconds, 4900, accuracy: 0.001)
    world.dispose()
  }

  func testInvalidWorldsAreRejected() throws {
    let clock = JoltClock.testClock()
    let ball = JoltPhysicsBody("a", radius: 30, x: 80, y: 60)
    func rejects(_ bodies: [JoltPhysicsBody], _ links: [JoltPhysicsLink] = [], line: UInt = #line) {
      XCTAssertThrowsError(try world(clock, bodies: bodies, links: links), line: line)
    }
    rejects([])
    rejects([ball, ball])
    rejects([ball, .init("b", radius: 30, x: 100, y: 60)])
    rejects([.init("a", radius: 5, x: 80, y: 60)])
    rejects([.init("a", radius: 30, x: 10, y: 60)])
    rejects([.init("a", radius: 30, x: 80, y: 60, mass: 0)])
    rejects([.init("a", radius: 30, x: 80, y: 60, velocity: .init(dx: 1000, dy: 1000))])
    rejects([.init("a", radius: 30, x: 80, y: 60, attachment: .init(anchor: .init(x: 900, y: 0)))])
    rejects([.init("a", radius: 30, x: 80, y: 60, snap: .init([]))])
    rejects([.init("a", radius: 30, x: 80, y: 60, snap: .init([.init(x: 5, y: 5)]))])
    rejects([.init("a", radius: 30, x: 80, y: 60, drag: .spring(stiffness: 0))])
    rejects([ball], [.init("rope", from: "a", to: "a", length: 20)])
    rejects([ball], [.init("rope", from: "a", to: "missing", length: 20)])
    rejects((0..<17).map { .init("\($0)", radius: 12, x: 20 + Double($0) * 15, y: 60) })
    XCTAssertThrowsError(try JoltPhysicsWorld(size: size, bodies: [ball], restitution: 2))
    XCTAssertThrowsError(try JoltPhysicsWorld(size: .zero, bodies: [ball]))
    XCTAssertEqual(clock.activeCount, 0)
  }
}
