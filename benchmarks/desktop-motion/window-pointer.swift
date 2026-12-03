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
    let mode = CommandLine.arguments.dropFirst(3).first
    if mode == "drag", CommandLine.arguments.count == 6,
       let endX = Double(CommandLine.arguments[4]), let endY = Double(CommandLine.arguments[5]) {
        func post(_ kind: CGEventType, _ point: CGPoint) {
            CGEvent(mouseEventSource: nil, mouseType: kind, mouseCursorPosition: point, mouseButton: .left)?.post(tap: .cghidEventTap)
        }
        Thread.sleep(forTimeInterval: 0.1)
        post(.leftMouseDown, CGPoint(x: x, y: y))
        for step in 1...30 {
            Thread.sleep(forTimeInterval: 0.022)
            let t = Double(step) / 30
            post(.leftMouseDragged, CGPoint(x: x + (endX-x)*t, y: y + (endY-y)*t))
        }
        Thread.sleep(forTimeInterval: 0.2)
        post(.leftMouseUp, CGPoint(x: endX, y: endY))
    }
    if mode == "key", CommandLine.arguments.count == 5, let key = UInt16(CommandLine.arguments[4]) {
        CGEvent(keyboardEventSource:nil, virtualKey:key, keyDown:true)?.post(tap:.cghidEventTap)
        Thread.sleep(forTimeInterval:0.09)
        CGEvent(keyboardEventSource:nil, virtualKey:key, keyDown:false)?.post(tap:.cghidEventTap)
    }
    if mode == "scroll", CommandLine.arguments.count == 7,
       let dx = Int32(CommandLine.arguments[4]), let dy = Int32(CommandLine.arguments[5]), let finalPhase=Int64(CommandLine.arguments[6]) {
        for n in 0...12 {
            let end = n == 12
            let e = CGEvent(scrollWheelEvent2Source:nil, units:.pixel, wheelCount:2, wheel1:end ? 0 : dy, wheel2:end ? 0 : dx, wheel3:0)
            e?.location = CGPoint(x:x,y:y)
            e?.setIntegerValueField(.scrollWheelEventScrollPhase, value:n == 0 ? 1 : end ? finalPhase : 2)
            e?.setIntegerValueField(.scrollWheelEventIsContinuous, value:1)
            e?.post(tap:.cghidEventTap)
            Thread.sleep(forTimeInterval:0.038)
        }
    }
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
