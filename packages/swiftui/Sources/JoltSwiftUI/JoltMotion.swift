public import JoltCore
import SwiftUI

#if os(macOS)
  import AppKit
#else
  import UIKit
#endif
@MainActor enum JoltAccessibility {
  static var reducedMotion: Bool {
    #if os(macOS)
      NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    #else
      UIAccessibility.isReduceMotionEnabled
    #endif
  }
}
public typealias JoltPose = JoltCore.JoltPose
public typealias JoltTransition = JoltCore.JoltTransition
public typealias JoltPreset = JoltCore.JoltPreset
public typealias JoltSpring = JoltCore.JoltSpring
public typealias JoltEase = JoltCore.JoltEase
public typealias JoltError = JoltCore.JoltError
public typealias JoltPresetParameters = JoltCore.JoltPresetParameters
public typealias JoltDirection = JoltCore.JoltDirection
public typealias JoltRecipe = JoltCore.JoltRecipe
public typealias JoltProgressStop = JoltCore.JoltProgressStop
public typealias JoltAttention = JoltCore.JoltAttention

extension JoltTransition {
  var animation: Animation {
    let animation: Animation
    switch kind {
    case .tween(let milliseconds, let curve):
      animation = .timingCurve(
        curve[0], curve[1], curve[2], curve[3], duration: milliseconds / 1000)
    case .spring(let mass, let stiffness, let damping):
      animation = .interpolatingSpring(
        mass: mass, stiffness: stiffness, damping: damping, initialVelocity: 0)
    case .gravity(let acceleration, let restitution):
      animation = .init(GravityAnimation(acceleration: acceleration, restitution: restitution))
    case .segments(let milliseconds, let stops):
      animation = .init(SegmentsAnimation(milliseconds: milliseconds, stops: stops))
    }
    return delay == 0 ? animation : animation.delay(delay / 1000)
  }
}

private struct GravityFall: AnimationStateKey {
  static let defaultValue: JoltGravityMotion? = nil
}
/// Falls along the straight line of the change, so `acceleration` is in the units of that change.
struct GravityAnimation: CustomAnimation {
  let acceleration: Double, restitution: Double
  func animate<V: VectorArithmetic>(
    value: V, time: TimeInterval, context: inout AnimationContext<V>
  ) -> V? {
    let distance = value.magnitudeSquared.squareRoot()
    guard distance > 0, distance.isFinite else { return nil }
    let fall: JoltGravityMotion
    if let solved = context.state[GravityFall.self], solved.to == distance {
      fall = solved
    } else {
      guard
        let solved = try? JoltGravityMotion(
          from: 0, to: distance, acceleration: acceleration, restitution: restitution)
      else { return nil }
      fall = solved
      context.state[GravityFall.self] = solved
    }
    let sample = fall.sample(at: time * 1000)
    return sample.completed ? nil : value.scaled(by: sample.position / distance)
  }
}
struct SegmentsAnimation: CustomAnimation {
  let milliseconds: Double
  let stops: [JoltProgressStop]
  func animate<V: VectorArithmetic>(
    value: V, time: TimeInterval, context: inout AnimationContext<V>
  ) -> V? {
    let elapsed = time * 1000
    guard elapsed < milliseconds else { return nil }
    return value.scaled(by: JoltCurve.segments(elapsed / milliseconds, stops))
  }
}

private struct JoltReduceMotionKey: EnvironmentKey {
  static let defaultValue = false
}
extension EnvironmentValues {
  /// Application preference; the system preference still takes precedence.
  public var joltReduceMotion: Bool {
    get { self[JoltReduceMotionKey.self] }
    set { self[JoltReduceMotionKey.self] = newValue }
  }
  /// Effective setting for custom scrolling/interaction: app OR system Reduce Motion.
  public var joltEffectiveReduceMotion: Bool { accessibilityReduceMotion || joltReduceMotion }
}

@MainActor private final class PoseArrival: ObservableObject {
  var visible = false
  var generation = 0
  func observe(_ transaction: inout Transaction, style: JoltHapticStyle?, enabled: Bool) {
    generation += 1
    guard visible, enabled, let style, transaction.animation != nil else { return }
    let epoch = generation
    transaction.addAnimationCompletion(criteria: .logicallyComplete) { [weak self] in
      guard let self, self.visible, self.generation == epoch else { return }
      JoltHaptic.perform(style)
    }
  }
}
private struct MotionModifier: ViewModifier {
  let pose: JoltPose
  let transition: JoltTransition
  let opacityTransition: JoltTransition
  var shadowColor: Color = .black
  var consumesPerspective = true
  @StateObject private var arrival = PoseArrival()
  @Environment(\.accessibilityReduceMotion) private var reduced
  @JoltSceneActivity private var sceneActive
  @Environment(\.joltReduceMotion) private var appReduced
  func body(content: Content) -> some View {
    let shadow = JoltShadowChannels(pose.shadow)
    content
      .modifier(JoltShadowEffect(channels: shadow, color: shadowColor))
      .modifier(JoltDepthModifier(channels: .init(pose), consumes: consumesPerspective))
      .transaction(value: pose) { transaction in
        arrival.observe(&transaction, style: transition.arrivalHaptic ?? opacityTransition.arrivalHaptic,
          enabled: sceneActive && !reduced && !appReduced)
      }
      .animation(
        reduced || appReduced || !sceneActive ? nil : transition.animation,
        value: pose.transform + (0..<4).map { shadow.storage[$0] }
      )
      .opacity(pose.opacity)
      .animation(sceneActive ? opacityTransition.animation : nil, value: pose.opacity)
      .onAppear { arrival.visible = true }
      .onDisappear { arrival.visible = false; arrival.generation += 1 }
      .onChange(of: sceneActive && !reduced && !appReduced) { _, enabled in
        if !enabled { arrival.generation += 1 }
      }
      .modifier(JoltActivityProvider($sceneActive))
  }
}

extension View {
  /// Request reduced motion for this subtree. Never overrides the system accessibility preference.
  public func joltReduceMotion(_ enabled: Bool) -> some View {
    environment(\.joltReduceMotion, enabled)
  }

  /// Finite state-driven motion. SwiftUI owns interruption and removal; Jolt adds no timer or JS runtime.
  /// Transforms and the shadow settle immediately under Reduce Motion; opacity keeps its transition.
  /// The pose's shadow is drawn in `shadowColor`, whose alpha multiplies the shadow's opacity.
  public func joltMotion(
    to pose: JoltPose, transition: JoltTransition = .spring(.smooth),
    opacity: JoltTransition? = nil, shadowColor: Color = .black
  ) -> some View {
    modifier(
      MotionModifier(
        pose: pose, transition: transition, opacityTransition: opacity ?? transition,
        shadowColor: shadowColor))
  }
  func joltMotion(
    to pose: JoltPose, transition: JoltTransition, shadowColor: Color, consumesPerspective: Bool
  ) -> some View {
    modifier(
      MotionModifier(
        pose: pose, transition: transition, opacityTransition: transition,
        shadowColor: shadowColor, consumesPerspective: consumesPerspective))
  }
  /// A supported shared Jolt recipe. `active` selects its endpoint, not structural presence.
  public func joltPreset(
    _ preset: JoltPreset, active: Bool, parameters: JoltPresetParameters = .none
  ) -> some View {
    let recipe = preset.recipe(parameters)
    return modifier(
      MotionModifier(
        pose: active ? recipe.to : recipe.from, transition: recipe.transformTransition,
        opacityTransition: recipe.opacityTransition))
  }
}
