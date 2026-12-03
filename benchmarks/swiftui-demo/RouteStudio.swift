import JoltSwiftUI
import SwiftUI

@MainActor private final class RouteModel: ObservableObject {
  @Published var rows = Array(1...24)
  @Published var returned = "Ready"
  var scroll: ScrollViewProxy?
  private(set) var route: JoltNavigation<Int>!
  init() {
    route = JoltNavigation(
      restoreSource: { [weak self] id in
        guard let self, self.rows.contains(id) else { return false }
        self.scroll?.scrollTo(id, anchor: .center)
        await Task.yield()
        self.returned = "Returned to walk " + String(id)
        return true
      }, fallback: { [weak self] in self?.returned = "Back to walks" })
  }
}
struct RouteStudio: View {
  @StateObject private var model = RouteModel()
  var body: some View {
    RouteBoard(model: model, route: model.route)
  }
}
private struct RouteBoard: View {
  @ObservedObject var model: RouteModel
  @ObservedObject var route: JoltNavigation<Int>
  @AccessibilityFocusState private var focus: Int?
  var body: some View {
    JoltNavigationContainer(route, forward: { model.rows.first }) { ns in
      VStack(alignment: .leading) {
        Text("Coastal walks").font(.largeTitle.bold()).accessibilityFocused($focus, equals: -1)
        Text(model.returned).accessibilityIdentifier("route-status")
        ScrollViewReader { proxy in
          ScrollView {
            LazyVStack(spacing: 8) {
              ForEach(model.rows, id: \.self) { id in
                Button {
                  route.present(id)
                } label: {
                  HStack {
                    RoundedRectangle(cornerRadius: 8).fill(.teal).frame(width: 38, height: 38)
                      .matchedGeometryEffect(id: id, in: ns, isSource: route.selection != id)
                    Text("Walk " + String(id))
                    Spacer()
                    Image(systemName: "chevron.right")
                  }.padding(6)
                }.id(id).accessibilityIdentifier("route-row-" + String(id)).accessibilityFocused(
                  $focus, equals: id)
              }
            }
          }.onAppear { model.scroll = proxy }
        }
        Button("Open notes") { route.present(0, style: .modal) }.accessibilityIdentifier(
          "route-modal")
      }.padding().onChange(of: route.returnFocus) { _, key in if let key { focus = key } }
        .onChange(of: model.returned) { _, value in if value == "Back to walks" { focus = -1 } }
    } detail: { id, ns in
      VStack(spacing: 16) {
        if id > 0 {
          RoundedRectangle(cornerRadius: 16).fill(.teal.gradient).frame(width: 220, height: 150)
            .matchedGeometryEffect(id: id, in: ns)
        }
        Text(id == 0 ? "Walk notes" : "Walk " + String(id)).font(.largeTitle.bold())
        Button("Back") { route.dismiss() }.accessibilityIdentifier("route-back")
        if id > 0 {
          Button("Remove source") { model.rows.removeAll { $0 == id } }.accessibilityIdentifier(
            "route-remove")
        }
      }.buttonStyle(.bordered)
    }
  }
}

@MainActor private final class LazyLabModel: ObservableObject {
  @Published var status = "Ready"
  lazy var list = try! JoltReorderModel(
    (0..<1000).map { String($0 + 1) }, rowHeight: 44, spacing: 3,
    onMove: { [weak self] move in
      self?.status = "Row " + move.key + " at " + String(move.toIndex + 1)
    })
}
struct LazyStudio: View {
  @StateObject private var model = LazyLabModel()
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text("Field index").font(.largeTitle.bold())
      Text("1,000 rows · drag the handle").foregroundStyle(.secondary)
      Text(model.status).accessibilityIdentifier("lazy-status")
      JoltLazyReorderList(model.list) { key in
        HStack {
          Image(systemName: "leaf.fill").foregroundStyle(.teal)
          Text("Trail " + key)
          Spacer()
        }.padding(.horizontal, 8)
      }.frame(maxHeight: 500).accessibilityIdentifier("lazy-rows")
    }.padding()
  }
}
