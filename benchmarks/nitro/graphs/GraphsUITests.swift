import XCTest

final class GraphsUITests: XCTestCase {
  func testReact() throws { try exercise("react", title: "JOLT · NITROUI REACT") }
  func testVue() throws { try exercise("vue", title: "JOLT · NITROUI VUE") }

  private func exercise(_ host: String, title: String) throws {
    let app = XCUIApplication(bundleIdentifier: "org.rafaelaugusto.jolt.graphs." + host)
    app.launch()
    let elements = app.descendants(matching: .any)
    XCTAssertTrue(elements[title].firstMatch.waitForExistence(timeout: 20))
    func frame(_ label: String) throws -> CGRect {
      let element = elements[label].firstMatch
      guard element.waitForExistence(timeout: 4) else {
        throw NSError(domain: "JoltGraphs", code: 1, userInfo: [NSLocalizedDescriptionKey: label])
      }
      return element.frame
    }
    func center(_ rect: CGRect) -> CGPoint { CGPoint(x: rect.midX, y: rect.midY) }
    func shows(_ label: String, timeout: TimeInterval = 4) -> Bool {
      elements[label].firstMatch.waitForExistence(timeout: timeout)
    }
    func counter() -> String {
      let predicate = NSPredicate(format: "label BEGINSWITH 'Native frames'")
      return elements.matching(predicate).firstMatch.label
    }
    let card = center(try frame("Snap")), hold = try frame("Hold")
    let row = try frame("Swipe me away"), sheet = try frame("Sheet")
    let handle = CGPoint(x: sheet.midX, y: sheet.minY - 22)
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
    XCTAssertNil(JoltScrollContact(card, CGPoint(x: 100, y: 0), .zero, 0.15))
    Thread.sleep(forTimeInterval: 1.0)
    let middle = center(try frame("Snap"))
    XCTAssertEqual(middle.x - card.x, 118, accuracy: 3)
    XCTAssertNil(JoltFlick(middle, CGPoint(x: 70, y: 0)))
    Thread.sleep(forTimeInterval: 1.2)
    XCTAssertEqual(center(try frame("Snap")).x - card.x, 236, accuracy: 3)
    XCTAssertNil(JoltScrollContact(center(try frame("Snap")), CGPoint(x: -230, y: 0), .zero, 0.15))
    Thread.sleep(forTimeInterval: 1.0)
    XCTAssertEqual(center(try frame("Snap")).x - card.x, 0, accuracy: 3)
    elements["Hold"].firstMatch.press(forDuration: 1.2)
    Thread.sleep(forTimeInterval: 0.6)
    XCTAssertEqual(try frame("Hold").width, hold.width, accuracy: 1)
    let swipe = CGPoint(x: row.minX + 40, y: row.midY)
    XCTAssertNil(JoltScrollContact(swipe, CGPoint(x: 70, y: 0), .zero, 0.15))
    Thread.sleep(forTimeInterval: 1.0)
    XCTAssertEqual(try frame("Swipe me away").minX, row.minX, accuracy: 3)
    XCTAssertNil(JoltFlick(swipe, CGPoint(x: 120, y: 0)))
    XCTAssertTrue(shows("Row dismissed right"))
    Thread.sleep(forTimeInterval: 1.2)
    XCTAssertNil(JoltScrollContact(handle, CGPoint(x: 0, y: -120), .zero, 0.15))
    XCTAssertTrue(shows("Sheet expanded"))
    Thread.sleep(forTimeInterval: 1.2)
    let open = try frame("Sheet")
    XCTAssertNil(JoltFlick(CGPoint(x: open.midX, y: open.minY - 22), CGPoint(x: 0, y: 160)))
    XCTAssertTrue(shows("Sheet dismissed"))
    Thread.sleep(forTimeInterval: 1.6)
    let text = counter()
    XCTAssertTrue(text.hasSuffix("JS events: 3"), text)
    let frames = Int(text.dropFirst("Native frames: ".count).prefix { $0.isNumber }) ?? 0
    XCTAssertGreaterThan(frames, 200, text)
    if let recording, FileManager.default.fileExists(atPath: recording.path) {
      try Data(host.utf8).write(to: recording.appendingPathComponent("done"), options: .atomic)
    }
  }
}
