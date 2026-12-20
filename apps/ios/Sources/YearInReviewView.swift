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
        struct Milestones: Decodable {
            struct Steps: Decodable { let total: Int; let recordedRuns: Int; let estimatedRuns: Int }
            struct Energy: Decodable { let kilocalories: Int; let runCount: Int }
            struct Climb: Decodable { let meters: Double; let runCount: Int }
            let steps: Steps?
            let energy: Energy?
            let ownClimb: Climb?
        }
        struct ShareableMileage: Decodable {
            struct MonthDistance: Decodable, Identifiable {
                let month: Int
                let distanceMeters: Double
                var id: Int { month }
            }
            let runCount: Int
            let months: [MonthDistance]
        }
        struct ShareableHighlights: Decodable {
            let longestRunMeters, fastest5kSeconds, fastest10kSeconds: Double?
            let biggestClimbMeters, highestPointMeters, averageRunMeters, paceSecondsPerKm: Double?
            let favoriteWeekday: Int?
            let earliestStartMinute: Double?
            let movingSeconds: Double?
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
        let milestones: Milestones?
        let shareableMileage: ShareableMileage?
        var activity: ReviewActivitySummary? = nil
        var shareableWeeks: ReviewShareableWeeks? = nil
        var shareableHighlights: ShareableHighlights? = nil
        struct PosterStats: Decodable {
            let highlights: ShareableHighlights
            let mileage: ShareableMileage
            let climbMeters: Double?
            let streakWeeks: Int
        }
        var posterStats: PosterStats? = nil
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
    var monthLimit: Int { inProgress ? min(12, max(1, Int(asOfDate.split(separator: "-").dropFirst().first ?? "") ?? 12)) : 12 }
    var visibleMonths: [Month] { months.filter { $0.month <= monthLimit } }
    func scaledDistance(_ meters: Double) -> Double { meters / (miles ? 1609.344 : 1000) }
    func distance(_ meters: Double) -> String {
        scaledDistance(meters).formatted(.number.precision(.fractionLength(0...1))) + " " + unit
    }
    func pace(_ seconds: Double) -> String {
        let scaled = seconds * (miles ? 1.609344 : 1)
        guard scaled.isFinite, scaled >= 0, scaled < Double(Int.max) else { return RunCopy.t("Not recorded") }
        let value = Int(scaled.rounded())
        return "\(value / 60):\(String(format: "%02d", value % 60)) /\(unit)"
    }
    var period: String {
        guard inProgress else { return String(year) }
        let parts = asOfDate.split(separator: "-")
        guard parts.count == 3, let month = Int(parts[1]), let day = Int(parts[2]), (1...12).contains(month) else {
            return RunCopy.t("{0} so far", "\(year)")
        }
        return RunCopy.t("{0} so far · through {1} {2} UTC", "\(year)", "\(monthLabel(month))", "\(day)")
    }
    var overviewHeadline: String {
        if (story?.longestWeekStreak ?? 0) >= 6 { return "You kept showing up." }
        if let last = story?.previous, last.distanceMeters > 0, distanceMeters - last.distanceMeters >= max(1000, last.distanceMeters * 0.1) {
            return "You went farther."
        }
        if longestRunMeters >= 21_097.5 { return "You went the distance." }
        return runCount == 1 ? "One run. Yours." : RunCopy.t("The runs that made your year.")
    }
    func climbDistance(_ meters: Double) -> String {
        (meters * (miles ? 3.28084 : 1)).formatted(.number.precision(.fractionLength(0))) + (miles ? RunCopy.t(" ft") : RunCopy.t(" m"))
    }
    // Cumulative ascent compared to the official summit elevation, not a summit claim.
    func everest(_ meters: Double) -> String? {
        let height = 8_848.86
        guard meters.isFinite, meters >= height / 4 else { return nil }
        return (meters / height).formatted(.number.precision(.fractionLength(0...1))) + RunCopy.t("× Everest")
    }
    static var utc: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        calendar.locale = .autoupdatingCurrent
        return calendar
    }
    static func initialYear(now: Date = .now) -> Int {
        let year = utc.component(.year, from: now)
        return utc.component(.month, from: now) == 1 ? year - 1 : year
    }
}

private enum ReviewChapter: Int, CaseIterable, Identifiable {
    case overview, momentum, rhythm, distance, effort, comparison, closing
    var id: Int { rawValue }
    var label: String {
        switch self {
        case .overview: RunCopy.t("Overview")
        case .momentum: RunCopy.t("By month")
        case .rhythm: RunCopy.t("Running rhythm")
        case .distance: RunCopy.t("Distance mix")
        case .effort: RunCopy.t("Pace & effort")
        case .comparison: RunCopy.t("Year over year")
        case .closing: RunCopy.t("Closing")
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
        case .closing: "flag"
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
    @State private var artwork: ReviewArtwork = .track
    @State private var posterPresented = false
    @State private var reelPresented = false
    @State private var completedBy: String?
    @State private var storyPresented = false
    @State private var playing = false
    @Environment(\.scenePhase) private var scenePhase
    @State private var failed = false
    @State private var attempt = 0
    private var currentYear: Int { NativeYearInReview.utc.component(.year, from: .now) }
    private var account: String { store.onboarding?.appAccountToken ?? "" }

    var body: some View {
        VStack(spacing: 0) {
            header
            if let recap, recap.year == year, recap.runCount > 0 {
                ReviewDashboard(recap: recap, makeReel: { reelPresented = true },
                    makePoster: { posterPresented = true }, openStory: { chapter = .overview; storyPresented = true })
                    .id(recap.year).refreshable { await load() }
            } else if let recap, recap.year == year {
                ScrollView {
                    ContentUnavailableView(RunCopy.t("No saved runs for {0}", "\(year)"), systemImage: "figure.run",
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
        .navigationDestination(isPresented: $storyPresented) {
            if let recap, recap.year == year {
                story(recap).navigationTitle("Your running story").navigationBarTitleDisplayMode(.inline)
            }
        }
        .sheet(isPresented: $posterPresented) {
            if let recap, recap.year == year, recap.runCount > 0 {
                ReviewPosterView(recap: recap, artwork: $artwork)
            }
        }
        .sheet(isPresented: $reelPresented) {
            if let recap, recap.year == year, recap.runCount > 0 {
                ReviewReelView(content: ReviewReelContent(recap: recap), streak: ReviewReelStreak(recap: recap)) { [account] in
                    completedBy = account
                }
                    .modifier(NativeVisualTestSettings())
            }
        }
        .task(id: "\(account):\(year):\(attempt)") { await load() }
        .onChange(of: year) { resetShareState() }
        .modifier(MilestoneReview(completedBy: $completedBy, presented: reelPresented || posterPresented || storyPresented))
        .onChange(of: account) { completedBy = nil; recap = nil; artwork = .track; resetShareState() }
    }

    private func resetShareState() {
        chapter = .overview
        posterPresented = false
        reelPresented = false
        storyPresented = false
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
        Text("Your running story · Free").font(.subheadline.weight(.semibold)).foregroundStyle(RunDesign.mutedText)
    }

    private var yearPicker: some View {
        Picker("Year", selection: $year) {
            Text(String(currentYear)).tag(currentYear)
            Text(String(currentYear - 1)).tag(currentYear - 1)
        }.pickerStyle(.menu).frame(minHeight: 44).accessibilityIdentifier("year-in-review-year")
    }

    private func story(_ data: NativeYearInReview) -> some View {
        let chapters = ReviewChapter.allCases.filter { item in
            switch item {
            case .overview, .closing: true
            case .momentum: data.runCount > 1
            case .rhythm: data.runCount > 1 && data.story != nil
            case .distance: data.runCount > 1 && data.longestRunMeters > 0 && data.story != nil
            case .effort: data.story?.milestones?.steps != nil || data.story?.milestones?.energy != nil ||
                (data.story?.elevationGainMeters ?? 0) > 0 || (data.runCount > 1 && data.story?.paceSecondsPerKm != nil)
            case .comparison: data.story?.previous != nil
            }
        }
        return GeometryReader { space in
            let wide = space.size.width >= 690 && !typeSize.isAccessibilitySize
            let current = chapters.contains(chapter) ? chapter : .overview
            VStack(spacing: 0) {
                if reduceMotion || typeSize.isAccessibilitySize {
                    page(current, data, wide: wide).id(current)
                } else {
                    TabView(selection: $chapter) {
                        ForEach(chapters) { item in page(item, data, wide: wide).tag(item) }
                    }
                    .tabViewStyle(.page(indexDisplayMode: .never))
                    .accessibilityIdentifier("year-in-review-pages")
                }
                navigation(chapters, current: current)
            }
            .onChange(of: chapters) { if !chapters.contains(chapter) { chapter = .overview } }
            .onChange(of: scenePhase) { if scenePhase != .active { playing = false } }
            .onDisappear { playing = false }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        if !playing && current == chapters.last { chapter = .overview }
                        playing.toggle()
                    } label: {
                        Label(playing ? RunCopy.t("Pause my year") : RunCopy.t("Play my year"), systemImage: playing ? "pause.fill" : "play.fill")
                    }
                    .accessibilityIdentifier("review-play-year")
                }
            }
            .task(id: playing ? current.rawValue : -1) {
                guard playing, let index = chapters.firstIndex(of: current) else { return }
                guard index + 1 < chapters.count else { playing = false; return }
                do { try await Task.sleep(for: .seconds(7)) } catch { return }
                guard playing, scenePhase == .active, current == chapter else { return }
                select(index + 1, from: chapters, autoplay: true)
            }
        }
    }

    private func navigation(_ chapters: [ReviewChapter], current: ReviewChapter) -> some View {
        let index = chapters.firstIndex(of: current) ?? 0
        let last = index == chapters.count - 1
        return HStack(spacing: 8) {
            Button { select(index - 1, from: chapters) } label: {
                Image(systemName: "chevron.left").frame(width: 44, height: 44)
            }
            .buttonStyle(.bordered).disabled(index == 0)
            .accessibilityLabel("Previous chapter").accessibilityIdentifier("year-in-review-previous")
            Spacer(minLength: 0)
            Menu {
                ForEach(chapters) { item in
                    Button {
                        if let position = chapters.firstIndex(of: item) { select(position, from: chapters) }
                    } label: {
                        if item == current { Label(item.label, systemImage: "checkmark") }
                        else { Text(item.label) }
                    }
                }
            } label: {
                HStack(spacing: 5) {
                    Text("\(index + 1) / \(chapters.count)").monospacedDigit()
                    Image(systemName: "chevron.up.chevron.down").font(.caption)
                }.frame(minHeight: 44)
            }
            .accessibilityLabel("Chapters")
            .accessibilityValue(RunCopy.t("{0}, {1} of {2}", "\(current.label)", "\(index + 1)", "\(chapters.count)"))
            .accessibilityIdentifier("year-in-review-chapters")
            Spacer(minLength: 0)
            Button {
                if last { playing = false; posterPresented = true }
                else { select(index + 1, from: chapters) }
            } label: {
                Image(systemName: last ? "square.and.arrow.up" : "chevron.right").frame(width: 44, height: 44)
            }
            .buttonStyle(.borderedProminent)
            .accessibilityLabel(last ? RunCopy.t("Make a poster") : RunCopy.t("Next chapter"))
            .accessibilityIdentifier(last ? "year-in-review-finish-poster" : "year-in-review-next")
        }
        .padding(.horizontal, 20).padding(.vertical, 5)
        .frame(maxWidth: RunDesign.readableWidth)
        .background(RunDesign.canvas)
    }

    private func select(_ index: Int, from chapters: [ReviewChapter], autoplay: Bool = false) {
        if !autoplay { playing = false }
        guard chapters.indices.contains(index) else { return }
        withAnimation(reduceMotion || typeSize.isAccessibilitySize ? nil : .easeInOut(duration: 0.22)) {
            chapter = chapters[index]
        }
    }

    private func page(_ item: ReviewChapter, _ data: NativeYearInReview, wide: Bool) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if item == .overview || item == .closing {
                    cover(item, data)
                } else {
                    let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 24)) :
                        AnyLayout(VStackLayout(alignment: .leading, spacing: 16))
                    layout {
                        heading(item, data).frame(maxWidth: wide ? 295 : .infinity, alignment: .leading)
                        chapterData(item, data).frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                if item == .overview {
                    Text("Only you can see this recap. It uses runs saved to your account, uses UTC dates, and counts clear Garmin and Strava matches once.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 20).padding(.top, 12).padding(.bottom, 24)
            .frame(maxWidth: wide ? 1020 : RunDesign.readableWidth).frame(maxWidth: .infinity, alignment: .center)
        }
        .refreshable { await load() }
    }

    @ViewBuilder private func chapterData(_ item: ReviewChapter, _ data: NativeYearInReview) -> some View {
        switch item {
        case .overview, .closing: EmptyView()
        case .momentum: ReviewMomentum(data: data)
        case .rhythm: if let story = data.story { rhythm(story, data) }
        case .distance: if let story = data.story { distances(story, data) }
        case .effort: if let story = data.story { effort(story, data) }
        case .comparison: if let story = data.story { comparison(story, data) }
        }
    }

    private func heading(_ item: ReviewChapter, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(item.label, systemImage: item.icon).font(.subheadline.weight(.semibold)).foregroundStyle(RunDesign.action)
            Text(chapterTitle(item, data))
                .font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("year-in-review-chapter-\(item.rawValue)")
            Text(chapterCaption(item, data)).foregroundStyle(.secondary)
        }
    }

    private func chapterTitle(_ item: ReviewChapter, _ data: NativeYearInReview) -> String {
        switch item {
        case .overview: RunCopy.t(data.overviewHeadline)
        case .momentum: data.biggestMonth.map { RunCopy.t("{0} stood out.", "\(monthLabel($0, full: true))") } ?? RunCopy.t("Run by run.")
        case .rhythm: (data.story?.longestWeekStreak ?? 0) >= 6 ? RunCopy.t("{0} weeks in a row.", "\(data.story?.longestWeekStreak ?? 0)") : RunCopy.t("Making time to run.")
        case .distance: RunCopy.t("Your longest distance.")
        case .effort: data.everest(data.story?.elevationGainMeters ?? 0) != nil ? RunCopy.t("The climb adds up.") : RunCopy.t("The effort adds up.")
        case .comparison: RunCopy.t("Two years, side by side.")
        case .closing: data.inProgress ? RunCopy.t("The year isn’t over.") : RunCopy.t("That was your year on the run.")
        }
    }

    private func chapterCaption(_ item: ReviewChapter, _ data: NativeYearInReview) -> String {
        switch item {
        case .overview: RunCopy.t("Here’s what stood out in the runs you logged.")
        case .momentum: RunCopy.t("See how your runs and distance added up across the months.")
        case .rhythm: RunCopy.t("The weeks and days you made time to get out.")
        case .distance: RunCopy.t("The farthest you went in one outing, alongside the rest of your runs.")
        case .effort: RunCopy.t("What your devices captured on the runs with enough data.")
        case .comparison: data.inProgress ? RunCopy.t("Compare through the same point last year.") : RunCopy.t("Compare two full calendar years.")
        case .closing: RunCopy.t("The numbers tell you how far you went. Only you know which run meant the most.")
        }
    }

    private func cover(_ item: ReviewChapter, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 13) {
            Text(item == .overview ? data.period : RunCopy.t("The closing frame")).font(.subheadline.weight(.semibold))
                .foregroundStyle(Color(uiColor: artwork.tint))
            Text(chapterTitle(item, data)).font(.largeTitle.weight(.heavy)).accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("year-in-review-chapter-\(item.rawValue)")
            Text(chapterCaption(item, data)).foregroundStyle(.white.opacity(0.86))
            if item == .overview {
                Text(data.distanceMeters > 0 ? data.distance(data.distanceMeters) : RunCopy.t("{0} runs", "\(data.runCount)"))
                    .font(.system(.largeTitle, design: .rounded).weight(.heavy)).monospacedDigit()
                    .accessibilityIdentifier("year-in-review-total")
                Text(RunCopy.t("{0} runs · {1} active days", "\(data.runCount.formatted())", "\(data.activeDays.formatted())"))
                    .font(.subheadline.weight(.medium))
                if data.movingSeconds > 0 {
                    Text(Duration.seconds(data.movingSeconds).formatted(.units(allowed: [.hours, .minutes], width: .abbreviated)) + RunCopy.t(" moving time"))
                        .font(.subheadline)
                }
                if data.runCount == 1, let pace = data.story?.paceSecondsPerKm {
                    Text(RunCopy.t("Moving pace: {0}", "\(data.pace(pace))")).font(.subheadline)
                }
            }
        }
        .foregroundStyle(.white).frame(maxWidth: .infinity, alignment: .leading)
        .padding(24).frame(minHeight: typeSize.isAccessibilitySize ? nil : 268, alignment: .leading)
        .background {
            GeometryReader { geometry in
                ZStack {
                    Color.black
                    if let image = artwork.image {
                        Image(uiImage: image).resizable().scaledToFill()
                            .frame(width: geometry.size.width, height: geometry.size.height).clipped()
                            .accessibilityHidden(true)
                    }
                    LinearGradient(colors: [.black.opacity(0.82), .black.opacity(0.50)], startPoint: .leading, endPoint: .trailing)
                }
            }
        }.clipShape(RoundedRectangle(cornerRadius: RunDesign.panelRadius))
    }

    private func rhythm(_ story: NativeYearInReview.Story, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            metrics([(RunCopy.t("Active weeks"), story.activeWeeks.formatted()), (RunCopy.t("Longest weekly streak"), RunCopy.t("{0} wk", "\(story.longestWeekStreak)"))])
            Text("Runs by weekday").font(.headline).accessibilityAddTraits(.isHeader)
            ReviewBars(items: story.weekdays.map { .init(label: reviewWeekday($0.weekday), value: $0.runCount) })
            Text("Weeks start Monday. Weekdays use UTC.").font(.footnote).foregroundStyle(.secondary)
        }.recapPanel()
    }

    private func distances(_ story: NativeYearInReview.Story, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            metrics([(RunCopy.t("Longest run"), data.longestRunMeters > 0 ? data.distance(data.longestRunMeters) : RunCopy.t("Not recorded")),
                     (RunCopy.t("Average run"), story.averageRunMeters.map(data.distance) ?? RunCopy.t("Not recorded")),
                     (RunCopy.t("Biggest week"), story.biggestWeekMeters > 0 ? data.distance(story.biggestWeekMeters) : RunCopy.t("Not recorded"))])
            Text("Runs by distance").font(.headline).accessibilityAddTraits(.isHeader)
            ReviewBars(items: story.distanceBands.map { .init(label: bandLabel($0.band), value: $0.runCount) })
            Text("Only runs with recorded distance are counted here.").font(.footnote).foregroundStyle(.secondary)
        }.recapPanel()
    }

    private func effort(_ story: NativeYearInReview.Story, _ data: NativeYearInReview) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if let pace = story.paceSecondsPerKm {
                effortMetric(RunCopy.t("Average moving pace"), data.pace(pace),
                    RunCopy.t("Based on {0} of {1} runs with distance and moving time.", "\(story.paceRunCount.formatted())", "\(data.runCount.formatted())"))
            }
            if let ascent = story.elevationGainMeters, ascent > 0 {
                if story.paceSecondsPerKm != nil { Divider() }
                let milestone = data.everest(ascent)
                effortMetric(RunCopy.t("Recorded elevation gain"), milestone ?? data.climbDistance(ascent),
                    RunCopy.t("{0}Elevation recorded on {1} of {2} runs.", "\(milestone == nil ? "" : data.climbDistance(ascent) + " of total ascent. ")", "\(story.elevationRunCount.formatted())", "\(data.runCount.formatted())"))
            }
            if let steps = story.milestones?.steps {
                Divider()
                effortMetric(RunCopy.t("Steps on your runs"), steps.total.formatted(),
                    RunCopy.t("{0} runs with recorded steps; {1} estimated from cadence. Not included in your poster.", "\(steps.recordedRuns.formatted())", "\(steps.estimatedRuns.formatted())"))
            }
            if let energy = story.milestones?.energy {
                Divider()
                effortMetric(RunCopy.t("Device-reported energy"), RunCopy.t("{0} kcal", "\(energy.kilocalories.formatted())"),
                    RunCopy.t("From {0} runs. Not included in your poster.", "\(energy.runCount.formatted())"))
            }
        }.recapPanel()
    }

    private func effortMetric(_ title: String, _ value: String, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.headline).accessibilityAddTraits(.isHeader)
            Text(value).font(.title.bold()).monospacedDigit()
            Text(detail).font(.subheadline).foregroundStyle(.secondary)
        }
    }

    @ViewBuilder private func comparison(_ story: NativeYearInReview.Story, _ data: NativeYearInReview) -> some View {
        if let previous = story.previous {
            VStack(alignment: .leading, spacing: 12) {
                Text(data.inProgress ? RunCopy.t("Comparing the same point in each year. UTC dates.") : RunCopy.t("Comparing two complete calendar years."))
                    .font(.subheadline).foregroundStyle(.secondary)
                metrics([(RunCopy.t("{0} distance", "\(data.year)"), data.distance(data.distanceMeters)),
                         (RunCopy.t("{0} distance", "\(previous.year)"), data.distance(previous.distanceMeters)),
                         (RunCopy.t("Runs"), RunCopy.t("{0} vs {1}", "\(data.runCount.formatted())", "\(previous.runCount.formatted())"))])
                Text("Cumulative distance").font(.headline).accessibilityAddTraits(.isHeader)
                ReviewComparisonChart(data: data, previous: previous)
            }.recapPanel()
        } else {
            VStack(alignment: .leading, spacing: 9) {
                Text("No earlier runs in this period").font(.title2.bold())
                Text(RunCopy.t("There’s nothing to compare yet. The other chapters show what you logged in {0}.", "\(data.year)"))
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
            let imported = ProcessInfo.processInfo.arguments.contains("--test-review-imported")
            let privateStreak = ProcessInfo.processInfo.arguments.contains("--test-review-private-streak")
            let longestWeeks = privateStreak ? 13 : 11
            let months = (1...12).map { NativeYearInReview.Month(month: $0, runCount: $0 == 6 ? 14 : 10, distanceMeters: $0 == 6 ? 122_672 : 62_000) }
            let previous = NativeYearInReview.Story.Previous(year: requested - 1, asOfDate: "\(requested - 1)-12-31",
                runCount: 80, activeDays: 72, distanceMeters: 600_000,
                months: (1...12).map { .init(month: $0, runCount: 6, distanceMeters: 50_000) })
            let story = NativeYearInReview.Story(weekdays: (1...7).map { .init(weekday: $0, runCount: 12 + $0) },
                activeWeeks: 38, longestWeekStreak: longestWeeks, biggestWeekMeters: 55_000, averageRunMeters: 6_489.3,
                distanceBands: [.init(band: "under5k", runCount: 40), .init(band: "fiveTo10k", runCount: 60),
                                .init(band: "tenToHalf", runCount: 20), .init(band: "halfPlus", runCount: 4)],
                paceSecondsPerKm: 340, paceRunCount: 120, elevationGainMeters: 9_450, elevationRunCount: 96, previous: previous,
                milestones: .init(steps: .init(total: 740_200, recordedRuns: 77, estimatedRuns: 32),
                    energy: .init(kilocalories: 48_100, runCount: 96),
                    ownClimb: imported ? nil : .init(meters: 9_450, runCount: 96)),
                shareableMileage: imported ? nil : .init(runCount: 75,
                    months: months.map { .init(month: $0.month, distanceMeters: $0.distanceMeters * 0.63) }),
                activity: .init(days: [
                    .init(date: "\(requested)-01-01", runCount: 2),
                    .init(date: "\(requested)-01-02", runCount: 1),
                    .init(date: "\(requested)-04-12", runCount: 1)
                ], longestDaily: .init(length: 2, startDate: "\(requested)-01-01", endDate: "\(requested)-01-02"),
                    longestWeekly: .init(length: longestWeeks, startDate: "\(requested)-01-01", endDate: "\(requested)-03-\(privateStreak ? "29" : "17")"),
                    completedWeeks: 52, activeCompletedWeeks: 38,
                    standouts: .init(longestRun: .init(value: 48_601, date: "\(requested)-08-05"),
                        fastest5k: .init(value: 1411, date: "\(requested)-04-12"),
                        fastest10k: .init(value: 3596, date: "\(requested)-01-28"),
                        biggestClimb: .init(value: 430, date: "\(requested)-08-05"),
                        highestPoint: .init(value: 84, date: "\(requested)-11-01"), mostCalories: nil,
                        earliestLocalStart: .init(value: 420, date: "\(requested)-01-02"))),
                shareableWeeks: imported ? nil : .init(longest: .init(length: privateStreak ? 1 : longestWeeks,
                    startDate: "\(requested)-01-01", endDate: privateStreak ? "\(requested)-01-04" : "\(requested)-03-17")),
                shareableHighlights: imported ? nil : .init(longestRunMeters: 48_601,
                    fastest5kSeconds: 1411, fastest10kSeconds: 3596, biggestClimbMeters: 430,
                    highestPointMeters: 84, averageRunMeters: 12_875, paceSecondsPerKm: 371.6,
                    favoriteWeekday: 6, earliestStartMinute: 420, movingSeconds: 216_000),
                posterStats: imported ? .init(
                    highlights: .init(longestRunMeters: 48_601, fastest5kSeconds: 1411, fastest10kSeconds: 3596,
                        biggestClimbMeters: 430, highestPointMeters: 84, averageRunMeters: 6_489.3,
                        paceSecondsPerKm: 340, favoriteWeekday: 6, earliestStartMinute: nil, movingSeconds: 216_000),
                    mileage: .init(runCount: 124, months: months.map { .init(month: $0.month, distanceMeters: $0.distanceMeters) }),
                    climbMeters: 9_450, streakWeeks: longestWeeks) : nil)
            recap = NativeYearInReview(year: requested, asOfDate: "\(requested)-12-31", inProgress: false, unitPreference: "miles",
                runCount: populated ? 124 : 0, activeDays: 99, distanceMeters: 804_672, movingSeconds: 216_000,
                longestRunMeters: 48_601, biggestMonth: 6, months: months, story: story)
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

func monthLabel(_ month: Int, full: Bool = false) -> String {
    let names = full ? NativeYearInReview.utc.monthSymbols : NativeYearInReview.utc.shortMonthSymbols
    return names.indices.contains(month - 1) ? names[month - 1] : String(month)
}
func reviewWeekday(_ weekday: Int) -> String {
    guard (1...7).contains(weekday) else { return String(weekday) }
    return NativeYearInReview.utc.weekdaySymbols[weekday % 7]
}
func bandLabel(_ band: String) -> String {
    switch band {
    case "under5k": RunCopy.t("Under 5K")
    case "fiveTo10k": RunCopy.t("5K to under 10K")
    case "tenToHalf": RunCopy.t("10K to under half")
    default: RunCopy.t("Half marathon or longer")
    }
}

struct ReviewBars: View {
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
            .accessibilityLabel(item.label).accessibilityValue(RunCopy.t("{0} runs", "\(item.value.formatted())"))
        }
    }
}

struct ReviewMomentum: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    enum Metric: String, CaseIterable {
        case distance = "Distance", runs = "Runs", total = "Total"
    }
    @State private var metric: Metric = .distance
    @State private var selected: Int?
    let data: NativeYearInReview
    private var mode: Metric { data.distanceMeters > 0 ? metric : .runs }
    private var title: String {
        switch mode {
        case .runs: RunCopy.t("Runs by month")
        case .distance: RunCopy.t("Distance by month")
        case .total: RunCopy.t("Running total")
        }
    }
    private var rows: [NativeYearInReview.Month] { data.visibleMonths.sorted { $0.month < $1.month } }
    private var current: Int {
        if let selected, rows.contains(where: { $0.month == selected }) { return selected }
        if mode == .total { return rows.last?.month ?? 1 }
        return rows.max { value($0) < value($1) }?.month ?? 1
    }
    private func value(_ item: NativeYearInReview.Month) -> Double {
        switch mode {
        case .runs: return Double(item.runCount)
        case .distance: return item.distanceMeters
        case .total: return rows.filter { $0.month <= item.month }.reduce(0) { $0 + $1.distanceMeters }
        }
    }
    private func label(_ value: Double) -> String {
        mode == .runs ? "\(Int(value)) \(value == 1 ? "run" : "runs")" : data.distance(value)
    }
    private func prior(_ id: Int) -> Double? {
        guard let last = data.story?.previous, let item = last.months.first(where: { $0.month == id }) else { return nil }
        switch mode {
        case .runs: return Double(item.runCount)
        case .distance: return item.distanceMeters
        case .total: return last.months.filter { $0.month <= id }.reduce(0) { $0 + $1.distanceMeters }
        }
    }
    private func scaled(_ n: Double) -> Double { mode == .runs ? n : data.scaledDistance(n) }
    private func summary(_ item: NativeYearInReview.Month) -> String {
        let prefix = mode == .total ? RunCopy.t("Through ") : ""
        let text = "\(prefix)\(monthLabel(item.month, full: true)): \(label(value(item)))"
        guard let last = data.story?.previous, let old = prior(item.month) else { return text }
        return text + " · \(last.year): \(label(old))"
    }

    var body: some View {
        if !rows.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text(title).font(.headline).accessibilityAddTraits(.isHeader)
                    .accessibilityIdentifier("review-monthly-chart-title")
                if data.distanceMeters > 0 {
                    Picker("Chart measure", selection: $metric) {
                        ForEach(Metric.allCases, id: \.self) { option in
                            Text(RunCopy.t(option.rawValue)).tag(option)
                        }
                    }
                    .pickerStyle(.segmented).frame(minHeight: 44)
                    .accessibilityIdentifier("year-in-review-measure")
                    .onChange(of: metric) { selected = nil }
                }
                if let item = rows.first(where: { $0.month == current }) {
                    Text(summary(item)).font(.subheadline.weight(.semibold)).monospacedDigit()
                        .accessibilityIdentifier("review-month-readout")
                }
                if typeSize.isAccessibilitySize {
                    monthDetails
                } else {
                    chart
                    if let previous = data.story?.previous {
                        Text(RunCopy.t("Bars: {0} · Dashes: {1}", "\(data.year.formatted(.number.grouping(.never)))", "\(String(previous.year))"))
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    DisclosureGroup(RunCopy.t("Monthly values")) { monthDetails.padding(.top, 8) }.frame(minHeight: 44)
                }
            }.recapPanel()
        }
    }

    private var chart: some View {
        Chart(rows) { item in
            let x = Double(item.month)
            BarMark(x: .value(RunCopy.t("Month"), x), y: .value(mode == .runs ? RunCopy.t("Runs") : data.unit, scaled(value(item))))
                .foregroundStyle(item.month == current ? RunDesign.action : RunDesign.trend)
                .cornerRadius(3)
                .accessibilityLabel(summary(item))
            if let old = prior(item.month) {
                RuleMark(xStart: .value(RunCopy.t("Start"), x - 0.37), xEnd: .value(RunCopy.t("End"), x + 0.37),
                         y: .value(RunCopy.t("Last year"), scaled(old)))
                    .foregroundStyle(Color.primary)
                    .lineStyle(StrokeStyle(lineWidth: 2, dash: [4, 2]))
                    .accessibilityHidden(true)
            }
            if item.month == current {
                RuleMark(x: .value(RunCopy.t("Selected"), x)).foregroundStyle(Color.primary.opacity(0.35))
                    .accessibilityHidden(true)
            }
        }
        .chartXScale(domain: 0.5...(Double(data.monthLimit) + 0.5))
        .chartXSelection(value: Binding<Double?>(get: { Double(current) }, set: { point in
            if let point, point.isFinite, (0.5...12.5).contains(point) {
                selected = min(data.monthLimit, Int(point.rounded()))
            }
        }))
        .chartXAxis {
            AxisMarks(values: [1, 4, 7, 10, 12].filter { $0 <= data.monthLimit }.map { Double($0) }) { value in
                AxisValueLabel { if let month = value.as(Double.self) { Text(monthLabel(Int(month))) } }
            }
        }
        .frame(height: 185).accessibilityLabel(title)
    }

    private var monthDetails: some View {
        VStack(alignment: .leading, spacing: 7) {
            ForEach(rows) { month in Text(summary(month)).font(.subheadline) }
        }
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
                LineMark(x: .value(RunCopy.t("Month"), Double(p.month)), y: .value(data.unit, data.scaledDistance(p.meters)), series: .value(RunCopy.t("Year"), p.year))
                    .foregroundStyle(p.year == data.year ? RunDesign.action : Color.secondary)
                    .lineStyle(StrokeStyle(lineWidth: 2, dash: p.year == data.year ? [] : [4, 4]))
                    .accessibilityLabel("\(p.year), \(monthLabel(p.month, full: true))")
                    .accessibilityValue(data.distance(p.meters))
                if current.count == 1 {
                    PointMark(x: .value(RunCopy.t("Month"), Double(p.month)), y: .value(data.unit, data.scaledDistance(p.meters)))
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
            Text(RunCopy.t("{0}: solid line. {1}: dashed line.", "\(data.year)", "\(previous.year)")).font(.footnote).foregroundStyle(.secondary)
        }
        DisclosureGroup(RunCopy.t("Compare monthly totals")) {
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
