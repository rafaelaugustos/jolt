import JoltSwiftUI
import SwiftUI

struct ReorderLab: View {
  @StateObject private var strip = try! JoltReorderModel(
    ["Cove", "Ridge", "Delta", "Mesa", "Fjord", "Dune", "Grove", "Atoll"], rowHeight: 96,
    spacing: 10, layout: .horizontal)
  @StateObject private var grid = try! JoltReorderModel(
    (1...18).map(String.init), rowHeight: 84, spacing: 10, layout: .grid(columns: 3))
  private let accent = LabFrame<EmptyView>.accent
  var body: some View {
    LabFrame(title: "REORDER", headline: "Sideways and in a grid.") {
      LabSection(title: "Horizontal") {
        JoltReorderCollection(strip) { key in
          VStack(spacing: 6) {
            Image(systemName: "leaf.fill")
            Text(key).font(.subheadline.bold())
          }
          .foregroundStyle(.black).frame(maxWidth: .infinity, maxHeight: .infinity)
          .background(accent, in: RoundedRectangle(cornerRadius: 16))
        }.frame(height: 88)
        Text(strip.keys.joined(separator: " ")).font(.system(.caption2, design: .monospaced))
          .foregroundStyle(.secondary).accessibilityIdentifier("strip-order")
      }
      LabSection(title: "Grid") {
        JoltReorderCollection(grid) { key in
          Text(key).font(.title2.bold()).frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(
              Color(hue: (Double(key) ?? 0) / 18, saturation: 0.55, brightness: 0.75),
              in: RoundedRectangle(cornerRadius: 16))
        }.frame(height: 366)
        Text(grid.keys.joined(separator: " ")).font(.system(.caption2, design: .monospaced))
          .foregroundStyle(.secondary).accessibilityIdentifier("grid-order")
      }
    }
  }
}
