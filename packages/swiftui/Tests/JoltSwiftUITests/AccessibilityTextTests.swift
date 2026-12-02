import SwiftUI
import XCTest

@testable import JoltSwiftUI

final class AccessibilityTextTests: XCTestCase {
  @MainActor func testDefaultsKeepTheEnglishText() {
    let sheet = JoltSheetAccessibility()
    XCTAssertEqual([sheet.expand, sheet.collapse, sheet.dismiss], ["Expand", "Collapse", "Dismiss"])
    XCTAssertEqual(sheet.value(.fraction(0.5), 311.8), "311 points")
    XCTAssertEqual(sheet.value(nil, 0), "0 points")
    let reorder = JoltReorderAccessibility()
    XCTAssertEqual(reorder.handle("Inbox"), "Move Inbox")
    XCTAssertEqual(reorder.position(2, 5), "Position 2 of 5")
    XCTAssertEqual([reorder.moveUp, reorder.moveDown], ["Move up", "Move down"])
    let gestures = JoltGestureAccessibility()
    XCTAssertEqual(
      [gestures.rotateLeft, gestures.rotateRight, gestures.reset],
      ["Rotate left", "Rotate right", "Reset transform"])
    let drop = JoltDropAccessibility()
    XCTAssertEqual(drop.move("Archive"), "Move to Archive")
    XCTAssertEqual(drop.cancel, "Return to origin")
  }
  @MainActor func testReplacementsReceiveTheStopThePositionAndTheTarget() {
    let sheet = JoltSheetAccessibility(
      expand: "Expandir", collapse: "Recolher", dismiss: "Fechar",
      value: { point, height in
        switch point {
        case nil: return "Fechado"
        case .fraction(0.5): return "Meio aberto"
        default: return "\(Int(height)) pontos"
        }
      })
    XCTAssertEqual(sheet.value(nil, 0), "Fechado")
    XCTAssertEqual(sheet.value(.fraction(0.5), 300), "Meio aberto")
    XCTAssertEqual(sheet.value(.points(180), 180), "180 pontos")
    let reorder = JoltReorderAccessibility(
      handle: { "Mover \($0)" }, position: { "Posição \($0) de \($1)" },
      moveUp: "Mover para cima", moveDown: "Mover para baixo")
    XCTAssertEqual(reorder.handle("Entrada"), "Mover Entrada")
    XCTAssertEqual(reorder.position(1, 3), "Posição 1 de 3")
    XCTAssertEqual(JoltDropAccessibility(move: { "Mover para \($0)" }).move("Arquivo"), "Mover para Arquivo")
  }
  @MainActor func testComponentsTakeTheirTextAsParameters() throws {
    let clock = JoltClock.testClock()
    let sheet = try JoltSheetModel(snaps: [.points(180), .fraction(0.5)], clock: clock)
    let order = try JoltReorderModel(["a", "b"], clock: clock)
    let gestures = try JoltGestureModel(
      bounds: try .init(x: -100...100, y: -100...100), clock: clock)
    let drag = try JoltDragModel(bounds: try .init(x: -100...100, y: -100...100), clock: clock)
    let zones = try JoltDropZones([.init("archive", label: "Arquivo")], clock: clock)
    let screen = VStack {
      JoltBottomSheet(
        sheet, label: "Detalhes",
        accessibility: .init(
          expand: "Expandir", collapse: "Recolher", dismiss: "Fechar",
          value: { point, _ in point == nil ? "Fechado" : "Aberto" })
      ) {
        Color.clear
      } content: {
        Text("Conteúdo")
      }
      JoltReorderList(
        order,
        accessibility: .init(
          handle: { "Mover \($0)" }, position: { "Posição \($0) de \($1)" },
          moveUp: "Mover para cima", moveDown: "Mover para baixo")
      ) { Text($0) }
      Color.red.joltGestures(
        gestures,
        accessibility: .init(
          rotateLeft: "Girar à esquerda", rotateRight: "Girar à direita", reset: "Restaurar"))
      Color.blue.joltDrag(drag, accessibilityValue: { "x \(Int($0.x)), y \(Int($0.y))" })
      Color.green.joltDropHandle(
        zones, accessibility: .init(move: { "Mover para \($0)" }, cancel: "Voltar")
      ).joltDropSource(
        zones, accessibility: .init(move: { "Mover para \($0)" }, cancel: "Voltar"))
    }.frame(width: 320, height: 640)
    let renderer = ImageRenderer(content: screen)
    XCTAssertNotNil(renderer.cgImage)
    for resource in [sheet, order, gestures, drag, zones] as [any JoltResource] {
      resource.dispose()
    }
    XCTAssertEqual(clock.activeCount, 0)
  }
}
