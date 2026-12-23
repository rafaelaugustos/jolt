import XCTest

#if os(macOS)
  import CoreGraphics
#endif

#if os(iOS) && compiler(>=6.4) && targetEnvironment(simulator) && JOLT_CI_SIMULATOR
  // An interrupted reader test can leave the reserved simulator interpreting
  // ordinary taps as accessibility focus changes, even across XCTest launches.
  @available(iOS 27, *)
  @MainActor private func restoreDirectTouch() throws {
    let reader = XCUIDevice.shared.voiceOverService
    if reader.isEnabled {
      print("Restoring direct touch on the CI simulator")
      try reader.disable()
    }
    let deadline = Date().addingTimeInterval(5)
    while reader.isEnabled && Date() < deadline {
      RunLoop.current.run(until: Date().addingTimeInterval(0.05))
    }
    XCTAssertFalse(reader.isEnabled, "VoiceOver is still intercepting direct input")
  }
#endif

private extension XCTestCase {
  @MainActor func lab(_ argument: String, _ options: String...) -> XCUIApplication {
    continueAfterFailure = false
    #if os(iOS) && compiler(>=6.4) && targetEnvironment(simulator) && JOLT_CI_SIMULATOR
      if #available(iOS 27, *), self is SwiftUIAcceptance {
        XCTAssertNoThrow(try restoreDirectTouch())
      }
    #endif
    let app = XCUIApplication()
    app.launchArguments = [
      "-AppleLanguages", "(en)", "-AppleLocale", "en_US", "-ApplePersistenceIgnoreState", "YES",
      argument,
    ] + options
    app.launch()
    #if os(macOS)
      if app.windows.count == 0 { app.typeKey("n", modifierFlags: .command) }
    #endif
    return app
  }
}

// VoiceOver changes how iOS interprets taps. Group its real reader gestures in
// their own suite so ordinary input tests never run between reader sessions.
final class VoiceOverAcceptance: XCTestCase {
  #if os(iOS) && compiler(>=6.4)
    @available(iOS 27, *)
    @MainActor private func expectSpeech(_ fragment: String) throws {
      let reader = XCUIDevice.shared.voiceOverService
      let deadline = Date().addingTimeInterval(5)
      var last = ""
      repeat {
        last = (try? reader.currentSpeech().utterance) ?? ""
        if last.localizedCaseInsensitiveContains(fragment) { return }
        Thread.sleep(forTimeInterval: 0.1)
      } while Date() < deadline
      XCTFail("Expected VoiceOver to speak \(fragment), last utterance was \(last)")
    }

    @available(iOS 27, *)
    @MainActor private func activateWithReader(_ element: XCUIElement, label: String) throws {
      XCTAssertTrue(element.waitForExistence(timeout: 5))
      let point = CGPoint(x: element.frame.midX, y: element.frame.midY)
      XCTAssertNil(JoltNativeTap(point))
      try expectSpeech(label)
      XCTAssertNil(JoltReaderDoubleTap(point))
    }

    @available(iOS 27, *)
    @MainActor private func enableReader() throws {
      let reader = XCUIDevice.shared.voiceOverService
      #if targetEnvironment(simulator) && JOLT_CI_SIMULATOR
        // The CI phone is dedicated. Never inherit another pass's reader state.
        addTeardownBlock { @MainActor in try restoreDirectTouch() }
      #else
        if !reader.isEnabled {
          addTeardownBlock { @MainActor in
            try XCUIDevice.shared.voiceOverService.disable()
          }
        }
      #endif
      try reader.enable()
    }

    @MainActor func testRefreshVoiceOver() throws {
      guard #available(iOS 27, *) else { throw XCTSkip("Requires the VoiceOver service") }
      try enableReader()
      let app = lab("--refresh-studio")
      try activateWithReader(app.buttons["refresh-go"], label: "Refresh")
      try expectSpeech("Refreshing trails")
      try expectSpeech("Trails updated")
    }

    @MainActor func testNavigationVoiceOver() throws {
      guard #available(iOS 27, *) else { throw XCTSkip("Requires the VoiceOver service") }
      try enableReader()
      let app = lab("--route-studio")
      let reader = XCUIDevice.shared.voiceOverService
      try activateWithReader(app.buttons["route-row-2"], label: "Walk 2")
      XCTAssertTrue(app.buttons["route-back"].waitForExistence(timeout: 5))
      try expectSpeech("Walk 2")
      try activateWithReader(app.buttons["route-back"], label: "Back")
      XCTAssertTrue(app.buttons["route-row-2"].waitForExistence(timeout: 5))
      try expectSpeech("Walk 2")
      XCTAssertTrue(try reader.moveForward().utterance.contains("Walk 3"))
    }
  #endif
}

final class SwiftUIAcceptance: XCTestCase {
  @MainActor func testImageStudio() {
    let app = lab("--image-studio")
    let image = app.descendants(matching: .any)["fx-image"].firstMatch
    XCTAssertTrue(image.waitForExistence(timeout: 10))
    cue("start")
    for name in ["Liquid", "Ripple", "Distort", "Dissolve"] {
      click(app.buttons["fx-"+name])
      XCTAssertTrue(wait { self.label(app,"fx-status").contains(name) })
      if name == "Ripple" || name == "Distort" {
        let point = image.coordinate(withNormalizedOffset: .init(dx: 0.3, dy: 0.62))
        #if os(iOS)
          point.tap()
        #else
          point.click()
        #endif
        XCTAssertTrue(wait { self.label(app,"fx-status").contains("At contact") })
      }
      Thread.sleep(forTimeInterval: 1)
    }
    #if os(macOS)
      click(app.checkBoxes["fx-reduce"])
    #else
      app.switches["fx-reduce"].coordinate(withNormalizedOffset: .init(dx: 0.94,dy: 0.5)).tap()
    #endif
    XCTAssertTrue(wait { self.label(app,"fx-status").contains("Still") })
    cue("stop")
  }
  @MainActor func testAtlasStudio() {
    let app = lab("--atlas-studio")
    let fly = app.buttons["atlas-out"]
    XCTAssertTrue(fly.waitForExistence(timeout: 10))
    cue("start")
    click(fly)
    XCTAssertTrue(wait { self.label(app,"atlas-status").contains("Bridge") })
    click(app.buttons["atlas-in"])
    XCTAssertTrue(wait { self.label(app,"atlas-status").contains("Bay") })
    Thread.sleep(forTimeInterval: 1.7)
    click(fly)
    Thread.sleep(forTimeInterval: 1.8)
    cue("stop")
  }
  @MainActor func testRouteStudio() {
    let app = lab("--route-studio")
    let row = app.buttons["route-row-2"]
    XCTAssertTrue(row.waitForExistence(timeout: 10))
    cue("start")
    #if os(iOS)
      let end = app.coordinate(withNormalizedOffset:.init(dx:0.985,dy:0.5))
      end.drag(forDuration:0.12, thenDragTo: app.coordinate(withNormalizedOffset:.init(dx:0.3,dy:0.5)))
      XCTAssertTrue(app.buttons["route-back"].waitForExistence(timeout:5))
      Thread.sleep(forTimeInterval:0.5)
      let left = app.coordinate(withNormalizedOffset:.init(dx:0.02,dy:0.52))
      left.drag(forDuration:0.12, thenDragTo: app.coordinate(withNormalizedOffset:.init(dx:0.8,dy:0.52)))
      XCTAssertTrue(row.waitForExistence(timeout:5))
    #endif
    click(row)
    Thread.sleep(forTimeInterval: 0.7)
    clickSheetControl(app.buttons["route-back"])
    XCTAssertTrue(wait { self.label(app,"route-status").contains("walk 2") })
    click(row)
    Thread.sleep(forTimeInterval: 0.7)
    clickSheetControl(app.buttons["route-remove"])
    clickSheetControl(app.buttons["route-back"])
    XCTAssertTrue(wait { self.label(app,"route-status").contains("Back to walks") })
    click(app.buttons["route-modal"])
    let back = app.buttons["route-back"]
    XCTAssertTrue(back.waitForExistence(timeout: 5))
    let start = back.coordinate(withNormalizedOffset: .init(dx: 0.5,dy: 0.5)).withOffset(.init(dx: 70,dy: -60))
    start.drag(forDuration: 0.1, thenDragTo: start.withOffset(.init(dx: 0,dy: 35)), withVelocity: .slow, thenHoldForDuration: 0.3)
    XCTAssertTrue(back.exists)
    #if os(macOS)
      app.typeKey(.escape,modifierFlags: [])
    #else
      start.drag(forDuration: 0.1, thenDragTo: start.withOffset(.init(dx: 0,dy: 330)), withVelocity: .fast, thenHoldForDuration: 0.2)
    #endif
    XCTAssertTrue(app.buttons["route-modal"].waitForExistence(timeout: 5))
    cue("stop")
  }
  @MainActor func testLazyStudio() {
    let app = lab("--lazy-studio")
    let list = app.scrollViews.firstMatch
    XCTAssertTrue(list.waitForExistence(timeout: 10))
    let start = list.coordinate(withNormalizedOffset: .init(dx: 0.96,dy: 0.04))
    let edge = list.coordinate(withNormalizedOffset: .init(dx: 0.96,dy: 0.98))
    cue("start")
    start.drag(forDuration: 0.2, thenDragTo: edge, withVelocity: .slow, thenHoldForDuration: 13)
    XCTAssertTrue(wait { self.label(app,"lazy-status").contains("Row 1 at 1000") }, label(app,"lazy-status"))
    cue("stop")
  }
  @MainActor func testRoundedBorderHitRegion() {
    let app = lab("--border-hit-lab")
    let tile = app.buttons["rounded-tile"]
    XCTAssertTrue(tile.waitForExistence(timeout: 8))
    let corner = tile.coordinate(withNormalizedOffset: .init(dx: 0.01, dy: 0.01))
    #if os(macOS)
      corner.click()
    #else
      XCTAssertNil(JoltNativeTap(corner.screenPoint))
    #endif
    XCTAssertTrue(wait { self.label(app, "hit-result").contains("Canvas") })
    click(tile)
    XCTAssertTrue(wait { self.label(app, "hit-result").contains("Tile") })
  }

  @MainActor func testBadgeStudio() {
    let app = lab("--badge-studio")
    let surface = app.buttons["badge-surface"]
    XCTAssertTrue(surface.waitForExistence(timeout: 10))
    cue("start")
    click(app.buttons["badge-start"])
    Thread.sleep(forTimeInterval: 0.4)
    click(app.buttons["badge-pause"])
    let held = surface.frame.midY
    Thread.sleep(forTimeInterval: 0.35)
    XCTAssertEqual(surface.frame.midY, held, accuracy: 2)
    click(app.buttons["badge-play"])
    click(app.buttons["badge-half"])
    Thread.sleep(forTimeInterval: 0.4)
    click(app.buttons["badge-pause"])
    click(app.buttons["badge-border"])
    #if os(macOS)
      // The status changes before the half-speed springs finish updating the hit shape.
      XCTAssertTrue(wait { self.label(app, "badge-status").contains("Wide border") })
      XCTAssertTrue(wait { app.buttons["badge-border-wide"].exists && surface.isHittable })
      let center = surface.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
      center.hover()
      center.click()
    #else
      click(surface)
    #endif
    XCTAssertTrue(
      wait { self.label(app, "badge-status").contains("taps 1") }, label(app, "badge-status"))
    click(app.buttons["badge-haptic"])
    XCTAssertTrue(wait { self.label(app, "badge-status").contains("unavailable") })
    #if os(macOS)
      click(app.checkBoxes["badge-reduce"])
    #else
      app.switches["badge-reduce"].coordinate(withNormalizedOffset: .init(dx: 0.93,dy: 0.5)).tap()
    #endif
    click(app.buttons["badge-haptic"])
    XCTAssertTrue(wait { self.label(app, "badge-status").contains("disabled") })
    cue("stop")
  }
  @MainActor func testRefreshStudio() {
    let app = lab("--refresh-studio")
    let go = app.buttons["refresh-go"]
    XCTAssertTrue(go.waitForExistence(timeout: 10))
    cue("start")
    #if os(iOS)
      let scroll = app.scrollViews.firstMatch
      let start = scroll.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.35))
      start.drag(forDuration: 0.1, thenDragTo: start.withOffset(.init(dx: 0, dy: 32)))
      XCTAssertTrue(self.label(app, "refresh-count").contains("0"))
      start.drag(forDuration: 0.1, thenDragTo: start.withOffset(.init(dx: 0, dy: 240)), withVelocity: .slow, thenHoldForDuration: 0.2)
    #else
      click(go)
    #endif
    click(app.buttons["refresh-color"])
    XCTAssertTrue(wait { self.label(app, "refresh-count").contains("1") })
    click(go)
    click(app.buttons["refresh-hide"])
    XCTAssertTrue(wait { self.label(app, "refresh-count").contains("2") })
    cue("stop")
  }
  #if os(iOS)
    @MainActor func testComposerStudio() {
      let app = lab("--composer-studio")
      let field = app.textFields["composer-field"]
      XCTAssertTrue(field.waitForExistence(timeout: 10))
      let status = app.staticTexts["composer-status"]
      let resting = status.frame.midY
      cue("start")
      click(field)
      XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 6))
      click(app.buttons["composer-watch"])
      XCTAssertTrue(wait { !status.label.contains("Overlap 0 pt") })
      XCTAssertLessThan(status.frame.midY, resting-80)
      click(app.buttons["composer-safe"])
      XCTAssertTrue(wait { status.label.contains("Overlap 0 pt") })
      click(app.buttons["composer-hide"])
      XCTAssertTrue(wait { abs(status.frame.midY-resting) < 5 })
      cue("stop")
    }
  #endif
  @MainActor func testPhotoZoom() {
    let app = lab("--photo-lab")
    let photo = app.descendants(matching: .any)["photo-cove"].firstMatch
    XCTAssertTrue(photo.waitForExistence(timeout: 10))
    XCTAssertFalse(app.staticTexts["Photo unavailable"].exists)
    let anchor = photo.coordinate(withNormalizedOffset: .init(dx: 0.65, dy: 0.4))
    cue("start")
    #if os(macOS)
      anchor.doubleClick()
    #else
      anchor.doubleTap()
    #endif
    XCTAssertTrue(wait { self.label(app, "photo-status").contains("2.50") })
    anchor.drag(forDuration: 0.1, thenDragTo: anchor.withOffset(.init(dx: -90, dy: 0)))
    #if os(macOS)
      anchor.doubleClick()
    #else
      anchor.doubleTap()
    #endif
    XCTAssertTrue(wait { self.label(app, "photo-status").contains("1.00") })
    let center = photo.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.4))
    center.drag(forDuration: 0.1, thenDragTo: center.withOffset(.init(dx: 0, dy: 28)))
    XCTAssertTrue(photo.exists)
    center.drag(forDuration: 0.1, thenDragTo: center.withOffset(.init(dx: 0, dy: 130)))
    XCTAssertTrue(app.buttons["photo-open"].waitForExistence(timeout: 5))
    cue("stop")
  }
  #if os(iOS)
    @MainActor func testSensorReplay() {
      let app = lab("--sensor-lab")
      let replay = app.buttons["sensor-replay"]
      XCTAssertTrue(replay.waitForExistence(timeout: 10))
      cue("start")
      click(replay)
      click(app.buttons["sensor-pause"])
      XCTAssertTrue(wait { self.label(app, "sensor-status").contains("Held") })
      click(replay)
      click(app.buttons["sensor-pause"])
      XCTAssertTrue(wait { self.label(app, "sensor-status").contains("Replay") })
      click(replay)
      app.switches["sensor-reduce"].coordinate(withNormalizedOffset: .init(dx: 0.9, dy: 0.5)).tap()
      XCTAssertTrue(wait { self.label(app, "sensor-status").contains("Reduced") })
      cue("stop")
    }
  #endif
  @MainActor private func clickSheetControl(_ element: XCUIElement) {
    #if os(macOS)
      // XCTest's click tries to scroll the translated panel to reveal an already
      // visible control, which changes the sheet before clicking. Deliver a real
      // OS mouse click at the displayed control, without that automatic scroll.
      element.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).click()
      Thread.sleep(forTimeInterval: 0.5)
    #else
      click(element)
    #endif
  }
  @MainActor func testSheetScrollContinuity() {
    let app = lab("--panel-lab")
    XCTAssertTrue(app.buttons["panel-open"].waitForExistence(timeout: 10))
    cue("start")
    click(app.buttons["panel-open"])
    XCTAssertTrue(wait { self.label(app, "panel-status").contains("230 pt") })
    let handle = app.descendants(matching: .any)["jolt-sheet-handle"].firstMatch
    let compact = handle.frame.midY
    let expand = app.buttons["panel-expand"]
    let scroll = app.scrollViews["jolt-sheet-scroll"].firstMatch
    #if os(iOS)
      let start = CGPoint(x: scroll.frame.midX, y: scroll.frame.maxY - 30)
      XCTAssertNil(JoltScrollContact(start, CGPoint(x: 0, y: -420), .zero, 0.1))
    #else
      let compactControlY = expand.frame.midY
      let start = scroll.coordinate(withNormalizedOffset: .init(dx: 0.8, dy: 0.8))
      start.drag(forDuration: 0.1, thenDragTo: start.withOffset(.init(dx: 0, dy: -420)), withVelocity: .slow, thenHoldForDuration: 0.2)
    #endif
    XCTAssertTrue(wait { handle.frame.midY < compact - 100 })
    let expanded = resting { handle.frame.midY }
    // Content must already have scrolled during that first contact.
    XCTAssertLessThan(expand.frame.midY, handle.frame.maxY + 30)
    #if os(iOS)
      let returnStart = CGPoint(x: scroll.frame.midX, y: scroll.frame.minY + 80)
      XCTAssertNil(JoltScrollContact(returnStart, CGPoint(x: 0, y: 430), .zero, 0.1))
    #else
      // AppKit can coast after the upward drag. Returning the same control to its
      // starting Y covers both the content offset and the sheet's snap distance.
      var controlY = CGFloat.infinity
      XCTAssertTrue(wait {
        let current = expand.frame.midY
        defer { controlY = current }
        return abs(current - controlY) < 1
      })
      scroll.scroll(byDeltaX: 0, deltaY: compactControlY - controlY)
    #endif
    XCTAssertTrue(wait { handle.frame.midY > expanded + 40 })
    // Existing action controls still receive an ordinary tap after pan recognition.
    clickSheetControl(app.buttons["panel-expand"])
    XCTAssertTrue(wait { handle.frame.midY < compact - 100 })
    Thread.sleep(forTimeInterval: 0.8)
    clickSheetControl(app.buttons["panel-compact"])
    XCTAssertTrue(wait { abs(handle.frame.midY - compact) < 4 })
    #if os(iOS)
      let reverseStart = CGPoint(x: scroll.frame.midX, y: scroll.frame.maxY - 30)
      XCTAssertNil(JoltScrollContact(reverseStart, CGPoint(x: 0, y: -420), CGPoint(x: 0, y: 360), 0.1))
      XCTAssertTrue(wait { handle.frame.midY > expanded + 40 })
    #endif
    click(app.buttons["panel-mount"])
    click(app.buttons["panel-mount"])
    XCTAssertTrue(handle.waitForExistence(timeout: 3))
    cue("stop")
  }
  @MainActor func testMotionContractsExpansion() {
    let app = lab("--motion-contracts-lab")
    XCTAssertTrue(app.buttons["contract-spring"].waitForExistence(timeout: 10))
    cue("start")
    click(app.buttons["contract-emit"])
    click(app.buttons["contract-spring"])
    Thread.sleep(forTimeInterval: 0.2)
    click(app.buttons["contract-replace"])
    Thread.sleep(forTimeInterval: 1.5)
    click(app.buttons["contract-morph"])
    Thread.sleep(forTimeInterval: 0.7)
    click(app.buttons["contract-morph"])
    click(app.buttons["contract-trim"])
    Thread.sleep(forTimeInterval: 1.8)
    click(app.buttons["contract-pause"])
    let held = label(app, "contract-particles-status")
    Thread.sleep(forTimeInterval: 0.5)
    XCTAssertEqual(label(app, "contract-particles-status"), held)
    click(app.buttons["contract-pause"])
    // Record the real emitter crossing 60 seconds; no accelerated clock in this app.
    let deadline = Date().addingTimeInterval(70)
    while Date() < deadline {
      let seconds =
        Double(label(app, "contract-particles-status").split(separator: " ").first ?? "0") ?? 0
      if seconds >= 61 { break }
      Thread.sleep(forTimeInterval: 0.5)
    }
    XCTAssertTrue(label(app, "contract-particles-status").contains("running"))
    XCTAssertGreaterThanOrEqual(
      Double(label(app, "contract-particles-status").split(separator: " ").first ?? "0") ?? 0, 61)
    click(app.buttons["contract-clear"])
    #if os(macOS)
      click(app.radioButtons["Custom grip"])
    #else
      click(app.buttons["Custom grip"])
    #endif
    let grip = app.descendants(matching: .any)["contract-grip-Track 1"].firstMatch
    XCTAssertTrue(grip.waitForExistence(timeout: 5))
    click(app.buttons["contract-row-Track 1"])
    XCTAssertTrue(label(app, "contract-order").contains("actions 1"))
    let list = app.descendants(matching: .any)["contract-list"].firstMatch
    grip.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).drag(
      forDuration: 0.2,
      thenDragTo: list.coordinate(withNormalizedOffset: .init(dx: 0.12, dy: 0.97)),
      withVelocity: .slow, thenHoldForDuration: 1.2)
    XCTAssertFalse(
      label(app, "contract-order").contains("First: Track 1 ·"), label(app, "contract-order"))
    cue("stop")
  }
  #if os(iOS)
    @MainActor func testStandaloneMotionAndLifecycle() {
      continueAfterFailure = false
      let app = XCUIApplication()
      app.launchArguments = [
        "-AppleLanguages", "(en)", "-AppleLocale", "en_US", "-ApplePersistenceIgnoreState", "YES",
      ]
      app.launch()
      let card = app.buttons["motion-card"]
      XCTAssertTrue(card.waitForExistence(timeout: 10))
      cue("start")
      let origin = card.frame.midX
      app.buttons["move"].tap()
      Thread.sleep(forTimeInterval: 0.16)
      app.buttons["interrupt"].tap()
      XCTAssertTrue(wait { card.frame.midX < origin - 40 })
      app.buttons["reset"].tap()
      XCTAssertTrue(wait { abs(card.frame.midX - origin) < 3 })
      card.tap()
      XCTAssertTrue(
        wait { self.label(app, "counts").contains("Actions: 1") },
        app.staticTexts["counts"].debugDescription)
      app.buttons["replace"].tap()
      XCTAssertTrue(card.exists)
      app.buttons["toggle"].tap()
      XCTAssertFalse(card.exists)
      app.buttons["toggle"].tap()
      XCTAssertTrue(card.waitForExistence(timeout: 3))
      app.switches["reduce"].tap()
      app.buttons["move"].tap()
      XCTAssertTrue(wait { card.frame.midX > origin + 60 })
      XCUIDevice.shared.press(.home)
      Thread.sleep(forTimeInterval: 0.6)
      app.activate()
      XCTAssertTrue(card.waitForExistence(timeout: 5))
      XCTAssertTrue(
        wait { self.label(app, "counts").contains("Actions: 1") },
        app.staticTexts["counts"].debugDescription)
      app.buttons["reset"].tap()
      app.swipeUp()
      app.buttons["preset-play"].tap()
      Thread.sleep(forTimeInterval: 0.8)
      app.buttons["preset-start"].tap()
      Thread.sleep(forTimeInterval: 0.7)
      app.buttons["preset-play"].tap()
      app.buttons["details"].tap()
      XCTAssertTrue(app.navigationBars["Lifecycle"].waitForExistence(timeout: 3))
      app.navigationBars.buttons.element(boundBy: 0).tap()
      app.swipeDown()
      XCTAssertTrue(card.waitForExistence(timeout: 3))
      cue("stop")
    }
  #else
    @MainActor func testStandaloneMacMotionAndLifecycle() {
      continueAfterFailure = false
      let app = XCUIApplication()
      app.launchArguments = [
        "-AppleLanguages", "(en)", "-AppleLocale", "en_US", "-ApplePersistenceIgnoreState", "YES",
      ]
      app.launch()
      let card = app.buttons["motion-card"]
      XCTAssertTrue(card.waitForExistence(timeout: 10))
      cue("start")
      let origin = card.frame.midX
      app.buttons["move"].click()
      app.buttons["interrupt"].click()
      XCTAssertTrue(wait { card.frame.midX < origin - 40 })
      app.buttons["reset"].click()
      XCTAssertTrue(wait { abs(card.frame.midX - origin) < 3 })
      card.click()
      XCTAssertTrue(
        wait { self.label(app, "counts").contains("Actions: 1") },
        app.staticTexts["counts"].debugDescription)
      app.buttons["replace"].click()
      app.buttons["toggle"].click()
      XCTAssertFalse(card.exists)
      app.buttons["toggle"].click()
      XCTAssertTrue(card.waitForExistence(timeout: 3))
      app.checkBoxes["reduce"].click()
      app.buttons["move"].click()
      XCTAssertTrue(wait { card.frame.midX > origin + 60 })
      app.buttons["reset"].click()
      app.buttons["preset-play"].click()
      Thread.sleep(forTimeInterval: 0.7)
      app.buttons["preset-start"].click()
      Thread.sleep(forTimeInterval: 0.7)
      app.buttons["preset-play"].click()
      Thread.sleep(forTimeInterval: 0.8)
      cue("stop")
    }
  #endif
  @MainActor func testActivityExpansion() {
    let app = lab("--activity-lab")
    let main = app.staticTexts["activity-Main"]
    XCTAssertTrue(main.waitForExistence(timeout: 10))
    cue("start")
    XCTAssertTrue(wait { self.legs(app, "Main") >= 1 }, self.label(app, "activity-Main"))
    #if os(macOS)
      click(app.buttons["open-second"])
      let second = app.staticTexts["activity-Second"]
      XCTAssertTrue(second.waitForExistence(timeout: 5))
      let mainLegs = legs(app, "Main")
      XCTAssertTrue(wait { self.legs(app, "Main") > mainLegs }, self.label(app, "activity-Main"))
      XCTAssertTrue(label(app, "activity-Main").contains("jolt active"))
      note("Second key", [label(app, "activity-Main"), label(app, "activity-Second")])
      main.click()
      let secondLegs = legs(app, "Second")
      XCTAssertTrue(
        wait { self.legs(app, "Second") > secondLegs }, self.label(app, "activity-Second"))
      XCTAssertTrue(label(app, "activity-Second").contains("jolt active"))
      note("Main key", [label(app, "activity-Main"), label(app, "activity-Second")])
      let window = app.windows.containing(.staticText, identifier: "activity-Second").firstMatch
      window.buttons[XCUIIdentifierMinimizeWindow].click()
      XCTAssertTrue(
        wait { self.label(app, "activity-log").contains("Second inactive") },
        self.label(app, "activity-log"))
      let frozen = legs(app, "Main")
      XCTAssertTrue(wait { self.legs(app, "Main") > frozen }, self.label(app, "activity-Main"))
      note("Second minimized", [label(app, "activity-Main"), label(app, "activity-log")])
      for (button, host) in [
        ("open-hosting-view", "NSHostingView"), ("open-hosting-controller", "NSHostingController"),
      ] {
        click(app.buttons[button])
        XCTAssertTrue(app.staticTexts["activity-\(host)"].waitForExistence(timeout: 5))
        let start = legs(app, host)
        XCTAssertTrue(wait { self.legs(app, host) > start }, self.label(app, "activity-\(host)"))
        XCTAssertTrue(label(app, "activity-\(host)").contains("jolt active"))
        note(host, [label(app, "activity-\(host)")])
      }
      click(app.buttons["cover-hosted"])
      XCTAssertTrue(
        wait {
          let log = self.label(app, "activity-log")
          return log.contains("NSHostingView inactive")
            && log.contains("NSHostingController inactive")
        }, self.label(app, "activity-log"))
      note("Hosted windows covered", [label(app, "activity-log")])
      click(app.buttons["uncover-hosted"])
      XCTAssertTrue(
        wait { self.label(app, "activity-log").hasSuffix("active") },
        self.label(app, "activity-log"))
      app.typeKey(",", modifierFlags: .command)
      XCTAssertTrue(app.staticTexts["activity-Settings"].waitForExistence(timeout: 5))
      let settings = legs(app, "Settings")
      XCTAssertTrue(
        wait { self.legs(app, "Settings") > settings }, self.label(app, "activity-Settings"))
      note("Settings", [label(app, "activity-Settings")])
      app.typeKey("w", modifierFlags: .command)
      let bars = app.menuBars
      if bars.count > 1 {
        bars.element(boundBy: bars.count - 1).click()
        XCTAssertTrue(app.staticTexts["activity-Menu bar"].waitForExistence(timeout: 5))
        let menu = legs(app, "Menu bar")
        XCTAssertTrue(
          wait { self.legs(app, "Menu bar") > menu }, self.label(app, "activity-Menu bar"))
        note("MenuBarExtra", [label(app, "activity-Menu bar")])
        app.typeKey(.escape, modifierFlags: [])
      } else {
        XCTFail("The MenuBarExtra status item is not in the accessibility hierarchy")
      }
      let area = app.descendants(matching: .any)["activity-pointer-area"].frame
      let finder = XCUIApplication(bundleIdentifier: "com.apple.finder")
      finder.activate()
      XCTAssertTrue(finder.wait(for: .runningForeground, timeout: 5))
      CGEvent(
        mouseEventSource: nil, mouseType: .mouseMoved,
        mouseCursorPosition: .init(x: area.minX + area.width * 0.9, y: area.midY),
        mouseButton: .left)?.post(tap: .cghidEventTap)
      Thread.sleep(forTimeInterval: 0.6)
      note(
        "Pointer while another app is active",
        [
          label(app, "activity-pointer"), label(app, "activity-Main"),
          "Finder state \(finder.state.rawValue), demo state \(app.state.rawValue)",
        ])
      app.activate()
      // A desktop with other open windows may still have Finder over the demo.
      XCTAssertTrue(app.wait(for: .runningForeground, timeout: 5))
      main.click()
      app.descendants(matching: .any)["activity-pointer-area"]
        .coordinate(withNormalizedOffset: .init(dx: 0.1, dy: 0.5)).hover()
      XCTAssertTrue(wait { self.label(app, "activity-pointer").contains("active -0.") })
      note("Pointer while active", [label(app, "activity-pointer")])
    #else
      XCUIDevice.shared.press(.home)
      Thread.sleep(forTimeInterval: 1)
      app.activate()
      XCTAssertTrue(
        wait { self.label(app, "activity-log").contains("Main inactive") },
        self.label(app, "activity-log"))
      let resumed = legs(app, "Main")
      XCTAssertTrue(wait { self.legs(app, "Main") > resumed }, self.label(app, "activity-Main"))
      note("Background and back", [label(app, "activity-Main"), label(app, "activity-log")])
    #endif
    cue("stop")
  }
  @MainActor private func legs(_ app: XCUIApplication, _ host: String) -> Int {
    let text = label(app, "activity-\(host)")
    guard let start = text.range(of: "legs ") else { return -1 }
    return Int(text[start.upperBound...].prefix { $0.isNumber }) ?? -1
  }
  @MainActor private func note(_ name: String, _ lines: [String]) {
    let text = lines.joined(separator: "\n")
    print("JOLT_ACTIVITY \(name): " + lines.joined(separator: " | "))
    XCTContext.runActivity(named: name) { activity in
      let attachment = XCTAttachment(string: text)
      attachment.lifetime = .keepAlways
      activity.add(attachment)
    }
  }
  @MainActor private func resting(_ read: () -> CGFloat) -> CGFloat {
    var last = read()
    for _ in 0..<40 {
      Thread.sleep(forTimeInterval: 0.25)
      let current = read()
      if abs(current - last) < 0.5 { return current }
      last = current
    }
    XCTFail("Still moving at \(last)")
    return last
  }
  @MainActor private func click(_ element: XCUIElement) {
    #if os(macOS)
      element.click()
    #else
      element.tap()
    #endif
  }
  @MainActor private func label(_ app: XCUIApplication, _ id: String) -> String {
    let element = app.staticTexts[id]
    guard element.exists else { return "" }
    return element.label + " " + String(describing: element.value ?? "")
  }
  @MainActor private func scrollProgress(_ app: XCUIApplication) -> Double {
    let text = label(app, "scroll-status")
    guard let start = text.range(of: "Progress: ") else { return -1 }
    return Double(text[start.upperBound...].prefix { $0 != " " && $0 != "·" }) ?? -1
  }
  @MainActor func testInteractionGraphs() {
    let app = lab("--interaction-graphs")
    let card = app.descendants(matching: .any)["graph-card"].firstMatch
    XCTAssertTrue(card.waitForExistence(timeout: 10))
    Thread.sleep(forTimeInterval: 0.6)
    cue("start")
    let position = {
      let text = self.label(app, "graph-card-position")
      guard let start = text.range(of: "Card at ") else { return -1.0 }
      return Double(text[start.upperBound...].prefix { $0 == "-" || $0.isNumber }) ?? -1
    }
    XCTAssertEqual(position(), 0)
    let track = app.descendants(matching: .any)["graph-track"].firstMatch
    let cardWidth = Double(card.frame.width)
    let travel = Double(track.frame.width) - cardWidth
    XCTAssertGreaterThan(travel, 0)
    let at = { (x: Double) in
      track.coordinate(withNormalizedOffset: .init(dx: 0, dy: 0.5))
        .withOffset(.init(dx: x + cardWidth / 2, dy: 0))
    }
    // Release between stops and check the graph's midpoint on this screen.
    #if os(macOS)
      // Hold long enough to expire the final velocity sample, then fling on the next drag.
      at(0).drag(
        forDuration: 0.1, thenDragTo: at(travel * 0.4), withVelocity: 90, thenHoldForDuration: 0.6)
    #else
      at(0).drag(
        forDuration: 0.1, thenDragTo: at(travel * 0.4), withVelocity: .slow, thenHoldForDuration: 0.1)
    #endif
    XCTAssertTrue(wait { abs(position() - travel / 2) <= 1 }, "\(position()) of \(travel)")
    Thread.sleep(forTimeInterval: 0.5)
    let middle = position()
    at(middle).drag(
      forDuration: 0.05, thenDragTo: at(travel * 0.8), withVelocity: .fast, thenHoldForDuration: 0)
    XCTAssertTrue(wait { abs(position() - travel) <= 1 }, "\(position()) of \(travel)")
    let hold = app.descendants(matching: .any)["graph-press"].firstMatch
    hold.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).hold(for: 1.2)
    let row = app.descendants(matching: .any)["graph-row"].firstMatch
    let swipe = row.coordinate(withNormalizedOffset: .init(dx: 0.3, dy: 0.5))
    swipe.drag(
      forDuration: 0.05, thenDragTo: swipe.withOffset(.init(dx: 220, dy: 0)), withVelocity: .fast,
      thenHoldForDuration: 0)
    XCTAssertTrue(wait { self.label(app, "graph-status").contains("Row dismissed right") })
    let stage = app.descendants(matching: .any)["graph-stage"].firstMatch
    let handle = { (y: Double) in stage.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0)).withOffset(.init(dx: 0, dy: y + 15)) }
    handle(144).drag(
      forDuration: 0.1, thenDragTo: handle(-6), withVelocity: .fast, thenHoldForDuration: 0)
    XCTAssertTrue(wait { self.label(app, "graph-status").contains("Sheet expanded") })
    Thread.sleep(forTimeInterval: 0.6)
    handle(0).drag(
      forDuration: 0.05, thenDragTo: handle(240), withVelocity: .fast, thenHoldForDuration: 0)
    XCTAssertTrue(wait { self.label(app, "graph-status").contains("Sheet dismissed") })
    Thread.sleep(forTimeInterval: 0.8)
    let counter = label(app, "graph-counter")
    XCTAssertTrue(counter.contains("Swift events: 3"), counter)
    // SwiftUI localizes the integer, e.g. "1,077". Keep the event count separate.
    let count = counter.components(separatedBy: "Native frames: ").last?
      .prefix { $0 != "·" }.filter { $0.isNumber } ?? ""
    let frames = Int(count) ?? 0
    XCTAssertGreaterThan(frames, 100, counter)
    cue("stop")
  }
  @MainActor private func element(_ app: XCUIApplication, _ id: String) -> XCUIElement {
    app.descendants(matching: .any)[id].firstMatch
  }
  @MainActor private func points(_ app: XCUIApplication, _ id: String) -> Double {
    let text = label(app, id).components(separatedBy: " at ").last ?? ""
    return Double(text.prefix { $0 == "-" || $0.isNumber }) ?? .nan
  }
  /// Drags by `offset` and rests before lifting, so no velocity is left.
  @MainActor private func place(_ element: XCUIElement, by offset: CGVector, hold: Double = 0.1) {
    let start = element.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    start.drag(
      forDuration: hold, thenDragTo: start.withOffset(offset), withVelocity: 200,
      thenHoldForDuration: 0.6)
  }
  @MainActor private func flick(_ element: XCUIElement, by offset: CGVector) {
    #if os(iOS)
      let start = CGPoint(x: element.frame.midX, y: element.frame.midY)
      XCTAssertNil(JoltFlick(start, .init(x: offset.dx, y: offset.dy)))
    #else
      let start = element.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
      start.drag(
        forDuration: 0.05, thenDragTo: start.withOffset(offset), withVelocity: 1200,
        thenHoldForDuration: 0)
    #endif
  }
  @MainActor func testReleaseExpansion() {
    let app = lab("--release-lab")
    let card = element(app, "release-card")
    XCTAssertTrue(card.waitForExistence(timeout: 10))
    Thread.sleep(forTimeInterval: 0.6)
    cue("start")
    place(card, by: .init(dx: 100, dy: 0))
    XCTAssertTrue(wait { self.points(app, "release-position") == 80 }, label(app, "release-position"))
    Thread.sleep(forTimeInterval: 0.4)
    flick(card, by: .init(dx: 60, dy: 0))
    XCTAssertTrue(wait { self.points(app, "release-position") == 240 }, label(app, "release-position"))
    Thread.sleep(forTimeInterval: 0.4)
    place(card, by: .init(dx: 70, dy: 0))
    XCTAssertTrue(wait { self.points(app, "release-position") == 240 }, "the elastic edge returns")
    click(app.buttons["release-drop"])
    Thread.sleep(forTimeInterval: 2.4)
    click(app.buttons["release-drop"])
    click(app.buttons["release-pop"])
    Thread.sleep(forTimeInterval: 1.2)
    click(app.buttons["release-pop"])
    Thread.sleep(forTimeInterval: 0.8)
    for (index, name) in ["shake", "bounce", "tada", "jelly", "spin"].enumerated() {
      click(app.buttons["attention-" + name])
      XCTAssertTrue(wait { self.label(app, "attention-status").contains("\(name) · \(index + 1)") })
      Thread.sleep(forTimeInterval: 1)
    }
    cue("stop")
  }
  @MainActor func testPhysicsExpansion() {
    let app = lab("--physics-lab")
    let big = element(app, "body-b")
    let snap = element(app, "body-snap")
    XCTAssertTrue(big.waitForExistence(timeout: 10))
    let board = element(app, "physics-board").frame
    cue("start")
    Thread.sleep(forTimeInterval: 2)
    let floor = big.frame.midY
    XCTAssertEqual(floor, board.maxY - 40, accuracy: 3, "the big circle lies on the floor")
    flick(big, by: .init(dx: 40, dy: -180))
    Thread.sleep(forTimeInterval: 2)
    let start = snap.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    let corner = CGVector(dx: board.minX + 280 - snap.frame.midX, dy: board.minY + 150 - snap.frame.midY)
    start.drag(
      forDuration: 0.05, thenDragTo: start.withOffset(corner), withVelocity: 500,
      thenHoldForDuration: 0.4)
    let settled = { (x: Double, y: Double) in
      abs(snap.frame.midX - board.minX - x) < 3 && abs(snap.frame.midY - board.minY - y) < 3
    }
    XCTAssertTrue(wait { settled(296, 130) }, "\(snap.frame) in \(board)")
    let pull = element(app, "body-pull").coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    pull.drag(
      forDuration: 0.05, thenDragTo: pull.withOffset(.init(dx: -60, dy: -220)), withVelocity: 400,
      thenHoldForDuration: 0.5)
    Thread.sleep(forTimeInterval: 1)
    click(app.buttons["physics-kick"])
    Thread.sleep(forTimeInterval: 1.5)
    click(app.buttons["physics-pause"])
    XCTAssertTrue(wait { self.label(app, "physics-status").contains("paused") })
    let held = big.frame
    Thread.sleep(forTimeInterval: 0.6)
    XCTAssertEqual(big.frame, held)
    click(app.buttons["physics-pause"])
    click(app.buttons["physics-reset"])
    Thread.sleep(forTimeInterval: 1.5)
    cue("stop")
    // The pendulum needs about 17 seconds to come to rest.
    let asleep = { self.label(app, "physics-status").contains("sleeping") }
    XCTAssertTrue(wait(asleep) || wait(asleep), "it sleeps at rest")
  }
  @MainActor func testGraphGesturesExpansion() {
    let app = lab("--graph-gestures-lab")
    let photo = element(app, "gesture-photo")
    let divider = element(app, "gesture-divider")
    XCTAssertTrue(photo.waitForExistence(timeout: 10))
    let frame = photo.frame
    Thread.sleep(forTimeInterval: 0.6)
    cue("start")
    #if os(iOS)
      XCTAssertNil(JoltPinchTurn(.init(x: frame.midX, y: frame.midY), 45, 2, 70, 1.2))
      XCTAssertTrue(
        wait { self.label(app, "gesture-values").contains("Turn 90°") }, label(app, "gesture-values"))
      XCTAssertFalse(label(app, "gesture-values").contains("Scale 1.00"))
      Thread.sleep(forTimeInterval: 0.6)
    #endif
    place(photo, by: .init(dx: 60, dy: 40))
    XCTAssertTrue(wait { !self.label(app, "gesture-values").contains("At 0, 0") })
    Thread.sleep(forTimeInterval: 0.4)
    click(app.buttons["gesture-reset"])
    XCTAssertTrue(
      wait { self.label(app, "gesture-values").contains("Scale 1.00 · Turn 0° · At 0, 0") },
      label(app, "gesture-values"))
    let at = { (x: Double) in
      divider.coordinate(withNormalizedOffset: .init(dx: 0, dy: 0.5)).withOffset(.init(dx: x, dy: 0))
    }
    at(80).hold(for: 0.5)
    XCTAssertTrue(
      wait { abs(self.points(app, "gesture-split") - 80) <= 1 },
      "\(label(app, "gesture-split")) in \(divider.frame)")
    at(250).drag(
      forDuration: 0.2, thenDragTo: at(120), withVelocity: 200, thenHoldForDuration: 0.4)
    XCTAssertTrue(wait { abs(self.points(app, "gesture-split") - 120) <= 1 }, label(app, "gesture-split"))
    Thread.sleep(forTimeInterval: 0.3)
    click(app.buttons["gesture-center"])
    XCTAssertTrue(wait { self.points(app, "gesture-split") == 160 }, label(app, "gesture-split"))
    Thread.sleep(forTimeInterval: 0.5)
    cue("stop")
  }
  @MainActor func testSceneExpansion() {
    let app = lab("--scene-lab")
    let slider = app.sliders["scene-slider"]
    XCTAssertTrue(slider.waitForExistence(timeout: 10))
    let time = {
      self.label(app, "scene-status").split { !$0.isNumber }.first.flatMap { Double($0) } ?? -1
    }
    Thread.sleep(forTimeInterval: 0.6)
    cue("start")
    click(app.buttons["scene-play"])
    XCTAssertTrue(wait { time() > 2000 }, label(app, "scene-status"))
    Thread.sleep(forTimeInterval: 0.8)
    let end = time()
    click(app.buttons["scene-reverse"])
    XCTAssertTrue(wait { time() == 0 }, label(app, "scene-status"))
    Thread.sleep(forTimeInterval: 0.5)
    for position in [0.7, 0.25, 0.5] {
      slider.adjust(toNormalizedSliderPosition: position)
      XCTAssertEqual(time() / end, position, accuracy: 0.12)
      Thread.sleep(forTimeInterval: 0.7)
    }
    cue("stop")
  }
  @MainActor func testRecordExpansion() {
    let app = lab("--record-lab")
    let card = element(app, "record-card")
    XCTAssertTrue(card.waitForExistence(timeout: 10))
    Thread.sleep(forTimeInterval: 0.6)
    cue("start")
    click(app.buttons["record-start"])
    Thread.sleep(forTimeInterval: 0.4)
    let start = card.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    start.drag(
      forDuration: 0.2, thenDragTo: start.withOffset(.init(dx: 110, dy: -46)), withVelocity: 260,
      thenHoldForDuration: 0.4)
    Thread.sleep(forTimeInterval: 1.6)
    click(app.buttons["record-stop"])
    XCTAssertTrue(
      wait { self.label(app, "record-status").contains("keyframes") },
      label(app, "record-status"))
    let numbers = label(app, "record-status").split { !$0.isNumber }.compactMap { Double($0) }
    XCTAssertGreaterThan(numbers[0], numbers[1], "samples were dropped")
    XCTAssertGreaterThan(numbers[1], 5, "the drag and the spring back keep their shape")
    XCTAssertGreaterThan(numbers[2], 1200)
    XCTAssertEqual(numbers[3], 110, accuracy: 16, "the document reaches where the finger did")
    XCTAssertTrue(label(app, "record-json").contains("motions"))
    let time = {
      self.label(app, "replay-status").split { !$0.isNumber }.prefix(2).compactMap { Double($0) }
    }
    click(app.buttons["replay-play"])
    XCTAssertTrue(wait { time().first == time().last && time().last == numbers[2] }, label(app, "replay-status"))
    Thread.sleep(forTimeInterval: 0.5)
    click(app.buttons["replay-reverse"])
    XCTAssertTrue(wait { time().first == 0 }, label(app, "replay-status"))
    app.sliders["replay-slider"].adjust(toNormalizedSliderPosition: 0.3)
    Thread.sleep(forTimeInterval: 0.7)
    cue("stop")
  }
  @MainActor private func stage(_ mode: String) -> (XCUIApplication, () -> [Double]) {
    let app = lab("--stage-lab", "--stage=" + mode, "--muted")
    XCTAssertTrue(app.staticTexts["stage-values"].waitForExistence(timeout: 10)
      || app.staticTexts["stage-status"].waitForExistence(timeout: 2))
    Thread.sleep(forTimeInterval: 0.6)
    return (
      app,
      {
        let text = self.label(app, "stage-values")
        var numbers: [Double] = []
        var current = ""
        for character in text + " " {
          if character.isNumber || character == "." || (character == "-" && current.isEmpty) {
            current.append(character)
          } else {
            if let number = Double(current) { numbers.append(number) }
            current = ""
          }
        }
        return numbers
      }
    )
  }
  @MainActor private func segment(_ app: XCUIApplication, _ title: String) {
    #if os(macOS)
      click(app.radioButtons[title].firstMatch)
    #else
      click(app.buttons[title].firstMatch)
    #endif
  }
  @MainActor private func stageTime(_ app: XCUIApplication) -> [Double] {
    label(app, "stage-status").split { !$0.isNumber }.prefix(2).compactMap { Double($0) }
  }
  @MainActor func testStageSecondaryExpansion() {
    let (app, values) = stage("secondary")
    cue("start")
    click(app.buttons["stage-play"])
    XCTAssertTrue(wait { self.stageTime(app).first == self.stageTime(app).last }, label(app, "stage-status"))
    XCTAssertEqual(values(), [70, 70, 70], "everything settles on the leader")
    Thread.sleep(forTimeInterval: 0.5)
    click(app.buttons["stage-reverse"])
    XCTAssertTrue(wait { self.stageTime(app).first == 0 }, label(app, "stage-status"))
    let slider = app.sliders["stage-slider"]
    slider.adjust(toNormalizedSliderPosition: 0.3)
    Thread.sleep(forTimeInterval: 0.7)
    let middle = values()
    XCTAssertGreaterThan(middle[0], middle[1] + 10, "the tail trails the leader")
    slider.adjust(toNormalizedSliderPosition: 0.12)
    Thread.sleep(forTimeInterval: 0.7)
    XCTAssertLessThanOrEqual(values()[2], 0, "the wind-up leans back before the move")
    slider.adjust(toNormalizedSliderPosition: 0.3)
    XCTAssertEqual(values()[1], middle[1], accuracy: 30, "the same instant gives the same tail")
    Thread.sleep(forTimeInterval: 0.5)
    cue("stop")
  }
  @MainActor func testStageConstraintsExpansion() {
    let (app, values) = stage("constraints")
    let pointer = element(app, "stage-pointer")
    let tag = element(app, "stage-label")
    let area = element(app, "stage-area")
    XCTAssertTrue(pointer.waitForExistence(timeout: 5))
    let inside = {
      area.frame.insetBy(dx: -1, dy: -1).contains(tag.frame)
        && !tag.frame.insetBy(dx: 2, dy: 2).intersects(pointer.frame)
    }
    XCTAssertEqual(values()[3], 1, "wide enough for one row")
    cue("start")
    place(pointer, by: .init(dx: 420, dy: 30), hold: 0.2)
    XCTAssertTrue(wait(inside), "\(tag.frame) in \(area.frame)")
    XCTAssertLessThan(pointer.frame.maxX, area.frame.maxX, "the pointer stops at the edge")
    let east = values()[2]
    place(pointer, by: .init(dx: -330, dy: 110), hold: 0.2)
    XCTAssertTrue(wait(inside), "\(tag.frame) in \(area.frame)")
    XCTAssertNotEqual(values()[2], east, accuracy: 20, "the arrow turned to the pointer")
    place(pointer, by: .init(dx: 130, dy: -90), hold: 0.2)
    XCTAssertTrue(wait(inside), "\(tag.frame) in \(area.frame)")
    Thread.sleep(forTimeInterval: 0.4)
    click(app.buttons["stage-narrow"])
    XCTAssertTrue(wait { values()[3] == 2 }, label(app, "stage-values"))
    XCTAssertTrue(wait(inside), "\(tag.frame) in \(area.frame)")
    Thread.sleep(forTimeInterval: 0.8)
    click(app.buttons["stage-narrow"])
    XCTAssertTrue(wait { values()[3] == 1 }, label(app, "stage-values"))
    Thread.sleep(forTimeInterval: 0.6)
    cue("stop")
  }
  @MainActor func testStageCameraExpansion() {
    let (app, values) = stage("camera")
    let finished = { self.stageTime(app).first == self.stageTime(app).last }
    cue("start")
    click(app.buttons["stage-play"])
    XCTAssertTrue(wait(finished), label(app, "stage-status"))
    Thread.sleep(forTimeInterval: 0.4)
    segment(app, "Frame")
    Thread.sleep(forTimeInterval: 0.5)
    let wide = values()[0]
    click(app.buttons["stage-play"])
    XCTAssertTrue(wait(finished), label(app, "stage-status"))
    click(app.buttons["stage-aspect"])
    Thread.sleep(forTimeInterval: 0.8)
    XCTAssertLessThan(values()[0], wide - 0.2, "a narrow stage pulls the camera back")
    click(app.buttons["stage-aspect"])
    Thread.sleep(forTimeInterval: 0.5)
    segment(app, "Orbit")
    Thread.sleep(forTimeInterval: 0.5)
    click(app.buttons["stage-play"])
    XCTAssertTrue(wait(finished), label(app, "stage-status"))
    app.sliders["stage-slider"].adjust(toNormalizedSliderPosition: 0.33)
    XCTAssertTrue(wait { values()[2] > 15 }, label(app, "stage-values"))
    XCTAssertGreaterThan(values()[3], 3, "what is far from the focus blurs")
    Thread.sleep(forTimeInterval: 0.8)
    cue("stop")
  }
  @MainActor func testStageAudioExpansion() {
    let (app, _) = stage("audio")
    let status = { self.label(app, "stage-status") }
    XCTAssertTrue(status().contains("8 beats"), status())
    cue("start")
    click(app.buttons["stage-play"])
    XCTAssertTrue(wait { (self.stageTime(app).first ?? 0) > 400 }, status())
    XCTAssertTrue(wait { self.stageTime(app).first == self.stageTime(app).last }, status())
    Thread.sleep(forTimeInterval: 0.5)
    let spoken: [(String, Double, Double)] = [
      ("Jolt", 300, 680), ("moves", 800, 1400), ("with", 2150, 2350), ("sound", 2400, 2960),
    ]
    var visited: [String] = []
    for position in [0.34, 0.55] {
      app.sliders["stage-slider"].adjust(toNormalizedSliderPosition: position)
      Thread.sleep(forTimeInterval: 0.7)
      let time = stageTime(app)[0]
      let word = spoken.first { $0.1 <= time - 2 && time + 2 < $0.2 }?.0 ?? "·"
      XCTAssertTrue(status().contains("word " + word + " "), status())
      visited.append(word)
    }
    XCTAssertEqual(visited, ["moves", "·"], "a word, then the pause after it")
    cue("stop")
  }
  @MainActor func testReorderExpansion() {
    let app = lab("--reorder-lab")
    let cove = element(app, "jolt-reorder-item-Cove")
    XCTAssertTrue(cove.waitForExistence(timeout: 10))
    Thread.sleep(forTimeInterval: 0.6)
    cue("start")
    place(cove, by: .init(dx: 230, dy: 0), hold: 0.6)
    XCTAssertTrue(
      wait { self.label(app, "strip-order").contains("Ridge Delta Cove Mesa") },
      label(app, "strip-order"))
    Thread.sleep(forTimeInterval: 0.5)
    let ridge = element(app, "jolt-reorder-item-Ridge")
      .coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    #if os(macOS)
      let toEdge = 450.0
    #else
      let toEdge = 300.0
    #endif
    ridge.drag(
      forDuration: 0.6, thenDragTo: ridge.withOffset(.init(dx: toEdge, dy: 0)), withVelocity: 400,
      thenHoldForDuration: 2.5)
    XCTAssertTrue(
      wait { self.label(app, "strip-order").contains("Atoll Ridge") }, label(app, "strip-order"))
    let one = element(app, "jolt-reorder-item-1")
    let five = element(app, "jolt-reorder-item-5").frame
    place(one, by: .init(dx: five.midX - one.frame.midX, dy: five.midY - one.frame.midY), hold: 0.6)
    XCTAssertTrue(
      wait { self.label(app, "grid-order").contains("2 3 4 5 1 6") }, label(app, "grid-order"))
    Thread.sleep(forTimeInterval: 0.5)
    let two = element(app, "jolt-reorder-item-2")
      .coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    two.drag(
      forDuration: 0.6, thenDragTo: two.withOffset(.init(dx: 0, dy: 300)), withVelocity: 400,
      thenHoldForDuration: 1.5)
    XCTAssertTrue(
      wait { self.label(app, "grid-order").range(of: "1[0-9] 2( |$)", options: .regularExpression) != nil },
      label(app, "grid-order"))
    cue("stop")
  }
  @MainActor func testRightToLeftGestures() {
    var app = lab("--release-lab", "--rtl")
    let card = element(app, "release-card")
    XCTAssertTrue(card.waitForExistence(timeout: 10))
    let start = card.frame.midX
    place(card, by: .init(dx: -100, dy: 0))
    XCTAssertTrue(wait { abs(card.frame.midX - (start - 80)) < 2 }, "\(card.frame) from \(start)")
    app = lab("--graph-gestures-lab", "--rtl")
    let divider = element(app, "gesture-divider")
    XCTAssertTrue(divider.waitForExistence(timeout: 10))
    let line = element(app, "gesture-line")
    let left = divider.frame.minX
    divider.coordinate(withNormalizedOffset: .init(dx: 0, dy: 0.5)).withOffset(.init(dx: 80, dy: 0))
      .hold(for: 0.5)
    note("rtl-divider", ["\(line.frame) \(left) " + label(app, "gesture-split")])
    app = lab("--reorder-lab", "--rtl")
    let cove = element(app, "jolt-reorder-item-Cove")
    XCTAssertTrue(cove.waitForExistence(timeout: 10))
    place(cove, by: .init(dx: -230, dy: 0), hold: 0.6)
    XCTAssertTrue(
      wait { self.label(app, "strip-order").contains("Ridge Delta Cove Mesa") },
      label(app, "strip-order"))
    let one = element(app, "jolt-reorder-item-1")
    let five = element(app, "jolt-reorder-item-5").frame
    place(one, by: .init(dx: five.midX - one.frame.midX, dy: five.midY - one.frame.midY), hold: 0.6)
    XCTAssertTrue(
      wait { self.label(app, "grid-order").contains("2 3 4 5 1 6") }, label(app, "grid-order"))
    app = lab("--physics-lab", "--rtl")
    let big = element(app, "body-b")
    XCTAssertTrue(big.waitForExistence(timeout: 10))
    Thread.sleep(forTimeInterval: 2)
    let x = big.frame.midX
    big.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).drag(
      forDuration: 0.1,
      thenDragTo: big.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
        .withOffset(.init(dx: 60, dy: -150)), withVelocity: 300, thenHoldForDuration: 0.2)
    XCTAssertGreaterThan(big.frame.midX, x + 20, "the body follows the finger")
  }
  @MainActor func testInteractionExpansion() {
    let app = lab("--interaction-lab")
    let card = app.buttons["presence-card"]
    XCTAssertTrue(card.waitForExistence(timeout: 10))
    Thread.sleep(forTimeInterval: 0.7)
    cue("start")
    click(card)
    XCTAssertTrue(
      wait { self.label(app, "presence-count").contains("Actions: 1") },
      label(app, "presence-count"))
    click(app.buttons["press-disable"])
    XCTAssertFalse(card.isEnabled)
    click(app.buttons["press-disable"])
    let identity = String(describing: card.value)
    click(app.buttons["presence-interrupt"])
    XCTAssertTrue(card.waitForExistence(timeout: 2))
    Thread.sleep(forTimeInterval: 0.8)
    XCTAssertTrue(card.exists)
    XCTAssertEqual(String(describing: card.value), identity)
    click(card)
    XCTAssertTrue(wait { self.label(app, "presence-count").contains("Actions: 2") })
    click(app.buttons["presence-toggle"])
    XCTAssertTrue(wait { !card.exists })
    click(app.buttons["presence-toggle"])
    XCTAssertTrue(card.waitForExistence(timeout: 2))
    #if os(macOS)
      let region = app.otherElements["pointer-region"].firstMatch
      region.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.2)).hover()
      XCTAssertTrue(wait { self.label(app, "pointer-status").contains("active") })
      app.buttons["presence-toggle"].hover()
      XCTAssertTrue(wait { self.label(app, "pointer-status").contains("centered") })
    #else
      XCTAssertTrue(label(app, "pointer-status").contains("centered"))
    #endif
    let drag = app.descendants(matching: .any)["drag-card"].firstMatch
    XCTAssertTrue(drag.exists)
    let origin = drag.frame.midX
    let start = drag.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    let end = start.withOffset(CGVector(dx: 75, dy: 0))
    start.drag(forDuration: 0.1, thenDragTo: end)
    XCTAssertTrue(wait { drag.frame.midX > origin + 85 })
    click(app.buttons["drag-left"])
    XCTAssertTrue(wait { drag.frame.midX < origin - 85 })
    click(app.buttons["drag-right"])
    XCTAssertTrue(wait { drag.frame.midX > origin + 85 })
    #if os(macOS)
      click(app.checkBoxes["lab-reduce"])
    #else
      click(app.switches["lab-reduce"])
    #endif
    click(app.buttons["drag-left"])
    XCTAssertTrue(wait { drag.frame.midX < origin - 85 })
    cue("stop")
  }
  @MainActor func testCompositionExpansion() {
    let app = lab("--composition-lab")
    let card = app.descendants(matching: .any)["value-card"].firstMatch
    XCTAssertTrue(card.waitForExistence(timeout: 10))
    cue("start")
    let origin = card.frame.midX
    click(app.buttons["value-right"])
    XCTAssertTrue(wait { card.frame.midX > origin + 60 })
    click(app.buttons["value-left"])
    XCTAssertTrue(wait { card.frame.midX < origin - 90 })
    click(app.buttons["stagger-play"])
    XCTAssertTrue(wait { self.label(app, "cue-status").contains("Events: 1") })
    click(app.buttons["timeline-cancel"])
    Thread.sleep(forTimeInterval: 3.5)
    XCTAssertTrue(label(app, "cue-status").contains("Events: 1"), label(app, "cue-status"))
    click(app.buttons["stagger-play"])
    XCTAssertTrue(
      wait { self.label(app, "cue-status").contains("Events: 2") }, label(app, "cue-status"))
    click(app.buttons["sequence-play"])
    Thread.sleep(forTimeInterval: 1.5)
    click(app.buttons["layout-toggle"])
    XCTAssertTrue(app.staticTexts["Expanded"].waitForExistence(timeout: 10))
    Thread.sleep(forTimeInterval: 0.8)
    click(app.buttons["layout-toggle"])
    XCTAssertTrue(app.staticTexts["Card"].waitForExistence(timeout: 10))
    Thread.sleep(forTimeInterval: 0.8)
    #if os(iOS)
      app.swipeUp()
    #endif
    XCTAssertTrue(app.descendants(matching: .any)["inspector-panel"].firstMatch.exists)
    cue("stop")
  }
  @MainActor func testValuesScrollExpansion() {
    let app = lab("--values-scroll-lab")
    XCTAssertTrue(app.staticTexts["values-scroll-status"].waitForExistence(timeout: 10))
    cue("start")
    click(app.buttons["combine-values"])
    XCTAssertTrue(
      wait {
        self.label(app, "combined-status").contains("146.2")
          || self.label(app, "combined-status").contains("146.3")
      })
    click(app.buttons["interrupt-values"])
    XCTAssertTrue(wait { self.label(app, "combined-status").contains("0.0") })
    click(app.buttons["header-scroll"])
    XCTAssertTrue(wait { self.label(app, "values-scroll-status").contains("Offset 240") })
    click(app.buttons["header-prepend"])
    XCTAssertTrue(wait { self.label(app, "values-scroll-status").contains("Offset 292") })
    click(app.buttons["header-top"])
    XCTAssertTrue(wait { self.label(app, "values-scroll-status").contains("Offset 0") })
    let scroll = app.scrollViews.firstMatch
    #if os(macOS)
      scroll.scroll(byDeltaX: 0, deltaY: -260)
      click(app.checkBoxes["values-reduce"])
    #else
      scroll.swipeUp()
      app.switches["values-reduce"].coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5))
        .tap()
    #endif
    XCTAssertTrue(
      wait { self.label(app, "values-scroll-status").contains("reduced on") },
      label(app, "values-scroll-status"))
    click(app.buttons["header-top"])
    XCTAssertTrue(wait { self.label(app, "values-scroll-status").contains("Offset 0") })
    click(app.buttons["header-scroll"])
    XCTAssertTrue(wait { self.label(app, "values-scroll-status").contains("Offset 240") })
    XCTAssertTrue(
      app.descendants(matching: .any)["header-compact"].firstMatch.exists, app.debugDescription)
    cue("stop")
  }
  @MainActor func testScrollExpansion() {
    let app = lab("--scroll-lab")
    XCTAssertTrue(app.staticTexts["scroll-status"].waitForExistence(timeout: 10))
    cue("start")
    let header = app.descendants(matching: .any)["scroll-header"].firstMatch
    let initial = header.frame.height
    let scroll = app.scrollViews["motion-scroll"].firstMatch
    #if os(macOS)
      scroll.scroll(byDeltaX: 0, deltaY: -380)
    #else
      scroll.swipeUp()
    #endif
    XCTAssertTrue(wait { self.scrollProgress(app) > 0.5 }, label(app, "scroll-status"))
    XCTAssertTrue(wait { header.frame.height < initial - 4 })
    #if os(macOS)
      click(app.checkBoxes["lab-reduce"])
      scroll.scroll(byDeltaX: 0, deltaY: 380)
    #else
      click(app.switches["lab-reduce"])
      scroll.swipeDown()
    #endif
    XCTAssertTrue(wait { header.frame.height >= initial - 2 })
    cue("stop")
  }
  @MainActor func testDynamicsExpansion() {
    let app = lab("--dynamics-lab")
    let mapped = app.descendants(matching: .any)["mapped-card"].firstMatch
    XCTAssertTrue(mapped.waitForExistence(timeout: 10))
    XCTAssertTrue(label(app, "seek-status").contains("0.00"))
    cue("start")
    let origin = mapped.frame.midX
    click(app.buttons["map-right"])
    XCTAssertTrue(wait { mapped.frame.midX > origin + 180 })
    click(app.buttons["map-left"])
    XCTAssertTrue(wait { abs(mapped.frame.midX - origin) < 3 })
    let group = app.descendants(matching: .any)["group-card"].firstMatch
    let center = group.frame.midX
    click(app.buttons["state-focus"])
    XCTAssertTrue(wait { group.frame.midX > center + 70 && group.frame.width > 70 })
    click(app.buttons["state-rest"])
    XCTAssertTrue(wait { abs(group.frame.midX - center) < 3 })
    click(app.buttons["behavior-pet"])
    click(app.buttons["behavior-dress"])
    click(app.buttons["behavior-eat"])
    XCTAssertTrue(
      label(app, "request-status").contains("eat: blocked"), label(app, "request-status"))
    XCTAssertTrue(
      wait { self.label(app, "behavior-status").contains("rest") }, label(app, "behavior-status"))
    XCTAssertTrue(wait { abs(group.frame.midX - center) < 3 })
    #if os(iOS)
      // Keep the timeline controls away from the bottom edge of smaller simulators.
      app.scrollViews.firstMatch.swipeUp()
      XCTAssertTrue(wait {
        app.buttons["seek-quarter"].isHittable && app.buttons["seek-threequarters"].isHittable
          && app.buttons["seek-play"].isHittable
      })
    #endif
    // SwiftUI can commit the timeline's accessibility text after tap() returns.
    // Wait for each requested value without sending a second input.
    for (button, progress) in [("seek-quarter", "0.25"), ("seek-threequarters", "0.75")] {
      click(app.buttons[button])
      XCTAssertTrue(
        wait { self.label(app, "seek-status").contains(progress) },
        "Expected \(progress), got \(label(app, "seek-status"))")
    }
    XCTAssertTrue(wait { self.label(app, "activity-status").contains("idle") })
    click(app.buttons["seek-play"])
    XCTAssertTrue(wait { self.label(app, "seek-status").contains("completed") })
    XCTAssertTrue(wait { self.label(app, "activity-status").contains("idle") })
    cue("stop")
  }
  @MainActor func testGraphicsExpansion() {
    let app = lab("--graphics-lab")
    XCTAssertTrue(app.staticTexts["gradient-title"].waitForExistence(timeout: 10))
    cue("start")
    let marker = app.descendants(matching: .any)["path-marker"].firstMatch
    let origin = marker.frame.midX
    click(app.buttons["graphics-play"])
    XCTAssertTrue(wait { marker.frame.midX > origin + 40 })
    click(app.buttons["graphics-pause"])
    let frozen = marker.frame.midX
    Thread.sleep(forTimeInterval: 0.5)
    XCTAssertEqual(marker.frame.midX, frozen, accuracy: 2)
    XCTAssertTrue(label(app, "drawing-status").contains("21"))
    click(app.buttons["graphics-pause"])
    XCTAssertTrue(wait { marker.frame.midX > origin + 240 })
    XCTAssertTrue(wait { self.label(app, "activity-status").contains("idle") })
    let drag = app.descendants(matching: .any)["inertia-card"].firstMatch
    let center = drag.frame.midX
    let start = drag.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    start.drag(forDuration: 0.1, thenDragTo: start.withOffset(CGVector(dx: 70, dy: 0)))
    XCTAssertTrue(wait { drag.frame.midX > center + 60 })
    Thread.sleep(forTimeInterval: 0.6)
    XCTAssertLessThanOrEqual(drag.frame.midX, center + 117)
    click(app.buttons["graphics-play"])
    Thread.sleep(forTimeInterval: 0.8)
    click(app.buttons["graphics-clear"])
    XCTAssertTrue(label(app, "drawing-status").contains("0"))
    cue("stop")
  }
  @MainActor func testViewportExpansion() {
    let app = lab("--viewport-lab")
    XCTAssertTrue(app.staticTexts["viewport-status"].waitForExistence(timeout: 10))
    XCTAssertTrue(
      label(app, "viewport-status").contains("Once: 0 · Replay: 0"), label(app, "viewport-status"))
    cue("start")
    let scroll = app.scrollViews["viewport-scroll"].firstMatch
    #if os(macOS)
      scroll.scroll(byDeltaX: 0, deltaY: -560)
    #else
      scroll.swipeUp()
    #endif
    XCTAssertTrue(
      wait { self.label(app, "viewport-status").contains("Once: 1 · Replay: 1") },
      label(app, "viewport-status"))
    Thread.sleep(forTimeInterval: 0.8)
    #if os(macOS)
      scroll.scroll(byDeltaX: 0, deltaY: 560)
    #else
      scroll.swipeDown()
    #endif
    Thread.sleep(forTimeInterval: 0.5)
    #if os(macOS)
      scroll.scroll(byDeltaX: 0, deltaY: -560)
    #else
      scroll.swipeUp()
    #endif
    XCTAssertTrue(
      wait { self.label(app, "viewport-status").contains("Once: 1 · Replay: 2") },
      label(app, "viewport-status"))
    click(app.buttons["viewport-toggle"])
    XCTAssertFalse(app.staticTexts["viewport-once"].exists)
    click(app.buttons["viewport-toggle"])
    XCTAssertTrue(
      wait { self.label(app, "viewport-status").contains("Once: 1 · Replay: 3") },
      label(app, "viewport-status"))
    cue("stop")
  }
  @MainActor func testKeyGestureExpansion() {
    let app = lab("--key-gesture-lab")
    let card = app.descendants(matching: .any)["gesture-card"].firstMatch
    XCTAssertTrue(card.waitForExistence(timeout: 10))
    cue("start")
    click(app.buttons["key-play"])
    Thread.sleep(forTimeInterval: 0.5)
    click(app.buttons["key-pause"])
    XCTAssertTrue(label(app, "key-status").contains("paused"))
    let marker = app.descendants(matching: .any)["key-marker"].firstMatch
    let frozen = marker.frame.midX
    Thread.sleep(forTimeInterval: 0.4)
    XCTAssertEqual(marker.frame.midX, frozen, accuracy: 2)
    click(app.buttons["key-resume"])
    XCTAssertTrue(wait { self.label(app, "key-status").contains("completed") })
    let origin = card.frame.midX
    let start = card.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    start.drag(forDuration: 0.1, thenDragTo: start.withOffset(.init(dx: 60, dy: 15)))
    XCTAssertTrue(wait { card.frame.midX > origin + 35 }, label(app, "gesture-status"))
    click(app.buttons["gesture-reset"])
    XCTAssertTrue(wait { abs(card.frame.midX - origin) < 3 })
    #if os(iOS)
      card.pinch(withScale: 1.5, velocity: 1)
      XCTAssertTrue(wait { card.frame.width > 130 }, label(app, "gesture-status"))
      click(app.buttons["gesture-reset"])
      XCTAssertTrue(wait { self.label(app, "gesture-status").contains("scale 1.00 · angle 0") })
      card.rotate(.pi / 3, withVelocity: 0.5)
      XCTAssertFalse(label(app, "gesture-status").contains("angle 0"), label(app, "gesture-status"))
    #else
      click(app.buttons["gesture-zoom"])
      click(app.buttons["gesture-turn"])
      XCTAssertTrue(wait { self.label(app, "gesture-status").contains("angle 30") })
    #endif
    let transformedCenter = card.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    #if os(iOS)
      transformedCenter.tap()
    #else
      transformedCenter.click()
    #endif
    XCTAssertTrue(wait { self.label(app, "gesture-taps").contains("Taps: 1") })
    click(app.buttons["gesture-reset"])
    XCTAssertTrue(wait { self.label(app, "gesture-status").contains("scale 1.00 · angle 0") })
    #if os(iOS)
      // Custom accessibility actions wrap the Button as "Other" on iOS 18.
      // Touch its visible center; the tap counter still verifies real Button delivery.
      card.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).tap()
    #else
      click(card)
    #endif
    XCTAssertTrue(label(app, "gesture-taps").contains("Taps: 2"))
    click(app.buttons["gesture-toggle"])
    XCTAssertFalse(card.exists)
    click(app.buttons["gesture-toggle"])
    XCTAssertTrue(card.waitForExistence(timeout: 3))
    #if os(iOS)
      // Custom accessibility actions wrap the Button as "Other" on iOS 18.
      // Touch its visible center; the tap counter still verifies real Button delivery.
      card.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).tap()
    #else
      click(card)
    #endif
    XCTAssertTrue(label(app, "gesture-taps").contains("Taps: 3"))
    #if os(macOS)
      click(app.checkBoxes["character-reduce"])
    #else
      let reduce = app.switches["character-reduce"]
      reduce.coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
      XCTAssertEqual(reduce.value as? String, "1")
    #endif
    click(app.buttons["key-play"])
    XCTAssertTrue(wait { self.label(app, "key-status").contains("completed") })
    cue("stop")
  }
  @MainActor func testControlledListTransfer() {
    let app = lab("--controlled-list-transfer")
    let item = { (id: String) in app.descendants(matching: .any)["cross-" + id].firstMatch }
    let card = item("Atlas")
    XCTAssertTrue(card.waitForExistence(timeout: 15))
    func move(to destination: XCUIElement) {
      card.coordinate(withNormalizedOffset: .init(dx:0.5,dy:0.5)).drag(forDuration:0.15,
        thenDragTo:destination.coordinate(withNormalizedOffset:.init(dx:0.5,dy:0.32)), withVelocity:.slow, thenHoldForDuration:0.35)
    }
    cue("start")
    move(to:item("Elm"))
    XCTAssertTrue(wait { self.label(app,"cross-status").contains("position 2 · 1 accepted") },app.debugDescription)
    click(app.buttons["cross-reject"])
    move(to:item("Cedar"))
    XCTAssertTrue(wait { self.label(app,"cross-status").contains("Rejected") })
    click(app.buttons["cross-reject"]); click(app.buttons["cross-empty"])
    move(to:item("col-0"))
    XCTAssertTrue(wait { self.label(app,"cross-status").contains("position 1 · 2 accepted") },app.debugDescription)
    cue("stop")
  }
  @MainActor func testTransferExpansion() {
    let app = lab("--transfer-lab")
    let source = app.descendants(matching: .any)["drop-source"].firstMatch
    XCTAssertTrue(source.waitForExistence(timeout: 10))
    cue("start")
    let origin = source.frame.midX
    let locked = app.descendants(matching: .any)["drop-locked"].firstMatch
    source.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).drag(
      forDuration: 0.1,
      thenDragTo: locked.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)))
    XCTAssertTrue(
      wait { self.label(app, "drop-status").contains("rejected") }, label(app, "drop-status"))
    XCTAssertTrue(wait { abs(source.frame.midX - origin) < 3 })
    let basket = app.descendants(matching: .any)["drop-basket"].firstMatch
    source.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).drag(
      forDuration: 0.1,
      thenDragTo: basket.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)))
    XCTAssertTrue(
      wait { self.label(app, "drop-status").contains("accepted · basket · effects 1") },
      label(app, "drop-status"))
    click(app.buttons["drop-return"])
    XCTAssertTrue(wait { self.label(app, "drop-status").contains("returned · effects 0") })
    click(app.buttons["drop-send"])
    XCTAssertTrue(label(app, "drop-status").contains("effects 1"))
    click(app.buttons["drop-return"])
    let first = app.descendants(matching: .any)["jolt-reorder-handle-Item 1"].firstMatch
    let third = app.descendants(matching: .any)["jolt-reorder-handle-Item 3"].firstMatch
    let firstRestY = first.frame.midY
    func resetOrder() {
      click(app.buttons["order-reset"])
      // The model changes before the row's 150 ms presentation animation finishes.
      // Resolve the next drag only after its handle reaches the resting position.
      XCTAssertTrue(
        wait {
          self.label(app, "order-status").contains("Order: Item 1, Item 2, Item 3, Item 4")
            && abs(first.frame.midY - firstRestY) < 1
        }, label(app, "order-status"))
    }
    first.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).drag(
      forDuration: 0.2,
      thenDragTo: third.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)))
    XCTAssertTrue(
      wait { self.label(app, "order-status").contains("Item 2, Item 3, Item 1") },
      label(app, "order-status"))
    resetOrder()
    click(app.buttons["order-down"])
    XCTAssertTrue(label(app, "order-status").contains("Item 2, Item 1, Item 3"))
    resetOrder()
    let start = first.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    start.drag(
      forDuration: 0.2, thenDragTo: start.withOffset(.init(dx: 0, dy: 180)), withVelocity: .slow,
      thenHoldForDuration: 1)
    XCTAssertTrue(
      wait { self.label(app, "order-status").contains("Order: Item 2,") },
      label(app, "order-status"))
    // Edge scrolling intentionally changed the viewport; only subsequent drags
    // need the original screen-space anchor restored.
    click(app.buttons["order-reset"])
    cue("stop")
  }
  @MainActor func testCharacterExpansion() {
    let app = lab("--character-lab")
    let flower = app.descendants(matching: .any)["rig-flower"].firstMatch
    XCTAssertTrue(flower.waitForExistence(timeout: 10))
    cue("start")
    let origin = flower.frame.midY
    click(app.buttons["rig-wave"])
    XCTAssertTrue(wait { flower.frame.midY < origin - 40 })
    click(app.buttons["rig-blend"])
    Thread.sleep(forTimeInterval: 0.9)
    XCTAssertTrue(flower.frame.midY < origin - 10)
    click(app.buttons["rig-rest"])
    XCTAssertTrue(wait { abs(flower.frame.midY - origin) < 3 })
    // XCTest waits for the app to go idle before each action, which can outlast a burst, so
    // the lab cancels on its own clock and the status keeps each effect's peak.
    click(app.buttons["particle-burst-cancel"])
    XCTAssertTrue(
      wait { self.label(app, "particle-status").contains("0 · cancelled · peak 100") },
      label(app, "particle-status"))
    click(app.buttons["particle-burst"])
    XCTAssertTrue(
      wait { self.label(app, "particle-status").contains("0 · completed · peak 100") },
      label(app, "particle-status"))
    click(app.buttons["particle-emit"])
    XCTAssertTrue(
      wait {
        let status = self.label(app, "particle-status")
        return status.contains("0 · completed · peak") && !status.contains("peak 0")
      }, label(app, "particle-status"))
    #if os(macOS)
      click(app.checkBoxes["character-reduce"])
    #else
      let reduce = app.switches["character-reduce"]
      reduce.coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
      XCTAssertEqual(reduce.value as? String, "1")
    #endif
    click(app.buttons["rig-wave"])
    click(app.buttons["particle-burst"])
    XCTAssertTrue(wait { flower.frame.midY < origin - 40 })
    XCTAssertTrue(label(app, "particle-status").contains("0"))
    cue("stop")
  }
  @MainActor func testPanelExpansion() {
    let app = lab("--panel-lab")
    let open = app.buttons["panel-open"]
    XCTAssertTrue(open.waitForExistence(timeout: 10))
    cue("start")
    click(open)
    let handle = app.descendants(matching: .any)["jolt-sheet-handle"].firstMatch
    XCTAssertTrue(wait { self.label(app, "panel-status").contains("230 pt") })
    XCTAssertTrue(wait { handle.value as? String == "Compact" })
    let compactY = handle.frame.midY
    click(app.buttons["panel-expand"])
    XCTAssertTrue(wait { handle.frame.midY < compactY - 100 })
    XCTAssertTrue(wait { handle.value as? String == "Mostly open" })
    click(app.buttons["panel-expand"])
    XCTAssertTrue(wait { (handle.value as? String)?.hasSuffix(" points") == true })
    let expandedY = resting { handle.frame.midY }
    let firstStop = app.descendants(matching: .any)["panel-stop-1"].firstMatch
    let firstStopY = firstStop.frame.midY
    #if os(iOS)
      let scroll = app.scrollViews["jolt-sheet-scroll"].firstMatch
      let scrollStart = scroll.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.82))
      scrollStart.drag(
        forDuration: 0.05,
        thenDragTo: scroll.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.25)),
        withVelocity: .slow, thenHoldForDuration: 0.1)
      XCTAssertTrue(wait { firstStop.frame.midY < firstStopY - 40 })
      XCTAssertEqual(handle.frame.midY, expandedY, accuracy: 4)
      scroll.swipeDown()
    #else
      app.scrollViews["jolt-sheet-scroll"].firstMatch.scroll(byDeltaX: 0, deltaY: -180)
      XCTAssertTrue(wait { firstStop.frame.midY < firstStopY - 40 })
      XCTAssertEqual(handle.frame.midY, expandedY, accuracy: 4)
      app.scrollViews["jolt-sheet-scroll"].firstMatch.scroll(byDeltaX: 0, deltaY: 180)
      XCTAssertTrue(wait { abs(firstStop.frame.midY - firstStopY) < 2 })
      XCTAssertEqual(handle.frame.midY, expandedY, accuracy: 4)
    #endif
    let field = app.textFields["panel-note"]
    XCTAssertTrue(field.waitForExistence(timeout: 3))
    click(field)
    field.typeText("Bring a camera")
    #if os(iOS)
      XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 3))
      XCTAssertLessThan(field.frame.maxY, app.keyboards.firstMatch.frame.minY)
      app.keyboards.buttons["Done"].tap()
    #else
      click(app.buttons["panel-done"])
    #endif
    click(app.buttons["panel-compact"])
    XCTAssertTrue(wait { abs(handle.frame.midY - compactY) < 4 })
    let start = handle.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    start.drag(
      forDuration: 0.15, thenDragTo: start.withOffset(.init(dx: 0, dy: -180)), withVelocity: .slow,
      thenHoldForDuration: 0.2)
    XCTAssertTrue(wait { handle.frame.midY < compactY - 80 })
    #if os(macOS)
      // Drag focuses the handle; Escape dismisses and returns focus.
      handle.typeKey(.escape, modifierFlags: [])
    #else
      click(app.buttons["panel-close"])
    #endif
    XCTAssertTrue(wait { self.label(app, "panel-status").contains("closed") })
    XCTAssertTrue(wait { self.label(app, "panel-focus").contains("1") })
    click(open)
    XCTAssertTrue(wait { self.label(app, "panel-status").contains("230 pt") })
    click(app.buttons["panel-mount"])
    XCTAssertFalse(handle.exists)
    XCTAssertTrue(self.label(app, "panel-status").contains("suspended"), label(app, "panel-status"))
    click(app.buttons["panel-mount"])
    XCTAssertTrue(handle.waitForExistence(timeout: 3))
    XCTAssertTrue(
      wait {
        handle.frame.midY < compactY - 80 && self.label(app, "panel-status").contains("completed")
      })
    #if os(macOS)
      app.typeKey(.escape, modifierFlags: [])
    #else
      click(app.buttons["panel-close"])
    #endif
    XCTAssertTrue(wait { self.label(app, "panel-status").contains("closed") })
    #if os(macOS)
      click(app.checkBoxes["panel-reduce"])
    #else
      app.switches["panel-reduce"].coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
    #endif
    click(open)
    XCTAssertTrue(wait { self.label(app, "panel-status").contains("230 pt") })
    click(app.buttons["panel-close"])
    cue("stop")
  }
  @MainActor func testGeometryExpansion() {
    let app = lab("--geometry-lab")
    let marker = app.descendants(matching: .any)["curve-marker"].firstMatch
    XCTAssertTrue(marker.waitForExistence(timeout: 10))
    cue("start")
    let origin = marker.frame.midX
    click(app.buttons["curve-play"])
    XCTAssertTrue(wait { self.label(app, "curve-status").contains("1.00") })
    XCTAssertGreaterThan(marker.frame.midX, origin + 220)
    click(app.buttons["curve-reverse"])
    Thread.sleep(forTimeInterval: 0.6)
    click(app.buttons["curve-cancel"])
    let frozen = marker.frame.midX
    Thread.sleep(forTimeInterval: 0.4)
    XCTAssertEqual(marker.frame.midX, frozen, accuracy: 1)
    click(app.buttons["curve-reverse"])
    XCTAssertTrue(wait { abs(marker.frame.midX - origin) < 3 })
    let first = app.descendants(matching: .any)["jolt-reorder-handle-Stop 1"].firstMatch
    let second = app.descendants(matching: .any)["jolt-reorder-handle-Stop 2"].firstMatch
    let third = app.descendants(matching: .any)["jolt-reorder-handle-Stop 3"].firstMatch
    XCTAssertGreaterThan(
      third.frame.midY - second.frame.midY, second.frame.midY - first.frame.midY - 10)
    first.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).drag(
      forDuration: 0.15,
      thenDragTo: third.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).withOffset(
        .init(dx: 0, dy: 12)))
    XCTAssertTrue(
      wait { self.label(app, "measured-status").contains("Stop 2, Stop 3, Stop 1") },
      label(app, "measured-status"))
    click(app.buttons["measured-reset"])
    let height = app.descendants(matching: .any)["measured-Stop 2"].firstMatch.frame.height
    click(app.buttons["measured-resize"])
    XCTAssertTrue(
      wait {
        app.descendants(matching: .any)["measured-Stop 2"].firstMatch.frame.height > height + 20
      })
    click(app.buttons["measured-resize"])
    #if os(macOS)
      click(app.checkBoxes["geometry-reduce"])
    #else
      app.switches["geometry-reduce"].coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5))
        .tap()
    #endif
    click(app.buttons["curve-play"])
    XCTAssertTrue(wait { marker.frame.midX > origin + 220 })
    click(app.buttons["measured-reset"])
    cue("stop")
  }
  @MainActor func testCharacterHandleExpansion() {
    let app = lab("--character-handle-lab")
    let grip = app.descendants(matching: .any)["handle-grip"].firstMatch
    XCTAssertTrue(grip.waitForExistence(timeout: 10))
    let card = app.descendants(matching: .any)["handle-card"].firstMatch
    let backlog = app.descendants(matching: .any)["handle-backlog"].firstMatch
    let done = app.descendants(matching: .any)["handle-done"].firstMatch
    let locked = app.descendants(matching: .any)["handle-locked"].firstMatch
    func drag(to target: XCUIElement, _ dx: Double, _ dy: Double, hold: Double = 0.4) {
      grip.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).drag(
        forDuration: 0.15,
        thenDragTo: target.coordinate(withNormalizedOffset: .init(dx: dx, dy: dy)),
        withVelocity: .slow, thenHoldForDuration: hold)
    }
    cue("start")
    let origin = card.frame
    click(app.buttons["handle-open"])
    XCTAssertTrue(wait { app.buttons["handle-open"].label.contains("Open · 1") })
    let body = card.coordinate(withNormalizedOffset: .init(dx: 0.85, dy: 0.2))
    body.drag(forDuration: 0.15, thenDragTo: body.withOffset(.init(dx: 140, dy: 60)))
    Thread.sleep(forTimeInterval: 0.4)
    XCTAssertEqual(card.frame.midX, origin.midX, accuracy: 2)
    XCTAssertEqual(card.frame.midY, origin.midY, accuracy: 2)
    XCTAssertFalse(label(app, "handle-status").contains("Dropped"), label(app, "handle-status"))
    drag(to: backlog, 0.3, 0.06, hold: 0.8)
    XCTAssertTrue(
      wait { self.label(app, "handle-status").contains("Dropped in backlog · drag") },
      label(app, "handle-status"))
    XCTAssertTrue(
      wait { abs(card.frame.midY - origin.midY) < 3 },
      "\(card.frame) \(origin) \(label(app, "handle-status"))")
    let short = done.frame
    drag(to: done, 0.3, 1 + 30 / short.height)
    XCTAssertTrue(
      wait { self.label(app, "handle-status").contains("Dropped in done · drag") },
      label(app, "handle-status"))
    XCTAssertTrue(wait { card.frame.midX > short.minX && card.frame.midX < short.maxX })
    let settled = card.frame
    drag(to: locked, 0.3, 0.5)
    XCTAssertTrue(
      wait { self.label(app, "handle-status").contains("Rejected by locked") },
      label(app, "handle-status"))
    XCTAssertTrue(wait { abs(card.frame.midY - settled.midY) < 3 })
    #if os(macOS)
      click(app.checkBoxes["handle-reduce"])
    #else
      let reduce = app.switches["handle-reduce"]
      reduce.coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
      XCTAssertEqual(reduce.value as? String, "1")
    #endif
    drag(to: locked, 0.3, 0.5, hold: 0.2)
    XCTAssertTrue(abs(card.frame.midY - settled.midY) < 3, "Reduced motion did not return at once")
    click(app.buttons["handle-send"])
    XCTAssertTrue(
      wait { self.label(app, "handle-status").contains("Dropped in backlog · request") },
      label(app, "handle-status"))
    XCTAssertTrue(wait { abs(card.frame.midX - origin.midX) < 3 })
    cue("stop")
  }
  private func cue(_ action: String) {
    let device = ProcessInfo.processInfo.environment["SIMULATOR_UDID"] ?? "macos"
    let directory = URL(fileURLWithPath: "/tmp/jolt-swiftui-recording-control-" + device)
    guard FileManager.default.fileExists(atPath: directory.path) else { return }
    #if os(macOS)
      // The macOS XCTest runner is sandboxed. Handshake inside its own temp directory.
      let ack = FileManager.default.temporaryDirectory.appendingPathComponent("jolt-recording-ack")
    #else
      let ack = directory.appendingPathComponent("ack")
    #endif
    try? FileManager.default.removeItem(at: ack)
    #if os(macOS)
      print("JOLT_CAPTURE_\(action) \(ack.path)")
    #else
      do {
        try action.write(
          to: directory.appendingPathComponent("request"), atomically: true, encoding: .utf8)
      } catch {
        XCTFail("Recorder cue failed: \(error)")
        return
      }
    #endif
    let deadline = Date().addingTimeInterval(30)
    while Date() < deadline {
      if (try? String(contentsOf: ack, encoding: .utf8)) == action { return }
      Thread.sleep(forTimeInterval: 0.05)
    }
    XCTFail("Recorder did not acknowledge " + action)
  }
  private func wait(_ condition: @escaping () -> Bool) -> Bool {
    XCTWaiter.wait(
      for: [XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in condition() }, object: nil)],
      timeout: 15) == .completed
  }
  @MainActor func testTextExpansion() {
    let app = lab("--text-lab")
    let sentence = app.descendants(matching: .any)["text-sentence"].firstMatch
    XCTAssertTrue(sentence.waitForExistence(timeout: 10))
    let spoken = { (element: XCUIElement) in
      element.label + " " + String(describing: element.value ?? "")
    }
    let words = "Motion should feel like it belongs to the words it carries."
    cue("start")
    XCTAssertTrue(spoken(sentence).contains(words), spoken(sentence))
    XCTAssertTrue(
      spoken(app.descendants(matching: .any)["text-rtl"].firstMatch).contains("שלום עולם"))
    XCTAssertTrue(wait { self.label(app, "text-status").contains("word · completed") })
    let frame = sentence.frame
    let below = app.buttons["text-word"].frame
    click(app.buttons["text-letter"])
    XCTAssertTrue(label(app, "text-status").contains("letter"), label(app, "text-status"))
    XCTAssertTrue(spoken(sentence).contains(words), spoken(sentence))
    XCTAssertTrue(wait { self.label(app, "text-status").contains("letter · completed") })
    let shift = app.descendants(matching: .any)["text-layout"].firstMatch
    XCTAssertEqual(shift.label, "Layout shift 0.0")
    XCTAssertEqual(sentence.frame, frame)
    XCTAssertEqual(app.buttons["text-word"].frame, below)
    click(app.buttons["text-word"])
    Thread.sleep(forTimeInterval: 0.5)
    click(app.buttons["text-replay"])
    XCTAssertTrue(wait { self.label(app, "text-status").contains("word · completed") })
    let balance = app.descendants(matching: .any)["roll-balance"].firstMatch
    XCTAssertTrue(spoken(balance).contains("$1,249.90"), spoken(balance))
    let width = balance.frame.width
    let right = balance.frame.maxX
    click(app.buttons["roll-up"])
    XCTAssertTrue(spoken(balance).contains("$12,980.60"), spoken(balance))
    XCTAssertTrue(wait { self.label(app, "roll-status").contains("completed · $12,980.60") })
    XCTAssertGreaterThan(balance.frame.width, width + 10)
    XCTAssertEqual(balance.frame.maxX, right, accuracy: 1)
    click(app.buttons["roll-down"])
    click(app.buttons["roll-reset"])
    XCTAssertTrue(spoken(balance).contains("$1,249.90"), spoken(balance))
    XCTAssertTrue(wait { self.label(app, "roll-status").contains("completed · $1,249.90") })
    XCTAssertEqual(balance.frame.width, width, accuracy: 1)
    let share = app.descendants(matching: .any)["roll-share"].firstMatch
    click(app.buttons["share-up"])
    XCTAssertTrue(spoken(share).contains("87.5%"), spoken(share))
    click(app.buttons["share-down"])
    XCTAssertTrue(spoken(share).contains("9.8%"), spoken(share))
    XCTAssertTrue(wait { self.label(app, "roll-status").contains("completed") })
    #if os(macOS)
      click(app.checkBoxes["text-reduce"])
    #else
      app.switches["text-reduce"].coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
    #endif
    click(app.buttons["roll-down"])
    XCTAssertTrue(
      label(app, "roll-status").contains("completed · $980.40"), label(app, "roll-status"))
    click(app.buttons["text-letter"])
    XCTAssertTrue(
      label(app, "text-status").contains("letter · completed"), label(app, "text-status"))
    XCTAssertTrue(spoken(sentence).contains(words), spoken(sentence))
    #if os(macOS)
      click(app.checkBoxes["text-reduce"])
    #else
      app.switches["text-reduce"].coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
      let compact = sentence.frame.height
      app.switches["text-large"].coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
      XCTAssertTrue(wait { sentence.frame.height > compact + 20 })
    #endif
    click(app.buttons["text-word"])
    XCTAssertTrue(spoken(sentence).contains(words), spoken(sentence))
    XCTAssertTrue(wait { self.label(app, "text-status").contains("word · completed") })
    cue("stop")
  }
  @MainActor func testDepthExpansion() {
    let app = lab("--depth-lab")
    let card = app.buttons["tilt-card"]
    XCTAssertTrue(card.waitForExistence(timeout: 10))
    let layout = app.descendants(matching: .any)["tilt-frame"].firstMatch.frame
    XCTAssertEqual(card.frame.width, 180, accuracy: 1)
    func angle(_ axis: String) -> Double {
      let text = label(app, "tilt-status")
      guard let start = text.range(of: axis + " ") else { return .nan }
      return Double(text[start.upperBound...].prefix { $0 != " " }) ?? .nan
    }
    func settled(_ axis: String, _ target: Double) -> Bool {
      let state = app.descendants(matching: .any)["tilt-state"].firstMatch
      return angle(axis) == target && state.label.contains(axis + " completed")
    }
    func taps() -> String {
      String(label(app, "tilt-status").split(separator: "Taps ").last ?? "")
        .trimmingCharacters(in: .whitespaces)
    }
    func press(_ dx: CGFloat, _ dy: CGFloat) {
      let window = app.windows.firstMatch
      let point = window.coordinate(withNormalizedOffset: .zero).withOffset(
        CGVector(
          dx: layout.midX + dx - window.frame.minX, dy: layout.midY + dy - window.frame.minY))
      #if os(macOS)
        point.click()
      #else
        point.tap()
      #endif
      Thread.sleep(forTimeInterval: 0.4)
    }
    func toggle(_ id: String) {
      #if os(macOS)
        click(app.checkBoxes[id])
      #else
        app.switches[id].coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
      #endif
    }
    cue("start")
    click(app.buttons["tilt-y"])
    XCTAssertTrue(wait { settled("rotateY", -55) }, label(app, "tilt-status"))
    let near = card.frame
    XCTAssertEqual(near.width, 109.9, accuracy: 1.5)
    XCTAssertGreaterThan(near.maxY, layout.maxY + 10)
    click(app.buttons["tilt-x"])
    XCTAssertTrue(wait { angle("rotateX") > 5 }, label(app, "tilt-status"))
    XCTAssertEqual(angle("rotateY"), -55)
    click(app.buttons["level-x"])
    XCTAssertEqual(angle("rotateY"), -55)
    XCTAssertTrue(wait { settled("rotateX", 0) }, label(app, "tilt-status"))
    XCTAssertEqual(angle("rotateY"), -55)
    XCTAssertEqual(card.frame.width, near.width, accuracy: 1)
    press(0, 0)
    XCTAssertEqual(taps(), "1")
    press(-70, 0)
    XCTAssertEqual(taps(), "1", "Inside the layout frame, outside the projected card")
    press(60, -70)
    XCTAssertEqual(taps(), "2", "Outside the layout frame, inside the projected card")
    click(app.buttons["depth-far"])
    XCTAssertTrue(wait { abs(card.frame.width - 103.9) < 1.5 }, "\(card.frame)")
    XCTAssertLessThan(card.frame.height, near.height - 10)
    XCTAssertGreaterThan(card.frame.height, layout.height + 2)
    click(app.buttons["depth-flat"])
    XCTAssertTrue(wait { abs(card.frame.width - 103.2) < 1.5 }, "\(card.frame)")
    XCTAssertEqual(card.frame.height, 120, accuracy: 1)
    click(app.buttons["depth-near"])
    let lift = app.descendants(matching: .any)["lift-card"].firstMatch
    let rest = lift.frame.midY
    click(app.buttons["lift-raise"])
    XCTAssertTrue(
      wait {
        self.label(app, "lift-status").contains(
          "y -18.0 · shadow 0.42 · radius 18.0 · offset 16.0 · bound")
      }, label(app, "lift-status"))
    XCTAssertEqual(lift.frame.midY, rest - 18, accuracy: 1)
    click(app.buttons["lift-bind"])
    XCTAssertTrue(
      wait {
        self.label(app, "lift-status").contains(
          "y -18.0 · shadow 0.20 · radius 3.0 · offset 2.0 · rest")
      }, label(app, "lift-status"))
    click(app.buttons["lift-bind"])
    click(app.buttons["lift-rest"])
    XCTAssertTrue(wait { self.label(app, "lift-status").contains("y 0.0 · shadow 0.20") })
    XCTAssertTrue(wait { abs(lift.frame.midY - rest) < 1 })
    toggle("depth-reduce")
    click(app.buttons["tilt-x"])
    XCTAssertEqual(angle("rotateX"), 45, label(app, "tilt-status"))
    XCTAssertTrue(wait { card.frame.height < near.height - 20 }, "\(card.frame)")
    click(app.buttons["lift-raise"])
    XCTAssertTrue(label(app, "lift-status").contains("y -18.0 · shadow 0.42"))
    XCTAssertTrue(wait { abs(lift.frame.midY - (rest - 18)) < 1 })
    toggle("depth-dark")
    click(app.buttons["tilt-reset"])
    click(app.buttons["lift-rest"])
    XCTAssertEqual(angle("rotateX"), 0)
    XCTAssertEqual(angle("rotateY"), 0)
    XCTAssertTrue(wait { abs(card.frame.width - 180) < 1 }, "\(card.frame)")
    Thread.sleep(forTimeInterval: 0.8)
    cue("stop")
  }
  @MainActor func testEffectsExpansion() {
    let app = lab("--effects-lab")
    let press = { (element: XCUIElement, dx: Double, dy: Double) in
      let point = element.coordinate(withNormalizedOffset: CGVector(dx: dx, dy: dy))
      #if os(macOS)
        point.click()
      #else
        point.tap()
      #endif
    }
    let toggle = { (id: String) in
      #if os(macOS)
        app.checkBoxes[id].click()
      #else
        app.switches[id].coordinate(withNormalizedOffset: .init(dx: 0.94, dy: 0.5)).tap()
      #endif
    }
    let scroll = { (down: Bool) in
      #if os(macOS)
        app.scrollViews["effects-scroll"].firstMatch.scroll(byDeltaX: 0, deltaY: down ? -600 : 600)
      #else
        if down { app.swipeUp() } else { app.swipeDown() }
      #endif
    }
    XCTAssertTrue(app.staticTexts["shimmer-status"].waitForExistence(timeout: 10))
    XCTAssertTrue(
      wait { self.label(app, "shimmer-status").contains("running") },
      label(app, "shimmer-status"))
    cue("start")
    Thread.sleep(forTimeInterval: 1.6)
    click(app.buttons["skeleton-toggle"])
    XCTAssertTrue(
      app.descendants(matching: .any)["skeleton-content"].firstMatch.waitForExistence(timeout: 3))
    XCTAssertTrue(wait { !self.label(app, "shimmer-status").contains("running") })
    click(app.buttons["skeleton-toggle"])
    XCTAssertTrue(wait { self.label(app, "shimmer-status").contains("running") })
    let toggleLoader = { (style: String) in
      let button = app.buttons["busy-" + style]
      #if os(macOS)
        button.click()
      #else
        // The CI recording showed a 50 ms synthesized tap highlight the button
        // without activating it. Keep the contact down for 150 ms, then require
        // the observable state change below; do not retry a missed activation.
        button.press(forDuration: 0.15)
      #endif
    }
    for style in ["dots", "bars", "ring"] {
      toggleLoader(style)
      XCTAssertTrue(
        wait { self.label(app, "loader-status").contains(style + " running") },
        label(app, "loader-status"))
    }
    XCTAssertEqual(app.buttons["busy-ring"].label, "Saving with ring")
    Thread.sleep(forTimeInterval: 1.5)
    for style in ["dots", "bars", "ring"] {
      toggleLoader(style)
      XCTAssertTrue(
        wait { app.buttons["busy-" + style].label == "Save with " + style },
        app.buttons["busy-" + style].label)
      XCTAssertTrue(
        wait { self.label(app, "loader-status").contains(style + " suspended") },
        label(app, "loader-status"))
    }
    XCTAssertTrue(
      wait { !self.label(app, "loader-status").contains("running") }, label(app, "loader-status"))
    let area = app.descendants(matching: .any)["reveal-area"].firstMatch
    let surface = app.descendants(matching: .any)["reveal-surface"].firstMatch
    XCTAssertFalse(surface.exists)
    XCTAssertTrue(label(app, "reveal-status").contains("concealed"), label(app, "reveal-status"))
    // Keep the two input events adjacent. Accessibility queries and XCTest's idle waits
    // can consume the entire 2.4 s reveal on a CI simulator. The persistent interruption
    // count below proves replacement of a live reveal without racing a transient phase.
    press(area, 0.2, 0.3)
    click(app.buttons["reveal-conceal"])
    XCTAssertTrue(
      wait { self.label(app, "reveal-status").contains("interrupted 1") },
      label(app, "reveal-status"))
    XCTAssertTrue(
      wait { self.label(app, "reveal-status").contains("Reveal: concealed") },
      label(app, "reveal-status"))
    XCTAssertFalse(surface.exists)
    press(area, 0.8, 0.7)
    XCTAssertTrue(surface.waitForExistence(timeout: 4))
    XCTAssertTrue(label(app, "reveal-status").contains("revealed"), label(app, "reveal-status"))
    XCTAssertEqual(surface.frame.height, area.frame.height, accuracy: 2)
    XCTAssertEqual(surface.frame.width, area.frame.width, accuracy: 2)
    Thread.sleep(forTimeInterval: 0.5)
    press(surface, 0.5, 0.5)
    XCTAssertTrue(
      wait { self.label(app, "reveal-status").contains("Reveal: concealed") },
      label(app, "reveal-status"))
    XCTAssertFalse(surface.exists)
    scroll(true)
    XCTAssertTrue(label(app, "gradient-status").contains("135°"), label(app, "gradient-status"))
    click(app.buttons["gradient-sweep"])
    XCTAssertTrue(
      wait { self.label(app, "gradient-status").contains("315°") }, label(app, "gradient-status"))
    XCTAssertTrue(label(app, "gradient-status").contains("0.75"), label(app, "gradient-status"))
    toggle("blur-toggle")
    XCTAssertTrue(
      wait { self.label(app, "blur-status").contains("24.0 pt") }, label(app, "blur-status"))
    Thread.sleep(forTimeInterval: 0.6)
    scroll(false)
    toggle("effects-reduce")
    XCTAssertTrue(
      wait { self.label(app, "shimmer-status").contains("idle · reduced motion") },
      label(app, "shimmer-status"))
    click(app.buttons["busy-ring"])
    XCTAssertTrue(
      wait { self.label(app, "loader-status").contains("ring idle") }, label(app, "loader-status"))
    press(area, 0.5, 0.5)
    XCTAssertTrue(surface.waitForExistence(timeout: 1))
    click(app.buttons["busy-ring"])
    scroll(true)
    click(app.buttons["gradient-sweep"])
    Thread.sleep(forTimeInterval: 0.3)
    XCTAssertTrue(label(app, "gradient-status").contains("135°"), label(app, "gradient-status"))
    toggle("blur-toggle")
    Thread.sleep(forTimeInterval: 0.2)
    XCTAssertTrue(label(app, "blur-status").contains("0.0 pt"), label(app, "blur-status"))
    cue("stop")
  }
}

extension XCUICoordinate {
  fileprivate func hold(for duration: TimeInterval) {
    #if os(macOS)
      click(forDuration: duration, thenDragTo: self)
    #else
      press(forDuration: duration)
    #endif
  }
  fileprivate func drag(
    forDuration duration: TimeInterval, thenDragTo end: XCUICoordinate,
    withVelocity velocity: XCUIGestureVelocity = .default, thenHoldForDuration hold: TimeInterval = 0
  ) {
    #if os(macOS)
      click(
        forDuration: duration, thenDragTo: end, withVelocity: velocity, thenHoldForDuration: hold)
    #else
      press(
        forDuration: duration, thenDragTo: end, withVelocity: velocity, thenHoldForDuration: hold)
    #endif
  }
}
