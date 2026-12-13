import AurixCore
import SwiftUI
import UIKit

// MARK: - Host Teams, People, Swaps & Roster CSV Import
public struct HostTeamsAndRosterSection: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let host: HostRecord

    @State private var tab = "teams"
    @State private var newTeamName = ""
    @State private var newTeamSec = "A"
    @State private var moveEmail = ""
    @State private var moveName = ""
    @State private var moveToTeam = ""
    @State private var csvText = ""
    @State private var previewRows: [RosterRow] = []
    @State private var statusMsg: String?
    @State private var errMsg: String?

    public init(store: AurixStore, host: HostRecord) {
        self.store = store
        self.host = host
    }

    public var body: some View {
        let canManage = PermissionEngine.can(host.level, .teamsManage)
        let pendingSwaps = store.state.swaps.filter { $0.status == "pending" }
        let unplaced = store.state.members.filter { $0.teamId == nil }

        VStack(alignment: .leading, spacing: 12) {
            Picker("Subtab", selection: $tab) {
                Text("Teams (\(store.state.teams.count))").tag("teams")
                Text("People (\(unplaced.count) free)").tag("people")
                Text("Swaps (\(pendingSwaps.count))").tag("swaps")
                Text("CSV Import").tag("csv")
            }
            .pickerStyle(.segmented)

            if let statusMsg { Text(statusMsg).font(.caption.bold()).foregroundStyle(c.green) }
            if let errMsg { Text(errMsg).font(.caption.bold()).foregroundStyle(c.red) }

            switch tab {
            case "teams":
                if canManage {
                    AurixCard {
                        Text("Create Team").font(.headline)
                        HStack {
                            TextField("Team name...", text: $newTeamName).textFieldStyle(.roundedBorder)
                            Picker("Sec", selection: $newTeamSec) {
                                Text("A").tag("A"); Text("B").tag("B")
                            }
                            .pickerStyle(.menu)
                            Button("Create") {
                                if let e = store.createHostTeam(name: newTeamName, section: newTeamSec) { errMsg = e }
                                else { statusMsg = "Created \(newTeamName)"; errMsg = nil; newTeamName = "" }
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }
                }
                ForEach(store.state.teams) { t in
                    AurixCard {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(t.name).font(.headline)
                                Text("Code: \(t.code) • Sec \(t.section ?? "—") • Track \(t.trackId.map(String.init) ?? "None")")
                                    .font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            AurixPill(text: "\(t.memberEmails.count)/\(store.state.maxTeamSize)", tint: c.blue)
                        }
                    }
                }

            case "people":
                AurixCard {
                    HStack {
                        Text("Unplaced Participants (\(unplaced.count))").font(.headline)
                        Spacer()
                        if canManage && !unplaced.isEmpty {
                            Button("Auto-Assign") {
                                let n = store.autoAssignUnplaced()
                                statusMsg = "Auto-placed \(n) participants."
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }
                    if canManage {
                        TextField("Email...", text: $moveEmail).textFieldStyle(.roundedBorder).textInputAutocapitalization(.never)
                        TextField("Name (if new)", text: $moveName).textFieldStyle(.roundedBorder)
                        Picker("Place in team", selection: $moveToTeam) {
                            Text("Unplaced (detach)").tag("")
                            ForEach(store.state.teams) { t in Text(t.name).tag(t.id) }
                        }
                        Button("Place / Move Person") {
                            if let e = store.moveMemberToTeam(email: moveEmail, teamId: moveToTeam.isEmpty ? nil : moveToTeam, name: moveName) {
                                errMsg = e
                            } else {
                                statusMsg = "Updated placement for \(moveEmail)."
                                errMsg = nil; moveEmail = ""; moveName = ""
                            }
                        }
                        .buttonStyle(.bordered)
                    }
                    Divider()
                    ForEach(unplaced) { m in
                        HStack {
                            Text("\(m.name) (\(m.email))").font(.caption)
                            Spacer()
                            if canManage {
                                Button("Delete") { _ = store.deleteUnplacedMember(email: m.email) }
                                    .font(.caption2).foregroundStyle(c.red)
                            }
                        }
                    }
                }

            case "swaps":
                AurixCard {
                    Text("Swap & Move Queue").font(.headline)
                    if store.state.swaps.isEmpty { Text("No requests yet.").font(.caption).foregroundStyle(c.muted) }
                    ForEach(store.state.swaps) { sw in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text("\(sw.requesterName) -> \(sw.withName ?? sw.toTeamName ?? "")").font(.caption.weight(.bold))
                                Spacer()
                                AurixPill(text: sw.status.uppercased(), tint: sw.status == "pending" ? c.yellow : (sw.status == "approved" ? c.green : c.red))
                            }
                            Text(sw.reason).font(.caption2).foregroundStyle(c.soft)
                            if sw.status == "pending" && canManage {
                                HStack {
                                    Button("Approve") {
                                        if let e = store.decideSwap(id: sw.id, approve: true, note: "Approved by \(host.name)", actorEmail: host.email) { errMsg = e }
                                        else { statusMsg = "Swap/move approved."; errMsg = nil }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    Button("Reject", role: .destructive) {
                                        _ = store.decideSwap(id: sw.id, approve: false, note: "Rejected", actorEmail: host.email)
                                    }
                                    .buttonStyle(.bordered)
                                }
                                .font(.caption2.bold())
                            }
                        }
                        .padding(8)
                        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                    }
                }

            case "csv":
                AurixCard {
                    Text("Import Roster CSV / TSV").font(.headline)
                    Text("Columns: Name, Email, RegNo, Branch, Team, Section").font(.caption2).foregroundStyle(c.muted)
                    TextEditor(text: $csvText)
                        .frame(height: 110)
                        .font(.system(.caption2, design: .monospaced))
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.border))
                    HStack {
                        Button("Preview Rows") {
                            let parsed = ReportsEngine.parseRosterCsv(csvText)
                            previewRows = parsed.rows
                            errMsg = parsed.error
                            if parsed.error == nil { statusMsg = "Parsed \(parsed.rows.count) valid rows." }
                        }
                        .buttonStyle(.bordered)
                        if !previewRows.isEmpty && canManage {
                            Button("Commit \(previewRows.count) Rows") {
                                statusMsg = store.importRosterRows(previewRows)
                                previewRows = []
                                csvText = ""
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }
                }

            default: EmptyView()
            }
        }
    }
}

// MARK: - Host Tracks, Settings, Hosts & Invite Codes, Reports (10 CSV + JSON) & Activity
public struct HostGovernanceSections: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let host: HostRecord
    public let mode: String // tracks | settings | hosts | reports | activity

    @State private var assignTeamId = ""
    @State private var assignTrackId: Int? = 1
    @State private var hostEmail = ""
    @State private var hostName = ""
    @State private var hostLevel: HostLevel = .mentor
    @State private var codeNote = "Workshop cohort invite"
    @State private var activityFilter = ""
    @State private var banner: String?
    @State private var err: String?

    @State private var shareText: String?
    @State private var showShare = false

    // Settings draft
    @State private var editionName = ""
    @State private var joinCode = ""
    @State private var joinMode = "code"
    @State private var seatsPerTrack = 2
    @State private var maxTeamSize = 5
    @State private var scannerOn = true
    @State private var selfFormation = true
    @State private var swapEnabled = true
    @State private var leaderboardOn = true
    @State private var eventPaused = false
    @State private var loadedSettings = false

    public init(store: AurixStore, host: HostRecord, mode: String) {
        self.store = store
        self.host = host
        self.mode = mode
    }

    public var body: some View {
        let isLead = PermissionEngine.can(host.level, .hostsManage)
        VStack(alignment: .leading, spacing: 12) {
            if let banner { Text(banner).font(.caption.bold()).foregroundStyle(c.green) }
            if let err { Text(err).font(.caption.bold()).foregroundStyle(c.red) }

            switch mode {
            case "tracks":
                AurixCard {
                    Text("Track Pick Mode & Seat Board").font(.headline)
                    Picker("Pick mode", selection: Binding(
                        get: { store.state.trackPickMode },
                        set: { store.setTrackPickMode($0) }
                    )) {
                        Text("Closed").tag("closed")
                        Text("Turns").tag("turns")
                        Text("Open").tag("open")
                        Text("Locked").tag("locked")
                    }
                    .pickerStyle(.segmented)
                    .disabled(!isLead)

                    if isLead {
                        Button("Shuffle / Draw Turn Order (\(store.state.teams.count) teams)") {
                            store.drawPickOrder()
                            banner = "Updated turn draw order."
                        }
                        .buttonStyle(.bordered)
                    }

                    ForEach(store.content.tracks) { tr in
                        let teams = store.state.teams.filter { $0.trackId == tr.id }
                        HStack {
                            Text("Track \(tr.id): \(tr.name)").font(.caption.bold())
                            Spacer()
                            Text("\(teams.count)/\(store.state.seatsPerTrack) (\(teams.map(\.name).joined(separator: ", ")))")
                                .font(.caption2).foregroundStyle(c.muted)
                        }
                    }
                }

                if isLead {
                    AurixCard {
                        Text("Assign or Clear a Team's Track").font(.headline)
                        Picker("Team", selection: $assignTeamId) {
                            Text("Pick team...").tag("")
                            ForEach(store.state.teams) { t in Text(t.name).tag(t.id) }
                        }
                        Picker("Track", selection: $assignTrackId) {
                            Text("Clear track (None)").tag(Optional<Int>.none)
                            ForEach(store.content.tracks) { tr in Text("Track \(tr.id): \(tr.name)").tag(Optional(tr.id)) }
                        }
                        Button("Apply Track Assignment") {
                            if let e = store.assignHostTrack(teamId: assignTeamId, trackId: assignTrackId) { err = e }
                            else { banner = "Track assignment updated."; err = nil }
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }

            case "settings":
                AurixCard {
                    Text("Workshop Settings & Controls").font(.headline)
                    TextField("Edition name", text: $editionName).textFieldStyle(.roundedBorder)
                    TextField("Join Code", text: $joinCode).textFieldStyle(.roundedBorder)
                    Picker("Join Mode", selection: $joinMode) {
                        Text("Event Code").tag("code")
                        Text("Allowed Domains").tag("domain")
                        Text("Preloaded Roster Only").tag("roster")
                    }
                    .pickerStyle(.segmented)
                    Stepper("Seats per Track: \(seatsPerTrack)", value: $seatsPerTrack, in: 1...6)
                    Stepper("Max Team Size: \(maxTeamSize)", value: $maxTeamSize, in: 2...8)
                    Toggle("Self-service Team Formation", isOn: $selfFormation)
                    Toggle("Swap/Move Requests Open", isOn: $swapEnabled)
                    Toggle("AI Camera Scanner Enabled", isOn: $scannerOn)
                    Toggle("Public Leaderboard Visible", isOn: $leaderboardOn)
                    Toggle("Pause Event (Resting Banner)", isOn: $eventPaused)

                    if isLead {
                        Button("Save Event Settings") {
                            if let e = store.updateEventSettings(
                                editionName: editionName,
                                joinCode: joinCode,
                                joinMode: joinMode,
                                allowedDomainsCsv: store.state.allowedDomains.joined(separator: ", "),
                                seatsPerTrack: seatsPerTrack,
                                maxTeamSize: maxTeamSize,
                                scanLimit: store.state.scanLimit,
                                scannerOn: scannerOn,
                                scannerLaptop: store.state.scannerLaptop,
                                selfFormation: selfFormation,
                                swapRequestsEnabled: swapEnabled,
                                showLeaderboard: leaderboardOn,
                                liveRefresh: store.state.liveRefresh,
                                eventPaused: eventPaused,
                                startDateIso: store.state.startDateIso,
                                milestoneOpen: store.state.milestoneOpen,
                                milestoneDue: store.state.milestoneDue
                            ) { err = e }
                            else { banner = "Settings saved."; err = nil }
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }
                .onAppear {
                    if !loadedSettings {
                        loadedSettings = true
                        editionName = store.state.editionName
                        joinCode = store.state.joinCode
                        joinMode = store.state.joinMode
                        seatsPerTrack = store.state.seatsPerTrack
                        maxTeamSize = store.state.maxTeamSize
                        scannerOn = store.state.scannerOn
                        selfFormation = store.state.selfFormation
                        swapEnabled = store.state.swapRequestsEnabled
                        leaderboardOn = store.state.showLeaderboard
                        eventPaused = store.state.eventPaused
                    }
                }

            case "hosts":
                AurixCard {
                    Text("Host Team & Invite Codes").font(.headline)
                    ForEach(store.state.hosts) { h in
                        HStack {
                            VStack(alignment: .leading) {
                                Text("\(h.name) (\(h.level.label))").font(.caption.bold())
                                Text(h.email).font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            if isLead {
                                Button(h.active ? "Disable" : "Enable") {
                                    if let e = store.updateHostRoleOrActive(email: h.email, active: !h.active, myEmail: host.email) { err = e }
                                }
                                .font(.caption2.bold())
                            }
                        }
                    }
                    if isLead {
                        Divider()
                        TextField("Add host email", text: $hostEmail).textFieldStyle(.roundedBorder).textInputAutocapitalization(.never)
                        TextField("Host name", text: $hostName).textFieldStyle(.roundedBorder)
                        Picker("Level", selection: $hostLevel) {
                            ForEach(HostLevel.allCases, id: \.self) { lv in Text(lv.label).tag(lv) }
                        }
                        HStack {
                            Button("Add Host") {
                                if let e = store.addHost(email: hostEmail, name: hostName, level: hostLevel) { err = e }
                                else { banner = "Added host \(hostEmail)."; hostEmail = ""; hostName = "" }
                            }
                            .buttonStyle(.borderedProminent)
                            Button("Mint Invite Code") {
                                let code = store.createHostCode(level: hostLevel, maxUses: 5, days: 14, note: codeNote, actorEmail: host.email)
                                UIPasteboard.general.string = code
                                banner = "Created & copied \(code)"
                            }
                            .buttonStyle(.bordered)
                        }
                        ForEach(store.state.hostCodes) { hc in
                            HStack {
                                Text("\(hc.code) (\(hc.level.label)) • \(hc.uses)/\(hc.maxUses)")
                                    .font(.caption2.monospaced())
                                Spacer()
                                if !hc.revoked {
                                    Button("Revoke") { store.revokeHostCode(code: hc.code) }
                                        .font(.caption2).foregroundStyle(c.red)
                                } else {
                                    Text("Revoked").font(.caption2).foregroundStyle(c.muted)
                                }
                            }
                        }
                    }
                }

            case "reports":
                AurixCard {
                    Text("Workshop CSV & JSON Exports (11 Files)").font(.headline)
                    ForEach(ReportsEngine.allDefs) { def in
                        HStack {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(def.title).font(.caption.weight(.bold))
                                Text(def.subtitle).font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            Button("Share") {
                                shareText = ReportsEngine.buildReport(id: def.id, state: store.state, content: store.content)
                                showShare = true
                            }
                            .font(.caption2.bold()).buttonStyle(.bordered)
                        }
                        .padding(.vertical, 3)
                    }
                }
                .sheet(isPresented: $showShare) {
                    if let shareText {
                        ReportShareSheet(text: shareText)
                    }
                }

            case "activity":
                let filtered = store.state.activity.filter { activityFilter.isEmpty || $0.localizedCaseInsensitiveContains(activityFilter) }
                AurixCard {
                    Text("Audit Activity Log (\(filtered.count) events)").font(.headline)
                    TextField("Filter activity...", text: $activityFilter).textFieldStyle(.roundedBorder)
                    ForEach(Array(filtered.prefix(60).enumerated()), id: \.offset) { _, item in
                        Text("• \(item)").font(.caption2).foregroundStyle(c.soft)
                    }
                }

            default: EmptyView()
            }
        }
    }
}

private struct ReportShareSheet: UIViewControllerRepresentable {
    let text: String
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [text], applicationActivities: nil)
    }
    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
