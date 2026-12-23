import XCTest

@testable import JoltSwiftUI

@MainActor final class InteractionGraphTests: XCTestCase {
  private func document(_ name: String) throws -> JoltMotionDocument {
    let documents: [String: JoltJSON] = [
      "drag-snap": [
        "version": 1, "parameters": ["width": nil],
        "interactions": [
          "card": [
            "inputs": ["pan": ["kind": "pan", "target": "card", "axis": "x"]],
            "values": [
              "x": [
                "kind": "drag", "input": "pan", "axis": "x", "bounds": [0, ["param": "width"]],
                "rubberband": 0.55,
                "release": [
                  "snap": [0, ["param": "width", "scale": 0.5], ["param": "width"]],
                  "friction": 0.998, "spring": "snappy",
                ],
              ]
            ],
            "bindings": [["target": "card", "property": "x", "value": "x"]],
          ]
        ],
      ],
      "press": [
        "version": 1, "parameters": ["pressScale": 0.94],
        "curves": ["press": ["type": "spring", "duration": 250, "bounce": 0.2]],
        "interactions": [
          "button": [
            "inputs": ["touch": ["kind": "press", "target": "button"]],
            "values": [
              "pressed": ["kind": "spring", "follow": "touch.pressed", "spring": "press", "initial": 0]
            ],
            "bindings": [
              [
                "target": "button", "property": "scale", "value": "pressed",
                "map": ["input": [0, 1], "output": [1, ["param": "pressScale"]], "clamp": false],
              ]
            ],
          ]
        ],
      ],
      "swipe-dismiss": [
        "version": 1, "parameters": ["width": nil],
        "interactions": [
          "row": [
            "inputs": ["swipe": ["kind": "pan", "target": "row", "axis": "x"]],
            "values": [
              "x": [
                "kind": "drag", "input": "swipe", "axis": "x",
                "release": [
                  "snap": [0], "spring": "snappy",
                  "dismiss": [
                    "to": [["param": "width", "scale": -1], ["param": "width"]],
                    "distance": ["param": "width", "scale": 0.4], "velocity": 800, "event": "dismiss",
                  ],
                ],
              ],
              "distance": [
                "kind": "program", "inputs": ["x"],
                "program": [["op": "input", "a": 0], ["op": "abs", "a": 0]],
              ],
            ],
            "bindings": [
              ["target": "row", "property": "x", "value": "x"],
              [
                "target": "row", "property": "opacity", "value": "distance",
                "map": ["input": [0, ["param": "width"]], "output": [1, 0], "clamp": true],
              ],
            ],
          ]
        ],
      ],
      "bottom-sheet": [
        "version": 1, "parameters": ["height": nil, "backdropOpacity": 0.4],
        "interactions": [
          "sheet": [
            "inputs": ["drag": ["kind": "pan", "target": "panel", "handle": "handle", "axis": "y"]],
            "values": [
              "y": [
                "kind": "drag", "input": "drag", "axis": "y",
                "initial": ["param": "height", "scale": 0.6], "bounds": [0, ["param": "height"]],
                "rubberband": 0.3,
                "release": [
                  "snap": [0, ["param": "height", "scale": 0.6]], "spring": "smooth",
                  "dismiss": [
                    "to": ["param": "height"], "distance": ["param": "height", "scale": 0.25],
                    "velocity": 1200, "event": "dismiss",
                  ],
                ],
              ]
            ],
            "bindings": [
              ["target": "panel", "property": "y", "value": "y"],
              [
                "target": "backdrop", "property": "opacity", "value": "y",
                "map": [
                  "input": [0, ["param": "height"]], "output": [["param": "backdropOpacity"], 0],
                  "clamp": true,
                ],
              ],
            ],
            "events": ["expanded": ["value": "y", "crosses": 1, "direction": "down"]],
          ]
        ],
      ],
    ]
    return JoltMotionDocument(documents[name]!)
  }
  private func drag(
    _ graph: JoltInteractionGraph, _ clock: JoltClock, from start: CGPoint, by step: CGSize,
    steps: Int, velocity: CGSize, frame: Double = 1000.0 / 60
  ) throws {
    var location = start
    graph.panChanged(0, location: start, start: start, velocity: .zero)
    for _ in 0..<steps {
      location.x += step.width
      location.y += step.height
      graph.panChanged(0, location: location, start: start, velocity: velocity)
      try clock.advance(by: frame)
    }
  }
  private func settle(_ clock: JoltClock, frames: Int = 240) throws {
    for _ in 0..<frames { try clock.advance(by: 1000.0 / 60) }
  }

  func testDragSnapRunsWithoutCallingApplicationCode() throws {
    let clock = JoltClock.testClock()
    var calls = 0
    let graph = try JoltInteractionGraph(
      document("drag-snap"), interaction: "card", parameters: ["width": 300], clock: clock)
    try drag(graph, clock, from: .zero, by: .init(width: 6, height: 0), steps: 30, velocity: .init(width: 360, height: 0))
    XCTAssertEqual(try graph.value("x"), 180, accuracy: 0.001)
    graph.panEnded(0, velocity: .init(width: 900, height: 0), cancelled: false)
    try clock.advance(by: 1000.0 / 60)
    calls += graph.events
    XCTAssertGreaterThan(try graph.value("x"), 180, "the release velocity carries the value forward")
    try settle(clock)
    XCTAssertEqual(try graph.value("x"), 300, accuracy: 0.001)
    XCTAssertGreaterThan(graph.frames, 60)
    XCTAssertEqual(graph.events, 0)
    XCTAssertEqual(calls, 0)
    XCTAssertEqual(clock.activeCount, 0, "the clock stops once the value rests")
  }

  func testARestBeforeTheLiftExpiresVelocityButAFreshFlingStillProjects() throws {
    for (delay, stop) in [(0.600, 230.0), (0.020, 460.0)] {
      let clock = JoltClock.testClock()
      let graph = try JoltInteractionGraph(
        document("drag-snap"), interaction: "card", parameters: ["width": 460], clock: clock)
      let velocity = CGSize(width: 600, height: 0)
      let point = CGPoint(x: 184, y: 0)
      graph.panChanged(0, location: point, start: .zero, velocity: velocity, time: 1)
      // A duplicate location must not renew the last movement.
      graph.panChanged(0, location: point, start: .zero, velocity: velocity, time: 1 + delay)
      graph.panEnded(0, velocity: velocity, cancelled: false, time: 1 + delay)
      try settle(clock)
      XCTAssertEqual(try graph.value("x"), stop, accuracy: 0.001)
      XCTAssertEqual(graph.events, 0)
      XCTAssertEqual(clock.activeCount, 0)
    }
  }

  func testSheetDeliversOnlyItsDeclaredEvents() throws {
    let clock = JoltClock.testClock()
    var delivered: [String] = []
    let graph = try JoltInteractionGraph(
      document("bottom-sheet"), interaction: "sheet", parameters: ["height": 640], clock: clock,
      on: [
        "expanded": { _ in delivered.append("expanded") },
        "dismiss": { value in delivered.append("dismiss \(Int(value))") },
      ])
    XCTAssertEqual(try graph.value("y"), 384, accuracy: 0.001)
    try drag(graph, clock, from: .init(x: 0, y: 400), by: .init(width: 0, height: -30), steps: 11, velocity: .init(width: 0, height: -1500))
    graph.panEnded(0, velocity: .init(width: 0, height: -1500), cancelled: false)
    try settle(clock)
    XCTAssertEqual(try graph.value("y"), 0, accuracy: 0.001)
    try drag(graph, clock, from: .init(x: 0, y: 100), by: .init(width: 0, height: 22), steps: 25, velocity: .init(width: 0, height: 900))
    graph.panEnded(0, velocity: .init(width: 0, height: 900), cancelled: false)
    try settle(clock)
    XCTAssertEqual(delivered, ["expanded", "dismiss 640"])
    XCTAssertEqual(graph.events, 2)
    XCTAssertGreaterThan(graph.frames, 100)
  }

  func testAContactStopsAMovingValueAndALiftResumesIt() throws {
    let clock = JoltClock.testClock()
    let graph = try JoltInteractionGraph(
      document("drag-snap"), interaction: "card", parameters: ["width": 300], clock: clock)
    try drag(graph, clock, from: .zero, by: .init(width: 10, height: 0), steps: 10, velocity: .init(width: 600, height: 0))
    graph.panEnded(0, velocity: .init(width: 1200, height: 0), cancelled: false)
    try clock.advance(by: 50)
    let moving = try graph.value("x")
    graph.panChanged(0, location: .init(x: 500, y: 0), start: .init(x: 500, y: 0), velocity: .zero)
    try clock.advance(by: 100)
    XCTAssertEqual(try graph.value("x"), moving, accuracy: 0.001, "a new contact holds the value")
    graph.panEnded(0, velocity: .zero, cancelled: false)
    try settle(clock)
    XCTAssertEqual(try graph.value("x"), 300, accuracy: 0.001, "lifting before a pan resumes the release")
  }

  func testCancellationAndAxisLockReturnWithoutVelocity() throws {
    let clock = JoltClock.testClock()
    let graph = try JoltInteractionGraph(
      document("drag-snap"), interaction: "card", parameters: ["width": 300], clock: clock)
    try drag(graph, clock, from: .zero, by: .init(width: 12, height: 0), steps: 8, velocity: .init(width: 700, height: 0))
    graph.panEnded(0, velocity: .init(width: 700, height: 0), cancelled: true)
    try clock.advance(by: 1000.0 / 60)
    XCTAssertLessThan(try graph.value("x"), 96, "cancellation drops the velocity")
    try settle(clock)
    XCTAssertEqual(try graph.value("x"), 0, accuracy: 0.001)

    graph.panChanged(0, location: .zero, start: .zero, velocity: .zero)
    graph.panChanged(0, location: .init(x: 4, y: 20), start: .zero, velocity: .init(width: 0, height: 900))
    graph.panChanged(0, location: .init(x: 60, y: 30), start: .zero, velocity: .init(width: 900, height: 0))
    try settle(clock, frames: 10)
    XCTAssertEqual(try graph.value("x"), 0, accuracy: 0.001, "a vertical start fails the horizontal pan")
    graph.panEnded(0, velocity: .zero, cancelled: false)

    try drag(graph, clock, from: .zero, by: .init(width: 20, height: 0), steps: 4, velocity: .init(width: 1200, height: 0))
    graph.pause()
    graph.panChanged(0, location: .init(x: 200, y: 0), start: .zero, velocity: .zero)
    try settle(clock)
    XCTAssertEqual(try graph.value("x"), 0, accuracy: 0.001, "pause cancels input and ignores new contacts")
    graph.play()
    graph.dispose()
    XCTAssertEqual(clock.activeCount, 0)
  }

  func testPressFollowsWithItsSpringAndReducedMotionJumps() throws {
    let clock = JoltClock.testClock()
    let graph = try JoltInteractionGraph(document("press"), interaction: "button", clock: clock)
    graph.pressChanged(0, down: true)
    try clock.advance(by: 1000.0 / 60)
    let early = try graph.value("pressed")
    XCTAssertGreaterThan(early, 0)
    XCTAssertLessThan(early, 1)
    try settle(clock)
    XCTAssertEqual(try graph.value("pressed"), 1, accuracy: 0.001)
    XCTAssertEqual(graph.presentation("button").channels.storage[2], 0.94, accuracy: 0.001)
    graph.setAppReducedMotion(true)
    graph.pressChanged(0, down: false)
    try clock.advance(by: 1000.0 / 60)
    XCTAssertEqual(try graph.value("pressed"), 0, accuracy: 0.001)
    XCTAssertEqual(graph.events, 0)
  }

  func testUpdateKeepsTheDraggedPosition() throws {
    let clock = JoltClock.testClock()
    let graph = try JoltInteractionGraph(
      document("swipe-dismiss"), interaction: "row", parameters: ["width": 360], clock: clock)
    try drag(graph, clock, from: .zero, by: .init(width: -10, height: 0), steps: 6, velocity: .init(width: -300, height: 0))
    let held = try graph.value("x")
    try graph.update(parameters: ["width": 200])
    XCTAssertEqual(try graph.value("x"), held, accuracy: 0.001)
    XCTAssertEqual(graph.presentation("row").opacity, 1 - abs(held) / 200, accuracy: 0.001)
    try settle(clock)
    XCTAssertEqual(try graph.value("x"), held, accuracy: 0.001, "update ends the contact where it is")
    XCTAssertThrowsError(try graph.value("missing"))
    XCTAssertThrowsError(try graph.on("missing") { _ in })
    XCTAssertThrowsError(
      try JoltInteractionGraph(
        document("swipe-dismiss"), interaction: "row", parameters: ["width": 1], clock: clock,
        on: ["gone": { _ in }]))
  }

  private func cropper() -> JoltMotionDocument {
    JoltMotionDocument([
      "version": 1,
      "interactions": [
        "photo": [
          "inputs": [
            "zoom": ["kind": "pinch", "target": "photo"],
            "turn": ["kind": "rotate", "target": "photo"],
          ],
          "values": [
            "scale": [
              "kind": "drag", "input": "zoom", "bounds": [1, 4], "rubberband": 0.3,
              "release": ["spring": "smooth"],
            ],
            "angle": [
              "kind": "drag", "input": "turn",
              "release": ["snap": [-90, 0, 90], "spring": "smooth"],
            ],
          ],
          "bindings": [
            ["target": "photo", "property": "scale", "value": "scale"],
            ["target": "photo", "property": "rotate", "value": "angle"],
          ],
          "events": ["turned": ["value": "angle", "on": "settle"]],
        ]
      ],
    ])
  }
  private func divider() -> JoltMotionDocument {
    JoltMotionDocument([
      "version": 1,
      "interactions": [
        "split": [
          "inputs": ["pan": ["kind": "pan", "target": "frame", "axis": "x"]],
          "values": [
            "x": [
              "kind": "drag", "input": "pan", "axis": "x", "start": "pointer", "initial": 150,
              "bounds": [0, 300], "release": ["spring": "smooth"],
            ]
          ],
          "bindings": [["target": "divider", "property": "x", "value": "x"]],
        ]
      ],
    ])
  }

  func testPinchAndRotateMoveTheirValuesTogether() throws {
    let clock = JoltClock.testClock()
    var turned: [Double] = []
    let graph = try JoltInteractionGraph(
      cropper(), interaction: "photo", clock: clock, on: ["turned": { turned.append($0) }])
    for step in 1...10 {
      graph.twoFingersChanged(0, total: 1 + 0.1 * Double(step), velocity: 1)
      graph.twoFingersChanged(1, total: 7 * Double(step), velocity: 120)
      try clock.advance(by: 1000.0 / 60)
    }
    XCTAssertEqual(try graph.value("scale"), 2, accuracy: 0.001)
    XCTAssertEqual(try graph.value("angle"), 70, accuracy: 0.001)
    XCTAssertEqual(graph.presentation("photo").channels.storage[2], 2, accuracy: 0.001)
    XCTAssertEqual(graph.presentation("photo").channels.storage[4], 70, accuracy: 0.001)
    graph.twoFingersEnded(1, velocity: 120, cancelled: false)
    try clock.advance(by: 1000.0 / 60)
    XCTAssertGreaterThan(try graph.velocity("angle"), 0)
    graph.twoFingersChanged(0, total: 12, velocity: 1)
    XCTAssertGreaterThan(try graph.value("scale"), 4, "it stretches past its bound")
    XCTAssertLessThan(try graph.value("scale"), 8)
    graph.twoFingersEnded(0, velocity: .infinity, cancelled: false)
    try settle(clock)
    XCTAssertEqual(try graph.value("scale"), 4, accuracy: 0.001)
    XCTAssertEqual(try graph.value("angle"), 90, accuracy: 0.001)
    XCTAssertEqual(turned.count, 1)
    XCTAssertEqual(clock.activeCount, 0)
    graph.twoFingersChanged(0, total: 0.5, velocity: 0)
    graph.pause()
    try settle(clock)
    XCTAssertEqual(try graph.value("scale"), 4, accuracy: 0.001, "a cancelled pinch goes back")
    graph.twoFingersChanged(0, total: 0.5, velocity: 0)
    XCTAssertEqual(try graph.value("scale"), 4, accuracy: 0.001, "a paused graph takes no input")
    graph.dispose()
  }

  func testAPointerStartJumpsToTheContact() throws {
    let clock = JoltClock.testClock()
    let graph = try JoltInteractionGraph(divider(), interaction: "split", clock: clock)
    let start = CGPoint(x: 540, y: 20)
    graph.panChanged(0, location: start, start: start, velocity: .zero, point: .init(x: 240, y: 20))
    XCTAssertEqual(try graph.value("x"), 240, accuracy: 0.001)
    graph.panChanged(
      0, location: .init(x: 440, y: 20), start: start, velocity: .init(width: -600, height: 0),
      point: .init(x: 140, y: 20))
    XCTAssertEqual(try graph.value("x"), 140, accuracy: 0.001)
    XCTAssertEqual(graph.presentation("divider").channels.storage[0], 140, accuracy: 0.001)
    graph.panEnded(0, velocity: .zero, cancelled: false)
    try settle(clock)
    XCTAssertEqual(try graph.value("x"), 140, accuracy: 0.001)
    XCTAssertEqual(clock.activeCount, 0)
  }

  func testTheApplicationMovesADragValueWithItsSpring() throws {
    let clock = JoltClock.testClock()
    let graph = try JoltInteractionGraph(divider(), interaction: "split", clock: clock)
    try graph.move("x", to: 260)
    XCTAssertEqual(clock.activeCount, 1)
    try clock.advance(by: 100)
    let moving = try graph.value("x")
    XCTAssertGreaterThan(moving, 150)
    XCTAssertLessThan(moving, 260)
    try settle(clock)
    XCTAssertEqual(try graph.value("x"), 260, accuracy: 0.001)
    XCTAssertEqual(clock.activeCount, 0)
    try graph.move("x", to: 900, animated: false)
    XCTAssertEqual(try graph.value("x"), 300, accuracy: 0.001, "the target stays inside the bounds")
    graph.setAppReducedMotion(true)
    try graph.move("x", to: 20)
    try clock.advance(by: 1000.0 / 60)
    XCTAssertEqual(try graph.value("x"), 20, accuracy: 0.001)
    XCTAssertThrowsError(try graph.move("missing", to: 0))
    XCTAssertThrowsError(try graph.move("x", to: .nan))
    XCTAssertThrowsError(try graph.velocity("missing"))
    let button = try JoltInteractionGraph(document("press"), interaction: "button", clock: clock)
    XCTAssertThrowsError(try button.move("pressed", to: 1), "only drag values take a target")
  }

  func testASlotPointIgnoresTheSlotsOwnTransform() throws {
    let clock = JoltClock.testClock()
    let graph = try JoltInteractionGraph(cropper(), interaction: "photo", clock: clock)
    graph.twoFingersChanged(0, total: 2, velocity: 0)
    graph.twoFingersChanged(1, total: 90, velocity: 0)
    let size = CGSize(width: 200, height: 100)
    // The view's top-left corner, drawn at twice the size and a quarter turn.
    let corner = graph.point("photo", .init(x: 200, y: -150), size: size)
    XCTAssertEqual(corner.x, 0, accuracy: 1e-6)
    XCTAssertEqual(corner.y, 0, accuracy: 1e-6)
  }
}
