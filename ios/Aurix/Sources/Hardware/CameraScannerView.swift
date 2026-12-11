@preconcurrency import AVFoundation
import AurixCore
import SwiftUI

public struct CameraPreviewView: UIViewRepresentable {
    public init() {}

    public func makeUIView(context: Context) -> PreviewHostView {
        let view = PreviewHostView()
        view.startSession()
        return view
    }

    public func updateUIView(_ uiView: PreviewHostView, context: Context) {}

    public static func dismantleUIView(_ uiView: PreviewHostView, coordinator: ()) {
        uiView.stopSession()
    }
}

public final class PreviewHostView: UIView {
    private let session = AVCaptureSession()
    private var previewLayer: AVCaptureVideoPreviewLayer?

    override public func layoutSubviews() {
        super.layoutSubviews()
        previewLayer?.frame = bounds
    }

    func startSession() {
        guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized || AVCaptureDevice.authorizationStatus(for: .video) == .notDetermined else {
            return
        }
        if AVCaptureDevice.authorizationStatus(for: .video) == .notDetermined {
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                if granted {
                    Task { @MainActor in self?.configureCamera() }
                }
            }
        } else {
            configureCamera()
        }
    }

    private func configureCamera() {
        guard previewLayer == nil,
              let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let input = try? AVCaptureDeviceInput(device: device),
              session.canAddInput(input) else {
            return
        }
        session.beginConfiguration()
        session.sessionPreset = .medium
        session.addInput(input)
        session.commitConfiguration()

        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        layer.frame = bounds
        self.layer.addSublayer(layer)
        previewLayer = layer

        let s = session
        DispatchQueue.global(qos: .userInitiated).async {
            s.startRunning()
        }
    }

    func stopSession() {
        let s = session
        DispatchQueue.global(qos: .background).async {
            if s.isRunning { s.stopRunning() }
        }
    }
}

public struct ScanMatchItem: Identifiable, Sendable {
    public var id: String { part.id }
    public let part: PartGuide
    public let confidencePct: Int
    public let source: String
}

public enum OfflinePartScanner {
    public static func match(query: String, content: AurixContentBundle) -> [ScanMatchItem] {
        let words = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased().split(separator: " ").map(String.init)
        guard !words.isEmpty else { return [] }
        return content.parts.compactMap { p in
            let hay = ([p.id, p.name, p.short, p.tagline, p.recognitionHints] + p.aliases).joined(separator: " ").lowercased()
            let hits = words.filter { hay.contains($0) }
            guard !hits.isEmpty else { return nil }
            let bonus = words.contains(where: { $0 == p.id || $0 == p.short.lowercased() }) ? 30 : 0
            let pct = min(99, 45 + (hits.count * 50) / words.count + bonus)
            return ScanMatchItem(part: p, confidencePct: pct, source: "On-device markings & hints matcher")
        }
        .sorted { $0.confidencePct > $1.confidencePct }
    }
}

