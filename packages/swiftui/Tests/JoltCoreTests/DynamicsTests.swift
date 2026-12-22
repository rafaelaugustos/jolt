import XCTest

@testable import JoltCore

final class DynamicsTests: XCTestCase {
  private struct Sample: Decodable { let at: Double, position: Double, velocity: Double }
  private struct Value: Decodable { let at: Double, value: Double }
  private struct Channel: Decodable { let property: String, samples: [Value] }
  private struct Recipe: Decodable { let name: String, duration: Double, channels: [Channel] }
  private struct Fixtures: Decodable {
    struct Gravity: Decodable {
      let from: Double, to: Double, acceleration: Double, restitution: Double, velocity: Double
      let duration: Double, samples: [Sample]
    }
    struct Release: Decodable {
      let from: Double, velocity: Double, bounds: [Double], snap: [Double]?
      let friction: Double, rubberband: Bool, to: Double, destination: Double
      let duration: Double, samples: [Sample]
    }
    struct Resistance: Decodable {
      struct Resumed: Decodable { let origin: Double, length: Double }
      let value: Double, shown: Double, resumed: Resumed
    }
    struct Delay: Decodable {
      struct Input: Decodable {
        let type: String?, duration: Double?, delay: Double
        let stiffness: Double?, damping: Double?, mass: Double?
        let acceleration: Double?, restitution: Double?
      }
      let input: Input, samples: [Value]
    }
    struct Circles: Decodable {
      struct Snap: Decodable {
        let points: [[Double]], stiffness: Double, damping: Double, projection: Double
      }
      struct Body: Decodable {
        let x: Double, y: Double, r: Double, m: Double, vx: Double, vy: Double
        let attachment: [Double]?, drag: [Double]?, snap: Snap?
      }
      struct Command: Decodable { let kind: String, values: [Double] }
      struct Frame: Decodable {
        let sleeping: Bool, steps: Int, contacts: Int, bodies: [[Double]]
      }
      let width: Double, height: Double, gravity: [Double], restitution: Double, damping: Double
      let bodies: [Body], springs: [[Double]], commands: [Command], frames: [Frame]
    }
    let gravity: [Gravity], releases: [Release], resistance: [Resistance], delays: [Delay]
    let exits: [Recipe], attentions: [Recipe], circles: [Circles]
  }
  private func fixtures() throws -> Fixtures {
    let url = Bundle.module.url(forResource: "dynamics", withExtension: "json")!
    return try JSONDecoder().decode(Fixtures.self, from: Data(contentsOf: url))
  }

  func testGravityMatchesTheSharedSolver() throws {
    for item in try fixtures().gravity {
      let motion = try JoltGravityMotion(
        from: item.from, to: item.to, velocity: item.velocity, acceleration: item.acceleration,
        restitution: item.restitution)
      XCTAssertEqual(motion.duration, item.duration, accuracy: 1e-6)
      for sample in item.samples {
        let actual = motion.sample(at: sample.at)
        XCTAssertEqual(actual.position, sample.position, accuracy: 1e-6)
        XCTAssertEqual(actual.velocity, sample.velocity, accuracy: 1e-6)
      }
      let scalar = try JoltScalarMotion(
        from: item.from, to: item.to, velocity: item.velocity,
        transition: .gravity(acceleration: item.acceleration, restitution: item.restitution))
      XCTAssertEqual(scalar.duration, motion.duration)
      XCTAssertEqual(scalar.sample(at: 90), motion.sample(at: 90))
    }
    XCTAssertThrowsError(try JoltTransition.gravity(acceleration: 0))
    XCTAssertThrowsError(try JoltTransition.gravity(restitution: 1))
    XCTAssertThrowsError(try JoltGravityMotion(from: 0, to: 280, restitution: 0.999))
  }

  func testDragReleasesMatchTheSharedSolver() throws {
    let spring = try JoltTransition.spring(milliseconds: 500, bounce: 0)
    for item in try fixtures().releases {
      let bounds = item.bounds[0]...item.bounds[1]
      let landing = JoltDragPhysics.projection(
        from: item.from, velocity: item.velocity, friction: item.friction)
      let target = item.snap?.min { abs($0 - landing) < abs($1 - landing) }
      XCTAssertEqual(target ?? JoltDragPhysics.clamp(landing, bounds), item.destination, accuracy: 1e-9)
      let motion = try JoltDragMotion(
        from: item.from, velocity: item.velocity, bounds: bounds, target: target,
        friction: item.friction, rubberband: item.rubberband, transition: spring)
      XCTAssertEqual(motion.to, item.to, accuracy: 1e-9)
      XCTAssertEqual(motion.duration, item.duration, accuracy: 1)
      for sample in item.samples where sample.at < min(motion.duration, item.duration) - 1 {
        let actual = motion.sample(at: sample.at)
        XCTAssertEqual(actual.position, sample.position, accuracy: 1e-6, "\(item.from) \(sample.at)")
        XCTAssertEqual(actual.velocity, sample.velocity, accuracy: 0.05, "\(item.from) \(sample.at)")
      }
    }
  }

  func testResistanceMatchesAndResumesWithoutAJump() throws {
    for item in try fixtures().resistance {
      let shown = JoltDragPhysics.resist(item.value, -100...100, length: 320)
      XCTAssertEqual(shown, item.shown, accuracy: 1e-9)
      let resumed = JoltDragPhysics.resume(shown, -100...100, length: 320)
      XCTAssertEqual(resumed.origin, item.resumed.origin, accuracy: 1e-9)
      XCTAssertEqual(resumed.length, item.resumed.length, accuracy: 1e-9)
      XCTAssertEqual(
        JoltDragPhysics.resist(resumed.origin, -100...100, length: resumed.length), shown,
        accuracy: 1e-9)
    }
  }

  func testDelayHoldsTheStartOnEveryKind() throws {
    for item in try fixtures().delays {
      let input = item.input
      let transition: JoltTransition =
        switch input.type {
        case "spring":
          try .spring(mass: input.mass!, stiffness: input.stiffness!, damping: input.damping!)
        case "gravity":
          try .gravity(acceleration: input.acceleration!, restitution: input.restitution!)
        default: try .tween(milliseconds: input.duration!, ease: .easeOut)
        }
      let motion = try JoltScalarMotion(
        from: 10, to: 210, transition: transition.delay(input.delay))
      for sample in item.samples {
        XCTAssertEqual(motion.sample(at: sample.at).position, sample.value, accuracy: 1e-4)
      }
      XCTAssertEqual(motion.sample(at: input.delay / 2).velocity, 0)
    }
    XCTAssertThrowsError(try JoltTransition.spring(.smooth).delay(-1))
    XCTAssertThrowsError(try JoltTransition.spring(.smooth).delay(.nan))
    let recipe = JoltPreset.fadeInUp.recipe(try .init(delay: 120))
    XCTAssertEqual(recipe.transformTransition.delay, 120)
    XCTAssertEqual(recipe.opacityTransition.delay, 120)
    XCTAssertEqual(recipe.transformTransition.kind, JoltTransition.spring(.smooth).kind)
  }

  func testAttentionPresetsMatchTheSharedKeyframes() throws {
    let recipes = try fixtures().attentions
    XCTAssertEqual(recipes.map(\.name), JoltAttention.allCases.map(\.rawValue))
    for recipe in recipes {
      let motion = try JoltAttentionMotion(JoltAttention(rawValue: recipe.name)!)
      XCTAssertEqual(motion.duration, recipe.duration)
      XCTAssertEqual(motion.moves, recipe.name != "flash")
      for channel in recipe.channels {
        for sample in channel.samples {
          let pose = motion.pose(at: sample.at)
          let actual: Double =
            switch channel.property {
            case "x": pose.x
            case "y": pose.y
            case "rotate": pose.rotate
            case "opacity": pose.opacity
            case "scaleY": pose.scaleY
            default: pose.scaleX
            }
          XCTAssertEqual(
            actual, sample.value, accuracy: 1e-4, "\(recipe.name) \(channel.property) \(sample.at)")
        }
      }
      XCTAssertEqual(motion.pose(at: 0), .identity)
    }
    let slow = try JoltAttentionMotion(.shake, milliseconds: 1000)
    XCTAssertEqual(slow.pose(at: 300), try JoltAttentionMotion(.shake).pose(at: 150))
    XCTAssertThrowsError(try JoltAttentionMotion(.shake, milliseconds: 0))
  }

  func testPopOutPassesItsStartBeforeItLeaves() throws {
    for recipe in try fixtures().exits {
      let preset = JoltPreset(rawValue: recipe.name)!
      for channel in recipe.channels {
        let transition =
          channel.property == "opacity" ? preset.opacityTransition : preset.transformTransition
        let motion = try JoltScalarMotion(
          from: 1, to: channel.property == "opacity" ? 0 : preset.pose(active: true).scaleX,
          transition: transition)
        XCTAssertEqual(motion.duration, recipe.duration)
        for sample in channel.samples {
          XCTAssertEqual(
            motion.sample(at: sample.at).position, sample.value, accuracy: 1e-4,
            "\(recipe.name) \(channel.property) \(sample.at)")
        }
      }
    }
    XCTAssertThrowsError(try JoltTransition.segments(milliseconds: 100, stops: []))
    XCTAssertThrowsError(
      try JoltTransition.segments(
        milliseconds: 100, stops: [.init(0, at: 0), .init(0.5, at: 1)]))
  }

  func testCircleWorldMatchesTheSharedKernel() throws {
    let sessions = try fixtures().circles
    XCTAssertTrue(sessions.contains { $0.frames.last?.sleeping == true })
    for item in sessions {
      let world = try JoltCircleWorld(
        count: item.bodies.count, width: item.width, height: item.height)
      world.configure(
        gravityX: item.gravity[0], gravityY: item.gravity[1], restitution: item.restitution,
        damping: item.damping)
      for (index, body) in item.bodies.enumerated() {
        world.shape(index, radius: body.r, mass: body.m)
        world.place(index, x: body.x, y: body.y, vx: body.vx, vy: body.vy)
        if let a = body.attachment {
          world.attach(index, x: a[0], y: a[1], length: a[2], stiffness: a[3], damping: a[4])
        }
        if let d = body.drag { world.springDrag(index, length: d[0], stiffness: d[1], damping: d[2]) }
        if let snap = body.snap {
          world.snapPoints(
            index, snap.points.map { ($0[0], $0[1]) }, stiffness: snap.stiffness,
            damping: snap.damping, projection: snap.projection)
        }
      }
      for (slot, spring) in item.springs.enumerated() {
        world.spring(
          slot, from: Int(spring[0]), to: Int(spring[1]), length: spring[2], stiffness: spring[3],
          damping: spring[4])
      }
      for (at, (command, frame)) in zip(item.commands, item.frames).enumerated() {
        let n = command.values
        switch command.kind {
        case "step": world.advance(Int(n[0]))
        case "drag": world.drag(Int(n[0]), x: n[1], y: n[2])
        case "release": world.release(Int(n[0]), vx: n[1], vy: n[2])
        case "cancel": world.cancel(Int(n[0]))
        case "snap": world.snap(Int(n[0]), to: Int(n[1]))
        default: world.resize(width: n[0], height: n[1])
        }
        XCTAssertEqual(world.sleeping, frame.sleeping, "\(at) \(command.kind)")
        XCTAssertEqual(world.steps, frame.steps, "\(at) \(command.kind)")
        XCTAssertEqual(world.contacts, frame.contacts, "\(at) \(command.kind)")
        for (index, expected) in frame.bodies.enumerated() {
          let body = world[index]
          for (actual, value) in zip([body.x, body.y, body.vx, body.vy], expected) {
            XCTAssertEqual(actual, value, accuracy: 1e-6, "\(at) \(command.kind) body \(index)")
          }
        }
      }
    }
  }

  func testGridDestinationsUseTheNearestCell() throws {
    let grid = try JoltReorderGridGeometry(
      count: 8, columns: 3, width: 320, cellHeight: 80, spacing: 10)
    XCTAssertEqual(grid.cellWidth, 100)
    for index in 0..<8 {
      let center = grid.center(of: index)
      XCTAssertEqual(grid.destination(x: center.x + 20, y: center.y - 20), index)
    }
    XCTAssertEqual(grid.center(of: 4).x, 160)
    XCTAssertEqual(grid.center(of: 4).y, 130)
    XCTAssertEqual(grid.destination(x: -400, y: -400), 0)
    XCTAssertEqual(grid.destination(x: 290, y: 900), 7, "past a short last row")
    XCTAssertEqual(grid.destination(x: 290, y: 170), 5, "the empty cell belongs to the row above")
    XCTAssertEqual(grid.destination(x: 105, y: 40), 0, "a tie keeps the first cell")
    XCTAssertNil(grid.destination(x: .nan, y: 0))
    XCTAssertThrowsError(
      try JoltReorderGridGeometry(count: 8, columns: 0, width: 320, cellHeight: 80, spacing: 10))
  }
}
