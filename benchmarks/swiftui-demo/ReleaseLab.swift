import JoltSwiftUI
import SwiftUI

struct LabFrame<Content: View>: View {
  let title: String, headline: String
  @ViewBuilder let content: Content
  static var accent: Color { Color(red: 0.86, green: 1, blue: 0.48) }
  static var surface: Color { Color(red: 0.06, green: 0.08, blue: 0.12) }
  private var rightToLeft: Bool { ProcessInfo.processInfo.arguments.contains("--rtl") }
  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      Text("JOLT · " + title).font(.caption.bold()).tracking(2).foregroundStyle(Self.accent)
      Text(headline).font(.system(size: 26, weight: .bold, design: .rounded))
      content
    }
    .padding(18)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .background(Self.surface).preferredColorScheme(.dark)
    .environment(\.layoutDirection, rightToLeft ? .rightToLeft : .leftToRight)
  }
}
struct LabSection<Content: View>: View {
  let title: String
  @ViewBuilder let content: Content
  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title.uppercased()).font(.caption2.bold()).tracking(1.5).foregroundStyle(.secondary)
      content
    }
  }
}

struct ReleaseLab: View {
  static let stops = [0.0, 80, 160, 240]
  @StateObject private var drag = try! JoltDragModel(
    bounds: .init(x: 0...240, y: 0...0), snaps: stops.map { .init(x: $0, y: 0) }, axis: .x,
    rubberband: true)
  @State private var dropped = false
  @State private var shown = true
  @State private var attention = JoltAttention.shake
  @State private var plays = 0
  private let accent = LabFrame<EmptyView>.accent
  var body: some View {
    LabFrame(title: "RELEASES", headline: "Flick, drop, stagger, call.") {
      LabSection(title: "Velocity picks the stop") {
        ZStack(alignment: .leading) {
          Capsule().fill(.white.opacity(0.08)).frame(width: 304, height: 64)
            .accessibilityElement().accessibilityIdentifier("release-track")
          ForEach(Self.stops, id: \.self) { stop in
            Circle().fill(.white.opacity(0.3)).frame(width: 6, height: 6).offset(x: stop + 29)
          }
          RoundedRectangle(cornerRadius: 16).fill(accent).frame(width: 64, height: 64)
            .overlay(Image(systemName: "hand.draw.fill").foregroundStyle(.black))
            .accessibilityElement().accessibilityLabel("Stop card")
            .joltDrag(drag).accessibilityIdentifier("release-card")
        }.frame(maxWidth: .infinity)
        ReleasePosition(drag: drag)
      }
      LabSection(title: "Gravity") {
        ZStack(alignment: .topLeading) {
          RoundedRectangle(cornerRadius: 18).fill(.white.opacity(0.05))
          ForEach(0..<4) { index in
            Circle().fill([accent, .cyan, .orange, .pink][index]).frame(width: 40, height: 40)
              .joltMotion(
                to: dropped ? try! JoltPose(y: 120) : .identity,
                transition: try! .gravity(restitution: 0.35 + 0.12 * Double(index))
                  .delay(Double(index) * 90)
              )
              .offset(x: 28 + Double(index) * 74)
          }
        }.frame(height: 160)
        Button(dropped ? "Lift" : "Drop") { dropped.toggle() }
          .accessibilityIdentifier("release-drop")
      }
      LabSection(title: "Delay and popOut") {
        HStack(spacing: 10) {
          ForEach(0..<4) { index in
            RoundedRectangle(cornerRadius: 14).fill(.indigo).frame(height: 56)
              .overlay(Text("\(index + 1)").font(.headline))
              .joltPreset(
                shown ? .popIn : .popOut, active: true,
                parameters: try! .init(delay: Double(index) * 80))
          }
        }
        Button(shown ? "Pop out" : "Pop in") { shown.toggle() }
          .accessibilityIdentifier("release-pop")
      }
      LabSection(title: "Attention") {
        HStack(spacing: 14) {
          Image(systemName: "bell.fill").font(.title2).foregroundStyle(.black)
            .frame(width: 64, height: 64).background(accent, in: RoundedRectangle(cornerRadius: 18))
            .joltAttention(attention, trigger: plays)
          LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: 6) {
            ForEach(JoltAttention.allCases, id: \.self) { name in
              Button(name.rawValue) {
                attention = name
                plays += 1
              }.font(.caption).lineLimit(1).accessibilityIdentifier("attention-" + name.rawValue)
            }
          }
        }
        Text("\(attention.rawValue) · \(plays)").font(.system(.caption, design: .monospaced))
          .foregroundStyle(.secondary).accessibilityIdentifier("attention-status")
      }
    }.buttonStyle(.bordered)
  }
}
private struct ReleasePosition: View {
  @ObservedObject var drag: JoltDragModel
  var body: some View {
    Text("Card at \(Int(drag.position.x.rounded())) pt")
      .font(.system(.caption, design: .monospaced)).foregroundStyle(.secondary)
      .accessibilityIdentifier("release-position")
  }
}
