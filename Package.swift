// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "Jolt",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "JoltSwiftUI", targets: ["JoltSwiftUI"])],
    targets: [
        .target(name: "JoltGraphExecutor", path: "packages/swiftui/Sources/JoltGraphExecutor"),
        .target(name: "JoltCircleKernel", path: "packages/swiftui/Sources/JoltCircleKernel"),
        .target(name: "JoltCore", dependencies: ["JoltGraphExecutor", "JoltCircleKernel"], path: "packages/swiftui/Sources/JoltCore"),
        .target(name: "JoltSwiftUI", dependencies: ["JoltCore"], path: "packages/swiftui/Sources/JoltSwiftUI", resources: [.process("Shaders")]),
        .testTarget(name: "JoltSwiftUITests", dependencies: ["JoltSwiftUI"], path: "packages/swiftui/Tests/JoltSwiftUITests"),
        .testTarget(name: "JoltCoreTests", dependencies: ["JoltCore"], path: "packages/swiftui/Tests/JoltCoreTests", resources: [.process("Fixtures")])
    ]
)
