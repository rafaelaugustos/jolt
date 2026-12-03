import MapKit
import SceneKit
import XCTest

@testable import JoltSwiftUI

final class PortableStudioTests: XCTestCase {
  @MainActor func testArrivalIsDeliveredOnceAndSuppressedOnCancelOrReduction() throws {
    let clock = JoltClock.testClock()
    var events: [JoltHapticStyle] = []
    clock.arrival = { events.append($0) }
    let value = try JoltMotionValue(0, clock: clock)
    let timing = try JoltTransition.tween(milliseconds: 80).haptic(.medium)
    try value.animate(to: 10, transition: timing)
    try clock.advance(by: 40)
    XCTAssertTrue(events.isEmpty)
    try clock.advance(by: 60)
    XCTAssertEqual(events, [.medium])
    try value.animate(to: 0, transition: timing)
    value.cancel()
    try clock.advance(by: 200)
    try value.animate(to: 0, transition: timing, reducedMotion: true)
    XCTAssertEqual(events, [.medium])
    XCTAssertEqual(JoltHaptic.perform(.heavy, reducedMotion: true).status, .disabled)
    let second = try JoltMotionValue(0, clock: clock)
    let group = try JoltPropertyGroup(["a": value, "b": second], clock: clock)
    try group.animate(to: ["a": 10, "b": 20], transition: timing)
    try clock.advance(by: 100)
    XCTAssertEqual(events, [.medium, .medium])
  }
  @MainActor func testRefreshOnlyRunsOnceAfterArmedRelease() async throws {
    var count = 0
    let refresh = try JoltHeaderRefresh(threshold: 40, tint: nil, announcements: nil) { count += 1 }
    refresh.pull(25, released: false)
    XCTAssertEqual(refresh.phase, .pulling)
    refresh.pull(25, released: true)
    XCTAssertEqual(refresh.phase, .idle)
    refresh.pull(48, released: false)
    XCTAssertEqual(refresh.phase, .armed)
    refresh.pull(48, released: true)
    XCTAssertFalse(refresh.start())
    await Task.yield()
    XCTAssertEqual(count, 1)
    refresh.suspend()
    XCTAssertFalse(refresh.start())
    refresh.resume()
    refresh.dispose()
    XCTAssertFalse(refresh.start())
  }
  @MainActor func testMapFlightInterruptsFromPresentedCameraAndSceneStopsWriting() throws {
    let clock = JoltClock.testClock()
    let initial = try JoltMapPose(latitude: 1, longitude: 179, distance: 1200)
    let camera = try JoltMapCamera(initial, clock: clock)
    let end = try JoltMapPose(latitude: 3, longitude: -179, distance: 2000)
    let timing = try JoltTransition.tween(milliseconds: 100, ease: .linear)
    try camera.fly(to: end, transition: timing)
    try clock.advance(by: 50)
    XCTAssertEqual(abs(camera.pose.longitude), 180, accuracy: 0.01)
    camera.presentedCamera(
      .init(
        centerCoordinate: .init(latitude: 2.7, longitude: -179.4), distance: 1650, heading: 0,
        pitch: 0))
    try camera.fly(to: initial, transition: timing)
    XCTAssertEqual(camera.pose.latitude, 2.7, accuracy: 0.001)
    camera.suspend()
    let held = camera.pose
    try clock.advance(by: 200)
    XCTAssertEqual(camera.pose, held)
    camera.dispose()
    XCTAssertEqual(clock.activeCount, 0)
    let yaw = try JoltMotionValue(0, clock: clock)
    let node = SCNNode()
    let binding = try JoltSceneBinding(node: node, values: [.yaw: yaw])
    try yaw.set(0.7)
    XCTAssertEqual(node.simdEulerAngles.y, 0.7, accuracy: 0.001)
    binding.suspend()
    try yaw.set(0.1)
    XCTAssertEqual(node.simdEulerAngles.y, 0.7, accuracy: 0.001)
    binding.resume()
    XCTAssertEqual(node.simdEulerAngles.y, 0.1, accuracy: 0.001)
    binding.dispose()
    try yaw.set(0.5)
    XCTAssertEqual(node.simdEulerAngles.y, 0.1, accuracy: 0.001)
  }
  @MainActor func testLazyThousandKeyCommitAndOffscreenActions() throws {
    let keys = (0..<1000).map(String.init)
    var moves: [JoltReorderMove] = []
    let list = try JoltReorderModel(keys, measuresRows: true, clock: .testClock()) {
      moves.append($0)
    }
    try list.updateMeasurements(["25": 118, "400": 96])
    list.begin("0", pointerY: 20)
    list.move(viewportY: 490, scrollOffset: 80_000, viewportHeight: 500)
    XCTAssertEqual(list.end()?.toIndex, 999)
    XCTAssertNil(list.end())
    XCTAssertEqual(moves.count, 1)
    XCTAssertEqual(list.move("400", to: 4)?.key, "400")
    XCTAssertEqual(list.height(for: "400"), 96)
  }
  @MainActor func testShortDragRollsBackAndMissingSourceCallsFallback() async throws {
    var fallbackCount = 0
    let route = JoltNavigation<Int>(restoreSource: { _ in false }, fallback: { fallbackCount += 1 })
    route.present(3)
    route.drag(distance: 10, extent: 100)
    route.release(reducedMotion: true)
    XCTAssertEqual(route.selection, 3)
    XCTAssertEqual(route.progress, 0)
    route.drag(distance: 50, extent: 100)
    route.release(reducedMotion: true)
    for _ in 0..<20 where route.selection != nil || fallbackCount == 0 {
      try await Task.sleep(nanoseconds: 10_000_000)
    }
    XCTAssertNil(route.selection)
    XCTAssertEqual(fallbackCount, 1)
    route.dispose()
  }
  #if os(iOS)
    func testKeyboardDoesNotDoubleCountInsetsAndPreservesHideTiming() {
      let window = CGRect(x: 0, y: 0, width: 400, height: 800)
      let keyboard = CGRect(x: 0, y: 500, width: 400, height: 300)
      let measure: (CGRect, CGRect) -> JoltKeyboardState = { key, host in
        .measure(keyboard: key, window: window, host: host, curve: 7, duration: 0.25)
      }
      XCTAssertEqual(measure(keyboard, window).overlap, 300)
      XCTAssertEqual(measure(keyboard, .init(x: 0, y: 0, width: 400, height: 500)).overlap, 0)
      XCTAssertEqual(measure(.init(x: 70, y: 600, width: 220, height: 200), window).overlap, 0)
      XCTAssertEqual(measure(.null, window).duration, 0.25)
    }
  #endif
}
