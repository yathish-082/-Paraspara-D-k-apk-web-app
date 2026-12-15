// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "StudyAIKit",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [
        .library(name: "StudyAIKit", targets: ["StudyAIKit"])
    ],
    targets: [
        .target(name: "StudyAIKit"),
        .testTarget(name: "StudyAIKitTests", dependencies: ["StudyAIKit"])
    ]
)
