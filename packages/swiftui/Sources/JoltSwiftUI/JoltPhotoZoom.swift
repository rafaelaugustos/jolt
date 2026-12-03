import SwiftUI

/// Aspect-fill framing: scale 1 covers the viewport; each axis pans only over pixels outside it.
@MainActor public final class JoltPhotoZoomModel: ObservableObject, JoltResource {
  public let gestures: JoltGestureModel
  public let imageSize: CGSize
  @Published public private(set) var viewport: CGSize = .zero
  public var disposed: Bool { gestures.disposed }
  public init(imageSize: CGSize, maximumScale: Double = 4, clock: JoltClock = .shared) throws {
    guard (1e-6...1e9).contains(imageSize.width), (1e-6...1e9).contains(imageSize.height),
      maximumScale.isFinite, (1...100).contains(maximumScale)
    else { throw JoltError.invalidMotion }
    self.imageSize = imageSize
    gestures = try .init(
      bounds: .init(x: -1e6...1e6, y: -1e6...1e6), scale: 1...maximumScale, clock: clock)
    gestures.boundsForScale = { [weak self] scale in
      guard let self else { return try! .init(x: 0...0, y: 0...0) }
      let image = self.baseSize
      let x = min(1e6, max(0, (image.width * scale - self.viewport.width) / 2))
      let y = min(1e6, max(0, (image.height * scale - self.viewport.height) / 2))
      return try! .init(x: -x...x, y: -y...y)
    }
  }
  var baseSize: CGSize {
    let ratio = max(viewport.width / imageSize.width, viewport.height / imageSize.height)
    return .init(width: imageSize.width * ratio, height: imageSize.height * ratio)
  }
  public func resize(to size: CGSize) {
    guard !disposed, size != viewport, size.width.isFinite, size.height.isFinite, size.width > 0,
      size.height > 0
    else { return }
    viewport = size
    try? gestures.change()
  }
  public func toggleZoom(at point: CGPoint, reducedMotion: Bool = false) throws {
    let pose = gestures.position
    let next = pose.scale > 1.001 ? 1 : min(2.5, gestures.scaleRange.upperBound)
    let target =
      next == 1
      ? try JoltGesturePosition()
      : try pose.transformed(
        scale: next, rotate: 0,
        focalX: point.x - viewport.width / 2, focalY: point.y - viewport.height / 2)
    try gestures.settle(to: target, reducedMotion: reducedMotion)
  }
  public func pause() { gestures.pause() }
  public func play() { gestures.play() }
  public func suspend() { gestures.suspend() }
  public func resume() {
    gestures.resume()
    try? gestures.change()
  }
  public func dispose() { gestures.dispose() }
}

public struct JoltPhotoZoom<Content: View>: View {
  @ObservedObject private var model: JoltPhotoZoomModel
  @ObservedObject private var gestures: JoltGestureModel
  private let content: Content
  private let dismiss: (() -> Void)?
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  @JoltSceneActivity private var active
  @State private var visible = false
  @State private var magnification = 1.0
  @State private var pan = CGSize.zero
  @State private var dismissOffset = 0.0
  @State private var dismissing = false
  public init(
    _ model: JoltPhotoZoomModel, onDismiss: (() -> Void)? = nil, @ViewBuilder content: () -> Content
  ) {
    self.model = model
    gestures = model.gestures
    dismiss = onDismiss
    self.content = content()
  }
  private func sync() {
    if visible && active {
      model.resume()
    } else {
      model.suspend()
      pan = .zero
      magnification = 1
      dismissing = false
      dismissOffset = 0
    }
  }
  public var body: some View {
    GeometryReader { geo in
      let size = geo.size
      let drag = DragGesture(minimumDistance: 4, coordinateSpace: .local).onChanged { event in
        guard gestures.begin(.pan) else { return }
        if pan == .zero {
          dismissing =
            dismiss != nil && gestures.position.scale <= 1.001
            && abs(event.translation.height) > abs(event.translation.width)
        }
        if dismissing {
          dismissOffset = event.translation.height
        } else {
          try? gestures.change(
            pan: .init(
              width: event.translation.width - pan.width,
              height: event.translation.height - pan.height))
        }
        pan = event.translation
      }.onEnded { event in
        let commit = dismissing && abs(event.translation.height) >= min(120, size.height * 0.25)
        gestures.end(.pan)
        pan = .zero
        dismissing = false
        if commit { dismiss?() }
        withAnimation(reduced ? nil : .spring(duration: 0.25)) { dismissOffset = 0 }
      }
      let pinch = MagnifyGesture().onChanged { event in
        guard gestures.begin(.pinch) else { return }
        dismissing = false
        dismissOffset = 0
        try? gestures.change(
          magnification: event.magnification / magnification,
          around: .init(
            x: (event.startAnchor.x - 0.5) * size.width,
            y: (event.startAnchor.y - 0.5) * size.height))
        magnification = event.magnification
      }.onEnded { _ in
        magnification = 1
        gestures.end(.pinch)
      }
      ZStack {
        Color.black.opacity(max(0, 1 - abs(dismissOffset) / max(1, size.height / 2)))
        content.frame(width: model.baseSize.width, height: model.baseSize.height)
          .scaleEffect(gestures.position.scale)
          .offset(x: gestures.position.x, y: gestures.position.y + dismissOffset)
      }.frame(width: size.width, height: size.height).clipped().contentShape(Rectangle())
        .gesture(drag.simultaneously(with: pinch))
        .simultaneousGesture(
          SpatialTapGesture(count: 2).onEnded { event in
            try? model.toggleZoom(at: event.location, reducedMotion: reduced)
          }
        )
        .accessibilityAction(named: Text("Toggle zoom")) {
          try? model.toggleZoom(
            at: .init(x: size.width / 2, y: size.height / 2), reducedMotion: reduced)
        }
        .onAppear {
          model.resize(to: size)
          visible = true
          sync()
        }
        .onChange(of: size) { _, next in model.resize(to: next) }
    }.onDisappear {
      visible = false
      sync()
    }.onChange(of: active) { _, _ in sync() }
      .modifier(JoltActivityProvider($active))
  }
}
