import JoltSwiftUI
import SwiftUI

@MainActor private final class BadgeModel: ObservableObject {
  let scope = JoltScope(), clock = JoltClock()
  let lift, radius, width, pigment: JoltMotionValue
  let color: JoltColorValue
  @Published private(set) var wideBorderReady = false
  init() {
    lift = try! scope.value(0, clock: clock)
    radius = try! scope.value(9, clock: clock)
    width = try! scope.value(2, clock: clock)
    pigment = try! scope.value(0, clock: clock)
    color = try! scope.retain(
      JoltColorValue(pigment, from: .init(argb: 0xff01_8479), to: .init(argb: 0xff74_2ffe)))
  }
  func start(reduced: Bool) {
    try? lift.set(0)
    try? lift.animate(
      to: -34, transition: .tween(milliseconds: 700, ease: .easeInOut),
      repetition: .reverse, reducedMotion: reduced)
  }
  func border(_ large: Bool, reduced: Bool) {
    // The status describes the request. Keep a separate, nonvisual identifier
    // for the actual hit shape, including half speed and reduced motion.
    wideBorderReady = false
    var pending = 3
    let arrived: @MainActor (Bool) -> Void = { [weak self] finished in
      guard finished, large else { return }
      pending -= 1
      if pending == 0 { self?.wideBorderReady = true }
    }
    try? radius.animate(to: large ? 44 : 9, reducedMotion: reduced, completion: arrived)
    try? width.animate(to: large ? 10 : 2, reducedMotion: reduced, completion: arrived)
    try? pigment.animate(
      to: large ? 1 : 0, transition: .spring(.snappy).haptic(.medium), reducedMotion: reduced,
      completion: arrived)
  }
}
private struct BadgePreview: View {
  @ObservedObject var lift: JoltMotionValue
  let model: BadgeModel
  @Binding var taps: Int
  var body: some View {
    Button {
      taps += 1
    } label: {
      ZStack {
        Color(red: 0.85, green: 0.96, blue: 0.92)
        Image(systemName: "leaf.fill").font(.system(size: 46)).foregroundStyle(.teal)
      }
      .frame(width: 155, height: 100).joltBorder(
        radius: model.radius, width: model.width, color: model.color)
    }.buttonStyle(.plain).accessibilityLabel("Leaf").accessibilityIdentifier("badge-surface")
      .offset(y: lift.value)
  }
}
struct BorderHitLab: View {
  @StateObject private var model = BadgeModel()
  @State private var result = "Ready"
  var body: some View {
    VStack {
      ZStack {
        Button { result = "Canvas" } label: {
          Rectangle().fill(.gray.opacity(0.2)).frame(width: 260, height: 220)
        }.accessibilityLabel("Canvas")
        Button { result = "Tile" } label: {
          Color.teal.frame(width: 200, height: 200)
        }
        .joltBorder(radius: model.radius, width: model.width, color: model.color)
        .accessibilityLabel("Rounded tile").accessibilityIdentifier("rounded-tile")
      }.buttonStyle(.plain)
      Text(result).accessibilityIdentifier("hit-result")
    }.onAppear { try? model.radius.set(100) }
  }
}

struct BadgeStudio: View {
  @StateObject private var model = BadgeModel()
  @State private var result = "Ready"
  @State private var taps = 0
  @State private var large = false
  @State private var reduced = false
  var body: some View {
    VStack(spacing: 16) {
      Text("Contour").font(.largeTitle.bold())
      Text("A floating leaf with a responsive border.").foregroundStyle(.secondary)
      BadgePreview(lift: model.lift, model: model, taps: $taps).frame(height: 170)
      HStack {
        Button("Float") {
          model.start(reduced: reduced)
          result = reduced ? "Rest" : "Floating"
        }.accessibilityIdentifier("badge-start")
        Button("Pause") {
          model.lift.pause()
          result = "Paused"
        }.accessibilityIdentifier("badge-pause")
        Button("Resume") {
          model.lift.play()
          result = "Floating"
        }.accessibilityIdentifier("badge-play")
        Button("Half speed") {
          try? model.clock.setTimeScale(0.5)
          model.start(reduced: reduced)
          result = "Half speed"
        }.accessibilityIdentifier("badge-half")
      }
      HStack {
        Button("Change border") {
          large.toggle()
          model.border(large, reduced: reduced)
          result = large ? "Wide border" : "Thin border"
        }.accessibilityIdentifier(model.wideBorderReady ? "badge-border-wide" : "badge-border")
        Button("Haptic") {
          let feedback = JoltHaptic.perform(.medium, reducedMotion: reduced)
          result = feedback.backend.rawValue + " · " + feedback.status.rawValue
        }.accessibilityIdentifier("badge-haptic")
      }
      Toggle("Reduce motion", isOn: $reduced).fixedSize().accessibilityIdentifier("badge-reduce")
        .onChange(of: reduced) { _, on in
          if on {
            model.start(reduced: true)
            result = "Rest"
          }
        }
      Text(result + " · taps " + String(taps)).font(.callout.monospacedDigit())
        .accessibilityIdentifier("badge-status")
    }.padding(16).buttonStyle(.bordered).joltScope(model.scope)
  }
}

#if os(iOS)
  struct ComposerStudio: View {
    @State private var text = ""
    @State private var watching = false
    @State private var avoids = false
    @State private var state = JoltKeyboardState.hidden
    @FocusState private var editing: Bool
    var body: some View {
      VStack(alignment: .leading, spacing: 16) {
        Text("Field notes").font(.largeTitle.bold())
        TextField("Write a note", text: $text).textFieldStyle(.roundedBorder).focused($editing)
          .accessibilityIdentifier("composer-field")
        HStack {
          Button("Measure") { watching.toggle() }.accessibilityIdentifier("composer-watch")
          Button("Hide") { editing = false }.accessibilityIdentifier("composer-hide")
          Button("Safe area") { avoids.toggle() }.accessibilityIdentifier("composer-safe")
        }
        Spacer()
        Text("Overlap " + String(Int(state.overlap)) + " pt")
          .font(.callout.monospacedDigit()).accessibilityIdentifier("composer-status")
          .padding().background(.teal.opacity(0.2), in: Capsule())
          .joltFollowKeyboard(gap: 8)
      }.padding().frame(maxWidth: .infinity)
        .background { if watching { Color.clear.joltKeyboard { state = $0 } } }
        .ignoresSafeArea(avoids ? [] : .keyboard, edges: .bottom)
        .buttonStyle(.bordered)
    }
  }
#endif

private struct RefreshContent: View {
  @ObservedObject var header: JoltScrollHeaderController
  @ObservedObject var refresh: JoltHeaderRefresh
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        Button("Refresh") { refresh.start() }.accessibilityIdentifier("refresh-go")
        Button("Violet") { refresh.tint = .purple }.accessibilityIdentifier("refresh-color")
        Button("Hide ring") { refresh.tint = nil }.accessibilityIdentifier("refresh-hide")
      }.buttonStyle(.bordered)
      JoltScrollHeader(controller: header) {
        Rectangle().fill(.teal.gradient)
      } title: {
        Text("Weekend walks").font(.largeTitle.bold()).foregroundStyle(.white).padding()
      } toolbar: {
        Color.teal
      } compactTitle: {
        Text("Walks")
      } section: {
        EmptyView()
      } content: {
        ForEach(0..<22, id: \.self) { i in
          HStack {
            Image(systemName: "leaf")
            Text("Trail " + String(i + 1))
            Spacer()
          }.padding()
        }
      }.accessibilityIdentifier("refresh-scroll")
    }
  }
}
@MainActor private final class RefreshLabModel: ObservableObject {
  @Published var visits = 0
  let scope = JoltScope()
  private(set) var header: JoltScrollHeaderController!
  var refresh: JoltHeaderRefresh { header.refresh! }
  init() {
    let refresh = try! JoltHeaderRefresh(
      threshold: 64, tint: .teal,
      announcements: ("Refreshing trails", "Trails updated"),
      action: { @MainActor [weak self] in
        try? await Task.sleep(nanoseconds: 1_800_000_000)
        if !Task.isCancelled { self?.visits += 1 }
      })
    header = try! scope.retain(
      JoltScrollHeaderController(geometry: .init(expanded: 140, minimum: 48), refresh: refresh))
  }
}
struct RefreshStudio: View {
  @StateObject private var model = RefreshLabModel()
  var body: some View {
    VStack(alignment: .leading) {
      Text("Updates " + String(model.visits)).font(.callout.monospacedDigit())
        .accessibilityIdentifier("refresh-count")
      RefreshContent(header: model.header, refresh: model.refresh)
    }.padding().joltScope(model.scope)
  }
}
