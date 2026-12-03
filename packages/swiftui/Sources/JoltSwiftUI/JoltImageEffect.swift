import SwiftUI

public enum JoltImageEffect: Sendable { case liquid, ripple, distortion, dissolve }

private struct ImageEffectModifier: ViewModifier {
  let effect: JoltImageEffect
  @ObservedObject var phase: JoltMotionValue
  let center: UnitPoint
  let amplitude: CGFloat
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  @JoltSceneActivity private var active
  func body(content: Content) -> some View {
    content.visualEffect {
      [phase = phase.value, active, reduced, effect, center, amplitude] view, geometry in
      let size = geometry.size
      let amount = min(128, max(0, amplitude.isFinite ? amplitude : 0))
      let library = ShaderLibrary.bundle(.module)
      let progress = min(1, max(0, phase))
      let mode: Float = effect == .liquid ? 0 : effect == .ripple ? 1 : 2
      return view.distortionEffect(
        library.joltWarp(
          .float2(size), .float2(CGPoint(x: center.x * size.width, y: center.y * size.height)),
          .float(Float(effect == .liquid ? phase.truncatingRemainder(dividingBy: 1) : progress)),
          .float(Float(amount)), .float(mode)),
        maxSampleOffset: .init(width: amount, height: amount),
        isEnabled: active && !reduced && effect != .dissolve
      )
      .colorEffect(
        library.joltDissolve(.float(Float(progress))),
        isEnabled: active && !reduced && effect == .dissolve)
    }.clipped().modifier(JoltActivityProvider($active))
  }
}

extension View {
  /// Borrows the phase value. Own its playback in the view's JoltScope to suspend on disappearance.
  public func joltImageEffect(
    _ effect: JoltImageEffect, phase: JoltMotionValue,
    center: UnitPoint = .center, amplitude: CGFloat = 16
  ) -> some View {
    modifier(
      ImageEffectModifier(effect: effect, phase: phase, center: center, amplitude: amplitude))
  }
}
