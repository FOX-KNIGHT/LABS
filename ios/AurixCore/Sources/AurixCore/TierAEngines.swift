import Foundation

public struct HintLadder: Codable, Sendable, Hashable {
    public let taskTitle: String
    public let hints: [String]
}

public struct QuizQuestion: Codable, Sendable, Hashable {
    public let q: String
    public let options: [String]
    public let answer: Int
    public let explain: String
}

public struct SimpleGuide: Codable, Sendable, Hashable {
    public let what: String
    public let why: String
    public let comparison: String
    public let how: [String]
}

public struct ErrorPattern: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let stage: String
    public let title: String
    public let match: String
    public let cause: String
    public let fixes: [String]
    public let partIds: [String]
}

public struct PowerCheckItem: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let title: String
    public let detail: String
}

public struct LocalizedSimplePart: Codable, Sendable, Hashable {
    public let what: String
    public let why: String
    public let how: [String]
    public let taskTitles: [String]
    public let safety: [String]
    public let mistakes: [String]
}

public struct LocalizedGuidePack: Codable, Sendable, Hashable {
    public let locale: String
    public let label: String
    public let machineAssisted: Bool
    public let reviewed: Bool
    public let note: String
    public let parts: [String: LocalizedSimplePart]
}

public struct NextStepRef: Codable, Sendable {
    public let week: Int
    public let title: String
    public let href: String
    public init(week: Int, title: String, href: String) {
        self.week = week; self.title = title; self.href = href
    }
}

public struct NextMilestoneRef: Codable, Sendable {
    public let code: String
    public let title: String
    public let due: String?
    public let submitted: Bool
    public init(code: String, title: String, due: String?, submitted: Bool) {
        self.code = code; self.title = title; self.due = due; self.submitted = submitted
    }
}

public struct PendingQuizRef: Codable, Sendable {
    public let id: String
    public let name: String
    public init(id: String, name: String) {
        self.id = id; self.name = name
    }
}

public struct NextStepsInput: Codable, Sendable {
    public let nextStep: NextStepRef?
    public let nextMilestone: NextMilestoneRef?
    public let openDoubts: Int
    public let missedSessions: Int
    public let pendingQuizPart: PendingQuizRef?
    public let todayIso: String

    public init(
        nextStep: NextStepRef?, nextMilestone: NextMilestoneRef?,
        openDoubts: Int, missedSessions: Int,
        pendingQuizPart: PendingQuizRef?, todayIso: String
    ) {
        self.nextStep = nextStep; self.nextMilestone = nextMilestone
        self.openDoubts = openDoubts; self.missedSessions = missedSessions
        self.pendingQuizPart = pendingQuizPart; self.todayIso = todayIso
    }
}

public struct NextStepSuggestion: Sendable, Hashable {
    public let reason: String
    public let title: String
    public let detail: String
    public let href: String
}

/// Exact Swift mirror of src/lib/domain/next-steps.ts (verified against tests/fixtures/next-steps.json).
public enum TierAEngines {
    private static func daysBetween(_ fromIso: String, _ toIso: String) -> Int {
        let fmt = DateFormatter()
        fmt.calendar = Calendar(identifier: .gregorian)
        fmt.timeZone = TimeZone(secondsFromGMT: 0)
        fmt.dateFormat = "yyyy-MM-dd"
        guard let a = fmt.date(from: fromIso), let b = fmt.date(from: toIso) else { return 999 }
        return Int((b.timeIntervalSince(a) / 86_400.0).rounded())
    }

    public static func nextSteps(_ input: NextStepsInput) -> [NextStepSuggestion] {
        var out: [NextStepSuggestion] = []

        if input.openDoubts > 0 {
            out.append(NextStepSuggestion(
                reason: "open-doubt",
                title: input.openDoubts == 1 ? "Check your open doubt" : "Check your \(input.openDoubts) open doubts",
                detail: "Review replies from mentors or add a clearer pin note.",
                href: "/w/iot/doubts"
            ))
        }

        if let ms = input.nextMilestone, !ms.submitted {
            let dueText: String
            if let due = ms.due {
                let daysLeft = daysBetween(input.todayIso, due)
                if daysLeft < 0 {
                    dueText = "Was due \(due). Submit as soon as ready."
                } else if daysLeft == 0 {
                    dueText = "Due today."
                } else {
                    dueText = "Due \(due) (\(daysLeft) \(daysLeft == 1 ? "day" : "days") left)."
                }
            } else {
                dueText = "Open for submission."
            }
            out.append(NextStepSuggestion(
                reason: "next-milestone",
                title: "Submit \(ms.code): \(ms.title)",
                detail: dueText,
                href: "/w/iot/submission"
            ))
        }

        if input.missedSessions > 0 {
            out.append(NextStepSuggestion(
                reason: "missed-session",
                title: "Catch up on missed session steps",
                detail: "You missed \(input.missedSessions) \(input.missedSessions == 1 ? "session" : "sessions"). Review the path checklist with your team.",
                href: "/w/iot/path"
            ))
        }

        if let step = input.nextStep {
            out.append(NextStepSuggestion(
                reason: "next-path-step",
                title: "Week \(step.week): \(step.title)",
                detail: "Continue your team's next unfinished build step.",
                href: step.href
            ))
        }

        if let quiz = input.pendingQuizPart {
            out.append(NextStepSuggestion(
                reason: "quiz-pending",
                title: "Take the \(quiz.name) quiz",
                detail: "Four quick questions to confirm wiring and safety before building.",
                href: "/w/iot/workzone/\(quiz.id)"
            ))
        }

        return Array(out.prefix(3))
    }

    public static func matchErrorPattern(_ rawText: String, content: AurixContentBundle) -> ErrorPattern? {
        let text = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return nil }
        let range = NSRange(text.startIndex..<text.endIndex, in: text)
        return content.errorPatterns.first { pat in
            guard let regex = try? NSRegularExpression(pattern: pat.match, options: [.caseInsensitive, .dotMatchesLineSeparators]) else {
                return false
            }
            return regex.firstMatch(in: text, options: [], range: range) != nil
        }
    }

    public static func powerChecklistForPart(_ partId: String, content: AurixContentBundle) -> [PowerCheckItem] {
        guard let guide = content.parts.first(where: { $0.id == partId }) else { return [] }
        let safety = guide.safety.joined(separator: " ").lowercased()
        var ids = ["voltage", "common-ground", "polarity"]
        if partId == "basic-kit" || safety.contains("resistor") || safety.contains("led") { ids.append("led-resistor") }
        if partId == "relay" || partId == "sg90" || safety.contains("relay") || safety.contains("mains") || safety.contains("230") {
            ids.append("no-mains")
            ids.append("current-limit")
        }
        if safety.contains("battery") || safety.contains("lipo") || safety.contains("cell") { ids.append("battery") }
        if partId == "hcsr04" || safety.contains("divider") { ids.append("divider-check") }
        var seen = Set<String>()
        return ids.filter { seen.insert($0).inserted }.compactMap { content.powerCheckItems[$0] }
    }
}
