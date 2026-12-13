import AurixCore
import PhotosUI
import SwiftUI
import UIKit

public struct ResistorAndDividerView: View {
    @Environment(\.aurix) private var c
    @State private var fiveBand = false
    @State private var band1 = "brown"
    @State private var band2 = "black"
    @State private var band3 = "black"
    @State private var multiplier = "red"
    @State private var tolerance = "gold"

    @State private var vin = "5.0"
    @State private var r1 = "1000"
    @State private var r2 = "2000"

    private let digitBands = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"]
    private let mulBands = ["silver", "gold", "black", "brown", "red", "orange", "yellow", "green", "blue"]
    private let tolBands = ["brown", "red", "green", "blue", "violet", "grey", "gold", "silver"]

    public init() {}

    private var decodedBandResult: (formatted: String, tolerance: String, rangeText: String) {
        let d = ResistorEngine.decode(band1: band1, band2: band2, band3: fiveBand ? band3 : nil, multiplier: multiplier, tolerance: tolerance)
        return (d.formatted, d.tolerance, "Tolerance band \(d.tolerance)")
    }

    public var body: some View {
        let dec = decodedBandResult
        let vinVal = Double(vin.replacingOccurrences(of: ",", with: ".")) ?? 5.0
        let r1Val = Double(r1) ?? 1000
        let r2Val = Double(r2) ?? 2000
        let div = ResistorEngine.computeDivider(vin: vinVal, r1Ohms: r1Val, r2Ohms: r2Val)

        VStack(alignment: .leading, spacing: 14) {
            AurixCard {
                HStack {
                    Text("Resistor Colour Decoder").font(.headline)
                    Spacer()
                    Picker("Bands", selection: $fiveBand) {
                        Text("4-band").tag(false)
                        Text("5-band").tag(true)
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 150)
                }

                VStack(alignment: .leading, spacing: 6) {
                    Text(dec.formatted).font(.title.weight(.bold)).foregroundStyle(c.accent)
                    Text("\(dec.tolerance) • Safe range: \(dec.rangeText)").font(.caption).foregroundStyle(c.muted)
                }

                bandPicker("Band 1 (1st digit)", selection: $band1, items: digitBands.filter { $0 != "black" })
                bandPicker("Band 2 (2nd digit)", selection: $band2, items: digitBands)
                if fiveBand {
                    bandPicker("Band 3 (3rd digit)", selection: $band3, items: digitBands)
                }
                bandPicker("Multiplier", selection: $multiplier, items: mulBands)
                bandPicker("Tolerance", selection: $tolerance, items: tolBands)
            }

            AurixCard {
                Text("Voltage Divider Calculator (GPIO 3.3 V Guard)").font(.headline)
                HStack(spacing: 8) {
                    Button("5V->3.3V (1k+2k)") { vin = "5.0"; r1 = "1000"; r2 = "2000" }.buttonStyle(.bordered)
                    Button("5V->3.3V (10k+20k)") { vin = "5.0"; r1 = "10000"; r2 = "20000" }.buttonStyle(.bordered)
                    Button("12V->3.0V (10k+3.3k)") { vin = "12.0"; r1 = "10000"; r2 = "3300" }.buttonStyle(.bordered)
                }
                .font(.caption2.bold())

                HStack {
                    VStack(alignment: .leading) {
                        Text("Vin (V)").font(.caption2).foregroundStyle(c.muted)
                        TextField("Vin", text: $vin).textFieldStyle(.roundedBorder).keyboardType(.decimalPad)
                    }
                    VStack(alignment: .leading) {
                        Text("R1 top (Ohm)").font(.caption2).foregroundStyle(c.muted)
                        TextField("R1", text: $r1).textFieldStyle(.roundedBorder).keyboardType(.numberPad)
                    }
                    VStack(alignment: .leading) {
                        Text("R2 bottom (Ohm)").font(.caption2).foregroundStyle(c.muted)
                        TextField("R2", text: $r2).textFieldStyle(.roundedBorder).keyboardType(.numberPad)
                    }
                }

                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Vout = \(String(format: "%.2f", div.vout)) V").font(.title3.weight(.bold))
                            .foregroundStyle(div.safeForEsp32 ? c.green : c.red)
                        Text(div.safeForEsp32 ? "Safe for ESP32 3.3 V GPIO (draw \(String(format: "%.2f", div.currentMa)) mA)" : "Too high — exceeds 3.3 V ESP32 GPIO ceiling")
                            .font(.caption).foregroundStyle(c.soft)
                    }
                    Spacer()
                    AurixPill(text: div.safeForEsp32 ? "ESP32 SAFE" : "OVER 3.3V", tint: div.safeForEsp32 ? c.green : c.red)
                }
            }
        }
    }

    private func bandPicker(_ title: String, selection: Binding<String>, items: [String]) -> some View {
        HStack {
            Text(title).font(.caption.weight(.semibold)).frame(width: 128, alignment: .leading)
            Picker(title, selection: selection) {
                ForEach(items, id: \.self) { b in Text(b.capitalized).tag(b) }
            }
            .pickerStyle(.menu)
            Spacer()
        }
    }
}

public struct GpioAtlasView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    @State private var query = ""
    @State private var filter = "all"

    public init(store: AurixStore) {
        self.store = store
    }

    public var body: some View {
        let gpios = store.content.gpioInfo.filter { g in
            let matchFilter: Bool = switch filter {
            case "adc1": g.adc?.unit == 1
            case "adc2": g.adc?.unit == 2
            case "i2c": g.i2cDefault != nil
            case "spi": g.vspi != nil
            case "avoid": g.flash || g.inputOnly || g.strapping
            default: true
            }
            if !matchFilter { return false }
            if query.isEmpty { return true }
            return "gpio\(g.gpio) \(g.notes.joined(separator: " ")) \(g.i2cDefault ?? "") \(g.vspi ?? "")".localizedCaseInsensitiveContains(query)
        }

        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text("ESP32-WROOM-32 Pin Safety Matrix (\(gpios.count) pins)").font(.headline)
                TextField("Filter GPIO number, ADC1, I2C, flash...", text: $query).textFieldStyle(.roundedBorder)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach([("all", "All"), ("adc1", "ADC1 (Wi-Fi Safe)"), ("adc2", "ADC2"), ("i2c", "I2C"), ("spi", "VSPI"), ("avoid", "Caution/Avoid")], id: \.0) { k, lbl in
                            Button(lbl) { filter = k }
                                .font(.caption2.weight(.bold))
                                .padding(.horizontal, 10).padding(.vertical, 6)
                                .background(filter == k ? c.blue : c.surfaceElevated, in: Capsule())
                                .foregroundStyle(filter == k ? .white : c.soft)
                        }
                    }
                }
            }

            ForEach(gpios) { g in
                AurixCard {
                    HStack {
                        Text("GPIO \(g.gpio)").font(.headline.monospacedDigit())
                        Spacer()
                        if g.flash { AurixPill(text: "SPI FLASH - DO NOT USE", tint: c.red) }
                        else if g.inputOnly { AurixPill(text: "Input only", tint: c.yellow) }
                        else if g.strapping { AurixPill(text: "Strapping", tint: c.yellow) }
                        else { AurixPill(text: "I/O OK", tint: c.green) }
                    }
                    HStack(spacing: 6) {
                        if let adc = g.adc { AurixPill(text: "ADC\(adc.unit) CH\(adc.channel)", tint: adc.unit == 1 ? c.green : c.yellow) }
                        if let i2c = g.i2cDefault { AurixPill(text: "I2C \(i2c.uppercased())", tint: c.blue) }
                        if let vspi = g.vspi { AurixPill(text: "VSPI \(vspi.uppercased())", tint: c.accent) }
                        if let touch = g.touch { AurixPill(text: "T\(touch)", tint: c.muted) }
                    }
                    if !g.notes.isEmpty {
                        Text(g.notes.joined(separator: " • ")).font(.caption2).foregroundStyle(c.muted)
                    }
                }
            }
        }
    }
}

public struct BleTcpSerialView: View {
    @Environment(\.aurix) private var c
    @State private var service = BleTcpSerialService()
    @State private var command = ""
    @State private var showExportSheet = false

    public init() {}

    public var body: some View {
        let issues = SerialAnalyzer.detectIssues(lines: service.lines)
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                HStack {
                    Text("Serial Telemetry Console").font(.headline)
                    Spacer()
                    if let conn = service.connectedLabel {
                        AurixPill(text: conn, tint: c.green)
                    } else {
                        AurixPill(text: service.mode.uppercased(), tint: c.blue)
                    }
                }

                Picker("Transport", selection: $service.mode) {
                    Text("Loopback").tag("loopback")
                    Text("Wi-Fi TCP").tag("tcp")
                    Text("BLE UART").tag("ble")
                }
                .pickerStyle(.segmented)

                HStack {
                    Text("Baud rate").font(.caption.weight(.semibold)).foregroundStyle(c.muted)
                    Spacer()
                    Picker("Baud", selection: $service.baudRate) {
                        Text("9600").tag(9600)
                        Text("115200").tag(115200)
                        Text("921600").tag(921600)
                    }
                    .pickerStyle(.menu)
                }

                if service.mode == "tcp" {
                    HStack {
                        TextField("192.168.4.1", text: $service.tcpHost).textFieldStyle(.roundedBorder)
                        TextField("23", text: $service.tcpPort).textFieldStyle(.roundedBorder).frame(width: 68)
                        Button(service.connectedLabel == nil ? "Connect" : "Drop") {
                            if service.connectedLabel == nil { service.connectTcp() } else { service.disconnect() }
                        }
                        .buttonStyle(.borderedProminent)
                    }
                } else if service.mode == "ble" {
                    HStack {
                        Button(service.isScanningBle ? "Stop Scan" : "Scan ESP32 BLE") {
                            if service.isScanningBle { service.stopBleScan() } else { service.startBleScan() }
                        }
                        .buttonStyle(.borderedProminent)
                        if service.connectedLabel != nil {
                            Button("Disconnect") { service.disconnect() }.buttonStyle(.bordered)
                        }
                    }
                    ForEach(service.bleDevices) { dev in
                        Button {
                            service.connectBle(dev.id)
                        } label: {
                            HStack {
                                Text(dev.name).font(.caption.weight(.bold))
                                Spacer()
                                Text("\(dev.rssi) dBm").font(.caption2).foregroundStyle(c.muted)
                            }
                            .padding(8)
                            .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            if !issues.isEmpty {
                AurixCard {
                    Text("Serial Issue Decoder (\(issues.count) alerts)").font(.subheadline.weight(.bold)).foregroundStyle(c.red)
                    ForEach(issues) { issue in
                        VStack(alignment: .leading, spacing: 3) {
                            HStack {
                                Text(issue.title).font(.caption.weight(.bold))
                                Spacer()
                                AurixPill(text: issue.severity.uppercased(), tint: issue.severity == "error" ? c.red : c.yellow)
                            }
                            Text(issue.detail).font(.caption2).foregroundStyle(c.soft)
                            Text("Fix: \(issue.fix)").font(.caption2.weight(.semibold)).foregroundStyle(c.green)
                        }
                        .padding(8)
                        .background(c.red.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                    }
                }
            }

            AurixCard {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        Button("AT") { service.send("AT") }.buttonStyle(.bordered)
                        Button("PINOUT") { service.send("PINOUT") }.buttonStyle(.bordered)
                        Button("TEMP") { service.send("TEMP") }.buttonStyle(.bordered)
                        Button("Sim Brownout") { service.injectSampleCrash("brownout") }.buttonStyle(.bordered).tint(.red)
                        Button("Sim Panic") { service.injectSampleCrash("panic") }.buttonStyle(.bordered).tint(.red)
                        Button("Sim ADC2") { service.injectSampleCrash("adc2") }.buttonStyle(.bordered).tint(.orange)
                    }
                    .font(.caption2.weight(.bold))
                }

                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 3) {
                        ForEach(Array(service.lines.enumerated()), id: \.offset) { _, line in
                            Text(line)
                                .font(.system(.caption2, design: .monospaced))
                                .foregroundStyle(line.contains("Brownout") || line.contains("Guru") ? c.red : c.text)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .padding(10)
                }
                .frame(height: 185)
                .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 10))

                HStack {
                    TextField("Send command...", text: $command).textFieldStyle(.roundedBorder)
                    Button("Send") {
                        service.send(command)
                        command = ""
                    }
                    .buttonStyle(.borderedProminent)
                }

                HStack {
                    Button("Clear Log") { service.clearLog() }.font(.caption.bold())
                    Spacer()
                    Button {
                        showExportSheet = true
                    } label: {
                        Label("Export Log", systemImage: "square.and.arrow.up").font(.caption.bold())
                    }
                }
            }
        }
        .sheet(isPresented: $showExportSheet) {
            SerialTextShareSheet(text: service.exportLogText())
        }
    }
}

public struct CameraScannerView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let onOpenPart: (String) -> Void
    @State private var controller = LiveCameraController()
    @State private var query = ""
    @State private var ocrText: [String] = []
    @State private var aiResult: GeminiScanResult?
    @State private var aiError: String?
    @State private var busy = false
    @State private var pickerItem: PhotosPickerItem?

    public init(store: AurixStore, onOpenPart: @escaping (String) -> Void) {
        self.store = store
        self.onOpenPart = onOpenPart
    }

    public var body: some View {
        let offlineMatches = OfflinePartScanner.match(query: query, content: store.content)
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text("Hardware Scanner (Live Camera + On-Device OCR + Gemini AI)").font(.headline)
                ZStack(alignment: .bottomTrailing) {
                    CameraPreviewView(controller: controller)
                        .frame(height: 220)
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                    HStack(spacing: 8) {
                        Button {
                            controller.toggleTorch()
                        } label: {
                            Image(systemName: controller.torchOn ? "flashlight.on.fill" : "flashlight.off.fill")
                                .padding(8).background(.ultraThinMaterial, in: Circle())
                        }
                        Button {
                            controller.flipCamera()
                        } label: {
                            Image(systemName: "arrow.triangle.2.circlepath.camera")
                                .padding(8).background(.ultraThinMaterial, in: Circle())
                        }
                        Button {
                            controller.captureStill()
                        } label: {
                            Label("Capture", systemImage: "camera.shutter.button")
                                .font(.caption.weight(.bold))
                                .padding(.horizontal, 12).padding(.vertical, 8)
                                .background(c.blue, in: Capsule())
                                .foregroundStyle(.white)
                        }
                    }
                    .padding(10)
                }

                HStack {
                    PhotosPicker(selection: $pickerItem, matching: .images) {
                        Label("Pick Photo from Library", systemImage: "photo.on.rectangle")
                            .font(.caption.weight(.bold))
                    }
                    .buttonStyle(.bordered)

                    Spacer()
                    if busy { ProgressView() }
                }

                if let msg = controller.statusMessage {
                    Text(msg).font(.caption2).foregroundStyle(c.yellow)
                }

                if !ocrText.isEmpty {
                    Text("Vision OCR detected text: \(ocrText.joined(separator: ", "))")
                        .font(.caption2.weight(.semibold)).foregroundStyle(c.accent)
                }

                if let res = aiResult {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text(res.partId.flatMap { store.content.partNames[$0] } ?? "Uncertain match")
                                .font(.subheadline.weight(.bold))
                            Spacer()
                            AurixPill(text: "AI \(res.confidence)", tint: c.green)
                        }
                        Text(res.reason).font(.caption).foregroundStyle(c.soft)
                        if let pid = res.partId {
                            Button("Open \(store.content.partShort[pid] ?? pid) in Part Studio") {
                                onOpenPart(pid)
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }
                    .padding(10)
                    .background(c.green.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
                }

                if let aiError {
                    Text(aiError).font(.caption2).foregroundStyle(c.yellow)
                }
            }

            AurixCard {
                Text("Offline PCB Markings & Keyword Matcher").font(.subheadline.weight(.bold))
                TextField("Type silkscreen text: e.g. HC-SR04, RC522, 0x3C, MQ2", text: $query)
                    .textFieldStyle(.roundedBorder)
                ForEach(offlineMatches) { m in
                    Button {
                        onOpenPart(m.part.id)
                    } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(m.part.name).font(.caption.weight(.bold)).foregroundStyle(c.text)
                                Text(m.part.tagline).font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            AurixPill(text: "\(m.confidencePct)%", tint: c.blue)
                        }
                        .padding(8)
                        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .onChange(of: controller.lastCapturedData) { _, data in
            if let data { Task { await analyzeImage(data) } }
        }
        .onChange(of: pickerItem) { _, newItem in
            guard let newItem else { return }
            Task {
                if let data = try? await newItem.loadTransferable(type: Data.self) {
                    await analyzeImage(data)
                }
            }
        }
    }

    @MainActor
    private func analyzeImage(_ data: Data) async {
        busy = true
        aiError = nil
        aiResult = nil
        let strings = await GeminiVisionService.recognizeTextOnDevice(data)
        ocrText = strings
        if !strings.isEmpty && query.isEmpty {
            query = strings.prefix(4).joined(separator: " ")
        }
        let key = store.geminiApiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        if !key.isEmpty {
            do {
                aiResult = try await GeminiVisionService.identifyPart(imageData: data, apiKey: key, parts: store.content.parts)
            } catch {
                aiError = error.localizedDescription
            }
        } else {
            aiError = "No Gemini API key configured — using offline Apple Vision OCR text extraction + local catalog match."
        }
        busy = false
    }
}

private struct SerialTextShareSheet: UIViewControllerRepresentable {
    let text: String
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [text], applicationActivities: nil)
    }
    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
