import SwiftUI

public enum JoltPresentationStyle { case push, modal }

/// One presentation in a single SwiftUI hierarchy. Stable IDs belong to the application's data.
@MainActor
public final class JoltNavigation<ID: Hashable & Sendable>: ObservableObject, JoltResource {
  @Published public private(set) var selection: ID?
  @Published public private(set) var progress = 0.0
  @Published public private(set) var style = JoltPresentationStyle.push
  @Published public private(set) var returnFocus: ID?
  @Published public private(set) var preview: ID?
  @Published public private(set) var pushProgress = 0.0
  public private(set) var disposed = false
  private var paused = false, suspended = false
  private var generation = 0
  private var restoring: Task<Void, Never>?
  private let restore: @MainActor (ID) async -> Bool
  private let fallback: @MainActor () -> Void
  public init(
    restoreSource: @escaping @MainActor (ID) async -> Bool = { _ in true },
    fallback: @escaping @MainActor () -> Void = {}
  ) {
    restore = restoreSource
    self.fallback = fallback
  }
  public func present(_ id: ID, style: JoltPresentationStyle = .push) {
    guard !disposed, !paused, !suspended else { return }
    cancel()
    self.style = style
    returnFocus = nil
    selection = id
  }
  public func previewPush(_ id: ID, distance: Double, extent: Double) {
    guard selection == nil, preview == nil || preview == id, !disposed, !paused, !suspended,
      distance.isFinite, extent.isFinite, extent > 0
    else { return }
    preview = id
    pushProgress = min(1, max(0, distance / extent))
  }
  public func finishPush(predicted: Double, reducedMotion: Bool) {
    guard let id = preview else { return }
    let commit = pushProgress >= 0.35 || (pushProgress >= 0.08 && predicted >= 0.55)
    withAnimation(reducedMotion ? nil : .spring(duration: 0.3)) {
      preview = nil
      pushProgress = 0
      if commit { present(id) }
    }
  }
  public func drag(distance: Double, extent: Double) {
    guard selection != nil, !disposed, !paused, !suspended, restoring == nil,
      extent.isFinite, extent > 0, distance.isFinite
    else { return }
    progress = min(1, max(0, distance / extent))
  }
  public func release(predicted: Double = 0, reducedMotion: Bool = false) {
    if progress >= 0.35 || (progress >= 0.08 && predicted >= 0.55) {
      dismiss(reducedMotion: reducedMotion)
    } else {
      withAnimation(reducedMotion ? nil : .spring(duration: 0.3)) { progress = 0 }
    }
  }
  public func dismiss(reducedMotion: Bool = false) {
    guard let id = selection, !disposed, !paused, !suspended, restoring == nil else { return }
    generation += 1
    let epoch = generation
    restoring = Task { @MainActor [weak self, restore] in
      guard !Task.isCancelled else { return }
      let found = await restore(id)
      guard let self, !Task.isCancelled, self.generation == epoch else { return }
      withAnimation(reducedMotion ? nil : .spring(duration: 0.3), completionCriteria: .removed) {
        self.selection = nil
        self.progress = 0
      } completion: {
        guard self.generation == epoch else { return }
        self.restoring = nil
        self.returnFocus = found ? id : nil
        if !found { self.fallback() }
        AccessibilityNotification.ScreenChanged().post()
      }
    }
  }
  public func cancel() {
    generation += 1
    restoring?.cancel()
    restoring = nil
    preview = nil
    pushProgress = 0
    progress = 0
  }
  public func pause() {
    paused = true
    cancel()
  }
  public func play() { paused = false }
  public func suspend() {
    suspended = true
    cancel()
  }
  public func resume() { suspended = false }
  public func dispose() {
    disposed = true
    cancel()
    selection = nil
    returnFocus = nil
  }
}

public struct JoltNavigationContainer<ID: Hashable & Sendable, Root: View, Detail: View>: View {
  @ObservedObject private var navigation: JoltNavigation<ID>
  @Namespace private var namespace
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  @Environment(\.layoutDirection) private var direction
  @JoltSceneActivity private var active
  @AccessibilityFocusState private var detailFocus: Bool
  private let forward: (() -> ID?)?
  private let root: (Namespace.ID) -> Root
  private let detail: (ID, Namespace.ID) -> Detail
  public init(
    _ navigation: JoltNavigation<ID>, forward: (() -> ID?)? = nil,
    @ViewBuilder root: @escaping (Namespace.ID) -> Root,
    @ViewBuilder detail: @escaping (ID, Namespace.ID) -> Detail
  ) {
    self.navigation = navigation
    self.forward = forward
    self.root = root
    self.detail = detail
  }
  public var body: some View {
    GeometryReader { geo in
      let modal = navigation.style == .modal
      let size = max(1, modal ? geo.size.height : geo.size.width)
      let sign = direction == .rightToLeft ? -1.0 : 1.0
      ZStack {
        root(namespace).accessibilityHidden(navigation.selection != nil)
          .allowsHitTesting(navigation.selection == nil)
        if let forward, navigation.selection == nil {
          HStack(spacing: 0) {
            Spacer()
            Color.clear.frame(width: 26).contentShape(Rectangle()).accessibilityHidden(true)
              .gesture(
                DragGesture(minimumDistance: 8).onChanged { value in
                  if let id = navigation.preview ?? forward() {
                    navigation.previewPush(
                      id, distance: -sign * value.translation.width, extent: geo.size.width)
                  }
                }.onEnded { value in
                  navigation.finishPush(
                    predicted: -sign * value.predictedEndTranslation.width / max(1, geo.size.width),
                    reducedMotion: reduced)
                })
          }
        }
        if let id = navigation.preview {
          detail(id, namespace).frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.background).accessibilityHidden(true).allowsHitTesting(false)
            .offset(x: reduced ? 0 : sign * (1 - navigation.pushProgress) * geo.size.width)
            .opacity(reduced ? navigation.pushProgress : 1)
        }
        if let id = navigation.selection {
          detail(id, namespace).frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.background).accessibilityElement(children: .contain).accessibilityFocused(
              $detailFocus
            )
            .offset(
              x: modal || reduced ? 0 : sign * navigation.progress * size,
              y: modal && !reduced ? navigation.progress * size : 0
            )
            .simultaneousGesture(
              DragGesture(minimumDistance: 8, coordinateSpace: .named(namespace))
                .onChanged { value in
                  let edge = sign > 0 ? value.startLocation.x : size - value.startLocation.x
                  guard modal || edge < 42 else { return }
                  navigation.drag(
                    distance: modal ? value.translation.height : sign * value.translation.width,
                    extent: size)
                }.onEnded { value in
                  navigation.release(
                    predicted: (modal
                      ? value.predictedEndTranslation.height
                      : sign * value.predictedEndTranslation.width) / size,
                    reducedMotion: reduced)
                }
            )
            .accessibilityAction(.escape) { navigation.dismiss(reducedMotion: reduced) }
            .transition(reduced ? .opacity : .move(edge: modal ? .bottom : .trailing))
        }
      }.coordinateSpace(name: namespace)
        .animation(reduced ? nil : .spring(duration: 0.3), value: navigation.selection)
        .onChange(of: navigation.selection) { _, id in
          if id != nil {
            detailFocus = true
            AccessibilityNotification.ScreenChanged().post()
          }
        }
        #if os(macOS)
          .background {
            if navigation.selection != nil {
              Button {
                navigation.dismiss(reducedMotion: reduced)
              } label: {
                EmptyView()
              }
              .keyboardShortcut(.cancelAction).accessibilityHidden(true)
            }
          }
          .onExitCommand { navigation.dismiss(reducedMotion: reduced) }
        #endif
    }.onAppear { if active { navigation.resume() } else { navigation.suspend() } }
      .onChange(of: active) { _, next in
        if next { navigation.resume() } else { navigation.suspend() }
      }
      .onDisappear { navigation.suspend() }.modifier(JoltActivityProvider($active))
  }
}
