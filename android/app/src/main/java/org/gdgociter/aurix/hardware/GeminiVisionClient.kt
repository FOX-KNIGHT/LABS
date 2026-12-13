package org.gdgociter.aurix.hardware

import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.gdgociter.aurix.model.PartGuide
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class GeminiScanResult(
    val partId: String?,
    val confidence: String,
    val reason: String,
    val alternatives: List<String>,
)

data class GeminiWiringReview(
    val verdict: String,
    val summary: String,
    val issues: List<String>,
    val okPoints: List<String>,
)

object GeminiVisionClient {
    suspend fun identifyPart(
        imageBytes: ByteArray,
        apiKey: String,
        parts: List<PartGuide>,
    ): Result<GeminiScanResult> = withContext(Dispatchers.IO) {
        runCatching {
            val catalog = parts.joinToString("\n") { "${it.id}: ${it.name} (${it.recognitionHints})" }
            val prompt = """
                Identify which workshop electronics part is shown using ONLY these part IDs:
                $catalog

                Reply with strict JSON only (no markdown):
                {"partId":"<id or null>","confidence":"high|medium|low","reason":"<one sentence>","alternatives":["<id>"]}
            """.trimIndent()
            val obj = callGeminiJson(imageBytes, apiKey, prompt)
            val pid = obj.optString("partId", "").takeIf { p -> parts.any { it.id == p } }
            val conf = obj.optString("confidence", "medium")
            val reason = obj.optString("reason", "Identified visually via Gemini Vision.")
            val altsArr = obj.optJSONArray("alternatives") ?: JSONArray()
            val alts = (0 until altsArr.length()).mapNotNull { i ->
                altsArr.optString(i).takeIf { a -> parts.any { it.id == a } }
            }
            GeminiScanResult(pid, conf, reason, alts)
        }
    }

    suspend fun reviewWiringPhoto(
        imageBytes: ByteArray,
        apiKey: String,
        part: PartGuide,
        connections: Map<String, String>,
    ): Result<GeminiWiringReview> = withContext(Dispatchers.IO) {
        runCatching {
            val wiredDesc = connections.entries.sortedBy { it.key }
                .joinToString(", ") { "${it.key} -> ${it.value.ifEmpty { "unwired" }}" }
            val prompt = """
                You are an ESP32 electronics lab mentor reviewing a breadboard wiring photo.
                Part: ${part.name} (${part.id})
                Expected connections: $wiredDesc
                Mistakes to watch for: ${part.mistakes.joinToString("; ") { it.mistake }}

                Reply with strict JSON only:
                {"verdict":"looks-good|check-wires|danger","summary":"<1-2 sentences>","issues":["<issue>"],"okPoints":["<ok>"]}
            """.trimIndent()
            val obj = callGeminiJson(imageBytes, apiKey, prompt)
            fun toList(name: String): List<String> {
                val arr = obj.optJSONArray(name) ?: return emptyList()
                return (0 until arr.length()).mapNotNull { i -> arr.optString(i).takeIf { it.isNotBlank() } }
            }
            GeminiWiringReview(
                verdict = obj.optString("verdict", "check-wires"),
                summary = obj.optString("summary", "Wiring photo analyzed."),
                issues = toList("issues"),
                okPoints = toList("okPoints"),
            )
        }
    }

    private fun callGeminiJson(imageBytes: ByteArray, apiKey: String, prompt: String): JSONObject {
        val key = apiKey.trim()
        require(key.isNotEmpty()) { "Add your Gemini API key in Account Settings first." }
        val url = URL("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$key")
        val b64 = Base64.encodeToString(imageBytes, Base64.NO_WRAP)

        val payload = JSONObject().apply {
            put(
                "contents",
                JSONArray().put(
                    JSONObject().put(
                        "parts",
                        JSONArray()
                            .put(JSONObject().put("text", prompt))
                            .put(
                                JSONObject().put(
                                    "inline_data",
                                    JSONObject()
                                        .put("mime_type", "image/jpeg")
                                        .put("data", b64),
                                ),
                            ),
                    ),
                ),
            )
            put("generationConfig", JSONObject().put("responseMimeType", "application/json"))
        }

        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 30_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
        }
        OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(payload.toString()) }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = BufferedReader(InputStreamReader(stream ?: conn.inputStream, Charsets.UTF_8)).use { it.readText() }
        if (code !in 200..299) {
            error("Gemini HTTP $code: ${text.take(180)}")
        }
        val top = JSONObject(text)
        val raw = top.optJSONArray("candidates")
            ?.optJSONObject(0)
            ?.optJSONObject("content")
            ?.optJSONArray("parts")
            ?.optJSONObject(0)
            ?.optString("text", "{}")
            .orEmpty()
        val cleaned = raw.replace("```json", "").replace("```", "").trim()
        return runCatching { JSONObject(cleaned) }.getOrElse {
            JSONObject().put("summary", cleaned).put("reason", cleaned)
        }
    }
}
