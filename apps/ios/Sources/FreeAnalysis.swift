import SwiftUI

// The web and native clients share a single, server-selected activity. Never
// infer access from the most recent row, local history, or an unlocked summary.
struct FreeAnalysisEnvelope: Decodable {
    let status: String
    let preview: FreeAnalysis?
    var selected: FreeAnalysis? {
        guard status == "ready", let preview, preview.id > 0,
              preview.activityId == nil || preview.activityId == preview.id,
              !preview.nextAction.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        return preview
    }
}

struct FreeAnalysis: Decodable {
    struct Source: Decodable {
        let activityId: Int
        let name: String?
        let startDate: String?
    }
    let activityId: Int?
    let sourceData: Source
    let findings: [String]
    let nextAction: String
    var id: Int { sourceData.activityId }

    func allows(_ response: RunDetailResponse) -> Bool {
        response.freeRunAnalysis == true && response.locked == false &&
        response.activity.id == id && response.activity.locked == false &&
        response.activity.deepDiveLocked == false
    }
}

extension NativeOnboarding {
    var canCheckFreeAnalysis: Bool { stravaConnected && !hasAccess && sampleData != true }
}

struct FreeAnalysisEntry: View {
    let account: String
    var requestedID: Int? = nil
    var onOpen: (() -> Void)? = nil
    var inlineDetail = false
    @State private var presented = false
    @State private var completedBy: String?

    var body: some View {
        Button { onOpen?(); presented = true } label: {
            HStack(spacing: RunDesign.gap) {
                Image(systemName: "sparkles").foregroundStyle(RunDesign.action).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(inlineDetail ? RunCopy.t("See full breakdown") : (requestedID == nil ? RunCopy.t("See my free run analysis") : RunCopy.t("Analyze this run")))
                        .font(.headline).foregroundStyle(.primary)
                    if requestedID == nil && !inlineDetail {
                        Text("One eligible Strava run. No trial needed.")
                            .font(.subheadline).foregroundStyle(RunDesign.mutedText)
                    }
                }.fixedSize(horizontal: false, vertical: true)
                Spacer()
                Image(systemName: "chevron.forward").foregroundStyle(.secondary).accessibilityHidden(true)
            }.frame(minHeight: RunDesign.minimumTarget)
        }
        .accessibilityIdentifier("open-free-analysis")
        .sheet(isPresented: $presented) {
            FreeAnalysisScreen(account: account, requestedID: requestedID, completedBy: $completedBy)
        }
        .modifier(MilestoneReview(completedBy: $completedBy, presented: presented))
    }
}

struct HomeAnalysis: View {
    @EnvironmentObject private var store: CoachStore
    let account: String
    @State private var preview: FreeAnalysis?
    @State private var message: String?
    @State private var retry = 0

    var body: some View {
        Section {
            if let preview {
                VStack(alignment: .leading, spacing: RunDesign.gap) {
                    Label("Your free run analysis", systemImage: "sparkles")
                        .font(.headline).foregroundStyle(RunDesign.action).accessibilityAddTraits(.isHeader)
                    Text(preview.sourceData.name ?? RunCopy.t("Strava run")).font(.title3.bold())
                    if let finding = preview.findings.first(where: { !$0.isEmpty }) {
                        Text(finding).fixedSize(horizontal: false, vertical: true)
                    }
                    Text("Your next run").font(.headline)
                    Text(preview.nextAction).fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("home-next-step")
                        .conversionVisible("result", source: "strava")
                }.padding(.vertical, 6)
                FreeAnalysisEntry(account: account, inlineDetail: true)
            } else if let message {
                Text(message)
                Button("Check again") { retry += 1 }.frame(minHeight: RunDesign.minimumTarget)
            } else {
                ProgressView("Checking your free run analysis…")
            }
        }
        .listRowBackground(RunDesign.recovery)
        .task(id: retry) { await load() }
        if preview != nil {
            Section { HomeSubscriptionOffer(source: "strava") }
        }
    }

    @MainActor private func load() async {
        guard preview == nil else { return }
        message = nil
        do {
            for pass in 0...3 {
                try Task.checkCancellation()
                let envelope: FreeAnalysisEnvelope
                #if DEBUG
                if ProcessInfo.processInfo.arguments.contains("--test-free-analysis") {
                    envelope = try FreeAnalysisFixture.preview()
                } else { envelope = try await store.api.freeAnalysis() }
                #else
                envelope = try await store.api.freeAnalysis()
                #endif
                guard !Task.isCancelled, store.onboarding?.appAccountToken == account,
                      store.onboarding?.canCheckFreeAnalysis == true, !store.needsSignIn else { return }
                if let selected = envelope.selected {
                    preview = selected
                    return
                }
                if envelope.status != "preparing" {
                    message = RunCopy.t("No eligible Strava run yet. Sync a run to see your free analysis.")
                    return
                }
                if pass < 3 { try await Task.sleep(for: .seconds(4)) }
            }
            message = RunCopy.t("Your Strava runs are still syncing.")
        } catch {
            if !Task.isCancelled { message = RunCopy.t("Can’t load your analysis right now. Check your connection.") }
        }
    }
}

private struct FreeAnalysisScreen: View {
    @EnvironmentObject private var store: CoachStore
    @Environment(\.dismiss) private var dismiss
    let account: String
    let requestedID: Int?
    @Binding var completedBy: String?
    @State private var attempt = 0
    @State private var useAssigned = false
    @State private var offer = false
    @State private var state: Phase = .loading
    @State private var saved: RunRecapResponse.Recap?

    enum Phase {
        case loading, unavailable(String), different(FreeAnalysis), ready(FreeAnalysis, RunDetail)
    }

    private var current: Bool {
        store.onboarding?.appAccountToken == account && store.onboarding?.canCheckFreeAnalysis == true && !store.needsSignIn
    }

    var body: some View {
        NavigationStack {
            List {
                if current {
                    switch state {
                    case .loading: ProgressView("Checking your run…")
                    case .unavailable(let message):
                        Text(message)
                        Button("Try again") { attempt += 1 }
                    case .different(let preview):
                        Text(RunCopy.t("Your free analysis is for {0}. You can revisit it any time while connected.", "\(preview.sourceData.name ?? "another Strava run")"))
                        Button("Open my free analysis") { useAssigned = true; attempt += 1 }
                            .buttonStyle(RunActionStyle())
                        if store.subscriptions != nil && store.onboarding?.purchasesAvailable == true {
                            Button("See Premium plans for more runs") { offer = true }
                        }
                    case let .ready(preview, detail):
                        report(preview, detail)
                    }
                } else {
                    Text("Your access changed. Close this view and refresh your runs.")
                }
            }
            .scrollContentBackground(.hidden).background(RunDesign.canvas)
            .navigationTitle("Run analysis").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") {
                if case .ready = state { completedBy = account }
                dismiss()
            } } }
            .modifier(NativeVisualTestSettings())
            .task(id: attempt) { await load() }
            .sheet(isPresented: $offer) {
                if let subscriptions = store.subscriptions {
                    NativePaywallSheet(subscriptions: subscriptions, entry: .coach)
                }
            }
        }
    }

    @ViewBuilder private func report(_ preview: FreeAnalysis, _ detail: RunDetail) -> some View {
        Section {
            VStack(alignment: .leading, spacing: RunDesign.gap) {
                Label("Free analysis", systemImage: "sparkles")
                    .font(.subheadline.bold()).foregroundStyle(RunDesign.action)
                Text(preview.sourceData.name ?? RunCopy.t("Strava run")).font(.title2.bold())
                if let date = preview.sourceData.startDate {
                    Text(RunCopy.t("Strava · {0}", "\(String(date.prefix(10)))")).font(.subheadline).foregroundStyle(.secondary)
                }
                ForEach(Array(preview.findings.prefix(3).enumerated()), id: \.offset) { _, finding in
                    Text(finding).fixedSize(horizontal: false, vertical: true)
                }
            }.padding(.vertical, 6)
        }.listRowBackground(RunDesign.highlight)
        Section("Your next run") {
            Text(saved?.nextStep ?? preview.nextAction)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityIdentifier("analysis-next-step")
        }.listRowBackground(RunDesign.recovery)
        Section("Run breakdown") {
            if let distance = detail.formattedDistance { LabeledContent("Distance", value: [distance, detail.distanceUnit].compactMap { $0 }.joined(separator: " ")) }
            if let duration = detail.formattedDuration { LabeledContent("Moving time", value: duration) }
            if let pace = detail.formattedPace { LabeledContent("Average pace", value: pace + " " + (detail.paceUnit ?? "")) }
            if let hr = detail.averageHeartrate { LabeledContent("Average heart rate", value: RunCopy.t("{0} bpm", "\(Int(hr.rounded()))")) }
        }
        if let saved {
            Section("Coach insights") {
                Text(saved.coachingCue)
                ForEach(Array(saved.recapBullets.enumerated()), id: \.offset) { _, bullet in Text(bullet) }
                Text(saved.nextStepRationale)
            }
        }
        if !detail.laps.isEmpty {
            Section("Recorded laps") {
                ForEach(Array(detail.laps.enumerated()), id: \.offset) { index, lap in
                    if let meters = lap.distance, let seconds = lap.moving_time, meters > 0, seconds > 0 {
                        LabeledContent(RunCopy.t("Lap {0}", "\(index + 1)"), value: runPace(minutes: seconds / 60, km: meters / 1000, miles: detail.distanceUnit == "mi"))
                    }
                }
            }
        }
    }

    @MainActor private func load() async {
        guard current else { return }
        state = .loading
        saved = nil
        do {
            let response: FreeAnalysisEnvelope
            #if DEBUG
            let fixture = ProcessInfo.processInfo.arguments.contains("--test-free-analysis")
            if fixture { response = try FreeAnalysisFixture.preview() }
            else { response = try await store.api.freeAnalysis() }
            #else
            response = try await store.api.freeAnalysis()
            #endif
            guard !Task.isCancelled, current else { return }
            guard let preview = response.selected else {
                state = .unavailable(response.status == "preparing" ?
                    RunCopy.t("Your runs are still importing. Check back when sync finishes.") :
                    RunCopy.t("No eligible Strava run yet. Check your Strava connection and recent running activities."))
                return
            }
            let result: RunDetailResponse
            #if DEBUG
            if fixture { result = try FreeAnalysisFixture.detail() }
            else { result = try await store.api.runDetail(preview.id) }
            #else
            result = try await store.api.runDetail(preview.id)
            #endif
            guard !Task.isCancelled, current else { return }
            guard preview.allows(result) else {
                state = .unavailable(RunCopy.t("This analysis isn’t available for your current account. Refresh your runs and try again."))
                return
            }
            if let requestedID, requestedID != preview.id, !useAssigned {
                state = .different(preview)
                return
            }
            state = .ready(preview, result.activity)
            #if DEBUG
            if fixture { return }
            #endif
            // Ask for enrichment only after the server has confirmed the selected
            // run. The original personalized guidance stays usable during sync.
            let existing = try? await store.api.runRecap(preview.id)
            guard !Task.isCancelled, current else { return }
            saved = existing?.recap
            guard saved == nil || !result.activity.lapsFetched else { return }
            guard (try? await store.api.prepareRun(preview.id)) != nil else { return }
            var detail = result.activity
            for _ in 0..<6 {
                try await Task.sleep(nanoseconds: 4_000_000_000)
                guard current else { return }
                if saved == nil, let recap = try? await store.api.runRecap(preview.id).recap {
                    guard current, !Task.isCancelled else { return }
                    saved = recap
                }
                if !detail.lapsFetched, let status = try? await store.api.runPreparationStatus(preview.id), let laps = status.lapsData {
                    guard current, !Task.isCancelled else { return }
                    detail.lapsData = laps
                    state = .ready(preview, detail)
                }
                if saved != nil && detail.lapsFetched { break }
            }
        } catch {
            guard !Task.isCancelled, current else { return }
            state = .unavailable(RunCopy.t("Couldn’t load your analysis. Check your connection and try again."))
        }
    }
}

#if DEBUG
enum FreeAnalysisFixture {
    static func preview() throws -> FreeAnalysisEnvelope {
        try JSONDecoder().decode(FreeAnalysisEnvelope.self, from: Data(#"{"status":"ready","preview":{"activityId":42,"sourceData":{"activityId":42,"name":"Saturday long run","startDate":"2026-11-21T12:00:00Z"},"findings":["You ran 12 seconds per mile faster than on similar runs, at the same average heart rate."],"nextAction":"Start your next long run at a conversational effort. Check how the last two miles feel before increasing your pace."}}"#.utf8))
    }
    static func detail() throws -> RunDetailResponse {
        try JSONDecoder().decode(RunDetailResponse.self, from: Data(#"{"activity":{"id":42,"formattedDistance":"8.60","distanceUnit":"mi","formattedDuration":"80:00","formattedPace":"9:18","paceUnit":"/mi","averageHeartrate":146,"locked":false,"deepDiveLocked":false},"locked":false,"freeRunAnalysis":true}"#.utf8))
    }
}
#endif
