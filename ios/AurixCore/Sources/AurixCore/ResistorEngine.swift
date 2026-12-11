import Foundation

public struct BandColorSpec: Identifiable, Sendable, Hashable {
    public let id: String
    public let label: String
    public let digit: Int?
    public let multiplier: Double?
    public let tolerance: String?
}

public struct DividerResult: Sendable {
    public let vout: Double
    public let currentMa: Double
    public let safeForEsp32: Bool
}

public enum ResistorEngine {
    public static let bands: [BandColorSpec] = [
        BandColorSpec(id: "black", label: "Black (0)", digit: 0, multiplier: 1, tolerance: nil),
        BandColorSpec(id: "brown", label: "Brown (1)", digit: 1, multiplier: 10, tolerance: "+/-1%"),
        BandColorSpec(id: "red", label: "Red (2)", digit: 2, multiplier: 100, tolerance: "+/-2%"),
        BandColorSpec(id: "orange", label: "Orange (3)", digit: 3, multiplier: 1_000, tolerance: nil),
        BandColorSpec(id: "yellow", label: "Yellow (4)", digit: 4, multiplier: 10_000, tolerance: nil),
        BandColorSpec(id: "green", label: "Green (5)", digit: 5, multiplier: 100_000, tolerance: "+/-0.5%"),
        BandColorSpec(id: "blue", label: "Blue (6)", digit: 6, multiplier: 1_000_000, tolerance: "+/-0.25%"),
        BandColorSpec(id: "violet", label: "Violet (7)", digit: 7, multiplier: nil, tolerance: nil),
        BandColorSpec(id: "grey", label: "Grey (8)", digit: 8, multiplier: nil, tolerance: nil),
        BandColorSpec(id: "white", label: "White (9)", digit: 9, multiplier: nil, tolerance: nil),
        BandColorSpec(id: "gold", label: "Gold (x0.1, +/-5%)", digit: nil, multiplier: 0.1, tolerance: "+/-5%"),
        BandColorSpec(id: "silver", label: "Silver (x0.01, +/-10%)", digit: nil, multiplier: 0.01, tolerance: "+/-10%"),
    ]

    public static func decode(band1: String, band2: String, band3: String? = nil, multiplier: String, tolerance: String) -> (ohms: Double, formatted: String, tolerance: String) {
        let b1 = bands.first(where: { $0.id == band1 })?.digit ?? 1
        let b2 = bands.first(where: { $0.id == band2 })?.digit ?? 0
        let base: Double
        if let b3Id = band3, let b3 = bands.first(where: { $0.id == b3Id })?.digit {
            base = Double(b1 * 100 + b2 * 10 + b3)
        } else {
            base = Double(b1 * 10 + b2)
        }
        let mult = bands.first(where: { $0.id == multiplier })?.multiplier ?? 100
        let tol = bands.first(where: { $0.id == tolerance })?.tolerance ?? "+/-5%"
        let ohms = base * mult
        return (ohms, formatOhms(ohms), tol)
    }

    public static func formatOhms(_ ohms: Double) -> String {
        if ohms >= 1_000_000 {
            return "\(formatNumber(ohms / 1_000_000)) MOhm"
        } else if ohms >= 1_000 {
            return "\(formatNumber(ohms / 1_000)) kOhm"
        }
        return "\(formatNumber(ohms)) Ohm"
    }

    public static func computeDivider(vin: Double, r1Ohms: Double, r2Ohms: Double) -> DividerResult {
        let total = r1Ohms + r2Ohms
        guard total > 0, r1Ohms > 0, r2Ohms > 0, vin > 0 else {
            return DividerResult(vout: 0, currentMa: 0, safeForEsp32: false)
        }
        let vout = vin * (r2Ohms / total)
        let currentMa = (vin / total) * 1000.0
        return DividerResult(vout: vout, currentMa: currentMa, safeForEsp32: vout <= 3.45 && vout >= 2.2)
    }

    private static func formatNumber(_ val: Double) -> String {
        let rounded = (val * 100).rounded() / 100
        if rounded == rounded.rounded() { return String(Int(rounded)) }
        return String(format: "%.2f", rounded)
    }
}

