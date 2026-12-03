import Charts
import SwiftUI

struct NativeYearInReview: Decodable {
    struct Month: Decodable, Identifiable {
        let month: Int
        let runCount: Int
        let distanceMeters: Double
        var id: Int { month }
    }
    struct Story: Decodable {
        struct Weekday: Decodable { let weekday: Int; let runCount: Int }
        struct Band: Decodable { let band: String; let runCount: Int }
        struct Previous: Decodable {
            let year: Int
            let asOfDate: String
            let runCount: Int
            let activeDays: Int
            let distanceMeters: Double
            let months: [Month]
        }
        let weekdays: [Weekday]
        let activeWeeks: Int
        let longestWeekStreak: Int
        let biggestWeekMeters: Double
        let averageRunMeters: Double?
        let distanceBands: [Band]
        let paceSecondsPerKm: Double?
        let paceRunCount: Int
        let elevationGainMeters: Double?
        let elevationRunCount: Int
        let previous: Previous?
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
    let story: Story?

    var miles: Bool { unitPreference == "miles" }
    var unit: String { miles ? "mi" : "km" }
    var monthLimit: Int { inProgress ? Int(asOfDate.split(separator: "-").dropFirst().first ?? "") ?? 12 : 12 }
    var visibleMonths: [Month] { months.filter { $0.month <= monthLimit } }
    func scaledDistance(_ meters: Double) -> Double { meters / (miles ? 1609.344 : 1000) }
    func distance(_ meters: Double) -> String {
        scaledDistance(meters).formatted(.number.precision(.fractionLength(0...1))) + " " + unit
    }
    func pace(_ seconds: Double) -> String {
        let scaled = seconds * (miles ? 1.609344 : 1)
        guard scaled.isFinite, scaled >= 0, scaled < Double(Int.max) else { return "Not recorded" }
        let value = Int(scaled.rounded())
        return "\(value / 60):\(String(format: "%02d", value % 60)) /\(unit)"
    }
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

private enum ReviewChapter: Int, CaseIterable, Identifiable {
    case overview, momentum, rhythm, distance, effort, comparison
    var id: Int { rawValue }
    var label: String {
        switch self {
        case .overview: "Overview"
        case .momentum: "Momentum"
        case .rhythm: "Rhythm"
        case .distance: "Long runs"
        case .effort: "Pace & climb"
        case .comparison: "Year over year"
        }
    }
    var icon: String {
        switch self {
        case .overview: "flag.checkered"
        case .momentum: "chart.bar.xaxis"
        case .rhythm: "calendar"
        case .distance: "figure.run"
        case .effort: "mountain.2"
        case .comparison: "chart.line.uptrend.xyaxis"
        }
    }
}

struct YearInReviewView: View {
    @EnvironmentObject private var store: CoachStore
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var year = NativeYearInReview.initialYear()
    @State private var recap: NativeYearInReview?
    @State private var chapter: ReviewChapter = .overview
    @State private var failed = false
    @State private var attempt = 0
    private var currentYear: Int { NativeYearInReview.utc.component(.year, from: .now) }
    private var account: String { store.onboarding?.appAccountToken ?? "" }

    var body: some View {
        VStack(spacing: 0) {
            header
            if let recap, recap.year == year, recap.runCount > 0 {
                story(recap)
            } else if let recap, recap.year == year {
                ScrollView {
                    ContentUnavailableView("No saved runs for \(year)", systemImage: "figure.run",
                        description: Text("Record or sync a run. Once it’s saved to your account, it will count here."))
                }
            } else if failed {
                ScrollView {
                    ContentUnavailableView {
                        Label("Your recap couldn’t load", systemImage: "exclamationmark.circle")
                    } actions: {
                        Button("Try again") { attempt += 1 }.buttonStyle(.bordered).frame(minHeight: 44)
                    }
                }
            } else {
                ProgressView("Gathering your runs…").frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(RunDesign.canvas)
        .navigationTitle("Year in Review")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: "\(account):\(year):\(attempt)") { await load() }
        .onChange(of: year) { chapter = .overview }
        .onChange(of: account) { recap = nil; chapter = .overview }
    }

    private var header: some View {
        Group {
            if typeSize.isAccessibilitySize {
                VStack(alignment: .leading, spacing: 2) { tagline; yearPicker }
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                HStack { tagline; Spacer(minLength: 12); yearPicker }
            }
        }
        .padding(.horizontal, 20).padding(.top, 4)
        .frame(maxWidth: RunDesign.readableWidth)
    }

    private var tagline: some View {
        Text("Your running story").font(.subheadline.weight(.semibold)).foregroundStyle(RunDesign.mutedText)
    }

    private var yearPicker: some View {
        Picker("Year", selection: $year) {
            Text(String(currentYear)).tag(currentYear)
            Text(String(currentYear - 1)).tag(currentYear - 1)
        }.pickerStyle(.menu).frame(minHeight: 44).accessibilityIdentifier("year-in-review-year")
    }

    private func story(_ data: NativeYearInReview) -> some View {
        let chapters = data.story == nil ? [.overview, .momentum] : ReviewChapter.allCases
        return VStack(spacing: 0) {
            if reduceMotion || typeSize.isAccessibilitySize {
                page(chapter, data).id(chapter)
            } else {
                TabView(selection: $chapter) {
                    ForEach(chapters) { item in page(item, data).tag(item) }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .accessibilityIdentifier("year-in-review-pages")
            }
            navigation(chapters)
        }
    }

    private func navigation(_ chapters: [ReviewChapter]) -> some View {
        HStack(spacing: 8) {
            Button { select(chapter.rawValue - 1, from: chapters) } label: {
                Image(systemName: "chevron.left").frame(width: 44, height: 44)
            }
            .buttonStyle(.bordered).disabled(chapter == chapters.first)
            .accessibilityLabel("Previous chapter").accessibilityIdentifier("year-in-review-previous")
            Spacer(minLength: 0)
            Menu {
                ForEach(chapters) { item in
                    Button { select(item.rawValue, from: chapters) } label: {
                        if item == chapter { Label(item.label, systemImage: "checkmark") }
                        else { Text(item.label) }
                    }
                }
            } label: {
                HStack(spacing: 5) {
                    Text("\(chapter.rawValue + 1) / \(chapters.count)").monospacedDigit()
                    Image(systemName: "chevron.up.chevron.down").font(.caption)
                }.frame(minHeight: 44)
            }
            .accessibilityLabel("Chapters")
            .accessibilityValue("\(chapter.label), \(chapter.rawValue + 1) of \(chapters.count)")
            .accessibilityIdentifier("year-in-review-chapters")
            Spacer(minLength: 0)
            Button { select(chapter.rawValue + 1, from: chapters) } label: {
                Image(systemName: "chevron.right").frame(width: 44, height: 44)
            }
            .buttonStyle(.borderedProminent).disabled(chapter == chapters.last)
            .accessibilityLabel("Next chapter").accessibilityIdentifier("year-in-review-next")
        }
        .padding(.horizontal, 20).padding(.vertical, 5)
        .frame(maxWidth: RunDesign.readableWidth)
        .background(RunDesign.canvas)
    }

    private func select(_ index: Int, from chapters: [ReviewChapter]) {
        guard chapters.indices.contains(index) else { return }
        withAnimation(reduceMotion || typeSize.isAccessibilitySize ? nil : .easeInOut(duration: 0.22)) {
            chapter = chapters[index]
        }
    }

    private func page(_ item: ReviewChapter, _ data: NativeYearInReview) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                heading(item, data)
                switch item {
                case .overview: overview(data)
                case .momentum: ReviewMomentum(data: data)
                case .rhythm: if let story = data.story { rhythm(story, data) }
                case .distance: if let story = data.story { distances(story, data) }
                case .effort: if let story = data.story { effort(story, data) }
                case .comparison: if let story = data.story { comparison(story, data) }
                }
                if item == .overview {
                    Text("Only you can see this recap. It uses runs saved to your account, uses UTC dates, and counts clear Garmin and Strava matches once.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 20).padding(.top, 12).padding(.bottom, 24)
            .frame(maxWidth: RunDesign.readableWidth).frame(maxWidth: .infinity, alignment: .center)
        }
        .refreshable { await load() }
    }

    private func heading(_ item: ReviewChapter, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(item.label, systemImage: item.icon).font(.subheadline.weight(.semibold)).foregroundStyle(RunDesign.action)
            Text(item == .overview ? (data.inProgress ? "Your year so far" : "Your year on the run") : chapterTitle(item))
                .font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("year-in-review-chapter-\(item.rawValue)")
        }
    }

    private func chapterTitle(_ item: ReviewChapter) -> String {
        switch item {
        case .overview: "Your year on the run"
        case .momentum: "The miles added up"
        case .rhythm: "How you showed up"
        case .distance: "You went the distance"
        case .effort: "What the runs took"
        case .comparison: "A year apart"
        }
    }

    private func overview(_ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(data.distance(data.distanceMeters)).font(.system(.largeTitle, design: .rounded).weight(.heavy))
                .monospacedDigit().accessibilityIdentifier("year-in-review-total")
            Text("Total distance").foregroundStyle(.secondary)
            metrics([
                ("Runs", data.runCount.formatted()),
                ("Active days", data.activeDays.formatted()),
                ("Moving time", Duration.seconds(data.movingSeconds).formatted(.units(allowed: [.hours, .minutes], width: .abbreviated)))
            ])
        }.recapPanel(prominent: true)
    }

    private func rhythm(_ story: NativeYearInReview.Story, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            metrics([("Active weeks", story.activeWeeks.formatted()), ("Longest weekly streak", "\(story.longestWeekStreak) wk")])
            Text("Runs by weekday").font(.headline).accessibilityAddTraits(.isHeader)
            ReviewBars(items: story.weekdays.map { .init(label: reviewWeekday($0.weekday), value: $0.runCount) })
            Text("Weeks start Monday. Weekdays use UTC.").font(.footnote).foregroundStyle(.secondary)
        }.recapPanel()
    }

    private func distances(_ story: NativeYearInReview.Story, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            metrics([("Longest run", data.longestRunMeters > 0 ? data.distance(data.longestRunMeters) : "Not recorded"),
                     ("Average run", story.averageRunMeters.map(data.distance) ?? "Not recorded"),
                     ("Biggest week", story.biggestWeekMeters > 0 ? data.distance(story.biggestWeekMeters) : "Not recorded")])
            Text("Runs by distance").font(.headline).accessibilityAddTraits(.isHeader)
            ReviewBars(items: story.distanceBands.map { .init(label: bandLabel($0.band), value: $0.runCount) })
            Text("Only runs with recorded distance are counted here.").font(.footnote).foregroundStyle(.secondary)
        }.recapPanel()
    }

    private func effort(_ story: NativeYearInReview.Story, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Average moving pace").font(.headline)
            Text(story.paceSecondsPerKm.map(data.pace) ?? "Not recorded").font(.title.bold()).monospacedDigit()
            Text("Based on \(story.paceRunCount.formatted()) of \(data.runCount.formatted()) runs with distance and moving time.")
                .foregroundStyle(.secondary)
            Divider()
            Text("Recorded elevation gain").font(.headline)
            Text(story.elevationGainMeters.map { value in
                (value * (data.miles ? 3.28084 : 1)).formatted(.number.precision(.fractionLength(0))) + (data.miles ? " ft" : " m")
            } ?? "Not recorded").font(.title.bold()).monospacedDigit()
            Text("Elevation was available for \(story.elevationRunCount.formatted()) of \(data.runCount.formatted()) runs.")
                .foregroundStyle(.secondary)
        }.recapPanel()
    }

    @ViewBuilder private func comparison(_ story: NativeYearInReview.Story, _ data: NativeYearInReview) -> some View {
        if let previous = story.previous {
            VStack(alignment: .leading, spacing: 12) {
                Text(data.inProgress ? "Comparing the same point in each year. UTC dates." : "Comparing two complete calendar years.")
                    .font(.subheadline).foregroundStyle(.secondary)
                metrics([("\(data.year) distance", data.distance(data.distanceMeters)),
                         ("\(previous.year) distance", data.distance(previous.distanceMeters)),
                         ("Runs", "\(data.runCount.formatted()) vs \(previous.runCount.formatted())")])
                Text("Cumulative distance").font(.headline).accessibilityAddTraits(.isHeader)
                ReviewComparisonChart(data: data, previous: previous)
            }.recapPanel()
        } else {
            VStack(alignment: .leading, spacing: 9) {
                Text("No earlier runs in this period").font(.title2.bold())
                Text("There’s nothing to compare yet. The other chapters show what you logged in \(data.year).")
                    .foregroundStyle(.secondary)
            }.recapPanel()
        }
    }

    @ViewBuilder private func metrics(_ values: [(String, String)]) -> some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 8) { tiles(values) }
        } else {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 128), spacing: 10)], alignment: .leading, spacing: 10) { tiles(values) }
        }
    }
    private func tiles(_ values: [(String, String)]) -> some View {
        ForEach(values.indices, id: \.self) { index in
            RunMetricTile(title: values[index].0, value: values[index].1)
        }
    }

    @MainActor private func load() async {
        let requested = year, owner = account
        failed = false
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--test-year-in-review") {
            let populated = requested == NativeYearInReview.initialYear()
            let months = (1...12).map { NativeYearInReview.Month(month: $0, runCount: $0 == 6 ? 14 : 10, distanceMeters: $0 == 6 ? 122_672 : 62_000) }
            let previous = NativeYearInReview.Story.Previous(year: requested - 1, asOfDate: "\(requested - 1)-12-31",
                runCount: 80, activeDays: 72, distanceMeters: 600_000,
                months: (1...12).map { .init(month: $0, runCount: 6, distanceMeters: 50_000) })
            let story = NativeYearInReview.Story(weekdays: (1...7).map { .init(weekday: $0, runCount: 12 + $0) },
                activeWeeks: 38, longestWeekStreak: 11, biggestWeekMeters: 55_000, averageRunMeters: 6_489.3,
                distanceBands: [.init(band: "under5k", runCount: 40), .init(band: "fiveTo10k", runCount: 60),
                                .init(band: "tenToHalf", runCount: 20), .init(band: "halfPlus", runCount: 4)],
                paceSecondsPerKm: 340, paceRunCount: 120, elevationGainMeters: 9_450, elevationRunCount: 96, previous: previous)
            recap = NativeYearInReview(year: requested, asOfDate: "\(requested)-12-31", inProgress: false, unitPreference: "miles",
                runCount: populated ? 124 : 0, activeDays: 99, distanceMeters: 804_672, movingSeconds: 216_000,
                longestRunMeters: 21_097.5, biggestMonth: 6, months: months, story: story)
            return
        }
        #endif
        guard !owner.isEmpty, !store.needsSignIn else { recap = nil; failed = true; return }
        let result = try? await store.api.yearInReview(year: requested)
        guard !Task.isCancelled, account == owner, year == requested, !store.needsSignIn else { return }
        if result == nil && recap?.year == requested { return }
        recap = result
        failed = result == nil
    }
}

private extension View {
    func recapPanel(prominent: Bool = false) -> some View {
        self.frame(maxWidth: .infinity, alignment: .leading).padding(16)
            .background(prominent ? RunDesign.highlight : RunDesign.surface, in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))
    }
}

private func monthLabel(_ month: Int, full: Bool = false) -> String {
    let names = full ? NativeYearInReview.utc.monthSymbols : NativeYearInReview.utc.shortMonthSymbols
    return names.indices.contains(month - 1) ? names[month - 1] : String(month)
}
private func reviewWeekday(_ weekday: Int) -> String {
    guard (1...7).contains(weekday) else { return String(weekday) }
    return NativeYearInReview.utc.weekdaySymbols[weekday % 7]
}
private func bandLabel(_ band: String) -> String {
    switch band {
    case "under5k": "Under 5K"
    case "fiveTo10k": "5K to under 10K"
    case "tenToHalf": "10K to under half"
    default: "Half marathon or longer"
    }
}

private struct ReviewBars: View {
    struct Item { let label: String; let value: Int }
    let items: [Item]
    var body: some View {
        let peak = Double(max(1, items.map(\.value).max() ?? 0))
        ForEach(items.indices, id: \.self) { index in
            let item = items[index]
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline) {
                    Text(item.label)
                    Spacer(minLength: 8)
                    Text(item.value.formatted()).monospacedDigit()
                }.font(.subheadline)
                ProgressView(value: Double(item.value), total: peak).tint(RunDesign.action).accessibilityHidden(true)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(item.label).accessibilityValue("\(item.value.formatted()) runs")
        }
    }
}

private struct ReviewMomentum: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var counts = false
    let data: NativeYearInReview
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let biggest = data.biggestMonth, let month = data.months.first(where: { $0.month == biggest }) {
                Text("\(monthLabel(biggest, full: true)) led with \(data.distance(month.distanceMeters)).")
                    .font(.headline)
            }
            Picker("Chart measure", selection: $counts) { Text("Distance").tag(false); Text("Runs").tag(true) }
                .pickerStyle(.segmented).frame(minHeight: 44).accessibilityIdentifier("year-in-review-measure")
            if typeSize.isAccessibilitySize {
                monthDetails
            } else {
                Chart(data.visibleMonths) { month in
                    BarMark(x: .value("Month", Double(month.month)), y: .value(counts ? "Runs" : data.unit,
                        counts ? Double(month.runCount) : data.scaledDistance(month.distanceMeters)))
                        .foregroundStyle(RunDesign.action)
                        .accessibilityLabel(monthLabel(month.month, full: true))
                        .accessibilityValue(measure(month))
                }
                .chartXScale(domain: 0.5...Double(data.monthLimit) + 0.5)
                .chartXAxis {
                    AxisMarks(values: [1, 4, 7, 10, 12].filter { $0 <= data.monthLimit }.map { Double($0) }) { value in
                        AxisValueLabel { if let month = value.as(Double.self) { Text(monthLabel(Int(month))) } }
                    }
                }
                .frame(height: 195).accessibilityLabel(counts ? "Runs by month" : "Distance by month")
                DisclosureGroup("Monthly values") { monthDetails.padding(.top, 8) }.frame(minHeight: 44)
            }
        }.recapPanel()
    }
    private var monthDetails: some View {
        VStack(alignment: .leading, spacing: 7) {
            ForEach(data.visibleMonths) { month in
                LabeledContent(monthLabel(month.month, full: true), value: measure(month))
            }
        }.font(.subheadline)
    }
    private func measure(_ month: NativeYearInReview.Month) -> String {
        counts ? "\(month.runCount.formatted()) runs" : data.distance(month.distanceMeters)
    }
}

private struct ReviewComparisonChart: View {
    struct Point: Identifiable {
        let year: Int, month: Int
        let meters: Double
        var id: String { "\(year)-\(month)" }
    }
    @Environment(\.dynamicTypeSize) private var typeSize
    let data: NativeYearInReview
    let previous: NativeYearInReview.Story.Previous
    var body: some View {
        let current = points(data.visibleMonths, year: data.year)
        let prior = points(previous.months.filter { $0.month <= data.monthLimit }, year: previous.year)
        if !typeSize.isAccessibilitySize {
            Chart(current + prior) { p in
                LineMark(x: .value("Month", Double(p.month)), y: .value(data.unit, data.scaledDistance(p.meters)), series: .value("Year", p.year))
                    .foregroundStyle(p.year == data.year ? RunDesign.action : Color.secondary)
                    .lineStyle(StrokeStyle(lineWidth: 2, dash: p.year == data.year ? [] : [4, 4]))
                    .accessibilityLabel("\(p.year), \(monthLabel(p.month, full: true))")
                    .accessibilityValue(data.distance(p.meters))
                if current.count == 1 {
                    PointMark(x: .value("Month", Double(p.month)), y: .value(data.unit, data.scaledDistance(p.meters)))
                        .foregroundStyle(p.year == data.year ? RunDesign.action : Color.secondary).accessibilityHidden(true)
                }
            }
            .chartXScale(domain: 0.5...Double(data.monthLimit) + 0.5)
            .chartYScale(domain: 0...max(1, data.scaledDistance(max(data.distanceMeters, previous.distanceMeters))))
            .chartXAxis {
                AxisMarks(values: [1, 4, 7, 10, 12].filter { $0 <= data.monthLimit }.map { Double($0) }) { value in
                    AxisValueLabel { if let month = value.as(Double.self) { Text(monthLabel(Int(month))) } }
                }
            }
            .frame(height: 175)
            Text("\(data.year): solid line. \(previous.year): dashed line.").font(.footnote).foregroundStyle(.secondary)
        }
        DisclosureGroup("Compare monthly totals") {
            ForEach(current) { point in
                VStack(alignment: .leading, spacing: 3) {
                    Text(monthLabel(point.month, full: true)).fontWeight(.semibold)
                    Text("\(data.year): \(data.distance(point.meters))")
                    if let earlier = prior.first(where: { $0.month == point.month }) {
                        Text("\(previous.year): \(data.distance(earlier.meters))")
                    }
                }.padding(.vertical, 4)
            }
        }.frame(minHeight: 44)
    }
    private func points(_ months: [NativeYearInReview.Month], year: Int) -> [Point] {
        var meters = 0.0
        return months.map { month in
            meters += month.distanceMeters
            return Point(year: year, month: month.month, meters: meters)
        }
    }
}
