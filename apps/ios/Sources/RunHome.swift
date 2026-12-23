import SwiftUI
import MapKit
import StoreKit

struct RecapRoute: Equatable {
    let activity: Int
    let attribution: UUID?
    init(push: Int) { activity = push; attribution = nil }
    init?(_ url: URL) {
        guard url.scheme == "https", url.host == "aitracker.run", url.port == nil,
              url.user == nil, url.password == nil,
              let id = Int(url.lastPathComponent), id > 0, url.path == "/activity/\(id)",
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              items.count == 1, items.first?.name == "recap", let value = items.first?.value,
              let key = UUID(uuidString: value) else { return nil }
        activity = id
        attribution = key
    }
}

struct NativeRun: Codable, Identifiable {
    var coachingTip: String?
    let id: String
    let name: String
    let startDate: String
    let source: String
    let sources: [String]
    let distance: Double
    let movingTime: Double
    let averageHeartrate: Double?
    let stravaRecordId: Int?
    var effort: Int?
    var notes: String?
    var splits: [RunSplit]?
    var laps: [RunSplit]?
    var date: Date? {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.date(from: startDate) ?? ISO8601DateFormatter().date(from: startDate)
    }
    var sourceName: String { sources.map { $0 == "phone" ? "RunAnalytics" : $0.capitalized }.joined(separator: " + ") }
    init(recording: PhoneRecording) {
        id = "phone:" + recording.id.uuidString.lowercased(); name = recording.name
        startDate = ISO8601DateFormatter().string(from: recording.startedAt)
        source = "phone"; sources = ["phone"]; distance = recording.distance
        movingTime = Double(recording.movingTime); averageHeartrate = recording.averageHeartRate.map(Double.init); stravaRecordId = nil
        effort = recording.effort; notes = recording.notes; splits = recording.splits(unit: recording.unitMiles == true ? 1609.344 : 1000); laps = recording.laps
    }
}
struct NativeRunFeed: Codable {
    var activities: [NativeRun]
    let total: Int
    let totalPages: Int
    var page: Int
    var fetchedAt: Date? = nil
    let unitPreference: String
    var garminConnected: Bool? = nil
}
struct NativeRunOverview: Decodable {
    struct Stats: Decodable {
        let monthlyTotalDistance: String
        let monthlyTotalActivities: Int
        let monthlyTotalMinutes: Int
        let monthlyAvgPace: String
    }
    let stats: Stats
    let unitPreference: String
}
func runDuration(_ seconds: Double) -> String {
    let value = max(0, Int(seconds))
    return value >= 3600 ? String(format: "%d:%02d:%02d", value/3600, value/60%60, value%60) : String(format: "%d:%02d", value/60, value%60)
}
func runPace(distance: Double, seconds: Double, miles: Bool) -> String {
    guard distance > 0, seconds > 0 else { return "—" }
    return runDuration(seconds / distance * (miles ? 1609.344 : 1000))
}

struct RunHome: View {
    @EnvironmentObject var store: CoachStore
    @Environment(\.dynamicTypeSize) private var typeSize
    #if DEBUG
    @Environment(\.runHistoryWidthLimit) private var widthLimit
    #endif
    @ObservedObject var recorder: PhoneRunRecorder
    @Binding var historyPath: [NativeRunRoute]
    @State private var accountSheet = false
    @State private var settingsSheet = false
    @State private var finishSheet = false
    @Environment(\.requestReview) private var requestReview
    @Environment(\.scenePhase) private var scenePhase
    @State private var reviewOpportunity: String?
    @State private var discard = false
    @State private var name = RunCopy.t("Phone run")
    @State private var effort = 0
    @State private var notes = ""
    private var miles: Bool { recorder.draft?.unitMiles ?? recorder.usesMiles }
    private var watchFirst: Bool {
        store.garminConnection?.connected == true && store.onboarding?.stravaConnected == false
    }
    private var runs: [NativeRun] {
        let remote = store.runFeed?.activities ?? []
        let pending = recorder.saved.filter { recording in (!recording.synced || (recording.endedAt ?? recording.checkpoint) > (store.runFeed?.fetchedAt ?? .distantPast)) && !remote.contains(where: { $0.id == "phone:" + recording.id.uuidString.lowercased() }) }
        return (remote + pending.map(NativeRun.init(recording:))).sorted { $0.startDate > $1.startDate }
    }
    var body: some View {
        GeometryReader { geometry in
            #if DEBUG
            let width = min(geometry.size.width, widthLimit)
            #else
            let width = geometry.size.width
            #endif
            let wide = RunHistoryLayout.usesSplit(width: width, accessibilitySize: typeSize.isAccessibilitySize)
            NavigationStack(path: nativeStackPath(wide: wide)) {
                Group {
                    if recorder.draft == nil && RunHistoryLayout.showsNativeSplit(historyPath, split: wide) {
                        RunHistorySplit(width: width) {
                            nativeHistory(wide: true)
                        } detail: {
                            if let selectedRun {
                                NativeRunSummary(run: currentRun(selectedRun), miles: miles, recorder: recorder, embeddedInHistory: true)
                                    .id(selectedRun.id)
                            } else {
                                RunHistoryPlaceholder()
                            }
                        }
                        .navigationTitle("Run history").navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .topBarLeading) {
                                Button { historyPath = [] } label: {
                                    Label("Back to Run", systemImage: "chevron.backward")
                                }.accessibilityIdentifier("native-history-back")
                            }
                        }
                    } else { home(wide: wide) }
                }
                .navigationDestination(for: NativeRunRoute.self) { route in
                    switch route {
                    case .yearInReview: YearInReviewView()
                    case .history: nativeHistory(wide: false).navigationTitle("Run history")
                    case let .run(item):
                        NativeRunSummary(run: currentRun(item.run), miles: miles, recorder: recorder)
                            .id(item.run.id)
                    }
                }
            }
        }
        .task { await store.refreshRuns() }
        .task(id: reviewOpportunity) {
            guard let account = reviewOpportunity else { return }
            defer { if reviewOpportunity == account { reviewOpportunity = nil } }
            do { try await Task.sleep(for: .seconds(3)) } catch { return }
            guard !Task.isCancelled, scenePhase == .active, historyPath.isEmpty,
                  recorder.draft == nil, !finishSheet, !settingsSheet, !accountSheet,
                  !store.needsSignIn, !store.voice.active, store.onboarding?.appAccountToken == account,
                  let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String,
                  RunReviewPolicy().reserveRequest(account: account, version: version) else { return }
            requestReview()
        }
        .onChange(of: recorder.draft?.id) { _, id in
            if id != nil { historyPath = [] }
        }
        .onChange(of: historyPath) { _, path in
            if !path.isEmpty { recorder.cancelPreparation() }
        }
        .sheet(isPresented: Binding(get: { recorder.isPreparing }, set: { if !$0 { recorder.cancelPreparation() } })) {
            RunGPSPreparationView(recorder: recorder)
        }
    }

    private func nativeStackPath(wide: Bool) -> Binding<[NativeRunRoute]> {
        Binding(get: { RunHistoryLayout.nativeStackPath(historyPath, split: wide) }, set: { updated in
            if updated != RunHistoryLayout.nativeStackPath(historyPath, split: wide) {
                historyPath = updated
            }
        })
    }

    private func home(wide: Bool) -> some View {
            List {
                if recorder.draft == nil {
                    Section {
                        dashboardRefresh
                            .listRowBackground(Color.clear)
                            .listRowSeparator(.hidden)
                    }
                    if watchFirst {
                        Section {
                            GarminWatchPanel(miles: miles) { run in
                                historyPath = [.run(.init(run: run))]
                            }.id(store.onboarding?.appAccountToken)
                        }
                    }
                    if let status = store.onboarding, status.canCheckFreeAnalysis {
                        HomeAnalysis(account: status.appAccountToken).id(status.appAccountToken)
                    }
                    Section {
                        NavigationLink(value: NativeRunRoute.yearInReview) {
                            HStack(alignment: .center, spacing: RunDesign.gap) {
                                if !typeSize.isAccessibilitySize {
                                    Image(systemName: "film")
                                        .font(.title3.weight(.semibold))
                                        .foregroundStyle(RunDesign.action)
                                        .frame(width: 42, height: 42)
                                        .background(RunDesign.surface, in: RoundedRectangle(cornerRadius: RunDesign.radius))
                                        .accessibilityHidden(true)
                                }
                                VStack(alignment: .leading, spacing: 3) {
                                    Text("Year in Review").font(.headline).foregroundStyle(.primary)
                                    if !typeSize.isAccessibilitySize {
                                        Text(watchFirst ? RunCopy.t("See your private running highlights.") : RunCopy.t("See your highlights and make a free reel."))
                                            .font(.subheadline).foregroundStyle(RunDesign.mutedText)
                                    }
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .fixedSize(horizontal: false, vertical: true)
                            }
                            .frame(minHeight: RunDesign.minimumTarget)
                            .padding(.vertical, 5)
                            .accessibilityElement(children: .combine)
                        }
                        .accessibilityHint(typeSize.isAccessibilitySize ? (watchFirst ? RunCopy.t("See your private running highlights.") : RunCopy.t("See your highlights and make a free reel.")) : "")
                        .accessibilityIdentifier("home-year-in-review")
                        .listRowBackground(RunDesign.highlight)
                    }
                }
                Section {
                    VStack(alignment: .leading, spacing: RunDesign.gap) {
                        if let draft = recorder.draft {
                            recordingMetrics(draft)
                            if typeSize.isAccessibilitySize { lapButton(draft) }
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Route on this device").font(.headline).accessibilityAddTraits(.isHeader)
                                LiveRunMap(recording: draft).frame(height: 180)
                                    .clipShape(RoundedRectangle(cornerRadius: RunDesign.radius))
                                    .accessibilityIdentifier("live-run-map")
                                Text(draft.running ? recorder.gpsStatus : RunCopy.t("GPS paused")).font(.caption).foregroundStyle(.secondary)
                            }
                            if let bpm = recorder.heartRate.bpm { Label(RunCopy.t("{0} bpm", "\(bpm)"), systemImage: "heart.fill").foregroundStyle(.red) }
                            let lastMark = draft.lapMarks?.last
                            LabeledContent("Current lap pace", value: runPace(distance: draft.distance - (lastMark?.distance ?? 0), seconds: draft.seconds - (lastMark?.seconds ?? 0), miles: miles) + (miles ? RunCopy.t(" /mi") : RunCopy.t(" /km")))
                            if let pace = draft.recentPace { LabeledContent("Recent pace", value: runDuration(pace * (miles ? 1.609344 : 1)) + (miles ? RunCopy.t(" /mi") : RunCopy.t(" /km"))) }
                            if let lap = draft.laps.last { Text(RunCopy.t("Lap {0}: {1} · {2} /{3}", "\(lap.number)", "\(runDuration(lap.seconds))", "\(runPace(distance: lap.distance, seconds: lap.seconds, miles: miles))", "\(miles ? "mi" : "km")")).font(.caption) }
                        } else {
                            if !typeSize.isAccessibilitySize {
                                Text("Outdoor run").font(.caption).textCase(.uppercase).foregroundStyle(RunDesign.mutedText)
                                Text("Ready to run?").font(.title2.bold()).accessibilityAddTraits(.isHeader)
                                Text("Track distance, pace and time. Your route stays on this device.").foregroundStyle(RunDesign.mutedText)
                            }
                            Button("Start run") { recorder.startOrResume() }
                                .buttonStyle(RunActionStyle())
                                .disabled(!recorder.storageReady || !recorder.profileUnitsReady || recorder.isPreparing).accessibilityIdentifier("start-phone-run")
                            if typeSize.isAccessibilitySize {
                                Text("Track distance, pace and time. Your route stays on this device.").foregroundStyle(RunDesign.mutedText)
                            }
                            if !recorder.profileUnitsReady {
                                if store.runFeedError != nil {
                                    Text("Connect to load your profile before your first run.").font(.callout).foregroundStyle(.secondary)
                                    Button("Retry") { Task { await store.refreshRuns() } }.buttonStyle(.bordered)
                                } else { ProgressView("Loading your profile…") }
                            }
                        }
                        if let message = recorder.message { Text(message).font(.footnote).foregroundStyle(.secondary) }
                        if recorder.permissionDenied {
                            Link("Open device settings", destination: URL(string: UIApplication.openSettingsURLString)!).buttonStyle(.bordered)
                        }
                    }
                    .padding(RunDesign.insetPadding)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(recorder.draft == nil ? RunDesign.highlight : RunDesign.canvas, in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                }
                if let draft = recorder.draft {
                    RunSplitSection(title: RunCopy.t("Splits"), splits: draft.splits(unit: miles ? 1609.344 : 1000), miles: miles)
                } else {
                    if recorder.saved.contains(where: { !$0.synced }) {
                        Section {
                            Label(RunCopy.t("{0} run(s) waiting to sync", "\(recorder.saved.filter { !$0.synced }.count)"), systemImage: "icloud.and.arrow.up")
                            Button("Retry sync") { Task { await store.refreshRuns() } }.buttonStyle(.bordered).disabled(recorder.syncing)
                        }
                    }
                    if !watchFirst, store.garminConnection?.connected == true || ["reconnect_required", "permission_required", "disconnect_pending"].contains(store.garminConnection?.status ?? "") || (store.garminConnection == nil && store.runFeed?.garminConnected == true) {
                        Section { NativeGarminConnectionCard() }
                    }
                    Section("Recent runs") {
                        if !runs.isEmpty {
                            if wide {
                                Button { historyPath = [.history] } label: { Label("All runs", systemImage: "list.bullet") }
                                    .accessibilityIdentifier("open-native-run-history")
                            } else {
                                NavigationLink(value: NativeRunRoute.history) { Label("All runs", systemImage: "list.bullet") }
                                    .accessibilityIdentifier("open-native-run-history")
                            }
                        }
                        if runs.isEmpty && !watchFirst { ContentUnavailableView(RunCopy.t("Your running starts here"), systemImage: "figure.run", description: Text("Record a run or connect Garmin or Strava.")) }
                        ForEach(runs) { run in
                            nativeHistoryRow(run, wide: wide)
                        }
                        historyStatus
                    }
                    Section {
                        Button { settingsSheet = true } label: { Label("Run settings", systemImage: "gearshape") }
                            .buttonStyle(RunActionStyle(prominence: .secondary))
                            .accessibilityIdentifier("run-settings-row")
                        Button { accountSheet = true } label: { Label("Garmin & Strava connections", systemImage: "link") }
                            .buttonStyle(RunActionStyle(prominence: .secondary))
                    }.listRowBackground(RunDesign.surface)
                }
            }
            .frame(maxWidth: RunDesign.readableWidth).frame(maxWidth: .infinity)
            .scrollContentBackground(.hidden)
            .background(RunDesign.canvas.ignoresSafeArea())
            .navigationTitle("Run")
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if let draft = recorder.draft {
                    recordingActions(draft)
                }
            }
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button { settingsSheet = true } label: {
                        Image(systemName: "gearshape").frame(minWidth: RunDesign.minimumTarget, minHeight: RunDesign.minimumTarget)
                    }.accessibilityLabel("Run settings").accessibilityIdentifier("run-toolbar-settings")
                }
            }
            .refreshable {
                if recorder.draft == nil { await store.refreshRuns(manual: true) }
                else { await store.refreshRuns() }
            }
            .onChange(of: recorder.draft?.id) { _, _ in
                name = RunCopy.t("Phone run")
                effort = 0
                notes = ""
            }
            .sheet(isPresented: $accountSheet) { NativeOnboardingView(managing: true) }
            .sheet(isPresented: $settingsSheet) { RunRecordingSettings(recorder: recorder) }
            .sheet(isPresented: $finishSheet) {
                NavigationStack {
                    Form {
                        Section {
                            TextField("Run name", text: $name)
                            Picker("Effort", selection: $effort) {
                                Text("Skip effort rating").tag(0)
                                ForEach(1...10, id: \.self) { value in Text("\(value) / 10").tag(value) }
                            }
                            Text("1 = very easy · 10 = maximum effort").font(.caption)
                            TextField("How did it feel?", text: $notes, axis: .vertical).lineLimit(3...6)
                        }
                        Section {
                            Button {
                                recorder.finish(name: name, effort: effort == 0 ? nil : effort, notes: notes)
                                if recorder.draft == nil {
                                    finishSheet = false
                                    Task { await store.refreshRuns() }
                                    if let status = store.onboarding, status.sampleData != true,
                                       !ProcessInfo.processInfo.arguments.contains(where: { $0.hasPrefix("--test-") }) {
                                        RunReviewPolicy().recordSave(account: status.appAccountToken)
                                        reviewOpportunity = status.appAccountToken
                                    }
                                }
                            } label: { Label("Save run", systemImage: "checkmark").frame(maxWidth: .infinity, minHeight: 32) }.buttonStyle(.borderedProminent).controlSize(.large).disabled(recorder.draft == nil)
                            if let message = recorder.message { Text(message).font(.footnote) }
                        } footer: { Text("Saved to your account when you’re online. Your GPS route stays on this iPhone.") }
                    }.navigationTitle("Save your run")
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Keep paused") { finishSheet = false } } }
                }.presentationDetents([.large])
            }
    }

    private var dashboardRefresh: some View {
        Button {
            Task { await store.refreshRuns(manual: true) }
        } label: {
            HStack(alignment: .center, spacing: 8) {
                if store.refreshingRuns {
                    ProgressView().accessibilityHidden(true)
                } else if !typeSize.isAccessibilitySize {
                    Image(systemName: "arrow.down").accessibilityHidden(true)
                }
                VStack(alignment: .leading, spacing: 3) {
                    Text(store.refreshingRuns ? RunCopy.t("Refreshing running data…") : RunCopy.t("Pull down to refresh"))
                        .font(.footnote.weight(.medium))
                    if let time = store.runFeed?.fetchedAt {
                        Text(RunCopy.t("Updated {0}", time.formatted(.dateTime.hour().minute())))
                            .font(.caption2)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, minHeight: RunDesign.minimumTarget, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(RunDesign.mutedText)
        .disabled(store.refreshingRuns)
        .accessibilityLabel(RunCopy.t("Refresh running data"))
        .accessibilityHint(RunCopy.t("Pull down to refresh"))
        .accessibilityValue(store.refreshingRuns ? RunCopy.t("Refreshing running data…") :
            (store.runFeed?.fetchedAt.map { RunCopy.t("Updated {0}", $0.formatted(.dateTime.hour().minute())) } ?? ""))
        .accessibilityIdentifier("dashboard-refresh")
    }

    private var selectedRun: NativeRun? {
        if case let .run(item)? = historyPath.last { return item.run }
        return nil
    }

    private func currentRun(_ fallback: NativeRun) -> NativeRun {
        runs.first { $0.id == fallback.id } ?? fallback
    }

    @ViewBuilder private var historyStatus: some View {
        if let feed = store.runFeed, feed.page < feed.totalPages {
            Button("Load older runs") { Task { await store.loadMoreRuns() } }
                .buttonStyle(.bordered).disabled(store.refreshingRuns)
        }
        if let error = store.runFeedError { Text(error).font(.footnote).foregroundStyle(RunDesign.mutedText) }
    }

    private func nativeHistory(wide: Bool) -> some View {
        let loadedRuns = runs
        let displayedRuns = selectedRun.map { selected in
            loadedRuns.contains(where: { $0.id == selected.id }) ? loadedRuns : loadedRuns + [selected]
        } ?? loadedRuns
        return List {
            Section(wide ? RunCopy.t("Browse") : RunCopy.t("Recent runs")) {
                if displayedRuns.isEmpty { ContentUnavailableView(RunCopy.t("No runs yet"), systemImage: "figure.run") }
                ForEach(displayedRuns) { run in nativeHistoryRow(run, wide: wide) }
                historyStatus
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(wide ? RunDesign.inset : RunDesign.canvas)
        .refreshable { await store.refreshRuns() }
    }

    @ViewBuilder private func nativeHistoryRow(_ run: NativeRun, wide: Bool) -> some View {
        let selected = wide && selectedRun?.id == run.id
        let date = run.date?.formatted(.dateTime.month().day().hour().minute())
        let subtitle = [date, run.sourceName, runDuration(run.movingTime)].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
        let distance = String(format: "%.2f %@", run.distance / (miles ? 1609.344 : 1000), miles ? "mi" : "km")
        let label = RunHistoryRow(title: run.name, subtitle: subtitle, distance: distance, selected: selected)
        if wide {
            Button {
                let prefix: [NativeRunRoute] = historyPath.first == .history ? [.history] : []
                historyPath = prefix + [.run(.init(run: run))]
            } label: { label }
            .buttonStyle(.plain)
            .listRowBackground(selected ? RunDesign.highlight : RunDesign.surface)
            .accessibilityAddTraits(selected ? .isSelected : [])
            .accessibilityIdentifier("native-history-\(run.id)")
        } else {
            NavigationLink(value: NativeRunRoute.run(.init(run: run))) { label }
                .accessibilityIdentifier("native-history-\(run.id)")
        }
    }
    private func recordingMetrics(_ draft: PhoneRecording) -> some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: RunDesign.gap)) : AnyLayout(HStackLayout(alignment: .top, spacing: RunDesign.gap))
        return VStack(alignment: .leading, spacing: RunDesign.gap) {
            Label(draft.running ? RunCopy.t("Recording") : RunCopy.t("Paused"), systemImage: draft.running ? "record.circle" : "pause.circle")
                .font(.headline).accessibilityAddTraits(.isHeader)
            RunMetricTile(title: RunCopy.t("Active time"), value: runDuration(draft.seconds), detail: RunCopy.t("Excludes pauses"), prominent: true)
            layout {
                RunMetricTile(title: RunCopy.t("Distance"), value: String(format: "%.2f %@", draft.distance / (miles ? 1609.344 : 1000), miles ? "mi" : "km"), detail: RunCopy.t("Since start"))
                RunMetricTile(title: RunCopy.t("Average pace"), value: runPace(distance: draft.distance, seconds: draft.seconds, miles: miles), detail: miles ? RunCopy.t("min / mi") : RunCopy.t("min / km"))
            }
        }
    }

    private func lapButton(_ draft: PhoneRecording) -> some View {
        Button("Mark lap") { recorder.markLap() }
            .buttonStyle(RunActionStyle(prominence: .secondary))
            .disabled(!draft.running)
            .accessibilityIdentifier("run-mark-lap")
    }

    private func recordingActions(_ draft: PhoneRecording) -> some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                Button(draft.running ? RunCopy.t("Pause") : RunCopy.t("Resume")) {
                    draft.running ? recorder.pause() : recorder.startOrResume()
                }
                .buttonStyle(RunActionStyle()).accessibilityIdentifier("run-pause-resume")
                Button(role: .destructive) { discard = true } label: {
                    if typeSize.isAccessibilitySize {
                        Image(systemName: "trash")
                    } else {
                        Label("Discard run", systemImage: "trash")
                    }
                }
                .buttonStyle(RunActionStyle(prominence: .destructive))
                .frame(maxWidth: typeSize.isAccessibilitySize ? 92 : .infinity)
                .accessibilityLabel("Discard run")
                .accessibilityIdentifier("discard-phone-run")
                .alert("Discard this unfinished run?", isPresented: $discard) {
                    Button("Cancel", role: .cancel) { }
                    Button("Discard run", role: .destructive) { recorder.discard() }
                }
            }
            HStack(spacing: 8) {
                if !typeSize.isAccessibilitySize { lapButton(draft) }
                Button("Finish") {
                    recorder.pause()
                    finishSheet = true
                }
                .buttonStyle(RunActionStyle(prominence: .secondary)).accessibilityIdentifier("finish-phone-run")
            }
        }
        .padding(.horizontal, RunDesign.insetPadding).padding(.vertical, 8)
        .frame(maxWidth: RunDesign.readableWidth).frame(maxWidth: .infinity)
        .background(.bar)
    }
}
struct RunRecordingSettings: View {
    @ObservedObject var recorder: PhoneRunRecorder
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Distance units", value: recorder.usesMiles ? RunCopy.t("Miles") : RunCopy.t("Kilometres"))
                } footer: { Text("Uses your saved RunAnalytics profile preference.") }
                Section {
                    Toggle("Audio cues", isOn: $recorder.audioAnnouncements)
                } footer: { Text("Spoken distance and lap updates while you run.") }
                Section("Heart-rate sensor") { RunHeartRatePanel(sensor: recorder.heartRate) }
                Section {
                    Text("GPS routes stay on the recording iPhone. Run summaries sync to your account. Force-quitting stops recording.").font(.footnote).foregroundStyle(.secondary)
                    if let status = recorder.liveActivityMessage { Text(status).font(.footnote).foregroundStyle(.secondary) }
                }
            }.navigationTitle("Run settings").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
struct NativeRunSummary: View {
    @EnvironmentObject var store: CoachStore
    let run: NativeRun
    let miles: Bool
    @ObservedObject var recorder: PhoneRunRecorder
    var embeddedInHistory = false
    @State private var exportHealth = false
    private var recording: PhoneRecording? { recorder.saved.first { "phone:" + $0.id.uuidString.lowercased() == run.id } }
    private var segments: [[CLLocationCoordinate2D]] {
        guard let recording else { return [] }
        return Dictionary(grouping: recording.fixes, by: \.segment).sorted { $0.key < $1.key }.map { $0.value.map { CLLocationCoordinate2D(latitude: $0.latitude, longitude: $0.longitude) } }
    }
    @ViewBuilder var body: some View {
        if embeddedInHistory { summary }
        else { summary.navigationTitle(run.name).navigationBarTitleDisplayMode(.inline) }
    }
    private var summary: some View {
        let distance = String(format: "%.2f %@", run.distance / (miles ? 1609.344 : 1000), miles ? "mi" : "km")
        let pace = runPace(distance: run.distance, seconds: run.movingTime, miles: miles)
        return List {
            if embeddedInHistory {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        sourceAndDate
                        Text(run.name).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                            .accessibilityIdentifier("native-history-detail-title")
                    }.padding(.vertical, 8)
                }.listRowBackground(Color.clear)
                Section {
                    HStack(alignment: .top, spacing: RunDesign.gap) {
                        RunMetricTile(title: RunCopy.t("Distance"), value: distance)
                        RunMetricTile(title: RunCopy.t("Average pace"), value: pace, detail: miles ? RunCopy.t("min / mi") : RunCopy.t("min / km"))
                    }
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                }
            }
            Section {
                if !embeddedInHistory {
                    sourceAndDate
                    LabeledContent("Distance", value: distance)
                    LabeledContent("Average pace", value: pace + (miles ? RunCopy.t(" /mi") : RunCopy.t(" /km")))
                }
                LabeledContent("Running time", value: runDuration(run.movingTime))
                    .task(id: store.activeRecap) {
                        await store.recordRecap("viewed", runID: run.stravaRecordId)
                    }
                if let heart = run.averageHeartrate { LabeledContent("Average heart rate", value: RunCopy.t("{0} bpm", "\(Int(heart))")) }
            }
            if let tip = run.coachingTip, !tip.isEmpty {
                Section {
                    Text(verbatim: tip).fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("run-coaching-tip")
                } header: { Label("Coach", systemImage: "sparkles") }
            }
            if run.sources.contains("strava"),
               let recordID = run.stravaRecordId, recordID > 0,
               store.onboarding?.hasAccess == true, store.onboarding?.stravaConnected == true {
                Section {
                    NavigationLink {
                        RunDetailView(run: RunSummary(id: recordID, name: run.name,
                                                      date: String(run.startDate.prefix(10)),
                                                      km: run.distance / 1000, minutes: run.movingTime / 60))
                            .task { await store.recordRecap("advanced", runID: recordID) }
                    } label: {
                        Label("Open coach insight", systemImage: "sparkles")
                    }
                }
            }
            if run.sources.contains("strava"), let id = run.stravaRecordId, id > 0,
               let status = store.onboarding, status.canCheckFreeAnalysis {
                Section {
                    FreeAnalysisEntry(account: status.appAccountToken, requestedID: id, onOpen: {
                        Task { await store.recordRecap("advanced", runID: id) }
                    }).id(id)
                }
            }
            if let effort = recording?.effort ?? run.effort { Section("Effort") { Text("\(effort) / 10") } }
            if let notes = recording?.notes ?? run.notes, !notes.isEmpty { Section("Your notes") { Text(notes) } }
            RunSplitSection(title: RunCopy.t("Splits"), splits: recording?.splits(unit: miles ? 1609.344 : 1000) ?? run.splits ?? [], miles: miles)
            RunSplitSection(title: RunCopy.t("Manual laps"), splits: recording?.laps ?? run.laps ?? [], miles: miles)
            if let recording {
                Section {
                    Button("Save to Apple Health") { exportHealth = true }.buttonStyle(.bordered).controlSize(.large)
                    Text("Choose whether to include your GPS route. Apple Health saving is separate from account sync.").font(.caption).foregroundStyle(.secondary)
                }
            }
            if !segments.isEmpty {
                Section("Route on this device") {
                    Map { ForEach(segments.indices, id: \.self) { index in MapPolyline(coordinates: segments[index]).stroke(.orange, lineWidth: 4) } }
                        .frame(height: 240)
                }
            }

        }
        .scrollContentBackground(.hidden)
        .background(RunDesign.canvas)
        .sheet(isPresented: $exportHealth) {
            if let recording { RunHealthExportView(run: recording, exporter: recorder.healthExport) }
        }
    }
    @ViewBuilder private var sourceAndDate: some View {
        Text(run.sourceName).foregroundStyle(RunDesign.mutedText)
        if let date = run.date { Text(date, format: .dateTime.month().day().year().hour().minute()) }
    }
}
struct AllSourceProgress: View {
    @EnvironmentObject var store: CoachStore
    @Environment(\.dynamicTypeSize) private var typeSize
    var body: some View {
        List {
            Section {
                NavigationLink(value: ProgressRoute.yearInReview) {
                    VStack(alignment: .leading, spacing: 4) {
                        Label("Year in Review", systemImage: "calendar.badge.clock").font(.headline)
                        Text("Your running highlights. Free with your account.").font(.footnote).foregroundStyle(.secondary)
                    }.frame(minHeight: 44, alignment: .leading)
                }.accessibilityIdentifier("year-in-review-link")
            }
            if let overview = store.runOverview {
                let unit = overview.unitPreference == "miles" ? "mi" : "km"
                let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: RunDesign.gap)) : AnyLayout(HStackLayout(spacing: RunDesign.gap))
                Section {
                    layout {
                        RunMetricTile(title: RunCopy.t("Distance"), value: "\(overview.stats.monthlyTotalDistance) \(unit)")
                        RunMetricTile(title: RunCopy.t("Runs"), value: String(overview.stats.monthlyTotalActivities))
                    }.listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
                    LabeledContent("Running time", value: RunCopy.t("{0} min", "\(overview.stats.monthlyTotalMinutes)"))
                    LabeledContent("Average pace", value: overview.stats.monthlyAvgPace + " /\(unit)")
                } header: {
                    Text("This month")
                } footer: {
                    Text("All sources. Clear Garmin and Strava matches count once. Phone recordings stay separate.")
                }
            } else { ContentUnavailableView(RunCopy.t("Your progress"), systemImage: "chart.bar.xaxis", description: Text("Record or sync a run to start building your history.")) }
            if let error = store.runFeedError {
                Section {
                    Text(error).foregroundStyle(.secondary)
                    Button("Retry") { Task { await store.refreshRuns() } }
                }
            }
            Section("Explore") {
                if store.onboarding?.hasAccess == true && store.onboarding?.stravaConnected == true {
                    NavigationLink(RunCopy.t("Coach insights"), value: ProgressRoute.insights)
                }
                NavigationLink { NativeGarminRecoveryView() } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Label("Garmin recovery", systemImage: "heart.text.square")
                        Text("Private health summaries. Not shared with your AI coach.").font(.footnote).foregroundStyle(.secondary)
                    }.padding(.vertical, 4)
                }.accessibilityIdentifier("garmin-recovery")
            }
        }
        .frame(maxWidth: RunDesign.readableWidth).frame(maxWidth: .infinity)
        .scrollContentBackground(.hidden).background(RunDesign.canvas.ignoresSafeArea())
        .navigationTitle("Progress").task { await store.refreshRuns() }.refreshable { await store.refreshRuns() }
    }
}

struct LiveRunMap: View {
    let recording: PhoneRecording
    private var segments: [[CLLocationCoordinate2D]] {
        Dictionary(grouping: recording.fixes, by: \.segment).sorted { $0.key < $1.key }.map { $0.value.map { CLLocationCoordinate2D(latitude: $0.latitude, longitude: $0.longitude) } }
    }
    var body: some View {
        Map {
            UserAnnotation()
            ForEach(segments.indices, id: \.self) { index in MapPolyline(coordinates: segments[index]).stroke(.orange, lineWidth: 4) }
        }.mapControls { MapUserLocationButton(); MapCompass() }
        .overlay(alignment: .bottom) { if recording.fixes.isEmpty { Text("Waiting for GPS…").padding(8).background(.regularMaterial, in: Capsule()) } }
    }
}
struct RunSplitSection: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let title: String
    let splits: [RunSplit]
    let miles: Bool
    var body: some View {
        if !splits.isEmpty {
            Section(title) {
                ForEach(splits) { split in
                    let distance = String(format: "%.2f %@", split.distance / (miles ? 1609.344 : 1000), miles ? "mi" : "km")
                    let time = runDuration(split.seconds)
                    let pace = runPace(distance: split.distance, seconds: split.seconds, miles: miles) + (miles ? RunCopy.t(" /mi") : RunCopy.t(" /km"))
                    if typeSize.isAccessibilitySize {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("\(title == RunCopy.t("Manual laps") ? RunCopy.t("Lap") : RunCopy.t("Split")) \(split.number)").font(.headline)
                            Text(distance)
                            Text(RunCopy.t("Time: {0}", "\(time)"))
                            Text(RunCopy.t("Pace: {0}", "\(pace)"))
                        }.accessibilityElement(children: .combine)
                    } else {
                        HStack {
                            Text("\(split.number)")
                            Spacer()
                            Text(distance)
                            Text(time).monospacedDigit()
                            Text(pace).monospacedDigit()
                        }.font(.caption)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(RunCopy.t("{0} {1}, {2}, time {3}, pace {4}", "\(title == RunCopy.t("Manual laps") ? RunCopy.t("Lap") : RunCopy.t("Split"))", "\(split.number)", "\(distance)", "\(time)", "\(pace)"))
                    }
                }
            }
        }
    }
}
struct RunHeartRatePanel: View {
    @ObservedObject var sensor: RunHeartRate
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let bpm = sensor.bpm { Label(RunCopy.t("{0} bpm", "\(bpm)"), systemImage: "heart.fill").foregroundStyle(.red) }
            Text(sensor.status).font(.caption).foregroundStyle(.secondary)
            if sensor.hasConnection {
                Button { sensor.disconnect() } label: { Label("Disconnect sensor", systemImage: "xmark.circle").frame(maxWidth: .infinity, minHeight: 30) }.buttonStyle(.bordered).controlSize(.large)
            } else {
                Button { sensor.scanning ? sensor.stopScan() : sensor.scan() } label: {
                    Label(sensor.scanning ? RunCopy.t("Stop searching") : RunCopy.t("Connect heart-rate sensor"), systemImage: sensor.scanning ? "stop.circle" : "heart.circle").frame(maxWidth: .infinity, minHeight: 30)
                }.buttonStyle(.bordered).controlSize(.large)
            }
            ForEach(sensor.devices, id: \.identifier) { device in
                Button { sensor.connect(device) } label: { Label(device.name ?? RunCopy.t("Heart-rate sensor"), systemImage: "heart").frame(maxWidth: .infinity, minHeight: 30) }.buttonStyle(.bordered)
            }
        }
    }
}
struct RunHealthExportView: View {
    let run: PhoneRecording
    @ObservedObject var exporter: RunHealthExport
    @Environment(\.dismiss) private var dismiss
    @State private var includeRoute = false
    var body: some View {
        NavigationStack {
            Form {
                Text("Save this run’s time, distance and available sensor heart rate to Apple Health.")
                Toggle("Include GPS route in Apple Health", isOn: $includeRoute)
                Text("Your location stays on this iPhone unless you choose this export. Apple Health manages data according to your device settings.").font(.caption)
                Button("Save workout") { Task { await exporter.save(run, includeRoute: includeRoute) } }.buttonStyle(.borderedProminent).controlSize(.large).disabled(exporter.busy)
                if exporter.busy { ProgressView("Saving to Apple Health…") }
                if let status = exporter.status { Text(status) }
            }.navigationTitle("Apple Health")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() }.disabled(exporter.busy) } }
        }.presentationDetents([.medium, .large]).onAppear { exporter.status = nil }
    }
}
