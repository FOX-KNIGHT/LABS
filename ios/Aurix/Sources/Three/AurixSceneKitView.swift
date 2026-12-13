import AurixCore
import SceneKit
import SwiftUI
import UIKit

public struct Projected3DMarker: Identifiable, Sendable {
    public let id: String
    public let label: String
    public let x: CGFloat
    public let y: CGFloat
    public let warn: Bool
}

private enum SceneCameraPreset: Equatable {
    case iso(Int)
    case top(Int)
    case side(Int)
    case esp32(Int)
    case focus(Float, Float, Float, Int)
}

public struct AurixSceneKitView: View {
    public let darkTheme: Bool
    public let singlePartId: String?
    public let singleHotspots: [PartHotspot]
    public let singlePartPins: [PinGuide]
    public let singlePartConnections: [String: String]
    public let singlePartOptions: [String: Bool]
    public let singlePartWarnings: Set<String>
    public let singlePartErrors: Set<String>
    public let benchParts: [SystemPartInstance]
    public let benchResult: SystemResult?
    public let benchPartGuides: [String: PartGuide]
    public let selectedMarkerId: String?
    public let showBreadboard: Bool
    public let showDualEsp32: Bool
    public let pendingTapSource: String?
    public let onToggleBreadboard: (() -> Void)?
    public let onSelectMarker: (String) -> Void
    public let onTapEsp32Pin: ((String) -> Void)?
    public let onTapPartPin: ((String, String) -> Void)?
    public let onEmptyTap: (() -> Void)?
    public let baseHeight: CGFloat

    @State private var markers: [Projected3DMarker] = []
    @State private var preset: SceneCameraPreset = .iso(0)
    @State private var presetCounter = 0
    @State private var spinning = false
    @State private var showLabels = true
    @State private var showGrid = true
    @State private var showPulses = true
    @State private var expanded = false
    @State private var moduleCenters: [String: (Float, Float)] = [:]
    @State private var snapshotRequest = 0
    @State private var capturedSnapshot: UIImage?
    @State private var showSnapshotShare = false

    public init(
        darkTheme: Bool,
        singlePartId: String? = nil,
        singleHotspots: [PartHotspot] = [],
        singlePartPins: [PinGuide] = [],
        singlePartConnections: [String: String] = [:],
        singlePartOptions: [String: Bool] = [:],
        singlePartWarnings: Set<String> = [],
        singlePartErrors: Set<String> = [],
        benchParts: [SystemPartInstance] = [],
        benchResult: SystemResult? = nil,
        benchPartGuides: [String: PartGuide] = [:],
        selectedMarkerId: String? = nil,
        showBreadboard: Bool = true,
        showDualEsp32: Bool = false,
        pendingTapSource: String? = nil,
        onToggleBreadboard: (() -> Void)? = nil,
        onSelectMarker: @escaping (String) -> Void,
        onTapEsp32Pin: ((String) -> Void)? = nil,
        onTapPartPin: ((String, String) -> Void)? = nil,
        onEmptyTap: (() -> Void)? = nil,
        baseHeight: CGFloat = 340
    ) {
        self.darkTheme = darkTheme
        self.singlePartId = singlePartId
        self.singleHotspots = singleHotspots
        self.singlePartPins = singlePartPins
        self.singlePartConnections = singlePartConnections
        self.singlePartOptions = singlePartOptions
        self.singlePartWarnings = singlePartWarnings
        self.singlePartErrors = singlePartErrors
        self.benchParts = benchParts
        self.benchResult = benchResult
        self.benchPartGuides = benchPartGuides
        self.selectedMarkerId = selectedMarkerId
        self.showBreadboard = showBreadboard
        self.showDualEsp32 = showDualEsp32
        self.pendingTapSource = pendingTapSource
        self.onToggleBreadboard = onToggleBreadboard
        self.onSelectMarker = onSelectMarker
        self.onTapEsp32Pin = onTapEsp32Pin
        self.onTapPartPin = onTapPartPin
        self.onEmptyTap = onEmptyTap
        self.baseHeight = baseHeight
    }

    public var body: some View {
        viewport(height: baseHeight)
            .fullScreenCover(isPresented: $expanded) {
                NavigationStack {
                    viewport(height: 620)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .ignoresSafeArea(edges: .bottom)
                        .navigationTitle(singlePartId == nil ? "3D Bench Fullscreen" : "3D Part Studio")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .topBarTrailing) {
                                Button("Done") { expanded = false }
                                    .fontWeight(.bold)
                            }
                        }
                }
            }
            .sheet(isPresented: $showSnapshotShare) {
                if let img = capturedSnapshot {
                    SceneSnapshotShareSheet(image: img)
                }
            }
    }

    private func viewport(height: CGFloat) -> some View {
        ZStack {
            SceneKitCanvasRepresentable(
                darkTheme: darkTheme,
                singlePartId: singlePartId,
                singleHotspots: singleHotspots,
                singlePartPins: singlePartPins,
                singlePartConnections: singlePartConnections,
                singlePartOptions: singlePartOptions,
                singlePartWarnings: singlePartWarnings,
                singlePartErrors: singlePartErrors,
                benchParts: benchParts,
                benchResult: benchResult,
                benchPartGuides: benchPartGuides,
                selectedMarkerId: selectedMarkerId,
                showBreadboard: showBreadboard,
                showDualEsp32: showDualEsp32,
                showGrid: showGrid,
                showPulses: showPulses,
                spinning: spinning,
                pendingTapSource: pendingTapSource,
                cameraPreset: preset,
                snapshotRequest: snapshotRequest,
                onUpdateCenters: { self.moduleCenters = $0 },
                onProjectMarkers: { self.markers = $0 },
                onTapEsp32Pin: onTapEsp32Pin,
                onTapPartPin: onTapPartPin,
                onTapMarker: onSelectMarker,
                onEmptyTap: onEmptyTap,
                onSnapshotReady: { img in
                    capturedSnapshot = img
                    showSnapshotShare = true
                }
            )
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))

            if showLabels {
                ForEach(markers) { m in
                    let selected = selectedMarkerId == m.id
                    Button {
                        onSelectMarker(m.id)
                    } label: {
                        HStack(spacing: 5) {
                            Circle()
                                .fill(m.warn ? Color.red : (selected ? Color.cyan : Color.blue))
                                .frame(width: 8, height: 8)
                            Text(m.label)
                                .font(.caption2.weight(.bold))
                                .lineLimit(1)
                        }
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .foregroundStyle(.white)
                        .background(
                            Capsule()
                                .fill(selected ? Color.blue.opacity(0.95) : Color.black.opacity(0.74))
                        )
                        .overlay(
                            Capsule().stroke(selected ? Color.white : (m.warn ? Color.red : Color.white.opacity(0.28)), lineWidth: 1)
                        )
                    }
                    .buttonStyle(.plain)
                    .position(x: m.x, y: m.y)
                }
            }

            VStack {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 6) {
                            Image(systemName: "cube.transparent")
                                .font(.caption2.weight(.bold))
                            Text(singlePartId == nil ? "AURIX 3D Bench" : (showDualEsp32 ? "Dual 3D Wiring" : "3D Part Studio"))
                                .font(.caption2.weight(.bold))
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(.ultraThinMaterial, in: Capsule())

                        if let pendingTapSource {
                            Text("Tap part pin to wire \(pendingTapSource)")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(.black)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(Color.cyan, in: Capsule())
                        }
                    }

                    Spacer()

                    VStack(alignment: .trailing, spacing: 6) {
                        HStack(spacing: 6) {
                            hudBtn(spinning ? "Spin" : "Spin", active: spinning) { spinning.toggle() }
                            hudBtn("Labels", active: showLabels) { showLabels.toggle() }
                            hudBtn("Grid", active: showGrid) { showGrid.toggle() }
                            hudBtn("Pulse", active: showPulses) { showPulses.toggle() }
                        }
                        HStack(spacing: 6) {
                            if singlePartId == nil, let toggleBb = onToggleBreadboard {
                                hudBtn(showBreadboard ? "Breadboard" : "Direct", active: showBreadboard) {
                                    toggleBb()
                                }
                            }
                            hudBtn("Shot", active: false) {
                                snapshotRequest += 1
                            }
                            hudBtn(expanded ? "Close" : "Full", active: expanded) {
                                expanded.toggle()
                            }
                        }
                    }
                }
                .padding(10)

                Spacer()

                HStack(spacing: 6) {
                    hudBtn("Iso") { presetCounter += 1; preset = .iso(presetCounter) }
                    hudBtn("Top") { presetCounter += 1; preset = .top(presetCounter) }
                    hudBtn("Side") { presetCounter += 1; preset = .side(presetCounter) }
                    if singlePartId == nil || showDualEsp32 {
                        hudBtn("ESP32") { presetCounter += 1; preset = .esp32(presetCounter) }
                    }
                    if selectedMarkerId != nil {
                        hudBtn("Focus", active: true) { focusSelected() }
                    }
                    Spacer()
                    Text("Drag orbit • Pinch zoom • Tap pins")
                        .font(.caption2.weight(.medium))
                        .padding(.horizontal, 9)
                        .padding(.vertical, 4)
                        .background(.ultraThinMaterial, in: Capsule())
                }
                .padding(10)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: expanded ? nil : height)
    }

    private func hudBtn(_ title: String, active: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.caption2.weight(.bold))
                .foregroundStyle(active ? .white : .primary)
                .padding(.horizontal, 9)
                .padding(.vertical, 5)
                .background(active ? AnyShapeStyle(Color.blue) : AnyShapeStyle(.ultraThinMaterial), in: Capsule())
        }
        .buttonStyle(.plain)
    }

    private func focusSelected() {
        guard let sid = selectedMarkerId else { return }
        if singlePartId != nil, let hs = singleHotspots.first(where: { $0.id == sid }) {
            let x = Float(hs.pos.count > 0 ? hs.pos[0] : 0)
            let y = Float(hs.pos.count > 1 ? hs.pos[1] : 0.4)
            let z = Float(hs.pos.count > 2 ? hs.pos[2] : 0)
            presetCounter += 1
            preset = .focus(x, y, z, presetCounter)
        } else if let ctr = moduleCenters[sid] {
            presetCounter += 1
            preset = .focus(ctr.0, 0.5, ctr.1, presetCounter)
        }
    }
}

private struct SceneKitCanvasRepresentable: UIViewRepresentable {
    let darkTheme: Bool
    let singlePartId: String?
    let singleHotspots: [PartHotspot]
    let singlePartPins: [PinGuide]
    let singlePartConnections: [String: String]
    let singlePartOptions: [String: Bool]
    let singlePartWarnings: Set<String>
    let singlePartErrors: Set<String>
    let benchParts: [SystemPartInstance]
    let benchResult: SystemResult?
    let benchPartGuides: [String: PartGuide]
    let selectedMarkerId: String?
    let showBreadboard: Bool
    let showDualEsp32: Bool
    let showGrid: Bool
    let showPulses: Bool
    let spinning: Bool
    let pendingTapSource: String?
    let cameraPreset: SceneCameraPreset
    let snapshotRequest: Int
    let onUpdateCenters: @MainActor @Sendable ([String: (Float, Float)]) -> Void
    let onProjectMarkers: @MainActor @Sendable ([Projected3DMarker]) -> Void
    let onTapEsp32Pin: ((String) -> Void)?
    let onTapPartPin: ((String, String) -> Void)?
    let onTapMarker: (String) -> Void
    let onEmptyTap: (() -> Void)?
    let onSnapshotReady: (UIImage) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onProjectMarkers: onProjectMarkers)
    }

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.allowsCameraControl = true
        view.autoenablesDefaultLighting = false
        view.backgroundColor = darkTheme ? UIColor(red: 0.04, green: 0.06, blue: 0.09, alpha: 1) : UIColor(red: 0.94, green: 0.96, blue: 0.98, alpha: 1)
        view.delegate = context.coordinator

        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.handleTap(_:)))
        view.addGestureRecognizer(tap)

        setupPersistentScene(in: view, coordinator: context.coordinator)
        rebuildDynamicContent(in: view, coordinator: context.coordinator, resetCamera: true)
        applyPreset(cameraPreset, in: view, coordinator: context.coordinator)
        return view
    }

    func updateUIView(_ uiView: SCNView, context: Context) {
        uiView.backgroundColor = darkTheme ? UIColor(red: 0.04, green: 0.06, blue: 0.09, alpha: 1) : UIColor(red: 0.94, green: 0.96, blue: 0.98, alpha: 1)
        context.coordinator.onTapEsp32Pin = onTapEsp32Pin
        context.coordinator.onTapPartPin = onTapPartPin
        context.coordinator.onTapMarker = onTapMarker
        context.coordinator.onEmptyTap = onEmptyTap

        let modeKey = "\(singlePartId ?? "bench")|\(showDualEsp32)"
        let signature = "\(darkTheme)|\(modeKey)|\(showBreadboard)|\(showGrid)|\(showPulses)|\(selectedMarkerId ?? "")|\(pendingTapSource ?? "")|\(benchParts.count)|\(benchParts.map { "\($0.id):\($0.connections.count)" }.joined(separator: ","))|\(singlePartConnections.map { "\($0.key)=\($0.value)" }.sorted().joined(separator: ","))|\(benchResult?.verdict.rawValue ?? "")"

        if context.coordinator.lastSignature != signature {
            let modeChanged = context.coordinator.lastModeKey != modeKey
            context.coordinator.lastSignature = signature
            context.coordinator.lastModeKey = modeKey
            rebuildDynamicContent(in: uiView, coordinator: context.coordinator, resetCamera: modeChanged)
        }

        if context.coordinator.lastPreset != cameraPreset {
            context.coordinator.lastPreset = cameraPreset
            applyPreset(cameraPreset, in: uiView, coordinator: context.coordinator)
        }

        if let spinNode = context.coordinator.spinNode {
            if spinning && spinNode.action(forKey: "spin") == nil {
                spinNode.runAction(.repeatForever(.rotateBy(x: 0, y: CGFloat.pi * 2, z: 0, duration: 16)), forKey: "spin")
            } else if !spinning {
                spinNode.removeAction(forKey: "spin")
            }
        }

        if context.coordinator.lastSnapshotReq != snapshotRequest {
            context.coordinator.lastSnapshotReq = snapshotRequest
            let img = uiView.snapshot()
            DispatchQueue.main.async { onSnapshotReady(img) }
        }
    }

    private func setupPersistentScene(in view: SCNView, coordinator: Coordinator) {
        let scene = SCNScene()
        let camNode = SCNNode()
        camNode.name = "mainCam"
        camNode.camera = SCNCamera()
        camNode.camera?.fieldOfView = 45
        camNode.camera?.zNear = 0.2
        camNode.camera?.zFar = 160
        scene.rootNode.addChildNode(camNode)

        let ambient = SCNNode()
        ambient.light = SCNLight()
        ambient.light?.type = .ambient
        ambient.light?.intensity = 520
        ambient.light?.color = UIColor(white: 0.96, alpha: 1)
        scene.rootNode.addChildNode(ambient)

        let keyLight = SCNNode()
        keyLight.light = SCNLight()
        keyLight.light?.type = .directional
        keyLight.light?.intensity = 820
        keyLight.light?.castsShadow = true
        keyLight.light?.shadowMode = .deferred
        keyLight.light?.shadowSampleCount = 4
        keyLight.position = SCNVector3(8, 14, 10)
        keyLight.look(at: SCNVector3(0, 0, 0))
        scene.rootNode.addChildNode(keyLight)

        let fillLight = SCNNode()
        fillLight.light = SCNLight()
        fillLight.light?.type = .directional
        fillLight.light?.intensity = 340
        fillLight.light?.color = UIColor(red: 0.78, green: 0.88, blue: 1.0, alpha: 1)
        fillLight.position = SCNVector3(-9, 8, -8)
        fillLight.look(at: SCNVector3(0, 0, 0))
        scene.rootNode.addChildNode(fillLight)

        let spinRoot = SCNNode()
        scene.rootNode.addChildNode(spinRoot)

        let floorNode = SCNNode()
        floorNode.name = "floor"
        spinRoot.addChildNode(floorNode)

        let contentNode = SCNNode()
        spinRoot.addChildNode(contentNode)

        coordinator.scene = scene
        coordinator.camNode = camNode
        coordinator.spinNode = spinRoot
        coordinator.floorNode = floorNode
        coordinator.contentNode = contentNode

        view.scene = scene
        view.pointOfView = camNode
    }

    private func applyPreset(_ p: SceneCameraPreset, in view: SCNView, coordinator: Coordinator) {
        guard let pov = view.pointOfView else { return }
        SCNTransaction.begin()
        SCNTransaction.animationDuration = 0.45
        switch p {
        case .iso:
            let d: Float = singlePartId != nil && !showDualEsp32 ? defaultSingleDist() : (showBreadboard ? 15.0 : 12.6)
            pov.position = SCNVector3(d * 0.56, d * 0.62, d * 0.68)
            pov.look(at: SCNVector3(0, 0.35, 0))
        case .top:
            let d: Float = singlePartId != nil && !showDualEsp32 ? defaultSingleDist() * 1.1 : 15.0
            pov.position = SCNVector3(0.01, d, 0.01)
            pov.look(at: SCNVector3(0, 0, 0))
        case .side:
            let d: Float = singlePartId != nil && !showDualEsp32 ? defaultSingleDist() : 12.6
            pov.position = SCNVector3(d * 0.85, 2.8, 0.1)
            pov.look(at: SCNVector3(0, 0.35, 0))
        case .esp32:
            pov.position = SCNVector3(0.1, 4.8, 4.2)
            pov.look(at: SCNVector3(0, 0.4, 0))
        case .focus(let x, let y, let z, _):
            let d: Float = singlePartId != nil && !showDualEsp32 ? 4.8 : 7.6
            pov.position = SCNVector3(x + d * 0.45, y + d * 0.52, z + d * 0.52)
            pov.look(at: SCNVector3(x, y, z))
        }
        SCNTransaction.commit()
    }

    private func defaultSingleDist() -> Float {
        switch singlePartId {
        case "keypad4x4", "rc522", "breadboard", "storage-box": return 8.2
        case "esp32", "oled", "pir", "mq2", "relay", "multimeter": return 6.6
        default: return 5.8
        }
    }

    private func rebuildDynamicContent(in view: SCNView, coordinator: Coordinator, resetCamera: Bool) {
        guard let contentNode = coordinator.contentNode,
              let floorNode = coordinator.floorNode,
              let camNode = coordinator.camNode else { return }

        if resetCamera {
            let dist: Float = singlePartId != nil && !showDualEsp32 ? defaultSingleDist() : (showBreadboard ? 15.0 : 12.6)
            camNode.position = SCNVector3(dist * 0.56, dist * 0.62, dist * 0.68)
            camNode.look(at: SCNVector3(0, 0.35, 0))
            view.pointOfView = camNode
        }

        let matSize: CGFloat = (singlePartId != nil && !showDualEsp32) ? 16 : 28
        let floorPlane = SCNBox(width: matSize, height: 0.06, length: matSize, chamferRadius: 0.02)
        let floorMat = SCNMaterial()
        floorMat.diffuse.contents = SceneKitAssetBuilder.makeGridImage(darkTheme: darkTheme, sizeCm: Int(matSize), showGrid: showGrid)
        floorMat.roughness.contents = 0.85
        floorPlane.materials = [floorMat]
        floorNode.geometry = floorPlane

        contentNode.childNodes.forEach { $0.removeFromParentNode() }

        var targets: [(id: String, label: String, pos: SCNVector3, warn: Bool)] = []
        var centerMap: [String: (Float, Float)] = [:]

        if let partId = singlePartId, !showDualEsp32 {
            let pNode = SCNNode()
            SceneKitAssetBuilder.buildPartNode(into: pNode, partId: partId)
            contentNode.addChildNode(pNode)
            for hs in singleHotspots {
                let x = Float(hs.pos.count > 0 ? hs.pos[0] : 0)
                let y = Float(hs.pos.count > 1 ? hs.pos[1] : 0.4)
                let z = Float(hs.pos.count > 2 ? hs.pos[2] : 0)
                targets.append((hs.id, hs.label, SCNVector3(x, y + 0.35, z), false))
            }
        } else if let partId = singlePartId, showDualEsp32 {
            // Dual-Board Part Studio: ESP32 on center + Part on right flank + optional Breadboard + live wired pins
            let active = Set(singlePartConnections.values.filter { !$0.isEmpty })
            let espNode = SCNNode()
            SceneKitAssetBuilder.buildPartNode(
                into: espNode,
                partId: "esp32",
                activeGpios: active,
                warnGpios: singlePartWarnings,
                errorGpios: singlePartErrors,
                pendingTapSource: pendingTapSource
            )
            contentNode.addChildNode(espNode)
            targets.append(("esp32", "ESP32", SCNVector3(0, 1.0, 0), false))

            if showBreadboard {
                let bbNode = SCNNode()
                bbNode.position = SCNVector3(0, 0, -4.6)
                SceneKitAssetBuilder.buildPartNode(into: bbNode, partId: "breadboard")
                contentNode.addChildNode(bbNode)
                addBreadboardFeeders(into: contentNode)
            }

            let partRoot = SCNNode()
            partRoot.position = SCNVector3(5.0, 0, 0)
            partRoot.eulerAngles = SCNVector3(0, -Float.pi / 2, 0)
            SceneKitAssetBuilder.buildPartNode(into: partRoot, partId: partId, instanceId: partId, pins: singlePartPins)
            contentNode.addChildNode(partRoot)
            targets.append((partId, partId.uppercased(), SCNVector3(5.0, 1.0, 0), !singlePartErrors.isEmpty))

            let conns = singlePartConnections.sorted { $0.key < $1.key }.filter { !$0.value.isEmpty }
            for (idx, pair) in conns.enumerated() {
                let zSpan = (Float(idx) - Float(conns.count - 1) * 0.5) * 0.254
                let start = SCNVector3(3.85, 0.44, zSpan)
                let isErr = singlePartErrors.contains(pair.key) || singlePartErrors.contains(pair.value)
                let isWarn = singlePartWarnings.contains(pair.key) || singlePartWarnings.contains(pair.value)
                let end = routeWireEndpoint(ref: pair.value, flankSign: 1, showBreadboard: showBreadboard)
                let col = wireUiColor(ref: pair.value, idx: idx, warn: isWarn, err: isErr)
                addCurvedWire(to: contentNode, from: start, to: end, color: col, pulse: showPulses && !isErr)
            }

            // Show inline divider resistor for HC-SR04 or MQ-2 in single part studio
            let synthetic = SystemPartInstance(id: partId, partId: partId, label: partId, connections: singlePartConnections, options: singlePartOptions)
            for div in DividerSpecEngine.activeDividers(for: [synthetic]) {
                addDividerResistorNode(to: contentNode, from: SCNVector3(3.85, 0.44, 0), to: esp32Anchor(ref: div.esp32Pin, flankSign: 1), label: div.label)
            }
        } else {
            // Full Multi-Part System Bench
            let active = Set(benchResult?.usedGpios ?? [])
            let errPins = Set((benchResult?.findings ?? []).filter { $0.severity == .error }.compactMap(\.esp32Pin))
            let warnPins = Set((benchResult?.findings ?? []).filter { $0.severity == .warning }.compactMap(\.esp32Pin))

            let espNode = SCNNode()
            SceneKitAssetBuilder.buildPartNode(
                into: espNode,
                partId: "esp32",
                activeGpios: active,
                warnGpios: warnPins,
                errorGpios: errPins,
                pendingTapSource: pendingTapSource
            )
            contentNode.addChildNode(espNode)
            targets.append(("esp32", "ESP32 DevKit", SCNVector3(0, 1.0, 0), !errPins.isEmpty))

            // Radio / USB overload gizmos on ESP32
            let findings = benchResult?.findings ?? []
            let hasWifi = findings.contains { $0.scope.contains("adc2") || $0.title.lowercased().contains("wi-fi") }
            let hasUsbAlert = (benchResult?.power.usbOverloaded == true) || findings.contains { $0.scope.contains("power") || $0.title.lowercased().contains("usb") || $0.title.lowercased().contains("brownout") }
            addRadioAndPowerGizmos(to: contentNode, wifiWarn: hasWifi, usbWarn: hasUsbAlert)

            if showBreadboard {
                let bbNode = SCNNode()
                bbNode.position = SCNVector3(0, 0, -4.6)
                SceneKitAssetBuilder.buildPartNode(into: bbNode, partId: "breadboard")
                contentNode.addChildNode(bbNode)
                targets.append(("breadboard", "830-pt Breadboard", SCNVector3(0, 0.85, -4.6), false))
                addBreadboardFeeders(into: contentNode)
            }

            let zSlots: [Float] = [0, -3.7, 3.7, -6.8, 6.8]
            let n = benchParts.count
            for (idx, inst) in benchParts.enumerated() {
                let flankSign: Float = idx % 2 == 0 ? -1 : 1
                let tier = idx / 2
                let ox = flankSign * (n <= 2 ? 5.0 : 5.3 + Float(tier / zSlots.count) * 4.2)
                let oz = zSlots[tier % zSlots.count] + (flankSign > 0 ? 0.35 : -0.35)
                let partYaw: Float = flankSign < 0 ? .pi / 2 : -.pi / 2
                centerMap[inst.id] = (ox, oz)

                let hasErr = benchResult?.partResults[inst.id]?.verdict == .errors
                let hasWarn = benchResult?.partResults[inst.id]?.verdict == .warnings
                let isSelected = selectedMarkerId == inst.id
                if isSelected || hasErr {
                    let ring = SCNCylinder(radius: 2.15, height: 0.03)
                    let rm = SCNMaterial()
                    rm.diffuse.contents = (hasErr ? UIColor.systemRed : UIColor.systemCyan).withAlphaComponent(0.32)
                    ring.materials = [rm]
                    let ringNode = SCNNode(geometry: ring)
                    ringNode.position = SCNVector3(ox, 0.04, oz)
                    contentNode.addChildNode(ringNode)
                }

                let node = SCNNode()
                node.position = SCNVector3(ox, 0, oz)
                node.eulerAngles = SCNVector3(0, partYaw, 0)
                let pins = benchPartGuides[inst.partId]?.pins ?? []
                SceneKitAssetBuilder.buildPartNode(
                    into: node,
                    partId: inst.partId,
                    instanceId: inst.id,
                    pins: pins,
                    activeGpios: active,
                    warnGpios: warnPins,
                    errorGpios: errPins
                )
                contentNode.addChildNode(node)

                targets.append((inst.id, inst.label, SCNVector3(ox, 1.15, oz), hasErr || hasWarn))

                let conns = Array(inst.connections).sorted { $0.key < $1.key }.filter { !$0.value.isEmpty }
                for (wIdx, pair) in conns.enumerated() {
                    let pinSpan = (Float(wIdx) - Float(conns.count - 1) * 0.5) * 0.254
                    let edgeX: Float = flankSign < 0 ? 1.15 : -1.15
                    let start = SCNVector3(ox + edgeX, 0.44, oz + pinSpan)
                    let end = routeWireEndpoint(ref: pair.value, flankSign: flankSign, showBreadboard: showBreadboard)
                    let err = errPins.contains(pair.value)
                    let warn = warnPins.contains(pair.value)
                    let col = wireUiColor(ref: pair.value, idx: wIdx, warn: warn, err: err)
                    addCurvedWire(to: contentNode, from: start, to: end, color: col, pulse: showPulses && !err)
                }
            }

            // Inline 3D axial divider resistors
            for div in DividerSpecEngine.activeDividers(for: benchParts) {
                if let ctr = centerMap[div.instanceId] {
                    let flank: Float = ctr.0 < 0 ? -1 : 1
                    let start = SCNVector3(ctr.0 + (flank < 0 ? 1.15 : -1.15), 0.44, ctr.1)
                    let end = esp32Anchor(ref: div.esp32Pin, flankSign: flank)
                    addDividerResistorNode(to: contentNode, from: start, to: end, label: div.label)
                }
            }
        }

        let callbackCenters = onUpdateCenters
        let sentCenters = centerMap
        DispatchQueue.main.async {
            callbackCenters(sentCenters)
        }
        coordinator.trackedTargets = targets
    }

    private func addBreadboardFeeders(into root: SCNNode) {
        // VIN -> Top + rail (Red), 3V3 -> Bottom + rail (Orange), GND_L / GND_R -> Blue - rails
        addCurvedWire(to: root, from: esp32Anchor(ref: "VIN", flankSign: -1), to: SCNVector3(-2.4, 0.40, -3.5), color: .systemRed, pulse: false)
        addCurvedWire(to: root, from: esp32Anchor(ref: "3V3", flankSign: 1), to: SCNVector3(2.4, 0.40, -5.6), color: .systemOrange, pulse: false)
        addCurvedWire(to: root, from: esp32Anchor(ref: "GND", flankSign: -1), to: SCNVector3(-2.4, 0.40, -3.8), color: .darkGray, pulse: false)
        addCurvedWire(to: root, from: esp32Anchor(ref: "GND", flankSign: 1), to: SCNVector3(2.4, 0.40, -5.3), color: .darkGray, pulse: false)
    }

    private func routeWireEndpoint(ref: String, flankSign: Float, showBreadboard: Bool) -> SCNVector3 {
        if showBreadboard {
            if ref == "VIN" { return SCNVector3(flankSign * 1.4, 0.42, -3.5) }
            if ref == "3V3" { return SCNVector3(flankSign * 1.4, 0.42, -5.6) }
            if ref == "GND" { return SCNVector3(flankSign * 1.4, 0.42, flankSign < 0 ? -3.8 : -5.3) }
        }
        return esp32Anchor(ref: ref, flankSign: flankSign)
    }

    private func esp32Anchor(ref: String, flankSign: Float) -> SCNVector3 {
        if ref == "GND" {
            return SCNVector3(flankSign < 0 ? -1.27 : 1.27, 0.50, -1.55 + 13 * 0.254)
        }
        let left = ["EN", "GPIO36", "GPIO39", "GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GPIO13", "GND_L", "VIN"]
        let right = ["GPIO23", "GPIO22", "GPIO1", "GPIO3", "GPIO21", "GPIO19", "GPIO18", "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO2", "GPIO15", "GND_R", "3V3"]
        if let li = left.firstIndex(of: ref) { return SCNVector3(-1.27, 0.50, -1.55 + Float(li) * 0.254) }
        if let ri = right.firstIndex(of: ref) { return SCNVector3(1.27, 0.50, -1.55 + Float(ri) * 0.254) }
        return SCNVector3(0, 0.50, 0)
    }

    private func wireUiColor(ref: String, idx: Int, warn: Bool, err: Bool) -> UIColor {
        if err { return .systemRed }
        if warn { return .systemYellow }
        if ref == "VIN" { return .systemRed }
        if ref == "3V3" { return .systemOrange }
        if ref == "GND" { return .darkGray }
        let signalPalette: [UIColor] = [.systemCyan, .systemTeal, .systemGreen, .systemBlue, .systemIndigo, .systemMint]
        return signalPalette[idx % signalPalette.count]
    }

    private func addDividerResistorNode(to root: SCNNode, from p0: SCNVector3, to p1: SCNVector3, label: String) {
        let mid = SCNVector3((p0.x + p1.x) * 0.5, max(p0.y, p1.y) + 1.05, (p0.z + p1.z) * 0.5)
        let resGroup = SCNNode()
        resGroup.position = mid
        resGroup.look(at: p1)

        let body = SCNCylinder(radius: 0.11, height: 0.55)
        let bm = SCNMaterial()
        bm.diffuse.contents = UIColor(red: 0.85, green: 0.78, blue: 0.62, alpha: 1)
        body.materials = [bm]
        let bNode = SCNNode(geometry: body)
        bNode.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
        resGroup.addChildNode(bNode)

        let bands: [UIColor] = [.brown, .black, .systemRed, UIColor(red: 0.85, green: 0.68, blue: 0.18, alpha: 1)]
        for (i, c) in bands.enumerated() {
            let b = SCNCylinder(radius: 0.115, height: 0.04)
            let mat = SCNMaterial(); mat.diffuse.contents = c
            b.materials = [mat]
            let bn = SCNNode(geometry: b)
            bn.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            bn.position = SCNVector3(0, 0, -0.18 + Float(i) * 0.12)
            resGroup.addChildNode(bn)
        }
        root.addChildNode(resGroup)
    }

    private func addRadioAndPowerGizmos(to root: SCNNode, wifiWarn: Bool, usbWarn: Bool) {
        if wifiWarn {
            let torus = SCNTorus(ringRadius: 0.72, pipeRadius: 0.035)
            let tm = SCNMaterial(); tm.diffuse.contents = UIColor.systemCyan.withAlphaComponent(0.75)
            torus.materials = [tm]
            let tn = SCNNode(geometry: torus)
            tn.position = SCNVector3(0, 0.95, -2.0)
            tn.runAction(.repeatForever(.sequence([
                .scale(to: 1.35, duration: 0.9),
                .scale(to: 0.9, duration: 0.9),
            ])))
            root.addChildNode(tn)
        }
        if usbWarn {
            let ring = SCNTorus(ringRadius: 0.55, pipeRadius: 0.04)
            let rm = SCNMaterial(); rm.diffuse.contents = UIColor.systemRed.withAlphaComponent(0.85)
            ring.materials = [rm]
            let rn = SCNNode(geometry: ring)
            rn.position = SCNVector3(0, 0.50, 2.45)
            root.addChildNode(rn)
        }
    }

    private func addCurvedWire(to root: SCNNode, from p0: SCNVector3, to p1: SCNVector3, color: UIColor, pulse: Bool) {
        let mid = SCNVector3((p0.x + p1.x) * 0.5, max(p0.y, p1.y) + 1.25, (p0.z + p1.z) * 0.5)
        let steps = 16
        var pts: [SCNVector3] = []
        for i in 0...steps {
            let t = Float(i) / Float(steps)
            let omt = 1 - t
            pts.append(SCNVector3(
                omt * omt * p0.x + 2 * omt * t * mid.x + t * t * p1.x,
                omt * omt * p0.y + 2 * omt * t * mid.y + t * t * p1.y,
                omt * omt * p0.z + 2 * omt * t * mid.z + t * t * p1.z
            ))
        }

        for i in 0..<(pts.count - 1) {
            let a = pts[i]; let b = pts[i + 1]
            let dx = b.x - a.x; let dy = b.y - a.y; let dz = b.z - a.z
            let len = max(0.03, sqrt(dx * dx + dy * dy + dz * dz))
            let cyl = SCNCylinder(radius: 0.032, height: CGFloat(len))
            let cm = SCNMaterial(); cm.diffuse.contents = color; cm.roughness.contents = 0.35
            cyl.materials = [cm]
            let seg = SCNNode(geometry: cyl)
            seg.position = SCNVector3((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5)
            let upVec = abs(dy) > len * 0.9 ? SCNVector3(0, 0, 1) : SCNVector3(0, 1, 0)
            seg.look(at: b, up: upVec, localFront: SCNVector3(0, 1, 0))
            root.addChildNode(seg)
        }

        if pulse {
            let sphere = SCNSphere(radius: 0.072)
            let sm = SCNMaterial(); sm.diffuse.contents = UIColor.white; sm.emission.contents = color
            sphere.materials = [sm]
            let bead = SCNNode(geometry: sphere)
            bead.position = p0
            let actions = pts.dropFirst().map { SCNAction.move(to: $0, duration: 0.07) }
            let seq = SCNAction.sequence(actions + [SCNAction.move(to: p0, duration: 0.01)])
            bead.runAction(.repeatForever(seq))
            root.addChildNode(bead)
        }
    }

    @MainActor
    final class Coordinator: NSObject, SCNSceneRendererDelegate {
        let onProjectMarkers: @MainActor @Sendable ([Projected3DMarker]) -> Void
        var onTapEsp32Pin: ((String) -> Void)?
        var onTapPartPin: ((String, String) -> Void)?
        var onTapMarker: ((String) -> Void)?
        var onEmptyTap: (() -> Void)?

        var scene: SCNScene?
        var camNode: SCNNode?
        weak var spinNode: SCNNode?
        weak var floorNode: SCNNode?
        weak var contentNode: SCNNode?

        var lastSignature = ""
        var lastModeKey = ""
        var lastPreset: SceneCameraPreset?
        var lastSnapshotReq = 0
        nonisolated(unsafe) var trackedTargets: [(id: String, label: String, pos: SCNVector3, warn: Bool)] = []
        nonisolated(unsafe) private var lastEmit: TimeInterval = 0

        init(onProjectMarkers: @escaping @MainActor @Sendable ([Projected3DMarker]) -> Void) {
            self.onProjectMarkers = onProjectMarkers
        }

        @objc func handleTap(_ gesture: UITapGestureRecognizer) {
            guard let scnView = gesture.view as? SCNView else { return }
            let pt = gesture.location(in: scnView)
            let hits = scnView.hitTest(pt, options: [SCNHitTestOption.searchMode: SCNHitTestSearchMode.all.rawValue])
            for hit in hits {
                var cur: SCNNode? = hit.node
                while let n = cur {
                    if let name = n.name {
                        if name.hasPrefix("esp:") {
                            let ref = String(name.dropFirst(4))
                            let clean = (ref == "GND_L" || ref == "GND_R") ? "GND" : ref
                            onTapEsp32Pin?(clean)
                            return
                        }
                        if name.hasPrefix("partpin:") {
                            let rest = name.dropFirst(8).split(separator: ":", maxSplits: 1).map(String.init)
                            if rest.count == 2 {
                                onTapPartPin?(rest[0], rest[1])
                                return
                            }
                        }
                        if name.hasPrefix("body:") {
                            let id = String(name.dropFirst(5))
                            onTapMarker?(id)
                            return
                        }
                        if name == "floor" {
                            break
                        }
                    }
                    cur = n.parent
                }
            }
            onEmptyTap?()
        }

        nonisolated func renderer(_ renderer: any SCNSceneRenderer, didRenderScene scene: SCNScene, atTime time: TimeInterval) {
            guard time - lastEmit > 0.08 else { return }
            lastEmit = time
            let w = Double(renderer.currentViewport.width)
            let h = Double(renderer.currentViewport.height)
            guard w > 20, h > 20 else { return }
            var out: [Projected3DMarker] = []
            for t in trackedTargets {
                let pt = renderer.projectPoint(t.pos)
                if pt.z >= 0 && pt.z <= 1 {
                    let x = CGFloat(max(44, min(w - 44, Double(pt.x))))
                    let y = CGFloat(max(46, min(h - 46, Double(pt.y))))
                    out.append(Projected3DMarker(id: t.id, label: t.label, x: x, y: y, warn: t.warn))
                }
            }
            let callback = self.onProjectMarkers
            let snapshot = out
            Task { @MainActor in
                callback(snapshot)
            }
        }
    }
}

private struct SceneSnapshotShareSheet: UIViewControllerRepresentable {
    let image: UIImage
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [image], applicationActivities: nil)
    }
    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
