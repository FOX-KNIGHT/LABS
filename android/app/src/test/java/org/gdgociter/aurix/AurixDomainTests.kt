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

    @Test
    fun `parity engines simulators code pins serial blueprint badges and 11 reports pass`() {
        val c = loadBundle()
        assertTrue(c.legal.sections.size >= 4)

        // Simulators
        assertEquals(1500, SimEngine.servoPulseUs(90))
        assertEquals(7.5, SimEngine.servoDutyPercent(1500), 0.01)
        val frame = SimEngine.dht11Frame(27, 60)
        assertTrue(SimEngine.dht11Valid(frame))
        assertFalse(SimEngine.dht11Valid(listOf(frame[0] xor 1, frame[1], frame[2], frame[3], frame[4])))
        assertEquals(4095, SimEngine.adc12(3.3))
        assertEquals(2, SimEngine.oledLines("AURIX\nLine2", 2).size)
        assertEquals(listOf("red", "red", "brown", "gold"), SimEngine.resistorBands(220.0))
        assertEquals(LedVerdict.GOOD, SimEngine.ledVerdict(SimEngine.ledCurrentMa(3.3, 2.0, 220.0)))
        assertEquals(SimEngine.breadboardNet(8, "c"), SimEngine.breadboardNet(8, "e"))

        // Code pins + mistakes + auto-fix
        val hc = c.parts.first { it.id == "hcsr04" }
        val ex = hc.wiring.first()
        val sample = hc.code.first()
        val remapped = CodePinEngine.codeForWiring(
            sample.code,
            ex.connections,
            mapOf("VCC" to "VIN", "GND" to "GND", "TRIG" to "GPIO32", "ECHO" to "GPIO33"),
        )
        assertTrue(remapped.changed.isNotEmpty())
        assertTrue(remapped.code.contains("32"))
        assertTrue(WiringAssistEngine.mistakeDemos(hc, c).isNotEmpty())
        val badCheck = WiringChecker.check(hc, mapOf("VCC" to "VIN", "GND" to "GND", "TRIG" to "GPIO34", "ECHO" to "GPIO26"), emptyMap(), c)
        val errF = badCheck.findings.first { it.severity == WiringSeverity.ERROR }
        assertTrue(WiringAssistEngine.suggestFix(hc, mapOf("VCC" to "VIN", "GND" to "GND", "TRIG" to "GPIO34", "ECHO" to "GPIO26"), emptyMap(), errF, c) != null)

        // Serial + Blueprint + Dividers
        val issues = SerialAnalyzer.detectIssues(listOf("Brownout detector was triggered", "Guru Meditation Error: Core 1 panic'ed"))
        assertEquals(2, issues.size)
        val preset = SystemBenchEngine.createTrackPreset(1, c)
        val token = BlueprintCodec.encodeToken(preset, SystemEnvironment())
        assertEquals(preset.size, BlueprintCodec.decode(token)?.parts?.size)
        assertEquals(preset.size, BlueprintCodec.decode(BlueprintCodec.exportPrettyJson(preset, SystemEnvironment()))?.parts?.size)
        assertTrue(DividerSpecEngine.activeDividers(preset).isNotEmpty())

        // Badges + 11 Reports + Roster CSV
        val demo = DemoSeeder.createDefaultState(c)
        val aarav = demo.members.first { it.email == "aarav@demo.aurix.test" }
        val nova = demo.teams.first { it.id == "t-nova" }
        val badges = BadgesEngine.evaluate(aarav, nova, demo, c)
        assertTrue(badges.any { it.def.id == "m1-cleared" && it.earned })
        assertEquals(11, ReportsEngine.allDefs.size)
        for (def in ReportsEngine.allDefs) {
            assertTrue(ReportsEngine.buildReport(def.id, demo, c).isNotEmpty())
        }
        val (rows, err) = ReportsEngine.parseRosterCsv("Name,Email,Team\nRiya,riya@soa.ac.in,Team Orion")
        assertEquals(null, err)
        assertEquals("riya@soa.ac.in", rows.first().email)
    }

    @Test
    fun `tier A content and nextSteps match shared fixtures`() {
        val c = loadBundle()
        assertEquals(19, c.hints.size)
        assertEquals(19, c.quizzes.size)
        assertEquals(19, c.simpleGuides.size)
        assertEquals(19, c.localizedGuides["hi"]?.parts?.size)
        assertEquals(19, c.localizedGuides["or"]?.parts?.size)
        assertTrue(c.localizedGuides["hi"]?.machineAssisted == true)
        assertTrue(c.localizedGuides["or"]?.reviewed == false)
        assertTrue(c.errorPatterns.size >= 25)
        assertTrue(c.powerCheckItems.containsKey("no-mains"))
        assertEquals("serial-brownout", TierAEngines.matchErrorPattern("Brownout detector was triggered", c)?.id)
        assertTrue(TierAEngines.powerChecklistForPart("relay", c).any { it.id == "no-mains" })

        val fixtureFile = listOf(
            File("../tests/fixtures/next-steps.json"),
            File("../../tests/fixtures/next-steps.json"),
        ).firstOrNull { it.exists() } ?: error("Could not locate tests/fixtures/next-steps.json")
        val cases = kotlinx.serialization.json.Json.parseToJsonElement(fixtureFile.readText())
            as kotlinx.serialization.json.JsonArray
        for (el in cases) {
            val obj = el as kotlinx.serialization.json.JsonObject
            val inp = obj["input"] as kotlinx.serialization.json.JsonObject
            val expected = (obj["expectedReasons"] as kotlinx.serialization.json.JsonArray)
                .map { it.toString().trim('"') }
            val stepObj = inp["nextStep"] as? kotlinx.serialization.json.JsonObject
            val msObj = inp["nextMilestone"] as? kotlinx.serialization.json.JsonObject
            val quizObj = inp["pendingQuizPart"] as? kotlinx.serialization.json.JsonObject
            val got = TierAEngines.nextSteps(
                NextStepsInput(
                    nextStep = stepObj?.let {
                        NextStepRef(
                            it["week"]!!.toString().toInt(),
                            it["title"]!!.toString().trim('"'),
                            it["href"]!!.toString().trim('"'),
                        )
                    },
                    nextMilestone = msObj?.let {
                        NextMilestoneRef(
                            it["code"]!!.toString().trim('"'),
                            it["title"]!!.toString().trim('"'),
                            it["due"]?.toString()?.trim('"')?.takeIf { d -> d != "null" },
                            it["submitted"]!!.toString().toBoolean(),
                        )
                    },
                    openDoubts = inp["openDoubts"]!!.toString().toInt(),
                    missedSessions = inp["missedSessions"]!!.toString().toInt(),
                    pendingQuizPart = quizObj?.let {
                        PendingQuizRef(it["id"]!!.toString().trim('"'), it["name"]!!.toString().trim('"'))
                    },
                    todayIso = inp["todayIso"]!!.toString().trim('"'),
                ),
            ).map { it.reason }
            assertEquals("Fixture ${obj["name"]}", expected, got)
        }
    }
}

