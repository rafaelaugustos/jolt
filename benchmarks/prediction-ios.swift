import XCTest

/// Drives the demo's touch prediction lab with real OS touch paths sampled at 120 Hz,
/// and records both the prediction and the frame rate labs on screen. `TEST_RUNNER_JOLT_APP_ID`
/// selects another build of the demo.
final class PredictionTests: XCTestCase {
    let app = XCUIApplication(
        bundleIdentifier: ProcessInfo.processInfo.environment["JOLT_APP_ID"] ?? "org.nativescript.jolt.benchmark")
    let interval = 1.0 / 120
    /// Longer session passes sampled at 120 Hz reach the app compressed to a fraction of their
    /// duration on iOS 27, so the session flow samples them at 30 Hz.
    let sessionInterval = 1.0 / 30

    override func setUp() {
        continueAfterFailure = false
    }

    private func line(_ from: CGPoint, _ delta: CGVector, speed: Double, every step: Double? = nil) -> [CGPoint] {
        let steps = max(2, Int((hypot(delta.dx, delta.dy) / speed) / (step ?? interval)))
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

    private func run(_ points: [CGPoint], every step: Double? = nil) {
        if let error = JoltPointerPath(points.map { NSValue(cgPoint: $0) }, step ?? interval, 0.25) {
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

    /// The guided session's exercises from the card's center, as `NativeGestureInput` plays them on Android.
    private func exercise(_ name: String, _ c: CGPoint) -> [CGPoint] {
        func join(_ parts: [[CGPoint]]) -> [CGPoint] {
            parts.enumerated().flatMap { $0.offset == 0 ? $0.element : Array($0.element.dropFirst()) }
        }
        switch name {
        case "line":
            return join([line(c, CGVector(dx: 120, dy: 0), speed: 120, every: sessionInterval),
                         line(CGPoint(x: c.x + 120, y: c.y), CGVector(dx: -240, dy: 0), speed: 120, every: sessionInterval)])
        case "shake":
            var legs = [line(c, CGVector(dx: 80, dy: 0), speed: 700, every: sessionInterval)]
            for leg in 1..<7 {
                legs.append(line(CGPoint(x: c.x + (leg % 2 == 1 ? 80 : -80), y: c.y),
                                 CGVector(dx: leg % 2 == 1 ? -160 : 160, dy: 0), speed: 700, every: sessionInterval))
            }
            return join(legs)
        case "circle":
            let steps = Int(3 / sessionInterval)
            let laps = (0...steps).map { i -> CGPoint in
                let angle = 4 * Double.pi * Double(i) / Double(steps)
                return CGPoint(x: c.x + 100 * sin(angle), y: c.y - 100 * cos(angle))
            }
            return join([line(c, CGVector(dx: 0, dy: -100), speed: 300, every: sessionInterval), laps])
        default:
            let left = CGPoint(x: c.x - 120, y: c.y)
            let right = CGPoint(x: c.x + 120, y: c.y)
            return join([line(c, CGVector(dx: -120, dy: 0), speed: 250, every: sessionInterval),
                         line(left, CGVector(dx: 240, dy: 0), speed: 1200, every: sessionInterval),
                         Array(repeating: right, count: Int(1 / sessionInterval))])
        }
    }

    /// Plays the guided session (`--prediction-session`) end to end with synthesized touches, to check the
    /// session before a person runs it. UIKit attaches no predictions to these touches.
    func testPredictionSessionFlow() throws {
        app.launchArguments = ["--prediction-session"]
        app.launch()
        let start = app.buttons["Start"]
        XCTAssertTrue(start.waitForExistence(timeout: 20), app.debugDescription)
        start.tap()
        for (index, name) in ["line", "shake", "circle", "stop"].enumerated() {
            let proceed = app.buttons["Continue"]
            XCTAssertTrue(proceed.waitForExistence(timeout: 10), app.debugDescription)
            proceed.tap()
            let next = index < 3 ? app.buttons["Continue"] : app.buttons["Start recording"]
            for _ in 0..<16 where !next.exists {
                run(exercise(name, center()), every: sessionInterval)
            }
            XCTAssertTrue(next.waitForExistence(timeout: 5), app.debugDescription)
        }
        app.buttons["Start recording"].tap()
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Record Screen"]
        if allow.waitForExistence(timeout: 4) { allow.tap() }
        Thread.sleep(forTimeInterval: 1.5)
        for name in ["shake", "shake", "circle", "circle"] {
            run(exercise(name, center()), every: sessionInterval)
        }
        XCTAssertTrue(app.staticTexts["Done, thank you"].waitForExistence(timeout: 20), app.debugDescription)
    }

    /// A short power run (`--power-run`) to check the lab's schedule and its saved file.
    func testFrameRatePowerRunFlow() throws {
        app.launchArguments = ["--frame-rate-lab", "--power-run", "--settle-seconds=2", "--block-seconds=3"]
        app.launch()
        let start = app.buttons["Start"]
        XCTAssertTrue(start.waitForExistence(timeout: 20), app.debugDescription)
        start.tap()
        XCTAssertTrue(app.buttons["Finished"].waitForExistence(timeout: 90), app.debugDescription)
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
