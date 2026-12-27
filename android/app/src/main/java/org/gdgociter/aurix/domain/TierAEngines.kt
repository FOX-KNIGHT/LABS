package org.gdgociter.aurix.domain

import org.gdgociter.aurix.model.AurixContentBundle
import org.gdgociter.aurix.model.ErrorPattern
import org.gdgociter.aurix.model.PowerCheckItem
import java.time.LocalDate
import java.time.temporal.ChronoUnit

data class NextStepRef(val week: Int, val title: String, val href: String)
data class NextMilestoneRef(val code: String, val title: String, val due: String?, val submitted: Boolean)
data class PendingQuizRef(val id: String, val name: String)

data class NextStepsInput(
    val nextStep: NextStepRef?,
    val nextMilestone: NextMilestoneRef?,
    val openDoubts: Int,
    val missedSessions: Int,
    val pendingQuizPart: PendingQuizRef?,
    val todayIso: String,
)

data class NextStepSuggestion(
    val reason: String,
    val title: String,
    val detail: String,
    val href: String,
)

/** Exact Kotlin mirror of src/lib/domain/next-steps.ts (verified against tests/fixtures/next-steps.json). */
object TierAEngines {
    fun nextSteps(input: NextStepsInput): List<NextStepSuggestion> {
        val out = mutableListOf<NextStepSuggestion>()

        if (input.openDoubts > 0) {
            out += NextStepSuggestion(
                reason = "open-doubt",
                title = if (input.openDoubts == 1) "Check your open doubt" else "Check your ${input.openDoubts} open doubts",
                detail = "Review replies from mentors or add a clearer pin note.",
                href = "/w/iot/doubts",
            )
        }

        val ms = input.nextMilestone
        if (ms != null && !ms.submitted) {
            val dueText = if (ms.due == null) {
                "Open for submission."
            } else {
                val daysLeft = try {
                    ChronoUnit.DAYS.between(LocalDate.parse(input.todayIso), LocalDate.parse(ms.due))
                } catch (_: Exception) {
                    999L
                }
                when {
                    daysLeft < 0L -> "Was due ${ms.due}. Submit as soon as ready."
                    daysLeft == 0L -> "Due today."
                    else -> "Due ${ms.due} ($daysLeft ${if (daysLeft == 1L) "day" else "days"} left)."
                }
            }
            out += NextStepSuggestion(
                reason = "next-milestone",
                title = "Submit ${ms.code}: ${ms.title}",
                detail = dueText,
                href = "/w/iot/submission",
            )
        }

        if (input.missedSessions > 0) {
            out += NextStepSuggestion(
                reason = "missed-session",
                title = "Catch up on missed session steps",
                detail = "You missed ${input.missedSessions} ${if (input.missedSessions == 1) "session" else "sessions"}. Review the path checklist with your team.",
                href = "/w/iot/path",
            )
        }

        val step = input.nextStep
        if (step != null) {
            out += NextStepSuggestion(
                reason = "next-path-step",
                title = "Week ${step.week}: ${step.title}",
                detail = "Continue your team's next unfinished build step.",
                href = step.href,
            )
        }

        val quiz = input.pendingQuizPart
        if (quiz != null) {
            out += NextStepSuggestion(
                reason = "quiz-pending",
                title = "Take the ${quiz.name} quiz",
                detail = "Four quick questions to confirm wiring and safety before building.",
                href = "/w/iot/workzone/${quiz.id}",
            )
        }

        return out.take(3)
    }

    fun matchErrorPattern(rawText: String, content: AurixContentBundle): ErrorPattern? {
        val text = rawText.trim()
        if (text.isEmpty()) return null
        return content.errorPatterns.firstOrNull { pat ->
            try {
                Regex(pat.match, setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL)).containsMatchIn(text)
            } catch (_: Exception) {
                false
            }
        }
    }

    fun powerChecklistForPart(partId: String, content: AurixContentBundle): List<PowerCheckItem> {
        val guide = content.parts.firstOrNull { it.id == partId } ?: return emptyList()
        val safetyText = guide.safety.joinToString(" ").lowercase()
        val ids = linkedSetOf("voltage", "common-ground", "polarity")
        if (partId == "basic-kit" || safetyText.contains("resistor") || safetyText.contains("led")) ids += "led-resistor"
        if (partId == "relay" || partId == "sg90" || safetyText.contains("relay") || safetyText.contains("mains") || safetyText.contains("230")) {
            ids += "no-mains"
            ids += "current-limit"
        }
        if (safetyText.contains("battery") || safetyText.contains("lipo") || safetyText.contains("cell")) ids += "battery"
        if (partId == "hcsr04" || safetyText.contains("divider")) ids += "divider-check"
        return ids.mapNotNull { content.powerCheckItems[it] }
    }
}
