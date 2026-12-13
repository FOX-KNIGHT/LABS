package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.data.joinExtended
import org.gdgociter.aurix.model.DemoPersonas
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.AurixWordmark
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.SectionHeading

@Composable
fun SignInScreen(
    repo: AurixRepository,
    currentEmail: String?,
    onOpenSih27Public: () -> Unit,
) {
    val c = LocalAurixColors.current
    val firebaseReady = repo.firebase.isConfigured

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        AurixWordmark()
        Text("Standalone Native Android Workbench", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = c.fg)
        Text(
            "Runs 100% locally on your phone with SQLite storage, OpenGL 3D part/system bench, USB-OTG Serial Monitor, and the full SIH'27 engineering handbook.",
            fontSize = 14.sp,
            color = c.muted,
        )

        AurixCard(accentBar = if (firebaseReady) c.green else c.blue) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(if (firebaseReady) Icons.Default.CloudDone else Icons.Default.CloudOff, contentDescription = null, tint = if (firebaseReady) c.greenText else c.blueText)
                Text(if (firebaseReady) "Firebase Cloud Sync Armed" else "Offline-First Local Mode Active", fontWeight = FontWeight.SemiBold, color = c.fg)
            }
            Spacer(Modifier.height(4.dp))
            Text(
                if (firebaseReady) "Direct Firebase Auth & Firestore sync ready." else "No external server or USB required. Drop google-services.json when ready for cloud team sync.",
                fontSize = 13.sp,
                color = c.muted,
            )
            Spacer(Modifier.height(10.dp))
            OutlinedButton(onClick = onOpenSih27Public, modifier = Modifier.fillMaxWidth()) {
                Text("Browse SIH'27 Plan without signing in")
            }
        }

        DemoPersonas.all.groupBy { it.group }.forEach { (group, people) ->
            SectionHeading(group)
            people.forEach { p ->
                val active = currentEmail.equals(p.email, ignoreCase = true)
                AurixCard(accentBar = if (active) c.accent else null) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Default.Person, contentDescription = null, tint = c.blueText)
                                Text(p.name, fontWeight = FontWeight.Bold, color = c.fg)
                                if (active) AurixBadge("Active", BadgeTone.BLUE)
                            }
                            Text(p.blurb, fontSize = 13.sp, color = c.muted)
                            Text(p.email, fontSize = 11.sp, fontFamily = FontFamily.Monospace, color = c.muted)
                        }
                        Spacer(Modifier.height(4.dp))
                        Button(onClick = { repo.signInAs(p.email) }) {
                            Text(if (active) "Selected" else "Use")
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun JoinEventScreen(
    repo: AurixRepository,
    email: String,
    initialName: String,
) {
    val c = LocalAurixColors.current
    var name by remember { mutableStateOf(initialName) }
    var regNo by remember { mutableStateOf("2441088") }
    var branch by remember { mutableStateOf("CSE") }
    var eventCode by remember { mutableStateOf(DemoPersonas.EVENT_CODE) }
    var teamName by remember { mutableStateOf("") }
    var inviteCode by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Join GDGoC ITER IoT Lab", "Signed in as $email")
        AurixCard(accentBar = c.blue) {
            OutlinedTextField(value = eventCode, onValueChange = { eventCode = it }, label = { Text("Event code (Demo: DEMO2026)") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full name") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = regNo, onValueChange = { regNo = it }, label = { Text("Reg No") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = branch, onValueChange = { branch = it }, label = { Text("Branch") }, modifier = Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(value = inviteCode, onValueChange = { inviteCode = it }, label = { Text("Team or Host invite code (optional)") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(value = teamName, onValueChange = { teamName = it }, label = { Text("Or create new team name") }, modifier = Modifier.fillMaxWidth())
            if (error != null) {
                Spacer(Modifier.height(8.dp))
                Text(error!!, color = c.redText, fontSize = 13.sp)
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = { error = repo.joinExtended(email, name, regNo, branch, teamName, inviteCode, eventCode) },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Complete Registration")
                }
                OutlinedButton(onClick = { repo.signOut() }) {
                    Text("Switch")
                }
            }
        }
    }
}

