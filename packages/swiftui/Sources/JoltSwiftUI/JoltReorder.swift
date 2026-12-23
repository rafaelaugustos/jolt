import JoltCore
import SwiftUI

/// How `JoltReorderCollection` places the items. Order is logical: it starts at the leading edge.
public enum JoltReorderLayout: Equatable, Sendable {
  case vertical
  case horizontal
  /// Uniform cells that share the width; `rowHeight` is their height.
  case grid(columns: Int)
}

/// Owns a bounded order of stable IDs. Preview does not commit application order until release.
@MainActor public final class JoltReorderModel: ObservableObject, JoltResource {
  @Published public private(set) var keys: [String]
  @Published public private(set) var active: String?
  @Published public private(set) var destination: Int?
  public private(set) var disposed = false
  /// Length of an item along the list: its height, or its width in a horizontal layout.
  public let rowHeight: Double
  public let spacing: Double
  public let measuresRows: Bool
  public let layout: JoltReorderLayout
  @Published private var measuredHeights: [String: Double] = [:]
  private var dragGeometry: JoltReorderGeometry?
  private var grabOffset = 0.0
  public func height(for key: String) -> Double {
    measuresRows ? measuredHeights[key] ?? rowHeight : rowHeight
  }
  public func updateMeasurements(_ heights: [String: Double]) throws {
    guard !disposed else { throw JoltError.disposed }
    let known = Set(keys)
    guard heights.count <= 1000, heights.keys.allSatisfy(known.contains),
      heights.values.allSatisfy({ $0.isFinite && $0 >= 24 && $0 <= 10000 })
    else { throw JoltError.invalidMotion }
    guard measuresRows else { return }
    guard heights.contains(where: { abs((measuredHeights[$0.key] ?? rowHeight) - $0.value) > 0.5 })
    else { return }
    cancel()
    measuredHeights.merge(heights) { _, next in next }
  }
  public func index(at offset: Double, inPreview: Bool = false) -> Int? {
    try? JoltReorderGeometry(
      heights: (inPreview ? preview : keys).map { height(for: $0) }, spacing: spacing
    ).index(at: offset)
  }
  private let clock: JoltClock
  private let onMove: @MainActor (JoltReorderMove) -> Void
  private var paused = false, suspended = false
  private var edgeSubscription: ClockSubscription?
  private var edgeDirection = 0, lastEdge = 0.0
  private var edgeScroll: (@MainActor (Int) -> Bool)?
  private var edgeOwner: UUID?
  /// Connect a viewport to Jolt's edge clock. Direction is -1 (up) or 1 (down).
  /// Return false at a boundary. Retain the observation while mounted; disposal detaches only this owner.
  public func connectEdgeScroll(_ scroll: @escaping @MainActor (Int) -> Bool) throws
    -> JoltObservation
  {
    guard !disposed else { throw JoltError.disposed }
    cancel()
    let owner = UUID()
    edgeOwner = owner
    edgeScroll = scroll
    return JoltObservation { [weak self] in
      guard let self, self.edgeOwner == owner else { return }
      self.cancel()
      self.edgeOwner = nil
      self.edgeScroll = nil
    }
  }
  public var stride: Double { rowHeight + spacing }
  public var preview: [String] {
    guard let active, let from = keys.firstIndex(of: active), let to = destination else {
      return keys
    }
    var copy = keys
    copy.remove(at: from)
    copy.insert(active, at: to)
    return copy
  }
  // `clock` is optional for the same reason as in `JoltDragModel`.
  public init(
    _ keys: [String], rowHeight: Double = 64, spacing: Double = 8, measuresRows: Bool = false,
    layout: JoltReorderLayout = .vertical, clock: JoltClock? = nil,
    onMove: @escaping @MainActor (JoltReorderMove) -> Void = { _ in }
  ) throws {
    try Self.validate(keys)
    if case .grid(let columns) = layout {
      guard (1...100).contains(columns), !measuresRows else { throw JoltError.invalidMotion }
    }
    guard rowHeight.isFinite, (24...500).contains(rowHeight), spacing.isFinite,
      (0...100).contains(spacing)
    else { throw JoltError.invalidMotion }
    self.keys = keys
    self.measuresRows = measuresRows
    self.layout = layout
    self.rowHeight = rowHeight
    self.spacing = spacing
    self.clock = clock ?? .shared
    self.onMove = onMove
  }
  private static func validate(_ keys: [String]) throws {
    guard keys.count <= 1000, Set(keys).count == keys.count,
      keys.allSatisfy({ !$0.isEmpty && $0.count <= 128 })
    else { throw JoltError.invalidMotion }
  }
  public func replace(_ keys: [String]) throws {
    try Self.validate(keys)
    guard !disposed else { throw JoltError.disposed }
    cancel()
    self.keys = keys
    measuredHeights = measuredHeights.filter { keys.contains($0.key) }
  }
  public func begin(_ key: String, pointerY: Double? = nil, scrollOffset: Double = 0) {
    guard !disposed, !paused, !suspended, keys.contains(key) else { return }
    guard scrollOffset.isFinite, pointerY?.isFinite != false else { return }
    cancel()
    active = key
    destination = keys.firstIndex(of: key)
    if measuresRows, let from = destination,
      let geometry = try? JoltReorderGeometry(
        heights: keys.map { height(for: $0) }, spacing: spacing)
    {
      dragGeometry = geometry
      let center = geometry.starts[from] + geometry.heights[from] / 2
      grabOffset = pointerY.map { $0 + scrollOffset - center } ?? 0
    }
  }
  public func move(viewportY: Double, scrollOffset: Double, viewportHeight: Double) {
    guard active != nil, !disposed, !paused, !suspended,
      [viewportY, scrollOffset, viewportHeight].allSatisfy(\.isFinite), viewportHeight > 0
    else { return }
    if measuresRows, let active, let from = keys.firstIndex(of: active), let dragGeometry {
      destination = dragGeometry.destination(
        from: from, center: viewportY + scrollOffset - grabOffset)
    } else {
      destination = min(
        keys.count - 1,
        max(0, Int(min(Double(keys.count), max(0, (viewportY + scrollOffset) / stride)))))
    }
    trackEdge(viewportY, length: viewportHeight)
  }
  /// Scrolls while the pointer is near an end of the viewport, both along the list's direction.
  func trackEdge(_ position: Double, length: Double) {
    let edge =
      position < min(42, length / 4) ? -1 : position > length - min(42, length / 4) ? 1 : 0
    if edge != edgeDirection {
      stopEdge()
      edgeDirection = edge
    }
    guard edge != 0, edgeSubscription == nil, edgeScroll != nil else { return }
    lastEdge = clock.now
    edgeSubscription = clock.subscribe { [weak self] time in
      guard let self, self.active != nil, !self.paused, !self.suspended else { return }
      if time - self.lastEdge >= 120 {
        self.lastEdge = time
        let owner = self.edgeOwner
        let consumed = self.edgeScroll?(self.edgeDirection)
        if self.edgeOwner == owner, consumed != true { self.stopEdge() }
      }
    }
  }
  /// `center` is the dragged item's, from the leading top corner of content this wide.
  func hover(_ center: CGPoint, width: Double) {
    guard let active, !disposed, !paused, !suspended, let from = keys.firstIndex(of: active) else {
      return
    }
    let next =
      grid(width: width)?.destination(x: center.x, y: center.y)
      ?? (dragGeometry ?? lengths(keys))?.destination(
        from: from, center: layout == .horizontal ? center.x : center.y)
    if let next, next != destination { destination = next }
  }
  /// Where `index` of the preview is, from the leading top corner of the content.
  func frame(at index: Int, content: CGSize) -> CGRect? {
    guard keys.indices.contains(index) else { return nil }
    if let grid = grid(width: content.width) {
      let center = grid.center(of: index)
      return .init(
        x: center.x - grid.cellWidth / 2, y: center.y - grid.cellHeight / 2,
        width: grid.cellWidth, height: grid.cellHeight)
    }
    guard let rows = lengths(preview) else { return nil }
    return layout == .horizontal
      ? .init(x: rows.starts[index], y: 0, width: rows.heights[index], height: content.height)
      : .init(x: 0, y: rows.starts[index], width: content.width, height: rows.heights[index])
  }
  /// The first item cut off by the end of the viewport, or the last one cut off by its start.
  /// `start` is how far the viewport has scrolled from the content's logical start.
  func clipped(past start: Double, length: Double, toward step: Int, width: Double) -> Int? {
    if let grid = grid(width: width) {
      let row = grid.cellHeight + spacing
      let cut =
        step > 0
        ? ((start + length + 1 - grid.cellHeight) / row).rounded(.down) + 1
        : ((start - 1) / row).rounded(.up) - 1
      guard cut >= 0, cut <= Double((keys.count - 1) / grid.columns) else { return nil }
      return Int(cut) * grid.columns
    }
    guard let rows = lengths(preview) else { return nil }
    return step > 0
      ? rows.starts.indices.first { rows.starts[$0] + rows.heights[$0] > start + length + 1 }
      : rows.starts.indices.last { rows.starts[$0] < start - 1 }
  }
  private func lengths(_ keys: [String]) -> JoltReorderGeometry? {
    try? .init(heights: keys.map { height(for: $0) }, spacing: spacing)
  }
  private func grid(width: Double) -> JoltReorderGridGeometry? {
    guard case .grid(let columns) = layout else { return nil }
    return try? .init(
      count: keys.count, columns: columns, width: width, cellHeight: rowHeight, spacing: spacing)
  }
  @discardableResult public func end() -> JoltReorderMove? {
    guard let active, let from = keys.firstIndex(of: active), let to = destination else {
      cancel()
      return nil
    }
    cancel()
    return commit(from: from, to: to)
  }
  @discardableResult public func move(_ key: String, to index: Int) -> JoltReorderMove? {
    guard !disposed, !paused, !suspended, let from = keys.firstIndex(of: key) else { return nil }
    cancel()
    return commit(from: from, to: index)
  }
  private func commit(from: Int, to: Int) -> JoltReorderMove? {
    guard !disposed, !paused, !suspended,
      let move = JoltReorderMove.resolve(keys, from: from, to: to)
    else { return nil }
    var next = keys
    let key = next.remove(at: from)
    next.insert(key, at: to)
    keys = next
    onMove(move)
    return move
  }
  private func stopEdge() {
    edgeSubscription?.cancel()
    edgeSubscription = nil
    edgeDirection = 0
  }
  public func cancel() {
    stopEdge()
    active = nil
    destination = nil
    dragGeometry = nil
    grabOffset = 0
  }
  public func pause() {
    paused = true
    cancel()
  }
  public func play() { if !disposed { paused = false } }
  public func suspend() {
    suspended = true
    cancel()
  }
  public func resume() { if !disposed { suspended = false } }
  public func dispose() {
    guard !disposed else { return }
    disposed = true
    cancel()
    edgeScroll = nil
    edgeOwner = nil
  }
}

/// Realized vertical rows. Opt into measured heights on the model; only handles initiate reorder.
public struct JoltReorderList<Row: View>: View {
  @ObservedObject private var model: JoltReorderModel
  private let row: (String) -> Row
  private let accessibility: JoltReorderAccessibility
  @StateObject private var scroll = makeReorderScroll()
  @State private var coordinate = UUID()
  @State private var pointerY = 0.0
  @State private var edgeIndex = 0
  @State private var gestureKey: String?
  @State private var edgeConnection: JoltObservation?
  @GestureState private var dragging = false
  @JoltSceneActivity private var sceneActive
  @Environment(\.isEnabled) private var enabled
  @Environment(\.accessibilityReduceMotion) private var reduced
  @Environment(\.joltReduceMotion) private var appReduced
  public init(
    _ model: JoltReorderModel, accessibility: JoltReorderAccessibility = .init(),
    @ViewBuilder row: @escaping (String) -> Row
  ) {
    self.model = model
    self.accessibility = accessibility
    self.row = row
  }
  private func adjust(_ key: String, _ step: Int) {
    if let index = model.keys.firstIndex(of: key) { model.move(key, to: index + step) }
  }
  private func connectEdge(_ proxy: ScrollViewProxy, height: Double) {
    edgeConnection?.dispose()
    edgeConnection = try? model.connectEdgeScroll { [weak model] direction in
      guard let model, model.active != nil else { return false }
      let visibleEdge =
        model.index(at: max(0, scroll.offset + (direction > 0 ? height : 0)), inPreview: true) ?? 0
      let next = min(
        model.keys.count - 1,
        max(
          0,
          direction > 0 ? max(edgeIndex + 1, visibleEdge) : min(edgeIndex - 1, visibleEdge)))
      guard model.keys.indices.contains(next), next != edgeIndex else { return false }
      edgeIndex = next
      proxy.scrollTo(model.preview[next], anchor: direction > 0 ? .bottom : .top)
      return true
    }
  }

  public var body: some View {
    GeometryReader { geometry in
      ScrollViewReader { proxy in
        JoltScrollView(progress: scroll) {
          VStack(spacing: model.spacing) {
            ForEach(model.preview, id: \.self) { key in
              HStack {
                row(key).frame(maxWidth: .infinity, alignment: .leading).fixedSize(
                  horizontal: false, vertical: model.measuresRows)
                Image(systemName: "line.3.horizontal").frame(
                  width: 44, height: model.measuresRows ? 44 : model.rowHeight
                )
                .contentShape(Rectangle()).accessibilityLabel(accessibility.handle(key))
                .accessibilityIdentifier("jolt-reorder-handle-" + key)
                .highPriorityGesture(
                  DragGesture(minimumDistance: 4, coordinateSpace: .named(coordinate))
                    .updating($dragging) { _, state, _ in state = true }
                    .onChanged { event in
                      if gestureKey == nil {
                        gestureKey = key
                        model.begin(
                          key, pointerY: event.startLocation.y, scrollOffset: scroll.offset)
                        edgeIndex = model.keys.firstIndex(of: key) ?? 0
                      }
                      pointerY = event.location.y
                      model.move(
                        viewportY: pointerY, scrollOffset: scroll.offset,
                        viewportHeight: geometry.size.height)
                    }.onEnded { _ in
                      model.end()
                      gestureKey = nil
                    })
              }.modifier(ReorderRowSize(measured: model.measuresRows, fixed: model.rowHeight))
                .background {
                  if model.measuresRows {
                    GeometryReader { rowGeometry in
                      Color.clear.preference(
                        key: ReorderHeightsKey.self, value: [key: rowGeometry.size.height])
                    }
                  }
                }.background(
                  model.active == key ? Color.accentColor.opacity(0.15) : .clear
                )
                .accessibilityElement(children: .contain)
                .accessibilityValue(
                  accessibility.position(
                    (model.keys.firstIndex(of: key) ?? 0) + 1, model.keys.count)
                )
                .accessibilityAction(named: Text(accessibility.moveUp)) { adjust(key, -1) }
                .accessibilityAction(named: Text(accessibility.moveDown)) { adjust(key, 1) }
                .modifier(ReorderKeyboard(up: { adjust(key, -1) }, down: { adjust(key, 1) }))
                .id(key)
            }
          }.onPreferenceChange(ReorderHeightsKey.self) { heights in
            try? model.updateMeasurements(heights.filter { model.keys.contains($0.key) })
          }.animation(reduced || appReduced ? nil : .easeOut(duration: 0.15), value: model.preview)
        }.coordinateSpace(name: coordinate)
          .onAppear {
            if sceneActive && enabled { model.resume() } else { model.suspend() }
            connectEdge(proxy, height: geometry.size.height)
          }
          .onChange(of: geometry.size) { _, next in
            model.cancel()
            connectEdge(proxy, height: next.height)
          }
          .onDisappear {
            model.suspend()
            edgeConnection?.dispose()
            edgeConnection = nil
          }
          .onChange(of: sceneActive) { _, next in
            if next && enabled { model.resume() } else { model.suspend() }
          }
          .onChange(of: enabled) { _, next in
            if next && sceneActive { model.resume() } else { model.suspend() }
          }
          .onChange(of: scroll.offset) { _, _ in
            model.move(
              viewportY: pointerY, scrollOffset: scroll.offset, viewportHeight: geometry.size.height
            )
          }
          .onChange(of: dragging) { _, next in
            if !next {
              if model.active != nil { model.cancel() }
              gestureKey = nil
            }
          }
      }
    }
    .modifier(JoltActivityProvider($sceneActive))
  }
}
struct ReorderKeyboard: ViewModifier {
  let up: () -> Void, down: () -> Void
  var left: () -> Void = {}, right: () -> Void = {}
  func body(content: Content) -> some View {
    #if os(macOS)
      content.focusable().onMoveCommand { direction in
        if direction == .up { up() }
        if direction == .down { down() }
        if direction == .left { left() }
        if direction == .right { right() }
      }
    #else
      content
    #endif
  }
}

@MainActor private func makeReorderScroll() -> JoltScrollProgress { try! .init() }

struct ReorderHeightsKey: PreferenceKey {
  static let defaultValue: [String: Double] = [:]
  static func reduce(value: inout [String: Double], nextValue: () -> [String: Double]) {
    value.merge(nextValue()) { _, next in next }
  }
}
private struct ReorderRowSize: ViewModifier {
  let measured: Bool
  let fixed: Double
  func body(content: Content) -> some View {
    if measured {
      content.frame(minHeight: 44, maxHeight: 10000).clipped()
    } else {
      content.frame(height: fixed)
    }
  }
}

/// Vertical lazy rows. A stationary handle strip owns the drag for its entire lifetime,
/// even after SwiftUI recycles the row where the contact began.
public struct JoltLazyReorderList<Row: View>: View {
  @ObservedObject private var model: JoltReorderModel
  @StateObject private var scroll = try! JoltScrollController()
  @State private var connection: JoltObservation?
  @State private var pointer = 0.0
  @State private var contact = false
  @GestureState private var down = false
  @State private var direction = 0
  @State private var edgeTicks = 0
  @State private var pendingHeights: [String: Double] = [:]
  @JoltSceneActivity private var active
  @Environment(\.isEnabled) private var enabled
  private let row: (String) -> Row
  private let accessibility: JoltReorderAccessibility

  public init(_ model: JoltReorderModel, accessibility: JoltReorderAccessibility = .init(),
    @ViewBuilder row: @escaping (String) -> Row) {
    self.model = model
    self.accessibility = accessibility
    self.row = row
  }
  private func move(_ key: String, by step: Int) {
    if let i = model.keys.firstIndex(of: key) { model.move(key, to: i + step) }
  }
  private func sync() {
    if active && enabled { model.resume() } else { model.suspend(); contact = false }
  }
  private func gesture(_ height: Double) -> some Gesture {
    DragGesture(minimumDistance: 4, coordinateSpace: .local)
      .updating($down) { _, isDown, _ in isDown = true }
      .onChanged { event in
        guard active && enabled else { return }
        if !contact {
          let origin = event.startLocation.y
          guard let i = model.index(at: scroll.progress.offset + origin),
            model.keys.indices.contains(i) else { return }
          contact = true
          edgeTicks = 0
          direction = 0
          model.begin(model.keys[i], pointerY: origin, scrollOffset: scroll.progress.offset)
        }
        pointer = event.location.y
        model.move(viewportY: pointer, scrollOffset: scroll.progress.offset, viewportHeight: height)
        if pointer > 42 && pointer < height - 42 { edgeTicks = 0 }
      }.onEnded { _ in
        if contact { model.end() }
        contact = false
      }
  }
  private func attach(_ height: Double) {
    connection?.dispose()
    connection = try? model.connectEdgeScroll { step in
      guard contact, model.active != nil else { return false }
      if direction != step { edgeTicks = 0; direction = step }
      edgeTicks += 1
      let distance = min(height * 2, max(24, model.stride * Double(edgeTicks) / 3))
      let offset = scroll.progress.offset
      let next = min(scroll.progress.extent, max(0, offset + Double(step) * distance))
      guard abs(next - offset) > 0.5, (try? scroll.scrollTo(next, animated: false)) == true else { return false }
      model.move(viewportY: pointer, scrollOffset: next, viewportHeight: height)
      return true
    }
  }
  private func item(_ key: String) -> some View {
    HStack {
      row(key).frame(maxWidth: .infinity, alignment: .leading)
      Image(systemName: "line.3.horizontal").frame(width: 44).accessibilityHidden(true)
    }.modifier(ReorderRowSize(measured: model.measuresRows, fixed: model.rowHeight))
      .background {
        if model.measuresRows {
          GeometryReader { geo in Color.clear.preference(key: ReorderHeightsKey.self, value: [key: geo.size.height]) }
        }
      }
      .opacity(model.active == key ? 0 : 1)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(accessibility.handle(key))
      .accessibilityAction(named: Text(accessibility.moveUp)) { move(key, by: -1) }
      .accessibilityAction(named: Text(accessibility.moveDown)) { move(key, by: 1) }
      .modifier(ReorderKeyboard(up: { move(key, by: -1) }, down: { move(key, by: 1) }))
  }
  public var body: some View {
    GeometryReader { geo in
      ZStack(alignment: .top) {
        JoltScrollView(controller: scroll) {
          LazyVStack(spacing: model.spacing) {
            ForEach(model.preview, id: \.self) { key in item(key).id(key) }
          }.onPreferenceChange(ReorderHeightsKey.self) { heights in
            if contact { pendingHeights.merge(heights) { _, next in next } }
            else { try? model.updateMeasurements(heights) }
          }
        }
        if let key = model.active {
          row(key).frame(maxWidth: .infinity).frame(height: model.height(for: key))
            .background(.regularMaterial).offset(y: pointer - model.height(for: key) / 2)
            .allowsHitTesting(false).accessibilityHidden(true)
        }
        HStack(spacing: 0) {
          Spacer(minLength: 0)
          Color.clear.frame(width: 44).contentShape(Rectangle())
            .gesture(gesture(geo.size.height)).accessibilityHidden(true)
        }
      }.clipped()
        .onAppear { sync(); attach(geo.size.height) }
        .onChange(of: geo.size) { _, size in contact = false; attach(size.height) }
        .onChange(of: contact) { _, held in
          if !held && !pendingHeights.isEmpty {
            try? model.updateMeasurements(pendingHeights.filter { model.keys.contains($0.key) })
            pendingHeights.removeAll()
          }
        }
        .onChange(of: down) { _, held in
          if !held && contact { model.cancel(); contact = false }
        }
        .onChange(of: enabled) { _, _ in sync() }
        .onChange(of: active) { _, _ in sync() }
        .onDisappear { model.suspend(); contact = false; connection?.dispose(); connection = nil }
    }.modifier(JoltActivityProvider($active))
  }
}
