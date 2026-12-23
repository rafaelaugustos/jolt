import JoltSwiftUI
import SwiftUI

@MainActor private final class GraphGestureModel: ObservableObject {
  static let frame = CGSize(width: 320, height: 240)
  let photo = try! JoltInteractionGraph(
    JoltMotionDocument([
      "version": 1, "parameters": ["width": nil, "height": nil],
      "interactions": [
        "cropper": [
          "inputs": [
            "pan": ["kind": "pan", "target": "photo", "axis": "both"],
            "pinch": ["kind": "pinch", "target": "photo"],
            "turn": ["kind": "rotate", "target": "photo"],
          ],
          "values": [
            "x": [
              "kind": "drag", "input": "pan", "axis": "x", "rubberband": 0.4,
              "bounds": [["param": "width", "scale": -0.5], ["param": "width", "scale": 0.5]],
              "release": ["spring": "smooth"],
            ],
            "y": [
              "kind": "drag", "input": "pan", "axis": "y", "rubberband": 0.4,
              "bounds": [["param": "height", "scale": -0.5], ["param": "height", "scale": 0.5]],
              "release": ["spring": "smooth"],
            ],
            "scale": [
              "kind": "drag", "input": "pinch", "bounds": [1, 4], "rubberband": 0.3, "initial": 1,
              "release": ["spring": "smooth"],
            ],
            "angle": [
              "kind": "drag", "input": "turn",
              "release": ["snap": [-180, -90, 0, 90, 180], "spring": "smooth"],
            ],
          ],
          "bindings": [
            ["target": "photo", "property": "x", "value": "x"],
            ["target": "photo", "property": "y", "value": "y"],
            ["target": "photo", "property": "scale", "value": "scale"],
            ["target": "photo", "property": "rotate", "value": "angle"],
          ],
        ]
      ],
    ]), interaction: "cropper",
    parameters: ["width": frame.width, "height": frame.height])
  let divider = try! JoltInteractionGraph(
    JoltMotionDocument([
      "version": 1, "parameters": ["width": nil],
      "interactions": [
        "compare": [
          "inputs": ["pan": ["kind": "pan", "target": "frame", "axis": "x"]],
          "values": [
            "split": [
              "kind": "drag", "input": "pan", "axis": "x", "start": "pointer",
              "initial": ["param": "width", "scale": 0.5], "bounds": [0, ["param": "width"]],
              "release": ["spring": "smooth"],
            ]
          ],
          "bindings": [["target": "divider", "property": "x", "value": "split"]],
        ]
      ],
    ]), interaction: "compare", parameters: ["width": frame.width])
  func reset() {
    for (name, target) in [("x", 0.0), ("y", 0), ("scale", 1), ("angle", 0)] {
      try? photo.move(name, to: target)
    }
  }
}

struct GraphGesturesLab: View {
  @StateObject private var model = GraphGestureModel()
  private let size = GraphGestureModel.frame
  private let accent = LabFrame<EmptyView>.accent
  var body: some View {
    LabFrame(title: "GRAPH GESTURES", headline: "Pinch, turn, compare.") {
      LabSection(title: "Pan, pinch and rotate one photo") {
        CovePhoto().scaledToFill().frame(width: size.width, height: size.height)
          .clipShape(RoundedRectangle(cornerRadius: 18))
          .accessibilityElement().accessibilityLabel("Photo")
          .accessibilityIdentifier("gesture-photo")
          .joltInteraction(model.photo, slot: "photo")
          .frame(width: size.width, height: size.height).clipped()
          .frame(maxWidth: .infinity)
        PhotoValues(graph: model.photo)
        Button("Reset photo") { model.reset() }.accessibilityIdentifier("gesture-reset")
      }
      LabSection(title: "Touch where the divider should be") {
        ZStack(alignment: .leading) {
          CovePhoto().scaledToFill().frame(width: size.width, height: 170).clipped()
            .saturation(0)
          SplitReveal(graph: model.divider, width: size.width)
          Rectangle().fill(accent).frame(width: 4, height: 170).offset(x: -2)
            .joltInteraction(model.divider, slot: "divider")
            .accessibilityElement().accessibilityLabel("Divider")
            .accessibilityIdentifier("gesture-line")
        }
        .frame(width: size.width, height: 170).clipShape(RoundedRectangle(cornerRadius: 18))
        .contentShape(Rectangle())
        .joltInteraction(model.divider, slot: "frame")
        .accessibilityElement(children: .contain).accessibilityLabel("Comparison")
        .accessibilityIdentifier("gesture-divider")
        .frame(maxWidth: .infinity)
        SplitValue(graph: model.divider)
        Button("Center") { try? model.divider.move("split", to: size.width / 2) }
          .accessibilityIdentifier("gesture-center")
      }
    }.buttonStyle(.bordered)
  }
}
private struct SplitReveal: View {
  @ObservedObject var graph: JoltInteractionGraph
  let width: Double
  var body: some View {
    CovePhoto().scaledToFill().frame(width: width, height: 170).clipped()
      .mask(alignment: .leading) {
        Rectangle().frame(width: max(0, (try? graph.value("split")) ?? 0))
      }
  }
}
private struct SplitValue: View {
  @ObservedObject var graph: JoltInteractionGraph
  var body: some View {
    Text("Split at \(Int(((try? graph.value("split")) ?? 0).rounded())) pt")
      .font(.system(.caption, design: .monospaced)).foregroundStyle(.secondary)
      .accessibilityIdentifier("gesture-split")
  }
}
private struct PhotoValues: View {
  @ObservedObject var graph: JoltInteractionGraph
  private func value(_ name: String) -> Double { (try? graph.value(name)) ?? 0 }
  var body: some View {
    Text(
      verbatim: String(
        format: "Scale %.2f · Turn %.0f° · At %.0f, %.0f", value("scale"), value("angle"),
        value("x"), value("y"))
    )
    .font(.system(.caption, design: .monospaced)).foregroundStyle(.secondary)
    .accessibilityIdentifier("gesture-values")
  }
}
