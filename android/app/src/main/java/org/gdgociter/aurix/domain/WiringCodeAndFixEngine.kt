package org.gdgociter.aurix.domain

import org.gdgociter.aurix.model.AurixContentBundle
import org.gdgociter.aurix.model.PartGuide
import org.gdgociter.aurix.model.PlanPartDef

data class CodePin(val pinId: String, val gpio: Int, val name: String, val line: Int)
data class CodePinChange(val name: String, val from: Int, val to: Int)
data class CodeForWiringResult(val code: String, val changed: List<CodePinChange>, val unwired: List<String>)

data class MistakeDemo(
    val id: String,
    val title: String,
    val why: String,
    val fix: String,
    val severity: String,
    val pinId: String,
    val connections: Map<String, String>,
    val options: Map<String, Boolean>,
)

data class SuggestedFix(
    val label: String,
    val connections: Map<String, String>,
    val options: Map<String, Boolean>,
)

object CodePinEngine {
    private val gpioRegex = Regex("^GPIO(\\d+)$")
    private val scalarRegex = Regex("^(\\s*(?:const\\s+(?:int|byte|uint8_t|gpio_num_t)|constexpr\\s+int|#define)\\s+)([A-Za-z_][A-Za-z0-9_]*)(\\s*=?\\s*)(\\d+)(\\s*;?.*)$")
    private val listRegex = Regex("^(\\s*(?:const\\s+)?(?:byte|int|uint8_t)\\s+([A-Za-z_][A-Za-z0-9_]*)\\s*\\[[^\\]]*\\]\\s*=\\s*\\{)([^}]*)(\\}.*)$")
    private val digitsRegex = Regex("\\d+")

    private data class Hit(val pinId: String, val gpio: Int, val name: String, val line: Int, val start: Int, val end: Int)

    private fun gpioNumber(ref: String?): Int? = ref?.let { gpioRegex.matchEntire(it)?.groupValues?.get(1)?.toIntOrNull() }

    private fun scan(code: String, example: Map<String, String>): List<Hit> {
        val byNum = buildMap {
            for ((pinId, ref) in example) {
                gpioNumber(ref)?.let { put(it, pinId) }
            }
        }
        val hits = mutableListOf<Hit>()
        code.split('\n').forEachIndexed { lineIdx, text ->
            val s = scalarRegex.matchEntire(text)
            if (s != null && s.groupValues[2].contains("pin", ignoreCase = true)) {
                val n = s.groupValues[4].toIntOrNull()
                val pinId = n?.let { byNum[it] }
                if (pinId != null) {
                    val range = s.groups[4]!!.range
                    hits += Hit(pinId, n, s.groupValues[2], lineIdx, range.first, range.last + 1)
                }
                return@forEachIndexed
            }
            val l = listRegex.matchEntire(text)
            if (l != null && l.groupValues[2].contains("pin", ignoreCase = true)) {
                var offset = l.groups[1]!!.range.last + 1
                l.groupValues[3].split(',').forEachIndexed { i, item ->
                    val m = digitsRegex.find(item)
                    if (m != null) {
                        val n = m.value.toIntOrNull()
                        val pinId = n?.let { byNum[it] }
                        if (pinId != null) {
                            hits += Hit(pinId, n, "${l.groupValues[2]}[$i]", lineIdx, offset + m.range.first, offset + m.range.last + 1)
                        }
                    }
                    offset += item.length + 1
                }
            }
        }
        return hits
    }

    fun codeForWiring(code: String, example: Map<String, String>, mine: Map<String, String>): CodeForWiringResult {
        val lines = code.split('\n').toMutableList()
        val changed = mutableListOf<CodePinChange>()
        val unwired = mutableListOf<String>()

        val hits = scan(code, example).sortedWith(compareBy<Hit> { it.line }.thenByDescending { it.start })
        for (h in hits) {
            val to = gpioNumber(mine[h.pinId])
            if (to == null) {
                if (h.pinId !in unwired) unwired += h.pinId
                continue
            }
            if (to == h.gpio) continue
            val t = lines[h.line]
            lines[h.line] = t.substring(0, h.start) + to.toString() + t.substring(h.end)
            changed += CodePinChange(h.name, h.gpio, to)
        }
        return CodeForWiringResult(lines.joinToString("\n"), changed, unwired)
    }
}

object WiringAssistEngine {
    private val freeGpios = listOf("GPIO13", "GPIO18", "GPIO19", "GPIO23", "GPIO32")
    private fun findingScore(list: List<WiringFinding>): Int =
        list.fold(0) { acc, it ->
            acc + when (it.severity) {
                WiringSeverity.ERROR -> 10
                WiringSeverity.WARNING -> 3
                WiringSeverity.INFO -> 0
            }
        }

    fun recommendedRefs(part: PartGuide, pinId: String, extraPlans: List<PlanPartDef> = emptyList()): List<String> {
        val out = mutableListOf<String>()
        for (ex in part.wiring) ex.connections[pinId]?.takeIf { it.isNotEmpty() && it !in out }?.let { out += it }
        for (pl in extraPlans) pl.connections[pinId]?.takeIf { it.isNotEmpty() && it !in out }?.let { out += it }
        return out
    }

    fun suggestFix(
        part: PartGuide,
        connections: Map<String, String>,
        options: Map<String, Boolean>,
        finding: WiringFinding,
        content: AurixContentBundle,
        extraPlans: List<PlanPartDef> = emptyList(),
    ): SuggestedFix? {
        val base = WiringChecker.check(part, connections, options, content)
        val baseScore = findingScore(base.findings)
        fun gone(list: List<WiringFinding>) = list.none { it.code == finding.code && it.pinId == finding.pinId }
        fun pinLabel(pid: String) = part.pins.firstOrNull { it.id == pid }?.label ?: pid
        fun refText(ref: String) = if (ref.startsWith("GPIO")) ref.replace("GPIO", "GPIO ") else ref

        val order = (listOfNotNull(finding.pinId) + part.pins.map { it.id }.filter { it != finding.pinId })

        for (pinId in order) {
            for (ref in recommendedRefs(part, pinId, extraPlans)) {
                if (connections[pinId] == ref) continue
                val trial = connections.toMutableMap().apply { put(pinId, ref) }
                val r = WiringChecker.check(part, trial, options, content)
                if (gone(r.findings) && findingScore(r.findings) < baseScore) {
                    return SuggestedFix("Move ${pinLabel(pinId)} to ${refText(ref)}", trial, options)
                }
            }
        }

        for (pinId in order) {
            if (part.pins.firstOrNull { it.id == pinId }?.role != "contact" || connections[pinId].isNullOrEmpty()) continue
            val trial = connections.toMutableMap().apply { put(pinId, "") }
            val r = WiringChecker.check(part, trial, options, content)
            if (gone(r.findings) && findingScore(r.findings) < baseScore) {
                return SuggestedFix("Take ${pinLabel(pinId)} off ESP32", trial, options)
            }
        }

        val wired = part.pins.map { it.id }.filter { !connections[it].isNullOrEmpty() }
        fun known(pid: String, ref: String?): Boolean {
            val l = recommendedRefs(part, pid, extraPlans)
            return l.isEmpty() || (ref != null && ref in l)
        }
        for (i in wired.indices) {
            for (j in (i + 1) until wired.size) {
                val a = wired[i]; val b = wired[j]
                if (connections[a] == connections[b] || !known(a, connections[b]) || !known(b, connections[a])) continue
                val trial = connections.toMutableMap().apply {
                    put(a, connections[b] ?: "")
                    put(b, connections[a] ?: "")
                }
                val r = WiringChecker.check(part, trial, options, content)
                if (gone(r.findings) && findingScore(r.findings) < baseScore) {
                    return SuggestedFix("Swap ${pinLabel(a)} and ${pinLabel(b)}", trial, options)
                }
            }
        }

        for (opt in part.wiringOptions) {
            val on = options[opt.id] ?: (opt.default == true)
            if (on) continue
            val trialOpts = options.toMutableMap().apply { put(opt.id, true) }
            val r = WiringChecker.check(part, connections, trialOpts, content)
            if (gone(r.findings) && findingScore(r.findings) < baseScore) {
                val clean = opt.label.replace(Regex("^I built (a |an |the )?", RegexOption.IGNORE_CASE), "")
                return SuggestedFix("Enable divider: $clean", connections, trialOpts)
            }
        }
        return null
    }

    fun mistakeDemos(part: PartGuide, content: AurixContentBundle, maxCount: Int = 5): List<MistakeDemo> {
        val ex = part.wiring.firstOrNull() ?: return emptyList()
        val base = ex.connections
        val baseOpts = ex.options.orEmpty()
        val used = base.values.filter { it.isNotEmpty() }.toSet()
        val free = freeGpios.firstOrNull { it !in used } ?: "GPIO13"

        data class Trial(val kind: String, val pinId: String, val connections: Map<String, String>, val options: Map<String, Boolean>)
        val trials = mutableListOf<Trial>()
        fun addTrial(kind: String, pinId: String, ref: String) {
            trials += Trial(kind, pinId, base.toMutableMap().apply { put(pinId, ref) }, baseOpts)
        }

        for (p in part.pins) {
            if (base[p.id] == null) continue
            when (p.role) {
                "power-3v3" -> { addTrial("rail", p.id, "VIN"); addTrial("short", p.id, "GND") }
                "power-5v" -> { addTrial("rail", p.id, "3V3"); addTrial("short", p.id, "GND") }
                "power-3v3-or-5v" -> addTrial("short", p.id, "GND")
                "ground" -> { addTrial("ground", p.id, "3V3"); addTrial("ground", p.id, free) }
                "gpio-out", "pwm", "spi-sck", "spi-mosi", "spi-ss", "gpio-in-pullup" -> { addTrial("capability", p.id, "GPIO34"); addTrial("capability", p.id, "GPIO6") }
                "adc", "adc-5v" -> addTrial("capability", p.id, "GPIO4")
                "gpio-in", "gpio-in-5v", "gpio-any", "spi-miso", "i2c-sda", "i2c-scl" -> addTrial("capability", p.id, "GPIO6")
            }
            if (!p.role.startsWith("power") && p.role != "ground") addTrial("signal-on-power", p.id, "3V3")
        }

        for (o in part.wiringOptions) {
            if (baseOpts[o.id] == true) trials += Trial("divider", "", base, baseOpts.toMutableMap().apply { put(o.id, false) })
        }
        val sda = part.pins.firstOrNull { it.role == "i2c-sda" }
        val scl = part.pins.firstOrNull { it.role == "i2c-scl" }
        if (sda != null && scl != null && base[sda.id] != null && base[scl.id] != null) {
            trials += Trial("swap", sda.id, base.toMutableMap().apply { put(sda.id, base[scl.id]!!); put(scl.id, base[sda.id]!!) }, baseOpts)
        }
        val miso = part.pins.firstOrNull { it.role == "spi-miso" }
        val mosi = part.pins.firstOrNull { it.role == "spi-mosi" }
        if (miso != null && mosi != null && base[miso.id] != null && base[mosi.id] != null) {
            trials += Trial("swap", mosi.id, base.toMutableMap().apply { put(miso.id, base[mosi.id]!!); put(mosi.id, base[miso.id]!!) }, baseOpts)
        }

        val signals = part.pins.filter { !it.role.startsWith("power") && it.role != "ground" && base[it.id] != null }
        if (signals.size >= 2) {
            trials += Trial("conflict", signals[1].id, base.toMutableMap().apply { put(signals[1].id, base[signals[0].id]!!) }, baseOpts)
        }
        for (p in part.pins.filter { it.role == "contact" }) addTrial("contact", p.id, free)

        val priority = listOf("divider", "swap", "rail", "conflict", "contact", "capability", "short", "ground", "signal-on-power")
        val seen = mutableSetOf<String>()
        val candidates = mutableListOf<Pair<String, MistakeDemo>>()

        for (t in trials) {
            val r = WiringChecker.check(part, t.connections, t.options, content)
            val bad = r.findings.filter { it.severity != WiringSeverity.INFO }
            if (bad.isEmpty() || bad.size > 3) continue
            val f = bad.first()
            if (!seen.add(f.code)) continue
            candidates += t.kind to MistakeDemo("", f.title, f.detail, f.fix ?: "", if (f.severity == WiringSeverity.ERROR) "error" else "warning", f.pinId ?: t.pinId, t.connections, t.options)
        }

        candidates.sortBy { priority.indexOf(it.first).let { idx -> if (idx == -1) 99 else idx } }
        val picked = mutableListOf<MistakeDemo>()
        val usedKinds = mutableSetOf<String>()
        val usedIndices = mutableSetOf<Int>()
        candidates.forEachIndexed { idx, (k, d) ->
            if (picked.size < maxCount && usedKinds.add(k)) {
                usedIndices += idx
                picked += d.copy(id = "${part.id}-${picked.size}")
            }
        }
        candidates.forEachIndexed { idx, (_, d) ->
            if (picked.size < maxCount && idx !in usedIndices) {
                picked += d.copy(id = "${part.id}-${picked.size}")
            }
        }
        return picked
    }
}
