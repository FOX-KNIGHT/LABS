package org.gdgociter.aurix.domain

import org.gdgociter.aurix.model.AurixContentBundle
import org.gdgociter.aurix.model.PartGuide

enum class WiringSeverity(val rank: Int) {
    ERROR(0),
    WARNING(1),
    INFO(2),
}

enum class PinStatus { OK, WARN, ERROR, UNSET }
enum class WiringVerdict { OK, WARNINGS, ERRORS, INCOMPLETE }

data class WiringFinding(
    val code: String,
    val severity: WiringSeverity,
    val pinId: String? = null,
    val esp32Pin: String? = null,
    val title: String,
    val detail: String,
    val fix: String? = null,
)

data class WiringResult(
    val findings: List<WiringFinding>,
    val pinStatus: Map<String, PinStatus>,
    val verdict: WiringVerdict,
)

object GpioEngine {
    fun gpioNumber(ref: String): Int? = if (ref.startsWith("GPIO")) ref.drop(4).toIntOrNull() else null

    fun describeRef(ref: String, content: AurixContentBundle): String {
        when (ref) {
            "3V3" -> return "3V3 pin: safe 3.3 V supply for 3.3 V parts."
            "VIN" -> return "VIN pin: 5 V from USB. Never wire directly to a GPIO."
            "GND" -> return "GND pin: 0 V ground reference (both GND pins are joined)."
            "EN" -> return "EN pin: reset input. Pulling LOW restarts the chip."
        }
        val n = gpioNumber(ref) ?: return "$ref: unknown pin."
        val g = content.gpioInfo.firstOrNull { it.gpio == n } ?: return "GPIO $n: does not exist on ESP32-WROOM-32."
        if (g.flash) return "GPIO $n: SPI flash pin, never use."
        val bits = mutableListOf<String>()
        if (g.inputOnly) bits += "input-only, no internal pull-up"
        if (g.uart0) bits += if (n == 1) "USB serial TX, avoid" else "USB serial RX, avoid"
        if (g.strapping) bits += if (n == 12) "boot strapping pin, avoid" else "boot strapping pin"
        g.i2cDefault?.let { bits += if (it == "sda") "default I2C SDA" else "default I2C SCL" }
        g.vspi?.let { bits += "default VSPI ${it.uppercase()}" }
        g.adc?.let {
            bits += if (it.unit == 1) "ADC1 ch ${it.channel}" else "ADC2 ch ${it.channel}, blocked by Wi-Fi"
        }
        return "GPIO $n: ${if (bits.isEmpty()) "general purpose pin" else bits.joinToString(", ")}."
    }
}

object WiringChecker {
    private val optionalPinsMap = mapOf("rc522" to setOf("IRQ"))
    private val anyOfMap = mapOf("ldr" to listOf(listOf("AO", "DO")), "mq2" to listOf(listOf("AO", "DO")))
    private val followsVccMap = mapOf(
        "ir-obstacle" to listOf("OUT"),
        "dht11" to listOf("DATA"),
        "ldr" to listOf("DO", "AO"),
        "oled" to listOf("SDA", "SCL"),
    )
    private val followsWhyMap = mapOf(
        "ir-obstacle" to "The IR module's output pulls up to its own supply, reaching 5 V on VIN.",
        "dht11" to "The DHT11 data pull-up reaches 5 V when powered from VIN.",
        "ldr" to "LDR outputs follow module VCC, reaching 5 V on VIN.",
        "oled" to "OLED I2C pull-ups rise to 5 V when powered from VIN.",
    )
    private val underPoweredMap = mapOf(
        "hcsr04" to "HC-SR04 requires 5 V; on 3.3 V it misses echoes.",
        "sg90" to "SG90 servo requires ~5 V; on 3.3 V it jitters or stalls.",
        "pir" to "HC-SR501 PIR requires 5 V on VCC (OUT stays 3.3 V).",
        "mq2" to "MQ-2 gas heater requires 5 V.",
        "relay" to "5 V relay coil needs 5 V to latch cleanly.",
    )
    private val needsOutput = setOf("gpio-out", "pwm", "spi-sck", "spi-mosi", "spi-ss", "i2c-sda", "i2c-scl")
    private val powerRoles = setOf("power-3v3", "power-5v", "power-3v3-or-5v")
    private val sharedRefs = setOf("GND", "3V3", "VIN")

    private data class FiveVSpec(val opt: String, val title: String, val detail: String, val fix: String, val divider: String)
    private val fiveVDetails = mapOf(
        "hcsr04.ECHO" to FiveVSpec("echoDivider", "ECHO sends 5 V into the ESP32", "HC-SR04 outputs a 5 V echo pulse; ESP32 GPIOs are 3.3 V max.", "Add a 1 kOhm + 2 kOhm divider before the GPIO.", "Divider keeps ECHO <= 3.3 V."),
        "mq2.AO" to FiveVSpec("aoDivider", "AO can reach ~5 V", "MQ-2 heater runs on 5 V and can drive AO above 3.3 V.", "Add a 10 kOhm + 20 kOhm divider before ADC1.", "Divider keeps ADC1 <= 3.3 V."),
        "mq2.DO" to FiveVSpec("doDivider", "DO sends 5 V into the ESP32", "MQ-2 digital output follows 5 V.", "Add a 10 kOhm + 20 kOhm divider before the GPIO.", "Divider keeps DO <= 3.3 V."),
    )

    fun requiredPins(part: PartGuide): List<String> {
        val skip = (optionalPinsMap[part.id].orEmpty() + anyOfMap[part.id].orEmpty().flatten()).toSet()
        return part.pins.filter { it.role != "none" && it.role != "contact" && it.id !in skip }.map { it.id }
    }

    fun check(
        part: PartGuide,
        connections: Map<String, String>,
        options: Map<String, Boolean> = emptyMap(),
        content: AurixContentBundle,
    ): WiringResult {
        val checkable = part.pins.filter { it.role != "none" && it.role != "contact" }
        if (checkable.isEmpty()) return WiringResult(emptyList(), emptyMap(), WiringVerdict.OK)

        val gpioMap = content.gpioInfo.associateBy { it.gpio }
        val boardRefs = (content.esp32Board.left + content.esp32Board.right).map { it.ref }.toSet()
        val refs = part.pins.associate { p -> p.id to connections[p.id]?.trim()?.takeIf { it.isNotEmpty() } }

        fun optEnabled(id: String): Boolean = options[id] ?: (part.wiringOptions.firstOrNull { it.id == id }?.default == true)

        val findings = mutableListOf<WiringFinding>()
        fun add(code: String, sev: WiringSeverity, pinId: String?, esp: String?, title: String, detail: String, fix: String? = null) {
            findings += WiringFinding(code, sev, pinId, esp, title, detail, fix)
        }

        val vccRef = refs["VCC"] ?: refs["3V3"]

        for (pin in part.pins) {
            val raw = refs[pin.id] ?: continue
            if (pin.role == "none") continue
            if (pin.role == "contact") {
                add("contact.on-esp32", WiringSeverity.ERROR, pin.id, raw, "${pin.label} must never touch ESP32", "Relay load contacts are isolated from microcontroller pins.", "Remove wire.")
                continue
            }
            if (raw == "EN") {
                add("esp32.en-as-signal", WiringSeverity.ERROR, pin.id, raw, "EN is the reset pin", "Signal transitions on EN reboot the board.", "Pick a GPIO.")
                continue
            }
            val gpioNum = GpioEngine.gpioNumber(raw)
            val isPowerTarget = raw in sharedRefs
            if (!isPowerTarget && gpioNum == null) {
                add("esp32.unknown-pin", WiringSeverity.ERROR, pin.id, null, "\"$raw\" is not an ESP32 pin", "Select 3V3, VIN, GND or a header GPIO.", "Pick a valid pin.")
                continue
            }

            when {
                pin.role in powerRoles -> {
                    val good = if (pin.role == "power-5v") "VIN (5 V from USB)" else "3V3"
                    when {
                        raw == "GND" -> add("power.short-to-gnd", WiringSeverity.ERROR, pin.id, raw, "${pin.label} is shorted to GND", "Power wired to GND creates a direct short.", "Move to $good.")
                        gpioNum != null -> add("power.on-gpio", WiringSeverity.ERROR, pin.id, raw, "${pin.label} wired to GPIO", "GPIOs cannot power hardware modules.", "Move to $good.")
                        pin.role == "power-3v3" && raw == "VIN" -> add(
                            if (part.id == "rc522") "rc522.vcc-5v" else "power.3v3-part-on-vin",
                            WiringSeverity.ERROR, pin.id, raw, "${part.short} must run on 3.3 V", "VIN supplies 5 V and can damage ${part.short}.", "Move wire to 3V3.",
                        )
                        pin.role == "power-5v" && raw == "3V3" -> add(
                            "power.5v-part-on-3v3", WiringSeverity.WARNING, pin.id, raw, "${part.short} needs 5 V", underPoweredMap[part.id] ?: "${part.short} expects 5 V.", "Move to VIN.",
                        )
                    }
                }
                pin.role == "ground" -> if (raw != "GND") {
                    add("ground.not-gnd", WiringSeverity.ERROR, pin.id, raw, "${pin.label} must go to GND", "Return current needs a real GND pin.", "Move to GND.")
                }
                isPowerTarget -> add("esp32.signal-on-power-pin", WiringSeverity.ERROR, pin.id, raw, "${pin.label} is a signal pin", "Wiring a signal line to $raw shorts or locks it.", "Move to a GPIO.")
                gpioNum != null -> {
                    val g = gpioMap[gpioNum]
                    if (g == null) {
                        add("esp32.no-such-gpio", WiringSeverity.ERROR, pin.id, raw, "GPIO $gpioNum does not exist", "ESP32 lacks GPIO $gpioNum.", "Pick a board GPIO.")
                        continue
                    }
                    if (g.flash) {
                        add("esp32.flash-pin", WiringSeverity.ERROR, pin.id, raw, "GPIO $gpioNum is a flash pin", "GPIOs 6–11 belong to SPI flash and crash the MCU.", "Move to a safe GPIO.")
                        continue
                    }
                    if (gpioNum != 0 && "GPIO$gpioNum" !in boardRefs) {
                        add("esp32.not-on-board", WiringSeverity.ERROR, pin.id, raw, "GPIO $gpioNum not exposed", "Not brought out on the 30-pin DevKit.", "Pick a board pin.")
                        continue
                    }
                    if (pin.role in needsOutput && g.inputOnly) {
                        add("esp32.input-only-output", WiringSeverity.ERROR, pin.id, raw, "GPIO $gpioNum cannot output", "GPIOs 34–39 are input-only.", "Move to an output GPIO.")
                    }
                    if (pin.role == "gpio-in-pullup" && g.noInternalPull) {
                        add("esp32.no-internal-pullup", WiringSeverity.ERROR, pin.id, raw, "GPIO $gpioNum lacks internal pull-up", "GPIOs 34–39 need external pull-ups.", "Switch GPIO or add 10 kOhm pull-up.")
                    }
                    if (g.uart0) {
                        add("esp32.uart0-pin", WiringSeverity.WARNING, pin.id, raw, "GPIO $gpioNum shares USB serial", "TX0/RX0 carry Serial Monitor traffic.", "Prefer GPIO 16 or 17.")
                    }
                    if (gpioNum == 5 && pin.role != "spi-ss") {
                        add("esp32.gpio5-boot-pin", WiringSeverity.INFO, pin.id, raw, "GPIO 5 is a boot pin", "Pulled HIGH at boot; default VSPI SS.", null)
                    } else if (g.strapping && gpioNum != 5) {
                        add("esp32.strapping-pin", WiringSeverity.WARNING, pin.id, raw, "GPIO $gpioNum is a boot strapping pin", "Keep unloaded at reset/boot.", "Prefer non-strapping GPIO.")
                    }
                    if (pin.role == "adc" || pin.role == "adc-5v") {
                        when {
                            g.adc == null -> add("esp32.not-adc", WiringSeverity.ERROR, pin.id, raw, "GPIO $gpioNum cannot read analog", "Not connected to ADC.", "Use ADC1 (GPIO 32–39).")
                            g.adc.unit == 2 -> add("esp32.adc2-wifi", WiringSeverity.ERROR, pin.id, raw, "GPIO $gpioNum uses ADC2 (blocked by Wi-Fi)", "Wi-Fi disables ADC2 reads.", "Move to ADC1 (GPIO 32–39).")
                        }
                    }
                    if (pin.role == "gpio-in-5v" || pin.role == "adc-5v") {
                        val meta = fiveVDetails["${part.id}.${pin.id}"]
                        val codePrefix = "${part.id}.${pin.id.lowercase()}"
                        if (meta != null && optEnabled(meta.opt)) {
                            add("$codePrefix-divider", WiringSeverity.INFO, pin.id, raw, "Divider on ${pin.label}", meta.divider, "Verify resistor values.")
                        } else if (vccRef != "3V3") {
                            add("$codePrefix-5v", WiringSeverity.ERROR, pin.id, raw, meta?.title ?: "${pin.label} sends 5 V", meta?.detail ?: "Exceeds 3.3 V GPIO limit.", meta?.fix ?: "Insert 1 kOhm + 2 kOhm divider.")
                        }
                    }
                }
            }
        }

        if (refs["VCC"] == "VIN") {
            for (pid in followsVccMap[part.id].orEmpty()) {
                val raw = refs[pid] ?: continue
                if (GpioEngine.gpioNumber(raw) == null) continue
                val p = part.pins.firstOrNull { it.id == pid } ?: continue
                add("${part.id}.${pid.lowercase()}-5v", WiringSeverity.ERROR, pid, raw, "${p.label} carries 5 V", "${followsWhyMap[part.id] ?: "Follows VCC."} ESP32 GPIOs are 3.3 V max.", "Move VCC to 3V3.")
            }
        }

        val sdaPin = part.pins.firstOrNull { it.role == "i2c-sda" }
        val sclPin = part.pins.firstOrNull { it.role == "i2c-scl" }
        if (sdaPin != null && sclPin != null && refs[sdaPin.id] == "GPIO22" && refs[sclPin.id] == "GPIO21") {
            add("i2c.swapped", WiringSeverity.ERROR, sdaPin.id, refs[sdaPin.id], "SDA and SCL are swapped", "Defaults are SDA 21, SCL 22.", "Swap SDA to GPIO 21 and SCL to GPIO 22.")
            add("i2c.swapped", WiringSeverity.ERROR, sclPin.id, refs[sclPin.id], "SDA and SCL are swapped", "Defaults are SDA 21, SCL 22.", "Swap SDA to GPIO 21 and SCL to GPIO 22.")
        }

        val miso = part.pins.firstOrNull { it.role == "spi-miso" }
        val mosi = part.pins.firstOrNull { it.role == "spi-mosi" }
        if (miso != null && mosi != null && refs[mosi.id] == "GPIO19" && refs[miso.id] == "GPIO23") {
            add("spi.mosi-miso-swapped", WiringSeverity.ERROR, miso.id, refs[miso.id], "MOSI and MISO are swapped", "Default VSPI is MOSI 23 and MISO 19.", "Swap MOSI/MISO.")
            add("spi.mosi-miso-swapped", WiringSeverity.ERROR, mosi.id, refs[mosi.id], "MOSI and MISO are swapped", "Default VSPI is MOSI 23 and MISO 19.", "Swap MOSI/MISO.")
        }

        val byRef = mutableMapOf<String, MutableList<String>>()
        for (p in part.pins) {
            refs[p.id]?.let { byRef.getOrPut(it) { mutableListOf() } += p.id }
        }
        for ((ref, ids) in byRef) {
            if (ids.size >= 2 && ref !in sharedRefs) {
                for (pid in ids) {
                    add("wiring.pin-conflict", WiringSeverity.ERROR, pid, ref, "Multiple pins share $ref", "One GPIO cannot drive multiple pins.", "Give each pin a distinct GPIO.")
                }
            }
        }

        var missing = 0
        for (req in requiredPins(part)) {
            if (refs[req] == null) {
                missing++
                part.pins.firstOrNull { it.id == req }?.let { p ->
                    add("wiring.not-connected", WiringSeverity.INFO, req, null, "${p.label} not connected yet", "Suggested: ${p.connectTo}")
                }
            }
        }
        for (group in anyOfMap[part.id].orEmpty()) {
            if (group.none { refs[it] != null }) {
                missing++
                add("wiring.not-connected-group", WiringSeverity.INFO, group.firstOrNull(), null, "${group.joinToString(" or ")} not connected", "Connect at least one signal output.")
            }
        }

        findings.sortBy { it.severity.rank }
        val status = part.pins.associate { p ->
            if (refs[p.id] == null) {
                p.id to PinStatus.UNSET
            } else {
                val mine = findings.filter { it.pinId == p.id }
                p.id to when {
                    mine.any { it.severity == WiringSeverity.ERROR } -> PinStatus.ERROR
                    mine.any { it.severity == WiringSeverity.WARNING } -> PinStatus.WARN
                    else -> PinStatus.OK
                }
            }
        }
        val verdict = when {
            findings.any { it.severity == WiringSeverity.ERROR } -> WiringVerdict.ERRORS
            findings.any { it.severity == WiringSeverity.WARNING } -> WiringVerdict.WARNINGS
            missing > 0 -> WiringVerdict.INCOMPLETE
            else -> WiringVerdict.OK
        }
        return WiringResult(findings, status, verdict)
    }
}

