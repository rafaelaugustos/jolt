import XCTest

@testable import JoltCore

final class SceneTests: XCTestCase {
  private func scene(_ steps: String, nodes: [String: [String: JoltJSON]] = [:]) throws -> JoltScene {
    try JoltScene(
      JoltMotionDocument(json: #"{"version":1,"sequences":{"main":{"steps":[\#(steps)]}}}"#),
      nodes: nodes)
  }
  private let move =
    #"{"target":"card","motion":{"keyframes":{"x":[0,100]},"transition":{"duration":1000,"ease":"linear"}}}"#

  func testFramesMatchTypeScript() throws {
    let url = try XCTUnwrap(Bundle.module.url(forResource: "scenes", withExtension: "json"))
    let cases = try XCTUnwrap(JoltJSON(parsing: Data(contentsOf: url)).array)
    XCTAssertEqual(cases.count, 10)
    var compared = 0
    for item in cases {
      let name = item["name"]!.string!
      let options = item["options"]!
      // TypeScript measures SVG arcs exactly and Swift through cubics, both within the 0.025
      // tolerance of sampled paths.
      let tolerance = name == "path" ? 0.025 : 0.002
      let scene = try JoltScene(
        JoltMotionDocument(item["document"]!),
        nodes: Dictionary(uniqueKeysWithValues: (options["nodes"]?.object?.entries ?? []).map {
          ($0.key, Dictionary(uniqueKeysWithValues: $0.value.object!.entries.map { ($0.key, $0.value) }))
        }),
        targets: Dictionary(uniqueKeysWithValues: (options["targets"]?.object?.entries ?? []).map {
          ($0.key, $0.value.array!.map { $0.string! })
        }),
        parameters: Dictionary(uniqueKeysWithValues: (options["parameters"]?.object?.entries ?? [])
          .map { ($0.key, $0.value.number!) }),
        reducedMotion: options["reducedMotion"]?.bool ?? false, seed: options["seed"]?.number ?? 0)
      XCTAssertEqual(
        scene.duration, item["duration"]!.number ?? .infinity, accuracy: 1e-6, name)
      let cues = item["cues"]!.array!
      XCTAssertEqual(scene.cues.map(\.name), cues.map { $0["name"]!.string! }, name)
      for (cue, expected) in zip(scene.cues, cues) {
        XCTAssertEqual(cue.at, expected["at"]!.number!, accuracy: 1e-6, name)
      }
      for frame in item["frames"]!.array! {
        let time = frame["time"]!.number ?? .infinity
        let sampled = scene.sample(at: time)
        let nodes = frame["nodes"]!.object!
        XCTAssertEqual(Set(sampled.nodes.keys), Set(nodes.keys), name)
        for (node, values) in nodes.entries {
          let actual = try XCTUnwrap(sampled[node])
          XCTAssertEqual(
            Set(actual.numbers.keys).union(actual.colors.keys), Set(values.object!.keys), name)
          for (property, value) in values.object!.entries {
            let label = "\(name) \(node).\(property) at \(time)"
            compared += 1
            if let number = value.number {
              XCTAssertEqual(actual.numbers[property]!, number, accuracy: tolerance, label)
            } else {
              let expected = JoltColor(css: value.string!)!.argb
              let color = actual.colors[property]!.argb
              for shift in [0, 8, 16, 24] {
                XCTAssertEqual(
                  Double((color >> shift) & 255), Double((expected >> shift) & 255), accuracy: 1,
                  label)
              }
            }
          }
        }
      }
    }
    XCTAssertGreaterThan(compared, 1000)
  }

  func testSamplesInAnyOrderAndOffTheMainActor() async throws {
    let scene = try scene(move)
    let backwards = await Task.detached {
      [1000.0, 750, 250, 0].map { scene.sample(at: $0)["card"]!.pose.x }
    }.value
    XCTAssertEqual(backwards, [100, 75, 25, 0])
    XCTAssertEqual(scene.sample(at: -5).time, 0)
    XCTAssertEqual(scene.sample(at: .infinity), scene.sample(at: 1000))
  }

  func testListsFramesAtAFixedRate() throws {
    let frames = Array(try scene(move).frames(fps: 30))
    XCTAssertEqual(frames.count, 31)
    XCTAssertEqual(frames.last?["card"]?.pose.x, 100)
    XCTAssertThrowsError(try scene(move).frames(fps: 0))
  }

  func testRejectsWhatItCannotSample() throws {
    func motion(_ body: String) -> String { "{\"target\":\"card\",\"motion\":{" + body + "}}" }
    let endless = motion(
      """
      "keyframes":{"x":[0,1]},"transition":{"duration":9,"repeat":"infinite"}
      """)
    let rejected = [
      motion("\"keyframes\":{\"backgroundColor\":\"#fff\"}"),
      motion("\"keyframes\":{\"borderRadius\":[0,\"50%\"]}"),
      motion("\"keyframes\":{\"width\":10}"),
      motion("\"keyframes\":{\"x\":1},\"path\":\"M0 0L1 1\""),
      motion("\"keyframes\":{},\"path\":\"M0 0L1 1M5 5L6 6\""),
      motion("\"keyframes\":{\"x\":1},\"transition\":\"missing\""),
      motion("\"keyframes\":{\"x\":1},\"transition\":{\"delya\":1}"),
      "{\"target\":\"card\",\"motion\":\"missing\"}",
      "{\"cue\":\"a\",\"at\":\"soon\"}",
      endless + ",{\"cue\":\"never\"}",
    ]
    for steps in rejected { XCTAssertThrowsError(try scene(steps), steps) }
    XCTAssertEqual(try scene(endless).duration, .infinity)
    XCTAssertNoThrow(
      try scene(motion("\"keyframes\":{\"color\":\"#fff\"}"), nodes: ["card": ["color": "#000"]]))
  }
}
