import AurixCore
import SwiftUI
import UIKit

public struct PartWiringDiagram2DView: View {
    @Environment(\.aurix) private var c
    public let part: PartGuide
    public let connections: [String: String]
    public let pinStatus: [String: PinStatus]
    public let options: [String: Bool]
    @State private var exportedImage: UIImage?
    @State private var showShare = false

    public init(part: PartGuide, connections: [String: String], pinStatus: [String: PinStatus], options: [String: Bool] = [:]) {
        self.part = part
        self.connections = connections
        self.pinStatus = pinStatus
        self.options = options
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("2D Vector Wiring Diagram").font(.subheadline.weight(.bold))
                Spacer()
                Button {
                    exportPng()
                } label: {
                    Label("Export PNG", systemImage: "square.and.arrow.up")
                        .font(.caption.weight(.bold))
                }
                .buttonStyle(.bordered)
            }

            diagramCanvas
                .frame(height: max(220, CGFloat(max(part.pins.count, 5)) * 34))
                .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(c.border))
        }
        .sheet(isPresented: $showShare) {
            if let img = exportedImage {
                PngActivitySheet(image: img)
            }
        }
    }

    @ViewBuilder
    private var diagramCanvas: some View {
        Canvas { ctx, size in
            let w = size.width
            let h = size.height
            let leftBox = CGRect(x: 16, y: 20, width: 102, height: h - 40)
            let rightBox = CGRect(x: w - 122, y: 20, width: 106, height: h - 40)
            ctx.fill(Path(roundedRect: leftBox, cornerRadius: 10), with: .color(.blue.opacity(0.14)))
            ctx.stroke(Path(roundedRect: leftBox, cornerRadius: 10), with: .color(.blue.opacity(0.6)), lineWidth: 1.5)
            ctx.fill(Path(roundedRect: rightBox, cornerRadius: 10), with: .color(.cyan.opacity(0.10)))
            ctx.stroke(Path(roundedRect: rightBox, cornerRadius: 10), with: .color(.cyan.opacity(0.55)), lineWidth: 1.5)

            ctx.draw(Text(part.short).font(.caption2.bold()), at: CGPoint(x: leftBox.midX, y: 34))
            ctx.draw(Text("ESP32 DevKit").font(.caption2.bold()), at: CGPoint(x: rightBox.midX, y: 34))

            let pins = part.pins
            for (i, pin) in pins.enumerated() {
                let y = 58 + CGFloat(i) * 30
                let targetRef = connections[pin.id] ?? ""
                let st = pinStatus[pin.id] ?? .unset
                let col: Color = switch st {
                case .error: .red
                case .warn: .orange
                case .ok: targetRef == "VIN" ? .red : (targetRef == "3V3" ? .orange : (targetRef == "GND" ? .gray : .cyan))
                case .unset: .gray.opacity(0.35)
                }

                let start = CGPoint(x: leftBox.maxX, y: y)
                let end = CGPoint(x: rightBox.minX, y: y)
                ctx.draw(Text(pin.label).font(.caption2.bold()), at: CGPoint(x: leftBox.maxX - 30, y: y))

                if !targetRef.isEmpty {
                    var wire = Path()
                    wire.move(to: start)
                    let midX = (start.x + end.x) * 0.5
                    wire.addCurve(to: end, control1: CGPoint(x: midX, y: start.y - 10), control2: CGPoint(x: midX, y: end.y + 10))
                    ctx.stroke(wire, with: .color(col), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))

                    // Divider indicator badge
                    if (part.id == "hcsr04" && pin.id == "ECHO" && options["echoDivider"] == true) ||
                        (part.id == "mq2" && pin.id == "AO" && options["aoDivider"] != false) {
                        let resRect = CGRect(x: midX - 18, y: y - 9, width: 36, height: 18)
                        ctx.fill(Path(roundedRect: resRect, cornerRadius: 4), with: .color(.yellow.opacity(0.9)))
                        ctx.draw(Text("DIV").font(.system(size: 8, weight: .black)), at: CGPoint(x: midX, y: y))
                    }
                    ctx.draw(Text(targetRef).font(.caption2.bold()), at: CGPoint(x: rightBox.minX + 36, y: y))
                } else {
                    ctx.draw(Text("—").font(.caption2), at: CGPoint(x: rightBox.minX + 36, y: y))
                }
            }
        }
    }

    @MainActor
    private func exportPng() {
        let renderer = ImageRenderer(content: diagramCanvas.frame(width: 480, height: max(260, CGFloat(part.pins.count) * 36)).background(Color(.systemBackground)))
        renderer.scale = 2.0
        if let img = renderer.uiImage {
            exportedImage = img
            showShare = true
        }
    }
}

public struct SystemDiagram2DView: View {
    @Environment(\.aurix) private var c
    public let parts: [SystemPartInstance]
    public let result: SystemResult
    @State private var exportedImage: UIImage?
    @State private var showShare = false

    public init(parts: [SystemPartInstance], result: SystemResult) {
        self.parts = parts
        self.result = result
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("2D Multi-Part Netlist Diagram").font(.subheadline.weight(.bold))
                Spacer()
                Button {
                    exportPng()
                } label: {
                    Label("Export PNG", systemImage: "square.and.arrow.up")
                        .font(.caption.weight(.bold))
                }
                .buttonStyle(.bordered)
            }

            schematicBody
                .frame(minHeight: CGFloat(max(220, parts.count * 76)))
                .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(c.border))
        }
        .sheet(isPresented: $showShare) {
            if let img = exportedImage {
                PngActivitySheet(image: img)
            }
        }
    }

    private var schematicBody: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Label("ESP32-WROOM-32 Core", systemImage: "cpu").font(.caption.weight(.bold)).foregroundStyle(c.blue)
                Spacer()
                Text("\(result.usedGpios.count) GPIOs wired • \(result.findings.filter { $0.severity == .error }.count) errors")
                    .font(.caption2).foregroundStyle(c.muted)
            }
            Divider()
            ForEach(parts) { inst in
                let hasErr = result.partResults[inst.id]?.verdict == .errors
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(inst.label).font(.caption.weight(.bold)).foregroundStyle(hasErr ? c.red : c.text)
                        Text(inst.partId).font(.caption2).foregroundStyle(c.muted)
                    }
                    .frame(width: 96, alignment: .leading)
                    VStack(alignment: .leading, spacing: 2) {
                        ForEach(inst.connections.sorted(by: { $0.key < $1.key }), id: \.key) { k, v in
                            Text("\(k)  ──▶  \(v.isEmpty ? "(unwired)" : v)")
                                .font(.system(.caption2, design: .monospaced))
                                .foregroundStyle(v.isEmpty ? c.muted : c.text)
                        }
                    }
                }
                .padding(8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background((hasErr ? c.red : c.blue).opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
            }
        }
        .padding(12)
    }

    @MainActor
    private func exportPng() {
        let renderer = ImageRenderer(content: schematicBody.frame(width: 460).background(Color(.systemBackground)))
        renderer.scale = 2.0
        if let img = renderer.uiImage {
            exportedImage = img
            showShare = true
        }
    }
}

private struct PngActivitySheet: UIViewControllerRepresentable {
    let image: UIImage
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [image], applicationActivities: nil)
    }
    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
