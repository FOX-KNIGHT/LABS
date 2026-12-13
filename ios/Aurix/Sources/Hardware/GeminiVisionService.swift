import AurixCore
import Foundation
import UIKit
@preconcurrency import Vision

public struct GeminiScanResult: Sendable {
    public let partId: String?
    public let confidence: String
    public let reason: String
    public let alternatives: [String]
}

public struct GeminiWiringReview: Sendable {
    public let verdict: String
    public let summary: String
    public let issues: [String]
    public let okPoints: [String]
}

public enum GeminiVisionService {
    /// On-device Apple Vision OCR to extract silkscreen text (e.g., "ESP32", "RC522", "HC-SR04", "SSD1306") without network.
    public static func recognizeTextOnDevice(_ imageData: Data) async -> [String] {
        guard let image = UIImage(data: imageData), let cg = image.cgImage else { return [] }
        return await withCheckedContinuation { continuation in
            let request = VNRecognizeTextRequest { req, _ in
                let obs = (req.results as? [VNRecognizedTextObservation]) ?? []
                let strings = obs.compactMap { $0.topCandidates(1).first?.string }
                continuation.resume(returning: strings)
            }
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = false
            let handler = VNImageRequestHandler(cgImage: cg, options: [:])
            DispatchQueue.global(qos: .userInitiated).async {
                do {
                    try handler.perform([request])
                } catch {
                    continuation.resume(returning: [])
                }
            }
        }
    }

    public static func identifyPart(
        imageData: Data,
        apiKey: String,
        parts: [PartGuide]
    ) async throws -> GeminiScanResult {
        let catalog = parts.map { "\($0.id): \($0.name) (\($0.recognitionHints))" }.joined(separator: "\n")
        let prompt = """
        Identify which electronics workshop part is shown in the image using ONLY these part IDs:
        \(catalog)

        Reply with strict JSON only (no markdown):
        {"partId": "<id or null>", "confidence": "high|medium|low", "reason": "<one sentence>", "alternatives": ["<id>"]}
        """
        let rawJson = try await callGeminiJson(imageData: imageData, apiKey: apiKey, prompt: prompt)
        let partId = rawJson["partId"] as? String
        let validId = (partId != nil && parts.contains { $0.id == partId }) ? partId : nil
        let conf = rawJson["confidence"] as? String ?? "medium"
        let reason = rawJson["reason"] as? String ?? "Identified visually via Gemini Vision."
        let alts = (rawJson["alternatives"] as? [String])?.filter { alt in parts.contains { $0.id == alt } } ?? []
        return GeminiScanResult(partId: validId, confidence: conf, reason: reason, alternatives: alts)
    }

    public static func reviewWiringPhoto(
        imageData: Data,
        apiKey: String,
        part: PartGuide,
        connections: [String: String]
    ) async throws -> GeminiWiringReview {
        let wiredDesc = connections.sorted { $0.key < $1.key }.map { "\($0.key) -> \($0.value.isEmpty ? "unwired" : $0.value)" }.joined(separator: ", ")
        let prompt = """
        You are an ESP32 electronics lab mentor reviewing a breadboard wiring photo.
        Part under test: \(part.name) (\(part.id))
        Expected pins from student's plan: \(wiredDesc)
        Safety reminders: \(part.mistakes.map(\.mistake).joined(separator: "; "))

        Compare the photo with ESP32 DevKit V1 safety rules (3.3 V vs VIN 5 V, dividers on HC-SR04 ECHO and MQ-2 AO, common GND, avoid SPI flash GPIO6-11).
        Reply with strict JSON only:
        {"verdict": "looks-good|check-wires|danger", "summary": "<concise 1-2 sentences>", "issues": ["<issue>"], "okPoints": ["<good observation>"]}
        """
        let rawJson = try await callGeminiJson(imageData: imageData, apiKey: apiKey, prompt: prompt)
        return GeminiWiringReview(
            verdict: rawJson["verdict"] as? String ?? "check-wires",
            summary: rawJson["summary"] as? String ?? "Photo reviewed.",
            issues: rawJson["issues"] as? [String] ?? [],
            okPoints: rawJson["okPoints"] as? [String] ?? []
        )
    }

    private static func callGeminiJson(imageData: Data, apiKey: String, prompt: String) async throws -> [String: Any] {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else {
            throw NSError(domain: "GeminiVision", code: 401, userInfo: [NSLocalizedDescriptionKey: "Add your Gemini API key in Account Settings first."])
        }
        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=\(key)") else {
            throw NSError(domain: "GeminiVision", code: 400, userInfo: [NSLocalizedDescriptionKey: "Invalid Gemini endpoint."])
        }
        let b64 = imageData.base64EncodedString()
        let body: [String: Any] = [
            "contents": [[
                "parts": [
                    ["text": prompt],
                    ["inline_data": ["mime_type": "image/jpeg", "data": b64]],
                ],
            ]],
            "generationConfig": ["responseMimeType": "application/json"],
        ]
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.timeoutInterval = 30
        req.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, resp) = try await URLSession.shared.data(for: req)
        guard let http = resp as? HTTPURLResponse else {
            throw NSError(domain: "GeminiVision", code: 0, userInfo: [NSLocalizedDescriptionKey: "No HTTP response."])
        }
        guard (200...299).contains(http.statusCode) else {
            let errText = String(data: data, encoding: .utf8) ?? "HTTP \(http.statusCode)"
            throw NSError(domain: "GeminiVision", code: http.statusCode, userInfo: [NSLocalizedDescriptionKey: "Gemini HTTP \(http.statusCode): \(errText.prefix(160))"])
        }
        guard let top = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let cands = top["candidates"] as? [[String: Any]],
              let content = cands.first?["content"] as? [String: Any],
              let parts = content["parts"] as? [[String: Any]],
              let rawText = parts.first?["text"] as? String else {
            return [:]
        }
        let cleaned = rawText
            .replacingOccurrences(of: "```json", with: "")
            .replacingOccurrences(of: "```", with: "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard let jsonData = cleaned.data(using: .utf8),
              let dict = try JSONSerialization.jsonObject(with: jsonData) as? [String: Any] else {
            return ["summary": cleaned, "reason": cleaned]
        }
        return dict
    }
}
