import JoltSwiftUI
import SwiftUI

struct SceneLab: View {
  static let scene = try! JoltScene(
    JoltMotionDocument(
      json: """
        {
          "version": 1,
          "curves": { "enter": { "type": "spring", "duration": 620, "bounce": 0.32 } },
          "sequences": { "intro": { "steps": [
            { "target": "card", "motion": {
                "keyframes": { "x": [-150, 0], "rotate": [-24, 0], "opacity": [0, 1] },
                "transition": "enter", "properties": { "opacity": { "duration": 240 } } } },
            { "target": "chips", "at": "-220", "motion": {
                "keyframes": { "y": [46, 0], "scale": [0.3, 1], "opacity": [0, 1] },
                "transition": "enter", "stagger": 110 } },
            { "target": "dot", "at": 260, "motion": {
                "keyframes": { "opacity": [1, 1], "backgroundColor": ["#59c9ff", "#ff7ab8"] },
                "path": "M -120 -62 C -40 -130 60 10 120 -62", "transition": { "duration": 1500, "ease": "easeInOut" } } },
            { "target": "card", "at": "+150", "motion": {
                "keyframes": { "scale": [1, 1.16, 1], "backgroundColor": ["#dbff7a", "#ffffff", "#dbff7a"] },
                "transition": { "duration": 520 } } }
          ] } }
        }
        """),
    nodes: [
      "card": ["opacity": 0], "chip-0": ["opacity": 0], "chip-1": ["opacity": 0],
      "chip-2": ["opacity": 0], "dot": ["opacity": 0],
    ],
    targets: ["chips": ["chip-0", "chip-1", "chip-2"]])
  @State private var time = 0.0
  @State private var play: (start: Date, from: Double, direction: Double)?
  private func position(_ date: Date) -> Double {
    guard let play else { return time }
    let moved = play.from + date.timeIntervalSince(play.start) * 1000 * play.direction
    return min(Self.scene.duration, max(0, moved))
  }
  private func run(_ direction: Double) {
    play = (Date(), direction > 0 ? 0 : Self.scene.duration, direction)
  }
  var body: some View {
    LabFrame(title: "SCENES", headline: "Any instant, in any order.") {
      TimelineView(.animation(paused: play == nil)) { context in
        let now = position(context.date)
        VStack(alignment: .leading, spacing: 14) {
          SceneStage(frame: Self.scene.sample(at: now)).frame(height: 250)
          Text(verbatim: "\(Int(now.rounded())) of \(Int(Self.scene.duration)) ms")
            .font(.callout.monospacedDigit()).accessibilityIdentifier("scene-status")
          Slider(
            value: Binding(
              get: { now },
              set: {
                play = nil
                time = $0
              }), in: 0...Self.scene.duration
          ).tint(LabFrame<EmptyView>.accent).accessibilityIdentifier("scene-slider")
        }
        .onChange(of: now) { _, value in
          guard let play, value == (play.direction > 0 ? Self.scene.duration : 0) else { return }
          time = value
          self.play = nil
        }
      }
      HStack {
        Button("Play") { run(1) }.accessibilityIdentifier("scene-play")
        Button("Reverse") { run(-1) }.accessibilityIdentifier("scene-reverse")
      }.buttonStyle(.bordered)
      LabSection(title: "Six frames of the same scene") {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
          ForEach(1..<7) { index in
            SceneStage(frame: Self.scene.sample(at: Self.scene.duration * Double(index) / 9))
              .frame(width: 340, height: 250).scaleEffect(0.31).frame(width: 105, height: 78)
          }
        }
      }.accessibilityElement(children: .ignore).accessibilityLabel("Filmstrip")
    }
  }
}
private struct SceneStage: View {
  let frame: JoltSceneFrame
  private func paint(_ node: String) -> Color {
    frame[node]?.colors["backgroundColor"].map { Color($0) } ?? LabFrame<EmptyView>.accent
  }
  var body: some View {
    ZStack {
      RoundedRectangle(cornerRadius: 18).fill(.white.opacity(0.06))
      RoundedRectangle(cornerRadius: 22).fill(paint("card")).frame(width: 150, height: 92)
        .overlay(Text("Jolt").font(.title2.bold()).foregroundStyle(.black))
        .joltFrame(frame["card"])
      Circle().fill(paint("dot")).frame(width: 22, height: 22).joltFrame(frame["dot"])
      HStack(spacing: 14) {
        ForEach(0..<3) { index in
          Capsule().fill([Color.cyan, .orange, .pink][index]).frame(width: 66, height: 26)
            .joltFrame(frame["chip-\(index)"])
        }
      }.offset(y: 88)
    }.clipShape(RoundedRectangle(cornerRadius: 18))
  }
}
