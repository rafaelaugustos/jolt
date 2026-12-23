import JoltCore
import SwiftUI

/// Plays attention presets around a view's own pose, one at a time. Owned by a scope or a view.
@MainActor public final class JoltAttentionPlayer: ObservableObject, JoltResource {
  @Published public private(set) var pose: JoltPose = .identity
  @Published public private(set) var state: JoltPlaybackState = .idle
  public private(set) var disposed = false
  public private(set) var paused = false
  public private(set) var suspended = false
  public let clock: JoltClock
  private struct Run {
    let motion: JoltAttentionMotion
    let delay: Double
    let rate: Double
    var passes: Double
    var repeats: JoltRepeatMode
    var completion: (@MainActor (Bool) -> Void)?
  }
  private var run: Run?
  private var elapsed = 0.0
  private var started = 0.0
  private var subscription: ClockSubscription?

  public init(clock: JoltClock = .shared) { self.clock = clock }

  /// Replaces the running preset. `milliseconds` stretches one pass; `repetition` other than
  /// `.once` plays until `finish()`, `cancel()` or another preset. Reduce Motion skips presets
  /// that move the view and completes at once; `flash` keeps playing.
  public func play(
    _ attention: JoltAttention, milliseconds: Double? = nil, delay: Double = 0,
    repetition: JoltRepeatMode = .once, reducedMotion: Bool = false,
    completion: (@MainActor (Bool) -> Void)? = nil
  ) throws {
    guard !disposed else { throw JoltError.disposed }
    guard delay.isFinite, (0...60_000).contains(delay) else { throw JoltError.invalidPreset }
    let motion = try JoltAttentionMotion(attention, milliseconds: milliseconds)
    let previous = detach()
    previous?(false)
    guard !disposed, run == nil else { return }
    if motion.moves && (reducedMotion || clock.reducedMotion) {
      state = .completed
      completion?(true)
      return
    }
    run = Run(
      motion: motion, delay: delay, rate: clock.timeScale,
      passes: repetition == .once ? 1 : .infinity, repeats: repetition, completion: completion)
    elapsed = 0
    start()
  }
  /// Lets the current pass of a repeating preset end, instead of jumping back to rest.
  public func finish() {
    guard var next = run, next.passes == .infinity else { return }
    let time = max(0, playhead * next.rate - next.delay)
    let pass = (time / next.motion.duration).rounded(.down) + 1
    next.passes = next.repeats == .reverse ? pass + pass.truncatingRemainder(dividingBy: 2) : pass
    run = next
  }
  public func cancel() {
    guard !disposed, run != nil else { return }
    let callback = detach()
    state = .cancelled
    callback?(false)
  }
  public func pause() {
    guard !disposed, !paused else { return }
    freeze()
    paused = true
    if run != nil { state = suspended ? .suspended : .paused }
  }
  public func play() {
    guard !disposed else { return }
    paused = false
    start()
  }
  public func suspend() {
    guard !disposed, !suspended else { return }
    freeze()
    suspended = true
    if run != nil { state = .suspended }
  }
  public func resume() {
    guard !disposed else { return }
    suspended = false
    start()
  }
  public func dispose() {
    guard !disposed else { return }
    let callback = detach()
    disposed = true
    state = .disposed
    callback?(false)
  }
  private var playhead: Double {
    elapsed + (subscription == nil ? 0 : max(0, clock.now - started))
  }
  private func detach() -> (@MainActor (Bool) -> Void)? {
    subscription?.cancel()
    subscription = nil
    let callback = run?.completion
    run = nil
    if pose != .identity { pose = .identity }
    return callback
  }
  private func freeze() {
    guard subscription != nil else { return }
    elapsed = playhead
    subscription?.cancel()
    subscription = nil
  }
  private func start() {
    guard run != nil else { return }
    state = suspended ? .suspended : paused ? .paused : .running
    guard !paused, !suspended, subscription == nil else { return }
    started = clock.now
    subscription = clock.subscribe { [weak self] _ in self?.frame() }
  }
  private func frame() {
    guard let run else { return }
    let time = playhead * run.rate - run.delay
    guard time > 0 else { return }
    let reduced = run.motion.moves && clock.reducedMotion
    if reduced || time >= run.motion.duration * run.passes {
      let callback = detach()
      state = .completed
      callback?(true)
      return
    }
    pose = run.motion.pose(at: run.repeats.phase(at: time, duration: run.motion.duration).time)
  }
}

private struct AttentionModifier: ViewModifier {
  @ObservedObject var player: JoltAttentionPlayer
  @JoltSceneActivity private var sceneActive
  @State private var visible = false
  private func synchronize() {
    if visible && sceneActive { player.resume() } else { player.suspend() }
  }
  func body(content: Content) -> some View {
    content.modifier(JoltDepthModifier(channels: .init(player.pose), consumes: false))
      .opacity(player.pose.opacity)
      .transaction(value: player.pose) { $0.animation = nil }
      .onAppear {
        visible = true
        synchronize()
      }
      .onDisappear {
        visible = false
        synchronize()
      }
      .onChange(of: sceneActive) { _, _ in synchronize() }
      .modifier(JoltActivityProvider($sceneActive))
  }
}
/// Keeps a player alive without observing its frames.
@MainActor private final class AttentionOwner: ObservableObject {
  let player = JoltAttentionPlayer()
}
private struct AttentionTrigger<Trigger: Equatable>: ViewModifier {
  let attention: JoltAttention
  let trigger: Trigger
  let milliseconds: Double?
  let delay: Double
  @StateObject private var owner = AttentionOwner()
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  func body(content: Content) -> some View {
    content.modifier(AttentionModifier(player: owner.player))
      .onChange(of: trigger) { _, _ in
        try? owner.player.play(
          attention, milliseconds: milliseconds, delay: delay, reducedMotion: reduced)
      }
      .onChange(of: reduced) { _, reduced in if reduced { owner.player.cancel() } }
  }
}
private struct AttentionLoop: ViewModifier {
  let attention: JoltAttention
  let active: Bool
  let milliseconds: Double?
  @StateObject private var owner = AttentionOwner()
  @Environment(\.joltEffectiveReduceMotion) private var reduced
  private struct Request: Equatable {
    let attention: JoltAttention
    let active: Bool
    let milliseconds: Double?
    let reduced: Bool
  }
  func body(content: Content) -> some View {
    content.modifier(AttentionModifier(player: owner.player))
      .onChange(
        of: Request(
          attention: attention, active: active, milliseconds: milliseconds, reduced: reduced),
        initial: true
      ) { previous, next in
        guard next.active else { return owner.player.finish() }
        try? owner.player.play(
          next.attention, milliseconds: next.milliseconds, repetition: .loop,
          reducedMotion: next.reduced)
      }
  }
}

extension View {
  /// Plays an attention preset each time `trigger` changes; it does not play on first appearance.
  /// The preset composes over the view's own transform and opacity and returns to them.
  public func joltAttention<Trigger: Equatable>(
    _ attention: JoltAttention, trigger: Trigger, milliseconds: Double? = nil, delay: Double = 0
  ) -> some View {
    modifier(
      AttentionTrigger(
        attention: attention, trigger: trigger, milliseconds: milliseconds, delay: delay))
  }
  /// Repeats an attention preset while `active`, then lets the current pass end.
  public func joltAttention(
    _ attention: JoltAttention, while active: Bool, milliseconds: Double? = nil
  ) -> some View {
    modifier(AttentionLoop(attention: attention, active: active, milliseconds: milliseconds))
  }
  /// Presents a player that the application owns and controls.
  public func joltAttention(_ player: JoltAttentionPlayer) -> some View {
    modifier(AttentionModifier(player: player))
  }
}
