import XCTest

final class DrawingRetentionTests: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "dev.jolt.nativeci")
    func cue(_ action: String) throws {
        let device = ProcessInfo.processInfo.environment["SIMULATOR_UDID"]!
        let directory = URL(fileURLWithPath: "/tmp/jolt-drawing-retention-" + device)
        try action.write(to: directory.appendingPathComponent("request"), atomically: true, encoding: .utf8)
        for _ in 0..<200 {
            if (try? String(contentsOf: directory.appendingPathComponent("ack"), encoding: .utf8)) == action { return }
            Thread.sleep(forTimeInterval: 0.05)
        }
        XCTFail("Recording host did not acknowledge " + action)
    }
    func state(_ prefix: String, _ surfaces: Int, revision: Int) {
        let status = app.staticTexts["Drawing status"]
        let predicate = NSPredicate { _, _ in
            status.label.hasPrefix(prefix) && status.label.contains("native surfaces \(surfaces)") && status.label.contains("revision \(revision)")
        }
        XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: predicate, object: status)], timeout: 8), .completed, status.label)
    }
    func tap(_ text: String) {
        app.buttons[text].tap()
        Thread.sleep(forTimeInterval: 0.6)
    }
    func testRetainedDrawing() throws {
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        XCTAssertTrue(app.buttons["Cache / restore"].waitForExistence(timeout: 30))
        state("Visible", 1, revision: 0)
        try cue("start")
        Thread.sleep(forTimeInterval: 0.8)
        tap("Cache / restore")
        state("Cached", 0, revision: 0)
        tap("Update drawing")
        state("Cached", 0, revision: 1)
        tap("Cache / restore")
        state("Visible", 1, revision: 1)
        tap("Pause / resume")
        tap("Cache / restore")
        tap("Update drawing")
        state("Cached", 0, revision: 2)
        tap("Cache / restore")
        state("Paused", 0, revision: 2)
        tap("Pause / resume")
        state("Visible", 1, revision: 2)
        tap("Dispose drawing")
        state("Disposed", 0, revision: 2)
        XCTAssertTrue(app.staticTexts["Drawing status"].label.contains("Created 1 · disposed 1"))
        Thread.sleep(forTimeInterval: 1)
        try cue("stop")
    }
}
