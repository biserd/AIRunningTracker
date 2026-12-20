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
        guard value.isFinite, value >= 0, value < Double(Int.max) else { return RunCopy.t("Not recorded") }
        let minutes = Int(value) / 60
        if minutes < 60 { return RunCopy.t("{0} min", "\(minutes)") }
        return RunCopy.t("{0} h {1} min", "\(minutes / 60)", "\(minutes % 60)")
    }
    static func effort(_ value: Double) -> String {
        guard value.isFinite, value > 0, value < Double(Int.max) else { return RunCopy.t("Not recorded") }
        let seconds = Int(value.rounded())
        return "\(seconds / 60):\(String(format: "%02d", seconds % 60))"
    }
    static func localTime(_ value: Double) -> String {
        guard value.isFinite, (0..<1440).contains(value) else { return RunCopy.t("Not recorded") }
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

/// A limited year-end split card. No routes, account identifiers or export changes.
enum VictoryLap {
    static func isOpen(year: Int, now: Date) -> Bool {
        guard year == 2026, let start = ReviewDates.parse("2026-12-20"),
              let end = ReviewDates.parse("2027-02-01") else { return false }
        return start <= now && now < end
    }

    static func crossings(months: [NativeYearInReview.Month], total: Double) -> [Int] {
        let rows = months.sorted { $0.month < $1.month }
        guard total.isFinite, total > 0, Set(rows.map(\.month)).count == rows.count,
              rows.allSatisfy({ (1...12).contains($0.month) && $0.distanceMeters.isFinite && $0.distanceMeters >= 0 }),
              abs(rows.reduce(0.0) { $0 + $1.distanceMeters } - total) < 1,
              let last = rows.last(where: { $0.distanceMeters > 0 }) else { return [] }
        var sum = 0.0
        var hits: [Int] = []
        for row in rows where row.distanceMeters > 0 {
            sum += row.distanceMeters
            if hits.isEmpty && sum >= total * 0.25 { hits.append(row.month) }
            if hits.count == 1 && sum >= total * 0.5 { hits.append(row.month) }
        }
        return hits.count == 2 ? hits + [last.month] : []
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
                    cover(wide: wide)
                    sharing
                    totals
                    ReviewMomentum(data: recap)
                    standoutGroup(wide: wide)
                    if let story = recap.story {
                        ReviewPatterns(recap: recap, story: story, wide: wide)
                    }
                    if let activity = recap.story?.activity {
                        ReviewActivityPanel(recap: recap, activity: activity)
                    }
                }
                .padding(.horizontal, 20).padding(.vertical, 12)
                .frame(maxWidth: wide ? 1020 : RunDesign.readableWidth).frame(maxWidth: .infinity)
            }
        }
    }

    private func cover(wide: Bool) -> some View {
        let distance = recap.distance(recap.distanceMeters)
        let layout = wide ? AnyLayout(HStackLayout(alignment: .center, spacing: 18)) :
            AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
        return layout {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(recap.period).font(.caption.bold()).foregroundStyle(RunDesign.mutedText)
                        Text(recap.distanceMeters > 0 ? distance : RunCopy.t("{0} active days", "\(recap.activeDays)"))
                            .font(.system(.largeTitle, design: .rounded, weight: .heavy))
                            .monospacedDigit().fixedSize(horizontal: false, vertical: true)
                            .accessibilityLabel(recap.distanceMeters > 0 ? RunCopy.t("Distance, ") + distance : RunCopy.t("{0} active days", "\(recap.activeDays)"))
                            .accessibilityIdentifier("year-in-review-total")
                    }.layoutPriority(1)
                    Spacer(minLength: 0)
                    if !wide && !typeSize.isAccessibilitySize { track(maxWidth: 105) }
                }
                TimelineView(.periodic(from: NativeYearInReview.utc.startOfDay(for: .now), by: 86400)) { clock in
                    seasonDetail(at: clock.date)
                }
                Button(action: openStory) {
                    Label("Explore my year", systemImage: "play.circle")
                }
                .buttonStyle(RunActionStyle())
                .accessibilityIdentifier("year-in-review-full-story")
            }.frame(maxWidth: .infinity, alignment: .leading)
            if wide { track(maxWidth: 350) }
        }
        .padding(16)
        .background(scheme == .dark ? RunDesign.highlight : Color(cgColor: ReviewFilmPalette.paper),
                    in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))
    }

    @ViewBuilder private func seasonDetail(at date: Date) -> some View {
        let hits = VictoryLap.crossings(months: recap.visibleMonths, total: recap.distanceMeters)
        if VictoryLap.isOpen(year: recap.year, now: date), hits.count == 3, hits.first != hits.last {
            VStack(alignment: .leading, spacing: 6) {
                Label("2026 Victory Lap", systemImage: "flag.checkered")
                    .font(.subheadline.bold()).accessibilityAddTraits(.isHeader)
                    .accessibilityIdentifier("victory-lap")
                let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) :
                    AnyLayout(HStackLayout(alignment: .top, spacing: 8))
                layout {
                    ForEach(0..<3, id: \.self) { index in
                        let title = ["25%", RunCopy.t("Halfway"), recap.inProgress ? RunCopy.t("Latest") : RunCopy.t("Finish")][index]
                        let value = recap.distance(recap.distanceMeters * [0.25, 0.5, 1.0][index])
                        VStack(alignment: .leading, spacing: 2) {
                            Text(title).font(.caption.weight(.medium)).foregroundStyle(RunDesign.mutedText)
                            Text(monthLabel(hits[index])).font(.headline)
                            Text(value).font(.caption.monospacedDigit())
                        }
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(title + ", " + value + RunCopy.t(" in ") + monthLabel(hits[index], full: true))
                    }
                }
            }
        } else {
            Text(recap.seasonSummary).font(.subheadline.weight(.medium))
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    @ViewBuilder private func track(maxWidth: CGFloat) -> some View {
        if let art = ReviewArtwork.track.image {
            Image(uiImage: art).resizable().scaledToFit().frame(maxWidth: maxWidth, maxHeight: 155)
                .clipShape(.rect(cornerRadius: RunDesign.radius)).accessibilityHidden(true)
        }
    }

    private var sharing: some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 8)) :
            AnyLayout(HStackLayout(spacing: 8))
        return layout {
            Button(action: makeReel) { Label("Make a reel", systemImage: "film") }
                .accessibilityHint("Create a 12-second video to preview before sharing.")
                .accessibilityIdentifier("year-in-review-reel")
            Button(action: makePoster) { Label("Make a poster", systemImage: "photo") }
                .accessibilityIdentifier("year-in-review-poster")
        }.buttonStyle(RunActionStyle(prominence: .secondary))
    }

    private var totals: some View {
        let columns = typeSize.isAccessibilitySize ? [GridItem(.flexible())] : [GridItem(.adaptive(minimum: 136), spacing: 8)]
        return LazyVGrid(columns: columns, spacing: 8) {
            RunMetricTile(title: RunCopy.t("Runs"), value: recap.runCount.formatted())
            if recap.distanceMeters > 0 { RunMetricTile(title: RunCopy.t("Active days"), value: recap.activeDays.formatted()) }
            if recap.movingSeconds > 0 {
                RunMetricTile(title: RunCopy.t("Time on feet"), value: recap.movingSeconds < 60 ? RunCopy.t("<1 min") : ReviewDates.duration(recap.movingSeconds))
            }
            if let elevation = recap.story?.elevationGainMeters {
                RunMetricTile(title: RunCopy.t("Elevation gain"), value: recap.climbDistance(elevation))
            }
            if let pace = recap.story?.paceSecondsPerKm {
                RunMetricTile(title: RunCopy.t("Average pace"), value: recap.pace(pace))
            }
            if let weeks = recap.story?.activity?.longestWeekly {
                RunMetricTile(title: RunCopy.t("Best streak"), value: weeks.length == 1 ? RunCopy.t("1 week") : RunCopy.t("{0} weeks", "\(weeks.length)"))
            }
        }
    }

    private func standoutGroup(wide: Bool) -> some View {
        let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 12)) :
            AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
        return VStack(alignment: .leading, spacing: 9) {
            heading(RunCopy.t("The runs behind the numbers"))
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
            stat(RunCopy.t("Longest run"), recap.longestRunMeters > 0 ? recap.distance(recap.longestRunMeters) : RunCopy.t("Not recorded"),
                 note: stats?.longestRun.map { ReviewDates.label($0.date) })
            stat(RunCopy.t("Fastest recorded 5K"), stats?.fastest5k.map { ReviewDates.effort($0.value) } ?? RunCopy.t("Not available"),
                 note: stats?.fastest5k.map { ReviewDates.label($0.date) })
            stat(RunCopy.t("Fastest logged 10K"), stats?.fastest10k.map { ReviewDates.effort($0.value) } ?? RunCopy.t("Not available"),
                 note: stats?.fastest10k.map { ReviewDates.label($0.date) })
            if let climb = stats?.biggestClimb { stat(RunCopy.t("Most elevation gained"), recap.climbDistance(climb.value), note: ReviewDates.label(climb.date)) }
            if let top = stats?.highestPoint { stat(RunCopy.t("Highest point reached"), recap.climbDistance(top.value), note: ReviewDates.label(top.date)) }
            if let energy = stats?.mostCalories, energy.value.isFinite {
                stat(RunCopy.t("Most calories burned"), RunCopy.t("≈{0} kcal", "\(energy.value.formatted(.number.precision(.fractionLength(0))))"),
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
            if let distance = recap.story?.averageRunMeters { stat(RunCopy.t("Average run"), recap.distance(distance)) }
            if let pace = recap.story?.paceSecondsPerKm { stat(RunCopy.t("Average pace"), recap.pace(pace)) }
            if let busiest {
                stat(RunCopy.t("Favorite day to run"), NativeYearInReview.utc.weekdaySymbols[busiest.weekday % 7],
                     note: RunCopy.t("{0} runs", "\(busiest.runCount.formatted())"))
            }
            if let early = recap.story?.activity?.standouts?.earliestLocalStart {
                stat(RunCopy.t("Earliest start"), ReviewDates.localTime(early.value), note: ReviewDates.label(early.date) + RunCopy.t(" · Activity local time"))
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
                DisclosureGroup(RunCopy.t("Browse active days"), isExpanded: $showsDays) {
                    Picker("Month", selection: $month) {
                        ForEach(1...recap.monthLimit, id: \.self) { value in
                            Text(monthLabel(value, full: true)).tag(value)
                        }
                    }.frame(minHeight: RunDesign.minimumTarget)
                    if days.isEmpty {
                        Text("No runs logged this month.").foregroundStyle(.secondary)
                    }
                    ForEach(days) { day in
                        LabeledContent(ReviewDates.label(day.date), value: day.runCount == 1 ? RunCopy.t("1 run") : RunCopy.t("{0} runs", "\(day.runCount)"))
                            .accessibilityElement(children: .combine)
                    }
                }.frame(minHeight: RunDesign.minimumTarget).accessibilityIdentifier("review-active-days")
            }.reviewCard()
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 156), spacing: 8)], spacing: 8) {
                streak(RunCopy.t("Longest weekly streak"), activity.longestWeekly, singular: "week")
                streak(RunCopy.t("Longest daily streak"), activity.longestDaily, singular: "day")
                RunMetricTile(title: RunCopy.t("Active weeks"), value: RunCopy.t("{0} of {1}", "\(activity.activeCompletedWeeks)", "\(activity.completedWeeks)"),
                              detail: RunCopy.t("Completed weeks"))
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
                      value: streak.map { "\($0.length) " + RunCopy.t($0.length == 1 ? singular : singular + "s") } ?? RunCopy.t("Not available"),
                      detail: streak.map { ReviewDates.label($0.startDate) + " – " + ReviewDates.label($0.endDate) })
    }
}

extension View {
    func reviewCard() -> some View {
        frame(maxWidth: .infinity, alignment: .leading)
            .padding(RunDesign.insetPadding)
            .background(RunDesign.surface, in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))
    }
}
