import JoltSwiftUI
import SwiftUI

/// The documents of demo/src/interaction-graphs.ts, written as Swift literals.
enum GraphDocuments {
  static let dragSnap = JoltMotionDocument([
    "version": 1, "parameters": ["width": nil],
    "interactions": [
      "card": [
        "inputs": ["pan": ["kind": "pan", "target": "card", "axis": "x"]],
        "values": [
          "x": [
            "kind": "drag", "input": "pan", "axis": "x", "bounds": [0, ["param": "width"]],
            "rubberband": 0.55,
            "release": [
              "snap": [0, ["param": "width", "scale": 0.5], ["param": "width"]],
              "friction": 0.998, "spring": "snappy",
            ],
          ]
        ],
        "bindings": [["target": "card", "property": "x", "value": "x"]],
      ]
    ],
  ])
  static let press = JoltMotionDocument([
    "version": 1, "parameters": ["pressScale": 0.94],
    "curves": ["press": ["type": "spring", "duration": 250, "bounce": 0.2]],
    "interactions": [
      "button": [
        "inputs": ["touch": ["kind": "press", "target": "button"]],
        "values": [
          "pressed": ["kind": "spring", "follow": "touch.pressed", "spring": "press", "initial": 0]
        ],
        "bindings": [
          [
            "target": "button", "property": "scale", "value": "pressed",
            "map": ["input": [0, 1], "output": [1, ["param": "pressScale"]], "clamp": false],
          ]
        ],
      ]
    ],
  ])
  static let swipeDismiss = JoltMotionDocument([
    "version": 1, "parameters": ["width": nil],
    "interactions": [
      "row": [
        "inputs": ["swipe": ["kind": "pan", "target": "row", "axis": "x"]],
        "values": [
          "x": [
            "kind": "drag", "input": "swipe", "axis": "x",
            "release": [
              "snap": [0], "spring": "snappy",
              "dismiss": [
                "to": [["param": "width", "scale": -1], ["param": "width"]],
                "distance": ["param": "width", "scale": 0.4], "velocity": 800, "event": "dismiss",
              ],
            ],
          ],
          "distance": [
            "kind": "program", "inputs": ["x"],
            "program": [["op": "input", "a": 0], ["op": "abs", "a": 0]],
          ],
        ],
        "bindings": [
          ["target": "row", "property": "x", "value": "x"],
          [
            "target": "row", "property": "opacity", "value": "distance",
            "map": ["input": [0, ["param": "width"]], "output": [1, 0], "clamp": true],
          ],
        ],
      ]
    ],
  ])
  static let bottomSheet = JoltMotionDocument([
    "version": 1, "parameters": ["height": nil, "backdropOpacity": 0.4],
    "interactions": [
      "sheet": [
        "inputs": ["drag": ["kind": "pan", "target": "panel", "handle": "handle", "axis": "y"]],
        "values": [
          "y": [
            "kind": "drag", "input": "drag", "axis": "y",
            "initial": ["param": "height", "scale": 0.6], "bounds": [0, ["param": "height"]],
            "rubberband": 0.3,
            "release": [
              "snap": [0, ["param": "height", "scale": 0.6]], "spring": "smooth",
              "dismiss": [
                "to": ["param": "height"], "distance": ["param": "height", "scale": 0.25],
                "velocity": 1200, "event": "dismiss",
              ],
            ],
          ]
        ],
        "bindings": [
          ["target": "panel", "property": "y", "value": "y"],
          [
            "target": "backdrop", "property": "opacity", "value": "y",
            "map": [
              "input": [0, ["param": "height"]], "output": [["param": "backdropOpacity"], 0],
              "clamp": true,
            ],
          ],
        ],
        "events": ["expanded": ["value": "y", "crosses": 1, "direction": "down"]],
      ]
    ],
  ])
}

@MainActor final class GraphLabModel: ObservableObject {
  static let sheetHeight = 240.0
  @Published var card: JoltInteractionGraph
  @Published var press: JoltInteractionGraph
  @Published var row: JoltInteractionGraph
  @Published var sheet: JoltInteractionGraph
  @Published var status = "Drag, press, swipe or pull the sheet"
  private var retired = (frames: 0, events: 0)
  var frames: Int { retired.frames + [card, press, row, sheet].map(\.frames).reduce(0, +) }
  var events: Int { retired.events + [card, press, row, sheet].map(\.events).reduce(0, +) }

  init() {
    card = try! JoltInteractionGraph(
      GraphDocuments.dragSnap, interaction: "card", parameters: ["width": 240])
    press = try! JoltInteractionGraph(
      GraphDocuments.press, interaction: "button", parameters: ["pressScale": 0.86])
    row = try! JoltInteractionGraph(
      GraphDocuments.swipeDismiss, interaction: "row", parameters: ["width": 320])
    sheet = try! JoltInteractionGraph(
      GraphDocuments.bottomSheet, interaction: "sheet", parameters: ["height": Self.sheetHeight])
    listen(row: row)
    listen(sheet: sheet)
  }
  private func listen(row graph: JoltInteractionGraph) {
    try! graph.on("dismiss") { [weak self] value in
      self?.status = value < 0 ? "Row dismissed left" : "Row dismissed right"
    }
  }
  private func listen(sheet graph: JoltInteractionGraph) {
    try! graph.on("expanded") { [weak self] _ in self?.status = "Sheet expanded" }
    try! graph.on("dismiss") { [weak self] _ in self?.status = "Sheet dismissed" }
  }
  var rowWidth = 320.0
  func resetRow() {
    retire(row)
    row = try! JoltInteractionGraph(
      GraphDocuments.swipeDismiss, interaction: "row", parameters: ["width": rowWidth])
    listen(row: row)
  }
  func resetSheet() {
    retire(sheet)
    sheet = try! JoltInteractionGraph(
      GraphDocuments.bottomSheet, interaction: "sheet", parameters: ["height": Self.sheetHeight])
    listen(sheet: sheet)
  }
  private func retire(_ graph: JoltInteractionGraph) {
    retired.frames += graph.frames
    retired.events += graph.events
    graph.dispose()
  }
}

struct InteractionGraphsLab: View {
  @StateObject private var model = GraphLabModel()
  private let accent = Color(red: 0.86, green: 1, blue: 0.48)
  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("JOLT · INTERACTION GRAPHS").font(.caption.bold()).tracking(2).foregroundStyle(accent)
      Text("Declared once, run natively.").font(.system(size: 26, weight: .bold, design: .rounded))
      GraphCounter(model: model, card: model.card, press: model.press, row: model.row, sheet: model.sheet)
      section("Drag with snap") {
        DragTrack(graph: model.card, accent: accent)
        CardPosition(graph: model.card)
      }
      section("Press") {
        Text("Hold")
          .font(.headline).foregroundStyle(.black).frame(width: 150, height: 52)
          .background(accent, in: Capsule())
          .joltInteraction(model.press, slot: "button")
          .accessibilityIdentifier("graph-press")
          .frame(maxWidth: .infinity)
      }
      section("Swipe to dismiss") {
        GeometryReader { proxy in
          HStack {
            Image(systemName: "envelope.fill")
            Text("Swipe me away").font(.body.weight(.semibold))
            Spacer()
          }
          .padding(.horizontal, 16).frame(width: proxy.size.width, height: 52)
          .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 14))
          .joltInteraction(model.row, slot: "row")
          .accessibilityIdentifier("graph-row")
          .onChange(of: proxy.size.width, initial: true) { _, width in
            model.rowWidth = Double(width)
            try? model.row.update(parameters: ["width": Double(width)])
          }
        }
        .frame(height: 52)
        Button("Restore row") { model.resetRow() }.accessibilityIdentifier("graph-row-reset")
      }
      SheetStage(graph: model.sheet, accent: accent) { model.resetSheet() }
      Text(model.status).font(.footnote).foregroundStyle(.secondary).accessibilityIdentifier("graph-status")
    }
    .padding(18)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .background(Color(red: 0.06, green: 0.08, blue: 0.12))
    .preferredColorScheme(.dark)
  }
  private func section(_ title: String, @ViewBuilder content: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title.uppercased()).font(.caption2.bold()).tracking(1.5).foregroundStyle(.secondary)
      content()
    }
  }
}

private struct GraphCounter: View {
  @ObservedObject var model: GraphLabModel
  @ObservedObject var card: JoltInteractionGraph
  @ObservedObject var press: JoltInteractionGraph
  @ObservedObject var row: JoltInteractionGraph
  @ObservedObject var sheet: JoltInteractionGraph
  var body: some View {
    Text("Native frames: \(model.frames) · Swift events: \(model.events)")
      .font(.system(.footnote, design: .monospaced))
      .accessibilityIdentifier("graph-counter")
  }
}

private struct CardPosition: View {
  @ObservedObject var graph: JoltInteractionGraph
  var body: some View {
    Text("Card at \(Int(((try? graph.value("x")) ?? 0).rounded())) pt")
      .font(.system(.caption, design: .monospaced)).foregroundStyle(.secondary)
      .accessibilityIdentifier("graph-card-position")
  }
}

private struct DragTrack: View {
  @ObservedObject var graph: JoltInteractionGraph
  let accent: Color
  var body: some View {
    GeometryReader { proxy in
      ZStack(alignment: .leading) {
        Capsule().fill(Color.white.opacity(0.08))
          .accessibilityElement().accessibilityLabel("Track").accessibilityIdentifier("graph-track")
        HStack(spacing: 0) {
          ForEach(0..<3) { index in
            Circle().fill(Color.white.opacity(0.25)).frame(width: 6, height: 6)
              .frame(maxWidth: .infinity, alignment: index == 0 ? .leading : index == 1 ? .center : .trailing)
          }
        }
        .padding(.horizontal, 29)
        RoundedRectangle(cornerRadius: 16).fill(accent).frame(width: 64, height: 64)
          .overlay(Image(systemName: "hand.draw.fill").foregroundStyle(.black))
          .joltInteraction(graph, slot: "card")
          .accessibilityElement()
          .accessibilityLabel("Snapping card")
          .accessibilityIdentifier("graph-card")
      }
      .onChange(of: proxy.size.width, initial: true) { _, width in
        try? graph.update(parameters: ["width": max(0, Double(width) - 64)])
      }
    }
    .frame(height: 64)
  }
}

private struct SheetStage: View {
  @ObservedObject var graph: JoltInteractionGraph
  let accent: Color
  let reset: () -> Void
  var body: some View {
    ZStack(alignment: .top) {
      RoundedRectangle(cornerRadius: 18).fill(Color.white.opacity(0.05))
        .accessibilityElement().accessibilityLabel("Sheet stage").accessibilityIdentifier("graph-stage")
      VStack(spacing: 6) {
        Text("Content behind the sheet").font(.subheadline).foregroundStyle(.secondary)
        Button("Reset sheet", action: reset).accessibilityIdentifier("graph-sheet-reset")
      }
      .padding(.top, 20)
      Color.black.joltInteraction(graph, slot: "backdrop").allowsHitTesting(false)
      VStack(spacing: 12) {
        Capsule().fill(Color.white.opacity(0.6)).frame(width: 48, height: 6)
          .frame(maxWidth: .infinity).frame(height: 30).contentShape(Rectangle())
          .joltInteraction(graph, slot: "handle")
          .accessibilityElement()
          .accessibilityLabel("Sheet handle")
          .accessibilityIdentifier("graph-sheet-handle")
        Text("Sheet").font(.headline)
        Text("Pull up to expand, flick down to dismiss.").font(.footnote).foregroundStyle(.secondary)
        Spacer()
      }
      .frame(height: GraphLabModel.sheetHeight)
      .background(Color(red: 0.15, green: 0.18, blue: 0.24), in: RoundedRectangle(cornerRadius: 18))
      .joltInteraction(graph, slot: "panel")
    }
    .frame(height: GraphLabModel.sheetHeight)
    .clipShape(RoundedRectangle(cornerRadius: 18))
  }
}
