import SwiftUI

/// Pull distances are measured in rubber-banded scroll points. Only a released, armed pull starts work.
@MainActor public final class JoltHeaderRefresh: ObservableObject, JoltResource {
  public enum Phase: Equatable { case idle, pulling, armed, refreshing }
  @Published public private(set) var phase = Phase.idle
  @Published public private(set) var progress = 0.0
  @Published public var tint: Color?
  public let threshold: Double
  public private(set) var disposed = false
  private let action: @MainActor () async -> Void
  private let announcements: (start: String, end: String)?
  private var task: Task<Void, Never>?
  private var generation = 0
  private var paused = false, suspended = false, visible = true

  public init(
    threshold: Double = 64, tint: Color? = .accentColor,
    announcements: (start: String, end: String)? = ("Refreshing", "Refresh complete"),
    action: @escaping @MainActor () async -> Void
  ) throws {
    guard threshold.isFinite, threshold > 0 else { throw JoltError.invalidMotion }
    self.threshold = threshold
    self.tint = tint
    self.announcements = announcements
    self.action = action
  }
  func pull(_ distance: Double, released: Bool) {
    guard !disposed, !paused, !suspended, visible, phase != .refreshing else { return }
    let fraction = min(1, max(0, distance / threshold))
    if released {
      if fraction >= 1 { start() } else { cancel() }
    } else {
      progress = fraction
      phase = fraction >= 1 ? .armed : fraction > 0 ? .pulling : .idle
    }
  }
  @discardableResult public func start() -> Bool {
    guard !disposed, !paused, !suspended, visible, task == nil else { return false }
    generation += 1
    let epoch = generation
    phase = .refreshing
    progress = 1
    if let text = announcements?.start { AccessibilityNotification.Announcement(text).post() }
    task = Task { @MainActor [weak self, action] in
      guard !Task.isCancelled else { return }
      await action()
      guard let self, self.generation == epoch else { return }
      self.task = nil
      self.phase = .idle
      self.progress = 0
      if let text = self.announcements?.end { AccessibilityNotification.Announcement(text).post() }
    }
    return true
  }
  public func cancel() {
    generation += 1
    task?.cancel()
    task = nil
    progress = 0
    phase = .idle
  }
  func setVisible(_ value: Bool) {
    visible = value
    if !visible { cancel() }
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
  }
}

struct HeaderRefreshRing: View {
  @ObservedObject var refresh: JoltHeaderRefresh
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  @JoltSceneActivity private var active
  var body: some View {
    ZStack {
      Color.clear
      if let tint = refresh.tint, refresh.phase != .idle {
        if refresh.phase == .refreshing && !reduced {
          ProgressView().progressViewStyle(.circular).tint(tint)
        } else {
          Circle().trim(from: 0, to: max(0.06, refresh.progress))
            .stroke(tint, style: .init(lineWidth: 3, lineCap: .round)).rotationEffect(.degrees(-90))
        }
      }
    }.frame(width: 22, height: 22).padding(8).allowsHitTesting(false).accessibilityHidden(true)
      .onAppear { refresh.setVisible(active) }
      .onChange(of: active) { _, next in refresh.setVisible(next) }
      .onDisappear { refresh.setVisible(false) }
      .modifier(JoltActivityProvider($active))
  }
}
