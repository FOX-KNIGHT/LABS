@preconcurrency import AVFoundation
import AurixCore
import Observation
import SwiftUI
import UIKit

@Observable
@MainActor
public final class LiveCameraController: NSObject {
    public var torchOn = false
    public var usingFront = false
    public var isAuthorized = false
    public var captureInProgress = false
    public var lastCapturedData: Data?
    public var statusMessage: String?

    fileprivate weak var hostView: PreviewHostView?

    public func toggleTorch() {
        torchOn.toggle()
        hostView?.setTorch(torchOn)
    }

    public func flipCamera() {
        usingFront.toggle()
        torchOn = false
        hostView?.switchCamera(front: usingFront)
    }

    public func captureStill() {
        guard !captureInProgress else { return }
        captureInProgress = true
        hostView?.capturePhoto { [weak self] data in
            Task { @MainActor in
                self?.captureInProgress = false
                self?.lastCapturedData = data
                if data == nil {
                    self?.statusMessage = "Camera still capture unavailable in Simulator — choose a photo from Library."
                }
            }
        }
    }
}

public struct CameraPreviewView: UIViewRepresentable {
    public let controller: LiveCameraController?

    public init(controller: LiveCameraController? = nil) {
        self.controller = controller
    }

    public func makeUIView(context: Context) -> PreviewHostView {
        let view = PreviewHostView()
        controller?.hostView = view
        view.startSession { granted in
            Task { @MainActor in
                controller?.isAuthorized = granted
            }
        }
        return view
    }

    public func updateUIView(_ uiView: PreviewHostView, context: Context) {
        controller?.hostView = uiView
    }

    public static func dismantleUIView(_ uiView: PreviewHostView, coordinator: ()) {
        uiView.stopSession()
    }
}

public final class PreviewHostView: UIView, @preconcurrency AVCapturePhotoCaptureDelegate {
    private let session = AVCaptureSession()
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private let photoOutput = AVCapturePhotoOutput()
    private var currentDevice: AVCaptureDevice?
    private var currentInput: AVCaptureDeviceInput?
    private var pendingCaptureCompletion: (@Sendable (Data?) -> Void)?

    override public func layoutSubviews() {
        super.layoutSubviews()
        previewLayer?.frame = bounds
    }

    func startSession(onAuth: @escaping @Sendable (Bool) -> Void) {
        let status = AVCaptureDevice.authorizationStatus(for: .video)
        if status == .authorized {
            onAuth(true)
            configureCamera(front: false)
        } else if status == .notDetermined {
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                onAuth(granted)
                if granted {
                    Task { @MainActor in self?.configureCamera(front: false) }
                }
            }
        } else {
            onAuth(false)
        }
    }

    private func configureCamera(front: Bool) {
        let pos: AVCaptureDevice.Position = front ? .front : .back
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: pos)
                ?? AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: device) else {
            return
        }
        session.beginConfiguration()
        if let existing = currentInput { session.removeInput(existing) }
        if session.canAddInput(input) {
            session.addInput(input)
            currentInput = input
            currentDevice = device
        }
        if !session.outputs.contains(photoOutput) && session.canAddOutput(photoOutput) {
            session.addOutput(photoOutput)
        }
        session.sessionPreset = .photo
        session.commitConfiguration()

        if previewLayer == nil {
            let layer = AVCaptureVideoPreviewLayer(session: session)
            layer.videoGravity = .resizeAspectFill
            layer.frame = bounds
            self.layer.addSublayer(layer)
            previewLayer = layer
        }

        let s = session
        if !s.isRunning {
            DispatchQueue.global(qos: .userInitiated).async {
                s.startRunning()
            }
        }
    }

    func switchCamera(front: Bool) {
        configureCamera(front: front)
    }

    func setTorch(_ on: Bool) {
        guard let dev = currentDevice, dev.hasTorch else { return }
        try? dev.lockForConfiguration()
        dev.torchMode = on ? .on : .off
        dev.unlockForConfiguration()
    }

    func capturePhoto(completion: @escaping @Sendable (Data?) -> Void) {
        guard session.isRunning else {
            completion(nil)
            return
        }
        pendingCaptureCompletion = completion
        let settings = AVCapturePhotoSettings()
        photoOutput.capturePhoto(with: settings, delegate: self)
    }

    nonisolated public func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        let data = photo.fileDataRepresentation()
        Task { @MainActor [weak self] in
            let cb = self?.pendingCaptureCompletion
            self?.pendingCaptureCompletion = nil
            cb?(data)
        }
    }

    func stopSession() {
        setTorch(false)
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
        let words = query.trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { $0.count >= 2 }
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
