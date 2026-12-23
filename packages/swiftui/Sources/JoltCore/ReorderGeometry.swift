import Foundation

/// Realized rows, or items of a horizontal list, measured once per stable layout along the list's
/// axis from its logical start. Hit thresholds use the dragged row's center.
public struct JoltReorderGeometry: Sendable {
  public let heights: [Double]
  public let starts: [Double]
  public let extent: Double
  public init(heights: [Double], spacing: Double) throws {
    guard heights.count <= 1000, heights.allSatisfy({ $0.isFinite && $0 >= 24 && $0 <= 10000 }),
      spacing.isFinite, spacing >= 0, spacing <= 100
    else { throw JoltError.invalidMotion }
    self.heights = heights
    var starts: [Double] = []
    var next = 0.0
    for height in heights {
      starts.append(next)
      next += height + spacing
    }
    self.starts = starts
    extent = max(0, next - (heights.isEmpty ? 0 : spacing))
  }
  public func destination(from: Int, center: Double) -> Int? {
    guard heights.indices.contains(from), center.isFinite else { return nil }
    return heights.indices.filter { $0 != from && center > starts[$0] + heights[$0] / 2 }.count
  }
  public func index(at offset: Double) -> Int? {
    guard !heights.isEmpty, offset.isFinite else { return nil }
    return starts.indices.last { offset >= starts[$0] } ?? 0
  }
}

/// Uniform cells in logical order: columns count from the leading edge, rows from the top.
public struct JoltReorderGridGeometry: Equatable, Sendable {
  public let count: Int, columns: Int
  public let cellWidth: Double, cellHeight: Double, spacing: Double
  public init(count: Int, columns: Int, width: Double, cellHeight: Double, spacing: Double) throws {
    let cellWidth = (width - spacing * Double(columns - 1)) / Double(max(1, columns))
    guard (0...1000).contains(count), (1...100).contains(columns), cellWidth.isFinite, cellWidth > 0,
      cellHeight.isFinite, cellHeight > 0, spacing.isFinite, (0...100).contains(spacing)
    else { throw JoltError.invalidMotion }
    self.count = count
    self.columns = columns
    self.cellWidth = cellWidth
    self.cellHeight = cellHeight
    self.spacing = spacing
  }
  public func center(of index: Int) -> (x: Double, y: Double) {
    (
      Double(index % columns) * (cellWidth + spacing) + cellWidth / 2,
      Double(index / columns) * (cellHeight + spacing) + cellHeight / 2
    )
  }
  /// The cell whose center is nearest; the first one wins a tie.
  public func destination(x: Double, y: Double) -> Int? {
    guard x.isFinite, y.isFinite else { return nil }
    func distance(_ index: Int) -> Double {
      let cell = center(of: index)
      return (cell.x - x) * (cell.x - x) + (cell.y - y) * (cell.y - y)
    }
    return (0..<count).min { distance($0) < distance($1) }
  }
}
