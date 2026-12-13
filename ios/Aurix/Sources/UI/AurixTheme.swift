import SwiftUI
import UIKit

public struct AurixPalette: Sendable {
    public let dark: Bool
    public let paper: Color
    public let paper2: Color
    public let paper3: Color
    public let fg: Color
    public let soft: Color
    public let muted: Color
    public let line: Color
    public let accent: Color
    public let blueText: Color
    public let red: Color
    public let redText: Color
    public let yellow: Color
    public let yellowText: Color
    public let green: Color
    public let greenText: Color
    public let purple: Color

    public static let darkObsidian = AurixPalette(
        dark: true,
        paper: Color(red: 0.043, green: 0.055, blue: 0.078),
        paper2: Color(red: 0.075, green: 0.094, blue: 0.137),
        paper3: Color(red: 0.106, green: 0.133, blue: 0.192),
        fg: Color(red: 0.949, green: 0.961, blue: 0.980),
        soft: Color(red: 0.784, green: 0.820, blue: 0.878),
        muted: Color(red: 0.549, green: 0.600, blue: 0.682),
        line: Color(red: 0.149, green: 0.188, blue: 0.259),
        accent: Color(red: 0.184, green: 0.435, blue: 0.910),
        blueText: Color(red: 0.475, green: 0.682, blue: 1.0),
        red: Color(red: 0.855, green: 0.243, blue: 0.220),
        redText: Color(red: 0.973, green: 0.529, blue: 0.494),
        yellow: Color(red: 0.898, green: 0.710, blue: 0.149),
        yellowText: Color(red: 0.941, green: 0.796, blue: 0.341),
        green: Color(red: 0.184, green: 0.659, blue: 0.400),
        greenText: Color(red: 0.388, green: 0.851, blue: 0.596),
        purple: Color(red: 0.569, green: 0.349, blue: 0.875)
    )

    public static let lightPrecision = AurixPalette(
        dark: false,
        paper: Color(red: 0.961, green: 0.969, blue: 0.980),
        paper2: Color(red: 0.925, green: 0.937, blue: 0.957),
        paper3: Color(red: 0.886, green: 0.906, blue: 0.937),
        fg: Color(red: 0.075, green: 0.098, blue: 0.141),
        soft: Color(red: 0.204, green: 0.251, blue: 0.329),
        muted: Color(red: 0.376, green: 0.431, blue: 0.522),
        line: Color(red: 0.824, green: 0.855, blue: 0.902),
        accent: Color(red: 0.145, green: 0.388, blue: 0.922),
        blueText: Color(red: 0.114, green: 0.306, blue: 0.847),
        red: Color(red: 0.851, green: 0.188, blue: 0.145),
        redText: Color(red: 0.702, green: 0.149, blue: 0.118),
        yellow: Color(red: 0.878, green: 0.659, blue: 0.0),
        yellowText: Color(red: 0.561, green: 0.396, blue: 0.0),
        green: Color(red: 0.118, green: 0.557, blue: 0.243),
        greenText: Color(red: 0.075, green: 0.451, blue: 0.200),
        purple: Color(red: 0.486, green: 0.227, blue: 0.929)
    )
}

private struct AurixPaletteKey: EnvironmentKey {
    static let defaultValue = AurixPalette.darkObsidian
}

public extension EnvironmentValues {
    var aurix: AurixPalette {
        get { self[AurixPaletteKey.self] }
        set { self[AurixPaletteKey.self] = newValue }
    }
}

public enum BadgeTone: Sendable { case neutral, blue, green, yellow, red, purple }

public struct AurixWordmark: View {
    @Environment(\.aurix) private var c
    public init() {}
    public var body: some View {
        HStack(spacing: 7) {
            Text("AURIX")
                .font(.system(size: 18, weight: .heavy))
                .tracking(-0.5)
                .foregroundStyle(c.fg)
            HStack(spacing: 2) {
                Rectangle().fill(c.accent).frame(width: 4, height: 11)
                Rectangle().fill(c.red).frame(width: 4, height: 11)
                Rectangle().fill(c.yellow).frame(width: 4, height: 11)
                Rectangle().fill(c.green).frame(width: 4, height: 11)
            }
        }
    }
}

public struct AurixCard<Content: View>: View {
    @Environment(\.aurix) private var c
    public let accentBar: Color?
    @ViewBuilder public let content: () -> Content

    public init(accentBar: Color? = nil, @ViewBuilder content: @escaping () -> Content) {
        self.accentBar = accentBar
        self.content = content
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let accentBar {
                Rectangle().fill(accentBar).frame(height: 3)
            }
            VStack(alignment: .leading, spacing: 6) {
                content()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
        }
        .background(c.paper2)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(c.line, lineWidth: 1))
    }
}

public struct AurixBadge: View {
    @Environment(\.aurix) private var c
    public let text: String
    public let tone: BadgeTone

    public init(_ text: String, tone: BadgeTone = .neutral) {
        self.text = text
        self.tone = tone
    }

    public var body: some View {
        let colors: (Color, Color) = switch tone {
        case .neutral: (c.paper3, c.soft)
        case .blue: (c.accent.opacity(0.18), c.blueText)
        case .green: (c.green.opacity(0.18), c.greenText)
        case .yellow: (c.yellow.opacity(0.18), c.yellowText)
        case .red: (c.red.opacity(0.18), c.redText)
        case .purple: (c.purple.opacity(0.18), c.purple)
        }
        Text(text)
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(colors.1)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(colors.0)
            .clipShape(RoundedRectangle(cornerRadius: 6))
    }
}

public struct SectionHeading: View {
    @Environment(\.aurix) private var c
    public let title: String
    public let subtitle: String?

    public init(_ title: String, subtitle: String? = nil) {
        self.title = title
        self.subtitle = subtitle
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
                .font(.title3.bold())
                .foregroundStyle(c.fg)
            if let subtitle, !subtitle.isEmpty {
                Text(subtitle)
                    .font(.subheadline)
                    .foregroundStyle(c.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 4)
    }
}

@MainActor
public func hapticTap() {
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
}

public extension AurixPalette {
    var bg: Color { paper }
    var surfaceElevated: Color { paper2 }
    var text: Color { fg }
    var blue: Color { accent }
    var border: Color { line }
}

public struct AurixPill: View {
    public let text: String
    public let tint: Color

    public init(text: String, tint: Color) {
        self.text = text
        self.tint = tint
    }

    public var body: some View {
        Text(text)
            .font(.caption2.weight(.bold))
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .foregroundStyle(tint)
            .background(tint.opacity(0.14), in: Capsule())
    }
}

