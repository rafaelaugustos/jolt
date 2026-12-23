import JoltSwiftUI
import SwiftUI

struct PhysicsLab: View {
  private static let size = CGSize(width: 340, height: 440)
  private static let corners = [
    CGPoint(x: 44, y: 396), .init(x: 296, y: 396), .init(x: 296, y: 130),
  ]
  private static let line = JoltPhysicsLine(color: .white.opacity(0.5), width: 2)
  private static let radii = ["swing": 30.0, "pull": 34, "snap": 26, "a": 24, "b": 40, "c": 20]
  @StateObject private var world = try! JoltPhysicsWorld(
    size: size,
    bodies: [
      .init(
        "swing", radius: 30, x: 80, y: 120, velocity: .init(dx: 220, dy: 0),
        attachment: .init(anchor: .init(x: 110, y: 0), length: 110, line: line)),
      .init("pull", radius: 34, x: 210, y: 70, mass: 1.4, drag: .spring(line: line)),
      .init("snap", radius: 26, x: 44, y: 396, snap: .init(corners)),
      .init("a", radius: 24, x: 290, y: 60),
      .init("b", radius: 40, x: 170, y: 220, mass: 2),
      .init("c", radius: 20, x: 260, y: 200, mass: 0.6),
    ],
    links: [.init("rope", from: "a", to: "c", length: 70, stiffness: 160, damping: 8, line: line)],
    damping: 1.5)
  private let colors: [String: Color] = [
    "swing": .cyan, "pull": .orange, "snap": LabFrame<EmptyView>.accent, "a": .pink, "b": .indigo,
    "c": .pink,
  ]
  var body: some View {
    LabFrame(title: "PHYSICS", headline: "Circles that push back.") {
      JoltPhysicsBoard(world) { id in
        Circle().fill(colors[id] ?? .white)
          .overlay(Text(id).font(.caption2.bold()).foregroundStyle(.black.opacity(0.7)))
          .accessibilityElement().accessibilityLabel(id).accessibilityIdentifier("body-" + id)
      }
      .background {
        ZStack {
          RoundedRectangle(cornerRadius: 20).fill(.white.opacity(0.05))
          ForEach(Self.corners, id: \.x) { point in
            Circle().stroke(LabFrame<EmptyView>.accent.opacity(0.5), style: .init(dash: [4, 4]))
              .frame(width: 58, height: 58).position(point)
          }
        }.environment(\.layoutDirection, .leftToRight)
      }
      .frame(width: Self.size.width, height: Self.size.height)
      .accessibilityElement(children: .contain).accessibilityIdentifier("physics-board")
      HStack {
        Button("Kick") {
          for id in ["b", "pull"] { try? world.impulse(id, .init(dx: -500, dy: -1300)) }
        }.accessibilityIdentifier("physics-kick")
        Button("Corner") { try? world.snap("snap", to: 2) }
          .accessibilityIdentifier("physics-corner")
        Button(world.paused ? "Play" : "Pause") { world.paused ? world.play() : world.pause() }
          .accessibilityIdentifier("physics-pause")
        Button("Reset") {
          world.reset()
          try? world.snap("snap", to: 0)
        }.accessibilityIdentifier("physics-reset")
      }.buttonStyle(.bordered).onAppear { try? world.snap("snap", to: 0) }
      Text(world.status.rawValue).font(.system(.caption, design: .monospaced))
        .foregroundStyle(.secondary).accessibilityIdentifier("physics-status")
    }
  }
}
