import XCTest

final class PlaybackUITests: XCTestCase {
  func testReact() throws { try exercise("react", name: "Jolt  /  NitroUI React") }
  func testVue() throws { try exercise("vue", name: "Jolt  /  NitroUI Vue") }

  private func exercise(_ host: String, name: String) throws {
    let app = XCUIApplication(bundleIdentifier: "org.rafaelaugusto.jolt.nitro." + host)
    app.launch()
    let elements = app.descendants(matching: .any)
    XCTAssertTrue(elements[name].firstMatch.waitForExistence(timeout: 20))
    func point(_ label: String) throws -> CGPoint {
      let element = elements[label].firstMatch
      guard element.waitForExistence(timeout: 4) else {
        throw NSError(domain: "JoltNitro", code: 1, userInfo: [NSLocalizedDescriptionKey: label])
      }
      let rect = element.frame
      return CGPoint(x: rect.midX, y: rect.midY)
    }
    let right = try point("Send right"), left = try point("Catch left"), remove = try point("Remove tile")
    func tap(_ target: CGPoint, wait: TimeInterval) {
      XCTAssertNil(JoltNativeTap(target))
      Thread.sleep(forTimeInterval: wait)
    }
    // The host records just this interval using the real simulator display.
    let recording = ProcessInfo.processInfo.environment["SIMULATOR_UDID"].map {
      URL(fileURLWithPath: "/tmp/jolt-nitro-record-" + $0, isDirectory: true)
    }
    if let recording, FileManager.default.fileExists(atPath: recording.path) {
      try Data(host.utf8).write(to: recording.appendingPathComponent("ready"), options: .atomic)
      for _ in 0..<100 {
        if FileManager.default.fileExists(atPath: recording.appendingPathComponent("started").path) { break }
        Thread.sleep(forTimeInterval: 0.1)
      }
    }
    Thread.sleep(forTimeInterval: 0.6)
    tap(right, wait: 0.19)
    tap(left, wait: 1.65)
    tap(right, wait: 2.1)
    tap(left, wait: 0.2)
    tap(remove, wait: 0.55)
    XCTAssertTrue(elements["Restore tile"].firstMatch.exists)
    tap(remove, wait: 0.3)
    tap(right, wait: 0.19)
    tap(left, wait: 1.6)
    XCTAssertTrue(elements["Remove tile"].firstMatch.exists)
    if let recording, FileManager.default.fileExists(atPath: recording.path) {
      try Data(host.utf8).write(to: recording.appendingPathComponent("done"), options: .atomic)
    }
  }
}
