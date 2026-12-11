package org.gdgociter.aurix.domain

import org.gdgociter.aurix.model.SihIdea
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class BatteryBudgetInput(
    val awakeSec: Double = 3.0,
    val intervalMin: Double = 5.0,
    val awakeMa: Double = 120.0,
    val sleepMa: Double = 1.0,
    val capacityMah: Double = 3000.0,
)

data class BatteryBudgetResult(
    val averageMa: Double,
    val paperDays: Double,
    val fieldDays: Double,
    val dutyPct: Double,
)

data class SihIdeaFilter(
    val tier: String = "all",
    val odds: String = "all",
    val owner: String = "all",
    val query: String = "",
)

data class AugustScoreResult(val pct: Int, val recommendation: String)

object Sih27Engine {
    fun estimateBatteryDays(input: BatteryBudgetInput): BatteryBudgetResult {
        val intervalSec = max(1.0, input.intervalMin * 60.0)
        val awake = min(intervalSec, max(0.1, input.awakeSec))
        val duty = awake / intervalSec
        val avg = duty * max(0.0, input.awakeMa) + (1.0 - duty) * max(0.0, input.sleepMa)
        val hours = if (avg > 0.0) max(0.0, input.capacityMah) / avg else 0.0
        val paperDays = hours / 24.0
        return BatteryBudgetResult(
            averageMa = (avg * 100.0).roundToInt() / 100.0,
            paperDays = (paperDays * 10.0).roundToInt() / 10.0,
            fieldDays = (paperDays * 0.5 * 10.0).roundToInt() / 10.0,
            dutyPct = (duty * 10000.0).roundToInt() / 100.0,
        )
    }

    fun filterIdeas(ideas: List<SihIdea>, filter: SihIdeaFilter): List<SihIdea> {
        val q = filter.query.trim().lowercase()
        return ideas.filter { idea ->
            if (filter.tier != "all" && idea.tierFilter != filter.tier) return@filter false
            if (filter.odds != "all" && idea.bestOdds != filter.odds) return@filter false
            if (filter.owner == "iter" && !idea.iterBuilds) return@filter false
            if (filter.owner == "gdgoc" && !idea.gdgocBuilds) return@filter false
            if (q.isEmpty()) return@filter true
            val hay = (listOf(idea.name, idea.tagline, idea.answersSummary, idea.platform, idea.fits, idea.partsAndCost, idea.limits) +
                idea.answersFull + idea.answersPart).joinToString(" ").lowercase()
            hay.contains(q)
        }
    }

    fun augustProblemScore(checksPassed: Int, totalChecks: Int = 7): AugustScoreResult {
        val c = checksPassed.coerceIn(0, max(1, totalChecks))
        val pct = (c * 100) / max(1, totalChecks)
        val rec = when {
            c == totalChecks -> "Strong hardware target — proceed with Team Vote & bench pass criteria."
            c >= 5 -> "Viable with 1 platform delta — lock pass criteria before buying."
            else -> "High delivery risk — fall back to Software Starter."
        }
        return AugustScoreResult(pct, rec)
    }

    fun testLogCsvTemplate(): String = listOf(
        "idea,module,trial,reference_instrument,expected,measured,abs_error,pass_or_fail,notes",
        "Pocket Lab,pH probe + ADS1115,1,Buffer 7.00 pH,7.00,7.04,0.04,PASS,Calibrated before demo",
        "Pocket Lab,pH probe + ADS1115,2,Buffer 4.01 pH,4.01,4.05,0.04,PASS,Two-point slope stored",
        "Chill Watch,DS18B20 #1,1,Reference thermometer,8.0,8.2,0.2,PASS,Delta 17 C below ambient",
    ).joinToString("\n")
}

