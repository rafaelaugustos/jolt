import JoltCore
import SwiftUI

public typealias JoltScene = JoltCore.JoltScene
public typealias JoltSceneFrame = JoltCore.JoltSceneFrame
public typealias JoltSceneNode = JoltCore.JoltSceneNode
public typealias JoltSceneCue = JoltCore.JoltSceneCue
public typealias JoltSceneError = JoltCore.JoltSceneError

private struct FrameModifier: ViewModifier {
  let pose: JoltPose
  let shadowColor: Color
  func body(content: Content) -> some View {
    content
      .modifier(JoltShadowEffect(channels: JoltShadowChannels(pose.shadow), color: shadowColor))
      .modifier(JoltDepthModifier(channels: .init(pose)))
      .opacity(pose.opacity)
      .transaction { $0.animation = nil }
  }
}

extension View {
  /// Draws one sampled node as it is, without animating toward it. A missing node leaves the view
  /// alone. Read paint, such as `backgroundColor`, from the node's `colors`.
  ///
  /// The frame already has its motion, so pass `reducedMotion` to `JoltScene` instead.
  public func joltFrame(_ node: JoltSceneNode?, shadowColor: Color = .black) -> some View {
    modifier(FrameModifier(pose: node?.pose ?? .identity, shadowColor: shadowColor))
  }
}

extension Color {
  public init(_ color: JoltColor) {
    self.init(.sRGB, red: color.red, green: color.green, blue: color.blue, opacity: color.alpha)
  }
}
