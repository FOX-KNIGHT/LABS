package org.gdgociter.aurix.domain

import org.gdgociter.aurix.model.AurixContentBundle
import org.gdgociter.aurix.model.Capability
import org.gdgociter.aurix.model.DemoSeeder
import org.gdgociter.aurix.model.HostLevel
import org.gdgociter.aurix.model.PermissionEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class AurixDomainTests {
    private fun loadBundle(): AurixContentBundle {
        val candidates = listOf(
            File("src/main/assets/aurix-content.json"),
            File("app/src/main/assets/aurix-content.json"),
        )
        val file = candidates.firstOrNull { it.exists() }
            ?: error("Could not locate aurix-content.json from ${File(".").absolutePath}")
        return AurixContentBundle.parse(file.readText())
    }

    @Test
    fun `content bundle loads all parts, gpios, tracks, pin plans, and SIH27 ideas`() {
        val c = loadBundle()
        assertEquals(19, c.parts.size)
        assertEquals(34, c.gpioInfo.size)
        assertEquals(6, c.tracks.size)
        assertEquals(6, c.pinPlans.size)
        assertEquals(8, c.sih27.ideas.size)
        assertEquals(156, c.sih27.problemLandscape.totals.totalReviewed)
    }

    @Test
    fun `all 6 track pin plans pass system analyzer without errors`() {
        val c = loadBundle()
        for (plan in c.pinPlans) {
            val parts = SystemBenchEngine.createTrackPreset(plan.trackId, c)
            val res = SystemBenchEngine.analyze(parts, SystemEnvironment(), c)
            val errors = res.findings.filter { it.severity == WiringSeverity.ERROR }
            assertTrue("Track ${plan.trackId} errors: $errors", errors.isEmpty())
        }
    }

    @Test
    fun `rc522 5V rule and auto-route conflict resolution work accurately`() {
        val c = loadBundle()
        val rc522 = c.parts.first { it.id == "rc522" }
        val bad = WiringChecker.check(
            rc522,
            mapOf("3V3" to "VIN", "GND" to "GND", "RST" to "GPIO22", "SDA" to "GPIO5", "SCK" to "GPIO18", "MOSI" to "GPIO23", "MISO" to "GPIO19"),
            content = c,
        )
        assertEquals(WiringVerdict.ERRORS, bad.verdict)
        assertTrue(bad.findings.any { it.code == "rc522.vcc-5v" })

        val conflicted = listOf(
            SystemPartInstance("u1", "hcsr04", "Sonar A", mapOf("VCC" to "VIN", "GND" to "GND", "TRIG" to "GPIO25", "ECHO" to "GPIO26"), mapOf("echoDivider" to true)),
            SystemPartInstance("u2", "buzzer", "Buzzer", mapOf("POS" to "GPIO25", "NEG" to "GND")),
        )
        val errRes = SystemBenchEngine.analyze(conflicted, SystemEnvironment(), c)
        assertTrue(errRes.findings.any { it.scope == "conflict" && it.esp32Pin == "GPIO25" })

        val fixed = SystemBenchEngine.autoRoute(conflicted, SystemEnvironment(), c)
        val okRes = SystemBenchEngine.analyze(fixed, SystemEnvironment(), c)
        assertFalse(okRes.findings.any { it.severity == WiringSeverity.ERROR })
    }

    @Test
    fun `resistor decoder, voltage divider, sih27 math, and permissions match`() {
        val res = ResistorEngine.decode("brown", "black", multiplier = "red", tolerance = "gold")
        assertEquals(1000.0, res.ohms, 0.001)
        assertEquals("1 kOhm", res.formatted)

        val div = ResistorEngine.computeDivider(5.0, 1000.0, 2000.0)
        assertTrue(div.vout > 3.3 && div.vout < 3.35)
        assertTrue(div.safeForEsp32)

        val bat = Sih27Engine.estimateBatteryDays(BatteryBudgetInput())
        assertTrue(bat.averageMa in 2.1..2.25)
        assertTrue(bat.paperDays > 55.0)
        assertTrue(bat.fieldDays > 27.0)

        val c = loadBundle()
        val demo = DemoSeeder.createDefaultState(c)
        assertEquals(8, demo.teams.size)
        assertTrue(PermissionEngine.can(HostLevel.LEAD, Capability.HOSTS_MANAGE))
        assertFalse(PermissionEngine.can(HostLevel.VOLUNTEER, Capability.SCORING_MANAGE))
    }
}

