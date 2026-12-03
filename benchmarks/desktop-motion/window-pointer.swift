// Receives global Core Graphics coordinates, or prints the current pointer position.
import CoreGraphics
import Foundation

if CommandLine.arguments.count == 1 {
    guard let point = CGEvent(source: nil)?.location else { exit(1) }
    print("\(point.x) \(point.y)")
} else {
    guard CommandLine.arguments.count >= 3,
          let x = Double(CommandLine.arguments[1]), let y = Double(CommandLine.arguments[2]),
          let event = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved,
                              mouseCursorPosition: CGPoint(x: x, y: y), mouseButton: .left)
    else { exit(1) }
    guard CGPreflightPostEventAccess() else {
        FileHandle.standardError.write(Data("macOS denied permission to post pointer events.\n".utf8))
        exit(2)
    }
    event.post(tap: .cghidEventTap)
    if CommandLine.arguments.dropFirst(3).first == "press" {
        let location = CGPoint(x: x, y: y)
        Thread.sleep(forTimeInterval: 0.15)
        CGEvent(mouseEventSource: nil, mouseType: .leftMouseDown, mouseCursorPosition: location, mouseButton: .left)?.post(tap: .cghidEventTap)
        Thread.sleep(forTimeInterval: 0.75)
        CGEvent(mouseEventSource: nil, mouseType: .leftMouseUp, mouseCursorPosition: location, mouseButton: .left)?.post(tap: .cghidEventTap)
    }
    if CommandLine.arguments.dropFirst(3).first == "space" {
        CGEvent(keyboardEventSource: nil, virtualKey: 49, keyDown: true)?.post(tap: .cghidEventTap)
        Thread.sleep(forTimeInterval: 0.5)
        CGEvent(keyboardEventSource: nil, virtualKey: 49, keyDown: false)?.post(tap: .cghidEventTap)
    }
}
