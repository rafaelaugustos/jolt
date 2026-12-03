import SwiftUI

private struct ValueBorder: ViewModifier {
  @ObservedObject var radius: JoltMotionValue
  @ObservedObject var width: JoltMotionValue
  @ObservedObject var color: JoltColorValue
  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: max(0, radius.value), style: .continuous)
    content.clipShape(shape)
      .overlay {
        shape.strokeBorder(color.value.swiftUIColor, lineWidth: max(0, width.value))
          .allowsHitTesting(false)
      }
      .contentShape(shape).transaction { $0.animation = nil }
  }
}
extension View {
  /// Clips content and hit testing to the same rounded rectangle; its stroke is drawn inside.
  public func joltBorder(radius: JoltMotionValue, width: JoltMotionValue, color: JoltColorValue)
    -> some View
  {
    modifier(ValueBorder(radius: radius, width: width, color: color))
  }
}
