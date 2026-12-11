import AurixCore
import SwiftUI

public struct MemberHomeView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let member: MemberRecord
    public let team: TeamRecord?
    public let onNavigate: (String) -> Void

    public var body: some View {
        let track = team?.trackId.flatMap { tid in store.content.tracks.first(where: { $0.id == tid }) }
        let steps = store.content.pathStepsByTrack[String(track?.id ?? 1)]?.flatMap(\.steps) ?? []
        let doneCount = team?.pathDone.values.filter { $0 }.count ?? 0
        let heldCount = team?.heldParts.values.reduce(0, +) ?? 0

        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("Welcome back, \(member.name)", subtitle: "\(team?.name ?? "No team") • \(track?.name ?? "Pick a track")")

                HStack(spacing: 10) {
                    AurixCard(accentBar: c.accent) {
                        Text("Kit Held").font(.caption).foregroundStyle(c.muted)
                        Text("\(heldCount) pcs").font(.system(size: 22, weight: .bold, design: .monospaced)).foregroundStyle(c.fg)
                    }
                    AurixCard(accentBar: c.green) {
                        Text("Build Path").font(.caption).foregroundStyle(c.muted)
                        Text("\(doneCount) / \(steps.count)").font(.system(size: 22, weight: .bold, design: .monospaced)).foregroundStyle(c.greenText)
                    }
                }

                AurixCard(accentBar: c.accent) {
                    Text("3D Hardware Bench & SIH'27").font(.headline).foregroundStyle(c.fg)
                    Text("Inspect ESP32 wiring in SceneKit 3D, calculate dividers, stream BLE/Wi-Fi serial telemetry, or work through the SIH'27 plan offline.")
                        .font(.caption).foregroundStyle(c.muted)
                    HStack {
                        Button("Open 3D Bench") { onNavigate("bench") }.buttonStyle(.borderedProminent)
                        Button("SIH'27 Plan") { onNavigate("sih27") }.buttonStyle(.bordered)
                        Button("Serial") { onNavigate("serial") }.buttonStyle(.bordered)
                    }
                    .padding(.top, 4)
                }

                SectionHeading("Pinned Announcements")
                ForEach(store.state.announcements.prefix(3)) { ann in
                    AurixCard(accentBar: ann.pinned ? c.yellow : nil) {
                        HStack {
                            Text(ann.title).font(.headline).foregroundStyle(c.fg)
                            Spacer()
                            if ann.pinned { AurixBadge("Pinned", tone: .yellow) }
                        }
                        Text(ann.body).font(.caption).foregroundStyle(c.soft)
                    }
                }
            }
            .padding(16)
        }
        .background(c.paper)
    }
}

public struct PathView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let team: TeamRecord?

    public var body: some View {
        let tid = team?.trackId ?? 1
        let weeks = store.content.pathStepsByTrack[String(tid)] ?? []
        let doneMap = team?.pathDone ?? [:]
        let total = max(1, weeks.flatMap(\.steps).count)
        let got = weeks.flatMap(\.steps).filter { doneMap[$0.id] == true }.count

        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("Build Path — Track \(tid)", subtitle: "\(got) of \(total) steps complete")
                ProgressView(value: Double(got), total: Double(total)).tint(c.green)

                ForEach(weeks) { week in
                    AurixCard(accentBar: c.accent) {
                        HStack {
                            Text("Week \(week.week): \(week.name)").font(.headline).foregroundStyle(c.fg)
                            Spacer()
                            AurixBadge("\(week.steps.filter { doneMap[$0.id] == true }.count)/\(week.steps.count)", tone: .blue)
                        }
                        Text(week.goal).font(.caption).foregroundStyle(c.muted)
                        ForEach(week.steps) { step in
                            let on = doneMap[step.id] == true
                            Button {
                                hapticTap()
                                if let t = team { store.togglePathStep(teamId: t.id, stepId: step.id) }
                            } label: {
                                HStack(alignment: .top, spacing: 10) {
                                    Image(systemName: on ? "checkmark.circle.fill" : "circle")
                                        .foregroundStyle(on ? c.greenText : c.muted)
                                        .padding(.top, 2)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(step.title).font(.subheadline.bold()).foregroundStyle(c.fg)
                                        Text(step.why).font(.caption).foregroundStyle(c.muted)
                                        Text(step.how).font(.caption).foregroundStyle(c.soft)
                                    }
                                }
                                .padding(.vertical, 4)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(c.paper)
    }
}

public struct TeamView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let team: TeamRecord?

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let team {
                    SectionHeading(team.name, subtitle: "Section \(team.section ?? "-") • Code: \(team.code)")
                    AurixCard(accentBar: c.accent) {
                        Text("Track Selection (\(store.state.trackPickMode))").font(.headline).foregroundStyle(c.fg)
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack {
                                ForEach(store.content.tracks) { tr in
                                    Button("T\(tr.id): \(tr.name)") {
                                        if store.state.trackPickMode != "locked" { store.pickTrack(teamId: team.id, trackId: tr.id) }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .tint(team.trackId == tr.id ? c.accent : c.paper3)
                                }
                            }
                        }
                    }
                    AurixCard {
                        Text("Crew (\(team.memberEmails.count))").font(.headline).foregroundStyle(c.fg)
                        ForEach(team.memberEmails, id: \.self) { email in
                            let m = store.state.members.first(where: { $0.email == email })
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(m?.name ?? email).font(.subheadline.bold()).foregroundStyle(c.fg)
                                    Text("\(m?.regNo ?? "") • \(team.roles[email] ?? "Member")").font(.caption).foregroundStyle(c.muted)
                                }
                                Spacer()
                                AurixBadge("\(m?.presentCount ?? 0) attended", tone: .green)
                            }
                        }
                    }
                } else {
                    SectionHeading("No Team Assigned")
                }
            }
            .padding(16)
        }
        .background(c.paper)
    }
}

public struct SubmissionView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let team: TeamRecord?
    @State private var selectedId = "m1"
    @State private var draftLinks: [String: String] = [:]

    public var body: some View {
        let ms = store.content.milestones.first(where: { $0.id == selectedId })
        let existing = store.state.submissions.first(where: { $0.teamId == team?.id && $0.milestoneId == selectedId })

        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("Checkpoint Submissions", subtitle: "Saved offline and synced when online")
                HStack {
                    ForEach(store.content.milestones) { m in
                        Button(m.code) { selectedId = m.id }
                            .buttonStyle(.borderedProminent)
                            .tint(selectedId == m.id ? c.accent : c.paper3)
                    }
                }
                if let ms {
                    AurixCard(accentBar: c.accent) {
                        HStack {
                            Text("\(ms.code): \(ms.title)").font(.headline).foregroundStyle(c.fg)
                            Spacer()
                            if let existing { AurixBadge(existing.status.uppercased(), tone: existing.status == "approved" ? .green : .yellow) }
                        }
                        Text(ms.goal).font(.caption).foregroundStyle(c.muted)
                        ForEach(ms.fields, id: \.key) { f in
                            let k = "\(selectedId):\(f.key)"
                            TextField(f.label, text: Binding(
                                get: { draftLinks[k] ?? existing?.links[f.key] ?? "" },
                                set: { draftLinks[k] = $0 }
                            ))
                            .textFieldStyle(.roundedBorder)
                        }
                        Button("Save \(ms.code) Submission") {
                            guard let t = team else { return }
                            var out: [String: String] = [:]
                            for f in ms.fields { out[f.key] = draftLinks["\(selectedId):\(f.key)"] ?? existing?.links[f.key] ?? "" }
                            store.saveSubmission(teamId: t.id, teamName: t.name, milestoneId: ms.id, links: out)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(team == nil)
                    }
                }
            }
            .padding(16)
        }
        .background(c.paper)
    }
}

public struct DoubtsView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let member: MemberRecord
    public let team: TeamRecord?
    @State private var title = ""
    @State private var bodyText = ""
    @State private var partTag = "hcsr04"

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("Mentor Help & Doubts")
                AurixCard(accentBar: c.accent) {
                    TextField("Short headline", text: $title).textFieldStyle(.roundedBorder)
                    TextField("What happened and how is it wired?", text: $bodyText, axis: .vertical).textFieldStyle(.roundedBorder)
                    Button("Post Doubt") {
                        guard let t = team else { return }
                        store.submitDoubt(teamId: t.id, teamName: t.name, email: member.email, name: member.name, title: title, body: bodyText, partId: partTag)
                        title = ""; bodyText = ""
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(team == nil || title.isEmpty || bodyText.isEmpty)
                }
                ForEach(store.state.doubts) { d in
                    AurixCard(accentBar: d.resolved ? c.green : c.yellow) {
                        HStack {
                            Text(d.title).font(.headline).foregroundStyle(c.fg)
                            Spacer()
                            AurixBadge(d.resolved ? "Resolved" : "Open", tone: d.resolved ? .green : .yellow)
                        }
                        Text("\(d.teamName) • \(d.authorName)").font(.caption).foregroundStyle(c.muted)
                        Text(d.body).font(.caption).foregroundStyle(c.soft)
                        if let rep = d.reply {
                            Text("Mentor: \(rep)").font(.caption.bold()).foregroundStyle(c.greenText)
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(c.paper)
    }
}

public struct ProgressAndBadgesView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let team: TeamRecord?

    public var body: some View {
        let rows = store.state.teams.map { t in
            let pts = store.state.scores.first(where: { $0.teamId == t.id })?.teamMarks.values.reduce(0, +) ?? 0
            return (t, pts, t.pathDone.values.filter { $0 }.count)
        }.sorted { ($0.1 * 100 + $0.2) > ($1.1 * 100 + $1.2) }

        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("Leaderboard & Badges")
                ForEach(Array(rows.enumerated()), id: \.element.0.id) { idx, row in
                    AurixCard(accentBar: row.0.id == team?.id ? c.accent : nil) {
                        HStack {
                            Text("#\(idx + 1) \(row.0.name)").font(.headline).foregroundStyle(c.fg)
                            Spacer()
                            AurixBadge("\(row.1) pts", tone: idx == 0 ? .yellow : .neutral)
                        }
                        Text("Track \(row.0.trackId ?? 0) • \(row.2) path steps").font(.caption).foregroundStyle(c.muted)
                    }
                }
                SectionHeading("Badges")
                ForEach(store.content.badges) { b in
                    AurixCard {
                        Text(b.name).font(.headline).foregroundStyle(c.fg)
                        Text(b.how).font(.caption).foregroundStyle(c.muted)
                    }
                }
            }
            .padding(16)
        }
        .background(c.paper)
    }
}

public struct AccountAndAboutView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let email: String
    public let name: String
    public let roleLabel: String

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading("Account & Native App Settings")
                AurixCard(accentBar: c.accent) {
                    Text(name).font(.title3.bold()).foregroundStyle(c.fg)
                    Text("\(roleLabel) • \(email)").font(.caption).foregroundStyle(c.muted)
                    HStack {
                        Button(store.darkTheme ? "Switch to Light Theme" : "Switch to Dark Theme") {
                            store.toggleTheme()
                        }.buttonStyle(.bordered)
                        Button("Switch Person") { store.signOut() }.buttonStyle(.bordered)
                    }
                    .padding(.top, 4)
                }
                AurixCard {
                    Text("About AURIX Native (iOS)").font(.headline).foregroundStyle(c.fg)
                    Text("Pure SwiftUI + SceneKit 3D + BLE/Wi-Fi TCP Serial + AVFoundation Camera + offline local storage for GDGoC ITER, S'O'A University.")
                        .font(.caption).foregroundStyle(c.soft)
                    Text("Legal updated: \(store.content.legal.updated) • \(store.content.legal.retention)")
                        .font(.caption2).foregroundStyle(c.muted)
                }
            }
            .padding(16)
        }
        .background(c.paper)
    }
}

