import XCTest

final class KineticPressTests: XCTestCase {
  func testReact() throws { try exercise("react") }
  func testVue() throws { try exercise("vue") }

  private func exercise(_ host: String) throws {
    let app = XCUIApplication(bundleIdentifier: "org.rafaelaugusto.kineticpress." + host)
    app.launch()
    let elements = app.descendants(matching: .any)
    func point(_ labels: [String]) throws -> CGPoint {
      for _ in 0..<30 {
        for name in labels {
          let item = elements[name].firstMatch
          if item.exists {
            return CGPoint(x: item.frame.midX, y: item.frame.midY)
          }
        }
        Thread.sleep(forTimeInterval: 0.1)
      }
      throw NSError(domain: "KineticPress", code: 1, userInfo: [NSLocalizedDescriptionKey: labels.joined(separator: "/")])
    }
    XCTAssertTrue(elements["Sunsplice"].firstMatch.waitForExistence(timeout: 15))
    var points = [
      "transport": try point(["Pause", "Replay"]),
      "next": try point(["Next print"]),
      "notes": try point(["Notes ↗", "Print notes"]),
    ]
    XCTAssertNil(JoltNativeTap(points["notes"]!))
    points["close"] = try point(["Back to print"])
    points["reduce"] = try point(["Reduce motion"])
    points["intro"] = try point(["Replay intro"])
    XCTAssertNil(JoltNativeTap(points["close"]!))
    let directory = URL(fileURLWithPath: "/tmp/kinetic-press-" + (ProcessInfo.processInfo.environment["SIMULATOR_UDID"] ?? ""), isDirectory: true)
    if !FileManager.default.fileExists(atPath: directory.appendingPathComponent("record").path) {
      XCTAssertNil(JoltNativeTap(points["next"]!))
      XCTAssertTrue(elements["Undertow"].firstMatch.waitForExistence(timeout: 6))
      return
    }
    app.terminate()
    try Data(host.utf8).write(to: directory.appendingPathComponent("ready"), options: .atomic)
    // The director launches a fresh process and sends the same named taps to both renderers.
    let deadline = Date().addingTimeInterval(100)
    var step = 0
    while Date() < deadline {
      let path = directory.appendingPathComponent("step-\(step)")
      guard let data = FileManager.default.contents(atPath: path.path),
            let name = String(data: data, encoding: .utf8) else {
        Thread.sleep(forTimeInterval: 0.015)
        continue
      }
      if name == "end" {
        XCTAssertTrue(elements["Sunsplice"].firstMatch.waitForExistence(timeout: 5))
        return
      }
      let target = try XCTUnwrap(points[name])
      XCTAssertNil(JoltNativeTap(target))
      try Data().write(to: directory.appendingPathComponent("ack-\(step)"), options: .atomic)
      step += 1
    }
    XCTFail("Timed out waiting for the capture sequence")
  }
}
