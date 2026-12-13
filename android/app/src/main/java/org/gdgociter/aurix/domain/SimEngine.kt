package org.gdgociter.aurix.domain

import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

enum class RfidReadState { READS, FLAKY, NONE }
enum class LedVerdict { OFF, DIM, GOOD, HIGH }

data class DemoCard(val id: String, val label: String, val uid: List<Int>, val registered: Boolean)

object SimEngine {
    val demoCards = listOf(
        DemoCard("card", "White card", listOf(0xA3, 0x4F, 0x12, 0x9C), true),
        DemoCard("fob", "Blue keyfob", listOf(0x29, 0xD1, 0x8B, 0x04), false),
    )

    val keypadLayout = listOf(
        listOf("1", "2", "3", "A"),
        listOf("4", "5", "6", "B"),
        listOf("7", "8", "9", "C"),
        listOf("*", "0", "#", "D"),
    )

    val supportedPartIds = setOf(
        "esp32", "breadboard", "hcsr04", "ir-obstacle", "sg90", "buzzer",
        "rc522", "keypad4x4", "pir", "dht11", "ldr", "mq2", "relay", "oled", "basic-kit",
    )

    fun hasSim(partId: String): Boolean = partId in supportedPartIds

    fun servoPulseUs(angle: Int): Int {
        val c = angle.coerceIn(0, 180)
        return (500.0 + (c / 180.0) * 2000.0).roundToInt()
    }

    fun servoDutyPercent(pulseUs: Int): Double = kotlin.math.round((pulseUs / 20000.0 * 100.0) * 10.0) / 10.0

    fun echoMicros(cm: Double): Double = kotlin.math.round((cm * 2.0) / 0.0343)

    fun cmFromEcho(micros: Double): Double = kotlin.math.round(((micros * 0.0343) / 2.0) * 10.0) / 10.0

    fun ultrasonicSees(cm: Double): Boolean = cm in 2.0..400.0

    data class IrOutputResult(val detected: Boolean, val outLevel: String, val effectiveRangeCm: Double)
    fun irOutput(distanceCm: Double, thresholdCm: Double, darkSurface: Boolean): IrOutputResult {
        val eff = if (darkSurface) thresholdCm * 0.45 else thresholdCm
        val seen = distanceCm <= eff
        return IrOutputResult(seen, if (seen) "LOW" else "HIGH", kotlin.math.round(eff * 10.0) / 10.0)
    }

    data class PirStepResult(val out: Boolean, val holdLeftMs: Int, val inRange: Boolean)
    fun pirStep(moving: Boolean, distM: Double, rangeM: Double, holdS: Int): PirStepResult {
        val inRange = moving && distM <= rangeM
        return PirStepResult(inRange, if (inRange) holdS * 1000 else 0, inRange)
    }

    fun dht11Frame(temp: Int, hum: Int): List<Int> {
        val h = hum.coerceIn(0, 100)
        val t = temp.coerceIn(-20, 80)
        val chk = (h + t) and 0xFF
        return listOf(h, 0, t, 0, chk)
    }

    fun dht11Valid(bytes: List<Int>): Boolean =
        bytes.size == 5 && ((bytes[0] + bytes[1] + bytes[2] + bytes[3]) and 0xFF) == bytes[4]

    fun adc12(volts: Double): Int {
        val c = volts.coerceIn(0.0, 3.3)
        return ((c / 3.3) * 4095.0).roundToInt().coerceIn(0, 4095)
    }

    fun divider(vin: Double, r1Ohms: Double, r2Ohms: Double): Double {
        if (r1Ohms + r2Ohms <= 0.0) return 0.0
        return kotlin.math.round((vin * (r2Ohms / (r1Ohms + r2Ohms))) * 100.0) / 100.0
    }

    fun ldrOhms(lightPercent: Double): Double {
        val p = lightPercent.coerceIn(0.0, 100.0) / 100.0
        return kotlin.math.round(100_000.0 * 0.005.pow(p))
    }

    fun ldrVolts(lightPercent: Double, risesWithLight: Boolean): Double {
        val p = lightPercent.coerceIn(0.0, 100.0) / 100.0
        val v = if (risesWithLight) (0.25 + p * 2.85) else (3.10 - p * 2.85)
        return kotlin.math.round(v * 100.0) / 100.0
    }

    fun mq2Analog(levelPercent: Double): Double {
        val p = levelPercent.coerceIn(0.0, 100.0) / 100.0
        return kotlin.math.round((0.65 + p * 4.15) * 100.0) / 100.0
    }

    fun mq2Digital(levelPercent: Double, tripPercent: Double): String = if (levelPercent >= tripPercent) "LOW" else "HIGH"

    fun relayEnergised(inLevel: String, activeLow: Boolean): Boolean =
        if (activeLow) inLevel == "LOW" else inLevel == "HIGH"

    fun beepGapMs(distanceCm: Int): Int {
        val d = distanceCm.coerceIn(10, 100)
        return (80.0 + ((d - 10) / 90.0) * (700.0 - 80.0)).roundToInt()
    }

    fun uidCheck(uid: List<Int>): Int = uid.fold(0) { acc, b -> acc xor b } and 0xFF

    fun rfidRead(cm: Double): RfidReadState = when {
        cm <= 3.0 -> RfidReadState.READS
        cm <= 5.0 -> RfidReadState.FLAKY
        else -> RfidReadState.NONE
    }

    fun oledLines(text: String, size: Int): List<String> {
        val cols = if (size == 1) 21 else 10
        val rows = if (size == 1) 8 else 4
        val out = mutableListOf<String>()
        for (raw in text.split('\n')) {
            var line = raw
            do {
                out += line.take(cols)
                line = line.drop(cols)
            } while (line.isNotEmpty())
        }
        return out.take(rows)
    }

    private val bandColours = listOf("black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white")

    fun resistorBands(ohms: Double): List<String> {
        val clamped = max(10.0, ohms)
        val exp = max(0, floor(log10(clamped)).toInt() - 1)
        val sig = (clamped / 10.0.pow(exp)).roundToInt()
        return listOf(
            bandColours[(sig / 10) % 10],
            bandColours[sig % 10],
            bandColours[min(exp, bandColours.lastIndex)],
            "gold",
        )
    }

    fun ledCurrentMa(supplyV: Double, forwardV: Double, ohms: Double): Double {
        if (ohms <= 0) return 0.0
        val mA = max(0.0, ((supplyV - forwardV) / ohms) * 1000.0)
        return kotlin.math.round(mA * 10.0) / 10.0
    }

    fun ledVerdict(mA: Double): LedVerdict = when {
        mA < 0.3 -> LedVerdict.OFF
        mA < 3.0 -> LedVerdict.DIM
        mA <= 20.0 -> LedVerdict.GOOD
        else -> LedVerdict.HIGH
    }

    fun formatOhms(ohms: Double): String = if (ohms >= 1000.0) {
        val k = kotlin.math.round((ohms / 1000.0) * 10.0) / 10.0
        val clean = if (k % 1.0 == 0.0) "${k.toInt()}" else "$k"
        "$clean kOhm"
    } else {
        "${ohms.toInt()} Ohm"
    }

    fun breadboardNet(col: Int, row: String): String {
        val upper = row in setOf("a", "b", "c", "d", "e")
        return "col:$col:${if (upper) "upper" else "lower"}"
    }

    fun breadboardRailNet(rail: String): String = "rail:$rail"
}
