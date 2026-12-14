import XCTest

@testable import JoltCore

final class InteractionGraphTests: XCTestCase {
  private struct Fixtures: Decodable {
    struct Mapping: Decodable { let input: [Double], output: [Double], clamp: Bool }
    struct Binding: Decodable { let slot: Int, property: String, node: Int, map: Mapping? }
    struct Input: Decodable { let name: String, kind: String, slot: Int, axis: String }
    struct Drag: Decodable { let input: Int, min: Double, max: Double, stops: [Double] }
    struct Compiled: Decodable {
      let packed: [Double], slots: [String], inputs: [Input], bindings: [Binding]
      let events: [String], values: [String: Int], initials: [String: Int]
      let drags: [String: Drag]
    }
    struct Case: Decodable {
      let document: String, interaction: String, parameters: [String: Double]
      let timeScale: Double?
      let compiled: Compiled?
    }
    struct Frame: Decodable {
      let frame: Int, moving: Bool, values: [Double], velocities: [Double]
    }
    struct Event: Decodable { let frame: Int, event: Int, value: Double }
    struct Session: Decodable {
      let document: String, interaction: String, parameters: [String: Double]
      let commands: [String], frames: [Frame], events: [Event]
    }
    let compiled: [Case], rejected: [Case], sessions: [Session]
  }
  private func fixtures() throws -> Fixtures {
    try JSONDecoder().decode(
      Fixtures.self,
      from: Data(
        contentsOf: Bundle.module.url(forResource: "interaction-graphs", withExtension: "json")!))
  }
  private func close(_ a: Double, _ b: Double, _ message: @autoclosure () -> String) {
    XCTAssertEqual(a, b, accuracy: 1e-9 + abs(b) * 1e-9, message())
  }

  func testSwiftCompilerPacksTheTypeScriptProgram() throws {
    let cases = try fixtures().compiled
    XCTAssertEqual(cases.count, 13)
    for item in cases {
      let expected = item.compiled!
      let label = "\(item.interaction) \(item.parameters)"
      let compiled = try JoltCompiledInteraction(
        JoltMotionDocument(json: item.document), interaction: item.interaction,
        parameters: item.parameters, timeScale: item.timeScale ?? 1)
      XCTAssertEqual(compiled.packed.count, expected.packed.count, label)
      for (a, b) in zip(compiled.packed, expected.packed) { close(a, b, label) }
      XCTAssertEqual(compiled.slots, expected.slots, label)
      XCTAssertEqual(compiled.events, expected.events, label)
      XCTAssertEqual(compiled.values, expected.values, label)
      XCTAssertEqual(
        compiled.initials, Dictionary(uniqueKeysWithValues: expected.initials.map { (Int($0)!, $1) }),
        label)
      XCTAssertEqual(compiled.inputs.map(\.kind.rawValue), expected.inputs.map(\.kind), label)
      XCTAssertEqual(compiled.inputs.map(\.name), expected.inputs.map(\.name), label)
      XCTAssertEqual(
        compiled.drags,
        Dictionary(uniqueKeysWithValues: expected.drags.map {
          (Int($0)!, JoltGraphDrag(input: $1.input, min: $1.min, max: $1.max, stops: $1.stops))
        }), label)
      XCTAssertEqual(compiled.inputs.map(\.slot), expected.inputs.map(\.slot), label)
      XCTAssertEqual(compiled.inputs.map(\.axis.rawValue), expected.inputs.map(\.axis), label)
      XCTAssertEqual(compiled.bindings.count, expected.bindings.count, label)
      for (binding, want) in zip(compiled.bindings, expected.bindings) {
        XCTAssertEqual(binding.slot, want.slot, label)
        XCTAssertEqual(binding.property.rawValue, want.property, label)
        XCTAssertEqual(binding.node, want.node, label)
        XCTAssertEqual(binding.map?.input, want.map?.input, label)
        XCTAssertEqual(binding.map?.output, want.map?.output, label)
        XCTAssertEqual(binding.map?.clamp, want.map?.clamp, label)
      }
    }
  }

  func testSwiftCompilerRejectsWhatTypeScriptRejects() throws {
    let cases = try fixtures().rejected
    XCTAssertGreaterThan(cases.count, 20)
    for item in cases {
      XCTAssertThrowsError(
        try JoltCompiledInteraction(
          JoltMotionDocument(json: item.document), interaction: item.interaction,
          parameters: item.parameters),
        item.document
      ) { error in
        XCTAssertTrue(error is JoltInteractionError, "\(error)")
      }
    }
  }

  func testCExecutorStepsTheTypeScriptFrames() throws {
    let sessions = try fixtures().sessions
    XCTAssertEqual(sessions.count, 8)
    for session in sessions {
      let compiled = try JoltCompiledInteraction(
        JoltMotionDocument(json: session.document), interaction: session.interaction,
        parameters: session.parameters)
      let executor = try JoltInteractionExecutor(packed: compiled.packed)
      var frames: [Int: Fixtures.Frame] = [:]
      for frame in session.frames { frames[frame.frame] = frame }
      var events: [Fixtures.Event] = []
      var checked = 0
      for command in session.commands {
        let parts = command.split(separator: " ")
        let n = parts.dropFirst().map { Double($0)! }
        switch parts[0] {
        case "c": executor.contact(Int(n[0]), down: n[1] != 0, cancelled: n[2] != 0)
        case "l": executor.locate(Int(n[0]), x: n[1], y: n[2])
        case "n": executor.pinch(Int(n[0]), factor: n[1], velocity: n[2])
        case "o": executor.rotate(Int(n[0]), degrees: n[1], velocity: n[2])
        case "t":
          executor.to(Int(n[0]), target: n[1], velocity: n[2].isNaN ? nil : n[2], animated: n[3] != 0)
        case "b": executor.begin(Int(n[0]))
        case "m": executor.move(Int(n[0]), dx: n[1], dy: n[2], vx: n[3], vy: n[4])
        case "e": executor.end(Int(n[0]), vx: n[1], vy: n[2], cancelled: n[3] != 0)
        case "p": executor.press(Int(n[0]), down: n[1] != 0)
        case "x": executor.cancel()
        case "r": executor.setReduced(n[0] != 0)
        default:
          let moving = executor.step(n[0])
          if let want = frames[executor.frames] {
            checked += 1
            XCTAssertEqual(moving, want.moving, "\(session.interaction) frame \(want.frame)")
            for node in 0..<executor.nodeCount {
              close(executor.value(node), want.values[node], "\(session.interaction) frame \(want.frame)")
              close(executor.velocity(node), want.velocities[node], "\(session.interaction) frame \(want.frame)")
            }
          }
        }
        for (event, value) in executor.drain() {
          events.append(.init(frame: executor.frames, event: event, value: value))
        }
      }
      XCTAssertEqual(checked, session.frames.count, session.interaction)
      XCTAssertEqual(events.map(\.frame), session.events.map(\.frame), session.interaction)
      XCTAssertEqual(events.map(\.event), session.events.map(\.event), session.interaction)
      for (event, want) in zip(events, session.events) { close(event.value, want.value, session.interaction) }
    }
  }

  func testDocumentKeysKeepTheirJavaScriptOrder() throws {
    let json = try JoltJSON(parsing: #"{"b": 1, "10": 2, "a": 3, "2": 4, "b": 5}"#)
    XCTAssertEqual(json.object?.keys, ["2", "10", "b", "a"])
    XCTAssertEqual(json["b"], .number(5))
    let literal: JoltJSON = ["z": 1, "y": [true, nil, "\u{1F600}"], "x": -2.5e3]
    XCTAssertEqual(literal.object?.keys, ["z", "y", "x"])
    XCTAssertEqual(try JoltJSON(parsing: #"{"y":[true,null,"\ud83d\ude00"],"x":-2.5e3,"z":1}"#)["y"], literal["y"])
    for invalid in ["", "{", "[1,]", "01", "{\"a\" 1}", "\"\\x\"", "1 2", "tru"] {
      XCTAssertThrowsError(try JoltJSON(parsing: invalid), invalid)
    }
  }

  func testInvalidProgramsAreRejectedByTheExecutor() {
    XCTAssertThrowsError(try JoltInteractionExecutor(packed: []))
    XCTAssertThrowsError(try JoltInteractionExecutor(packed: [2, 0, 0, 0, 0]))
    XCTAssertThrowsError(try JoltInteractionExecutor(packed: [1, 1, 1, 0, 0, 0, 0, 0, 5, 9]))
  }
}
