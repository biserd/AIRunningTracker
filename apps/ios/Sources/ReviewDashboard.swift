import SwiftUI

struct ReviewMoment: Decodable {
    let value: Double
    let date: String
}

struct ReviewStreak: Decodable {
    let length: Int
    let startDate: String
    let endDate: String
}

struct ReviewShareableWeeks: Decodable {
    let longest: ReviewStreak
}

struct ReviewActivitySummary: Decodable {
    struct Day: Decodable, Identifiable {
        let date: String
        let runCount: Int
        var id: String { date }
    }
    struct Standouts: Decodable {
        let longestRun, fastest5k, fastest10k, biggestClimb, highestPoint, mostCalories, earliestLocalStart: ReviewMoment?
    }
    let days: [Day]
    let longestDaily, longestWeekly: ReviewStreak?
    let completedWeeks, activeCompletedWeeks: Int
    let standouts: Standouts?
}

enum ReviewDates {
    static func parse(_ value: String) -> Date? {
        let parts = value.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        let calendar = NativeYearInReview.utc
        guard let date = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])),
              calendar.component(.month, from: date) == parts[1],
              calendar.component(.day, from: date) == parts[2] else { return nil }
        return date
    }
    static func label(_ value: String) -> String {
        guard let date = parse(value) else { return "" }
        let calendar = NativeYearInReview.utc
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.setLocalizedDateFormatFromTemplate("MMMd")
        return formatter.string(from: date)
    }
    static func duration(_ value: Double) -> String {
        guard value.isFinite, value >= 0, value < Double(Int.max) else { return "Not recorded" }
        let minutes = Int(value) / 60
        if minutes < 60 { return "\(minutes) min" }
        return "\(minutes / 60) h \(minutes % 60) min"
    }
    static func effort(_ value: Double) -> String {
        guard value.isFinite, value > 0, value < Double(Int.max) else { return "Not recorded" }
        let seconds = Int(value.rounded())
        return "\(seconds / 60):\(String(format: "%02d", seconds % 60))"
    }
    static func localTime(_ value: Double) -> String {
        guard value.isFinite, (0..<1440).contains(value) else { return "Not recorded" }
        let date = Date(timeIntervalSince1970: value * 60)
        let formatter = DateFormatter()
        formatter.timeZone = NativeYearInReview.utc.timeZone
        formatter.timeStyle = .short
        return formatter.string(from: date)
    }
}

struct ReviewCalendarGrid {
    struct Cell {
        let column, row, runs: Int
    }
    let weeks: Int
    let cells: [Cell]

    init(recap: NativeYearInReview, days: [ReviewActivitySummary.Day]) {
        let calendar = NativeYearInReview.utc
        let start = calendar.date(from: DateComponents(year: recap.year, month: 1, day: 1)) ?? .distantPast
        let end = calendar.date(from: DateComponents(year: recap.year, month: 12, day: 31)) ?? start
        let cut = min(end, ReviewDates.parse(recap.asOfDate) ?? end)
        let firstWeekday = (calendar.component(.weekday, from: start) + 5) % 7 // Monday is row zero.
        let dayCount = min(366, max(1, (calendar.dateComponents([.day], from: start, to: end).day ?? 0) + 1))
        let cutoffIndex = calendar.dateComponents([.day], from: start, to: cut).day ?? -1
        var counts: [Int: Int] = [:]
        for day in days {
            guard let date = ReviewDates.parse(day.date),
                  let offset = calendar.dateComponents([.day], from: start, to: date).day,
                  offset >= 0, offset <= cutoffIndex else { continue }
            counts[offset] = max(counts[offset] ?? 0, day.runCount)
        }
        weeks = (firstWeekday + dayCount + 6) / 7
        cells = (0..<dayCount).map { index in
            let slot = firstWeekday + index
            return .init(column: slot / 7, row: slot % 7, runs: index <= cutoffIndex ? counts[index] ?? 0 : -1)
        }
    }
}

struct ReviewDashboard: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.colorScheme) private var scheme
    let recap: NativeYearInReview
    let makeReel, makePoster, openStory: () -> Void

    var body: some View {
        GeometryReader { available in
            let wide = available.size.width >= 690 && !typeSize.isAccessibilitySize
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    if typeSize.isAccessibilitySize { totals }
                    sharePanel(wide: wide)
                    if !typeSize.isAccessibilitySize { totals }
                    standoutGroup(wide: wide)
                    VStack(alignment: .leading, spacing: 9) {
                        heading("Month by month")
                        ReviewMomentum(data: recap)
                    }
                    if let activity = recap.story?.activity {
                        ReviewActivityPanel(recap: recap, activity: activity)
                    }
                    Button(action: openStory) {
                        Label("Explore the full story", systemImage: "chart.line.uptrend.xyaxis")
                    }
                    .buttonStyle(RunActionStyle(prominence: .secondary))
                    .accessibilityIdentifier("year-in-review-full-story")
                }
                .padding(.horizontal, 20).padding(.vertical, 12)
                .frame(maxWidth: wide ? 1020 : RunDesign.readableWidth).frame(maxWidth: .infinity)
            }
        }
    }

    private func sharePanel(wide: Bool) -> some View {
        let layout = wide ? AnyLayout(HStackLayout(alignment: .center, spacing: 20)) :
            AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
        return layout {
            VStack(alignment: .leading, spacing: 9) {
                Text("Share your year").font(.title2.bold()).accessibilityAddTraits(.isHeader)
                Text("A 12-second highlight reel of the runs that made your year.")
                    .font(.subheadline).foregroundStyle(.secondary)
                Button(action: makeReel) { Label("Make a reel", systemImage: "film") }
                    .buttonStyle(RunActionStyle()).accessibilityIdentifier("year-in-review-reel")
                Button(action: makePoster) { Label("Make a poster", systemImage: "photo") }
                    .buttonStyle(.bordered).controlSize(.large)
                    .frame(minHeight: RunDesign.minimumTarget)
                    .accessibilityIdentifier("year-in-review-poster")
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if !typeSize.isAccessibilitySize, let art = ReviewArtwork.track.image {
                Image(uiImage: art).resizable().scaledToFit()
                    .frame(maxWidth: wide ? 450 : .infinity, maxHeight: wide ? 250 : 155)
                    .frame(maxWidth: .infinity)
                    .clipShape(.rect(cornerRadius: RunDesign.radius))
                    .accessibilityHidden(true)
            }
        }
        .padding(16)
        .background(scheme == .dark ? RunDesign.highlight : Color(cgColor: ReviewFilmPalette.paper),
                    in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))
    }

    private var totals: some View {
        VStack(alignment: .leading, spacing: 9) {
            heading("Your year at a glance")
            Text(recap.inProgress ? "Year to date" : "All logged runs")
                .font(.caption).foregroundStyle(.secondary)
            if typeSize.isAccessibilitySize {
                VStack(spacing: 8) { totalTiles }
            } else {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 136), spacing: 8)], spacing: 8) { totalTiles }
            }
        }
    }

    @ViewBuilder private var totalTiles: some View {
        let distance = recap.distance(recap.distanceMeters)
        RunMetricTile(title: "Distance", value: distance)
            .accessibilityElement(children: .ignore).accessibilityLabel("Distance, " + distance)
            .accessibilityIdentifier("year-in-review-total")
        RunMetricTile(title: "Runs", value: recap.runCount.formatted())
        RunMetricTile(title: "Time on feet", value: ReviewDates.duration(recap.movingSeconds))
        RunMetricTile(title: "Elevation gain", value: recap.story?.elevationGainMeters.map(recap.climbDistance) ?? "Not recorded")
    }

    private func standoutGroup(wide: Bool) -> some View {
        let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 12)) :
            AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
        return VStack(alignment: .leading, spacing: 9) {
            heading("The runs behind the numbers")
            layout {
                standoutRows
                rhythmRows
            }
        }
    }

    private var standoutRows: some View {
        let stats = recap.story?.activity?.standouts
        return VStack(alignment: .leading, spacing: 11) {
            Text("Standout runs").font(.headline).accessibilityAddTraits(.isHeader)
            stat("Longest run", recap.longestRunMeters > 0 ? recap.distance(recap.longestRunMeters) : "Not recorded",
                 note: stats?.longestRun.map { ReviewDates.label($0.date) })
            stat("Fastest recorded 5K", stats?.fastest5k.map { ReviewDates.effort($0.value) } ?? "Not available",
                 note: stats?.fastest5k.map { ReviewDates.label($0.date) })
            stat("Fastest logged 10K", stats?.fastest10k.map { ReviewDates.effort($0.value) } ?? "Not available",
                 note: stats?.fastest10k.map { ReviewDates.label($0.date) })
            if let climb = stats?.biggestClimb { stat("Most elevation gained", recap.climbDistance(climb.value), note: ReviewDates.label(climb.date)) }
            if let top = stats?.highestPoint { stat("Highest point reached", recap.climbDistance(top.value), note: ReviewDates.label(top.date)) }
            if let energy = stats?.mostCalories, energy.value.isFinite {
                stat("Most calories burned", "≈\(energy.value.formatted(.number.precision(.fractionLength(0)))) kcal",
                    note: ReviewDates.label(energy.date))
            }
            Text("5K uses available Strava Best Efforts or whole runs near 5K. 10K uses whole runs only.")
                .font(.caption).foregroundStyle(.secondary)
        }.reviewCard()
    }

    private var rhythmRows: some View {
        let busiest = recap.story?.weekdays.filter { (1...7).contains($0.weekday) && $0.runCount > 0 }
            .max { $0.runCount < $1.runCount }
        return VStack(alignment: .leading, spacing: 11) {
            Text("Your running rhythm").font(.headline).accessibilityAddTraits(.isHeader)
            if let distance = recap.story?.averageRunMeters { stat("Average run", recap.distance(distance)) }
            if let pace = recap.story?.paceSecondsPerKm { stat("Average pace", recap.pace(pace)) }
            if let busiest {
                stat("Favorite day to run", NativeYearInReview.utc.weekdaySymbols[busiest.weekday % 7],
                     note: "\(busiest.runCount.formatted()) runs")
            }
            if let early = recap.story?.activity?.standouts?.earliestLocalStart {
                stat("Earliest start", ReviewDates.localTime(early.value), note: ReviewDates.label(early.date) + " · Activity local time")
            }
            if recap.story == nil { Text("No rhythm data available.").font(.footnote).foregroundStyle(.secondary) }
        }.reviewCard()
    }

    private func heading(_ text: String) -> some View {
        Text(text).font(.title3.bold()).accessibilityAddTraits(.isHeader)
    }

    private func stat(_ label: String, _ value: String, note: String? = nil) -> some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 3)) :
            AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 8))
        return VStack(alignment: .leading, spacing: 2) {
            layout {
                Text(label).foregroundStyle(.secondary)
                if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
                Text(value).fontWeight(.semibold).monospacedDigit()
            }.font(.subheadline)
            if let note, !note.isEmpty { Text(note).font(.caption).foregroundStyle(.secondary) }
        }.accessibilityElement(children: .combine)
    }
}

private struct ReviewActivityPanel: View {
    let recap: NativeYearInReview
    let activity: ReviewActivitySummary
    @State private var month = 1
    @State private var showsDays = false
    private var days: [ReviewActivitySummary.Day] {
        let prefix = "\(recap.year)-\(String(format: "%02d", month))-"
        return activity.days.filter { $0.date.hasPrefix(prefix) && $0.date <= recap.asOfDate && $0.runCount > 0 }
            .sorted { $0.date < $1.date }
    }
    private var shades: [Color] { [RunDesign.inset, RunDesign.action.opacity(0.55), RunDesign.action] }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Activity and streaks").font(.title3.bold()).accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: 12) {
                Text("Your year, day by day").font(.headline).accessibilityAddTraits(.isHeader)
                Text("Each square is a day. Darker squares mean more runs.").font(.footnote).foregroundStyle(.secondary)
                heatmap
                Text("From Monday to Sunday · UTC").font(.caption).foregroundStyle(.secondary)
                DisclosureGroup("Browse active days", isExpanded: $showsDays) {
                    Picker("Month", selection: $month) {
                        ForEach(1...recap.monthLimit, id: \.self) { value in
                            Text(monthLabel(value, full: true)).tag(value)
                        }
                    }.frame(minHeight: RunDesign.minimumTarget)
                    if days.isEmpty {
                        Text("No runs logged this month.").foregroundStyle(.secondary)
                    }
                    ForEach(days) { day in
                        LabeledContent(ReviewDates.label(day.date), value: day.runCount == 1 ? "1 run" : "\(day.runCount) runs")
                            .accessibilityElement(children: .combine)
                    }
                }.frame(minHeight: RunDesign.minimumTarget).accessibilityIdentifier("review-active-days")
            }.reviewCard()
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 156), spacing: 8)], spacing: 8) {
                streak("Longest weekly streak", activity.longestWeekly, singular: "week")
                streak("Longest daily streak", activity.longestDaily, singular: "day")
                RunMetricTile(title: "Active weeks", value: "\(activity.activeCompletedWeeks) of \(activity.completedWeeks)",
                              detail: "Completed weeks")
            }
        }
    }

    private var heatmap: some View {
        let map = ReviewCalendarGrid(recap: recap, days: activity.days)
        return Canvas { context, size in
            let step = size.width / CGFloat(max(map.weeks, 1))
            let side = min(step * 0.77, size.height / 8)
            for cell in map.cells where cell.runs >= 0 {
                let rect = CGRect(x: CGFloat(cell.column) * step, y: CGFloat(cell.row) * side * 1.2, width: side, height: side)
                context.fill(Path(roundedRect: rect, cornerRadius: min(2, side / 4)), with: .color(shades[min(cell.runs, 2)]))
            }
        }
        .aspectRatio(CGFloat(max(map.weeks, 1)) / 8.4, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private func streak(_ title: String, _ streak: ReviewStreak?, singular: String) -> some View {
        RunMetricTile(title: title,
                      value: streak.map { "\($0.length) \(singular)\($0.length == 1 ? "" : "s")" } ?? "Not available",
                      detail: streak.map { ReviewDates.label($0.startDate) + " – " + ReviewDates.label($0.endDate) })
    }
}

private extension View {
    func reviewCard() -> some View {
        frame(maxWidth: .infinity, alignment: .leading)
            .padding(RunDesign.insetPadding)
            .background(RunDesign.surface, in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))
    }
}
