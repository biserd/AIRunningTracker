import SwiftUI

/// Render from the signed-in feed only. Never feed a Garmin result to the coach.
struct GarminRunReport {
    let latest: NativeRun
    let comparison: NativeRun?
    let count: Int
    let meters: Double

    init?(_ activities: [NativeRun], now: Date = Date()) {
        let start = now.addingTimeInterval(-30 * 86400)
        let recent = activities.filter { run in
            guard run.source == "garmin", run.distance.isFinite, run.distance > 0,
                  run.movingTime.isFinite, run.movingTime > 0, let date = run.date else { return false }
            return date >= start && date <= now
        }.sorted { $0.startDate > $1.startDate }
        guard let run = recent.first(where: { $0.distance >= 1000 }) else { return nil }
        latest = run
        count = recent.count
        meters = recent.reduce(0) { $0 + $1.distance }
        comparison = recent.first { prior in
            prior.id != run.id && prior.startDate < run.startDate &&
            abs(prior.distance - run.distance) <= run.distance * 0.2
        }
    }

    func difference(miles: Bool) -> String? {
        guard let prior = comparison else { return nil }
        let unit = miles ? 1609.344 : 1000
        let delta = Int((latest.movingTime / latest.distance * unit).rounded())
                  - Int((prior.movingTime / prior.distance * unit).rounded())
        let pace = delta == 0 ? "Same pace" : "\(abs(delta)) sec/\(miles ? "mi" : "km") \(delta < 0 ? "faster" : "slower")"
        return pace + " than your previous similar-distance run. Terrain and effort may differ."
    }
}

struct GarminWatchPanel: View {
    @EnvironmentObject private var store: CoachStore
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var showOffer = false
    @State private var exampleDistance = 5
    @State private var manage = false
    let miles: Bool
    let open: (NativeRun) -> Void

    private var unit: String { miles ? "mi" : "km" }
    private func distance(_ value: Double) -> String {
        String(format: "%.2f %@", value / (miles ? 1609.344 : 1000), unit)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: RunDesign.gap) {
            HStack {
                Label("Garmin connected", systemImage: "checkmark.circle.fill")
                    .font(.headline).accessibilityAddTraits(.isHeader)
                Spacer()
                Button { manage = true } label: {
                    Image(systemName: "gearshape").frame(minWidth: 44, minHeight: 44)
                }.buttonStyle(.bordered).accessibilityLabel("Manage Garmin connection")
            }
            if store.garminStatusError != nil || store.runFeedError != nil {
                Text("Can’t check your latest Garmin run. Pull down to refresh.")
                Button("Retry") { Task { await store.refreshRuns() } }.buttonStyle(.bordered)
            } else if let feed = store.runFeed, feed.garminConnected != false,
                      let report = GarminRunReport(feed.activities) {
                result(report)
            } else if store.refreshingRuns {
                ProgressView("Checking for your Garmin run…")
            } else {
                waiting
            }
            NavigationLink { NativeGarminRecoveryView() } label: {
                Label("Sleep, HRV & recovery", systemImage: "heart.text.square")
                    .frame(maxWidth: .infinity, minHeight: RunDesign.minimumTarget)
            }.buttonStyle(.bordered).accessibilityIdentifier("garmin-recovery")
        }
        .padding(.vertical, 6)
        .sheet(isPresented: $manage) { NativeOnboardingView(managing: true) }
        .sheet(isPresented: $showOffer) {
            if let subscriptions = store.subscriptions {
                NativePaywallSheet(subscriptions: subscriptions, entry: .plan)
            }
        }
    }

    private var waiting: some View {
        VStack(alignment: .leading, spacing: RunDesign.gap) {
            if store.garminConnection?.activityCount == 0 {
                Text("Waiting for your first direct Garmin run. Record on your watch and sync Garmin Connect. Earlier runs aren’t imported.")
            } else {
                Text("Your runs are below. A new Garmin run of at least 1 km in the last 30 days unlocks a free summary.")
            }
            DisclosureGroup("Explore a sample run") {
                VStack(alignment: .leading, spacing: 8) {
                    Picker("Example distance", selection: $exampleDistance) {
                        Text("5 km").tag(5)
                        Text("10 km").tag(10)
                    }.pickerStyle(.segmented)
                    Text(exampleDistance == 5 ? "Sample · 27:30 · 5:30/km" : "Sample · 58:00 · 5:48/km")
                        .font(.headline)
                    Text(exampleDistance == 5 ? "6 sec/km faster than the previous example 5K." : "12 sec/km slower than the previous example 10K.")
                    Text("Example only. Not your data.").font(.footnote)
                }.padding(.vertical, 8)
            }.frame(minHeight: RunDesign.minimumTarget)
            Link("Predict my race time", destination: URL(string: "https://aitracker.run/tools/race-predictor")!)
                .frame(minHeight: RunDesign.minimumTarget).buttonStyle(.borderless)
        }
    }

    @ViewBuilder private func result(_ report: GarminRunReport) -> some View {
        let run = report.latest
        Text(run.name).font(.title3.bold()).accessibilityIdentifier("garmin-report-title")
        if let date = run.date { Text(date, style: .date).font(.subheadline).foregroundStyle(.secondary) }
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(alignment: .top))
        layout {
            RunMetricTile(title: "Distance", value: distance(run.distance))
            RunMetricTile(title: "Pace", value: runPace(distance: run.distance, seconds: run.movingTime, miles: miles), detail: "min / \(unit)")
        }
        if let change = report.difference(miles: miles) {
            Text(change).font(.headline)
        } else {
            Text("Your benchmark for runs within 20% of this distance.")
        }
        Text("Last 30 days in this feed: \(distance(report.meters)) across \(report.count) Garmin \(report.count == 1 ? "run" : "runs").")
            .font(.subheadline).foregroundStyle(RunDesign.mutedText)
        Button("Open this run") { open(run) }.buttonStyle(RunActionStyle())
            .accessibilityIdentifier("garmin-open-run")
        if let status = store.onboarding, !status.hasAccess, status.purchasesAvailable, store.subscriptions != nil {
            Button("Explore Premium race plans") { showOffer = true }
                .buttonStyle(RunActionStyle(prominence: .secondary))
            Text("Plans use the goals you enter. The AI coach doesn’t use Garmin data.")
                .font(.footnote).foregroundStyle(RunDesign.mutedText)
        }
    }
}
