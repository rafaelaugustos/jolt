import AVFoundation
import JoltSwiftUI
import SwiftUI

@MainActor private var accent: Color { LabFrame<EmptyView>.accent }

/// Play, reverse and scrub over any clock-free scene.
struct Playhead<Content: View>: View {
  let id: String
  let duration: Double
  @ViewBuilder let content: (Double) -> Content
  @State private var time = 0.0
  @State private var play: (start: Date, from: Double, direction: Double)?
  private func position(_ date: Date) -> Double {
    guard let play else { return time }
    let moved = play.from + date.timeIntervalSince(play.start) * 1000 * play.direction
    return min(duration, max(0, moved))
  }
  var body: some View {
    TimelineView(.animation(paused: play == nil)) { context in
      let now = position(context.date)
      VStack(alignment: .leading, spacing: 10) {
        content(now)
        Text(verbatim: "\(Int(now.rounded())) of \(Int(duration.rounded())) ms")
          .font(.callout.monospacedDigit()).accessibilityIdentifier(id + "-status")
        Slider(
          value: Binding(
            get: { now },
            set: {
              play = nil
              time = $0
            }), in: 0...max(1, duration)
        ).tint(accent).accessibilityIdentifier(id + "-slider")
      }
      .onChange(of: now) { _, value in
        guard let play, value == (play.direction > 0 ? duration : 0) else { return }
        time = value
        self.play = nil
      }
    }
    HStack {
      Button("Play") { play = (Date(), 0, 1) }.accessibilityIdentifier(id + "-play")
      Button("Reverse") { play = (Date(), duration, -1) }.accessibilityIdentifier(id + "-reverse")
    }.buttonStyle(.bordered)
  }
}

/// Nodes at their resting boxes, each drawn with its sampled values.
private struct Stage<Content: View>: View {
  let size: CGSize
  @ViewBuilder let content: Content
  var body: some View {
    ZStack(alignment: .topLeading) {
      RoundedRectangle(cornerRadius: 18).fill(.white.opacity(0.06))
      content
    }
    .frame(width: size.width, height: size.height, alignment: .topLeading)
    .clipShape(RoundedRectangle(cornerRadius: 18))
    .accessibilityElement(children: .contain).accessibilityIdentifier("stage-area")
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
extension View {
  fileprivate func placed(_ id: String, _ boxes: [String: JoltStageBox], _ frame: JoltSceneFrame)
    -> some View
  {
    let box = boxes[id]!
    return self.frame(width: box.width, height: box.height).joltFrame(frame[id])
      .offset(x: box.x, y: box.y)
  }
}
private func document(_ steps: String) -> JoltMotionDocument {
  try! JoltMotionDocument(json: #"{"version":1,"sequences":{"main":{"steps":[\#(steps)]}}}"#)
}
private func box(_ x: Double, _ y: Double, _ width: Double, _ height: Double, z: Double? = nil)
  -> JoltStageBox
{
  .init(x: x, y: y, width: width, height: height, z: z)
}

struct StageLab: View {
  enum Mode: String, CaseIterable, Identifiable {
    case secondary, constraints, camera, audio
    var id: String { rawValue }
    var headline: String {
      switch self {
      case .secondary: "Parts that follow, late and loose."
      case .constraints: "Rules that hold while you drag."
      case .camera: "One camera, any aspect."
      case .audio: "Sound drives the values."
      }
    }
  }
  @State private var mode =
    Mode.allCases.first { ProcessInfo.processInfo.arguments.contains("--stage=" + $0.rawValue) }
    ?? .secondary
  var body: some View {
    LabFrame(title: "DIRECTED SCENES", headline: mode.headline) {
      Picker("Mode", selection: $mode) {
        ForEach(Mode.allCases) { Text($0.rawValue.capitalized).tag($0) }
      }.pickerStyle(.segmented).accessibilityIdentifier("stage-mode")
      switch mode {
      case .secondary: SecondaryStage()
      case .constraints: ConstraintStage()
      case .camera: CameraStage()
      case .audio: AudioStage()
      }
    }
  }
}

private struct SecondaryStage: View {
  static let boxes: [String: JoltStageBox] = [
    "lead": box(20, 90, 44, 44), "tail-0": box(31, 101, 22, 22), "tail-1": box(31, 101, 22, 22),
    "tail-2": box(31, 101, 22, 22), "late": box(12, 82, 60, 60), "tag": box(20, 140, 44, 18),
    "windup": box(20, 196, 34, 22), "badge": box(272, 12, 56, 22),
  ]
  static let scene = try! JoltScene(
    document(
      """
      {"target":"lead","motion":{"keyframes":{"x":[0,0]},"transition":{"duration":350,"ease":"linear"}}},
      {"target":"lead","motion":{"keyframes":{"x":[0,250],"y":[0,-56]},"transition":{"duration":850,"ease":"easeInOut"}}},
      {"target":"lead","motion":{"keyframes":{"x":[250,70],"y":[-56,64]},"transition":{"duration":1000,"ease":"easeInOut"}}}
      """)
  ).staged(
    .init(secondary: [
      .follow(node: "tail-0", target: "lead", stiffness: 140, damping: 14),
      .follow(node: "tail-1", target: "tail-0", stiffness: 140, damping: 14),
      .follow(node: "tail-2", target: "tail-1", stiffness: 140, damping: 14),
      .follow(node: "late", target: "lead", delay: 260),
      .follow(node: "tag", target: "lead"),
      .sway(node: "tag", target: "lead", amount: 0.07, limit: 32),
      .follow(node: "windup", target: "lead", properties: ["x"], anticipate: 0.6, lead: 170),
      .breathe(node: "badge", property: "scale", amount: 0.09, period: 1400),
    ]))
  var body: some View {
    Playhead(id: "stage", duration: Self.scene.duration) { time in
      let frame = Self.scene.sample(at: time)
      Stage(size: .init(width: 340, height: 230)) {
        Circle().stroke(.white.opacity(0.35), lineWidth: 2).placed("late", Self.boxes, frame)
        ForEach((0..<3).reversed(), id: \.self) { index in
          Circle().fill([Color.cyan, .orange, .pink][index])
            .placed("tail-\(index)", Self.boxes, frame)
        }
        Circle().fill(accent).placed("lead", Self.boxes, frame)
        Capsule().fill(.white).overlay(Text("sway").font(.caption2.bold()).foregroundStyle(.black))
          .placed("tag", Self.boxes, frame)
        RoundedRectangle(cornerRadius: 6).fill(.purple).placed("windup", Self.boxes, frame)
        Capsule().fill(.mint).overlay(Text("idle").font(.caption2.bold()).foregroundStyle(.black))
          .placed("badge", Self.boxes, frame)
      }
      let lead = frame["lead"]?.pose.x ?? 0
      let tail = frame["tail-2"]?.pose.x ?? 0
      Text(verbatim: "lead \(Int(lead.rounded())) · tail \(Int(tail.rounded())) · windup \(Int((frame["windup"]?.pose.x ?? 0).rounded()))")
        .font(.caption.monospacedDigit()).accessibilityIdentifier("stage-values")
    }
  }
}

private struct ConstraintStage: View {
  @State private var narrow = false
  @State private var held = CGSize.zero
  @State private var drag = CGSize.zero
  private var width: Double { narrow ? 232 : 340 }
  private var boxes: [String: JoltStageBox] {
    [
      "pointer": box(40, 60, 36, 36), "label": box(90, 62, 118, 30),
      "wall": box(150, 40, 50, 96), "arrow": box(20, 150, 34, 14), "a": box(0, 0, 64, 26),
      "b": box(0, 0, 88, 26), "c": box(0, 0, 56, 26), "d": box(0, 0, 76, 26),
    ]
  }
  private var staged: JoltStagedScene {
    try! JoltStagedScene(
      staging: .init(
        viewport: .init(width: width, height: 250), nodes: boxes,
        constraints: [
          .inside(node: "pointer", padding: 6),
          .distance(node: "label", target: "pointer", min: 64, max: 96),
          .avoid(node: "label", others: ["wall", "pointer"], gap: 6),
          .inside(node: "label", padding: 6), .lookAt(node: "arrow", target: "pointer"),
          .flow(
            nodes: ["a", "b", "c", "d"],
            bounds: .init(x: 10, y: 184, width: width - 20, height: 60), gap: 8),
        ]))
  }
  var body: some View {
    let boxes = boxes
    let frame = staged.resolve([
      "pointer": ["x": held.width + drag.width, "y": held.height + drag.height]
    ])
    Stage(size: .init(width: width, height: 250)) {
      RoundedRectangle(cornerRadius: 8).fill(.white.opacity(0.18)).placed("wall", boxes, frame)
      Image(systemName: "arrowtriangle.right.fill").resizable().foregroundStyle(.orange)
        .placed("arrow", boxes, frame)
      Capsule().fill(.white)
        .overlay(Text("stays visible").font(.caption.bold()).foregroundStyle(.black))
        .accessibilityElement().accessibilityLabel("Label").accessibilityIdentifier("stage-label")
        .placed("label", boxes, frame)
      Circle().fill(accent)
        .accessibilityElement().accessibilityLabel("Pointer")
        .accessibilityIdentifier("stage-pointer").placed("pointer", boxes, frame)
      ForEach(Array(["a", "b", "c", "d"].enumerated()), id: \.offset) { index, id in
        Capsule().fill([Color.cyan, .orange, .pink, .mint][index]).placed(id, boxes, frame)
      }
    }
    .contentShape(Rectangle())
    .gesture(
      DragGesture(minimumDistance: 0).onChanged { drag = $0.translation }.onEnded { _ in
        let pointer = frame["pointer"]!.pose
        held = .init(width: pointer.x, height: pointer.y)
        drag = .zero
      }
    )
    let pointer = frame["pointer"]!.pose
    let label = frame["label"]!.pose
    let gap = hypot(
      boxes["label"]!.x + 59 + label.x - (boxes["pointer"]!.x + 18 + pointer.x),
      boxes["label"]!.y + 15 + label.y - (boxes["pointer"]!.y + 18 + pointer.y))
    let rows = Set(["a", "b", "c", "d"].map { Int(frame[$0]!.pose.y.rounded()) }).count
    Text(
      verbatim:
        "label \(Int((boxes["label"]!.x + label.x).rounded())) · gap \(Int(gap.rounded())) · arrow \(Int(frame["arrow"]!.pose.rotate.rounded()))° · rows \(rows)"
    ).font(.callout.monospacedDigit()).accessibilityIdentifier("stage-values")
    Button(narrow ? "Wide" : "Narrow") { narrow.toggle() }.buttonStyle(.bordered)
      .accessibilityIdentifier("stage-narrow")
  }
}

private struct CameraStage: View {
  enum Shot: String, CaseIterable, Identifiable {
    case follow, frame, orbit
    var id: String { rawValue }
  }
  static let boxes: [String: JoltStageBox] = [
    "hero": box(60, 140, 40, 40), "friend": box(240, 140, 40, 40),
    "hill": box(40, 70, 260, 110, z: 320), "sun": box(250, 16, 46, 46, z: 900),
    "near": box(130, 186, 90, 50, z: -90),
  ]
  static let base = try! JoltScene(
    document(
      """
      {"target":"hero","motion":{"keyframes":{"x":[0,150,-20]},"transition":{"duration":2600,"ease":"easeInOut"}}},
      {"target":"friend","at":0,"motion":{"keyframes":{"x":[0,60,0],"y":[0,-34,0]},"transition":{"duration":2600,"ease":"easeInOut"}}},
      {"target":"rig","at":0,"motion":{"keyframes":{"rotateY":[0,26,-18,0],"rotateX":[0,150,40,0]},"transition":{"duration":2600,"ease":"easeInOut"}}}
      """))
  @State private var shot = Shot.follow
  @State private var tall = false
  private var size: CGSize { .init(width: tall ? 200 : 340, height: 230) }
  private var staged: JoltStagedScene {
    let camera: JoltStageCamera =
      switch shot {
      case .follow:
        .init(
          follow: .init(node: "hero", stiffness: 30, damping: 9), perspective: 700,
          focus: .init(node: "hero", aperture: 1.2))
      case .frame: .init(frame: .init(nodes: ["hero", "friend"], padding: 40, max: 1.8), perspective: 700)
      case .orbit:
        .init(
          node: "rig", dolly: .node("rig", property: "rotateX"), perspective: 700, pivot: 200,
          focus: .init(depth: 0, aperture: 1.6))
      }
    return try! Self.base.staged(
      .init(
        viewport: .init(width: size.width, height: size.height), nodes: Self.boxes, camera: camera))
  }
  var body: some View {
    let staged = staged
    Picker("Shot", selection: $shot) {
      ForEach(Shot.allCases) { Text($0.rawValue.capitalized).tag($0) }
    }.pickerStyle(.segmented).accessibilityIdentifier("stage-shot")
    Playhead(id: "stage", duration: staged.duration) { time in
      let frame = staged.sample(at: time)
      Stage(size: size) {
        Circle().fill(.yellow).placed("sun", Self.boxes, frame)
        RoundedRectangle(cornerRadius: 50).fill(.green.opacity(0.7)).placed("hill", Self.boxes, frame)
        Circle().fill(accent).placed("hero", Self.boxes, frame)
        RoundedRectangle(cornerRadius: 8).fill(.pink).placed("friend", Self.boxes, frame)
        RoundedRectangle(cornerRadius: 14).fill(.indigo).placed("near", Self.boxes, frame)
      }
      let camera = frame.camera!
      Text(
        verbatim:
          "zoom \(String(format: "%.2f", camera.zoom)) · x \(Int(camera.x.rounded())) · orbit \(Int(camera.orbit.rounded()))° · blur \(String(format: "%.1f", frame["sun"]?.numbers["blur"] ?? 0))"
      ).font(.caption.monospacedDigit()).accessibilityIdentifier("stage-values")
    }.id(shot.rawValue + String(tall))
    Button(tall ? "Wide" : "Tall") { tall.toggle() }.buttonStyle(.bordered)
      .accessibilityIdentifier("stage-aspect")
  }
}

private struct AudioStage: View {
  struct Track {
    let url: URL
    let scene: JoltStagedScene
    let words: [JoltAudioMark]
    let beats: Int
  }
  static let words: [(String, Double, Double)] = [
    ("Jolt", 300, 380), ("moves", 800, 600), ("with", 2150, 200), ("sound", 2400, 560),
  ]
  static let phonemes: [(String, Double, Double)] = [
    ("JH", 300, 90), ("OW", 390, 200), ("L", 590, 90), ("M", 800, 100), ("UW", 900, 350),
    ("Z", 1250, 150), ("W", 2150, 70), ("IH", 2220, 130), ("S", 2400, 90), ("AW", 2490, 320),
    ("N", 2810, 150),
  ]
  static let open: [String: Double] = [
    "JH": 0.35, "OW": 1, "L": 0.45, "M": 0.06, "UW": 0.7, "Z": 0.25, "W": 0.3, "IH": 0.55,
    "S": 0.2, "AW": 1, "N": 0.3,
  ]
  static let track: Track = {
    let rate = 8000.0
    var samples = [Float](repeating: 0, count: Int(rate * 3.2))
    for index in samples.indices {
      let time = Double(index) / rate
      let beat = time.truncatingRemainder(dividingBy: 0.4)
      var value = 0.9 * sin(2 * .pi * 90 * beat) * exp(-beat / 0.05)
      for (name, start, length) in phonemes where time * 1000 >= start && time * 1000 < start + length {
        value += 0.3 * open[name]! * sin(2 * .pi * 260 * time)
      }
      samples[index] = Float(max(-1, min(1, value)))
    }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("jolt-stage-lab.wav")
    let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1)!
    let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count))!
    buffer.frameLength = buffer.frameCapacity
    samples.withUnsafeBufferPointer { buffer.floatChannelData![0].update(from: $0.baseAddress!, count: samples.count) }
    try? FileManager.default.removeItem(at: url)
    try! AVAudioFile(forWriting: url, settings: format.settings).write(from: buffer)
    let envelope = try! JoltAudioEnvelope(contentsOf: url, interval: 20)
    let beats = envelope.beats(sensitivity: 2.5, gap: 300)
    let spoken = words.map { JoltAudioMark(time: $1, type: "word", value: .text($0), duration: $2) }
    let marks =
      beats + spoken + JoltAudioMark.pauses(between: spoken, minimum: 300)
      + phonemes.map { JoltAudioMark(time: $1, type: "phoneme", value: .text($0), duration: $2) }
    let scene = try! JoltStagedScene(
      staging: .init(
        audio: .init(
          envelope: envelope, marks: marks,
          drive: [
            .init(node: "ring", property: "scale", source: "beat", shape: .pulse, amount: 0.3),
            .init(node: "level", property: "scaleY", source: "envelope", amount: 5, mode: .set, smooth: 60),
            .init(node: "mouth", property: "scaleY", source: "phoneme", mode: .set, values: open, blend: 50, rest: 0.06),
            .init(node: "caption", property: "opacity", source: "word", mode: .set),
            .init(node: "caption", property: "y", source: "word", amount: -8, attack: 90, release: 160),
            .init(node: "rest", property: "opacity", source: "pause", mode: .set, attack: 120),
          ])))
    return .init(url: url, scene: scene, words: spoken, beats: beats.count)
  }()
  @State private var player: AVAudioPlayer?
  @State private var time = 0.0
  private func word(_ time: Double) -> String {
    Self.track.words.last { $0.time <= time && time < $0.time + ($0.duration ?? 0) }.flatMap {
      if case .text(let text) = $0.value { text } else { nil }
    } ?? "·"
  }
  var body: some View {
    let track = Self.track
    TimelineView(.animation(paused: player == nil)) { _ in
      let now = player.map { $0.isPlaying ? $0.currentTime * 1000 : track.scene.duration } ?? time
      let frame = track.scene.sample(at: now)
      VStack(alignment: .leading, spacing: 10) {
        ZStack {
          RoundedRectangle(cornerRadius: 18).fill(.white.opacity(0.06))
          Group {
            Circle().stroke(accent, lineWidth: 5).frame(width: 124, height: 124)
              .joltFrame(frame["ring"])
            Circle().fill(Color(red: 1, green: 0.85, blue: 0.4)).frame(width: 96, height: 96)
            HStack(spacing: 26) {
              Circle().fill(.black).frame(width: 11, height: 11)
              Circle().fill(.black).frame(width: 11, height: 11)
            }.offset(y: -14)
            Capsule().fill(.black).frame(width: 40, height: 30).joltFrame(frame["mouth"])
              .offset(y: 20)
          }.offset(y: -14)
          Text(word(now)).font(.title3.bold()).joltFrame(frame["caption"]).offset(y: 96)
          Text("pause").font(.callout.bold()).foregroundStyle(.secondary)
            .joltFrame(frame["rest"]).offset(y: 92)
          Rectangle().fill(.cyan).frame(width: 14, height: 30).joltFrame(frame["level"])
            .offset(x: -146)
        }
        .frame(height: 230).clipShape(RoundedRectangle(cornerRadius: 18))
        Text(
          verbatim:
            "\(Int(now.rounded())) of \(Int(track.scene.duration)) ms · word \(word(now)) · \(track.beats) beats"
        ).font(.callout.monospacedDigit()).accessibilityIdentifier("stage-status")
        Slider(
          value: Binding(
            get: { now },
            set: {
              player?.stop()
              player = nil
              time = $0
            }), in: 0...track.scene.duration
        ).tint(accent).accessibilityIdentifier("stage-slider")
      }
      .onChange(of: now) { _, value in
        guard player != nil, value >= track.scene.duration else { return }
        time = value
        player = nil
      }
    }
    Button("Play") {
      let next = try! AVAudioPlayer(contentsOf: track.url)
      if ProcessInfo.processInfo.arguments.contains("--muted") { next.volume = 0 }
      next.play()
      player = next
    }.buttonStyle(.bordered).accessibilityIdentifier("stage-play")
  }
}

struct RecordLab: View {
  @State private var offset = CGSize.zero
  @State private var pressed = false
  @State private var recorder: JoltRecorder?
  @State private var take: (document: JoltMotionDocument, scene: JoltScene, summary: String)?
  @State private var problem: String?
  private func finish() {
    guard let recorder else { return }
    self.recorder = nil
    let document: JoltMotionDocument
    let scene: JoltScene
    do {
      document = try recorder.finish()
      scene = try JoltScene(document)
    } catch {
      problem = "\(error) (\(recorder.samples) samples)"
      return
    }
    let keyframes = document.json["motions"]?["card"]?["keyframes"]?["x"]?.array?.count ?? 0
    let reach = stride(from: 0.0, through: scene.duration, by: 8).map {
      abs(scene.sample(at: $0)["card"]?.pose.x ?? 0)
    }.max() ?? 0
    take = (
      document, scene,
      "\(recorder.samples) samples → \(keyframes) keyframes · \(Int(scene.duration.rounded())) ms · reach \(Int(reach.rounded()))"
    )
  }
  private var status: String {
    if let take { return take.summary }
    if let problem { return problem }
    return recorder == nil ? "Nothing recorded" : "Recording…"
  }
  private func preview(_ document: JoltMotionDocument) -> String {
    let lines = document.json.text(pretty: true).split(separator: "\n")
    return lines.prefix(7).joined(separator: "\n")
  }
  private var card: some View {
    let x = Double(offset.width)
    let y = Double(offset.height)
    let scale: Double = pressed ? 1.18 : 1
    let turn: Double = x / 5
    let fade: Double = pressed ? 0.82 : 1
    let fill: Color = recorder == nil ? accent : .red
    let label: String = recorder == nil ? "Drag" : "REC"
    return RoundedRectangle(cornerRadius: 22).fill(fill)
      .frame(width: 92, height: 92)
      .overlay { Text(verbatim: label) }
      .font(.headline).foregroundStyle(Color.black)
      .scaleEffect(CGFloat(scale)).rotationEffect(Angle(degrees: turn)).opacity(fade)
      .offset(offset)
      .joltRecord("card", in: recorder, x: x, y: y, scale: scale, rotate: turn, opacity: fade)
  }
  private var drag: some Gesture {
    DragGesture(minimumDistance: 0)
      .onChanged {
        offset = $0.translation
        pressed = true
      }
      .onEnded { _ in
        try? recorder?.cue("release")
        withAnimation(.spring(response: 0.55, dampingFraction: 0.5)) {
          offset = .zero
          pressed = false
        }
      }
  }
  var body: some View {
    LabFrame(title: "RECORDING", headline: "Perform once, keep it.") {
      ZStack {
        RoundedRectangle(cornerRadius: 18).fill(.white.opacity(0.06))
        card.gesture(drag)
          .accessibilityElement().accessibilityLabel("Card").accessibilityIdentifier("record-card")
      }.frame(height: 190)
      HStack {
        Button("Record") {
          take = nil
          problem = nil
          recorder = try? JoltRecorder()
        }.disabled(recorder != nil).accessibilityIdentifier("record-start")
        Button("Stop") { finish() }.disabled(recorder == nil)
          .accessibilityIdentifier("record-stop")
      }.buttonStyle(.bordered)
      Text(status)
        .font(.footnote.monospacedDigit()).fixedSize(horizontal: false, vertical: true)
        .accessibilityIdentifier("record-status")
      if let take {
        LabSection(title: "The same motion, sampled from the document") {
          Playhead(id: "replay", duration: take.scene.duration) { time in
            ZStack {
              RoundedRectangle(cornerRadius: 18).fill(.white.opacity(0.06))
              RoundedRectangle(cornerRadius: 16).fill(.cyan).frame(width: 60, height: 60)
                .joltFrame(take.scene.sample(at: time)["card"])
                .scaleEffect(0.62)
            }.frame(height: 130).clipShape(RoundedRectangle(cornerRadius: 18))
          }
        }
        Text(preview(take.document))
          .font(.system(size: 9, design: .monospaced)).foregroundStyle(.secondary).lineLimit(7)
          .accessibilityIdentifier("record-json")
      }
    }
  }
}
