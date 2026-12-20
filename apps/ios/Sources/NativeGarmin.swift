import SwiftUI

struct NativeGarminRecovery: Decodable {
    struct Status: Decodable {
        let connected, enabled: Bool
        let lastSyncAt: String?
        let summaryCount: Int
    }
    struct Metric: Decodable {
        let value: Double?
        let date: String?
        let baseline: Double?
        let baselineDays: Int
        let stale, tentative: Bool
    }
    let status: Status
    let today: String
    let metrics: [String: Metric]

    enum Kind: String, CaseIterable {
        case sleep, sleepScore, restingHeartRate, hrv, stress, bodyBattery
        var title: String {
            switch self {
            case .sleep: return RunCopy.t("Sleep duration")
            case .sleepScore: return RunCopy.t("Garmin sleep score")
            case .restingHeartRate: return RunCopy.t("Resting heart rate")
            case .hrv: return RunCopy.t("Overnight HRV")
            case .stress: return RunCopy.t("Average stress")
            case .bodyBattery: return RunCopy.t("Body Battery")
            }
        }
        func formatted(_ value: Double?) -> String {
            guard let value, value.isFinite, value >= 0 else { return RunCopy.t("Not received") }
            if self == .sleep { let minutes = Int(value / 60); return RunCopy.t("{0}h {1}m", "\(minutes / 60)", "\(minutes % 60)") }
            let unit = self == .hrv ? RunCopy.t(" ms") : self == .restingHeartRate ? RunCopy.t(" bpm") : " / 100"
            return String(format: value.rounded() == value ? "%.0f" : "%.1f", value) + unit
        }
    }
    #if DEBUG
    static let preview = NativeGarminRecovery(status: Status(connected: true, enabled: true, lastSyncAt: "2026-11-08T20:22:00Z", summaryCount: 20), today: "2026-11-08", metrics: [
        "sleep": Metric(value: 28800, date: "2026-11-08", baseline: 27000, baselineDays: 12, stale: false, tentative: false),
        "hrv": Metric(value: 42, date: "2026-11-08", baseline: 40, baselineDays: 12, stale: false, tentative: false),
        "restingHeartRate": Metric(value: 55, date: "2026-11-06", baseline: nil, baselineDays: 2, stale: true, tentative: false)
    ])
    #endif
}

struct NativeGarminConnectionCard: View {
    @EnvironmentObject private var store: CoachStore
    @State private var manage = false
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label(store.garminConnection?.connected == false ? RunCopy.t("Garmin sync needs attention") : RunCopy.t("Garmin connected"), systemImage: store.garminConnection?.connected == false ? "exclamationmark.circle" : "checkmark.circle.fill").font(.headline)
                Spacer()
                Button { manage = true } label: { Image(systemName: "gearshape").frame(minWidth: 44, minHeight: 44) }.buttonStyle(.bordered).accessibilityLabel("Manage Garmin connection")
            }
            if store.garminConnection?.connected == false {
                Text("Review your Garmin connection to resume direct activity sync.")
            } else if store.garminConnection?.activityCount == 0 {
                Text("Waiting for your first direct Garmin run. Record a run, then sync Garmin Connect.")
                Text("Earlier runs imported through Strava remain labeled Strava.").font(.caption).foregroundStyle(.secondary)
            } else if let count = store.garminConnection?.activityCount {
                Text(RunCopy.t("{0} direct Garmin {1} received.", "\(count)", "\(count == 1 ? RunCopy.t("run") : RunCopy.t("runs"))")).font(.callout)
            } else { Text("Your Garmin runs appear in Recent runs when received.").font(.callout) }
            if let date = store.garminConnection?.lastSyncAt { Text(RunCopy.t("Last activity received: {0}", "\(coachTimestamp(date))")).font(.caption).foregroundStyle(.secondary) }
            NavigationLink { NativeGarminRecoveryView() } label: {
                Label("Sleep, HRV & recovery", systemImage: "heart.text.square").frame(maxWidth: .infinity, minHeight: 30)
            }.buttonStyle(.bordered).accessibilityIdentifier("garmin-recovery")
            if let error = store.garminStatusError { Text(error).font(.caption).foregroundStyle(.secondary) }
        }.padding(.vertical, 8)
            .sheet(isPresented: $manage) { NativeOnboardingView(managing: true) }
    }
}

struct NativeGarminRecoveryView: View {
    @EnvironmentObject private var store: CoachStore
    @State private var recovery: NativeGarminRecovery?
    @State private var loading = false
    @State private var failure: String?
    @State private var requestID = UUID()
    @State private var manage = false
    var body: some View {
        List {
            Section {
                Label("Garmin Connect", systemImage: "applewatch").font(.headline)
                Text("The same private sleep and health readings as your web recovery dashboard.").font(.callout).foregroundStyle(.secondary)
                if let date = recovery?.status.lastSyncAt { Text(RunCopy.t("Last summary received: {0}", "\(coachTimestamp(date))")).font(.caption).foregroundStyle(.secondary) }
            }
            if loading && recovery == nil { ProgressView("Loading Garmin recovery") }
            if let failure {
                Section {
                    Text(failure).foregroundStyle(.secondary)
                    Button("Retry") { Task { await load() } }.buttonStyle(.bordered)
                }
            }
            if let recovery {
                if !recovery.status.connected {
                    Section {
                        Text("Connect Garmin to see your sleep, HRV and health readings.")
                        Button("Connect Garmin") { manage = true }.buttonStyle(.borderedProminent)
                    }
                } else if !recovery.status.enabled {
                    Section {
                        Text("Health and sleep sharing is not enabled for this account.")
                        Link("Review health sharing on the web", destination: URL(string: "https://aitracker.run/recovery")!).buttonStyle(.bordered)
                    }
                } else {
                    ForEach(NativeGarminRecovery.Kind.allCases, id: \.rawValue) { kind in
                        metric(kind, recovery: recovery)
                    }
                }
            }
            Section {
                Link("Open full web recovery dashboard", destination: URL(string: "https://aitracker.run/recovery")!).buttonStyle(.bordered)
                Text("Garmin readings stay outside AI coaching and messaging. Missing readings are not estimated or turned into a readiness score.").font(.footnote).foregroundStyle(.secondary)
            }
        }.navigationTitle("Garmin recovery").navigationBarTitleDisplayMode(.inline)
            .task(id: store.onboarding?.appAccountToken) { recovery = nil; await load() }
            .refreshable { await load() }
            .sheet(isPresented: $manage, onDismiss: { Task { await load() } }) { NativeOnboardingView(managing: true) }
    }
    private func metric(_ kind: NativeGarminRecovery.Kind, recovery: NativeGarminRecovery) -> some View {
        let reading = recovery.metrics[kind.rawValue]
        return Section(kind.title) {
            VStack(alignment: .leading, spacing: 8) {
                Text(kind.formatted(reading?.value)).font(.title2.bold().monospacedDigit())
                if let date = reading?.date {
                    Text("\(runnerDay(date)) - \(reading?.stale == true ? "Older reading" : "Latest available")").font(.caption).foregroundStyle(.secondary)
                } else { Text("Not received from Garmin yet.").font(.caption).foregroundStyle(.secondary) }
                if reading?.tentative == true { Text("Tentative sleep; Garmin may update it.").font(.caption) }
                if reading?.value != nil {
                    if let baseline = reading?.baseline { Text(RunCopy.t("Prior 14-day median: {0}", "\(kind.formatted(baseline))")).font(.caption).foregroundStyle(.secondary) }
                    else { Text(RunCopy.t("Building your baseline: {0}/7 prior days", "\(reading?.baselineDays ?? 0)")).font(.caption).foregroundStyle(.secondary) }
                }
            }.padding(.vertical, 4)
        }
    }
    @MainActor private func load() async {
        let request = UUID(); requestID = request
        guard !store.needsSignIn, let account = store.onboarding?.appAccountToken else { recovery = nil; failure = nil; loading = false; return }
        loading = true; failure = nil
        defer { if requestID == request { loading = false } }
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--test-garmin-display") { recovery = .preview; return }
        #endif
        do {
            let next = try await store.api.garminRecovery()
            guard requestID == request, !Task.isCancelled, !store.needsSignIn, store.onboarding?.appAccountToken == account else { return }
            recovery = next
        } catch {
            guard requestID == request, !Task.isCancelled, !store.needsSignIn, store.onboarding?.appAccountToken == account else { return }
            failure = RunCopy.t("Garmin recovery could not load. Your existing data is still on the web dashboard.")
        }
    }
}
