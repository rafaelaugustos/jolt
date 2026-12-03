import XCTest
import JoltCore
@testable import JoltSwiftUI

final class SheetCauseTests: XCTestCase {
  @MainActor func testChangesReportTheirCause() throws {
    let clock = JoltClock(manual: true)
    clock.testingReducedMotion = false
    var changes: [String] = []
    let sheet = try JoltSheetModel(snaps: [.points(180), .points(480)], clock: clock) {
      point, cause in
      changes.append("\(point.map { "\($0)" } ?? "nil") \(cause.rawValue)")
    }
    try sheet.updateLayout(height: 600, contentHeight: 1200)
    try sheet.open(.points(180)); try clock.advance(by: 3000)
    sheet.expand(.accessibility); try clock.advance(by: 3000)
    XCTAssertTrue(sheet.beginDrag())
    sheet.drag(by: 420)
    sheet.endDrag(velocity: 2000)
    XCTAssertFalse(sheet.isOpen)
    try sheet.open(); try clock.advance(by: 3000)
    sheet.dismiss(.backdrop)
    try sheet.open(); sheet.dismiss(.back)
    try sheet.open(); sheet.collapse(); sheet.dismiss()
    XCTAssertEqual(
      changes.map { $0.split(separator: " ").last.map(String.init) },
      ["program", "accessibility", "drag", "program", "backdrop", "program", "back", "program",
       "program"])
    XCTAssertEqual(changes.filter { $0.hasPrefix("nil") }.count, 4)
    sheet.dispose()
    sheet.dismiss(.backdrop)
    XCTAssertEqual(changes.count, 9)
  }
  @MainActor func testSingleArgumentObserverStillCompilesAndRuns() throws {
    let clock = JoltClock(manual: true)
    var points: [JoltSheetSnap?] = []
    let sheet = try JoltSheetModel(snaps: [.points(180)], clock: clock, onChange: { points.append($0) })
    try sheet.updateLayout(height: 600, contentHeight: 1200)
    try sheet.open(); sheet.dismiss()
    XCTAssertEqual(points, [.points(180), nil])
    sheet.dispose()
    _ = try JoltSheetModel(snaps: [.content]).dispose()
  }
}
