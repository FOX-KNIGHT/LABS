// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "AurixCore",
    platforms: [
        .iOS(.v17),
        .macOS(.v14),
    ],
    products: [
        .library(
            name: "AurixCore",
            targets: ["AurixCore"]
        ),
    ],
    targets: [
        .target(
            name: "AurixCore",
            path: "Sources/AurixCore"
        ),
        .testTarget(
            name: "AurixCoreTests",
            dependencies: ["AurixCore"],
            path: "Tests/AurixCoreTests"
        ),
    ]
)
