import XCTest

@testable import JoltCore

final class StageTests: XCTestCase {
  private func fixture() throws -> JoltJSON {
    let url = try XCTUnwrap(Bundle.module.url(forResource: "staging", withExtension: "json"))
    return try JoltJSON(parsing: Data(contentsOf: url))
  }
  private func staged(_ item: JoltJSON) throws -> JoltStagedScene {
    try JoltScene(JoltMotionDocument(item["document"]!))
      .staged(JoltSceneStaging(json: item["staging"]!.text()))
  }
  private func compare(_ frame: JoltSceneFrame, _ expected: JoltJSON, _ label: String) throws -> Int {
    var compared = 0
    let nodes = expected["nodes"]!.object!
    XCTAssertEqual(Set(frame.nodes.keys), Set(nodes.keys), label)
    for (node, values) in nodes.entries {
      let actual = try XCTUnwrap(frame[node], label)
      XCTAssertEqual(Set(actual.numbers.keys), Set(values.object!.keys), "\(label) \(node)")
      for (property, value) in values.object!.entries {
        compared += 1
        XCTAssertEqual(
          actual.numbers[property] ?? .nan, value.number!, accuracy: 0.002,
          "\(label) \(node).\(property)")
      }
    }
    guard let camera = expected["camera"]?.object else {
      XCTAssertNil(frame.camera, label)
      return compared
    }
    let actual = try XCTUnwrap(frame.camera, label)
    let pose = [
      "x": actual.x, "y": actual.y, "zoom": actual.zoom, "rotate": actual.rotate,
      "orbit": actual.orbit, "dolly": actual.dolly,
    ]
    XCTAssertEqual(Set(camera.keys), Set(pose.keys), label)
    for (key, value) in camera.entries {
      compared += 1
      XCTAssertEqual(pose[key]!, value.number!, accuracy: 0.002, "\(label) camera.\(key)")
    }
    return compared
  }

  func testFramesMatchTypeScript() throws {
    let cases = try XCTUnwrap(fixture()["cases"]?.array)
    XCTAssertEqual(cases.count, 6)
    var compared = 0
    for item in cases {
      let name = item["name"]!.string!
      let staged = try staged(item)
      XCTAssertEqual(staged.duration, item["duration"]!.number!, accuracy: 1e-6, name)
      XCTAssertEqual(staged.cues.map(\.name), item["cues"]!.array!.map { $0["name"]!.string! })
      for frame in item["frames"]!.array! {
        let time = frame["time"]!.number ?? .infinity
        compared += try compare(staged.sample(at: time), frame, "\(name) at \(time)")
      }
      for (index, resolved) in item["resolved"]!.array!.enumerated() {
        let input = Dictionary(
          uniqueKeysWithValues: resolved["input"]!.object!.entries.map { node, values in
            (node, Dictionary(uniqueKeysWithValues: values.object!.entries.map { ($0, $1.number!) }))
          })
        compared += try compare(
          staged.resolve(input), resolved["frame"]!, "\(name) resolved \(index)")
      }
    }
    XCTAssertGreaterThan(compared, 2500)
  }

  func testAudioMeasurementsMatchTypeScript() throws {
    let audio = try XCTUnwrap(fixture()["audio"])
    let envelope = try JoltAudioEnvelope(
      samples: audio["samples"]!.array!.map { Float($0.number!) },
      sampleRate: audio["sampleRate"]!.number!, interval: audio["interval"]!.number!)
    XCTAssertEqual(envelope.interval, audio["envelope"]!["interval"]!.number!, accuracy: 1e-9)
    let values = audio["envelope"]!["values"]!.array!.map { $0.number! }
    XCTAssertEqual(envelope.values.count, values.count)
    for (actual, expected) in zip(envelope.values, values) {
      XCTAssertEqual(actual, expected, accuracy: 1e-6)
    }
    func assertMarks(_ marks: [JoltAudioMark], _ expected: JoltJSON, line: UInt = #line) {
      let expected = expected.array!
      XCTAssertEqual(marks.count, expected.count, line: line)
      for (mark, item) in zip(marks, expected) {
        XCTAssertEqual(mark.time, item["time"]!.number!, accuracy: 1e-6, line: line)
        XCTAssertEqual(mark.type, item["type"]!.string!, line: line)
        XCTAssertEqual(mark.duration ?? -1, item["duration"]?.number ?? -1, accuracy: 1e-6, line: line)
        if case .level(let level) = mark.value {
          XCTAssertEqual(level, item["value"]!.number!, accuracy: 1e-6, line: line)
        }
      }
    }
    XCTAssertGreaterThan(audio["beats"]!.array!.count, 2)
    assertMarks(envelope.beats(), audio["beats"]!)
    assertMarks(envelope.beats(sensitivity: 3, gap: 400), audio["tight"]!)
    let words = audio["words"]!.array!.map {
      JoltAudioMark(
        time: $0["time"]!.number!, type: "word", value: .text($0["value"]!.string!),
        duration: $0["duration"]!.number!)
    }
    assertMarks(JoltAudioMark.pauses(between: words.reversed(), minimum: 100), audio["pauses"]!)
    XCTAssertThrowsError(try JoltAudioEnvelope(samples: [0], sampleRate: 0))
  }

  func testSamplesInAnyOrderAndOffTheMainActor() async throws {
    let item = try XCTUnwrap(fixture()["cases"]?.array?.first { $0["name"] == "rig" })
    let forward = try staged(item)
    let backward = try staged(item)
    let times = stride(from: 0.0, through: forward.duration, by: 97).map { $0 }
    let ordered = times.map { forward.sample(at: $0) }
    let reversed = await Task.detached { times.reversed().map { backward.sample(at: $0) } }.value
    XCTAssertEqual(ordered, reversed.reversed())
    XCTAssertEqual(forward.sample(at: -10).time, 0)
    XCTAssertEqual(forward.sample(at: .nan).time, 0)
    XCTAssertEqual(forward.sample(at: .infinity).time, forward.duration)
    XCTAssertEqual(Array(try forward.frames(fps: 10)).count, Int((forward.duration / 100).rounded(.up)) + 1)
    XCTAssertThrowsError(try forward.frames(fps: 0))
    await withTaskGroup(of: JoltSceneFrame.self) { group in
      for time in times { group.addTask { forward.sample(at: time) } }
      var seen = 0
      for await frame in group {
        XCTAssertEqual(frame, ordered[times.firstIndex(of: frame.time)!])
        seen += 1
      }
      XCTAssertEqual(seen, times.count)
    }
  }

  func testTypedStagingMatchesJSON() throws {
    let json = try JoltSceneStaging(
      json: #"""
        {"viewport":{"width":400,"height":300},
         "nodes":{"a":{"x":0,"y":100,"width":40,"height":40},"b":{"x":300,"y":100,"width":40,"height":40,"z":200}},
         "audio":{"envelope":{"interval":100,"values":[0,1]},
                  "marks":[{"time":0,"type":"beat","value":0.5},{"time":50,"type":"word","value":"hi","duration":90}],
                  "drive":[{"node":"a","property":"scale","source":"beat","shape":"pulse","amount":0.2,"mode":"multiply"}]},
         "secondary":[{"type":"follow","node":"b","target":"a","delay":120,"properties":["x"]},
                      {"type":"sway","node":"a","target":"a","amount":0.05,"axis":"x"},
                      {"type":"breathe","node":"b","property":"scale","amount":0.1,"period":800}],
         "constraints":[{"type":"inside","node":"a","padding":4},
                        {"type":"avoid","node":"a","others":["b"],"gap":2},
                        {"type":"distance","node":"b","target":"a","max":320},
                        {"type":"lookAt","node":"b","target":"a","offset":90},
                        {"type":"flow","nodes":["a"],"bounds":{"x":0,"y":0,"width":400,"height":300},"align":"center"}],
         "camera":{"node":"rig","zoom":1.5,"dolly":{"node":"rig","property":"rotateX"},"follow":{"node":"a","stiffness":50},
                   "perspective":600,"focus":{"node":"a","aperture":2,"max":9}}}
        """#)
    let typed = JoltSceneStaging(
      viewport: .init(width: 400, height: 300),
      nodes: [
        "a": .init(x: 0, y: 100, width: 40, height: 40),
        "b": .init(x: 300, y: 100, width: 40, height: 40, z: 200),
      ],
      audio: .init(
        envelope: .init(interval: 100, values: [0, 1]),
        marks: [
          .init(time: 0, type: "beat", value: 0.5),
          .init(time: 50, type: "word", value: "hi", duration: 90),
        ],
        drive: [
          .init(
            node: "a", property: "scale", source: "beat", shape: .pulse, amount: 0.2,
            mode: .multiply)
        ]),
      secondary: [
        .follow(node: "b", target: "a", properties: ["x"], delay: 120),
        .sway(node: "a", target: "a", axis: .x, amount: 0.05),
        .breathe(node: "b", property: "scale", amount: 0.1, period: 800),
      ],
      constraints: [
        .inside(node: "a", padding: 4), .avoid(node: "a", others: ["b"], gap: 2),
        .distance(node: "b", target: "a", max: 320), .lookAt(node: "b", target: "a", offset: 90),
        .flow(nodes: ["a"], bounds: .init(x: 0, y: 0, width: 400, height: 300), align: .center),
      ],
      camera: .init(
        node: "rig", zoom: 1.5, dolly: .node("rig", property: "rotateX"),
        follow: .init(node: "a", stiffness: 50), perspective: 600,
        focus: .init(node: "a", aperture: 2, max: 9)))
    XCTAssertEqual(json, typed)
    XCTAssertEqual(try JoltSceneStaging(json: #"{"camera":{"dolly":40}}"#).camera?.dolly, 40)
    XCTAssertEqual(try JoltSceneStaging(json: "{}"), JoltSceneStaging())
  }

  func testRejectsStagingItCannotSolve() throws {
    let scene = try JoltScene(
      JoltMotionDocument(
        json:
          #"{"version":1,"sequences":{"main":{"steps":[{"target":"a","motion":{"keyframes":{"x":[0,200]},"transition":{"duration":1000,"ease":"linear"}}}]}}}"#
      ))
    func message(_ json: String) -> String {
      do {
        _ = try scene.staged(JoltSceneStaging(json: json))
        return "accepted"
      } catch { return "\(error)" }
    }
    let box = #"{"x":0,"y":0,"width":40,"height":40}"#
    let view = #""viewport":{"width":400,"height":300}"#
    XCTAssertTrue(message(#"{"viewport":{"width":0,"height":10}}"#).contains("positive width"))
    XCTAssertTrue(message(#"{"nodes":{"a":{"x":0,"y":0,"width":-1,"height":1}}}"#).contains("finite box"))
    XCTAssertTrue(message(#"{"constraints":[{"type":"inside","node":"a"}]}"#).contains("needs a box"))
    XCTAssertTrue(
      message(#"{"nodes":{"a":\#(box)},"constraints":[{"type":"inside","node":"a"}]}"#)
        .contains("needs a viewport"))
    XCTAssertEqual(message(#"{"constraints":[{"type":"orbit"}]}"#), "Unknown constraint \"orbit\".")
    XCTAssertEqual(
      message(#"{"secondary":[{"type":"wobble","node":"a","target":"a"}]}"#),
      "Unknown secondary motion \"wobble\".")
    XCTAssertTrue(
      message(#"{"secondary":[{"type":"follow","node":"a","target":"b","stiffness":-1}]}"#)
        .contains("stiffness"))
    XCTAssertTrue(
      message(#"{"secondary":[{"type":"follow","node":"a","target":"b","properties":["color"]}]}"#)
        .contains("numbers"))
    XCTAssertTrue(
      message(#"{"secondary":[{"type":"breathe","node":"a","property":"x","amount":1,"period":0}]}"#)
        .contains("period"))
    XCTAssertTrue(
      message(#"{"audio":{"drive":[{"node":"a","property":"x","source":"envelope"}]}}"#)
        .contains("envelope"))
    XCTAssertTrue(message(#"{"camera":{}}"#).contains("needs a viewport"))
    XCTAssertTrue(
      message(
        #"{\#(view),"nodes":{"a":\#(box)},"camera":{"frame":{"nodes":["a"]},"follow":{"node":"a"}}}"#
      ).contains("not both"))
    XCTAssertTrue(message(#"{\#(view),"camera":{"zoom":-1}}"#).contains("zoom"))
    XCTAssertTrue(message(#"{"secondary":[{"type":"sway","node":"a","target":"a"}]}"#).contains("amount"))
    XCTAssertTrue(message(#"{"nodes":[]}"#).hasPrefix("Invalid staging: nodes"))
    XCTAssertTrue(message("{").hasPrefix("Invalid staging"))
  }
}
