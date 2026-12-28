package org.gdgociter.aurix.model

import android.content.Context
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

private val AurixJson = Json {
    ignoreUnknownKeys = true
    isLenient = true
    coerceInputValues = true
}

@Serializable
data class AurixContentBundle(
    val schemaVersion: Int,
    val esp32Board: Esp32BoardLayout,
    val gpioInfo: List<GpioInfo>,
    val pinOptions: List<PinOption>,
    val partNames: Map<String, String>,
    val partShort: Map<String, String>,
    val categoryLabels: Map<String, String>,
    val partPins: Map<String, List<PinDef>>,
    val parts: List<PartGuide>,
    val hotspots: Map<String, List<PartHotspot>>,
    val familyIds: List<String>,
    val families: List<FamilyDef>,
    val tracks: List<TrackDef>,
    val globalRules: List<RuleItem>,
    val familyKit: Map<String, Map<String, Int>>,
    val sharedItems: List<String>,
    val labStock: Map<String, Int>,
    val milestones: List<MilestoneDef>,
    val sessions: List<SessionDef>,
    val weeks: List<WeekLabel>,
    val pathStepsByTrack: Map<String, List<PathWeek>>,
    val rubric: RubricDef,
    val roles: List<RoleDef>,
    val assessmentBlurb: List<AssessmentItem>,
    val badges: List<BadgeDef>,
    val pinPlans: List<TrackPinPlan>,
    val legal: LegalInfo,
    val sih27: Sih27Data,
    val hints: Map<String, List<HintLadder>> = emptyMap(),
    val quizzes: Map<String, List<QuizQuestion>> = emptyMap(),
    val simpleGuides: Map<String, SimpleGuide> = emptyMap(),
    val errorPatterns: List<ErrorPattern> = emptyList(),
    val powerCheckItems: Map<String, PowerCheckItem> = emptyMap(),
    val translationNote: String = "Translated with AI help. Tell a host if something reads wrong.",
    val localizedGuides: Map<String, LocalizedGuidePack> = emptyMap(),
) {
    companion object {
        fun parse(raw: String): AurixContentBundle = AurixJson.decodeFromString(raw)

        fun loadFromAssets(context: Context): AurixContentBundle =
            context.assets.open("aurix-content.json").bufferedReader().use { parse(it.readText()) }
    }
}

@Serializable data class Esp32BoardLayout(val left: List<BoardPin>, val right: List<BoardPin>)
@Serializable data class BoardPin(val id: String, val label: String, val ref: String)
@Serializable data class AdcSpec(val unit: Int, val channel: Int)

@Serializable
data class GpioInfo(
    val gpio: Int,
    val outputOk: Boolean,
    val inputOk: Boolean,
    val inputOnly: Boolean,
    val noInternalPull: Boolean,
    val adc: AdcSpec? = null,
    val touch: Int? = null,
    val strapping: Boolean,
    val flash: Boolean,
    val uart0: Boolean,
    val i2cDefault: String? = null,
    val vspi: String? = null,
    val notes: List<String> = emptyList(),
)

@Serializable
data class PinOption(
    val ref: String,
    val label: String,
    val group: String,
    val hint: String? = null,
    val flags: List<String> = emptyList(),
)

@Serializable data class PinDef(val id: String, val label: String)
@Serializable data class PartTryExercise(val title: String, val task: String)
@Serializable data class PartSpec(val label: String, val value: String)

@Serializable
data class PinGuide(
    val id: String,
    val label: String,
    val role: String,
    val does: String,
    val connectTo: String,
    val note: String? = null,
)

@Serializable
data class WiringOption(
    val id: String,
    val label: String,
    val help: String,
    val default: Boolean? = null,
)

@Serializable
data class WiringExample(
    val id: String,
    val title: String,
    val connections: Map<String, String>,
    val options: Map<String, Boolean>? = null,
    val extraParts: List<String>? = null,
    val notes: List<String> = emptyList(),
)

@Serializable
data class CodeSample(
    val id: String,
    val title: String,
    val filename: String,
    val libraries: List<String> = emptyList(),
    val code: String,
    val explain: List<String> = emptyList(),
)

@Serializable data class PartMistake(val mistake: String, val fix: String)
@Serializable data class TrackUse(val trackId: Int, val role: String)

@Serializable
data class PartGuide(
    val id: String,
    val name: String,
    val short: String,
    val aliases: List<String> = emptyList(),
    val category: String,
    val tagline: String,
    val what: String,
    val why: String,
    val how: List<String> = emptyList(),
    val tryThis: List<PartTryExercise> = emptyList(),
    val specs: List<PartSpec> = emptyList(),
    val pins: List<PinGuide> = emptyList(),
    val wiringOptions: List<WiringOption> = emptyList(),
    val wiring: List<WiringExample> = emptyList(),
    val code: List<CodeSample> = emptyList(),
    val safety: List<String> = emptyList(),
    val mistakes: List<PartMistake> = emptyList(),
    val usedIn: List<TrackUse> = emptyList(),
)

@Serializable
data class PartHotspot(
    val id: String,
    val label: String,
    val text: String,
    val pos: List<Double>,
    val n: List<Double>? = null,
    val zoom: Double? = null,
    val tone: String? = null,
)

@Serializable data class FamilyDef(val id: String, val name: String, val blurb: String, val tracks: List<Int>, val accent: String)

@Serializable
data class TrackDef(
    val id: Int,
    val name: String,
    val family: String,
    val tagline: String,
    val problem: String,
    val build: List<String>,
    val watch: List<String>,
    val pass: List<String>,
    val global: String,
    val safety: String,
    val note: String? = null,
    val uses: Map<String, Int>,
)

@Serializable data class RuleItem(val title: String, val text: String)
@Serializable data class SubmissionFieldDef(val key: String, val label: String, val hint: String, val required: Boolean, val kind: String)

@Serializable
data class MilestoneDef(
    val id: String,
    val week: Int,
    val code: String,
    val title: String,
    val goal: String,
    val checks: List<String>,
    val fields: List<SubmissionFieldDef>,
)

@Serializable data class SessionDef(val n: Int, val week: Int, val kind: String, val title: String)
@Serializable data class WeekLabel(val week: Int, val name: String)

@Serializable
data class PathStep(
    val id: String,
    val title: String,
    val why: String,
    val how: String,
    val partIds: List<String> = emptyList(),
    val milestone: String? = null,
)

@Serializable data class PathWeek(val week: Int, val name: String, val goal: String, val steps: List<PathStep>)
@Serializable data class RubricTeamItem(val key: String, val label: String, val note: String, val max: Int, val group: String)
@Serializable data class RubricVivaItem(val key: String, val label: String, val note: String, val max: Int)
@Serializable data class RubricDef(val total: Int, val team: List<RubricTeamItem>, val viva: RubricVivaItem)
@Serializable data class RoleDef(val name: String, val does: String)
@Serializable data class AssessmentItem(val label: String, val marks: Int, val text: String)
@Serializable data class BadgeDef(val id: String, val name: String, val how: String, val icon: String, val tone: String)
@Serializable data class PlanPartDef(val partId: String, val label: String, val connections: Map<String, String>, val options: Map<String, Boolean>? = null)
@Serializable data class TrackPinPlan(val trackId: Int, val parts: List<PlanPartDef>, val notes: List<String>)
@Serializable data class LegalSectionDoc(val doc: String, val title: String, val body: String)
@Serializable data class LegalInfo(val updated: String, val retention: String, val replyWithin: String, val sections: List<LegalSectionDoc> = emptyList())

@Serializable data class Sih27MetaSource(val label: String, val href: String, val note: String)
@Serializable data class Sih27Meta(val label: String, val title: String, val date: String, val author: String, val sources: List<Sih27MetaSource>)

@Serializable
data class SihTrendTotals(
    val totalReviewed: Int,
    val kindsCount: Int,
    val nonDeviceExcluded: Int,
    val devicePoolTotal: Int,
    val deviceProblems2026: Int,
    val answered2026FullOrPart: Int,
    val outside2026: Int,
)

@Serializable
data class SihTrendMetric(
    val id: String,
    val label: String,
    val summary: String,
    val fromCount: Int? = null,
    val toCount: Int? = null,
    val fromYear: String? = null,
    val toYear: String? = null,
    val tone: String,
    val detail: String,
)

@Serializable data class SihShareMetric(val label: String, val ratio: String, val pct: Int)
@Serializable data class SihBoardStat(val name: String, val count: Int, val problems: List<String>)

@Serializable
data class SihCrucialSignal(
    val id: String,
    val title: String,
    val headlineStat: String,
    val summary: String,
    val problems: List<String> = emptyList(),
    val boards: List<SihBoardStat>? = null,
    val note: String? = null,
)

@Serializable
data class SihProblemLandscape(
    val intro: String,
    val corpusNote: String,
    val totals: SihTrendTotals,
    val categoryShifts: List<SihTrendMetric>,
    val shareMetrics2026: List<SihShareMetric>,
    val crucialDetails: List<SihCrucialSignal>,
    val buildOrder: String,
)

@Serializable data class SihPlatformRule(val number: Int, val title: String, val body: String)

@Serializable
data class SihPlatformTier(
    val tier: Int,
    val name: String,
    val whatItAdds: String,
    val parts: String,
    val costLabel: String,
    val minInr: Int,
    val maxInr: Int,
    val optionalNote: String? = null,
)

@Serializable
data class SihSubsystemSpec(
    val id: String,
    val title: String,
    val keyBadge: String,
    val summary: String,
    val specs: List<String>,
    val watchout: String? = null,
)

@Serializable data class SihEdgeAiLevel(val level: Int, val target: String, val useCases: String)
@Serializable data class SihEdgeAiTier(val intro: String, val levels: List<SihEdgeAiLevel>, val unoQNote: String, val confidenceRule: String)

@Serializable
data class SihIdea(
    val rank: Int,
    val id: String,
    val name: String,
    val tagline: String,
    val answersFull: List<String> = emptyList(),
    val answersPart: List<String> = emptyList(),
    val answersSummary: String,
    val earlierRefs: String,
    val iotLabRef: String? = null,
    val bestOdds: String,
    val oddsNote: String? = null,
    val platform: String,
    val tierFilter: String,
    val costLabel: String,
    val minInr: Int,
    val maxInr: Int,
    val addOnOverTier1: String? = null,
    val buildHours: Int,
    val iterBuilds: Boolean,
    val gdgocBuilds: Boolean,
    val aurixParts: List<String> = emptyList(),
    val summary: String,
    val fits: String,
    val partsAndCost: String,
    val demo: String,
    val limits: String,
)

@Serializable data class SihOutsideProblem(val category: String, val problems: List<String>)
@Serializable data class SihOutside22(val count: Int, val total2026: Int, val summary: String, val examples: List<SihOutsideProblem>)
@Serializable data class SihIdeasNotes(val coverageSummary: String, val rankingRule: String, val costAndHourNotes: List<String>, val outside22: SihOutside22)
@Serializable data class SihIterSeat(val seat: String, val builds: String, val hours: Int? = null, val note: String? = null)
@Serializable data class SihHoursBreakdownItem(val item: String, val hours: Int)
@Serializable data class SihPathOption(val totalHours: Int, val weeklyRate: String, val breakdown: List<SihHoursBreakdownItem>)
@Serializable data class SihIterTeam(val summary: String, val seats: List<SihIterSeat>, val fullPath: SihPathOption, val fallbackPath: SihPathOption, val whyTheseFive: String)
@Serializable data class SihWorkshopPairSplit(val theme: String, val idea: String, val split: String, val topUp: String)
@Serializable data class SihChapterOperation(val title: String, val body: String)
@Serializable data class SihDemoStep(val step: Int, val seconds: Int, val label: String, val action: String)
@Serializable data class SihJudgeQuestion(val question: String, val answerLocation: String)
@Serializable data class SihDrillStep(val window: String, val task: String)

@Serializable
data class SihPlaybooks(
    val runwayNote: String,
    val mapInThreeDays: List<String>,
    val passCriteriaFirst: String,
    val cutInOrder: List<String>,
    val neverCut: List<String>,
    val threeMinuteDemo: List<SihDemoStep>,
    val demoBackupRule: String,
    val judgeQuestions: List<SihJudgeQuestion>,
    val drill36hNote: String,
    val drill36h: List<SihDrillStep>,
)

@Serializable
data class SihPurchaseStage(
    val id: String,
    val by: String,
    val buy: String,
    val costLabel: String,
    val minInr: Int,
    val maxInr: Int,
    val isChapterShelf: Boolean? = null,
    val whyThen: String,
)

@Serializable data class SihWaitBuyingItem(val item: String, val cost: String, val trigger: String)
@Serializable data class SihBuyingNotes(val teamTotals: String, val waitBeforeBuying: List<SihWaitBuyingItem>)
@Serializable data class SihRiskEntry(val risk: String, val impact: String, val fallback: String)
@Serializable data class SihTrustCaveat(val topic: String, val note: String)

@Serializable
data class Sih27Data(
    val meta: Sih27Meta,
    val problemLandscape: SihProblemLandscape,
    val platformRules: List<SihPlatformRule>,
    val platformTiers: List<SihPlatformTier>,
    val platformPriceCaveat: String,
    val platformSummary: String,
    val coreSubsystems: List<SihSubsystemSpec>,
    val edgeAiTier: SihEdgeAiTier,
    val ideasNotes: SihIdeasNotes,
    val ideas: List<SihIdea>,
    val iterTeam: SihIterTeam,
    val gdgocWorkshopPairs: List<SihWorkshopPairSplit>,
    val chapterOperations: List<SihChapterOperation>,
    val playbooks: SihPlaybooks,
    val stagedPurchasing: List<SihPurchaseStage>,
    val buyingNotes: SihBuyingNotes,
    val riskRegister: List<SihRiskEntry>,
    val trustCaveats: List<SihTrustCaveat>,
)

@Serializable
data class HintLadder(
    val taskTitle: String,
    val hints: List<String> = emptyList(),
)

@Serializable
data class QuizQuestion(
    val q: String,
    val options: List<String> = emptyList(),
    val answer: Int = 0,
    val explain: String = "",
)

@Serializable
data class SimpleGuide(
    val what: String,
    val why: String,
    val comparison: String,
    val how: List<String> = emptyList(),
)

@Serializable
data class ErrorPattern(
    val id: String,
    val stage: String,
    val title: String,
    val match: String,
    val cause: String,
    val fixes: List<String> = emptyList(),
    val partIds: List<String> = emptyList(),
)

@Serializable
data class PowerCheckItem(
    val id: String,
    val title: String,
    val detail: String,
)

@Serializable
data class LocalizedSimplePart(
    val what: String,
    val why: String,
    val how: List<String> = emptyList(),
    val taskTitles: List<String> = emptyList(),
    val safety: List<String> = emptyList(),
    val mistakes: List<String> = emptyList(),
)

@Serializable
data class LocalizedGuidePack(
    val locale: String,
    val label: String,
    val machineAssisted: Boolean = true,
    val reviewed: Boolean = false,
    val note: String = "",
    val parts: Map<String, LocalizedSimplePart> = emptyMap(),
)

