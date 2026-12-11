package org.gdgociter.aurix.hardware

import org.gdgociter.aurix.model.AurixContentBundle
import org.gdgociter.aurix.model.PartGuide

data class ScanMatchResult(
    val part: PartGuide,
    val confidencePct: Int,
    val sourceLabel: String,
    val matchedHints: List<String>,
)

object PartScannerMatcher {
    /**
     * Offline heuristic hardware matcher driven by `PART_NAMES`, `aliases`, and `recognitionHints`.
     * Allows immediate offline identification via descriptive tags, markings (e.g., "HC-SR04", "SSD1306", "103"), or sample scans.
     */
    fun matchByQuery(rawText: String, content: AurixContentBundle): List<ScanMatchResult> {
        val words = rawText.trim().lowercase().split(Regex("\\s+")).filter { it.isNotBlank() }
        if (words.isEmpty()) return emptyList()

        return content.parts.mapNotNull { part ->
            val hay = buildString {
                append(part.id).append(' ')
                append(part.name).append(' ')
                append(part.short).append(' ')
                append(part.tagline).append(' ')
                append(part.aliases.joinToString(" ")).append(' ')
                append(part.recognitionHints)
            }.lowercase()

            val hits = words.filter { hay.contains(it) }
            if (hits.isEmpty()) return@mapNotNull null
            val exactBonus = if (words.any { it == part.id || it == part.short.lowercase() }) 30 else 0
            val score = (45 + (hits.size * 50) / words.size + exactBonus).coerceAtMost(99)
            ScanMatchResult(part, score, "Offline visual hint & marking matcher", hits)
        }.sortedByDescending { it.confidencePct }
    }

    fun demoSampleScan(partId: String, content: AurixContentBundle): ScanMatchResult? {
        val p = content.parts.firstOrNull { it.id == partId } ?: return null
        return ScanMatchResult(p, 96, "On-device reference scan (${p.short})", listOf(p.short, p.category))
    }
}

