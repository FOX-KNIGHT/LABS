package org.gdgociter.aurix.domain

import kotlin.math.roundToInt

data class BandColorSpec(
    val id: String,
    val label: String,
    val digit: Int? = null,
    val multiplier: Double? = null,
    val tolerance: String? = null,
    val colorHex: Long,
)

data class ResistorDecodeResult(
    val ohms: Double,
    val formatted: String,
    val tolerance: String,
)

data class DividerResult(
    val vout: Double,
    val currentMa: Double,
    val safeForEsp32: Boolean,
)

object ResistorEngine {
    val bands = listOf(
        BandColorSpec("black", "Black (0)", digit = 0, multiplier = 1.0, colorHex = 0xFF151922),
        BandColorSpec("brown", "Brown (1)", digit = 1, multiplier = 10.0, tolerance = "+/-1%", colorHex = 0xFF7B3F1D),
        BandColorSpec("red", "Red (2)", digit = 2, multiplier = 100.0, tolerance = "+/-2%", colorHex = 0xFFE53935),
        BandColorSpec("orange", "Orange (3)", digit = 3, multiplier = 1000.0, colorHex = 0xFFFB8C00),
        BandColorSpec("yellow", "Yellow (4)", digit = 4, multiplier = 10000.0, colorHex = 0xFFFDD835),
        BandColorSpec("green", "Green (5)", digit = 5, multiplier = 100000.0, tolerance = "+/-0.5%", colorHex = 0xFF43A047),
        BandColorSpec("blue", "Blue (6)", digit = 6, multiplier = 1000000.0, tolerance = "+/-0.25%", colorHex = 0xFF1E88E5),
        BandColorSpec("violet", "Violet (7)", digit = 7, colorHex = 0xFF8E24AA),
        BandColorSpec("grey", "Grey (8)", digit = 8, colorHex = 0xFF78909C),
        BandColorSpec("white", "White (9)", digit = 9, colorHex = 0xFFF1F5F9),
        BandColorSpec("gold", "Gold (x0.1, +/-5%)", multiplier = 0.1, tolerance = "+/-5%", colorHex = 0xFFD4AF37),
        BandColorSpec("silver", "Silver (x0.01, +/-10%)", multiplier = 0.01, tolerance = "+/-10%", colorHex = 0xFFB0BEC5),
    )

    fun decode(band1: String, band2: String, band3: String? = null, multiplier: String, tolerance: String): ResistorDecodeResult {
        val d1 = bands.firstOrNull { it.id == band1 }?.digit ?: 1
        val d2 = bands.firstOrNull { it.id == band2 }?.digit ?: 0
        val d3 = band3?.let { id -> bands.firstOrNull { it.id == id }?.digit }
        val base = if (d3 != null) (d1 * 100 + d2 * 10 + d3).toDouble() else (d1 * 10 + d2).toDouble()
        val mult = bands.firstOrNull { it.id == multiplier }?.multiplier ?: 100.0
        val tol = bands.firstOrNull { it.id == tolerance }?.tolerance ?: "+/-5%"
        val ohms = base * mult
        return ResistorDecodeResult(ohms, formatOhms(ohms), tol)
    }

    fun formatOhms(ohms: Double): String = when {
        ohms >= 1_000_000.0 -> "${fmt(ohms / 1_000_000.0)} MOhm"
        ohms >= 1_000.0 -> "${fmt(ohms / 1_000.0)} kOhm"
        else -> "${fmt(ohms)} Ohm"
    }

    fun computeDivider(vin: Double, r1Ohms: Double, r2Ohms: Double): DividerResult {
        val total = r1Ohms + r2Ohms
        if (total <= 0.0 || r1Ohms <= 0.0 || r2Ohms <= 0.0 || vin <= 0.0) {
            return DividerResult(0.0, 0.0, false)
        }
        val vout = vin * (r2Ohms / total)
        val currentMa = (vin / total) * 1000.0
        return DividerResult(vout, currentMa, vout in 2.2..3.45)
    }

    private fun fmt(v: Double): String {
        val r = (v * 100.0).roundToInt() / 100.0
        return if (r == r.toLong().toDouble()) r.toLong().toString() else String.format("%.2f", r)
    }
}

