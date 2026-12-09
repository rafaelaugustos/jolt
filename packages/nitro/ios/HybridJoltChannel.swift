internal import UIKit
internal import NitroModules
internal import NitroUIRenderer

private final class Completion: NSObject, CAAnimationDelegate {
  var finish: (() -> Void)?
  func animationDidStop(_ animation: CAAnimation, finished: Bool) {
    if finished { finish?() }
  }
}

final class HybridJoltChannel: HybridJoltChannelSpec {
  private weak var target: UIView?
  private var keyPath = ""
  private var property = ""
  private let animationKey = "jolt.nitro."
  private var completion: Completion?
  private var startTime = 0.0
  private var firstValue = 0.0

  func attach(view: any HybridViewSpec, property: String) throws {
    let paths = ["x": "transform.translation.x", "y": "transform.translation.y",
                 "scaleX": "transform.scale.x", "scaleY": "transform.scale.y",
                 "rotate": "transform.rotation.z", "opacity": "opacity"]
    guard let path = paths[property] else { throw RuntimeError("Unsupported Jolt property: " + property) }
    try stop()
    self.property = property
    keyPath = path
    target = view.view
  }

  private func layerValue(_ value: Double) -> Double {
    property == "rotate" ? value * .pi / 180 : value
  }

  func read() throws -> Double {
    guard let layer = target?.layer else { throw RuntimeError("Jolt target was released.") }
    // Before the first commit the model already contains the destination.
    if completion != nil && layer.presentation() == nil { return firstValue }
    let shown = completion != nil ? (layer.presentation() ?? layer) : layer
    let raw = (shown.value(forKeyPath: keyPath) as? NSNumber)?.doubleValue ?? 0
    return property == "rotate" ? raw * 180 / .pi : raw
  }

  func write(value: Double) throws {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    target?.layer.setValue(layerValue(value), forKeyPath: keyPath)
    CATransaction.commit()
  }

  func play(times: [Double], values: [Double], durationMs: Double, loop: Bool,
            finished: any Callback<(), Void>) throws {
    guard let layer = target?.layer, let first = values.first, let last = values.last,
          times.count == values.count, times.count >= 2, durationMs > 0 else {
      throw RuntimeError("Invalid Jolt track or released target.")
    }
    try stop()
    let animation = CAKeyframeAnimation(keyPath: keyPath)
    animation.calculationMode = .linear
    animation.keyTimes = times.map { NSNumber(value: $0) }
    animation.values = values.map { NSNumber(value: layerValue($0)) }
    animation.duration = durationMs / 1000
    if loop { animation.repeatCount = .infinity }
    let delegate = Completion()
    delegate.finish = { [weak self, weak delegate] in
      guard let self, let delegate, self.completion === delegate else { return }
      self.completion = nil
      delegate.finish = nil
      try? finished.callSync(())
    }
    animation.delegate = delegate
    completion = delegate
    firstValue = first
    startTime = layer.convertTime(CACurrentMediaTime(), from: nil)
    animation.beginTime = startTime
    try write(value: last)
    layer.add(animation, forKey: animationKey + property)
  }

  func stop() throws {
    guard let previous = completion else { return }
    let held = try target.map { _ in try read() }
    previous.finish = nil
    completion = nil
    if let held { try write(value: held) }
    target?.layer.removeAnimation(forKey: animationKey + property)
  }

  func elapsedMs() throws -> Double {
    guard completion != nil, let layer = target?.layer else { return 0 }
    return max(0, layer.convertTime(CACurrentMediaTime(), from: nil) - startTime) * 1000
  }

  func reducedMotion() throws -> Bool { UIAccessibility.isReduceMotionEnabled }
}
