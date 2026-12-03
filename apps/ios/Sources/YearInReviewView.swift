import SwiftUI

struct NativeYearInReview: Decodable {
    struct Month: Decodable, Identifiable {
        let month: Int
        let runCount: Int
        let distanceMeters: Double
        var id: Int { month }
    }
    let year: Int
    let asOfDate: String
    let inProgress: Bool
    let unitPreference: String
    let runCount: Int
    let activeDays: Int
    let distanceMeters: Double
    let movingSeconds: Double
    let longestRunMeters: Double
    let biggestMonth: Int?
    let months: [Month]

    static var utc: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        return calendar
    }
    static func initialYear(now: Date = .now) -> Int {
        let year = utc.component(.year, from: now)
        return utc.component(.month, from: now) == 1 ? year - 1 : year
    }
}

struct YearInReviewView: View {
    @EnvironmentObject private var store: CoachStore
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var year = NativeYearInReview.initialYear()
    @State private var recap: NativeYearInReview?
    @State private var failed = false
    @State private var attempt = 0
    private var currentYear: Int { NativeYearInReview.utc.component(.year, from: .now) }
    private var account: String { store.onboarding?.appAccountToken ?? "" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Your running highlights").font(.headline)
                    Spacer(minLength: 8)
                    Picker("Year", selection: $year) {
                        Text(String(currentYear)).tag(currentYear)
                        Text(String(currentYear - 1)).tag(currentYear - 1)
                    }.pickerStyle(.menu).frame(minHeight: 44).accessibilityIdentifier("year-in-review-year")
                }
                if let recap, recap.year == year {
                    if recap.runCount > 0 {
                        highlights(recap)
                    } else {
                        ContentUnavailableView("No saved runs for \(year)", systemImage: "figure.run",
                            description: Text("Record or sync a run. Once it’s saved to your account, it will count here."))
                    }
                } else if failed {
                    ContentUnavailableView {
                        Label("Your recap couldn’t load", systemImage: "exclamationmark.circle")
                    } actions: {
                        Button("Try again") { attempt += 1 }.buttonStyle(.bordered).frame(minHeight: 44)
                    }
                } else {
                    ProgressView("Gathering your runs…").frame(maxWidth: .infinity, minHeight: 150)
                }
                Text("Only you can see this recap. It uses runs saved to your account and groups dates in UTC. Clear Garmin and Strava matches count once. Unsynced phone recordings aren’t included.")
                    .font(.footnote).foregroundStyle(.secondary)
            }.padding(20).frame(maxWidth: RunDesign.readableWidth).frame(maxWidth: .infinity)
        }
        .background(RunBrand.canvas)
        .navigationTitle("Year in Review")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: "\(account):\(year):\(attempt)") { await load() }
        .refreshable { await load() }
    }

    @ViewBuilder private func highlights(_ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Label(data.inProgress ? "The year so far" : "Your year on the run", systemImage: "flag.checkered")
                .font(.subheadline.weight(.semibold)).foregroundStyle(RunBrand.orange)
            Text(distance(data.distanceMeters, data)).font(.largeTitle.bold()).monospacedDigit()
                .accessibilityIdentifier("year-in-review-total")
            Text("Total distance").foregroundStyle(.secondary)
            Divider()
            if typeSize.isAccessibilitySize {
                VStack(alignment: .leading, spacing: 10) { totals(data) }
            } else {
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .top, spacing: 22) { totals(data) }
                    VStack(alignment: .leading, spacing: 10) { totals(data) }
                }
            }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(20)
            .background(RunBrand.surface, in: RoundedRectangle(cornerRadius: 22))

        VStack(alignment: .leading, spacing: 12) {
            Text("Distance by month").font(.title3.bold()).accessibilityAddTraits(.isHeader)
            if let month = data.biggestMonth { Text("\(monthName(month, style: .wide)) was your biggest month by distance.").font(.subheadline).foregroundStyle(.secondary) }
            let currentMonth = Int(data.asOfDate.split(separator: "-").dropFirst().first ?? "") ?? 12
            let months = data.months.filter { !data.inProgress || $0.month <= currentMonth }
            let peak = max(1, months.map(\.distanceMeters).max() ?? 0)
            ForEach(months) { month in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(monthName(month.month, style: .abbreviated))
                        Spacer()
                        Text(distance(month.distanceMeters, data)).monospacedDigit()
                    }
                    ProgressView(value: month.distanceMeters, total: peak).tint(RunBrand.orange).accessibilityHidden(true)
                }
                .font(.subheadline)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(monthName(month.month, style: .wide))
                .accessibilityValue(distance(month.distanceMeters, data))
            }
        }.padding(20).background(RunBrand.surface, in: RoundedRectangle(cornerRadius: 18))

        if data.longestRunMeters > 0 {
            VStack(alignment: .leading, spacing: 5) {
                Text("Your longest run").font(.headline).accessibilityAddTraits(.isHeader)
                Text(distance(data.longestRunMeters, data)).font(.title2.bold()).monospacedDigit()
            }.frame(maxWidth: .infinity, alignment: .leading).padding(20)
                .background(RunBrand.surface, in: RoundedRectangle(cornerRadius: 18))
        }
    }

    @ViewBuilder private func totals(_ data: NativeYearInReview) -> some View {
        RunMetricTile(title: "Runs", value: data.runCount.formatted())
        RunMetricTile(title: "Active days", value: data.activeDays.formatted())
        RunMetricTile(title: "Moving time", value: Duration.seconds(data.movingSeconds).formatted(.units(allowed: [.hours, .minutes], width: .abbreviated)))
    }

    private func distance(_ meters: Double, _ data: NativeYearInReview) -> String {
        let miles = data.unitPreference == "miles"
        return (meters / (miles ? 1609.344 : 1000)).formatted(.number.precision(.fractionLength(0...1))) + (miles ? " mi" : " km")
    }

    private func monthName(_ month: Int, style: Date.FormatStyle.Symbol.Month) -> String {
        guard let date = NativeYearInReview.utc.date(from: DateComponents(year: 2026, month: month, day: 15)) else { return String(month) }
        return date.formatted(.dateTime.month(style))
    }

    @MainActor private func load() async {
        let requested = year, owner = account
        failed = false
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--test-year-in-review") {
            let populated = requested == NativeYearInReview.initialYear()
            recap = NativeYearInReview(year: requested, asOfDate: "\(requested)-12-31", inProgress: false,
                unitPreference: "miles", runCount: populated ? 124 : 0, activeDays: 99, distanceMeters: 804_672,
                movingSeconds: 216_000, longestRunMeters: 21097, biggestMonth: 6,
                months: (1...12).map { .init(month: $0, runCount: 10, distanceMeters: Double($0 == 6 ? 120000 : 60000)) })
            return
        }
        #endif
        guard !owner.isEmpty, !store.needsSignIn else { recap = nil; failed = true; return }
        let result = try? await store.api.yearInReview(year: requested)
        guard !Task.isCancelled, account == owner, year == requested, !store.needsSignIn else { return }
        recap = result
        failed = result == nil
    }
}
