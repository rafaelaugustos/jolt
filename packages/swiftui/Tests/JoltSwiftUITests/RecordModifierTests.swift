import JoltCore
import SwiftUI
import XCTest

@testable import JoltSwiftUI

@MainActor final class RecordModifierTests: XCTestCase {
  func testCapturesTheValuesAViewIsDrawnWith() throws {
    let recorder = try JoltRecorder()
    func draw(_ x: Double, _ recorder: JoltRecorder?) {
      let view = Color.red.frame(width: 10, height: 10)
        .joltRecord("card", in: recorder, x: x, scale: 1.5, rotate: 10, opacity: 0.5)
      XCTAssertNotNil(ImageRenderer(content: view).cgImage)
    }
    draw(1, nil)
    XCTAssertEqual(recorder.samples, 0)
    draw(4, recorder)
    XCTAssertEqual(recorder.samples, 1)
    Thread.sleep(forTimeInterval: 0.02)
    draw(24, recorder)
    XCTAssertEqual(recorder.samples, 2)
    let card = try XCTUnwrap(recorder.finish().json["motions"]?["card"]?["keyframes"])
    XCTAssertEqual(card["x"], [4, 24])
    XCTAssertEqual(card["scale"], [1.5, 1.5])
    XCTAssertEqual(card["rotate"], [10, 10])
    XCTAssertEqual(card["opacity"], [0.5, 0.5])
    XCTAssertNil(card["y"])
  }
}
