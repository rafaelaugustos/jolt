import JoltCore
import SwiftUI
import XCTest

@testable import JoltSwiftUI

@MainActor final class SceneFrameTests: XCTestCase {
  func testRendersAnyInstantWithoutAWindow() throws {
    let scene = try JoltScene(
      JoltMotionDocument(
        json: """
          {"version": 1, "sequences": {"main": {"steps": [{"target": "card", "motion": {
            "keyframes": {"x": [0, 60], "backgroundColor": ["#ff0000", "#0000ff"]},
            "transition": {"duration": 1000, "ease": "linear"}}}]}}}
          """))
    func pixels(_ time: Double) throws -> (left: [UInt8], right: [UInt8]) {
      let card = scene.sample(at: time)["card"]
      let view = Color(card!.colors["backgroundColor"]!).frame(width: 20, height: 20)
        .joltFrame(card).frame(width: 80, height: 20, alignment: .leading)
      let image = try XCTUnwrap(ImageRenderer(content: view).cgImage)
      XCTAssertEqual(image.width, 80)
      var bytes = [UInt8](repeating: 0, count: 80 * 20 * 4)
      let context = CGContext(
        data: &bytes, width: 80, height: 20, bitsPerComponent: 8, bytesPerRow: 80 * 4,
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
      context.draw(image, in: CGRect(x: 0, y: 0, width: 80, height: 20))
      func pixel(_ x: Int) -> [UInt8] { Array(bytes[(10 * 80 + x) * 4..<(10 * 80 + x) * 4 + 4]) }
      return (pixel(10), pixel(70))
    }
    let end = try pixels(1000)
    let start = try pixels(0)
    XCTAssertGreaterThan(start.left[0], 240)
    XCTAssertEqual(start.right[3], 0)
    XCTAssertEqual(end.left[3], 0)
    XCTAssertGreaterThan(end.right[2], 240)
  }
}
