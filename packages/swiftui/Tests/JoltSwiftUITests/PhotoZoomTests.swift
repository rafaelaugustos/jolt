import XCTest

@testable import JoltSwiftUI

final class PhotoZoomTests: XCTestCase {
  @MainActor func testAspectFillDoubleTapAndPanClamping() throws {
    for imageSize in [CGSize(width: 800, height: 1200), CGSize(width: 1200, height: 800)] {
      let photo = try JoltPhotoZoomModel(imageSize: imageSize, clock: .testClock())
      photo.resize(to: .init(width: 300, height: 230))
      try photo.toggleZoom(at: .init(x: 200, y: 90), reducedMotion: true)
      let pose = photo.gestures.position
      XCTAssertEqual(pose.scale, 2.5)
      XCTAssertEqual(pose.x + 50 * pose.scale, 50, accuracy: 0.01)
      XCTAssertEqual(pose.y - 25 * pose.scale, -25, accuracy: 0.01)
      for factor in [1.0, 20.0, 0.001] {
        try photo.gestures.change(pan: .init(width: 100000, height: 100000), magnification: factor)
        let p = photo.gestures.position
        XCTAssertLessThanOrEqual(
          abs(p.x), max(0, (photo.baseSize.width * p.scale - 300) / 2) + 0.001)
        XCTAssertLessThanOrEqual(
          abs(p.y), max(0, (photo.baseSize.height * p.scale - 230) / 2) + 0.001)
      }
      try photo.toggleZoom(at: .zero, reducedMotion: true)
      try photo.toggleZoom(at: .zero, reducedMotion: true)
      XCTAssertEqual(photo.gestures.position, try .init())
      photo.dispose()
      XCTAssertThrowsError(try photo.toggleZoom(at: .zero))
    }
  }
}
