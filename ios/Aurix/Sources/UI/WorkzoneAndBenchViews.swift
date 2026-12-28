import AurixCore
import SwiftUI
import UIKit

public enum WorkzoneMode: String, CaseIterable, Identifiable {
    case library = "19 Parts"
    case bench = "3D Bench"
    case resistor = "Resistors"
    case gpio = "GPIO Pins"
    case serial = "BLE/TCP Serial"
    public var id: String { rawValue }
}

public struct WorkzoneRootView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    @Binding public var mode: WorkzoneMode
    @Binding public var selectedPartId: String?
    @State private var categoryFilter = "all"
    @State private var query = ""

    public init(store: AurixStore, mode: Binding<WorkzoneMode>, selectedPartId: Binding<String?>) {
        self.store = store
        self._mode = mode
        self._selectedPartId = selectedPartId
    }

    public var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if selectedPartId == nil {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(WorkzoneMode.allCases) { m in
                                    Button {
                                        mode = m
                                    } label: {
                                        Text(m.rawValue)
                                            .font(.caption.weight(.bold))
                                            .padding(.horizontal, 12)
                                            .padding(.vertical, 8)
                                            .foregroundStyle(mode == m ? .white : c.soft)
                                            .background(mode == m ? c.blue : c.surfaceElevated, in: Capsule())
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }

                    if let pid = selectedPartId,
                       let part = store.content.parts.first(where: { $0.id == pid }) {
                        PartStudioView(store: store, part: part, onBack: { selectedPartId = nil })
                    } else {
                        switch mode {
                        case .library:
                            PartLibraryView(store: store, categoryFilter: $categoryFilter, query: $query) { pid in
                                selectedPartId = pid
                            }
                        case .bench:
                            SystemBenchView(store: store)
                        case .resistor:
                            ResistorAndDividerView()
                        case .gpio:
                            GpioAtlasView(store: store)
                        case .serial:
                            BleTcpSerialView()
                        }
                    }
                }
                .padding(16)
            }
            .background(c.bg)
            .navigationTitle(selectedPartId == nil ? "Workzone" : (store.content.partShort[selectedPartId ?? ""] ?? "Part Studio"))
            .toolbar {
                if selectedPartId != nil {
                    ToolbarItem(placement: .topBarLeading) {
                        Button("All Parts") { selectedPartId = nil }
                    }
                }
            }
        }
    }
}

private struct PartLibraryView: View {
    @Environment(\.aurix) private var c
    let store: AurixStore
    @Binding var categoryFilter: String
    @Binding var query: String
    let onSelect: (String) -> Void

    var body: some View {
        let filtered = store.content.parts.filter { p in
            let catOk = categoryFilter == "all" || p.category == categoryFilter
            let qOk = query.isEmpty || "\(p.name) \(p.short) \(p.tagline) \(p.aliases.joined(separator: " "))".localizedCaseInsensitiveContains(query)
            return catOk && qOk
        }
        VStack(alignment: .leading, spacing: 10) {
            AurixCard {
                TextField("Search 19 workshop parts...", text: $query).textFieldStyle(.roundedBorder)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        categoryChip("all", "All")
                        ForEach(store.content.categoryLabels.sorted(by: { $0.key < $1.key }), id: \.key) { k, lbl in
                            categoryChip(k, lbl)
                        }
                    }
                }
            }
            ForEach(filtered) { p in
                Button {
                    onSelect(p.id)
                } label: {
                    AurixCard {
                        HStack(alignment: .top) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(p.name).font(.headline).foregroundStyle(c.text)
                                Text(p.tagline).font(.caption).foregroundStyle(c.soft)
                                HStack(spacing: 6) {
                                    AurixPill(text: store.content.categoryLabels[p.category] ?? p.category, tint: c.blue)
                                    if SimEngine.hasSim(p.id) {
                                        AurixPill(text: "Interactive Sim", tint: c.green)
                                    }
                                    if !p.pins.isEmpty {
                                        AurixPill(text: "\(p.pins.count) pins", tint: c.accent)
                                    }
                                }
                            }
                            Spacer()
                            Image(systemName: "chevron.right").foregroundStyle(c.muted)
                        }
                    }
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func categoryChip(_ id: String, _ title: String) -> some View {
        Button(title) { categoryFilter = id }
            .font(.caption2.weight(.bold))
            .padding(.horizontal, 10).padding(.vertical, 6)
            .background(categoryFilter == id ? c.blue : c.surfaceElevated, in: Capsule())
            .foregroundStyle(categoryFilter == id ? .white : c.soft)
    }
}

// MARK: - 6-Tab Part Studio (with Simulators, Dual-ESP32 3D, 2D Vector PNG, Dynamic Code Pins, Auto-Fix)
public struct PartStudioView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let part: PartGuide
    public let onBack: () -> Void

    @State private var studioTab = "wire"
    @State private var dualEsp32 = false
    @State private var showBreadboard = false
    @State private var selectedMarker: String?
    @State private var pendingTapSource: String?
    @State private var connections: [String: String] = [:]
    @State private var options: [String: Bool] = [:]
    @State private var selectedCodeIdx = 0
    @State private var copied = false

    public init(store: AurixStore, part: PartGuide, onBack: @escaping () -> Void) {
        self.store = store
        self.part = part
        self.onBack = onBack
    }

    private func initDefaultsIfNeeded() {
        guard connections.isEmpty, let first = part.wiring.first else { return }
        connections = first.connections
        options = first.options ?? [:]
        selectedMarker = store.content.hotspots[part.id]?.first?.id
    }

    public var body: some View {
        let hotspots = store.content.hotspots[part.id] ?? []
        let checkResult = WiringChecker.check(part: part, connections: connections, options: options, content: store.content)
        let errPins = Set(checkResult.findings.filter { $0.severity == .error }.compactMap { $0.pinId ?? $0.esp32Pin })
        let warnPins = Set(checkResult.findings.filter { $0.severity == .warning }.compactMap { $0.pinId ?? $0.esp32Pin })
        let guideMap = Dictionary(uniqueKeysWithValues: store.content.parts.map { ($0.id, $0) })
        let mistakes = WiringAssistEngine.mistakeDemos(part: part, content: store.content)

        VStack(alignment: .leading, spacing: 12) {
            AurixSceneKitView(
                singlePartId: part.id,
                singleHotspots: hotspots,
                singlePartPins: part.pins,
                singlePartConnections: connections,
                singlePartOptions: options,
                singlePartWarnings: warnPins,
                singlePartErrors: errPins,
                benchPartGuides: guideMap,
                selectedMarkerId: selectedMarker,
                showBreadboard: showBreadboard,
                showDualEsp32: dualEsp32,
                pendingTapSource: pendingTapSource,
                onSelectMarker: { selectedMarker = $0 },
                onTapEsp32Pin: { ref in
                    if dualEsp32 { pendingTapSource = (pendingTapSource == ref ? nil : ref) }
                },
                onTapPartPin: { _, pinId in
                    if let src = pendingTapSource {
                        connections[pinId] = src
                        pendingTapSource = nil
                    }
                },
                onEmptyTap: { pendingTapSource = nil; selectedMarker = nil }
            )

            if let hs = hotspots.first(where: { $0.id == selectedMarker }), !dualEsp32 {
                AurixCard {
                    Text(hs.label).font(.subheadline.weight(.bold)).foregroundStyle(c.accent)
                    Text(hs.text).font(.caption).foregroundStyle(c.soft)
                }
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    tabChip("about", "About")
                    tabChip("wire", "Wire & Pins")
                    if SimEngine.hasSim(part.id) { tabChip("sim", "Try It") }
                    tabChip("code", "Code")
                    tabChip("mistakes", "Mistakes")
                    tabChip("tracks", "Tracks")
                }
            }

            switch studioTab {
            case "about":
                TierAAboutSection(part: part, content: store.content)

            case "wire":
                AurixCard {
                    HStack {
                        Toggle("Dual 3D ESP32 Wiring", isOn: $dualEsp32).font(.caption.bold())
                        if dualEsp32 {
                            Toggle("Breadboard", isOn: $showBreadboard).font(.caption.bold())
                        }
                    }
                    HStack {
                        Text("Verdict").font(.subheadline.weight(.bold))
                        Spacer()
                        AurixPill(
                            text: checkResult.verdict.rawValue.uppercased(),
                            tint: checkResult.verdict == .errors ? c.red : (checkResult.verdict == .warnings ? c.yellow : c.green)
                        )
                    }
                    ForEach(part.pins) { pin in
                        HStack {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(pin.label).font(.caption.weight(.bold))
                                Text(pin.connectTo).font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            Picker(pin.label, selection: Binding(
                                get: { connections[pin.id] ?? "" },
                                set: { connections[pin.id] = $0 }
                            )) {
                                Text("Unwired").tag("")
                                ForEach(store.content.pinOptions) { opt in
                                    Text(opt.label).tag(opt.ref)
                                }
                            }
                            .pickerStyle(.menu)
                        }
                    }
                    ForEach(part.wiringOptions) { opt in
                        Toggle(opt.label, isOn: Binding(
                            get: { options[opt.id] ?? (opt.default ?? false) },
                            set: { options[opt.id] = $0 }
                        ))
                        .font(.caption)
                    }
                    ForEach(checkResult.findings) { f in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(f.title).font(.caption.weight(.bold))
                                .foregroundStyle(f.severity == .error ? c.red : (f.severity == .warning ? c.yellow : c.blue))
                            Text(f.detail).font(.caption2).foregroundStyle(c.soft)
                            if let fix = WiringAssistEngine.suggestFix(part: part, connections: connections, options: options, finding: f, content: store.content) {
                                Button(fix.label) {
                                    connections = fix.connections
                                    options = fix.options
                                }
                                .font(.caption2.bold())
                                .buttonStyle(.borderedProminent)
                            }
                        }
                        .padding(8)
                        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                    }
                }

                AurixCard {
                    PartWiringDiagram2DView(part: part, connections: connections, pinStatus: checkResult.pinStatus, options: options)
                }

            case "sim":
                PartSimulatorView(partId: part.id)

            case "code":
                let exConnections = part.wiring.first?.connections ?? [:]
                let safeIdx = min(selectedCodeIdx, max(0, part.code.count - 1))
                if let sample = part.code[safe: safeIdx] {
                    let adapted = CodePinEngine.codeForWiring(code: sample.code, example: exConnections, mine: connections)
                    AurixCard {
                        if part.code.count > 1 {
                            Picker("Example", selection: $selectedCodeIdx) {
                                ForEach(Array(part.code.enumerated()), id: \.offset) { idx, item in
                                    Text(item.title).tag(idx)
                                }
                            }
                            .pickerStyle(.segmented)
                        }
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(sample.filename).font(.caption.bold()).foregroundStyle(c.accent)
                                if !sample.libraries.isEmpty {
                                    Text("Libraries: \(sample.libraries.joined(separator: ", "))").font(.caption2).foregroundStyle(c.muted)
                                }
                            }
                            Spacer()
                            Button(copied ? "Copied" : "Copy") {
                                UIPasteboard.general.string = adapted.code
                                copied = true
                            }
                            .buttonStyle(.borderedProminent)
                        }
                        if !adapted.changed.isEmpty {
                            Text("Auto-remapped pins: " + adapted.changed.map { "\($0.name): \($0.from)->\($0.to)" }.joined(separator: ", "))
                                .font(.caption2.bold()).foregroundStyle(c.green)
                        }
                        if !adapted.unwired.isEmpty {
                            Text("Still keeping guide default for: \(adapted.unwired.joined(separator: ", "))")
                                .font(.caption2).foregroundStyle(c.yellow)
                        }
                        ScrollView(.horizontal, showsIndicators: true) {
                            Text(adapted.code)
                                .font(.system(.caption2, design: .monospaced))
                                .padding(10)
                        }
                        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 10))
                        ForEach(sample.explain, id: \.self) { exLine in
                            Text("• \(exLine)").font(.caption2).foregroundStyle(c.muted)
                        }
                    }
                }

            case "mistakes":
                AurixCard {
                    Text("Common Pitfalls").font(.headline)
                    ForEach(part.mistakes, id: \.mistake) { m in
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Mistake: \(m.mistake)").font(.caption.weight(.bold)).foregroundStyle(c.red)
                            Text("Fix: \(m.fix)").font(.caption2).foregroundStyle(c.green)
                        }
                    }
                    if !mistakes.isEmpty {
                        Divider()
                        Text("Try Interactive Mistakes on 3D Model").font(.subheadline.weight(.bold))
                        ForEach(mistakes) { demo in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(demo.title).font(.caption.weight(.bold)).foregroundStyle(c.yellow)
                                Text(demo.why).font(.caption2).foregroundStyle(c.soft)
                                HStack {
                                    Button("Load mistake") {
                                        connections = demo.connections
                                        options = demo.options
                                        dualEsp32 = true
                                        studioTab = "wire"
                                    }
                                    .font(.caption2.bold()).buttonStyle(.bordered)
                                    Button("Reset clean") {
                                        if let base = part.wiring.first {
                                            connections = base.connections
                                            options = base.options ?? [:]
                                        }
                                    }
                                    .font(.caption2.bold()).buttonStyle(.bordered)
                                }
                            }
                            .padding(8)
                            .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                        }
                    }
                }

            case "tracks":
                AurixCard {
                    Text("Used in Tracks").font(.headline)
                    if part.usedIn.isEmpty {
                        Text("Included in foundation kit and general utilities.").font(.caption).foregroundStyle(c.muted)
                    } else {
                        ForEach(part.usedIn, id: \.trackId) { u in
                            let tr = store.content.tracks.first { $0.id == u.trackId }
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text("Track \(u.trackId): \(tr?.name ?? "")").font(.caption.weight(.bold))
                                    Spacer()
                                    if let plan = store.content.pinPlans.first(where: { $0.trackId == u.trackId })?.parts.first(where: { $0.partId == part.id }) {
                                        Button("Load Track Pin Plan") {
                                            connections = plan.connections
                                            options = plan.options ?? [:]
                                            dualEsp32 = true
                                            studioTab = "wire"
                                        }
                                        .font(.caption2.bold())
                                    }
                                }
                                Text(u.role).font(.caption2).foregroundStyle(c.soft)
                            }
                            .padding(8)
                            .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                        }
                    }
                }

            default:
                EmptyView()
            }
        }
        .onAppear { initDefaultsIfNeeded() }
    }

    private func tabChip(_ id: String, _ title: String) -> some View {
        Button(title) { studioTab = id }
            .font(.caption.weight(.bold))
            .padding(.horizontal, 12).padding(.vertical, 7)
            .foregroundStyle(studioTab == id ? .white : c.soft)
            .background(studioTab == id ? c.blue : c.surfaceElevated, in: Capsule())
            .buttonStyle(.plain)
    }
}

// MARK: - Full Multi-Part 3D System Bench (with Breadboard Rails, Divider Options, Undo, Tap-to-Wire, 2D PNG, Blueprints, Serial)
public struct SystemBenchView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore

    @State private var benchParts: [SystemPartInstance] = []
    @State private var env = SystemEnvironment()
    @State private var selectedMarker: String?
    @State private var showBreadboard = true
    @State private var benchTab = "modules"
    @State private var pendingTapSource: String?
    @State private var undoParts: [SystemPartInstance]?
    @State private var undoMessage: String?
    @State private var blueprintInput = ""
    @State private var statusBanner: String?

    public init(store: AurixStore) {
        self.store = store
    }

    private func ensureSeeded() {
        if benchParts.isEmpty {
            benchParts = SystemBenchEngine.createTrackPreset(trackId: 1, content: store.content)
        }
    }

    private func saveUndoState(_ msg: String) {
        undoParts = benchParts
        undoMessage = msg
    }

    public var body: some View {
        let result = SystemBenchEngine.analyze(parts: benchParts, env: env, content: store.content)
        let bom = SystemBenchEngine.estimateBom(parts: benchParts, result: result, env: env, content: store.content)
        let dividers = DividerSpecEngine.activeDividers(for: benchParts)
        let guideMap = Dictionary(uniqueKeysWithValues: store.content.parts.map { ($0.id, $0) })

        VStack(alignment: .leading, spacing: 12) {
            AurixSceneKitView(
                benchParts: benchParts,
                benchResult: result,
                benchPartGuides: guideMap,
                selectedMarkerId: selectedMarker,
                showBreadboard: showBreadboard,
                pendingTapSource: pendingTapSource,
                onToggleBreadboard: { showBreadboard.toggle() },
                onSelectMarker: { selectedMarker = $0 },
                onTapEsp32Pin: { ref in
                    pendingTapSource = (pendingTapSource == ref ? nil : ref)
                },
                onTapPartPin: { instId, pinId in
                    if let src = pendingTapSource,
                       let idx = benchParts.firstIndex(where: { $0.id == instId }) {
                        benchParts[idx].connections[pinId] = src
                        pendingTapSource = nil
                    } else {
                        selectedMarker = instId
                    }
                },
                onEmptyTap: {
                    pendingTapSource = nil
                    selectedMarker = nil
                }
            )

            if let undoMessage, let undoParts {
                HStack {
                    Text(undoMessage).font(.caption.weight(.semibold))
                    Spacer()
                    Button("Undo") {
                        benchParts = undoParts
                        self.undoMessage = nil
                        self.undoParts = nil
                    }
                    .font(.caption.bold())
                }
                .padding(10)
                .background(c.blue.opacity(0.18), in: RoundedRectangle(cornerRadius: 10))
            }

            if let statusBanner {
                Text(statusBanner).font(.caption.weight(.semibold)).foregroundStyle(c.accent)
            }

            AurixCard {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        Button("4-Part Starter") {
                            saveUndoState("Loaded 4-part starter preset")
                            let ids = ["hcsr04", "oled", "buzzer", "sg90"]
                            benchParts = ids.map { SystemBenchEngine.createBlankInstance(partId: $0, existing: [], content: store.content) }
                            benchParts = SystemBenchEngine.autoRoute(parts: benchParts, env: env, content: store.content)
                        }
                        .buttonStyle(.borderedProminent)
                        ForEach(store.content.tracks) { tr in
                            Button("Track \(tr.id)") {
                                saveUndoState("Loaded Track \(tr.id)")
                                benchParts = SystemBenchEngine.createTrackPreset(trackId: tr.id, content: store.content)
                            }
                            .buttonStyle(.bordered)
                        }
                        Button("Auto-Route Pins") {
                            saveUndoState("Auto-routed pins")
                            benchParts = SystemBenchEngine.autoRoute(parts: benchParts, env: env, content: store.content)
                        }
                        .buttonStyle(.bordered)
                        Button("Clear") {
                            saveUndoState("Cleared bench")
                            benchParts = []
                        }
                        .buttonStyle(.bordered).tint(.red)
                    }
                    .font(.caption2.weight(.bold))
                }

                HStack {
                    Toggle("Wi-Fi On (locks ADC2)", isOn: $env.wifiOn).font(.caption)
                    Spacer()
                    Picker("Power", selection: $env.powerSource) {
                        Text("USB 5V").tag(BenchPowerSource.usb5v)
                        Text("External 5V").tag(BenchPowerSource.external5v)
                    }
                    .pickerStyle(.menu)
                }
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    benchTabChip("modules", "Modules (\(benchParts.count))")
                    benchTabChip("checks", "Checks (\(result.findings.count)) & BOM")
                    benchTabChip("diagram", "2D Schematic")
                    benchTabChip("serial", "Serial Monitor")
                    benchTabChip("saves", "Snapshots & Blueprints")
                }
            }

            switch benchTab {
            case "modules":
                AurixCard {
                    HStack {
                        Menu("+ Add Part to Bench") {
                            ForEach(store.content.parts.filter { $0.id != "esp32" && !$0.pins.isEmpty }) { p in
                                Button(p.name) {
                                    let inst = SystemBenchEngine.createBlankInstance(partId: p.id, existing: benchParts, content: store.content)
                                    benchParts.append(inst)
                                    selectedMarker = inst.id
                                }
                            }
                        }
                        .buttonStyle(.borderedProminent)
                        Spacer()
                        AurixPill(text: result.verdict.rawValue.uppercased(), tint: result.verdict == .errors ? c.red : c.green)
                    }
                }

                ForEach($benchParts) { $inst in
                    if let guide = guideMap[inst.partId] {
                        AurixCard {
                            HStack {
                                Button(inst.label) { selectedMarker = inst.id }
                                    .font(.headline).foregroundStyle(selectedMarker == inst.id ? c.accent : c.text)
                                Spacer()
                                Button("Remove") {
                                    saveUndoState("Removed \(inst.label)")
                                    benchParts.removeAll { $0.id == inst.id }
                                }
                                .font(.caption2.bold()).foregroundStyle(c.red)
                            }
                            ForEach(guide.pins) { pin in
                                HStack {
                                    Text(pin.label).font(.caption.weight(.bold))
                                    Spacer()
                                    Picker(pin.label, selection: Binding(
                                        get: { inst.connections[pin.id] ?? "" },
                                        set: { inst.connections[pin.id] = $0 }
                                    )) {
                                        Text("Unwired").tag("")
                                        ForEach(store.content.pinOptions) { opt in Text(opt.label).tag(opt.ref) }
                                    }
                                    .pickerStyle(.menu)
                                }
                            }
                            ForEach(guide.wiringOptions) { opt in
                                Toggle(opt.label, isOn: Binding(
                                    get: { inst.options[opt.id] ?? (opt.default ?? false) },
                                    set: { inst.options[opt.id] = $0 }
                                ))
                                .font(.caption2)
                            }
                        }
                    }
                }

            case "checks":
                AurixCard {
                    Text("Hardware BOM & Safety Findings").font(.headline)
                    Text("Jumpers: \(bom.totalJumperWires) wires • Dividers built: \(dividers.count) • Breadboard rails needed: \(bom.needsBreadboardRails ? "Yes" : "No")")
                        .font(.caption).foregroundStyle(c.accent)
                    if result.findings.isEmpty {
                        Text("No electrical or pin conflicts detected!").font(.caption).foregroundStyle(c.green)
                    }
                    ForEach(result.findings) { f in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(f.title).font(.caption.weight(.bold))
                                    .foregroundStyle(f.severity == .error ? c.red : (f.severity == .warning ? c.yellow : c.blue))
                                Spacer()
                                if let fid = f.instanceId, benchParts.contains(where: { $0.id == fid }) {
                                    Button("Inspect in 3D") { selectedMarker = fid }
                                        .font(.caption2.bold())
                                }
                            }
                            Text(f.detail).font(.caption2).foregroundStyle(c.soft)
                        }
                        .padding(8)
                        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                    }
                }

            case "diagram":
                AurixCard {
                    SystemDiagram2DView(parts: benchParts, result: result)
                }

            case "serial":
                BleTcpSerialView()

            case "saves":
                AurixCard {
                    Text("Snapshots & Portable Blueprints").font(.headline)
                    HStack {
                        Button("Save Local Snapshot") {
                            store.saveBenchSnapshot(name: "Bench (\(benchParts.count) parts)", parts: benchParts, env: env)
                            statusBanner = "Saved snapshot locally."
                        }
                        .buttonStyle(.borderedProminent)
                        Button("Copy Share Token") {
                            let tok = BlueprintCodec.encodeToken(parts: benchParts, env: env)
                            UIPasteboard.general.string = tok
                            statusBanner = "Copied Base64URL blueprint token."
                        }
                        .buttonStyle(.bordered)
                        Button("Copy JSON") {
                            UIPasteboard.general.string = BlueprintCodec.exportPrettyJson(parts: benchParts, env: env)
                            statusBanner = "Copied JSON blueprint."
                        }
                        .buttonStyle(.bordered)
                    }
                    .font(.caption2.bold())

                    TextField("Paste JSON or ?bp= blueprint token to load...", text: $blueprintInput)
                        .textFieldStyle(.roundedBorder)
                    Button("Load Pasted Blueprint") {
                        if let decoded = BlueprintCodec.decode(blueprintInput) {
                            saveUndoState("Loaded pasted blueprint")
                            benchParts = decoded.parts
                            env = decoded.env
                            statusBanner = "Loaded \(decoded.parts.count) parts from blueprint."
                        } else {
                            statusBanner = "Invalid blueprint token or JSON."
                        }
                    }
                    .buttonStyle(.bordered)

                    Divider()
                    ForEach(store.snapshots) { snap in
                        HStack {
                            Button(snap.name) {
                                saveUndoState("Loaded \(snap.name)")
                                benchParts = snap.parts
                                env = snap.env
                            }
                            .font(.caption.weight(.bold))
                            Spacer()
                            Button("Delete") { store.deleteBenchSnapshot(snap.id) }
                                .font(.caption2).foregroundStyle(c.red)
                        }
                    }
                }

            default:
                EmptyView()
            }
        }
        .onAppear { ensureSeeded() }
    }

    private func benchTabChip(_ id: String, _ title: String) -> some View {
        Button(title) { benchTab = id }
            .font(.caption.weight(.bold))
            .padding(.horizontal, 12).padding(.vertical, 7)
            .foregroundStyle(benchTab == id ? .white : c.soft)
            .background(benchTab == id ? c.blue : c.surfaceElevated, in: Capsule())
            .buttonStyle(.plain)
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}

private struct TierAAboutSection: View {
    let part: PartGuide
    let content: AurixContentBundle
    @AppStorage("aurix-simple-mode") private var simpleMode = false
    @AppStorage("aurix-guide-locale") private var guideLocale = "en"
    @State private var hintLevels: [Int: Int] = [:]
    @State private var quizChoices: [Int: Int] = [:]
    @State private var quizSubmitted = false
    private let c = AurixPalette.lightPrecision

    var body: some View {
        let localized = (guideLocale == "hi" || guideLocale == "or") ? content.localizedGuides[guideLocale]?.parts[part.id] : nil
        let simple = content.simpleGuides[part.id]
        let ladders = content.hints[part.id] ?? []
        let quizItems = content.quizzes[part.id] ?? []
        let powerChecks = TierAEngines.powerChecklistForPart(part.id, content: content)
        let bestKey = "aurix-quiz-\(part.id)"
        let savedBest = UserDefaults.standard.object(forKey: bestKey) as? Int

        VStack(spacing: 12) {
            AurixCard {
                Picker("Language", selection: $guideLocale) {
                    Text("English").tag("en")
                    Text("हिन्दी").tag("hi")
                    Text("ଓଡ଼ିଆ").tag("or")
                }
                .pickerStyle(.segmented)

                if localized != nil {
                    Text(content.translationNote).font(.caption2).foregroundStyle(c.muted)
                } else if simple != nil {
                    Picker("Reading level", selection: $simpleMode) {
                        Text("Technical").tag(false)
                        Text("Simple").tag(true)
                    }
                    .pickerStyle(.segmented)
                }

                if let loc = localized {
                    Text(loc.what).font(.subheadline).foregroundStyle(c.soft)
                    Text("Why use it: \(loc.why)").font(.caption).foregroundStyle(c.muted)
                    if !loc.how.isEmpty {
                        Divider()
                        Text("Quick Steps").font(.subheadline.weight(.bold))
                        ForEach(Array(loc.how.enumerated()), id: \.offset) { idx, step in
                            Text("\(idx + 1). \(step)").font(.caption).foregroundStyle(c.soft)
                        }
                    }
                } else if simpleMode, let s = simple {
                    Text(s.what).font(.subheadline).foregroundStyle(c.soft)
                    Text("Why use it: \(s.why)").font(.caption).foregroundStyle(c.muted)
                    Text("Think of it like: \(s.comparison)").font(.caption).foregroundStyle(c.accent)
                    if !s.how.isEmpty {
                        Divider()
                        Text("Quick Steps").font(.subheadline.weight(.bold))
                        ForEach(Array(s.how.enumerated()), id: \.offset) { idx, step in
                            Text("\(idx + 1). \(step)").font(.caption).foregroundStyle(c.soft)
                        }
                    }
                } else {
                    Text(part.what).font(.subheadline).foregroundStyle(c.soft)
                    Text("Why use it: \(part.why)").font(.caption).foregroundStyle(c.muted)
                    if !part.how.isEmpty {
                        Divider()
                        Text("Bench Setup Steps").font(.subheadline.weight(.bold))
                        ForEach(Array(part.how.enumerated()), id: \.offset) { idx, step in
                            Text("\(idx + 1). \(step)").font(.caption).foregroundStyle(c.soft)
                        }
                    }
                }

                if !part.specs.isEmpty {
                    Divider()
                    ForEach(part.specs, id: \.label) { sp in
                        HStack {
                            Text(sp.label).font(.caption).foregroundStyle(c.muted)
                            Spacer()
                            Text(sp.value).font(.caption.weight(.bold))
                        }
                    }
                }

                if !part.tryThis.isEmpty {
                    Divider()
                    Text("Try This Checklist").font(.subheadline.weight(.bold))
                    ForEach(Array(part.tryThis.enumerated()), id: \.offset) { idx, t in
                        let ladder = ladders[safe: idx]
                        let shown = hintLevels[idx] ?? 0
                        let heading = localized?.taskTitles[safe: idx] ?? t.title
                        VStack(alignment: .leading, spacing: 3) {
                            Text("• \(heading): \(t.task)").font(.caption2).foregroundStyle(c.soft)
                            if let l = ladder, !l.hints.isEmpty {
                                ForEach(0..<min(shown, l.hints.count), id: \.self) { h in
                                    Text("Hint \(h + 1): \(l.hints[h])").font(.caption2).foregroundStyle(c.accent)
                                        .padding(.leading, 8)
                                }
                                if shown < l.hints.count {
                                    Button(shown == 0 ? "Need a hint?" : "Next hint (\(shown + 1)/\(l.hints.count))") {
                                        hintLevels[idx] = shown + 1
                                    }
                                    .font(.caption2.bold())
                                    .foregroundStyle(c.accent)
                                }
                            }
                        }
                    }
                }
            }

            if !powerChecks.isEmpty {
                AurixCard {
                    Text("Power-Up Safety Checklist").font(.subheadline.weight(.bold))
                    ForEach(powerChecks) { chk in
                        Text("☐ \(chk.title): \(chk.detail)").font(.caption2).foregroundStyle(c.soft)
                    }
                }
            }

            if !quizItems.isEmpty {
                AurixCard {
                    HStack {
                        Text("Concept Quiz").font(.subheadline.weight(.bold))
                        Spacer()
                        if let best = savedBest {
                            AurixPill(text: "Best \(best)/\(quizItems.count)", tint: c.green)
                        }
                    }
                    ForEach(Array(quizItems.enumerated()), id: \.offset) { qIdx, item in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(qIdx + 1). \(item.q)").font(.caption.bold())
                            ForEach(Array(item.options.enumerated()), id: \.offset) { oIdx, opt in
                                Button {
                                    if !quizSubmitted { quizChoices[qIdx] = oIdx }
                                } label: {
                                    HStack {
                                        Image(systemName: quizChoices[qIdx] == oIdx ? "largecircle.fill.circle" : "circle")
                                        Text(opt).font(.caption2)
                                        Spacer()
                                    }
                                    .padding(.vertical, 2)
                                    .foregroundStyle(quizChoices[qIdx] == oIdx ? c.accent : c.soft)
                                }
                                .buttonStyle(.plain)
                            }
                            if quizSubmitted {
                                let ok = quizChoices[qIdx] == item.answer
                                Text(ok ? "Correct — \(item.explain)" : "Answer: \(item.options[safe: item.answer] ?? "") — \(item.explain)")
                                    .font(.caption2)
                                    .foregroundStyle(ok ? c.green : c.red)
                            }
                        }
                    }
                    HStack {
                        Button("Check quiz") {
                            quizSubmitted = true
                            let score = quizItems.indices.filter { quizChoices[$0] == quizItems[$0].answer }.count
                            if score > (savedBest ?? -1) {
                                UserDefaults.standard.set(score, forKey: bestKey)
                            }
                        }
                        .disabled(quizChoices.count < quizItems.count || quizSubmitted)
                        .buttonStyle(.borderedProminent)
                        if quizSubmitted {
                            Button("Retry") {
                                quizChoices = [:]
                                quizSubmitted = false
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                }
            }

            NativeAskAndErrorCard(part: part, content: content)
        }
    }
}

private struct NativeAskAndErrorCard: View {
    let part: PartGuide
    let content: AurixContentBundle
    @State private var errText = ""
    @State private var errReply: String?
    private let c = AurixPalette.lightPrecision

    var body: some View {
        AurixCard {
            Text("Ask the guide & Error explainer").font(.subheadline.weight(.bold))
            Text(AurixAiClient.unavailableCopy)
                .font(.caption2)
                .foregroundStyle(c.muted)

            Divider()
            TextField("Paste compile/upload/serial error", text: $errText)
                .textFieldStyle(.roundedBorder)
                .font(.caption)
            Button("Check error patterns") {
                if let hit = TierAEngines.matchErrorPattern(errText, content: content) {
                    errReply = "\(hit.title): \(hit.cause)\n• " + hit.fixes.joined(separator: "\n• ")
                } else {
                    errReply = AurixAiClient.unavailableCopy
                }
            }
            .disabled(errText.trimmingCharacters(in: .whitespacesAndNewlines).count < 4)
            .buttonStyle(.bordered)
            if let errReply {
                Text(errReply).font(.caption2).foregroundStyle(c.soft)
            }
        }
    }
}
