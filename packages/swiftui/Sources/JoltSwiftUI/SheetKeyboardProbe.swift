import SwiftUI

#if os(iOS)
  import UIKit

  public struct JoltKeyboardState: Equatable, Sendable {
    public let height: Double
    public let overlap: Double
    /// Distance needed to lift this host’s bottom edge above a docked keyboard.
    public let displacement: Double
    /// Native UIView keyboard animation curve raw value, including system-defined curves.
    public let curve: Int
    public let duration: TimeInterval
    public static let hidden = Self(height: 0, overlap: 0, displacement: 0, curve: 0, duration: 0)

    static func measure(keyboard: CGRect, window: CGRect, host: CGRect, curve: Int, duration: TimeInterval) -> Self {
      let visible = window.intersection(keyboard)
      guard !visible.isNull, !visible.isEmpty else { return .init(height: 0, overlap: 0, displacement: 0, curve: curve, duration: duration) }
      let docked = visible.maxY >= window.maxY - 0.5 && visible.width >= window.width - 1
      let displacement = docked && visible.intersects(host) && visible.maxY >= host.maxY - 0.5
        ? max(0, host.maxY-visible.minY) : 0
      return .init(height: visible.height, overlap: min(host.height, displacement), displacement: displacement, curve: curve, duration: duration)
    }
  }

  /// Convert the keyboard's screen rect into the actual host, including parent keyboard avoidance.
  private struct KeyboardProbe: UIViewRepresentable {
    let active: Bool
    var layoutFrame: CGRect = .null
    let update: @MainActor (JoltKeyboardState) -> Void
    final class Anchor: UIView {
      var changed: (() -> Void)?
      override func layoutSubviews() {
        super.layoutSubviews()
        changed?()
      }
      override func didMoveToWindow() {
        super.didMoveToWindow()
        changed?()
      }
    }
    @MainActor final class Coordinator {
      weak var anchor: Anchor?
      var update: @MainActor (JoltKeyboardState) -> Void
      private var tokens: [NSObjectProtocol] = []
      private var keyboard: CGRect?
      private var last: JoltKeyboardState?
      private var curve = 0
      private var duration = 0.0
      private var generation = 0
      private var active = false
      init(_ update: @escaping @MainActor (JoltKeyboardState) -> Void) { self.update = update }
      func start(_ next: Bool) {
        guard next != active else { return }
        active = next
        last = nil
        generation += 1
        for token in tokens { NotificationCenter.default.removeObserver(token) }
        tokens.removeAll()
        if next {
          for name in [
            UIResponder.keyboardWillChangeFrameNotification,
            UIResponder.keyboardWillHideNotification,
          ] {
            tokens.append(
              NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) {
                [weak self] notification in
                let frame =
                  notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect
                let hidden = notification.name == UIResponder.keyboardWillHideNotification
                let curve = notification.userInfo?[UIResponder.keyboardAnimationCurveUserInfoKey] as? Int ?? 0
                let duration = notification.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0
                let screen = notification.object as? UIScreen
                MainActor.assumeIsolated {
                  guard let self, self.active else { return }
                  if let screen, let window = self.anchor?.window, screen !== window.screen { return }
                  self.curve = curve
                  self.duration = duration
                  self.keyboard = hidden ? .null : frame
                  self.measure()
                }
              })
          }
        } else {
          keyboard = nil
        }
        measure()
      }
      func measure() {
        let state: JoltKeyboardState
        if active, let anchor, let window = anchor.window {
          let frame: CGRect
          if let keyboard {
            frame = keyboard.isNull ? .null : window.convert(keyboard, from: window.screen.coordinateSpace)
          } else {
            // The layout guide is already populated when a listener joins a visible keyboard.
            let root = window.rootViewController?.viewIfLoaded ?? window
            let guide = root.keyboardLayoutGuide
            root.layoutIfNeeded()
            let rect = root.convert(guide.layoutFrame, to: window)
            frame = rect.height > root.safeAreaInsets.bottom + 0.5 ? rect : .null
          }
          state = .measure(keyboard: frame, window: window.bounds,
            host: anchor.convert(anchor.bounds, to: window), curve: curve, duration: duration)
        } else { state = .hidden }
        guard state != last else { return }
        last = state
        let epoch = generation
        DispatchQueue.main.async { [weak self] in
          guard let self, self.generation == epoch else { return }
          self.update(state)
        }
      }
      func dispose() {
        active = false
        generation += 1
        for token in tokens { NotificationCenter.default.removeObserver(token) }
        tokens.removeAll()
        anchor = nil
      }
    }
    func makeCoordinator() -> Coordinator { .init(update) }
    func makeUIView(context: Context) -> Anchor {
      let anchor = Anchor()
      anchor.isUserInteractionEnabled = false
      context.coordinator.anchor = anchor
      anchor.changed = { [weak coordinator = context.coordinator] in coordinator?.measure() }
      return anchor
    }
    func updateUIView(_ view: Anchor, context: Context) {
      context.coordinator.update = update
      context.coordinator.start(active)
      // The representable can update before SwiftUI commits the new host position.
      DispatchQueue.main.async { [weak coordinator = context.coordinator] in coordinator?.measure() }
    }
    static func dismantleUIView(_ view: Anchor, coordinator: Coordinator) {
      view.changed = nil
      coordinator.dispose()
    }
  }
  struct SheetKeyboardProbe: View {
    let active: Bool
    let update: @MainActor (Double) -> Void
    var body: some View { KeyboardProbe(active: active) { update($0.overlap) } }
  }

  private struct KeyboardFollower: ViewModifier {
    let gap: CGFloat
    @State private var keyboard = JoltKeyboardState.hidden
    func body(content: Content) -> some View {
      content.offset(y: keyboard.displacement > 0 ? -(keyboard.displacement + gap) : 0)
        .joltKeyboard { state in
          let animation: Animation = switch state.curve {
          case 1: .easeIn(duration: state.duration)
          case 2: .easeOut(duration: state.duration)
          case 3: .linear(duration: state.duration)
          default: .easeInOut(duration: state.duration)
          }
          withAnimation(state.duration > 0 ? animation : nil) { keyboard = state }
        }
    }
  }

  extension View {
    /// Listen in this view's coordinate space. Measurement stops when removed or inactive.
    public func joltKeyboard(_ update: @escaping @MainActor (JoltKeyboardState) -> Void) -> some View {
      modifier(KeyboardListener(update: update))
    }
    public func joltFollowKeyboard(gap: CGFloat = 0) -> some View { modifier(KeyboardFollower(gap: gap)) }
  }
  private struct KeyboardListener: ViewModifier {
    @JoltSceneActivity private var active
    let update: @MainActor (JoltKeyboardState) -> Void
    @State private var frame = CGRect.null
    func body(content: Content) -> some View {
      content.background(KeyboardProbe(active: active, layoutFrame: frame, update: update))
        .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { frame = $0 }
        .modifier(JoltActivityProvider($active))
    }
  }
#else
  struct SheetKeyboardProbe: View {
    let active: Bool
    let update: (Double) -> Void
    var body: some View { Color.clear.onAppear { update(0) } }
  }
#endif
