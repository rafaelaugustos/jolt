import JoltCore

#if os(macOS)
  import AppKit
#else
  import UIKit
  import CoreHaptics
#endif

public typealias JoltHapticStyle = JoltCore.JoltHapticStyle
public struct JoltHapticResult: Equatable, Sendable {
  public enum Backend: String, Sendable { case impact, feedback, none }
  public enum Status: String, Sendable { case requested, disabled, blocked, unavailable }
  public let backend: Backend
  public let status: Status
}

@MainActor public enum JoltHaptic {
  /// A request to the OS. macOS only accepts a pressure contact in the key window.
  @discardableResult public static func perform(
    _ style: JoltHapticStyle,
    reducedMotion: Bool = false
  ) -> JoltHapticResult {
    #if os(macOS)
      let backend = JoltHapticResult.Backend.feedback
    #else
      let backend = JoltHapticResult.Backend.impact
    #endif
    if reducedMotion || JoltAccessibility.reducedMotion {
      return .init(backend: backend, status: .disabled)
    }
    #if os(macOS)
      guard NSApp?.isActive == true, let window = NSApp?.keyWindow else {
        return .init(backend: backend, status: .blocked)
      }
      guard let event = NSApp.currentEvent, event.window === window, event.type == .pressure,
        event.stage > 0, NSEvent.pressedMouseButtons != 0
      else {
        return .init(backend: backend, status: .unavailable)
      }
      let pattern: NSHapticFeedbackManager.FeedbackPattern =
        switch style {
        case .light: .generic
        case .medium: .alignment
        case .heavy: .levelChange
        }
      NSHapticFeedbackManager.defaultPerformer.perform(pattern, performanceTime: .now)
    #else
      guard UIApplication.shared.applicationState == .active else {
        return .init(backend: backend, status: .blocked)
      }
      guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else {
        return .init(backend: .none, status: .unavailable)
      }
      let kind: UIImpactFeedbackGenerator.FeedbackStyle =
        switch style {
        case .light: .light
        case .medium: .medium
        case .heavy: .heavy
        }
      UIImpactFeedbackGenerator(style: kind).impactOccurred()
    #endif
    return .init(backend: backend, status: .requested)
  }
}
