import AurixCore
import SwiftUI

public struct SignInView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let onOpenPublicSih27: () -> Void

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                AurixWordmark()
                Text("Standalone Native iOS Workbench")
                    .font(.title.bold())
                    .foregroundStyle(c.fg)
                Text("Runs 100% locally on your iPhone with SQLite/JSON storage, SceneKit 3D part & bench inspection, BLE/Wi-Fi TCP serial monitor, and full SIH'27 tools.")
                    .font(.subheadline)
                    .foregroundStyle(c.muted)

                AurixCard(accentBar: store.hasFirebaseConfig ? c.green : c.accent) {
                    Label(store.hasFirebaseConfig ? "Firebase Config Present" : "Offline-First Local Mode Active", systemImage: store.hasFirebaseConfig ? "icloud.fill" : "internaldrive.fill")
                        .font(.subheadline.bold())
                        .foregroundStyle(store.hasFirebaseConfig ? c.greenText : c.blueText)
                    Text(store.hasFirebaseConfig ? "Cloud sync is configured via GoogleService-Info.plist." : "Zero server or USB required. Drop GoogleService-Info.plist to enable Firebase Auth & Firestore sync.")
                        .font(.caption)
                        .foregroundStyle(c.muted)
                    Button("Browse SIH'27 Plan without signing in") {
                        onOpenPublicSih27()
                    }
                    .buttonStyle(.bordered)
                    .padding(.top, 4)
                }

                ForEach(["Participant", "Host console"], id: \.self) { grp in
                    SectionHeading(grp)
                    ForEach(DemoPersonas.all.filter { $0.group == grp }) { p in
                        let active = store.sessionEmail?.caseInsensitiveCompare(p.email) == .orderedSame
                        AurixCard(accentBar: active ? c.accent : nil) {
                            HStack {
                                VStack(alignment: .leading, spacing: 3) {
                                    HStack {
                                        Text(p.name).font(.headline).foregroundStyle(c.fg)
                                        if active { AurixBadge("Active", tone: .blue) }
                                    }
                                    Text(p.blurb).font(.caption).foregroundStyle(c.muted)
                                    Text(p.email).font(.system(size: 11, design: .monospaced)).foregroundStyle(c.muted)
                                }
                                Spacer()
                                Button(active ? "Selected" : "Use") {
                                    hapticTap()
                                    store.signInAs(p.email)
                                }
                                .buttonStyle(.borderedProminent)
                            }
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(c.paper.ignoresSafeArea())
    }
}

public struct JoinEventView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let email: String
    @State private var name: String
    @State private var regNo = "2441088"
    @State private var branch = "CSE"
    @State private var eventCode = DemoPersonas.eventCode
    @State private var inviteCode = ""
    @State private var teamName = ""
    @State private var error: String?

    public init(store: AurixStore, email: String, initialName: String) {
        self.store = store
        self.email = email
        _name = State(initialValue: initialName)
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                SectionHeading("Join GDGoC ITER IoT Lab", subtitle: "Signed in as \(email)")
                AurixCard(accentBar: c.accent) {
                    TextField("Event Code (Demo: DEMO2026)", text: $eventCode).textFieldStyle(.roundedBorder)
                    TextField("Full Name", text: $name).textFieldStyle(.roundedBorder)
                    HStack {
                        TextField("Reg No", text: $regNo).textFieldStyle(.roundedBorder)
                        TextField("Branch", text: $branch).textFieldStyle(.roundedBorder)
                    }
                    TextField("Invite code (optional)", text: $inviteCode).textFieldStyle(.roundedBorder)
                    TextField("Or new team name", text: $teamName).textFieldStyle(.roundedBorder)
                    if let error {
                        Text(error).font(.caption).foregroundStyle(c.redText)
                    }
                    HStack {
                        Button("Complete Registration") {
                            error = store.joinWithEventCode(email: email, name: name, regNo: regNo, branch: branch, teamName: teamName, inviteCode: inviteCode, eventCode: eventCode)
                        }
                        .buttonStyle(.borderedProminent)
                        Button("Switch") { store.signOut() }.buttonStyle(.bordered)
                    }
                }
            }
            .padding(16)
        }
        .background(c.paper.ignoresSafeArea())
    }
}

public struct CommandSearchSheet: View {
    @Environment(\.aurix) private var c
    @Environment(\.dismiss) private var dismiss
    public let items: [CommandSearchItem]
    public let onSelect: (CommandSearchItem) -> Void
    @State private var query = ""

    private var filtered: [CommandSearchItem] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if q.isEmpty { return Array(items.prefix(15)) }
        return Array(items.filter {
            $0.title.lowercased().contains(q) || $0.subtitle.lowercased().contains(q) || $0.group.lowercased().contains(q)
        }.prefix(25))
    }

    public var body: some View {
        NavigationStack {
            List(filtered) { item in
                Button {
                    hapticTap()
                    onSelect(item)
                    dismiss()
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title).font(.headline).foregroundStyle(c.fg)
                            Text(item.subtitle).font(.caption).foregroundStyle(c.muted).lineLimit(1)
                        }
                        Spacer()
                        AurixBadge(item.group, tone: .blue)
                    }
                }
                .listRowBackground(c.paper2)
            }
            .scrollContentBackground(.hidden)
            .background(c.paper)
            .navigationTitle("Quick Jump Search")
            .searchable(text: $query, prompt: "Part (OLED), GPIO21, SIH'27, BLE, resistor...")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
            }
        }
    }
}

