import XCTest

/// Real touches in Safari on a simulator. The host writes one command at a time to the
/// control directory and waits for its acknowledgement; coordinates are screen points.
final class SafariTouchTests: XCTestCase {
    func testDrive() throws {
        let udid = ProcessInfo.processInfo.environment["SIMULATOR_UDID"] ?? "unknown"
        let control = URL(fileURLWithPath: "/tmp/jolt-safari-touch-" + udid)
        let app = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        app.activate()
        let origin = app.coordinate(withNormalizedOffset: .zero)
        var seen = -1
        let deadline = Date().addingTimeInterval(3600)
        while Date() < deadline {
            guard let data = try? Data(contentsOf: control.appendingPathComponent("command.json")),
                  let command = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let id = command["id"] as? Int, id != seen
            else {
                Thread.sleep(forTimeInterval: 0.02)
                continue
            }
            seen = id
            func point(_ key: String) -> XCUICoordinate {
                let value = command[key] as! [Double]
                return origin.withOffset(CGVector(dx: value[0], dy: value[1]))
            }
            switch command["type"] as? String {
            case "activate":
                app.activate()
            case "tap":
                point("at").tap()
            case "drag":
                point("from").press(
                    forDuration: command["press"] as? Double ?? 0.05,
                    thenDragTo: point("to"),
                    withVelocity: XCUIGestureVelocity(CGFloat(command["velocity"] as? Double ?? 1000)),
                    thenHoldForDuration: command["hold"] as? Double ?? 0)
            default:
                break
            }
            let reply = try JSONSerialization.data(withJSONObject: ["id": id])
            try reply.write(to: control.appendingPathComponent("ack.json"), options: .atomic)
            if command["type"] as? String == "quit" { return }
        }
    }
}
