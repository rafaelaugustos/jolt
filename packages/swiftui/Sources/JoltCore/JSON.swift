import Foundation

/// A JSON value that keeps object keys in the order JavaScript enumerates them: array-index
/// keys ascending, then the others in insertion order. Motion documents compile in that order
/// on every platform, so a document read here packs the same program as in TypeScript.
public enum JoltJSON: Sendable, Equatable {
  case null
  case bool(Bool)
  case number(Double)
  case string(String)
  case array([JoltJSON])
  case object(JoltJSONObject)

  public init(parsing data: Data) throws {
    var parser = JSONParser(Array(data))
    self = try parser.document()
  }
  public init(parsing text: String) throws { try self.init(parsing: Data(text.utf8)) }

  public subscript(key: String) -> JoltJSON? {
    if case .object(let object) = self { return object[key] }
    return nil
  }
  public var number: Double? { if case .number(let value) = self { value } else { nil } }
  public var string: String? { if case .string(let value) = self { value } else { nil } }
  public var bool: Bool? { if case .bool(let value) = self { value } else { nil } }
  public var array: [JoltJSON]? { if case .array(let value) = self { value } else { nil } }
  public var object: JoltJSONObject? { if case .object(let value) = self { value } else { nil } }
}

public struct JoltJSONObject: Sendable, Equatable {
  public private(set) var keys: [String] = []
  private var storage: [String: JoltJSON] = [:]
  public init() {}
  public init(_ pairs: [(String, JoltJSON)]) { for (key, value) in pairs { self[key] = value } }
  public subscript(key: String) -> JoltJSON? {
    get { storage[key] }
    set {
      guard let newValue else {
        storage[key] = nil
        keys.removeAll { $0 == key }
        return
      }
      if storage.updateValue(newValue, forKey: key) == nil { insert(key) }
    }
  }
  public var entries: [(key: String, value: JoltJSON)] { keys.map { ($0, storage[$0]!) } }
  public var values: [JoltJSON] { keys.map { storage[$0]! } }
  public func has(_ key: String) -> Bool { storage[key] != nil }
  public var isEmpty: Bool { keys.isEmpty }

  private static func index(_ key: String) -> UInt32? {
    guard let value = UInt32(key), value < UInt32.max, String(value) == key else { return nil }
    return value
  }
  private mutating func insert(_ key: String) {
    guard let index = Self.index(key) else { return keys.append(key) }
    let at =
      keys.firstIndex { other in
        guard let existing = Self.index(other) else { return true }
        return existing > index
      } ?? keys.endIndex
    keys.insert(key, at: at)
  }
}

extension JoltJSON: ExpressibleByNilLiteral, ExpressibleByBooleanLiteral,
  ExpressibleByIntegerLiteral, ExpressibleByFloatLiteral, ExpressibleByStringLiteral,
  ExpressibleByArrayLiteral, ExpressibleByDictionaryLiteral
{
  public init(nilLiteral: ()) { self = .null }
  public init(booleanLiteral value: Bool) { self = .bool(value) }
  public init(integerLiteral value: Int) { self = .number(Double(value)) }
  public init(floatLiteral value: Double) { self = .number(value) }
  public init(stringLiteral value: String) { self = .string(value) }
  public init(arrayLiteral elements: JoltJSON...) { self = .array(elements) }
  public init(dictionaryLiteral elements: (String, JoltJSON)...) {
    self = .object(JoltJSONObject(elements))
  }
}

extension JoltJSON {
  /// JSON text with object keys in their stored order. `pretty` indents by two spaces and
  /// keeps lists of plain values on one line.
  public func text(pretty: Bool = false) -> String {
    var output = ""
    write(to: &output, pretty: pretty, depth: 0)
    return output
  }

  private func write(to output: inout String, pretty: Bool, depth: Int) {
    func line(_ depth: Int) {
      if pretty { output += "\n" + String(repeating: "  ", count: depth) }
    }
    switch self {
    case .null: output += "null"
    case .bool(let value): output += value ? "true" : "false"
    case .number(let value):
      if !value.isFinite {
        output += "null"
      } else if value == value.rounded(), abs(value) < 1e15 {
        output += String(Int64(value))
      } else {
        output += String(value)
      }
    case .string(let value): Self.quote(value, to: &output)
    case .array(let items):
      let plain = items.allSatisfy { $0.array == nil && $0.object == nil }
      output += "["
      for (index, item) in items.enumerated() {
        if index > 0 { output += pretty && plain ? ", " : "," }
        if !plain { line(depth + 1) }
        item.write(to: &output, pretty: pretty, depth: depth + 1)
      }
      if !plain, !items.isEmpty { line(depth) }
      output += "]"
    case .object(let object):
      output += "{"
      for (index, entry) in object.entries.enumerated() {
        if index > 0 { output += "," }
        line(depth + 1)
        Self.quote(entry.key, to: &output)
        output += pretty ? ": " : ":"
        entry.value.write(to: &output, pretty: pretty, depth: depth + 1)
      }
      if !object.isEmpty { line(depth) }
      output += "}"
    }
  }

  private static func quote(_ text: String, to output: inout String) {
    output += "\""
    for scalar in text.unicodeScalars {
      switch scalar {
      case "\"": output += "\\\""
      case "\\": output += "\\\\"
      case "\n": output += "\\n"
      case "\r": output += "\\r"
      case "\t": output += "\\t"
      case _ where scalar.value < 0x20:
        output += "\\u" + String(repeating: "0", count: 4 - String(scalar.value, radix: 16).count)
          + String(scalar.value, radix: 16)
      default: output.unicodeScalars.append(scalar)
      }
    }
    output += "\""
  }
}

public struct JoltJSONError: Error, Equatable, CustomStringConvertible {
  public let offset: Int
  public var description: String { "Invalid JSON at byte \(offset)." }
}

private struct JSONParser {
  let bytes: [UInt8]
  var at = 0
  init(_ bytes: [UInt8]) { self.bytes = bytes }

  mutating func document() throws -> JoltJSON {
    let value = try parse(depth: 0)
    skip()
    guard at == bytes.count else { throw JoltJSONError(offset: at) }
    return value
  }
  mutating func skip() {
    while at < bytes.count, [0x20, 0x0A, 0x0D, 0x09].contains(bytes[at]) { at += 1 }
  }
  mutating func expect(_ text: String) throws {
    for byte in text.utf8 {
      guard at < bytes.count, bytes[at] == byte else { throw JoltJSONError(offset: at) }
      at += 1
    }
  }
  mutating func parse(depth: Int) throws -> JoltJSON {
    skip()
    guard at < bytes.count, depth < 512 else { throw JoltJSONError(offset: at) }
    switch bytes[at] {
    case UInt8(ascii: "{"):
      at += 1
      var object = JoltJSONObject()
      skip()
      if at < bytes.count, bytes[at] == UInt8(ascii: "}") {
        at += 1
        return .object(object)
      }
      while true {
        skip()
        guard at < bytes.count, bytes[at] == UInt8(ascii: "\"") else {
          throw JoltJSONError(offset: at)
        }
        let key = try string()
        skip()
        try expect(":")
        object[key] = try parse(depth: depth + 1)
        skip()
        guard at < bytes.count else { throw JoltJSONError(offset: at) }
        if bytes[at] == UInt8(ascii: ",") {
          at += 1
          continue
        }
        try expect("}")
        return .object(object)
      }
    case UInt8(ascii: "["):
      at += 1
      var items: [JoltJSON] = []
      skip()
      if at < bytes.count, bytes[at] == UInt8(ascii: "]") {
        at += 1
        return .array(items)
      }
      while true {
        items.append(try parse(depth: depth + 1))
        skip()
        guard at < bytes.count else { throw JoltJSONError(offset: at) }
        if bytes[at] == UInt8(ascii: ",") {
          at += 1
          continue
        }
        try expect("]")
        return .array(items)
      }
    case UInt8(ascii: "\""): return .string(try string())
    case UInt8(ascii: "t"):
      try expect("true")
      return .bool(true)
    case UInt8(ascii: "f"):
      try expect("false")
      return .bool(false)
    case UInt8(ascii: "n"):
      try expect("null")
      return .null
    default: return .number(try number())
    }
  }
  mutating func number() throws -> Double {
    let start = at
    if at < bytes.count, bytes[at] == UInt8(ascii: "-") { at += 1 }
    func digits(_ parser: inout JSONParser) -> Int {
      let from = parser.at
      while parser.at < parser.bytes.count, (0x30...0x39).contains(parser.bytes[parser.at]) {
        parser.at += 1
      }
      return parser.at - from
    }
    let whole = at
    guard digits(&self) > 0, !(bytes[whole] == 0x30 && at - whole > 1) else {
      throw JoltJSONError(offset: start)
    }
    if at < bytes.count, bytes[at] == UInt8(ascii: ".") {
      at += 1
      guard digits(&self) > 0 else { throw JoltJSONError(offset: at) }
    }
    if at < bytes.count, bytes[at] == UInt8(ascii: "e") || bytes[at] == UInt8(ascii: "E") {
      at += 1
      if at < bytes.count, bytes[at] == UInt8(ascii: "+") || bytes[at] == UInt8(ascii: "-") {
        at += 1
      }
      guard digits(&self) > 0 else { throw JoltJSONError(offset: at) }
    }
    guard let text = String(bytes: bytes[start..<at], encoding: .ascii), let value = Double(text)
    else { throw JoltJSONError(offset: start) }
    return value
  }
  mutating func hex() throws -> UInt32 {
    guard at + 4 <= bytes.count,
      let text = String(bytes: bytes[at..<at + 4], encoding: .ascii),
      text.allSatisfy(\.isHexDigit), let value = UInt32(text, radix: 16)
    else { throw JoltJSONError(offset: at) }
    at += 4
    return value
  }
  mutating func string() throws -> String {
    at += 1
    var scalars = String.UnicodeScalarView()
    var run: [UInt8] = []
    func flush(_ run: inout [UInt8], _ scalars: inout String.UnicodeScalarView) throws {
      guard !run.isEmpty else { return }
      guard let text = String(bytes: run, encoding: .utf8) else { throw JoltJSONError(offset: 0) }
      scalars.append(contentsOf: text.unicodeScalars)
      run.removeAll()
    }
    while true {
      guard at < bytes.count else { throw JoltJSONError(offset: at) }
      let byte = bytes[at]
      if byte == UInt8(ascii: "\"") {
        at += 1
        try flush(&run, &scalars)
        return String(scalars)
      }
      guard byte >= 0x20 else { throw JoltJSONError(offset: at) }
      if byte != UInt8(ascii: "\\") {
        run.append(byte)
        at += 1
        continue
      }
      try flush(&run, &scalars)
      at += 1
      guard at < bytes.count else { throw JoltJSONError(offset: at) }
      let escape = bytes[at]
      at += 1
      switch escape {
      case UInt8(ascii: "\""): scalars.append("\"")
      case UInt8(ascii: "\\"): scalars.append("\\")
      case UInt8(ascii: "/"): scalars.append("/")
      case UInt8(ascii: "b"): scalars.append("\u{08}")
      case UInt8(ascii: "f"): scalars.append("\u{0C}")
      case UInt8(ascii: "n"): scalars.append("\n")
      case UInt8(ascii: "r"): scalars.append("\r")
      case UInt8(ascii: "t"): scalars.append("\t")
      case UInt8(ascii: "u"):
        var code = try hex()
        if (0xD800...0xDBFF).contains(code), at + 6 <= bytes.count,
          bytes[at] == UInt8(ascii: "\\"), bytes[at + 1] == UInt8(ascii: "u")
        {
          let mark = at
          at += 2
          let low = try hex()
          if (0xDC00...0xDFFF).contains(low) {
            code = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00)
          } else { at = mark }
        }
        scalars.append(Unicode.Scalar(code) ?? "\u{FFFD}")
      default: throw JoltJSONError(offset: at - 1)
      }
    }
  }
}
