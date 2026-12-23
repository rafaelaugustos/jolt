import XCTest

@testable import JoltCore

final class RecordTests: XCTestCase {
  private func assertSame(_ actual: JoltJSON, _ expected: JoltJSON, _ path: String) {
    switch (actual, expected) {
    case (.number(let a), .number(let b)): XCTAssertEqual(a, b, accuracy: 1e-9, path)
    case (.array(let a), .array(let b)):
      XCTAssertEqual(a.count, b.count, path)
      for (index, pair) in zip(a, b).enumerated() { assertSame(pair.0, pair.1, "\(path)[\(index)]") }
    case (.object(let a), .object(let b)):
      XCTAssertEqual(a.keys, b.keys, path)
      for key in b.keys where a.has(key) { assertSame(a[key]!, b[key]!, "\(path).\(key)") }
    default: XCTAssertEqual(actual, expected, path)
    }
  }
  private func numbers(_ value: JoltJSON) -> [String: Double] {
    Dictionary(uniqueKeysWithValues: value.object!.entries.map { ($0, $1.number!) })
  }

  func testDocumentsMatchTypeScript() throws {
    let url = try XCTUnwrap(Bundle.module.url(forResource: "recordings", withExtension: "json"))
    let cases = try XCTUnwrap(JoltJSON(parsing: Data(contentsOf: url)).array)
    XCTAssertEqual(cases.count, 3)
    for item in cases {
      let name = item["name"]!.string!
      let options = item["options"]!
      let recorder = try JoltRecorder(
        tolerance: options["tolerance"]?.number,
        tolerances: options["tolerance"]?.object.map { _ in numbers(options["tolerance"]!) } ?? [:],
        sequence: options["sequence"]?.string ?? "recording")
      for capture in item["captures"]!.array! {
        try recorder.capture(
          Dictionary(
            uniqueKeysWithValues: capture["nodes"]!.object!.entries.map { ($0, numbers($1)) }),
          at: capture["time"]!.number!)
      }
      for cue in item["cues"]!.array! {
        try recorder.cue(cue.array![0].string!, at: cue.array![1].number!)
      }
      XCTAssertEqual(Double(recorder.samples), item["samples"]!.number!, name)
      let document = try recorder.finish()
      assertSame(document.json, item["document"]!, name)
      XCTAssertEqual(document.issues(), [], name)
      XCTAssertEqual(try JoltJSON(parsing: document.json.text(pretty: true)), document.json, name)
      XCTAssertEqual(try JoltJSON(parsing: document.json.text()), document.json, name)
      XCTAssertGreaterThan(try JoltScene(document).duration, 0, name)
    }
  }

  func testReplaysWithinTheTolerance() throws {
    let recorder = try JoltRecorder()
    for frame in 0...60 {
      let progress = Double(frame) / 60
      try recorder.capture(
        ["card": ["x": 200 * progress * progress, "opacity": 1 - progress / 2, "scale": 1]],
        at: 900 + progress * 1000)
    }
    try recorder.cue("half", at: 1400)
    let scene = try JoltScene(recorder.finish())
    XCTAssertEqual(scene.duration, 1000)
    XCTAssertEqual(scene.cues, [.init(name: "half", at: 500)])
    for frame in 0...60 {
      let progress = Double(frame) / 60
      let node = try XCTUnwrap(scene.sample(at: progress * 1000)["card"])
      XCTAssertEqual(node.pose.x, 200 * progress * progress, accuracy: 0.51)
      XCTAssertEqual(node.pose.opacity, 1 - progress / 2, accuracy: 0.011)
      XCTAssertNil(node.numbers["scaleX"])
    }
  }

  func testWritesReadableJSON() throws {
    let recorder = try JoltRecorder(sequence: "tap")
    try recorder.capture(["a\"b": ["x": 0, "y": 1.5]], at: 0)
    try recorder.capture(["a\"b": ["x": 10]], at: 100)
    XCTAssertEqual(
      try recorder.finish().json.text(pretty: true),
      """
      {
        "version": 1,
        "motions": {
          "a\\"b": {
            "keyframes": {
              "x": [0, 10],
              "y": [1.5, 1.5]
            },
            "transition": {
              "duration": 100,
              "ease": "linear"
            }
          }
        },
        "sequences": {
          "tap": {
            "steps": [
              {
                "target": "a\\"b",
                "motion": "a\\"b",
                "at": 0
              }
            ]
          }
        }
      }
      """)
    XCTAssertEqual(JoltJSON.array([.null, true, "\n\u{1}", [:], []]).text(), #"[null,true,"\n\u0001",{},[]]"#)
  }

  func testRejectsWhatADocumentCannotHold() throws {
    XCTAssertThrowsError(try JoltRecorder(tolerance: 0))
    XCTAssertThrowsError(try JoltRecorder(tolerances: ["x": -1]))
    let recorder = try JoltRecorder()
    XCTAssertThrowsError(try recorder.finish()) {
      XCTAssertEqual("\($0)", "Nothing was captured.")
    }
    XCTAssertThrowsError(try recorder.capture([:], at: .nan))
    XCTAssertThrowsError(try recorder.capture(["a": ["backgroundColor": 1]], at: 0))
    try recorder.capture(["a": ["x": 0]], at: 10)
    XCTAssertThrowsError(try recorder.capture(["a": ["x": 1]], at: 5))
    XCTAssertThrowsError(try recorder.capture(["a": ["y": 1]], at: 20)) {
      XCTAssertTrue("\($0)".contains("from its first sample"))
    }
    XCTAssertThrowsError(try recorder.capture(["a": ["x": .infinity]], at: 20))
    XCTAssertThrowsError(try recorder.cue("x", at: .nan))
    XCTAssertEqual(recorder.samples, 1)
    let still = try JoltRecorder()
    try still.capture(["a": ["x": 0, "opacity": 1]], at: 0)
    try still.capture(["a": ["x": 0, "opacity": 1]], at: 100)
    try still.cue("only", at: 50)
    XCTAssertThrowsError(try still.finish()) {
      XCTAssertEqual("\($0)", "Nothing moved while recording.")
    }
    XCTAssertLessThan(abs(JoltRecorder.now - ProcessInfo.processInfo.systemUptime * 1000), 1000)
  }
}
