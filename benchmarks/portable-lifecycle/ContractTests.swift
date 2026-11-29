import XCTest

final class PortableLifecycleTests: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "dev.jolt.nativeci")
    func cue(_ action: String) throws {
        let device = ProcessInfo.processInfo.environment["SIMULATOR_UDID"]!
        let directory = URL(fileURLWithPath: "/tmp/jolt-portable-lifecycle-" + device)
        try action.write(to: directory.appendingPathComponent("request"), atomically: true, encoding: .utf8)
        for _ in 0..<200 {
            if (try? String(contentsOf: directory.appendingPathComponent("ack"), encoding: .utf8)) == action { return }
            Thread.sleep(forTimeInterval: 0.05)
        }
        XCTFail("Recording host did not acknowledge " + action)
    }
    func testPortableControls() throws {
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        XCTAssertTrue(app.buttons["Next"].waitForExistence(timeout: 30))
        try cue("start")
        Thread.sleep(forTimeInterval: 1)
        for step in 1...12 {
            app.buttons["Next"].tap()
            let status = app.staticTexts["Contract status"]
            let predicate = NSPredicate { _, _ in status.label.hasPrefix("Passed \(step)/12") || status.label.hasPrefix("FAILED") }
            XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: predicate, object: status)], timeout: 10), .completed, status.label)
            XCTAssertTrue(status.label.hasPrefix("Passed \(step)/12"), status.label)
            Thread.sleep(forTimeInterval: 0.7)
        }
        try cue("stop")
    }
}
