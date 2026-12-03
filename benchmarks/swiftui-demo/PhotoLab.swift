import JoltSwiftUI
import SwiftUI

struct CovePhoto: View {
  private let photo: Image?
  init() {
    let url = Bundle.main.url(forResource: "cove", withExtension: "png")
    #if os(macOS)
      photo = url.flatMap { NSImage(contentsOf: $0) }.map { Image(nsImage: $0) }
    #else
      photo = url.flatMap { UIImage(contentsOfFile: $0.path) }.map { Image(uiImage: $0) }
    #endif
  }
  var body: some View {
    if let photo { photo.resizable() } else { Text("Photo unavailable") }
  }
}

private struct PhotoReadout: View {
  @ObservedObject var gestures: JoltGestureModel
  var body: some View {
    Text(
      "Zoom \(gestures.position.scale, specifier: "%.2f")× · x \(gestures.position.x, specifier: "%.0f") · y \(gestures.position.y, specifier: "%.0f")"
    )
    .font(.caption.monospacedDigit()).accessibilityIdentifier("photo-status")
  }
}
struct PhotoLab: View {
  @StateObject private var model = try! JoltPhotoZoomModel(
    imageSize: .init(width: 800, height: 1200))
  @State private var open = true
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text("Cove").font(.largeTitle.bold())
      if open {
        Text("Pinch or double-tap to zoom. Drag to explore.")
        JoltPhotoZoom(model, onDismiss: { open = false }) { CovePhoto() }
          .frame(maxWidth: 420).frame(height: 320).accessibilityIdentifier("photo-cove")
        PhotoReadout(gestures: model.gestures)
      } else {
        Button("Open photo") { open = true }.accessibilityIdentifier("photo-open")
      }
    }.padding(24)
  }
}
