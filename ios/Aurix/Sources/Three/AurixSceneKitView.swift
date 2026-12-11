import AurixCore
import SceneKit
import SwiftUI

public struct Projected3DMarker: Identifiable, Sendable {
    public let id: String
    public let label: String
    public let x: CGFloat
    public let y: CGFloat
    public let warn: Bool
}

public struct AurixSceneKitView: View {
    public let darkTheme: Bool
    public let singlePartId: String?
    public let singleHotspots: [PartHotspot]
    public let benchParts: [SystemPartInstance]
    public let benchResult: SystemResult?
    public let selectedMarkerId: String?
    public let onSelectMarker: (String) -> Void

    @State private var markers: [Projected3DMarker] = []

    public init(
        darkTheme: Bool,
        singlePartId: String? = nil,
        singleHotspots: [PartHotspot] = [],
        benchParts: [SystemPartInstance] = [],
        benchResult: SystemResult? = nil,
        selectedMarkerId: String? = nil,
        onSelectMarker: @escaping (String) -> Void = { _ in }
    ) {
        self.darkTheme = darkTheme
        self.singlePartId = singlePartId
        self.singleHotspots = singleHotspots
        self.benchParts = benchParts
        self.benchResult = benchResult
        self.selectedMarkerId = selectedMarkerId
        self.onSelectMarker = onSelectMarker
    }

    public var body: some View {
        ZStack(alignment: .bottomLeading) {
            SceneKitHost(
                darkTheme: darkTheme,
                singlePartId: singlePartId,
                singleHotspots: singleHotspots,
                benchParts: benchParts,
                benchResult: benchResult,
                onProjectMarkers: { @MainActor projected in markers = projected }
            )

            ForEach(markers) { m in
                Button {
                    onSelectMarker(m.id)
                } label: {
                    HStack(spacing: 4) {
                        Circle()
                            .fill(Color.white)
                            .frame(width: 6, height: 6)
                        Text(m.label)
                            .font(.system(size: 10, weight: .semibold))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                    }
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(
                        Capsule().fill(m.warn ? Color.red.opacity(0.85) : (selectedMarkerId == m.id ? Color.blue : Color.black.opacity(0.75)))
                    )
                    .overlay(Capsule().stroke(Color.white.opacity(0.35), lineWidth: 0.8))
                }
                .position(x: m.x, y: m.y)
            }

            Text("SceneKit 3D • Drag to orbit • Pinch to zoom")
                .font(.system(size: 10, weight: .medium))
                .foregroundStyle(darkTheme ? Color(white: 0.72) : Color(white: 0.30))
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 6))
                .padding(10)
        }
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .overlay(
            RoundedRectangle(cornerRadius: 14)
                .stroke(darkTheme ? Color(white: 0.22) : Color(white: 0.82), lineWidth: 1)
        )
    }
}

private struct SceneKitHost: UIViewRepresentable {
    let darkTheme: Bool
    let singlePartId: String?
    let singleHotspots: [PartHotspot]
    let benchParts: [SystemPartInstance]
    let benchResult: SystemResult?
    let onProjectMarkers: @MainActor @Sendable ([Projected3DMarker]) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onProjectMarkers: onProjectMarkers)
    }

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.allowsCameraControl = true
        view.autoenablesDefaultLighting = true
        view.antialiasingMode = .multisampling2X
        view.delegate = context.coordinator
        rebuildScene(in: view, coordinator: context.coordinator)
        return view
    }

    func updateUIView(_ uiView: SCNView, context: Context) {
        let signature = "\(darkTheme)|\(singlePartId ?? "bench")|\(benchParts.count)|\(benchParts.map { "\($0.id):\($0.connections.count)" }.joined(separator: ","))|\(benchResult?.verdict.rawValue ?? "")"
        uiView.backgroundColor = darkTheme ? UIColor(red: 0.043, green: 0.055, blue: 0.078, alpha: 1) : UIColor(red: 0.955, green: 0.965, blue: 0.98, alpha: 1)
        if context.coordinator.lastSignature != signature {
            context.coordinator.lastSignature = signature
            rebuildScene(in: uiView, coordinator: context.coordinator)
        }
    }

    private func rebuildScene(in view: SCNView, coordinator: Coordinator) {
        let scene = SCNScene()
        let camNode = SCNNode()
        camNode.camera = SCNCamera()
        camNode.camera?.fieldOfView = 44
        let dist: Float = singlePartId != nil ? 7.5 : 12.0
        camNode.position = SCNVector3(dist * 0.45, dist * 0.58, dist * 0.72)
        camNode.look(at: SCNVector3(0, 0.4, 0))
        scene.rootNode.addChildNode(camNode)

        let keyLight = SCNNode()
        keyLight.light = SCNLight()
        keyLight.light?.type = .directional
        keyLight.light?.intensity = 950
        keyLight.eulerAngles = SCNVector3(-0.7, 0.5, 0)
        scene.rootNode.addChildNode(keyLight)

        // Base CAD pad
        let baseSize: CGFloat = singlePartId != nil ? 14 : 22
        addBox(to: scene.rootNode, pos: (0, -0.18, 0), size: (Float(baseSize), 0.06, Float(baseSize)), color: darkTheme ? UIColor(red: 0.09, green: 0.11, blue: 0.15, alpha: 1) : UIColor(red: 0.88, green: 0.90, blue: 0.93, alpha: 1))

        var targets: [(id: String, label: String, pos: SCNVector3, warn: Bool)] = []

        if let partId = singlePartId {
            buildPartNode(into: scene.rootNode, partId: partId, activeGpios: [], errorGpios: [])
            for hs in singleHotspots {
                let x = Float(hs.pos.count > 0 ? hs.pos[0] : 0)
                let y = Float(hs.pos.count > 1 ? hs.pos[1] : 0.4)
                let z = Float(hs.pos.count > 2 ? hs.pos[2] : 0)
                targets.append((hs.id, hs.label, SCNVector3(x, y, z), hs.tone == "warn"))
            }
        } else {
            let active = Set(benchResult?.usedGpios ?? [])
            let errPins = Set((benchResult?.findings ?? []).filter { $0.severity == .error }.compactMap(\.esp32Pin))
            buildPartNode(into: scene.rootNode, partId: "esp32", activeGpios: active, errorGpios: errPins)

            let n = benchParts.count
            let radius: Float = n <= 4 ? 6.5 : 8.2
            for (idx, inst) in benchParts.enumerated() {
                let angleDeg: Float = n <= 1 ? 0 : (-65 + Float(idx) / Float(max(1, n - 1)) * 130)
                let rad = angleDeg * .pi / 180
                let ox = radius * sin(rad)
                let oz = -radius * cos(rad) * 0.55 + 1.2
                let node = SCNNode()
                node.position = SCNVector3(ox, 0, oz)
                node.eulerAngles = SCNVector3(0, -rad, 0)
                buildPartNode(into: node, partId: inst.partId, activeGpios: [], errorGpios: [])
                scene.rootNode.addChildNode(node)

                let hasErr = benchResult?.partResults[inst.id]?.verdict == .errors
                targets.append((inst.id, inst.label, SCNVector3(ox, 1.35, oz), hasErr))

                let conns = Array(inst.connections).sorted { $0.key < $1.key }
                for (wIdx, pair) in conns.enumerated() where !pair.value.isEmpty {
                    let start = SCNVector3(ox + (Float(wIdx) - Float(conns.count) / 2.0) * 0.28, 0.35, oz + 0.5)
                    let end = esp32Anchor(ref: pair.value)
                    let col = wireUiColor(ref: pair.value, err: errPins.contains(pair.value))
                    addCurvedWire(to: scene.rootNode, from: start, to: end, color: col)
                }
            }
        }

        coordinator.trackedTargets = targets
        view.scene = scene
        view.backgroundColor = darkTheme ? UIColor(red: 0.043, green: 0.055, blue: 0.078, alpha: 1) : UIColor(red: 0.955, green: 0.965, blue: 0.98, alpha: 1)
    }

    private func addBox(to parent: SCNNode, pos: (Float, Float, Float), size: (Float, Float, Float), color: UIColor) {
        let g = SCNBox(width: CGFloat(size.0), height: CGFloat(size.1), length: CGFloat(size.2), chamferRadius: 0.02)
        let m = SCNMaterial()
        m.diffuse.contents = color
        m.roughness.contents = 0.4
        g.materials = [m]
        let n = SCNNode(geometry: g)
        n.position = SCNVector3(pos.0, pos.1, pos.2)
        parent.addChildNode(n)
    }

    private func buildPartNode(into parent: SCNNode, partId: String, activeGpios: Set<String>, errorGpios: Set<String>) {
        switch partId {
        case "esp32":
            addBox(to: parent, pos: (0, 0, 0), size: (2.8, 0.16, 5.1), color: UIColor(red: 0.11, green: 0.14, blue: 0.18, alpha: 1))
            addBox(to: parent, pos: (0, 0.25, -0.95), size: (1.8, 0.34, 1.85), color: UIColor(white: 0.76, alpha: 1))
            addBox(to: parent, pos: (0, 0.09, -2.2), size: (1.7, 0.04, 0.55), color: UIColor(red: 0.85, green: 0.65, blue: 0.28, alpha: 1))
            addBox(to: parent, pos: (0, 0.20, 2.52), size: (0.78, 0.26, 0.56), color: UIColor(white: 0.80, alpha: 1))
            addBox(to: parent, pos: (-0.55, 0.12, 0.55), size: (0.16, 0.08, 0.16), color: .systemBlue)
            let left = ["EN", "GPIO36", "GPIO39", "GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GPIO13", "GND", "VIN"]
            let right = ["GPIO23", "GPIO22", "GPIO1", "GPIO3", "GPIO21", "GPIO19", "GPIO18", "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO2", "GPIO15", "GND", "3V3"]
            for i in 0..<15 {
                let z = -1.55 + Float(i) * 0.254
                let lc: UIColor = errorGpios.contains(left[i]) ? .systemRed : (activeGpios.contains(left[i]) ? .systemBlue : UIColor(red: 0.88, green: 0.71, blue: 0.24, alpha: 1))
                let rc: UIColor = errorGpios.contains(right[i]) ? .systemRed : (activeGpios.contains(right[i]) ? .systemBlue : UIColor(red: 0.88, green: 0.71, blue: 0.24, alpha: 1))
                addBox(to: parent, pos: (-1.27, 0.22, z), size: (0.11, 0.44, 0.11), color: lc)
                addBox(to: parent, pos: (1.27, 0.22, z), size: (0.11, 0.44, 0.11), color: rc)
            }
        case "hcsr04":
            addBox(to: parent, pos: (0, 0.65, 0), size: (4.4, 2.0, 0.2), color: UIColor(red: 0.12, green: 0.44, blue: 0.78, alpha: 1))
            addBox(to: parent, pos: (-1.15, 0.9, 0.55), size: (1.45, 1.45, 1.15), color: UIColor(white: 0.82, alpha: 1))
            addBox(to: parent, pos: (1.15, 0.9, 0.55), size: (1.45, 1.45, 1.15), color: UIColor(white: 0.82, alpha: 1))
        case "oled":
            addBox(to: parent, pos: (0, 0, 0), size: (2.7, 0.16, 2.8), color: UIColor(red: 0.12, green: 0.38, blue: 0.76, alpha: 1))
            addBox(to: parent, pos: (0, 0.14, 0.1), size: (2.5, 0.14, 1.6), color: .black)
            addBox(to: parent, pos: (0, 0.22, -0.35), size: (2.2, 0.03, 0.26), color: .systemYellow)
            addBox(to: parent, pos: (0, 0.22, 0.15), size: (2.2, 0.03, 0.65), color: .systemCyan)
        case "sg90":
            addBox(to: parent, pos: (0, 0.95, 0), size: (2.3, 2.2, 1.25), color: UIColor(red: 0.16, green: 0.52, blue: 0.92, alpha: 1))
            addBox(to: parent, pos: (-0.45, 2.4, 0), size: (2.6, 0.2, 0.45), color: .white)
        case "rc522":
            addBox(to: parent, pos: (0, 0, 0), size: (4.0, 0.16, 6.0), color: UIColor(red: 0.11, green: 0.41, blue: 0.74, alpha: 1))
            addBox(to: parent, pos: (0, 0.12, -0.9), size: (3.1, 0.06, 3.1), color: UIColor(red: 0.82, green: 0.62, blue: 0.24, alpha: 1))
        case "mq2":
            addBox(to: parent, pos: (0, 0, 0), size: (3.2, 0.16, 2.0), color: UIColor(red: 0.11, green: 0.41, blue: 0.74, alpha: 1))
            addBox(to: parent, pos: (-0.4, 0.65, 0), size: (1.65, 1.25, 1.65), color: UIColor(white: 0.74, alpha: 1))
        case "relay":
            addBox(to: parent, pos: (0, 0, 0), size: (4.3, 0.16, 2.6), color: UIColor(red: 0.15, green: 0.45, blue: 0.22, alpha: 1))
            addBox(to: parent, pos: (-0.55, 0.82, 0), size: (1.9, 1.5, 1.5), color: .systemBlue)
            addBox(to: parent, pos: (1.35, 0.45, 0), size: (1.1, 0.85, 1.9), color: .systemGreen)
        case "pir":
            addBox(to: parent, pos: (0, 0, 0), size: (3.2, 0.16, 2.4), color: .systemGreen)
            addBox(to: parent, pos: (0, 0.75, 0), size: (2.2, 1.35, 2.2), color: .white)
        default:
            addBox(to: parent, pos: (0, 0.2, 0), size: (3.0, 0.35, 2.2), color: UIColor(red: 0.20, green: 0.50, blue: 0.86, alpha: 1))
            addBox(to: parent, pos: (0, 0.5, 0), size: (1.4, 0.25, 1.4), color: UIColor(red: 0.85, green: 0.68, blue: 0.24, alpha: 1))
        }
    }

    private func esp32Anchor(ref: String) -> SCNVector3 {
        let left = ["EN", "GPIO36", "GPIO39", "GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GPIO13", "GND", "VIN"]
        let right = ["GPIO23", "GPIO22", "GPIO1", "GPIO3", "GPIO21", "GPIO19", "GPIO18", "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO2", "GPIO15", "GND", "3V3"]
        if let li = left.firstIndex(of: ref) { return SCNVector3(-1.27, 0.44, -1.55 + Float(li) * 0.254) }
        if let ri = right.firstIndex(of: ref) { return SCNVector3(1.27, 0.44, -1.55 + Float(ri) * 0.254) }
        return SCNVector3(0, 0.44, 0)
    }

    private func wireUiColor(ref: String, err: Bool) -> UIColor {
        if err { return .systemRed }
        switch ref {
        case "VIN": return UIColor(red: 0.92, green: 0.28, blue: 0.22, alpha: 1)
        case "3V3": return .systemOrange
        case "GND": return .systemGray
        case "GPIO21", "GPIO22": return .systemBlue
        case "GPIO18", "GPIO19", "GPIO23", "GPIO5": return .systemPurple
        default: return .systemGreen
        }
    }

    private func addCurvedWire(to root: SCNNode, from p0: SCNVector3, to p1: SCNVector3, color: UIColor) {
        let mid = SCNVector3((p0.x + p1.x) * 0.5, max(p0.y, p1.y) + 1.15, (p0.z + p1.z) * 0.5)
        let steps = 8
        var prev = p0
        for i in 1...steps {
            let t = Float(i) / Float(steps)
            let omt = 1 - t
            let cur = SCNVector3(
                omt * omt * p0.x + 2 * omt * t * mid.x + t * t * p1.x,
                omt * omt * p0.y + 2 * omt * t * mid.y + t * t * p1.y,
                omt * omt * p0.z + 2 * omt * t * mid.z + t * t * p1.z
            )
            let dx = cur.x - prev.x; let dy = cur.y - prev.y; let dz = cur.z - prev.z
            let len = max(0.05, sqrt(dx * dx + dy * dy + dz * dz))
            let cyl = SCNCylinder(radius: 0.032, height: CGFloat(len))
            cyl.firstMaterial?.diffuse.contents = color
            let seg = SCNNode(geometry: cyl)
            seg.position = SCNVector3((prev.x + cur.x) * 0.5, (prev.y + cur.y) * 0.5, (prev.z + cur.z) * 0.5)
            seg.look(at: cur, up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 1, 0))
            root.addChildNode(seg)
            prev = cur
        }
        // Animated signal pulse sphere
        let sphere = SCNSphere(radius: 0.075)
        sphere.firstMaterial?.diffuse.contents = UIColor.cyan
        sphere.firstMaterial?.emission.contents = UIColor.cyan
        let bead = SCNNode(geometry: sphere)
        bead.position = p0
        let arcUp = SCNAction.move(to: mid, duration: 0.55)
        let arcDown = SCNAction.move(to: p1, duration: 0.55)
        let reset = SCNAction.move(to: p0, duration: 0.01)
        bead.runAction(.repeatForever(.sequence([arcUp, arcDown, reset])))
        root.addChildNode(bead)
    }

    final class Coordinator: NSObject, SCNSceneRendererDelegate, @unchecked Sendable {
        let onProjectMarkers: @MainActor @Sendable ([Projected3DMarker]) -> Void
        var lastSignature = ""
        var trackedTargets: [(id: String, label: String, pos: SCNVector3, warn: Bool)] = []
        private var lastEmit: TimeInterval = 0

        init(onProjectMarkers: @escaping @MainActor @Sendable ([Projected3DMarker]) -> Void) {
            self.onProjectMarkers = onProjectMarkers
        }

        func renderer(_ renderer: any SCNSceneRenderer, didRenderScene scene: SCNScene, atTime time: TimeInterval) {
            guard time - lastEmit > 0.05 else { return }
            lastEmit = time
            let w = Double(renderer.currentViewport.width)
            let h = Double(renderer.currentViewport.height)
            guard w > 0, h > 0 else { return }
            var out: [Projected3DMarker] = []
            for t in trackedTargets {
                let pt = renderer.projectPoint(t.pos)
                if pt.z > 0 && pt.z < 1 && pt.x > 16 && Double(pt.x) < w - 16 && pt.y > 16 && Double(pt.y) < h - 16 {
                    out.append(Projected3DMarker(id: t.id, label: t.label, x: CGFloat(pt.x), y: CGFloat(pt.y), warn: t.warn))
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
