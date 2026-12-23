import SwiftUI

@main struct AITrackerApp: App {
    @UIApplicationDelegateAdaptor(PushAppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var store = CoachStore()
    #if DEBUG
    @State private var installedStandaloneFixture = false
    #endif
    var body: some Scene {
        WindowGroup {
            Group {
                if store.loading { RunOpeningView() }
                else if store.needsSignIn { SignInView() }
                else if !store.setupComplete && !ProcessInfo.processInfo.arguments.contains("--test-adaptive-layout") { NativeOnboardingView() }
                else { CoachTabs() }
            }
            .environmentObject(store)
            .modifier(NativeVisualTestSettings())
            .onReceive(NotificationCenter.default.publisher(for: .applePushToken)) { event in
                if let token = event.object as? String { Task { do { try await store.push.received(token: token) } catch { store.report(error) } } }
            }
            .onReceive(NotificationCenter.default.publisher(for: .applePushFailure)) { _ in store.push.status = RunCopy.t("Could not connect to Apple. Please retry.") }
            .onChange(of: scenePhase) { _, phase in
                // Don't start a new workout invisibly after leaving the app.
                // An already-running workout keeps its existing background behavior.
                if phase == .background { store.recorder.cancelPreparation() }
                if phase == .active && !store.needsSignIn { Task { await store.push.resume(); await store.refreshRuns(); await store.refreshSchedule() } }
            }
            .tint(RunBrand.orange)
            .onOpenURL { store.receiveLink($0) }
            .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                if let url = activity.webpageURL { store.receiveLink(url) }
            }
            .onChange(of: store.loading) { _, _ in store.processPendingSignIn() }
            .onChange(of: store.busy) { _, _ in store.processPendingSignIn() }
            .task {
                #if DEBUG
                if ProcessInfo.processInfo.arguments.contains("--test-opening-preview") {
                    // Offline screenshot fixture only. Release startup has no minimum delay.
                    guard store.loading else { return }
                    try? await Task.sleep(for: .seconds(8))
                    store.loading = false
                    return
                }
                if ProcessInfo.processInfo.arguments.contains("--test-sign-in-screen") {
                    store.loading = false
                    return
                }
                if ProcessInfo.processInfo.arguments.contains("--test-standalone") {
                    // View changes can run the root task again, including the
                    // onboarding → Run transition. Keep the fixture stable.
                    guard !installedStandaloneFixture else { return }
                    installedStandaloneFixture = true
                    store.loading=false;store.needsSignIn=false
                    store.setupComplete = !ProcessInfo.processInfo.arguments.contains("--test-first-run-setup")
                    // Some tests intentionally persist an unfinished run. Use a
                    // fresh offline account on every launch so later tests
                    // cannot restore that draft or inherit onboarding state.
                    let token = UUID().uuidString
                    let offerPreview=ProcessInfo.processInfo.arguments.contains("--test-premium-ux")
                    store.onboarding=NativeOnboarding(stravaConnected:ProcessInfo.processInfo.arguments.contains("--test-free-analysis"),syncStatus:nil,hasAccess:false,billingProvider:nil,appAccountToken:token,purchasesAvailable:offerPreview)
                    if offerPreview, let accountToken=UUID(uuidString:token) {
                        store.subscriptions=AppleSubscriptions(accountToken:accountToken) { _ in throw APIError.invalidResponse }
                    }
                    store.recorder.selectAccount(token)
                    if ProcessInfo.processInfo.arguments.contains("--test-recap-entry"),
                       let url = URL(string: "https://new.aitracker.run/open/recap") {
                        store.receiveLink(url)
                    }
                    store.recorder.applyProfileUnits(ProcessInfo.processInfo.arguments.contains("--test-profile-miles") ? "miles" : "km")
                    if ProcessInfo.processInfo.arguments.contains("--test-garmin-display") {
                        store.garminConnection = NativeGarminStatus(available: true, connected: true, status: "connected", activityCount: 0)
                    }
                    if ProcessInfo.processInfo.arguments.contains("--test-watch-report") {
                        store.garminConnection = NativeGarminStatus(available: true, connected: true, status: "connected", activityCount: 2)
                        let formatter = ISO8601DateFormatter()
                        let feed = """
                        {"activities":[
                        {"id":"garmin:today","name":"Park loop","startDate":"\(formatter.string(from:Date().addingTimeInterval(-3600)))","source":"garmin","sources":["garmin"],"distance":5000,"movingTime":1650},
                        {"id":"garmin:prior","name":"Previous loop","startDate":"\(formatter.string(from:Date().addingTimeInterval(-86400)))","source":"garmin","sources":["garmin"],"distance":5000,"movingTime":1680}
                        ],"total":2,"page":1,"totalPages":1,"unitPreference":"km","garminConnected":true}
                        """
                        store.runFeed = try? JSONDecoder().decode(NativeRunFeed.self, from: Data(feed.utf8))
                    }
                    if ProcessInfo.processInfo.arguments.contains("--test-run-history") {
                        store.runFeed = try? JSONDecoder().decode(NativeRunFeed.self, from: Data(Self.historyFeedFixture.utf8))
                    }
                    if ProcessInfo.processInfo.arguments.contains("--test-run-display") { store.recorder.installRunDisplayFixture(running: ProcessInfo.processInfo.arguments.contains("--test-run-active")) }
                    return
                }
                if ProcessInfo.processInfo.arguments.contains("--test-adaptive-layout") {
                    // Offline UI fixture only. Never restore a real account in layout tests.
                    store.loading = false
                    store.needsSignIn = false
                    if ProcessInfo.processInfo.arguments.contains("--test-insights") {
                        store.setupComplete = true
                        store.onboarding = NativeOnboarding(stravaConnected: true, syncStatus: nil, hasAccess: true, billingProvider: nil, appAccountToken: "DAD00000-0000-4000-8000-000000000002", purchasesAvailable: false)
                    }
                    if ProcessInfo.processInfo.arguments.contains("--test-coach-ux") {
                        store.snapshot = Snapshot(runner: Runner(id: 9001, name: "Demo runner", timezone: "UTC", unitPreference: "miles"), state: RunningState(today: "2026-11-08", goal: "Half marathon", days: []), canUseAI: true, version: 1)
                        store.companion = CompanionData(preferences: CompanionPreferences(notes: "", evening: false, weekly: false, hour: 18, quietStart: 22, quietEnd: 7), insights: [], briefings: [CoachBriefing(kind: "weekly", reference: "2026-11-08", title: "Your week in running", body: "You’re building toward your half marathon. You ran three times this week and kept your easy runs comfortable. Your next session is a relaxed long run. Keep the effort conversational and leave room to recover afterward.", date: "2026-11-08T12:00:00Z")], checkins: [])
                    }
                    if ProcessInfo.processInfo.arguments.contains("--test-run-history") {
                        let runs = [RunSummary(id: 42, name: "Coaching history intervals", date: "2026-11-07", km: 5, minutes: 30)]
                        store.snapshot = Snapshot(
                            runner: Runner(id: 9002, name: "History fixture", timezone: "UTC", unitPreference: "miles"),
                            state: RunningState(today: "2026-11-08", goal: "Half marathon", days: [], activities: runs),
                            canUseAI: true, version: 1
                        )
                    }
                    if ProcessInfo.processInfo.arguments.contains("--test-plan-review") {
                        let answer = #"{"id":"sample-only","description":"Move your intervals to the destination rest day. No other workouts change.","details":{"kind":"workout","planId":1,"dayId":2,"operation":"move","date":"2026-12-03"}}"#
                        store.review = try? JSONDecoder().decode(Review.self, from: Data(answer.utf8))
                    }
                    store.busy = ProcessInfo.processInfo.arguments.contains("--test-pending-coach-request")
                    return
                }
                #endif
                await store.restore()
            }
            .alert("Run Analytics", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })) {
                Button("OK") { store.error = nil }
            } message: { Text(store.error ?? "") }
        }
    }

    #if DEBUG
    private static let historyFeedFixture = """
        {"activities":[
            {"id":"garmin:sample","name":"Garmin park intervals","startDate":"2026-11-23T12:00:00Z","source":"garmin","sources":["garmin"],"distance":5250,"movingTime":1800},
            {"id":"strava:42","name":"Saturday long run","startDate":"2026-11-21T12:00:00Z","source":"strava","sources":["strava"],"distance":13840,"movingTime":4800,"stravaRecordId":42}
        ],"total":2,"totalPages":1,"page":1,"unitPreference":"miles"}
        """
    #endif
}

struct NativeVisualTestSettings: ViewModifier {
    @ViewBuilder func body(content: Content) -> some View {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--test-dark-accessibility") {
            content
                .preferredColorScheme(.dark)
                .environment(\.dynamicTypeSize, .accessibility5)
        } else {
            content
        }
        #else
        content
        #endif
    }
}

enum StoreDestination: String, CaseIterable {
    case run, plan, progress, coach, recap

    init?(_ url: URL) {
        guard let value = Self.allCases.first(where: {
            url.absoluteString == "https://new.aitracker.run/open/" + $0.rawValue
        }) else { return nil }
        self = value
    }
}

struct CoachTabs: View {
    @EnvironmentObject var store: CoachStore
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var selected: CoachSection = ProcessInfo.processInfo.arguments.contains("--test-adaptive-layout") ? .coach : .runs
    @State private var draft = ""
    @State private var runPath: [NativeRunRoute] = []
    @State private var progressPath: [ProgressRoute] = []
    @State private var reminderChannel = "email"
    @State private var openedBriefing: CoachBriefing?
    @State private var briefingUnavailable = false
    @State private var openingBriefing = false
    @State private var premiumEntry: NativePaywallEntry?
    var body: some View {
        Group {
            if sizeClass == .regular {
                NavigationSplitView {
                    List(CoachSection.allCases, selection: Binding<CoachSection?>(
                        get: { selected }, set: { if let section = $0 { selected = section } }
                    )) { section in
                        NavigationLink(value: section) {
                            Label(section.title, systemImage: section.symbol)
                        }.accessibilityIdentifier("sidebar-\(section.rawValue)")
                    }
                    .listStyle(.sidebar)
                    .navigationTitle("Run Analytics")
                    .navigationBarTitleDisplayMode(.inline)
                    .navigationSplitViewColumnWidth(min: 220, ideal: 250, max: 300)
                } detail: {
                    switch selected {
                    case .runs: RunHome(recorder: store.recorder, historyPath: $runPath)
                    case .coach: coachingSection(plan: false)
                    case .plan: coachingSection(plan: true)
                    case .progress: ProgressNavigation(path: $progressPath)
                    case .settings: SettingsView()
                    }
                }.navigationSplitViewStyle(.balanced)
            } else {
                compactTabs
            }
        }
        #if DEBUG
        .modifier(RunHistoryWidthFixture())
        #endif
        .onReceive(NotificationCenter.default.publisher(for: .applePushOpen)) { _ in openPush() }
        .onAppear { openPush() }
        .task(id: store.pendingRun) {
            guard let route = store.pendingRun, !store.needsSignIn,
                  store.recorder.draft == nil, !store.voice.active,
                  premiumEntry == nil, openedBriefing == nil else { return }
            let account = store.onboarding?.appAccountToken
            do {
                let run = try await store.api.linkedRun(route.activity)
                guard !Task.isCancelled, account == store.onboarding?.appAccountToken,
                      store.pendingRun == route, !store.needsSignIn else { return }
                guard let run else { throw APIError.invalidResponse }
                guard store.recorder.draft == nil, !store.voice.active else { return }
                store.settingsSheet = nil
                store.activeRecap = route
                selected = .runs
                runPath = [.run(.init(run:run))]
                store.pendingRun = nil
            } catch {
                guard !Task.isCancelled, store.pendingRun == route else { return }
                store.report(error)
                if case APIError.server(401, _) = error { return }
                store.pendingRun = nil
            }
        }
        .task(id: store.pendingDestination) {
            guard let destination = store.pendingDestination, !store.needsSignIn else { return }
            store.pendingDestination = nil
            guard store.recorder.draft == nil, !store.voice.active, premiumEntry == nil,
                  store.settingsSheet == nil, openedBriefing == nil else { return }
            switch destination {
            case .run, .recap:
                runPath = destination == .recap ? [.yearInReview] : []
                selected = .runs
            case .plan: selected = .plan
            case .progress: progressPath = []; selected = .progress
            case .coach: selected = .coach
            }
        }
        .onChange(of: store.requestedCoach) { _, _ in selected = .coach }
        .onChange(of: selected) { _, section in
            if section != .runs { store.recorder.cancelPreparation() }
        }
        .onChange(of: store.onboarding?.appAccountToken) { _, _ in
            store.activeRecap = nil
            runPath = []
            progressPath = []
            premiumEntry = nil
        }
        .sheet(item:$premiumEntry) { entry in
            if let subscriptions=store.subscriptions { NativePaywallSheet(subscriptions:subscriptions, entry:entry) }
        }
        .onChange(of: store.settingsSheet) { _, destination in
            if destination != nil { Task { await store.voice.end() } }
        }
        .sheet(item: $store.settingsSheet) { destination in
            NavigationStack {
                Group {
                    switch destination {
                    case .whatsapp: NativeWhatsAppSettings()
                    case .reminders: UnifiedRemindersView()
                    case .email: NativeReminderSettings(connectionOnly: true)
                    case .notifications: NativePushSettings(push: store.push)
                    case .coaching: CoachingPreferencesView()
                    }
                }
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    if destination != .coaching {
                        ToolbarItem(placement: .cancellationAction) { Button("Close") { store.settingsSheet = nil }.disabled(store.busy || store.push.busy) }
                    }
                }
            }
        }
        .sheet(item: $openedBriefing) { briefing in
            CoachBriefingView(briefing: briefing)
        }
        .alert("Briefing unavailable", isPresented: $briefingUnavailable) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("This coaching update could not be loaded. Your latest updates are in Coach.")
        }
        .overlay(alignment: .top) {
            if openingBriefing {
                ProgressView("Opening coaching update…")
                    .padding(14)
                    .runGlassSurface(cornerRadius: 16)
                    .padding(.top, 12)
            }
        }
    }
    private var compactTabs: some View {
        TabView(selection: $selected) {
            RunHome(recorder: store.recorder, historyPath: $runPath).tabItem { Label("Run",systemImage:CoachSection.runs.symbol) }.tag(CoachSection.runs)
            coachingSection(plan: false)
                .tabItem { Label("Coach", systemImage: CoachSection.coach.symbol) }.tag(CoachSection.coach)
            coachingSection(plan: true)
                .tabItem { Label("Plan", systemImage: CoachSection.plan.symbol) }.tag(CoachSection.plan)
            ProgressNavigation(path: $progressPath)
                .tabItem { Label("Progress", systemImage: CoachSection.progress.symbol) }.tag(CoachSection.progress)
            SettingsView().tabItem { Label("Settings", systemImage: CoachSection.settings.symbol) }.tag(CoachSection.settings)
        }
    }
    @ViewBuilder private func coachingSection(plan: Bool) -> some View {
        if store.onboarding?.hasAccess == true || ProcessInfo.processInfo.arguments.contains("--test-adaptive-layout") {
            if plan { ScheduleView() } else { ChatView(text:$draft,channel:$reminderChannel) }
        } else {
            let entry: NativePaywallEntry = plan ? .plan : .coach
            NavigationStack {
                ScrollView {
                    VStack(alignment:.leading,spacing:RunDesign.insetPadding) {
                        Text(entry.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
                        Text(entry.promise)
                        if store.onboarding?.purchasesAvailable == true, store.subscriptions != nil {
                            Button(entry.action) { premiumEntry=entry }
                                .buttonStyle(RunActionStyle()).accessibilityIdentifier("open-contextual-premium")
                        } else {
                            Text("Apple plans are unavailable right now.").font(.callout).foregroundStyle(RunDesign.mutedText)
                        }
                        Button("Back to Run") { selected = .runs }
                            .frame(minHeight:RunDesign.minimumTarget)
                        Text("Recording and basic run history stay free.")
                            .font(.footnote).foregroundStyle(RunDesign.mutedText)
                    }.padding(24).frame(maxWidth:560,alignment:.leading).frame(maxWidth:.infinity)
                }
                .background(RunDesign.canvas.ignoresSafeArea())
                .navigationTitle(plan ? RunCopy.t("Plan") : RunCopy.t("Coach"))
            }
        }
    }
    private func openPush() {
        guard !store.needsSignIn, let target = UserDefaults.standard.string(forKey: "pushDestination") else { return }
        UserDefaults.standard.removeObject(forKey: "pushDestination")
        selected = target == "schedule" ? .plan : .coach
        let activity=UserDefaults.standard.integer(forKey:"pushActivity")
        UserDefaults.standard.removeObject(forKey:"pushActivity")
        let briefing=UserDefaults.standard.string(forKey:"pushBriefing").flatMap(PushBriefingReference.init)
        UserDefaults.standard.removeObject(forKey:"pushBriefing")
        let legacyBriefingAt=UserDefaults.standard.double(forKey:"pushLegacyBriefingAt")
        UserDefaults.standard.removeObject(forKey:"pushLegacyBriefingAt")
        store.settingsSheet = nil
        let wantsBriefing = briefing != nil || legacyBriefingAt > 0
        if activity > 0 && !wantsBriefing {
            store.pendingRun = RecapRoute(push: activity)
            return
        }
        openingBriefing = wantsBriefing
        Task {
            if wantsBriefing { await store.refreshCompanion() }
            else { await store.refresh() }
            try? await store.push.refresh()
            if let briefing {
                if let saved = store.companion?.briefings.first(where: briefing.matches) {
                    openedBriefing = saved
                } else {
                    briefingUnavailable = true
                }
            } else if legacyBriefingAt > 0 {
                if let saved = store.companion?.briefings.first(where: { item in
                    guard let created = item.createdAt else { return false }
                    let interval = legacyBriefingAt - created.timeIntervalSince1970
                    return interval >= -60 && interval <= 7200
                }) {
                    openedBriefing = saved
                } else {
                    briefingUnavailable = true
                }
            }
            openingBriefing = false
        }
    }
}

struct ChatView: View {
    @EnvironmentObject var store: CoachStore
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Binding var text: String
    @Binding var channel: String
    @FocusState private var composerFocused: Bool
    @State private var showingCheckIn = false
    @State private var selectedBriefing: CoachBriefing?
    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                NativeVoiceControls(voice: store.voice, store: store)
                    .frame(maxWidth: 820)
                if store.snapshot?.canUseAI == false {
                    Text("Your running data is available. AI coaching needs an active trial or subscription.").font(.callout).padding()
                }
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 16) {
                            if store.messages.isEmpty {
                                if let briefing = store.companion?.briefings.first {
                                    Text(briefing.title).font(.headline).accessibilityAddTraits(.isHeader)
                                    Text(briefing.body).font(.body).lineLimit(3)
                                    Button { selectedBriefing = briefing } label: {
                                        Label("Read summary", systemImage: "doc.text")
                                            .frame(minHeight: RunDesign.minimumTarget)
                                    }.buttonStyle(.borderless)
                                } else { Text("How are you feeling today?").font(.title2).foregroundStyle(.secondary) }
                            }
                            Button { showingCheckIn = true } label: {
                                Label("Daily check-in", systemImage: "checkmark.circle")
                                    .frame(minHeight: RunDesign.minimumTarget)
                            }.buttonStyle(.borderless).accessibilityIdentifier("coach-check-in")
                            ForEach(store.messages) { message in
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(message.role == "user" ? RunCopy.t("You") : RunCopy.t("Coach")).font(.caption.bold()).foregroundStyle(.secondary)
                                    if message.role == "user" {
                                        Text(message.content).font(.body).textSelection(.enabled)
                                    } else {
                                        CoachMessageContent(content: message.content)
                                    }
                                }.padding().frame(maxWidth: .infinity, alignment: .leading)
                                    .background(message.role == "user" ? RunDesign.inset : RunDesign.surface)
                                    .clipShape(RoundedRectangle(cornerRadius: RunDesign.radius)).id(message.id)
                            }
                            if store.busy { ProgressView("Coach is thinking…").accessibilityLabel("Coach is preparing a reply") }
                            ChatReviewCards(channel:$channel).id("coach-review")
                        }.padding().frame(maxWidth: 820).frame(maxWidth: .infinity)
                    }
                    .onChange(of: store.messages.count) { _, _ in
                        if store.review == nil, let id = store.messages.last?.id {
                            withAnimation(reduceMotion ? nil : .default) { proxy.scrollTo(id, anchor: .bottom) }
                        }
                    }
                    .onChange(of: store.review?.id) { _, review in
                        guard review != nil else { return }
                        withAnimation(reduceMotion ? nil : .default) { proxy.scrollTo("coach-review", anchor: .top) }
                    }
                }
                HStack(alignment: .bottom, spacing: 10) {
                    TextField("Ask your coach", text: $text, axis: .vertical).lineLimit(1...5).textFieldStyle(.roundedBorder)
                        .accessibilityIdentifier("coach-composer")
                        .focused($composerFocused)
                    Button { let message = text; text = ""; Task { await store.send(message) } } label: {
                        Image(systemName: "arrow.up").font(.headline.bold())
                            .frame(minWidth: RunDesign.minimumTarget, minHeight: RunDesign.minimumTarget)
                    }
                    .runPrimaryActionStyle()
                    .buttonBorderShape(.circle)
                    .accessibilityLabel("Send message")
                    .disabled(store.busy || store.voice.active || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || text.count > 2000 || store.snapshot?.canUseAI != true)
                }
                .padding(12)
                .frame(maxWidth: 820)
                .runGlassSurface(cornerRadius: 22)
                .padding(.horizontal)
                .padding(.bottom, 8)
            }.background(RunDesign.canvas.ignoresSafeArea()).navigationTitle("Let’s talk running")
                .sheet(isPresented: $showingCheckIn) {
                    NavigationStack {
                        ScrollView { CoachCompanionCards().padding().frame(maxWidth: 700).frame(maxWidth: .infinity) }
                            .navigationTitle("Daily check-in").navigationBarTitleDisplayMode(.inline)
                            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { showingCheckIn = false } } }
                    }
                }
                .sheet(item: $selectedBriefing) { CoachBriefingView(briefing: $0) }
                .toolbar {
                    ToolbarItemGroup(placement: .keyboard) {
                        Spacer()
                        Button("Done") { composerFocused = false }
                            .accessibilityIdentifier("dismiss-coach-keyboard")
                    }
                }
        }
    }
}

struct ChatReviewCards:View {
    @EnvironmentObject var store:CoachStore
    @Binding var channel:String
    var body:some View {
        if let reminder=store.reminderReview {
            VStack(alignment:.leading,spacing:12) {
                Text(reminder.kind == "cancel" ? RunCopy.t("Cancel reminder?") : RunCopy.t("Schedule reminder?")).font(.headline)
                Text(reminder.title)
                Text("\(reminder.localTime) · \(reminder.timezone)").font(.callout)
                if let recurrence=reminder.recurrence,recurrence != "none" { Text(RunCopy.t("Repeats {0} until cancelled", "\(recurrence)")).font(.callout).bold() }
                if reminder.appleOnly == true { Text("To your Apple devices").font(.caption) }
                else {
                    Picker("Send through",selection:$channel) {
                        Text("Email").tag("email")
                        if store.push.enabled && store.push.reminders && reminder.kind == "create" { Text("Apple notification").tag("push") }
                        if store.whatsapp?.connected == true && store.whatsapp?.authorized == true { Text("WhatsApp").tag("whatsapp") }
                    }
                    Text(destination).font(.caption)
                }
                Button("Confirm") { Task { await store.confirmReminder(channel:reminder.appleOnly == true ? "push" : channel) } }
                    .buttonStyle(.borderedProminent).disabled(store.busy || (reminder.appleOnly != true && channel != "push" && store.verifiedEmail.isEmpty))
                Button("Not now") { store.reminderReview=nil }.disabled(store.busy)
            }.padding().background(RunBrand.orange.opacity(0.1),in:RoundedRectangle(cornerRadius:18))
        }
        if let review=store.review {
            PlanReviewCard(review: review, working: store.busy) {
                Task { await store.confirmPlan() }
            } keepCurrent: {
                store.review = nil
            }
        }
    }
    private var destination:String {
        if channel == "push" { return RunCopy.t("To your Apple devices") }
        if channel == "email" { return RunCopy.t("To: {0}", "\(store.verifiedEmail)") }
        return RunCopy.t("To: {0}", "\(store.whatsapp?.destination ?? "WhatsApp")")
    }
}

struct ScheduleView: View {
    @EnvironmentObject var store: CoachStore
    var body: some View {
        NavigationStack {
            List {
                Section {
                    if let plan=store.snapshot?.state.plan {
                        Text(TrainingLanguage.planName(plan.name)).font(.headline)
                        if let week=plan.weekNumber { Text(RunCopy.t("Week {0} of {1}", "\(week)", "\(plan.totalWeeks)")).foregroundStyle(.secondary) }
                    }
                    if let updated=store.snapshot?.state.updatedAt { Text(RunCopy.t("Updated {0}", "\(coachTimestamp(updated))")).font(.caption).foregroundStyle(.secondary) }
                    if let failure=store.scheduleError { Text(failure).foregroundStyle(.red) }
                    Button("Adjust my plan with coach") {
                        store.requestedCoach = UUID()
                        Task { await store.send(RunCopy.t("Help me review my upcoming training plan. Ask what I want to change before proposing an update.")) }
                    }.buttonStyle(.borderedProminent).disabled(store.busy || store.voice.active || store.snapshot?.canUseAI != true)
                }
                Section("Today and what’s next") {
                    if store.snapshot?.state.upcomingDays.isEmpty != false { Text("No upcoming workouts available.").foregroundStyle(.secondary) }
                    ForEach(store.snapshot?.state.upcomingDays ?? []) { day in
                        HStack {
                            VStack(alignment: .leading, spacing: 5) {
                                Text(runnerDay(day.date, today: store.snapshot?.state.today)).font(.callout).foregroundStyle(.secondary)
                                if RunCopy.language != "en", let title = TrainingLanguage.workout(day.title) {
                                    Text(title).font(.title3.bold())
                                } else {
                                    PlanProse(source: day.title).id(day.title).font(.title3.bold())
                                }
                                Text(workoutSummary(day,units:store.snapshot?.runner.unitPreference ?? "km")).foregroundStyle(.secondary)
                                if let detail=day.description, !detail.isEmpty {
                                    PlanProse(source: detail).id(detail).font(.callout).foregroundStyle(.secondary)
                                }
                                if let pace=day.targetPace, !pace.isEmpty { Text(RunCopy.t("Target pace: {0}", "\(pace)")).font(.caption) }
                            }
                            Spacer()
                            if day.completed { Image(systemName: "checkmark.circle.fill").foregroundStyle(.green).accessibilityLabel("Completed") }
                        }.padding(.vertical, 5)
                    }
                }
                Section("Reminders") {
                    NavigationLink { UnifiedRemindersView() } label: { Label("All reminders", systemImage: "bell") }
                }
            }.frame(maxWidth: 900).frame(maxWidth: .infinity)
                .scrollContentBackground(.hidden).background(RunBrand.canvas)
                .navigationTitle("Plan").refreshable { await store.refreshSchedule(force:true) }
                .task { await store.refreshSchedule() }
        }
    }
}

struct SettingsView: View {
    @EnvironmentObject var store: CoachStore
    @Environment(\.openURL) private var openURL
    @State private var confirmLogout = false
    @State private var accountSheet = false
    var body: some View {
        NavigationStack {
            Form {
                Section("Your account") {
                    Text(store.snapshot?.runner.name ?? RunCopy.t("Run Analytics runner")).font(.headline)
                    settingsRow(RunCopy.t("Account & connections"), symbol: "person.crop.circle") { accountSheet=true }
                    LabeledContent("Units", value: store.runFeed?.unitPreference ?? store.snapshot?.runner.unitPreference ?? "km")
                    LabeledContent("Timezone", value: store.snapshot?.runner.timezone ?? "")
                    if let url = URL(string: UIApplication.openSettingsURLString) {
                        settingsRow(RunCopy.t("App language"), symbol: "globe",
                                    status: Locale.current.localizedString(forIdentifier: RunCopy.language)) {
                            openURL(url)
                        }
                    }
                }
                Section {
                    if store.refreshingSchedule {
                        ProgressView("Refreshing running data…").accessibilityIdentifier("running-data-refreshing")
                    } else if let error = store.scheduleError {
                        Label(error,systemImage:"exclamationmark.triangle").foregroundStyle(.red)
                    } else if let date = store.refreshedAt {
                        HStack {
                            Label("Running data updated",systemImage:"checkmark.circle.fill").foregroundStyle(RunBrand.teal)
                            Spacer()
                            Text(date,style:.time).foregroundStyle(.secondary)
                        }
                    } else if let feed=store.runFeed {
                        Text(RunCopy.t("{0} runs in your account.", "\(feed.total)")).foregroundStyle(.secondary)
                    } else {
                        Text("Running data not loaded yet.").foregroundStyle(.secondary)
                    }
                    if let error=store.companionError { Text(error).font(.footnote).foregroundStyle(.red) }
                } header: {
                    Text("Running data")
                } footer: {
                    Text("Pull down to refresh your saved runs and plan. Your Garmin and Strava connections sync separately.")
                }
                if store.onboarding?.hasAccess == true || ProcessInfo.processInfo.arguments.contains("--test-adaptive-layout") {
                Section("Connections") {
                    settingsRow("WhatsApp", symbol: "message", status: store.whatsapp.map { $0.connected && $0.authorized ? RunCopy.t("Connected") : RunCopy.t("Not connected") } ?? RunCopy.t("Not loaded")) { store.settingsSheet = .whatsapp }
                    settingsRow(RunCopy.t("Email"), symbol: "envelope", status: store.verifiedEmail.isEmpty ? RunCopy.t("Not connected") : RunCopy.t("Connected")) { store.settingsSheet = .email }
                }
                Section("Coaching") {
                    settingsRow(RunCopy.t("Coaching preferences"), symbol: "slider.horizontal.3") { store.settingsSheet = .coaching }
                }
                Section("Notifications") {
                    settingsRow(RunCopy.t("Apple notifications"), symbol: "bell.badge", status: RunCopy.t(store.push.status)) { store.settingsSheet = .notifications }
                    settingsRow(RunCopy.t("All reminders"), symbol: "clock") { store.settingsSheet = .reminders }
                }
                }
                Section {
                    Button("Sign out", role: .destructive) { confirmLogout = true }
                } footer: { Text("Your RunAnalytics account works with or without connected services.") }
            }.frame(maxWidth: 760).frame(maxWidth: .infinity)
                .scrollContentBackground(.hidden).background(RunBrand.canvas)
                .navigationTitle("Settings")
                .sheet(isPresented:$accountSheet) { NativeOnboardingView(managing:true) }
                .refreshable { await store.refreshSchedule(force:true) }
                .confirmationDialog("Sign out of this device?", isPresented: $confirmLogout) {
                    Button("Sign out", role: .destructive) { Task { await store.signOut() } }.accessibilityIdentifier("confirm-sign-out")
                }
        }
    }
    private func settingsRow(_ title: String, symbol: String, status: String? = nil, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack {
                Label(title, systemImage: symbol).foregroundStyle(.primary)
                Spacer()
                if let status { Text(status).font(.caption).foregroundStyle(.secondary) }
                Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(.tertiary)
            }.frame(minHeight: 44).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityIdentifier("settings-\(title)")
    }
}

enum CoachSection: String, CaseIterable, Identifiable {
    case runs, coach, plan, progress, settings
    var id: String { rawValue }
    var title: String {
        switch self {
        case .coach: return RunCopy.t("Coach")
        case .plan: return RunCopy.t("Plan")
        case .runs: return RunCopy.t("Run")
        case .progress: return RunCopy.t("Progress")
        case .settings: return RunCopy.t("Settings")
        }
    }
    var symbol: String {
        switch self {
        case .coach: return "bubble.left.and.bubble.right"
        case .plan: return "calendar"
        case .runs: return "figure.run"
        case .progress: return "chart.bar.xaxis"
        case .settings: return "slider.horizontal.3"
        }
    }
}
