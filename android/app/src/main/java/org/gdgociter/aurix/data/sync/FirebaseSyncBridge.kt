package org.gdgociter.aurix.data.sync

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.tasks.await

/**
 * Direct native Firebase bridge when `android/app/google-services.json` is configured.
 * When no Firebase configuration is present, AURIX runs cleanly in full offline mode via Room SQLite.
 */
class FirebaseSyncBridge(private val context: Context) {
    val isConfigured: Boolean
        get() = runCatching {
            if (FirebaseApp.getApps(context).isEmpty()) {
                FirebaseApp.initializeApp(context) != null
            } else {
                true
            }
        }.getOrDefault(false)

    fun currentEmail(): String? = if (!isConfigured) null else runCatching { FirebaseAuth.getInstance().currentUser?.email }.getOrNull()

    suspend fun pushActivity(actorEmail: String, summary: String) {
        if (!isConfigured) return
        runCatching {
            val db = FirebaseFirestore.getInstance()
            val id = "mobile-${System.currentTimeMillis()}"
            db.collection("activity").document(id).set(
                mapOf(
                    "actor" to actorEmail,
                    "summary" to summary,
                    "source" to "android-native",
                    "at" to System.currentTimeMillis(),
                ),
                SetOptions.merge(),
            ).await()
        }
    }

    suspend fun signOut() {
        if (!isConfigured) return
        runCatching { FirebaseAuth.getInstance().signOut() }
    }
}

