import JoltCore
import SwiftUI

/// The item under the finger. Only its floating copy observes it, so a move does not rebuild the
/// collection.
@MainActor private final class ReorderLift: ObservableObject {
  @Published var key: String?
  @Published var center = CGPoint.zero
  @Published var raised = false
  var size = CGSize.zero
  var origin = CGPoint.zero
  var pointer: CGPoint?
  /// The content's frame in the viewport; it moves when the collection scrolls.
  var content = CGRect.zero
  var epoch = 0
}

/// A horizontal list, a grid or a vertical list whose items are dragged as a whole: after a long
/// press on iOS, at once with a mouse on macOS. The model's `layout` places the items. Horizontal
/// order and grid columns follow the layout direction.
public struct JoltReorderCollection<Item: View>: View {
  @ObservedObject private var model: JoltReorderModel
  private let item: (String) -> Item
  private let accessibility: JoltReorderAccessibility
  private let longPress: Double
  @State private var lift = ReorderLift()
  @State private var hidden: String?
  @State private var space = UUID()
  @State private var edges: JoltObservation?
  @GestureState private var held = false
  @JoltSceneActivity private var sceneActive
  @Environment(\.isEnabled) private var enabled
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  @Environment(\.layoutDirection) private var direction

  /// `longPress` is in milliseconds, 150...2000, and applies to touch.
  public init(
    _ model: JoltReorderModel, accessibility: JoltReorderAccessibility = .init(),
    longPress: Double = 350, @ViewBuilder item: @escaping (String) -> Item
  ) {
    self.model = model
    self.accessibility = accessibility
    self.longPress = longPress.isFinite ? min(2000, max(150, longPress)) : 350
    self.item = item
  }

  private var horizontal: Bool { model.layout == .horizontal }
  private var mirrored: Bool { direction == .rightToLeft }

  /// Between the viewport's points, where x grows to the right, and the content's logical ones.
  private func logical(_ point: CGPoint) -> CGPoint {
    let content = lift.content
    return .init(
      x: mirrored ? content.maxX - point.x : point.x - content.minX, y: point.y - content.minY)
  }
  private func center(of index: Int) -> CGPoint? {
    let content = lift.content
    guard let frame = model.frame(at: index, content: content.size) else { return nil }
    return .init(
      x: mirrored ? content.maxX - frame.midX : content.minX + frame.midX,
      y: content.minY + frame.midY)
  }

  private func begin(_ key: String) {
    guard enabled, sceneActive, let index = model.keys.firstIndex(of: key),
      let frame = model.frame(at: index, content: lift.content.size), let center = center(of: index)
    else { return }
    model.begin(key)
    guard model.active == key else { return }
    lift.epoch += 1
    lift.size = frame.size
    lift.origin = center
    lift.center = center
    lift.pointer = nil
    lift.key = key
    hidden = key
    withAnimation(reduced ? nil : .easeOut(duration: 0.15)) { lift.raised = true }
  }
  private func drag(_ translation: CGSize, at pointer: CGPoint, viewport: CGSize) {
    guard model.active != nil else { return }
    lift.center = .init(
      x: lift.origin.x + translation.width, y: lift.origin.y + translation.height)
    lift.pointer = pointer
    hover()
    let along = horizontal ? (mirrored ? viewport.width - pointer.x : pointer.x) : pointer.y
    model.trackEdge(along, length: horizontal ? viewport.width : viewport.height)
  }
  private func hover() {
    guard model.active != nil, lift.pointer != nil else { return }
    model.hover(logical(lift.center), width: lift.content.width)
  }
  private func drop() {
    guard model.active != nil, let index = model.destination, let center = center(of: index) else {
      return model.cancel()
    }
    let epoch = lift.epoch
    model.end()
    guard !reduced else { return land(epoch) }
    withAnimation(.spring(duration: 0.3, bounce: 0.1), completionCriteria: .logicallyComplete) {
      lift.center = center
      lift.raised = false
    } completion: {
      land(epoch)
    }
  }
  private func land(_ epoch: Int) {
    guard lift.epoch == epoch else { return }
    lift.key = nil
    lift.raised = false
    hidden = nil
  }
  private func step(_ key: String, _ offset: Int) {
    guard let index = model.keys.firstIndex(of: key) else { return }
    model.move(key, to: index + offset)
  }
  private func synchronize() {
    if enabled && sceneActive { model.resume() } else { model.suspend() }
  }

  /// Brings the next item past an edge into view, one row or item per tick of the model's clock.
  private func scroll(_ proxy: ScrollViewProxy, viewport: CGSize, toward step: Int) -> Bool {
    let content = lift.content
    let length = horizontal ? viewport.width : viewport.height
    let start = horizontal
      ? (mirrored ? content.maxX - viewport.width : -content.minX) : -content.minY
    guard
      let next = model.clipped(
        past: start, length: length, toward: step, width: content.width)
    else { return false }
    let far = (step > 0) != (horizontal && mirrored)
    let anchor = horizontal
      ? UnitPoint(x: far ? 1 : 0, y: 0.5) : UnitPoint(x: 0.5, y: far ? 1 : 0)
    withAnimation(reduced ? nil : .linear(duration: 0.12)) {
      proxy.scrollTo(model.preview[next], anchor: anchor)
    }
    return true
  }
  private func connect(_ proxy: ScrollViewProxy, _ viewport: CGSize) {
    edges?.dispose()
    edges = try? model.connectEdgeScroll { step in
      scroll(proxy, viewport: viewport, toward: step)
    }
  }

  private func gesture(_ key: String, _ viewport: CGSize) -> some Gesture {
    #if os(iOS)
      LongPressGesture(minimumDuration: longPress / 1000)
        .sequenced(before: DragGesture(minimumDistance: 0, coordinateSpace: .named(space)))
        .updating($held) { value, state, _ in
          if case .second(true, _) = value { state = true }
        }
        .onChanged { value in
          guard case .second(true, let drag) = value else { return }
          if model.active != key { begin(key) }
          if let drag, model.active == key {
            self.drag(drag.translation, at: drag.location, viewport: viewport)
          }
        }
        .onEnded { _ in if model.active == key { drop() } }
    #else
      DragGesture(minimumDistance: 4, coordinateSpace: .named(space))
        .updating($held) { _, state, _ in state = true }
        .onChanged { drag in
          if model.active != key { begin(key) }
          if model.active == key {
            self.drag(drag.translation, at: drag.location, viewport: viewport)
          }
        }
        .onEnded { _ in if model.active == key { drop() } }
    #endif
  }

  @ViewBuilder private func sized(_ key: String) -> some View {
    switch model.layout {
    case .grid:
      item(key).frame(maxWidth: .infinity).frame(height: model.rowHeight)
    case .horizontal:
      if model.measuresRows {
        item(key).fixedSize(horizontal: true, vertical: false).frame(minWidth: 44)
          .background(measure(key) { $0.width })
      } else {
        item(key).frame(width: model.rowHeight)
      }
    case .vertical:
      if model.measuresRows {
        item(key).frame(maxWidth: .infinity).fixedSize(horizontal: false, vertical: true)
          .frame(minHeight: 44).background(measure(key) { $0.height })
      } else {
        item(key).frame(maxWidth: .infinity).frame(height: model.rowHeight)
      }
    }
  }
  private func measure(_ key: String, _ length: @escaping (CGSize) -> Double) -> some View {
    GeometryReader { geometry in
      Color.clear.preference(key: ReorderHeightsKey.self, value: [key: length(geometry.size)])
    }
  }
  private func cell(_ key: String, _ viewport: CGSize) -> some View {
    let columns: Int
    if case .grid(let count) = model.layout { columns = count } else { columns = 1 }
    let back = mirrored ? 1 : -1
    let vertical = model.layout == .vertical
    return sized(key).contentShape(Rectangle())
      .opacity(hidden == key ? 0 : 1)
      .gesture(gesture(key, viewport))
      .accessibilityElement(children: .contain)
      .accessibilityIdentifier("jolt-reorder-item-" + key)
      .accessibilityValue(
        accessibility.position((model.keys.firstIndex(of: key) ?? 0) + 1, model.keys.count)
      )
      .accessibilityAction(named: Text(vertical ? accessibility.moveUp : accessibility.moveBack)) {
        step(key, -1)
      }
      .accessibilityAction(
        named: Text(vertical ? accessibility.moveDown : accessibility.moveForward)
      ) { step(key, 1) }
      .modifier(
        ReorderKeyboard(
          up: { if !horizontal { step(key, -columns) } },
          down: { if !horizontal { step(key, columns) } },
          left: { if !vertical { step(key, back) } }, right: { if !vertical { step(key, -back) } })
      )
      .id(key)
  }
  @ViewBuilder private func items(_ viewport: CGSize) -> some View {
    let cells = ForEach(model.preview, id: \.self) { cell($0, viewport) }
    switch model.layout {
    case .grid(let columns):
      LazyVGrid(
        columns: Array(
          repeating: GridItem(.flexible(minimum: 1), spacing: model.spacing), count: columns),
        spacing: model.spacing
      ) { cells }
    case .horizontal:
      if model.measuresRows {
        HStack(spacing: model.spacing) { cells }
      } else {
        LazyHStack(spacing: model.spacing) { cells }
      }
    case .vertical:
      if model.measuresRows {
        VStack(spacing: model.spacing) { cells }
      } else {
        LazyVStack(spacing: model.spacing) { cells }
      }
    }
  }

  public var body: some View {
    GeometryReader { geometry in
      ScrollViewReader { proxy in
        ScrollView(horizontal ? .horizontal : .vertical) {
          items(geometry.size)
            .animation(reduced ? nil : .easeOut(duration: 0.18), value: model.preview)
            .onPreferenceChange(ReorderHeightsKey.self) { lengths in
              try? model.updateMeasurements(lengths.filter { model.keys.contains($0.key) })
            }
            .modifier(
              ContentFrame(space: space) { frame in
                lift.content = frame
                hover()
              })
        }
        .scrollDisabled(model.active != nil)
        .overlay {
          LiftedItem(lift: lift, direction: direction, item: item)
        }
        .coordinateSpace(name: space)
        .onAppear {
          synchronize()
          connect(proxy, geometry.size)
        }
        .onChange(of: geometry.size) { _, size in
          model.cancel()
          connect(proxy, size)
        }
        .onDisappear {
          model.suspend()
          edges?.dispose()
          edges = nil
        }
      }
    }
    .onChange(of: held) { _, held in if !held && model.active != nil { model.cancel() } }
    .onChange(of: model.active) { previous, active in
      // Cancelled, replaced or disabled: the item is already in its place.
      if active == nil, lift.key == previous, lift.raised { land(lift.epoch) }
    }
    .onChange(of: enabled) { _, _ in synchronize() }
    .onChange(of: sceneActive) { _, _ in synchronize() }
    .modifier(JoltActivityProvider($sceneActive))
  }
}

private struct ContentFrame: ViewModifier {
  let space: UUID
  let changed: (CGRect) -> Void
  func body(content: Content) -> some View {
    content.onGeometryChange(for: CGRect.self) { [space] in $0.frame(in: .named(space)) } action: {
      changed($0)
    }
  }
}
private struct LiftedItem<Item: View>: View {
  @ObservedObject var lift: ReorderLift
  let direction: LayoutDirection
  let item: (String) -> Item
  var body: some View {
    ZStack {
      if let key = lift.key {
        item(key).environment(\.layoutDirection, direction)
          .frame(width: lift.size.width, height: lift.size.height)
          .scaleEffect(lift.raised ? 1.05 : 1)
          .shadow(color: .black.opacity(lift.raised ? 0.25 : 0), radius: 12, y: 6)
          .position(lift.center)
      }
    }
    .environment(\.layoutDirection, .leftToRight)
    .allowsHitTesting(false).accessibilityHidden(true)
  }
}
