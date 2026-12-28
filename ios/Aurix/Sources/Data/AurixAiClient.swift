import Foundation

public enum NativeAiResult: Sendable {
    case ok(summary: String, detail: String?)
    case unavailable(String)
}

/// Optional authenticated client calling the AURIX server `/api/ai/*` routes
/// with `Authorization: Bearer <Firebase ID token>`.
/// Never asks for or stores an AI API key on device.
public enum AurixAiClient {
    public static let unavailableCopy = "Available on the website"
    public static let aiNote = "AI-generated. Check it before you rely on it."

    /// Configured site base URL from Info.plist (`AURIX_API_URL`), empty by default.
    public static var apiBaseUrl: String? {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: "AURIX_API_URL") as? String else {
            return nil
        }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return trimmed.hasPrefix("https://") ? trimmed : nil
    }

    /// Requires BOTH an HTTPS site URL at build time AND a signed-in Firebase ID token.
    public static func askGuide(partId: String, question: String, idToken: String?) async -> NativeAiResult {
        guard let base = apiBaseUrl, let token = idToken, !token.isEmpty else {
            return .unavailable(unavailableCopy)
        }
        return await postJson(
            urlString: "\(base)/api/ai/ask-guide",
            token: token,
            payload: ["partId": partId, "question": String(question.prefix(500))]
        ) { obj in
            guard let res = obj["result"] as? [String: Any] else { return .unavailable(unavailableCopy) }
            return .ok(summary: res["hint"] as? String ?? "", detail: res["answer"] as? String)
        }
    }

    public static func explainError(errorText: String, idToken: String?) async -> NativeAiResult {
        guard let base = apiBaseUrl, let token = idToken, !token.isEmpty else {
            return .unavailable(unavailableCopy)
        }
        return await postJson(
            urlString: "\(base)/api/ai/error-explainer",
            token: token,
            payload: ["errorText": String(errorText.prefix(4000))]
        ) { obj in
            guard let res = obj["result"] as? [String: Any] else { return .unavailable(unavailableCopy) }
            return .ok(summary: res["likelyCause"] as? String ?? "", detail: nil)
        }
    }

    private static func postJson(
        urlString: String,
        token: String,
        payload: [String: Any],
        parse: ([String: Any]) -> NativeAiResult
    ) async -> NativeAiResult {
        guard let url = URL(string: urlString),
              let body = try? JSONSerialization.data(withJSONObject: payload) else {
            return .unavailable(unavailableCopy)
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 25
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.httpBody = body
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                  let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                return .unavailable(unavailableCopy)
            }
            return parse(obj)
        } catch {
            return .unavailable(unavailableCopy)
        }
    }
}
