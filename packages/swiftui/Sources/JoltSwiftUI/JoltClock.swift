import Combine
import Foundation
import JoltCore
import QuartzCore

#if os(macOS)
  import AppKit
#else
  import UIKit
#endif

/// How fast a clock asks the display to call it. Displays without ProMotion keep their own rate,
/// and the system can lower it (Low Power Mode, heat).
public enum JoltFrameRate: Equatable, Sendable {
  /// The display's maximum, with 80 Hz as the floor the system may use on a 120 Hz display.
  case maximum
  /// At most this many updates per second, 10...240. Saves energy on slow or ambient motion.
  case upTo(Double)
  func range(maximum: Double) -> CAFrameRateRange {
    let top = Float(Swift.max(1, maximum))
    switch self {
    case .maximum: return .init(minimum: Swift.min(80, top), maximum: top, preferred: top)
    case .upTo(let hertz):
      let rate = Swift.min(top, Float(hertz))
      return .init(minimum: rate / 2, maximum: rate, preferred: rate)
    }
  }
}

/// One demand-driven display link shared by live values/timelines. Manual clocks are for deterministic tests.
@MainActor public final class JoltClock: ObservableObject {
  public static let shared = JoltClock()
  /// Rate captured when a new value animation or timeline is created.
  public private(set) var timeScale = 1.0
  public func setTimeScale(_ scale: Double) throws {
    guard scale.isFinite, scale > 0 else { throw JoltError.invalidTransition }
    timeScale = scale
  }
  public private(set) var frameRate = JoltFrameRate.maximum
  /// Applies to the running display link at once. On an iPhone, updates above 60 Hz also need
  /// `CADisableMinimumFrameDurationOnPhone` set to `YES` in the app's Info.plist.
  public func setFrameRate(_ rate: JoltFrameRate) throws {
    if case .upTo(let hertz) = rate {
      guard hertz.isFinite, (10...240).contains(hertz) else { throw JoltError.invalidTransition }
    }
    guard rate != frameRate else { return }
    frameRate = rate
    updateFrameRate()
  }
  var arrival: @MainActor (JoltHapticStyle) -> Void = { _ = JoltHaptic.perform($0) }
  public let manual: Bool
  // Internal deterministic test policy; production clocks always consult the system preference.
  var testingReducedMotion: Bool?
  var reducedMotion: Bool { testingReducedMotion ?? JoltAccessibility.reducedMotion }
  public private(set) var time: Double = 0
  @Published public private(set) var activeCount = 0
  private var callbacks: [UUID: @MainActor (Double) -> Void] = [:]
  private var deriving = false
  private var derived: [ObjectIdentifier: @MainActor () -> Void] = [:]
  func derive(_ owner: ObjectIdentifier, _ callback: @escaping @MainActor () -> Void) {
    if deriving { derived[owner]=callback } else { callback() }
  }
  private var proxy: ClockProxy?
  public init(manual: Bool = false) {
    self.manual = manual
    time = manual ? 0 : CACurrentMediaTime() * 1000
  }
  public func advance(by milliseconds: Double) throws {
    guard manual, milliseconds.isFinite, milliseconds >= 0 else { throw JoltError.invalidMotion }
    tick(time + milliseconds)
  }
  var now: Double { manual ? time : CACurrentMediaTime() * 1000 }
  func subscribe(_ callback: @escaping @MainActor (Double) -> Void) -> ClockSubscription {
    let id = UUID()
    callbacks[id] = callback
    activeCount = callbacks.count
    if !manual { connect() }
    return ClockSubscription(clock: self, id: id)
  }
  fileprivate func remove(_ id: UUID) {
    callbacks.removeValue(forKey: id)
    if activeCount != callbacks.count { activeCount = callbacks.count }
    if callbacks.isEmpty { disconnect() }
  }
  fileprivate func tick(_ timestamp: Double) {
    // Several displays can report the same vsync; time never moves backwards.
    guard timestamp > time || manual else { return }
    time = timestamp
    deriving=true
    // A callback may cancel another callback or subscribe replacement work.
    for (id, callback) in Array(callbacks) where callbacks[id] != nil { callback(timestamp) }
    while !derived.isEmpty {
      let pending=derived; derived.removeAll()
      for callback in pending.values { callback() }
    }
    deriving=false
  }
  #if os(macOS)
    private var links: [CGDirectDisplayID: CADisplayLink] = [:]
    /// One link per display that shows a visible Jolt window; none while every such window is
    /// hidden, minimized or covered. Before any Jolt view is hosted, the main display drives it.
    private func connect() {
      guard !callbacks.isEmpty else { return disconnect() }
      JoltWindows.shared.listen(self) { [weak self] in self?.connect() }
      let screens = NSScreen.screens
      let wanted =
        JoltWindows.shared.displays
        ?? [(NSScreen.main ?? screens.first)?.joltDisplay].compactMap { $0 }
      for (display, link) in links where !wanted.contains(display) {
        link.invalidate()
        links.removeValue(forKey: display)
      }
      let proxy = self.proxy ?? ClockProxy(self)
      self.proxy = proxy
      for display in wanted where links[display] == nil {
        guard let screen = screens.first(where: { $0.joltDisplay == display }) else { continue }
        let link = screen.displayLink(target: proxy, selector: #selector(ClockProxy.frame(_:)))
        link.preferredFrameRateRange = frameRate.range(
          maximum: Double(screen.maximumFramesPerSecond))
        link.add(to: .main, forMode: .common)
        links[display] = link
      }
    }
    private func updateFrameRate() {
      for screen in NSScreen.screens {
        guard let display = screen.joltDisplay, let link = links[display] else { continue }
        link.preferredFrameRateRange = frameRate.range(
          maximum: Double(screen.maximumFramesPerSecond))
      }
    }
    var frameRateRanges: [CAFrameRateRange] { links.values.map(\.preferredFrameRateRange) }
    private func disconnect() {
      JoltWindows.shared.stopListening(self)
      for link in links.values { link.invalidate() }
      links.removeAll()
      proxy = nil
    }
    var displayCount: Int { links.count }
  #else
    private var link: CADisplayLink?
    private func connect() {
      guard link == nil else { return }
      let proxy = ClockProxy(self)
      link = CADisplayLink(target: proxy, selector: #selector(ClockProxy.frame(_:)))
      self.proxy = proxy
      updateFrameRate()
      link?.add(to: .main, forMode: .common)
    }
    private func updateFrameRate() {
      link?.preferredFrameRateRange = frameRate.range(
        maximum: Double(UIScreen.main.maximumFramesPerSecond))
    }
    var frameRateRanges: [CAFrameRateRange] { link.map { [$0.preferredFrameRateRange] } ?? [] }
    private func disconnect() {
      link?.invalidate()
      link = nil
      proxy = nil
    }
  #endif
}
@MainActor private final class ClockProxy: NSObject {
  weak var clock: JoltClock?
  init(_ clock: JoltClock) { self.clock = clock }
  @objc func frame(_ link: CADisplayLink) { clock?.tick(link.timestamp * 1000) }
}
@MainActor final class ClockSubscription {
  weak var clock: JoltClock?
  let id: UUID
  init(clock: JoltClock, id: UUID) {
    self.clock = clock
    self.id = id
  }
  func cancel() {
    clock?.remove(id)
    clock = nil
  }
  deinit {
    let clock = clock
    let id = id
    Task { @MainActor in clock?.remove(id) }
  }
}

/// Loop jumps to the start; reverse alternates passes. A repeating track rests at its first pose.
public enum JoltRepeatMode: Sendable { case once, loop, reverse
  func phase(at time: Double, duration: Double) -> (time: Double, direction: Double) {
    guard duration > 0 else { return (0, 1) }
    if self == .once { return (min(duration, time), 1) }
    let period = self == .reverse ? 2 * duration : duration
    let phase = time.truncatingRemainder(dividingBy: period)
    return phase < duration ? (phase, 1) : (period - phase, -1)
  }
}
