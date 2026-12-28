package org.gdgociter.aurix.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.gdgociter.aurix.BuildConfig
import java.net.HttpURLConnection
import java.net.URL

sealed interface NativeAiResult {
    data class Ok(val summary: String, val detail: String? = null) : NativeAiResult
    data class Unavailable(val message: String) : NativeAiResult
}

/**
 * Optional authenticated client calling the AURIX server routes (`/api/ai/...`)
 * with `Authorization: Bearer <Firebase ID token>`.
 * Never asks for or stores an AI API key on device.
 */
object AurixAiClient {
    const val UNAVAILABLE_COPY = "Available on the website"
    const val AI_NOTE = "AI-generated. Check it before you rely on it."

    fun isReady(context: Context): Boolean {
        val base = BuildConfig.AURIX_API_URL.trim()
        if (!base.startsWith("https://")) return false
        return runCatching {
            FirebaseApp.getApps(context).isNotEmpty() && FirebaseAuth.getInstance().currentUser != null
        }.getOrDefault(false)
    }

    suspend fun askGuide(context: Context, partId: String, question: String): NativeAiResult {
        if (!isReady(context)) return NativeAiResult.Unavailable(UNAVAILABLE_COPY)
        val payload = buildJsonObject {
            put("partId", partId)
            put("question", question.trim().take(500))
        }.toString()
        return postJson(context, "/api/ai/ask-guide", payload) { root ->
            val res = root["result"]?.jsonObject ?: return@postJson NativeAiResult.Unavailable(UNAVAILABLE_COPY)
            val hint = res["hint"]?.jsonPrimitive?.content.orEmpty()
            val answer = res["answer"]?.jsonPrimitive?.content.orEmpty()
            NativeAiResult.Ok(summary = hint, detail = answer)
        }
    }

    suspend fun explainError(context: Context, errorText: String): NativeAiResult {
        if (!isReady(context)) return NativeAiResult.Unavailable(UNAVAILABLE_COPY)
        val payload = buildJsonObject {
            put("errorText", errorText.trim().take(4000))
        }.toString()
        return postJson(context, "/api/ai/error-explainer", payload) { root ->
            val res = root["result"]?.jsonObject ?: return@postJson NativeAiResult.Unavailable(UNAVAILABLE_COPY)
            val cause = res["likelyCause"]?.jsonPrimitive?.content.orEmpty()
            NativeAiResult.Ok(summary = cause)
        }
    }

    private suspend fun postJson(
        context: Context,
        path: String,
        body: String,
        parse: (JsonObject) -> NativeAiResult,
    ): NativeAiResult = withContext(Dispatchers.IO) {
        val user = runCatching { FirebaseAuth.getInstance().currentUser }.getOrNull()
            ?: return@withContext NativeAiResult.Unavailable(UNAVAILABLE_COPY)
        val token = runCatching { user.getIdToken(false).await().token }.getOrNull()
            ?: return@withContext NativeAiResult.Unavailable(UNAVAILABLE_COPY)
        val base = BuildConfig.AURIX_API_URL.trim().trimEnd('/')
        var conn: HttpURLConnection? = null
        try {
            conn = (URL("$base$path").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 25_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            if (conn.responseCode !in 200..299) {
                return@withContext NativeAiResult.Unavailable(UNAVAILABLE_COPY)
            }
            val raw = conn.inputStream.bufferedReader().use { it.readText() }
            val parsed = Json.parseToJsonElement(raw).jsonObject
            parse(parsed)
        } catch (_: Exception) {
            NativeAiResult.Unavailable(UNAVAILABLE_COPY)
        } finally {
            conn?.disconnect()
        }
    }
}
