import SwiftUI

/// Spoken text of `JoltBottomSheet`. `value` receives the selected stop, `nil` when closed, and
/// the visible height in points.
public struct JoltSheetAccessibility {
  public var expand: String
  public var collapse: String
  public var dismiss: String
  public var value: @MainActor (JoltSheetSnap?, Double) -> String
  public init(
    expand: String = "Expand", collapse: String = "Collapse", dismiss: String = "Dismiss",
    value: @escaping @MainActor (JoltSheetSnap?, Double) -> String = { _, height in
      "\(Int(height)) points"
    }
  ) {
    self.expand = expand
    self.collapse = collapse
    self.dismiss = dismiss
    self.value = value
  }
}

/// Spoken text of `JoltReorderList` and `JoltReorderCollection`. `handle` receives the row key;
/// `position` receives the one-based position and the row count. Horizontal lists and grids use
/// `moveBack` and `moveForward`.
public struct JoltReorderAccessibility {
  public var handle: @MainActor (String) -> String
  public var position: @MainActor (Int, Int) -> String
  public var moveUp: String
  public var moveDown: String
  public var moveBack: String
  public var moveForward: String
  public init(
    handle: @escaping @MainActor (String) -> String = { "Move \($0)" },
    position: @escaping @MainActor (Int, Int) -> String = { "Position \($0) of \($1)" },
    moveUp: String = "Move up", moveDown: String = "Move down",
    moveBack: String = "Move back", moveForward: String = "Move forward"
  ) {
    self.handle = handle
    self.position = position
    self.moveUp = moveUp
    self.moveDown = moveDown
    self.moveBack = moveBack
    self.moveForward = moveForward
  }
}

/// Names of the accessibility actions added by `joltGestures`.
public struct JoltGestureAccessibility {
  public var rotateLeft: String
  public var rotateRight: String
  public var reset: String
  public init(
    rotateLeft: String = "Rotate left", rotateRight: String = "Rotate right",
    reset: String = "Reset transform"
  ) {
    self.rotateLeft = rotateLeft
    self.rotateRight = rotateRight
    self.reset = reset
  }
}

/// Names of the accessibility actions added by `joltDropSource` and `joltDropHandle`. `move`
/// receives the target's label.
public struct JoltDropAccessibility {
  public var move: @MainActor (String) -> String
  public var cancel: String
  public init(
    move: @escaping @MainActor (String) -> String = { "Move to \($0)" },
    cancel: String = "Return to origin"
  ) {
    self.move = move
    self.cancel = cancel
  }
}
