import JoltCore
import SwiftUI

public typealias JoltScene = JoltCore.JoltScene
public typealias JoltSceneFrame = JoltCore.JoltSceneFrame
public typealias JoltSceneNode = JoltCore.JoltSceneNode
public typealias JoltSceneCue = JoltCore.JoltSceneCue
public typealias JoltSceneError = JoltCore.JoltSceneError
public typealias JoltSceneCamera = JoltCore.JoltSceneCamera
public typealias JoltStagedScene = JoltCore.JoltStagedScene
public typealias JoltSceneStaging = JoltCore.JoltSceneStaging
public typealias JoltStageSize = JoltCore.JoltStageSize
public typealias JoltStageRect = JoltCore.JoltStageRect
public typealias JoltStageBox = JoltCore.JoltStageBox
public typealias JoltStageAudio = JoltCore.JoltStageAudio
public typealias JoltAudioDrive = JoltCore.JoltAudioDrive
public typealias JoltAudioMark = JoltCore.JoltAudioMark
public typealias JoltAudioEnvelope = JoltCore.JoltAudioEnvelope
public typealias JoltSecondaryMotion = JoltCore.JoltSecondaryMotion
public typealias JoltStageConstraint = JoltCore.JoltStageConstraint
public typealias JoltStageCamera = JoltCore.JoltStageCamera
public typealias JoltRecorder = JoltCore.JoltRecorder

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

private struct LensModifier: ViewModifier {
  let blur: Double?
  let order: Double?
  func body(content: Content) -> some View {
    if let blur {
      content.blur(radius: blur).zIndex(order ?? 0)
    } else {
      content.zIndex(order ?? 0)
    }
  }
}

extension View {
  /// Draws one sampled node as it is, without animating toward it. A missing node leaves the view
  /// alone. Read paint, such as `backgroundColor`, from the node's `colors`.
  ///
  /// The frame already has its motion, so pass `reducedMotion` to `JoltScene` instead.
  ///
  /// A staged scene with a camera adds the blur of what is out of focus and the order nodes
  /// stack in. The order applies among siblings, so keep the nodes in one `ZStack`.
  @ViewBuilder
  public func joltFrame(_ node: JoltSceneNode?, shadowColor: Color = .black) -> some View {
    let framed = modifier(FrameModifier(pose: node?.pose ?? .identity, shadowColor: shadowColor))
    if let numbers = node?.numbers, numbers["blur"] != nil || numbers["zIndex"] != nil {
      framed.modifier(LensModifier(blur: numbers["blur"], order: numbers["zIndex"]))
    } else {
      framed
    }
  }
}

extension Color {
  public init(_ color: JoltColor) {
    self.init(.sRGB, red: color.red, green: color.green, blue: color.blue, opacity: color.alpha)
  }
}
