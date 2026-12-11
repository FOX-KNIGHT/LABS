import AurixCore
import SwiftUI

private enum MemberTab: Hashable {
    case home
    case path
    case workzone
    case sih27
    case more
}

private enum HostTab: Hashable {
    case console
    case workzone
    case sih27
    case account
}

@main
struct AurixApp: App {
    @State private var store = AurixStore()
    @State private var showSearch = false
    @State private var showPublicSih27 = false
    @State private var memberTab: MemberTab = .home
    @State private var hostTab: HostTab = .console
    @State private var workzoneMode: WorkzoneMode = .library
    @State private var selectedPartId: String?
    @State private var morePath = NavigationPath()

    private var palette: AurixPalette {
        store.darkTheme ? .darkObsidian : .lightPrecision
    }

    var body: some Scene {
        WindowGroup {
            rootContent
                .environment(\.aurix, palette)
                .preferredColorScheme(store.darkTheme ? .dark : .light)
                .sheet(isPresented: $showSearch) {
                    let isHost: Bool = if case .host = store.identity { true } else { false }
                    CommandSearchSheet(items: store.buildCommandIndex(isHost: isHost)) { item in
                        handleDestination(item.destination)
                    }
                    .environment(\.aurix, palette)
                    .preferredColorScheme(store.darkTheme ? .dark : .light)
                }
        }
    }

    @ViewBuilder
    private var rootContent: some View {
        let identity = store.identity
        VStack(spacing: 0) {
            topGlobalBar(identity: identity)
            Divider().background(palette.line)

            if showPublicSih27 {
                VStack(spacing: 0) {
                    HStack {
                        Button {
                            hapticTap()
                            showPublicSih27 = false
                        } label: {
                            Label("Back to Sign In", systemImage: "chevron.left")
                                .font(.caption.bold())
                        }
                        .buttonStyle(.bordered)
                        Spacer()
                        AurixBadge("Public SIH'27 Plan", tone: .blue)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(palette.paper2)
                    Sih27View(store: store)
                }
            } else {
                switch identity {
                case .signedOut:
                    SignInView(store: store, onOpenPublicSih27: { showPublicSih27 = true })
                case .unregistered(let email, let name):
                    JoinEventView(store: store, email: email, initialName: name)
                case .member(let member, let team):
                    memberShell(member: member, team: team)
                case .host(let host):
                    hostShell(host: host)
                }
            }
        }
        .background(palette.paper.ignoresSafeArea())
    }

    @ViewBuilder
    private func topGlobalBar(identity: ActiveIdentity) -> some View {
        HStack(spacing: 10) {
            AurixWordmark()
            Spacer()
            Button {
                hapticTap()
                showSearch = true
            } label: {
                Image(systemName: "magnifyingglass")
                    .font(.subheadline.bold())
                    .padding(8)
                    .background(palette.paper2)
                    .foregroundStyle(palette.soft)
                    .clipShape(Circle())
            }
            Button {
                hapticTap()
                store.toggleTheme()
            } label: {
                Image(systemName: store.darkTheme ? "sun.max.fill" : "moon.fill")
                    .font(.subheadline.bold())
                    .padding(8)
                    .background(palette.paper2)
                    .foregroundStyle(palette.yellowText)
                    .clipShape(Circle())
            }
            if case .signedOut = identity {
                EmptyView()
            } else {
                Button {
                    hapticTap()
                    showPublicSih27 = false
                    store.signOut()
                } label: {
                    Image(systemName: "person.crop.circle.badge.xmark")
                        .font(.subheadline.bold())
                        .padding(8)
                        .background(palette.paper2)
                        .foregroundStyle(palette.blueText)
                        .clipShape(Circle())
                }
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .background(palette.paper)
    }

    @ViewBuilder
    private func memberShell(member: MemberRecord, team: TeamRecord?) -> some View {
        TabView(selection: $memberTab) {
            MemberHomeView(store: store, member: member, team: team, onNavigate: handleDestination)
                .tabItem { Label("Home", systemImage: "house.fill") }
                .tag(MemberTab.home)

            PathView(store: store, team: team)
                .tabItem { Label("Path", systemImage: "checklist") }
                .tag(MemberTab.path)

            WorkzoneRootView(store: store, mode: $workzoneMode, selectedPartId: $selectedPartId)
                .tabItem { Label("Workzone", systemImage: "cube.transparent") }
                .tag(MemberTab.workzone)

            Sih27View(store: store)
                .tabItem { Label("SIH'27", systemImage: "cpu") }
                .tag(MemberTab.sih27)

            NavigationStack(path: $morePath) {
                List {
                    NavigationLink("Team & Track Roster", value: "team")
                    NavigationLink("Milestone Submissions", value: "submit")
                    NavigationLink("Mentor Help & Doubts", value: "doubts")
                    NavigationLink("Leaderboard & Badges", value: "progress")
                    NavigationLink("Account & Offline Settings", value: "account")
                }
                .scrollContentBackground(.hidden)
                .background(palette.paper)
                .navigationTitle("More")
                .navigationDestination(for: String.self) { dest in
                    switch dest {
                    case "team": TeamView(store: store, team: team)
                    case "submit": SubmissionView(store: store, team: team)
                    case "doubts": DoubtsView(store: store, member: member, team: team)
                    case "progress": ProgressAndBadgesView(store: store, team: team)
                    default: AccountAndAboutView(store: store, email: member.email, name: member.name, roleLabel: "Participant")
                    }
                }
            }
            .tabItem { Label("More", systemImage: "ellipsis.circle.fill") }
            .tag(MemberTab.more)
        }
        .tint(palette.accent)
    }

    @ViewBuilder
    private func hostShell(host: HostRecord) -> some View {
        TabView(selection: $hostTab) {
            HostConsoleView(store: store, host: host)
                .tabItem { Label("Console", systemImage: "slider.horizontal.3") }
                .tag(HostTab.console)

            WorkzoneRootView(store: store, mode: $workzoneMode, selectedPartId: $selectedPartId)
                .tabItem { Label("Workzone", systemImage: "cube.transparent") }
                .tag(HostTab.workzone)

            Sih27View(store: store)
                .tabItem { Label("SIH'27", systemImage: "cpu") }
                .tag(HostTab.sih27)

            AccountAndAboutView(store: store, email: host.email, name: host.name, roleLabel: host.level.label)
                .tabItem { Label("Account", systemImage: "person.crop.circle") }
                .tag(HostTab.account)
        }
        .tint(palette.accent)
    }

    private func handleDestination(_ dest: String) {
        if dest.hasPrefix("part:") {
            let pid = String(dest.dropFirst(5))
            selectedPartId = pid
            workzoneMode = .library
            memberTab = .workzone
            hostTab = .workzone
            return
        }
        switch dest {
        case "bench":
            selectedPartId = nil
            workzoneMode = .bench
            memberTab = .workzone
            hostTab = .workzone
        case "resistor":
            selectedPartId = nil
            workzoneMode = .resistor
            memberTab = .workzone
            hostTab = .workzone
        case "serial":
            selectedPartId = nil
            workzoneMode = .serial
            memberTab = .workzone
            hostTab = .workzone
        case "scanner":
            selectedPartId = nil
            workzoneMode = .scanner
            memberTab = .workzone
            hostTab = .workzone
        case "workzone":
            selectedPartId = nil
            workzoneMode = .gpio
            memberTab = .workzone
            hostTab = .workzone
        case "sih27":
            if case .signedOut = store.identity {
                showPublicSih27 = true
            } else {
                memberTab = .sih27
                hostTab = .sih27
            }
        case "path":
            memberTab = .path
        case "team":
            memberTab = .more
            morePath = NavigationPath(["team"])
        case "doubts":
            memberTab = .more
            morePath = NavigationPath(["doubts"])
        case "host":
            hostTab = .console
        default:
            break
        }
    }
}
