import XCTest

/// Drives the demo's touch prediction lab with real OS touch paths sampled at 120 Hz,
/// and records both the prediction and the frame rate labs on screen.
final class PredictionTests: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "org.nativescript.jolt.benchmark")
    let interval = 1.0 / 120

    override func setUp() {
        continueAfterFailure = false
    }

    private func line(_ from: CGPoint, _ delta: CGVector, speed: Double) -> [CGPoint] {
        let steps = max(2, Int((hypot(delta.dx, delta.dy) / speed) / interval))
        return (0...steps).map { i in
            let t = Double(i) / Double(steps)
            return CGPoint(x: from.x + delta.dx * t, y: from.y + delta.dy * t)
        }
    }

    private func paths(_ c: CGPoint) -> [(String, [CGPoint])] {
        var zigzag = [c]
        for (index, dx) in [100.0, -200, 200, -200, 100].enumerated() {
            let from = zigzag.last!
            zigzag += line(from, CGVector(dx: dx, dy: index.isMultiple(of: 2) ? 30 : -30), speed: 1000).dropFirst()
        }
        let revolution = 0.7, radius = 80.0
        let circle = (0...Int(revolution / interval)).map { i -> CGPoint in
            let angle = Double(i) / (revolution / interval) * 2 * .pi
            return CGPoint(x: c.x + radius * sin(angle), y: c.y + radius - radius * cos(angle))
        }
        let settle = (0...48).map { i -> CGPoint in
            let t = Double(i) / 48, eased = 1 - pow(1 - t, 3)
            return CGPoint(x: c.x - 150 * eased, y: c.y + 150 * eased)
        }
        return [
            ("slow", line(c, CGVector(dx: 140, dy: 0), speed: 400)),
            ("medium", line(c, CGVector(dx: -140, dy: 0), speed: 1000)),
            ("fast", line(c, CGVector(dx: 0, dy: 220), speed: 2000)),
            ("zigzag", zigzag),
            ("circle", circle),
            ("settle", settle),
        ]
    }

    private func setPrediction(_ on: Bool) {
        let toggle = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Prediction:'")).firstMatch
        XCTAssertTrue(toggle.waitForExistence(timeout: 5))
        if toggle.label != "Prediction: \(on ? "on" : "off")" { toggle.tap() }
        XCTAssertTrue(app.buttons["Prediction: \(on ? "on" : "off")"].waitForExistence(timeout: 3))
    }

    private func center() -> CGPoint {
        let card = app.otherElements["Prediction card"].firstMatch
        XCTAssertTrue(card.waitForExistence(timeout: 20), app.debugDescription)
        return CGPoint(x: card.frame.midX, y: card.frame.midY)
    }

    private func run(_ points: [CGPoint]) {
        if let error = JoltPointerPath(points.map { NSValue(cgPoint: $0) }, interval, 0.25) {
            XCTFail(error)
        }
        Thread.sleep(forTimeInterval: 1.0)
    }

    func testPredictionTrace() throws {
        app.launchArguments = ["--prediction-lab"]
        app.launch()
        let c = center()
        var takes = 0
        for _ in 0..<2 {
            for on in [false, true] {
                setPrediction(on)
                app.buttons["Record trace"].tap()
                for (_, points) in paths(c) { run(points) }
                app.buttons["Stop trace"].tap()
                takes += 1
                let saved = app.staticTexts["Saved prediction-\(on ? "on" : "off")-\(takes).json"]
                XCTAssertTrue(saved.waitForExistence(timeout: 5), app.debugDescription)
            }
        }
    }

    func testPredictionCapture() throws {
        app.launchArguments = ["--prediction-lab", "--capture=prediction-ios"]
        app.launch()
        let c = center()
        setPrediction(false)
        app.buttons["Capture"].tap()
        allowCapture("End capture")
        Thread.sleep(forTimeInterval: 1.0)
        let shown = paths(c).filter { ["zigzag", "circle", "fast"].contains($0.0) }
        for on in [false, true] {
            setPrediction(on)
            Thread.sleep(forTimeInterval: 1.2)
            for (_, points) in shown { run(points) }
        }
        app.buttons["End capture"].tap()
        XCTAssertTrue(app.staticTexts["Captured prediction-ios.mp4"].waitForExistence(timeout: 15), app.debugDescription)
    }

    private func allowCapture(_ end: String) {
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let allow = springboard.buttons["Record Screen"]
        if allow.waitForExistence(timeout: 4) { allow.tap() }
        XCTAssertTrue(app.buttons[end].waitForExistence(timeout: 8), app.debugDescription)
    }

    func testFrameRateCapture() throws {
        app.launchArguments = ["--frame-rate-lab", "--frame-rate=maximum", "--capture=frame-rate-ios"]
        app.launch()
        let capture = app.buttons["Capture"]
        XCTAssertTrue(capture.waitForExistence(timeout: 20), app.debugDescription)
        Thread.sleep(forTimeInterval: 2)
        capture.tap()
        allowCapture("End capture")
        for policy in ["maximum", "motion"] {
            if policy == "motion" { app.buttons["Frame rate: maximum"].tap() }
            Thread.sleep(forTimeInterval: 5)
            app.buttons["Throw"].tap()
            Thread.sleep(forTimeInterval: 1.5)
            app.buttons["Throw"].tap()
            Thread.sleep(forTimeInterval: 1.5)
        }
        app.buttons["End capture"].tap()
        XCTAssertTrue(app.staticTexts["Captured frame-rate-ios.mp4"].waitForExistence(timeout: 15), app.debugDescription)
    }
}
