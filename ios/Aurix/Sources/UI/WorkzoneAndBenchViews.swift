import AurixCore
import Combine
import SwiftUI

public enum WorkzoneMode: String, CaseIterable, Identifiable {
    case library = "Parts (19)"
    case bench = "3D Bench"
    case resistor = "Resistor"
    case gpio = "GPIO"
    case serial = "Serial"
    case scanner = "Scanner"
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
        _mode = mode
        _selectedPartId = selectedPartId
    }

    public var body: some View {
        VStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(WorkzoneMode.allCases) { item in
                        Button {
                            hapticTap()
                            selectedPartId = nil
                            mode = item
                        } label: {
                            Text(item.rawValue)
                                .font(.caption.bold())
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .background(mode == item && selectedPartId == nil ? c.accent : c.paper2)
                                .foregroundStyle(mode == item && selectedPartId == nil ? Color.white : c.soft)
                                .clipShape(Capsule())
                                .overlay(Capsule().stroke(c.line, lineWidth: 1))
                        }
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
            }
            .background(c.paper)

            Divider().background(c.line)

            if let pid = selectedPartId, let part = store.content.parts.first(where: { $0.id == pid }) {
                PartStudioView(store: store, part: part, onBack: { selectedPartId = nil })
            } else {
                switch mode {
                case .library:
                    PartLibraryListView(
                        store: store,
                        categoryFilter: $categoryFilter,
                        query: $query,
                        onOpenPart: { selectedPartId = $0 }
                    )
                case .bench:
                    SystemBenchView(store: store)
                case .resistor:
                    ResistorAndDividerView()
                case .gpio:
                    GpioAtlasView(store: store)
                case .serial:
                    BleTcpSerialView()
                case .scanner:
                    CameraScannerView(store: store, onOpenPart: { selectedPartId = $0 })
                }
            }
        }
        .background(c.paper.ignoresSafeArea())
    }
}

private struct PartLibraryListView: View {
    @Environment(\.aurix) private var c
    let store: AurixStore
    @Binding var categoryFilter: String
    @Binding var query: String
    let onOpenPart: (String) -> Void

    var body: some View {
        let categories = ["all"] + Array(store.content.categoryLabels.keys.sorted())
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let filtered = store.content.parts.filter { p in
            let catOk = categoryFilter == "all" || p.category == categoryFilter
            let qOk = q.isEmpty || p.name.lowercased().contains(q) || p.tagline.lowercased().contains(q) || p.short.lowercased().contains(q)
            return catOk && qOk
        }

        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("Hardware Studio (\(store.content.parts.count) parts)", subtitle: "Inspect every module in SceneKit 3D, check wiring, and read verified code.")

                TextField("Search ESP32, OLED, HC-SR04, I2C...", text: $query)
                    .textFieldStyle(.roundedBorder)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(categories, id: \.self) { cat in
                            Button {
                                hapticTap()
                                categoryFilter = cat
                            } label: {
                                let label = cat == "all" ? "All" : (store.content.categoryLabels[cat] ?? cat)
                                Text(label)
                                    .font(.caption.bold())
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(categoryFilter == cat ? c.accent : c.paper2)
                                    .foregroundStyle(categoryFilter == cat ? .white : c.soft)
                                    .clipShape(Capsule())
                            }
                        }
                    }
                }

                ForEach(filtered) { p in
                    Button {
                        hapticTap()
                        onOpenPart(p.id)
                    } label: {
                        AurixCard(accentBar: p.id == "esp32" ? c.accent : nil) {
                            HStack {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(p.name).font(.headline).foregroundStyle(c.fg)
                                    Text(p.tagline).font(.caption).foregroundStyle(c.muted).multilineTextAlignment(.leading)
                                }
                                Spacer()
                                AurixBadge(store.content.categoryLabels[p.category] ?? p.category, tone: .blue)
                            }
                            HStack(spacing: 8) {
                                Text("\(p.pins.count) pins").font(.caption2).foregroundStyle(c.soft)
                                Text("•").foregroundStyle(c.muted)
                                Text("\(p.code.count) sample sketches").font(.caption2).foregroundStyle(c.soft)
                                Spacer()
                                Image(systemName: "cube.transparent")
                                    .foregroundStyle(c.blueText)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(16)
        }
    }
}

public struct PartStudioView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let part: PartGuide
    public let onBack: () -> Void

    @State private var selectedHotspotId: String?
    @State private var testConnections: [String: String] = [:]
    @State private var testOptions: [String: Bool] = [:]
    @State private var selectedCodeIdx = 0

    public init(store: AurixStore, part: PartGuide, onBack: @escaping () -> Void) {
        self.store = store
        self.part = part
        self.onBack = onBack
        if let firstEx = part.wiring.first {
            _testConnections = State(initialValue: firstEx.connections)
            _testOptions = State(initialValue: firstEx.options ?? [:])
        }
    }

    public var body: some View {
        let hotspots = store.content.hotspots[part.id] ?? []
        let wiringResult = WiringChecker.check(part: part, connections: testConnections, options: testOptions, content: store.content)
        let activeHotspot = hotspots.first(where: { $0.id == selectedHotspotId }) ?? hotspots.first

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Button {
                    onBack()
                } label: {
                    Label("All Parts", systemImage: "chevron.left")
                        .font(.subheadline.bold())
                }
                .buttonStyle(.bordered)

                SectionHeading(part.name, subtitle: part.tagline)

                AurixSceneKitView(
                    darkTheme: store.darkTheme,
                    singlePartId: part.id,
                    singleHotspots: hotspots,
                    selectedMarkerId: selectedHotspotId,
                    onSelectMarker: { id in selectedHotspotId = id }
                )
                .frame(height: 290)

                if !hotspots.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(hotspots) { h in
                                Button(h.label) {
                                    hapticTap()
                                    selectedHotspotId = h.id
                                }
                                .font(.caption.bold())
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background((selectedHotspotId ?? hotspots.first?.id) == h.id ? c.accent : c.paper2)
                                .foregroundStyle((selectedHotspotId ?? hotspots.first?.id) == h.id ? .white : c.soft)
                                .clipShape(Capsule())
                            }
                        }
                    }
                    if let h = activeHotspot {
                        AurixCard(accentBar: c.accent) {
                            Text(h.label).font(.headline).foregroundStyle(c.fg)
                            Text(h.text).font(.caption).foregroundStyle(c.soft)
                        }
                    }
                }

                AurixCard {
                    Text("What & Why").font(.headline).foregroundStyle(c.fg)
                    Text(part.what).font(.caption).foregroundStyle(c.soft)
                    Text(part.why).font(.caption).foregroundStyle(c.muted)
                }

                if !part.specs.isEmpty {
                    AurixCard {
                        Text("Electrical Specs").font(.headline).foregroundStyle(c.fg)
                        ForEach(Array(part.specs.enumerated()), id: \.offset) { _, s in
                            HStack {
                                Text(s.label).font(.caption).foregroundStyle(c.muted)
                                Spacer()
                                Text(s.value).font(.system(size: 12, weight: .semibold, design: .monospaced)).foregroundStyle(c.fg)
                            }
                        }
                    }
                }

                if !part.pins.isEmpty {
                    AurixCard(accentBar: verdictColor(wiringResult.verdict)) {
                        HStack {
                            Text("Interactive Pinout & Safety Check").font(.headline).foregroundStyle(c.fg)
                            Spacer()
                            AurixBadge(wiringResult.verdict.rawValue.uppercased(), tone: verdictTone(wiringResult.verdict))
                        }

                        if let firstEx = part.wiring.first {
                            Button("Load Recommended Wiring") {
                                testConnections = firstEx.connections
                                testOptions = firstEx.options ?? [:]
                            }
                            .buttonStyle(.bordered)
                        }

                        ForEach(part.pins) { pin in
                            VStack(alignment: .leading, spacing: 4) {
                                HStack {
                                    Text("\(pin.label) (\(pin.role))").font(.caption.bold()).foregroundStyle(c.fg)
                                    Spacer()
                                    if pin.role != "none" && pin.role != "contact" {
                                        Picker(pin.label, selection: Binding(
                                            get: { testConnections[pin.id] ?? "" },
                                            set: { newVal in
                                                if newVal.isEmpty { testConnections.removeValue(forKey: pin.id) }
                                                else { testConnections[pin.id] = newVal }
                                            }
                                        )) {
                                            Text("Unwired").tag("")
                                            ForEach(store.content.pinOptions) { opt in
                                                Text(opt.label).tag(opt.ref)
                                            }
                                        }
                                        .pickerStyle(.menu)
                                    }
                                }
                                Text(pin.does).font(.caption2).foregroundStyle(c.muted)
                            }
                            .padding(.vertical, 2)
                        }

                        ForEach(part.wiringOptions) { opt in
                            Toggle(opt.label, isOn: Binding(
                                get: { testOptions[opt.id] ?? (opt.default ?? false) },
                                set: { testOptions[opt.id] = $0 }
                            ))
                            .font(.caption)
                        }

                        ForEach(wiringResult.findings) { f in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(f.title).font(.caption.bold())
                                    .foregroundStyle(f.severity == .error ? c.redText : (f.severity == .warning ? c.yellowText : c.blueText))
                                Text(f.detail).font(.caption2).foregroundStyle(c.soft)
                                if let fix = f.fix {
                                    Text("Fix: \(fix)").font(.caption2.bold()).foregroundStyle(c.greenText)
                                }
                            }
                            .padding(.top, 4)
                        }
                    }
                }

                if !part.code.isEmpty {
                    let safeIdx = min(selectedCodeIdx, part.code.count - 1)
                    let sample = part.code[safeIdx]
                    AurixCard {
                        HStack {
                            Text("Starter Code").font(.headline).foregroundStyle(c.fg)
                            Spacer()
                            ShareLink(item: sample.code) {
                                Label("Share", systemImage: "square.and.arrow.up")
                                    .font(.caption.bold())
                            }
                        }
                        if part.code.count > 1 {
                            Picker("Sample", selection: $selectedCodeIdx) {
                                ForEach(Array(part.code.enumerated()), id: \.offset) { idx, cItem in
                                    Text(cItem.title).tag(idx)
                                }
                            }
                            .pickerStyle(.segmented)
                        }
                        Text(sample.code)
                            .font(.system(size: 11, design: .monospaced))
                            .foregroundStyle(c.greenText)
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(c.paper)
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                    }
                }

                if !part.safety.isEmpty || !part.mistakes.isEmpty {
                    AurixCard(accentBar: c.red) {
                        Text("Safety & Common Mistakes").font(.headline).foregroundStyle(c.redText)
                        ForEach(part.safety, id: \.self) { s in
                            Text("• \(s)").font(.caption).foregroundStyle(c.soft)
                        }
                        ForEach(Array(part.mistakes.enumerated()), id: \.offset) { _, m in
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Mistake: \(m.mistake)").font(.caption.bold()).foregroundStyle(c.yellowText)
                                Text("Fix: \(m.fix)").font(.caption2).foregroundStyle(c.soft)
                            }
                            .padding(.top, 4)
                        }
                    }
                }
            }
            .padding(16)
        }
    }

    private func verdictColor(_ v: WiringVerdict) -> Color {
        switch v {
        case .ok: c.green
        case .warnings: c.yellow
        case .errors: c.red
        case .incomplete: c.accent
        }
    }

    private func verdictTone(_ v: WiringVerdict) -> BadgeTone {
        switch v {
        case .ok: .green
        case .warnings: .yellow
        case .errors: .red
        case .incomplete: .blue
        }
    }
}

public struct SystemBenchView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore

    @State private var parts: [SystemPartInstance] = []
    @State private var env = SystemEnvironment(wifiOn: true, powerSource: .usb5v)
    @State private var selectedInstanceId: String?
    @State private var addPartId = "hcsr04"
    @State private var snapshotName = ""
    @State private var initialized = false

    public init(store: AurixStore) {
        self.store = store
    }

    public var body: some View {
        let result = SystemBenchEngine.analyze(parts: parts, env: env, content: store.content)
        let bom = SystemBenchEngine.estimateBom(parts: parts, result: result, env: env, content: store.content)

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                SectionHeading("3D Multi-Part System Bench", subtitle: "Connect real hardware modules around ESP32, detect pin conflicts, and verify GPIO usability in 3D.")

                AurixSceneKitView(
                    darkTheme: store.darkTheme,
                    benchParts: parts,
                    benchResult: result,
                    selectedMarkerId: selectedInstanceId,
                    onSelectMarker: { id in selectedInstanceId = id }
                )
                .frame(height: 310)

                AurixCard(accentBar: benchBarColor(result.verdict)) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("System Verdict: \(result.verdict.rawValue.uppercased())")
                                .font(.headline)
                                .foregroundStyle(c.fg)
                            Text("GPIO used: \(result.usedGpios.count)/\(result.usableGpioCount) • USB: \(result.power.esp32Ma + result.power.fiveVoltMa + result.power.threeThreeVoltMa)/\(result.power.usbLimitMa) mA")
                                .font(.caption)
                                .foregroundStyle(c.muted)
                        }
                        Spacer()
                        AurixBadge(result.verdict.rawValue.uppercased(), tone: benchTone(result.verdict))
                    }

                    HStack {
                        Toggle("Wi-Fi active (blocks ADC2)", isOn: $env.wifiOn)
                            .font(.caption)
                    }
                    Picker("Power Supply", selection: $env.powerSource) {
                        Text("USB 5V (500 mA)").tag(BenchPowerSource.usb5v)
                        Text("External 5V Buck").tag(BenchPowerSource.external5v)
                    }
                    .pickerStyle(.segmented)

                    HStack(spacing: 8) {
                        Button("Auto-Route Safe") {
                            hapticTap()
                            parts = SystemBenchEngine.autoRoute(parts: parts, env: env, content: store.content)
                        }
                        .buttonStyle(.borderedProminent)
                        Button("Clear") {
                            hapticTap()
                            parts = []
                            selectedInstanceId = nil
                        }
                        .buttonStyle(.bordered)
                    }
                    .padding(.top, 4)
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(store.content.pinPlans) { plan in
                            Button("Track \(plan.trackId)") {
                                hapticTap()
                                parts = SystemBenchEngine.createTrackPreset(trackId: plan.trackId, content: store.content)
                                selectedInstanceId = parts.first?.id
                            }
                            .font(.caption.bold())
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(c.paper2)
                            .foregroundStyle(c.blueText)
                            .clipShape(Capsule())
                            .overlay(Capsule().stroke(c.line, lineWidth: 1))
                        }
                    }
                }

                AurixCard {
                    Text("Add Component to Bench").font(.headline).foregroundStyle(c.fg)
                    HStack {
                        Picker("Part", selection: $addPartId) {
                            ForEach(SystemBenchEngine.benchPartIds, id: \.self) { pid in
                                Text(store.content.partNames[pid] ?? pid).tag(pid)
                            }
                        }
                        .pickerStyle(.menu)
                        Spacer()
                        Button("Add Part") {
                            hapticTap()
                            let inst = SystemBenchEngine.createBlankInstance(partId: addPartId, existing: parts, content: store.content)
                            parts.append(inst)
                            selectedInstanceId = inst.id
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }

                ForEach(parts) { inst in
                    let guide = store.content.parts.first(where: { $0.id == inst.partId })
                    let partVerdict = result.partResults[inst.id]?.verdict ?? .incomplete
                    AurixCard(accentBar: selectedInstanceId == inst.id ? c.accent : benchBarColor(partVerdict)) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(inst.label).font(.headline).foregroundStyle(c.fg)
                                Text(guide?.name ?? inst.partId).font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            AurixBadge(partVerdict.rawValue.uppercased(), tone: benchTone(partVerdict))
                            Button(role: .destructive) {
                                parts.removeAll { $0.id == inst.id }
                            } label: {
                                Image(systemName: "trash")
                            }
                            .buttonStyle(.bordered)
                        }

                        if let pins = guide?.pins.filter({ $0.role != "none" && $0.role != "contact" }) {
                            ForEach(pins) { pin in
                                HStack {
                                    Text(pin.label).font(.caption.bold()).foregroundStyle(c.soft)
                                    Spacer()
                                    Picker(pin.label, selection: Binding(
                                        get: { inst.connections[pin.id] ?? "" },
                                        set: { newVal in
                                            guard let idx = parts.firstIndex(where: { $0.id == inst.id }) else { return }
                                            if newVal.isEmpty { parts[idx].connections.removeValue(forKey: pin.id) }
                                            else { parts[idx].connections[pin.id] = newVal }
                                        }
                                    )) {
                                        Text("Unwired").tag("")
                                        ForEach(store.content.pinOptions) { opt in
                                            Text(opt.label).tag(opt.ref)
                                        }
                                    }
                                    .pickerStyle(.menu)
                                }
                            }
                        }

                        if let opts = guide?.wiringOptions, !opts.isEmpty {
                            ForEach(opts) { opt in
                                Toggle(opt.label, isOn: Binding(
                                    get: { inst.options[opt.id] ?? (opt.default ?? false) },
                                    set: { newVal in
                                        guard let idx = parts.firstIndex(where: { $0.id == inst.id }) else { return }
                                        parts[idx].options[opt.id] = newVal
                                    }
                                ))
                                .font(.caption2)
                            }
                        }
                    }
                }

                if !result.findings.isEmpty {
                    AurixCard(accentBar: c.red) {
                        Text("Diagnostics & Conflicts (\(result.findings.count))").font(.headline).foregroundStyle(c.fg)
                        ForEach(result.findings) { f in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(f.title).font(.caption.bold())
                                    .foregroundStyle(f.severity == .error ? c.redText : (f.severity == .warning ? c.yellowText : c.blueText))
                                Text(f.detail).font(.caption2).foregroundStyle(c.soft)
                                if let fix = f.fix {
                                    Text("Fix: \(fix)").font(.caption2.bold()).foregroundStyle(c.greenText)
                                }
                            }
                            .padding(.vertical, 3)
                        }
                    }
                }

                AurixCard {
                    HStack {
                        Text("Hardware BOM & Wire Estimate").font(.headline).foregroundStyle(c.fg)
                        Spacer()
                        AurixBadge("\(bom.totalJumperWires) jumpers", tone: .blue)
                    }
                    ForEach(Array(bom.modules.enumerated()), id: \.offset) { _, m in
                        Text("• \(m.count)x \(m.label)").font(.caption).foregroundStyle(c.soft)
                    }
                    Text("Signals: \(bom.signalWires) • Power/GND: \(bom.powerGroundWires)").font(.caption2).foregroundStyle(c.muted)
                    ForEach(Array(bom.resistorPairs.enumerated()), id: \.offset) { _, r in
                        Text("Divider (\(r.0)): \(r.1)").font(.caption2.bold()).foregroundStyle(c.yellowText)
                    }
                    if bom.needsExternal5vSupply {
                        Text("External 5V regulator recommended (high 5V load or USB overload).").font(.caption2.bold()).foregroundStyle(c.redText)
                    }
                }

                AurixCard {
                    HStack {
                        Text("Conflict-Free ESP32 Sketch").font(.headline).foregroundStyle(c.fg)
                        Spacer()
                        ShareLink(item: result.starterCode) {
                            Label("Export .ino", systemImage: "square.and.arrow.up")
                                .font(.caption.bold())
                        }
                    }
                    Text(result.starterCode)
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(c.greenText)
                        .padding(10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(c.paper)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                }

                AurixCard {
                    Text("Offline Bench Snapshots").font(.headline).foregroundStyle(c.fg)
                    HStack {
                        TextField("Snapshot name", text: $snapshotName).textFieldStyle(.roundedBorder)
                        Button("Save") {
                            store.saveBenchSnapshot(name: snapshotName, parts: parts, env: env)
                            snapshotName = ""
                        }
                        .buttonStyle(.borderedProminent)
                    }
                    ForEach(store.snapshots) { snap in
                        HStack {
                            Button("\(snap.name) (\(snap.parts.count) parts)") {
                                parts = snap.parts
                                env = snap.env
                            }
                            .font(.caption.bold())
                            Spacer()
                            Button(role: .destructive) {
                                store.deleteBenchSnapshot(snap.id)
                            } label: {
                                Image(systemName: "trash")
                            }
                        }
                    }
                }
            }
            .padding(16)
        }
        .onAppear {
            if !initialized {
                initialized = true
                if parts.isEmpty {
                    parts = SystemBenchEngine.createTrackPreset(trackId: 1, content: store.content)
                    selectedInstanceId = parts.first?.id
                }
            }
        }
    }

    private func benchBarColor(_ v: WiringVerdict) -> Color {
        switch v {
        case .ok: c.green
        case .warnings: c.yellow
        case .errors: c.red
        case .incomplete: c.accent
        }
    }

    private func benchTone(_ v: WiringVerdict) -> BadgeTone {
        switch v {
        case .ok: .green
        case .warnings: .yellow
        case .errors: .red
        case .incomplete: .blue
        }
    }
}

public struct ResistorAndDividerView: View {
    @Environment(\.aurix) private var c
    @State private var fiveBand = false
    @State private var b1 = "brown"
    @State private var b2 = "black"
    @State private var b3 = "black"
    @State private var mult = "red"
    @State private var tol = "gold"

    @State private var vin = 5.0
    @State private var r1Ohms = 1000.0
    @State private var r2Ohms = 2000.0

    public init() {}

    public var body: some View {
        let decoded = ResistorEngine.decode(band1: b1, band2: b2, band3: fiveBand ? b3 : nil, multiplier: mult, tolerance: tol)
        let div = ResistorEngine.computeDivider(vin: vin, r1Ohms: r1Ohms, r2Ohms: r2Ohms)

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                SectionHeading("Resistor & 5V -> 3.3V Divider", subtitle: "Decode axial bands and protect 3.3 V ESP32 GPIO inputs.")

                AurixCard(accentBar: c.accent) {
                    Text("\(decoded.formatted)  (\(decoded.tolerance))")
                        .font(.system(size: 24, weight: .bold, design: .monospaced))
                        .foregroundStyle(c.fg)
                    HStack(spacing: 8) {
                        bandRect(b1)
                        bandRect(b2)
                        if fiveBand { bandRect(b3) }
                        bandRect(mult)
                        Spacer().frame(width: 10)
                        bandRect(tol)
                    }
                    .padding(10)
                    .frame(maxWidth: .infinity)
                    .background(Color(red: 0.85, green: 0.74, blue: 0.56))
                    .clipShape(RoundedRectangle(cornerRadius: 10))

                    Toggle("5-Band Precision Resistor", isOn: $fiveBand).font(.caption)

                    bandPicker("Band 1", selection: $b1, items: ResistorEngine.bands.filter { $0.digit != nil })
                    bandPicker("Band 2", selection: $b2, items: ResistorEngine.bands.filter { $0.digit != nil })
                    if fiveBand {
                        bandPicker("Band 3", selection: $b3, items: ResistorEngine.bands.filter { $0.digit != nil })
                    }
                    bandPicker("Multiplier", selection: $mult, items: ResistorEngine.bands.filter { $0.multiplier != nil })
                    bandPicker("Tolerance", selection: $tol, items: ResistorEngine.bands.filter { $0.tolerance != nil })
                }

                AurixCard(accentBar: div.safeForEsp32 ? c.green : c.red) {
                    HStack {
                        Text("Voltage Divider Safety").font(.headline).foregroundStyle(c.fg)
                        Spacer()
                        AurixBadge(div.safeForEsp32 ? "ESP32 SAFE (<=3.45V)" : "UNSAFE VOLTAGE", tone: div.safeForEsp32 ? .green : .red)
                    }
                    Text(String(format: "Vout = %.2f V  •  Current = %.2f mA", div.vout, div.currentMa))
                        .font(.system(size: 18, weight: .bold, design: .monospaced))
                        .foregroundStyle(div.safeForEsp32 ? c.greenText : c.redText)

                    HStack(spacing: 8) {
                        Button("1k + 2k (HC-SR04)") { r1Ohms = 1000; r2Ohms = 2000 }.buttonStyle(.bordered)
                        Button("10k + 20k (MQ-2)") { r1Ohms = 10000; r2Ohms = 20000 }.buttonStyle(.bordered)
                    }

                    VStack(alignment: .leading) {
                        Text(String(format: "Vin: %.1f V", vin)).font(.caption).foregroundStyle(c.muted)
                        Slider(value: $vin, in: 3.3...12.0, step: 0.1)
                        Text("R1 (Top): \(Int(r1Ohms)) Ohm").font(.caption).foregroundStyle(c.muted)
                        Slider(value: $r1Ohms, in: 330...47000, step: 100)
                        Text("R2 (Bottom): \(Int(r2Ohms)) Ohm").font(.caption).foregroundStyle(c.muted)
                        Slider(value: $r2Ohms, in: 330...47000, step: 100)
                    }
                }
            }
            .padding(16)
        }
    }

    private func bandPicker(_ title: String, selection: Binding<String>, items: [BandColorSpec]) -> some View {
        HStack {
            Text(title).font(.caption).foregroundStyle(c.muted)
            Spacer()
            Picker(title, selection: selection) {
                ForEach(items) { b in Text(b.label).tag(b.id) }
            }
            .pickerStyle(.menu)
        }
    }

    private func bandRect(_ id: String) -> some View {
        RoundedRectangle(cornerRadius: 3)
            .fill(bandSwiftColor(id))
            .frame(width: 16, height: 34)
            .overlay(RoundedRectangle(cornerRadius: 3).stroke(Color.black.opacity(0.25), lineWidth: 0.5))
    }

    private func bandSwiftColor(_ id: String) -> Color {
        switch id {
        case "black": .black
        case "brown": .brown
        case "red": .red
        case "orange": .orange
        case "yellow": .yellow
        case "green": .green
        case "blue": .blue
        case "violet": .purple
        case "grey": .gray
        case "white": .white
        case "gold": Color(red: 0.85, green: 0.68, blue: 0.2)
        default: Color(white: 0.78)
        }
    }
}

public struct GpioAtlasView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    @State private var filter = "all"

    public init(store: AurixStore) { self.store = store }

    public var body: some View {
        let items = store.content.gpioInfo.filter { g in
            switch filter {
            case "adc1": g.adc?.unit == 1
            case "strap": g.strapping
            case "input": g.inputOnly
            case "flash": g.flash
            default: true
            }
        }
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("ESP32-WROOM-32 GPIO Atlas", subtitle: "Every hardware pin with strapping, ADC1/ADC2 Wi-Fi rules, and SPI flash hazards.")
                HStack(spacing: 6) {
                    ForEach(["all", "adc1", "strap", "input", "flash"], id: \.self) { f in
                        Button(f.uppercased()) { filter = f }
                            .font(.caption.bold())
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(filter == f ? c.accent : c.paper2)
                            .foregroundStyle(filter == f ? .white : c.soft)
                            .clipShape(Capsule())
                    }
                }
                ForEach(items) { g in
                    AurixCard(accentBar: g.flash ? c.red : (g.strapping ? c.yellow : c.green)) {
                        HStack {
                            Text("GPIO \(g.gpio)").font(.system(size: 16, weight: .bold, design: .monospaced)).foregroundStyle(c.fg)
                            Spacer()
                            if g.flash { AurixBadge("FLASH DO NOT USE", tone: .red) }
                            else if g.strapping { AurixBadge("Strapping", tone: .yellow) }
                            else if g.adc?.unit == 1 { AurixBadge("ADC1 Wi-Fi Safe", tone: .green) }
                            else if g.adc?.unit == 2 { AurixBadge("ADC2 Wi-Fi Blocked", tone: .yellow) }
                            else if g.inputOnly { AurixBadge("Input Only", tone: .neutral) }
                            else { AurixBadge("Safe GPIO", tone: .blue) }
                        }
                        Text(GpioEngine.describeRef("GPIO\(g.gpio)", content: store.content))
                            .font(.caption).foregroundStyle(c.soft)
                    }
                }
            }
            .padding(16)
        }
    }
}

public struct BleTcpSerialView: View {
    @Environment(\.aurix) private var c
    @State private var service = BleTcpSerialService()
    @State private var cmdInput = "AT"

    public init() {}

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("BLE NUS & Wi-Fi TCP Serial", subtitle: "Connect wirelessly to ESP32 telemetry over CoreBluetooth Nordic UART, Wi-Fi TCP, or local loopback.")

                AurixCard(accentBar: service.connectedLabel != nil ? c.green : c.accent) {
                    Picker("Mode", selection: $service.mode) {
                        Text("Loopback").tag("loopback")
                        Text("Wi-Fi TCP").tag("tcp")
                        Text("BLE UART").tag("ble")
                    }
                    .pickerStyle(.segmented)

                    if let connected = service.connectedLabel {
                        HStack {
                            AurixBadge("Connected: \(connected)", tone: .green)
                            Spacer()
                            Button("Disconnect") { service.disconnect() }.buttonStyle(.bordered)
                        }
                    }

                    if service.mode == "tcp" {
                        HStack {
                            TextField("Host IP", text: $service.tcpHost).textFieldStyle(.roundedBorder)
                            TextField("Port", text: $service.tcpPort).textFieldStyle(.roundedBorder).frame(width: 72)
                            Button("Connect") { service.connectTcp() }.buttonStyle(.borderedProminent)
                        }
                    } else if service.mode == "ble" {
                        HStack {
                            Button(service.isScanningBle ? "Scanning..." : "Scan BLE") {
                                if service.isScanningBle { service.stopBleScan() } else { service.startBleScan() }
                            }
                            .buttonStyle(.borderedProminent)
                            if service.isScanningBle { ProgressView() }
                        }
                        ForEach(service.bleDevices) { d in
                            Button("\(d.name) (RSSI \(d.rssi))") {
                                service.connectBle(d.id)
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                }

                AurixCard {
                    HStack {
                        Text("Command Console").font(.headline).foregroundStyle(c.fg)
                        Spacer()
                        Button("Clear") { service.clearLog() }.font(.caption)
                    }
                    HStack(spacing: 6) {
                        Button("AT") { service.send("AT") }.buttonStyle(.bordered)
                        Button("PINOUT") { service.send("PINOUT") }.buttonStyle(.bordered)
                        Button("TEMP") { service.send("TEMP") }.buttonStyle(.bordered)
                    }
                    HStack {
                        TextField("Send command", text: $cmdInput).textFieldStyle(.roundedBorder)
                        Button("Send") {
                            service.send(cmdInput)
                            cmdInput = ""
                        }
                        .buttonStyle(.borderedProminent)
                    }
                    VStack(alignment: .leading, spacing: 3) {
                        ForEach(Array(service.lines.enumerated()), id: \.offset) { _, line in
                            Text(line)
                                .font(.system(size: 11, design: .monospaced))
                                .foregroundStyle(line.contains("ERR") ? c.redText : c.greenText)
                        }
                    }
                    .padding(10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(c.paper)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                }
            }
            .padding(16)
        }
    }
}

public struct CameraScannerView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let onOpenPart: (String) -> Void
    @State private var markingsQuery = "ESP32-WROOM-32"

    public init(store: AurixStore, onOpenPart: @escaping (String) -> Void) {
        self.store = store
        self.onOpenPart = onOpenPart
    }

    public var body: some View {
        let matches = OfflinePartScanner.match(query: markingsQuery, content: store.content)
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("Camera & IC Markings Scanner", subtitle: "Inspect chips with your iPhone camera and match IC text completely offline.")

                CameraPreviewView()
                    .frame(height: 220)
                    .clipShape(RoundedRectangle(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(c.accent, lineWidth: 1.5))

                TextField("Type silkscreen text (e.g. SSD1306, HC-SR04, RC522, SG90)", text: $markingsQuery)
                    .textFieldStyle(.roundedBorder)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(["ESP32", "SSD1306", "HC-SR04", "MFRC522", "MQ-2", "DHT11"], id: \.self) { sample in
                            Button(sample) { markingsQuery = sample }.buttonStyle(.bordered)
                        }
                    }
                }

                ForEach(matches) { m in
                    Button {
                        hapticTap()
                        onOpenPart(m.part.id)
                    } label: {
                        AurixCard(accentBar: c.green) {
                            HStack {
                                Text(m.part.name).font(.headline).foregroundStyle(c.fg)
                                Spacer()
                                AurixBadge("\(m.confidencePct)% match", tone: .green)
                            }
                            Text(m.part.recognitionHints).font(.caption).foregroundStyle(c.muted)
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(16)
        }
    }
}

