import AVFoundation
import JoltCore
import SwiftUI

private typealias RecordPair = AnimatablePair<Double, Double>

/// SwiftUI asks an effect for its transform on every frame it draws, with the animated
/// values, which a modifier that returns its content untouched is never asked for.
private struct RecordEffect: GeometryEffect {
  let id: String
  let recorder: JoltRecorder?
  var animatableData: AnimatablePair<RecordPair, AnimatablePair<RecordPair, Double>>

  func effectValue(size: CGSize) -> ProjectionTransform {
    let place = animatableData.first
    let rest = animatableData.second
    try? recorder?.capture([
      id: [
        "x": place.first, "y": place.second, "scale": rest.first.first,
        "rotate": rest.first.second, "opacity": rest.second,
      ]
    ])
    return ProjectionTransform()
  }
}

extension View {
  /// Captures the values this view is drawn with while `recorder` is set, including every
  /// frame of a SwiftUI animation and a gesture in progress. Pass the same values you give to
  /// `offset`, `scaleEffect`, `rotationEffect` and `opacity`; `rotate` is in degrees.
  ///
  /// The view is left alone. For values SwiftUI does not animate, call `capture` yourself.
  public func joltRecord(
    _ id: String, in recorder: JoltRecorder?, x: Double = 0, y: Double = 0, scale: Double = 1,
    rotate: Double = 0, opacity: Double = 1
  ) -> some View {
    modifier(
      RecordEffect(
        id: id, recorder: recorder,
        animatableData: .init(.init(x, y), .init(.init(scale, rotate), opacity))))
  }
}

extension JoltAudioEnvelope {
  /// Loudness over time of an audio file, with its channels mixed down. Reads the whole file,
  /// so call it off the main actor for long recordings. A file without samples gives no values.
  public init(contentsOf url: URL, interval: Double = 1000 / 60) throws {
    let file = try AVAudioFile(forReading: url)
    let format = file.processingFormat
    var samples: [Float] = []
    if file.length > 0,
      let buffer = AVAudioPCMBuffer(
        pcmFormat: format, frameCapacity: AVAudioFrameCount(file.length))
    {
      try file.read(into: buffer)
      let frames = Int(buffer.frameLength)
      let count = Int(format.channelCount)
      if let channels = buffer.floatChannelData {
        samples = .init(repeating: 0, count: frames)
        for channel in 0..<count {
          let data = UnsafeBufferPointer(start: channels[channel], count: frames)
          for index in 0..<frames { samples[index] += data[index] / Float(count) }
        }
      }
    }
    try self.init(samples: samples, sampleRate: format.sampleRate, interval: interval)
  }
}
