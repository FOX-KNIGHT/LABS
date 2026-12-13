package org.gdgociter.aurix.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.CompassCalibration
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.PauseCircle
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Route
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.Usb
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.gdgociter.aurix.data.ActiveIdentity
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.hardware.UsbSerialBridge
import org.gdgociter.aurix.ui.screens.AccountAndAboutScreen
import org.gdgociter.aurix.ui.screens.CameraScannerScreen
import org.gdgociter.aurix.ui.screens.CommandSearchSheet
import org.gdgociter.aurix.ui.screens.DoubtsScreen
import org.gdgociter.aurix.ui.screens.GpioAtlasScreen
import org.gdgociter.aurix.ui.screens.HostConsoleScreen
import org.gdgociter.aurix.ui.screens.JoinEventScreen
import org.gdgociter.aurix.ui.screens.MemberHomeScreen
import org.gdgociter.aurix.ui.screens.PartStudioScreen
import org.gdgociter.aurix.ui.screens.PathScreen
import org.gdgociter.aurix.ui.screens.ProgrammeGuideScreen
import org.gdgociter.aurix.ui.screens.ProgressAndLeaderboardScreen
import org.gdgociter.aurix.ui.screens.ResistorAndDividerScreen
import org.gdgociter.aurix.ui.screens.SignInScreen
import org.gdgociter.aurix.ui.screens.Sih27Screen
import org.gdgociter.aurix.ui.screens.SubmissionScreen
import org.gdgociter.aurix.ui.screens.SystemBenchScreen
import org.gdgociter.aurix.ui.screens.TeamScreen
import org.gdgociter.aurix.ui.screens.UsbSerialMonitorScreen
import org.gdgociter.aurix.ui.screens.WorkzoneScreen
import org.gdgociter.aurix.ui.theme.AurixTheme
import org.gdgociter.aurix.ui.theme.AurixWordmark
import org.gdgociter.aurix.ui.theme.CadGridBackground
import org.gdgociter.aurix.ui.theme.LocalAurixColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AurixRootApp(
    repo: AurixRepository,
    usbBridge: UsbSerialBridge,
) {
    val darkTheme by repo.darkTheme.collectAsState()
    val sessionEmail by repo.sessionEmail.collectAsState()
    val eventState by repo.eventState.collectAsState()
    val identity = repo.resolveIdentity(sessionEmail, eventState)

    var route by remember(identity) {
        mutableStateOf(
            when (identity) {
                is ActiveIdentity.Host -> "host"
                is ActiveIdentity.Member -> "home"
                else -> "home"
            },
        )
    }
    var showPublicSih27 by remember { mutableStateOf(false) }
    var showSearch by remember { mutableStateOf(false) }
    var showMoreDrawer by remember { mutableStateOf(false) }

    fun navigateTo(dest: String) {
        showMoreDrawer = false
        showSearch = false
        route = dest
    }

    AurixTheme(darkTheme = darkTheme) {
        val c = LocalAurixColors.current
        CadGridBackground {
            if (identity is ActiveIdentity.SignedOut && !showPublicSih27) {
                SignInScreen(repo = repo, currentEmail = null, onOpenSih27Public = { showPublicSih27 = true })
                return@CadGridBackground
            }

            if (identity is ActiveIdentity.Unregistered && !showPublicSih27) {
                JoinEventScreen(repo = repo, email = identity.email, initialName = identity.name)
                return@CadGridBackground
            }

            val isHost = identity is ActiveIdentity.Host
            val searchItems = remember(isHost) { repo.buildCommandIndex(isHost) }

            Scaffold(
                containerColor = Color.Transparent,
                topBar = {
                    TopAppBar(
                        colors = TopAppBarDefaults.topAppBarColors(containerColor = c.paper2.copy(alpha = 0.94f)),
                        title = { AurixWordmark() },
                        actions = {
                            IconButton(onClick = { showSearch = true }) {
                                Icon(Icons.Default.Search, contentDescription = "Quick Search", tint = c.blueText)
                            }
                            IconButton(onClick = { repo.toggleTheme() }) {
                                Icon(if (darkTheme) Icons.Default.LightMode else Icons.Default.DarkMode, contentDescription = "Toggle theme", tint = c.soft)
                            }
                            if (!showPublicSih27 && (identity is ActiveIdentity.Member || identity is ActiveIdentity.Host)) {
                                val displayName = when (identity) {
                                    is ActiveIdentity.Member -> identity.member.name
                                    is ActiveIdentity.Host -> identity.host.name
                                    else -> "AU"
                                }
                                val initials = displayName.trim()
                                    .split(Regex("\\s+"))
                                    .take(2)
                                    .mapNotNull { it.firstOrNull()?.uppercaseChar() }
                                    .joinToString("")
                                    .ifEmpty { "AU" }
                                Box(
                                    contentAlignment = Alignment.Center,
                                    modifier = Modifier
                                        .padding(end = 4.dp)
                                        .size(32.dp)
                                        .clip(CircleShape)
                                        .background(c.green.copy(alpha = 0.18f))
                                        .border(1.dp, c.greenText.copy(alpha = 0.55f), CircleShape)
                                        .clickable { navigateTo("account") },
                                ) {
                                    Text(initials, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = c.greenText)
                                }
                            }
                            if (showPublicSih27) {
                                IconButton(onClick = { showPublicSih27 = false }) {
                                    Icon(Icons.Default.Person, contentDescription = "Sign in", tint = c.fg)
                                }
                            } else {
                                IconButton(onClick = { showMoreDrawer = true }) {
                                    Icon(Icons.Default.Menu, contentDescription = "More menu", tint = c.fg)
                                }
                            }
                        },
                    )
                },
                bottomBar = {
                    if (!showPublicSih27 && identity is ActiveIdentity.Member) {
                        NavigationBar(containerColor = c.paper2) {
                            listOf(
                                Triple("home", "Home", Icons.Default.Home),
                                Triple("path", "Path", Icons.Default.Route),
                                Triple("workzone", "Workzone", Icons.Default.Build),
                                Triple("submission", "Submit", Icons.AutoMirrored.Filled.Send),
                                Triple("doubts", "Doubts", Icons.AutoMirrored.Filled.HelpOutline),
                            ).forEach { (id, label, icon) ->
                                NavigationBarItem(
                                    selected = route == id || (id == "workzone" && (route.startsWith("part/") || route == "bench" || route == "resistor" || route == "gpio" || route == "serial" || route == "scanner")),
                                    onClick = { navigateTo(id) },
                                    icon = { Icon(icon, contentDescription = label) },
                                    label = { Text(label, maxLines = 1) },
                                )
                            }
                        }
                    } else if (!showPublicSih27 && identity is ActiveIdentity.Host) {
                        NavigationBar(containerColor = c.paper2) {
                            listOf(
                                Triple("host", "Console", Icons.Default.Home),
                                Triple("workzone", "Workzone", Icons.Default.Build),
                                Triple("bench", "3D Bench", Icons.Default.Memory),
                                Triple("sih27", "SIH'27", Icons.Default.CompassCalibration),
                                Triple("serial", "USB", Icons.Default.Usb),
                            ).forEach { (id, label, icon) ->
                                NavigationBarItem(
                                    selected = route == id,
                                    onClick = { navigateTo(id) },
                                    icon = { Icon(icon, contentDescription = label) },
                                    label = { Text(label, maxLines = 1) },
                                )
                            }
                        }
                    }
                },
            ) { innerPadding ->
                Column(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                    if (!showPublicSih27 && eventState.eventPaused) {
                        androidx.compose.material3.Surface(
                            color = c.yellow.copy(alpha = 0.16f),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(Icons.Default.PauseCircle, contentDescription = null, tint = c.yellowText, modifier = Modifier.size(18.dp))
                                Text(
                                    "Workshop resting (paused by organisers) — 3D Studio, Bench & Guides stay open.",
                                    color = c.yellowText,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Medium,
                                )
                            }
                        }
                    }
                    Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                        if (showPublicSih27) {
                            Sih27Screen(repo = repo)
                        } else {
                        when {
                            route == "host" && identity is ActiveIdentity.Host -> HostConsoleScreen(repo, identity.host, eventState, ::navigateTo)
                            route == "home" && identity is ActiveIdentity.Member -> MemberHomeScreen(repo, identity.member, identity.team, eventState, ::navigateTo)
                            route == "path" && identity is ActiveIdentity.Member -> PathScreen(repo, identity.team, ::navigateTo)
                            route == "team" && identity is ActiveIdentity.Member -> TeamScreen(repo, identity.team, eventState)
                            (route == "submission" || route == "submit") && identity is ActiveIdentity.Member -> SubmissionScreen(repo, identity.team, eventState)
                            route == "doubts" && identity is ActiveIdentity.Member -> DoubtsScreen(repo, identity.member, identity.team, eventState)
                            route == "progress" -> ProgressAndLeaderboardScreen(repo, (identity as? ActiveIdentity.Member)?.team, eventState)
                            route == "workzone" -> WorkzoneScreen(repo, (identity as? ActiveIdentity.Member)?.team, onOpenPart = { navigateTo("part/$it") }, onNavigate = ::navigateTo)
                            route.startsWith("part/") -> PartStudioScreen(repo, route.removePrefix("part/"))
                            route == "bench" -> SystemBenchScreen(repo, (identity as? ActiveIdentity.Member)?.team?.trackId)
                            route == "resistor" -> ResistorAndDividerScreen()
                            route == "gpio" -> GpioAtlasScreen(repo)
                            route == "serial" -> UsbSerialMonitorScreen(usbBridge)
                            route == "scanner" -> CameraScannerScreen(repo, onOpenPart = { navigateTo("part/$it") })
                            route == "sih27" -> Sih27Screen(repo, onOpenPart = { navigateTo("part/$it") }, onOpenBench = { navigateTo("bench") })
                            route == "about" -> ProgrammeGuideScreen(repo, ::navigateTo)
                            route == "account" -> {
                                AccountAndAboutScreen(
                                    repo = repo,
                                    identity = identity,
                                    darkTheme = darkTheme,
                                    onNavigate = ::navigateTo,
                                )
                            }
                            else -> WorkzoneScreen(repo, null, onOpenPart = { navigateTo("part/$it") }, onNavigate = ::navigateTo)
                        }
                    }
                    }
                }
            }

            if (showSearch) {
                CommandSearchSheet(
                    items = searchItems,
                    onDismiss = { showSearch = false },
                    onSelect = { item -> navigateTo(item.targetRoute) },
                )
            }

            if (showMoreDrawer) {
                ModalBottomSheet(onDismissRequest = { showMoreDrawer = false }, containerColor = c.paper2) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 16.dp)
                            .padding(bottom = 28.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text("AURIX Navigation", fontWeight = FontWeight.Bold, color = c.fg)
                        Spacer(Modifier.height(4.dp))
                        val rows = buildList<Triple<String, String, ImageVector>> {
                            add(Triple("sih27", "SIH'27 Hardware Plan", Icons.Default.CompassCalibration))
                            add(Triple("bench", "3D Multi-Part Bench", Icons.Default.Memory))
                            add(Triple("serial", "USB-OTG Serial Monitor", Icons.Default.Usb))
                            add(Triple("scanner", "Camera Part Scanner", Icons.Default.CameraAlt))
                            add(Triple("resistor", "Resistor & 5V Divider Lab", Icons.Default.Tune))
                            add(Triple("gpio", "ESP32 GPIO Atlas", Icons.Default.Memory))
                            if (identity is ActiveIdentity.Member) {
                                add(Triple("team", "Team & Track Roster", Icons.Default.Person))
                            }
                            add(Triple("progress", "Leaderboard & Badges", Icons.Default.EmojiEvents))
                            add(Triple("about", "Programme Guide & Rubric", Icons.Default.MenuBook))
                            add(Triple("account", "Profile & Settings", Icons.Default.Info))
                        }
                        rows.forEach { (dest, label, icon) ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { navigateTo(dest) }
                                    .padding(vertical = 10.dp),
                            ) {
                                Icon(icon, contentDescription = null, tint = c.blueText)
                                Text(label, fontWeight = FontWeight.Medium, color = c.fg)
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { showMoreDrawer = false; repo.signOut() }
                                .padding(vertical = 10.dp),
                        ) {
                            Icon(Icons.Default.Person, contentDescription = null, tint = c.redText)
                            Text("Switch Persona / Sign out", fontWeight = FontWeight.SemiBold, color = c.redText)
                        }
                    }
                }
            }
        }
    }
}

