package org.gdgociter.aurix.domain

import kotlinx.serialization.Serializable
import org.gdgociter.aurix.model.AurixContentBundle
import org.gdgociter.aurix.model.PartGuide

@Serializable
data class SystemPartInstance(
    val id: String,
    val partId: String,
    val label: String,
    val connections: Map<String, String> = emptyMap(),
    val options: Map<String, Boolean> = emptyMap(),
)

@Serializable
enum class BenchPowerSource { USB_5V, EXTERNAL_5V }

@Serializable
data class SystemEnvironment(
    val wifiOn: Boolean = true,
    val powerSource: BenchPowerSource = BenchPowerSource.USB_5V,
)

data class SystemPinClaim(
    val instanceId: String,
    val partId: String,
    val label: String,
    val pinId: String,
    val pinLabel: String,
    val role: String,
    val ref: String,
)

data class SystemFinding(
    val id: String,
    val scope: String,
    val severity: WiringSeverity,
    val instanceId: String? = null,
    val pinId: String? = null,
    val esp32Pin: String? = null,
    val title: String,
    val detail: String,
    val fix: String? = null,
)

data class SystemPowerBreakdown(
    val instanceId: String,
    val label: String,
    val rail: String,
    val ma: Int,
)

data class SystemPowerBudget(
    val esp32Ma: Int,
    val fiveVoltMa: Int,
    val threeThreeVoltMa: Int,
    val usbLimitMa: Int,
    val regulator3v3LimitMa: Int,
    val usbOverloaded: Boolean,
    val regulatorOverloaded: Boolean,
    val perPart: List<SystemPowerBreakdown>,
)

data class HardwareBomModule(val partId: String, val label: String, val count: Int)
data class ResistorPairItem(val partLabel: String, val description: String)

data class HardwareBom(
    val modules: List<HardwareBomModule>,
    val signalWires: Int,
    val powerGroundWires: Int,
    val resistorPairs: List<ResistorPairItem>,
    val needsBreadboardRails: Boolean,
    val needsExternal5vSupply: Boolean,
) {
    val totalJumperWires: Int get() = signalWires + powerGroundWires
}

@Serializable
data class SavedBenchSnapshot(
    val id: String,
    val name: String,
    val parts: List<SystemPartInstance>,
    val env: SystemEnvironment,
    val savedAtIso: String,
)

data class SystemResult(
    val verdict: WiringVerdict,
    val findings: List<SystemFinding>,
    val pinClaims: Map<String, List<SystemPinClaim>>,
    val partResults: Map<String, WiringResult>,
    val power: SystemPowerBudget,
    val usableGpioCount: Int,
    val usedGpios: List<String>,
    val freeGpios: List<String>,
    val starterCode: String,
)

object SystemBenchEngine {
    val benchPartIds = listOf(
        "hcsr04", "ir-obstacle", "sg90", "buzzer", "rc522", "keypad4x4",
        "pir", "dht11", "ldr", "mq2", "relay", "oled",
    )

    private val sharedRails = setOf("GND", "3V3", "VIN")
    private val spiSharedRoles = setOf("spi-sck", "spi-miso", "spi-mosi")
    private val estMa = mapOf(
        "esp32" to ("NONE" to 240), "hcsr04" to ("VIN" to 15), "ir-obstacle" to ("3V3" to 20),
        "sg90" to ("VIN" to 250), "buzzer" to ("VIN" to 30), "rc522" to ("3V3" to 26),
        "keypad4x4" to ("NONE" to 1), "pir" to ("VIN" to 15), "dht11" to ("3V3" to 2),
        "ldr" to ("3V3" to 5), "mq2" to ("VIN" to 160), "relay" to ("VIN" to 75), "oled" to ("3V3" to 20),
    )
    private val preferredSafeGpios = listOf(
        "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO13", "GPIO16", "GPIO17",
        "GPIO32", "GPIO33", "GPIO4", "GPIO23", "GPIO19", "GPIO18", "GPIO21", "GPIO22", "GPIO5",
    )
    private val adc1Pins = listOf("GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO36", "GPIO39")
    private val inputOnlyPins = listOf("GPIO34", "GPIO35", "GPIO36", "GPIO39")

    fun createTrackPreset(trackId: Int, content: AurixContentBundle): List<SystemPartInstance> {
        val plan = content.pinPlans.firstOrNull { it.trackId == trackId } ?: return emptyList()
        return plan.parts.mapIndexed { idx, p ->
            SystemPartInstance("${p.partId}-${idx + 1}", p.partId, p.label, p.connections, p.options.orEmpty())
        }
    }

    fun createBlankInstance(partId: String, existing: List<SystemPartInstance>, content: AurixContentBundle): SystemPartInstance {
        val count = existing.count { it.partId == partId } + 1
        val suffix = if (count > 1) " $count" else ""
        val short = content.partShort[partId] ?: partId
        val opts = content.parts.firstOrNull { it.id == partId }
            ?.wiringOptions?.filter { it.default == true }?.associate { it.id to true }.orEmpty()
        return SystemPartInstance("$partId-${System.nanoTime().toString(36)}-$count", partId, "$short$suffix", emptyMap(), opts)
    }

    fun analyze(parts: List<SystemPartInstance>, env: SystemEnvironment, content: AurixContentBundle): SystemResult {
        val pinClaims = mutableMapOf<String, MutableList<SystemPinClaim>>()
        val partResults = mutableMapOf<String, WiringResult>()
        val findings = mutableListOf<SystemFinding>()
        var incomplete = false
        val partById = content.parts.associateBy { it.id }

        for (inst in parts) {
            val part = partById[inst.partId] ?: continue
            val res = WiringChecker.check(part, inst.connections, inst.options, content)
            partResults[inst.id] = res
            if (res.verdict == WiringVerdict.INCOMPLETE) incomplete = true

            for (f in res.findings) {
                var sev = f.severity
                var detail = f.detail
                if (f.code == "esp32.adc2-wifi" && !env.wifiOn) {
                    sev = WiringSeverity.WARNING
                    detail += " Wi-Fi is off in this test, though switching Wi-Fi on later will block ADC2."
                }
                val scope = when {
                    f.code == "esp32.adc2-wifi" -> "radio"
                    f.code.startsWith("esp32.strapping") || f.code.startsWith("esp32.uart0") -> "boot"
                    else -> "part"
                }
                findings += SystemFinding(
                    id = "${inst.id}:${f.code}:${f.pinId.orEmpty()}:${f.esp32Pin.orEmpty()}",
                    scope = scope,
                    severity = if (f.code.startsWith("wiring.not-connected")) WiringSeverity.INFO else sev,
                    instanceId = inst.id,
                    pinId = f.pinId,
                    esp32Pin = f.esp32Pin,
                    title = "${inst.label}: ${f.title}",
                    detail = detail,
                    fix = f.fix,
                )
            }

            for (pin in part.pins) {
                val ref = inst.connections[pin.id]?.trim()?.takeIf { it.isNotEmpty() } ?: continue
                pinClaims.getOrPut(ref) { mutableListOf() } += SystemPinClaim(inst.id, inst.partId, inst.label, pin.id, pin.label, pin.role, ref)
            }
        }

        for ((ref, claims) in pinClaims) {
            if (ref in sharedRails || claims.size < 2) continue
            if (claims.map { it.instanceId }.toSet().size < 2) continue
            val allSda = claims.all { it.role == "i2c-sda" }
            val allScl = claims.all { it.role == "i2c-scl" }
            val allSpiBus = claims.all { it.role in spiSharedRoles } && claims.map { it.role }.toSet().size == 1
            when {
                allSda || allScl -> findings += SystemFinding("bus:i2c:$ref", "bus", WiringSeverity.INFO, esp32Pin = ref, title = "Shared I2C bus on $ref", detail = "${claims.joinToString(" and ") { it.label }} share $ref.")
                allSpiBus -> findings += SystemFinding("bus:spi:$ref", "bus", WiringSeverity.INFO, esp32Pin = ref, title = "Shared SPI line on $ref", detail = "${claims.joinToString(" and ") { it.label }} share $ref. Keep distinct SS pins.")
                else -> {
                    val ss = claims.all { it.role == "spi-ss" }
                    findings += SystemFinding(
                        id = "conflict:$ref",
                        scope = "conflict",
                        severity = WiringSeverity.ERROR,
                        esp32Pin = ref,
                        title = if (ss) "Two SPI devices share SS on $ref" else "GPIO collision on $ref",
                        detail = "${claims.joinToString(", ") { "${it.label} (${it.pinLabel})" }} all claim $ref.",
                        fix = "Move one signal to a free GPIO or tap Auto-route.",
                    )
                }
            }
        }

        if (parts.count { it.partId == "oled" } > 1) {
            findings += SystemFinding("usability:dual-oled", "usability", WiringSeverity.WARNING, title = "Two OLED displays default to 0x3C", detail = "Switch one OLED address jumper to 0x3D or keep one OLED per I2C bus.", fix = "Use one OLED or move 0x3D jumper.")
        }
        val sonars = parts.count { it.partId == "hcsr04" }
        if (sonars > 1) {
            findings += SystemFinding("usability:dual-sonar", "usability", WiringSeverity.INFO, title = "Stagger ultrasonic triggers by 60 ms", detail = "$sonars HC-SR04 sensors must alternate triggers so echoes do not interfere.")
        }

        val power = estimatePower(parts, env)
        if (power.usbOverloaded) {
            findings += SystemFinding("power:usb-brownout", "power", WiringSeverity.WARNING, title = "Peak draw (~${power.fiveVoltMa} mA) exceeds 500 mA USB budget", detail = "Servos, MQ-2 heaters, and relays can trigger brownouts.", fix = "Use an external 5 V supply with common GND.")
        }
        if (power.regulatorOverloaded) {
            findings += SystemFinding("power:3v3-ldo", "power", WiringSeverity.WARNING, title = "High 3.3 V LDO draw (~${power.threeThreeVoltMa} mA)", detail = "Watch onboard 3.3 V regulator temperature.", fix = "Move 5 V-tolerant modules to VIN.")
        }

        findings.sortBy { it.severity.rank }
        val gpioMap = content.gpioInfo.associateBy { it.gpio }
        val uniqueBoardGpios = (content.esp32Board.left + content.esp32Board.right).map { it.ref }.filter { it.startsWith("GPIO") }.distinct()
        val used = uniqueBoardGpios.filter { !pinClaims[it].isNullOrEmpty() }
        val free = uniqueBoardGpios.filter { ref ->
            val n = GpioEngine.gpioNumber(ref) ?: return@filter false
            val g = gpioMap[n] ?: return@filter false
            !g.flash && !g.uart0 && n != 12 && pinClaims[ref].isNullOrEmpty()
        }

        val verdict = when {
            findings.any { it.severity == WiringSeverity.ERROR } -> WiringVerdict.ERRORS
            findings.any { it.severity == WiringSeverity.WARNING } -> WiringVerdict.WARNINGS
            parts.isEmpty() || incomplete -> WiringVerdict.INCOMPLETE
            else -> WiringVerdict.OK
        }
        return SystemResult(verdict, findings, pinClaims, partResults, power, used.size + free.size, used, free, buildStarterCode(parts, env, partById))
    }

    fun estimatePower(parts: List<SystemPartInstance>, env: SystemEnvironment): SystemPowerBudget {
        val espMa = if (env.wifiOn) 240 else 85
        var fiveV = espMa
        var threeThree = 0
        val perPart = mutableListOf<SystemPowerBreakdown>()

        for (inst in parts) {
            val (defaultRail, ma) = estMa[inst.partId] ?: ("NONE" to 10)
            val supply = inst.connections["VCC"] ?: inst.connections["3V3"]
            val rail = when (supply) {
                "3V3" -> "3V3"
                "VIN" -> "VIN"
                else -> defaultRail
            }
            if (rail == "3V3") threeThree += ma else if (rail == "VIN") fiveV += ma
            if (ma > 0) perPart += SystemPowerBreakdown(inst.id, inst.label, rail, ma)
        }
        return SystemPowerBudget(
            espMa, fiveV, threeThree, 500, 300,
            env.powerSource == BenchPowerSource.USB_5V && fiveV >= 500,
            threeThree >= 300, perPart,
        )
    }

    fun estimateBom(parts: List<SystemPartInstance>, result: SystemResult, env: SystemEnvironment, content: AurixContentBundle): HardwareBom {
        val partById = content.parts.associateBy { it.id }
        val counts = mutableMapOf<String, Int>()
        var sig = 0
        var pwr = 0
        val dividers = mutableListOf<ResistorPairItem>()

        for (inst in parts) {
            counts[inst.partId] = (counts[inst.partId] ?: 0) + 1
            for (pin in partById[inst.partId]?.pins.orEmpty()) {
                if (pin.role == "none" || pin.role == "contact") continue
                val ref = inst.connections[pin.id]?.trim()?.takeIf { it.isNotEmpty() } ?: continue
                if (ref in sharedRails) pwr++ else sig++
            }
            if (inst.partId == "hcsr04" && !inst.connections["ECHO"].isNullOrBlank()) {
                dividers += ResistorPairItem(inst.label, "1 kOhm + 2 kOhm divider on ECHO (5 V -> 3.3 V)")
            }
            if (inst.partId == "mq2" && (!inst.connections["AO"].isNullOrBlank() || !inst.connections["DO"].isNullOrBlank())) {
                dividers += ResistorPairItem(inst.label, "10 kOhm + 20 kOhm divider on MQ-2 output")
            }
        }
        val ordered = content.parts.mapNotNull { p -> counts[p.id]?.let { HardwareBomModule(p.id, content.partShort[p.id] ?: p.id, it) } }
        return HardwareBom(ordered, sig, pwr, dividers, parts.size >= 2 && pwr >= 3, env.powerSource == BenchPowerSource.EXTERNAL_5V || result.power.usbOverloaded)
    }

    fun autoRoute(parts: List<SystemPartInstance>, env: SystemEnvironment, content: AurixContentBundle): List<SystemPartInstance> {
        val partById = content.parts.associateBy { it.id }
        val gpioMap = content.gpioInfo.associateBy { it.gpio }
        val claimed = mutableSetOf<String>()

        if (parts.any { inst -> partById[inst.partId]?.pins.orEmpty().any { it.role == "i2c-sda" || it.role == "i2c-scl" } }) {
            claimed += "GPIO21"; claimed += "GPIO22"
        }
        if (parts.any { inst -> partById[inst.partId]?.pins.orEmpty().any { it.role.startsWith("spi-") } }) {
            claimed += "GPIO18"; claimed += "GPIO19"; claimed += "GPIO23"
        }

        fun pickSafeGpio(role: String): String? {
            when (role) {
                "i2c-sda" -> return "GPIO21"
                "i2c-scl" -> return "GPIO22"
                "spi-sck" -> return "GPIO18"
                "spi-miso" -> return "GPIO19"
                "spi-mosi" -> return "GPIO23"
                "spi-ss" -> if (claimed.add("GPIO5")) return "GPIO5"
                "adc", "adc-5v" -> {
                    val pool = if (env.wifiOn) adc1Pins else adc1Pins + preferredSafeGpios
                    for (ref in pool) {
                        val n = GpioEngine.gpioNumber(ref) ?: continue
                        val g = gpioMap[n] ?: continue
                        if (g.adc != null && !(env.wifiOn && g.adc.unit != 1) && claimed.add(ref)) return ref
                    }
                }
                "gpio-in", "gpio-in-5v" -> {
                    for (ref in preferredSafeGpios + inputOnlyPins) {
                        if (claimed.add(ref)) return ref
                    }
                }
            }
            for (ref in preferredSafeGpios) {
                val n = GpioEngine.gpioNumber(ref) ?: continue
                val g = gpioMap[n] ?: continue
                if (!g.inputOnly && !g.flash && !g.uart0 && claimed.add(ref)) return ref
            }
            return null
        }

        return parts.map { inst ->
            val part = partById[inst.partId] ?: return@map inst
            val nextConn = mutableMapOf<String, String>()
            val nextOpts = inst.options.toMutableMap()
            for (p in part.pins) {
                if (p.role == "none" || p.role == "contact") continue
                when (p.role) {
                    "ground" -> nextConn[p.id] = "GND"
                    "power-3v3", "power-3v3-or-5v" -> nextConn[p.id] = "3V3"
                    "power-5v" -> nextConn[p.id] = "VIN"
                    else -> {
                        if ((inst.partId == "ldr" || inst.partId == "mq2") && p.id == "DO") continue
                        if (inst.partId == "rc522" && p.id == "IRQ") continue
                        pickSafeGpio(p.role)?.let { nextConn[p.id] = it }
                    }
                }
            }
            part.wiringOptions.forEach { nextOpts[it.id] = true }
            inst.copy(connections = nextConn, options = nextOpts)
        }
    }

    private fun buildStarterCode(parts: List<SystemPartInstance>, env: SystemEnvironment, partById: Map<String, PartGuide>): String {
        if (parts.isEmpty()) return "// Add components to generate a conflict-free ESP32 sketch."
        val lines = mutableListOf(
            "// AURIX native multi-component pin map",
            if (env.wifiOn) "#include <WiFi.h>" else "// Wi-Fi disabled in bench configuration",
        )
        var needsWire = false
        var needsSpi = false
        val defs = mutableListOf<String>()

        for (inst in parts) {
            val part = partById[inst.partId] ?: continue
            val prefix = inst.label.uppercase().replace(Regex("[^A-Z0-9]+"), "_").trim('_')
            defs += "// ${inst.label} (${part.name})"
            for (p in part.pins) {
                if (p.role == "none" || p.role == "contact") continue
                if (p.role == "i2c-sda" || p.role == "i2c-scl") needsWire = true
                if (p.role.startsWith("spi-")) needsSpi = true
                val ref = inst.connections[p.id]?.trim()?.takeIf { it.isNotEmpty() } ?: continue
                if (ref in sharedRails || ref == "EN") {
                    defs += "//   ${p.label} -> $ref"
                } else {
                    GpioEngine.gpioNumber(ref)?.let { defs += "const int ${prefix}_${p.id} = $it;" }
                }
            }
        }
        if (needsWire) lines += "#include <Wire.h>"
        if (needsSpi) lines += "#include <SPI.h>"
        lines += ""
        lines += defs
        lines += ""
        lines += "void setup() {"
        lines += "  Serial.begin(115200);"
        if (needsWire) lines += "  Wire.begin(21, 22);"
        if (needsSpi) lines += "  SPI.begin();"
        lines += "}"
        lines += ""
        lines += "void loop() {"
        lines += "  // Read sensors safely and stagger ultrasonic triggers."
        lines += "}"
        return lines.joinToString("\n")
    }
}

