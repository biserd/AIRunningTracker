import CoreTransferable
import SwiftUI
import UIKit
import UniformTypeIdentifiers

enum ReviewArtwork: String, CaseIterable, Identifiable {
    case track, mountain, newYork, london, sanFrancisco, tokyo
    var id: Self { self }
    var title: String {
        switch self {
        case .track: RunCopy.t("Orange track")
        case .mountain: RunCopy.t("Mountain sunset")
        case .newYork: RunCopy.t("New York")
        case .london: RunCopy.t("London")
        case .sanFrancisco: RunCopy.t("San Francisco")
        case .tokyo: RunCopy.t("Tokyo")
        }
    }
    var file: String {
        switch self {
        case .track: "RecapArt-Track"
        case .mountain: "RecapArt-Mountain"
        case .newYork: "RecapArt-NewYork"
        case .london: "RecapArt-London"
        case .sanFrancisco: "RecapArt-SanFrancisco"
        case .tokyo: "RecapArt-Tokyo"
        }
    }
    var crop: CGFloat {
        switch self {
        case .track: 0.5
        case .mountain: 0.87
        case .newYork, .london: 0.65
        case .sanFrancisco, .tokyo: 0.6
        }
    }
    var tint: UIColor {
        switch self {
        case .track: UIColor(cgColor: ReviewFilmPalette.rust)
        case .mountain, .newYork: UIColor(red: 1, green: 0.79, blue: 0.60, alpha: 1)
        case .london: UIColor(red: 0.98, green: 0.84, blue: 0.56, alpha: 1)
        case .sanFrancisco: UIColor(red: 0.65, green: 0.92, blue: 0.86, alpha: 1)
        case .tokyo: UIColor(red: 1, green: 0.82, blue: 0.91, alpha: 1)
        }
    }
    var image: UIImage? { UIImage(named: file + ".jpg") }
}

enum ReviewPosterFormat: String, CaseIterable, Identifiable {
    case feed, stories
    var id: Self { self }
    var title: String { self == .feed ? RunCopy.t("Feed") : RunCopy.t("Stories") }
    var pixels: CGSize { CGSize(width: 2160, height: self == .feed ? 2700 : 3840) }
}

struct ReviewPosterContent {
    struct Stat: Equatable {
        let label: String
        let value: String
        var entered = false
        var overall = false
        var spokenLabelWithSource: String? = nil
    }
    let recap: NativeYearInReview
    var enteredClimb: Double? = nil
    var entries = ReviewPosterEntries()
    var includeSynced = true
    private var synced: NativeYearInReview.Story.PosterStats? { includeSynced ? recap.story?.posterStats : nil }
    var includesStrava: Bool { synced != nil }
    var mileageSource: NativeYearInReview.Story.ShareableMileage? { synced?.mileage ?? recap.story?.shareableMileage }
    private var source: String { includesStrava ? RunCopy.t("including Strava") : RunCopy.t("RunAnalytics recordings only") }

    var mileage: [NativeYearInReview.Story.ShareableMileage.MonthDistance] {
        // The all-source story months, Garmin calories and cadence never feed the export chart.
        let months = (mileageSource?.months ?? []).filter {
            (1...recap.monthLimit).contains($0.month) && $0.distanceMeters.isFinite && $0.distanceMeters >= 0
        }.sorted { $0.month < $1.month }
        return Set(months.filter { $0.distanceMeters > 0 }.map(\.month)).count >= 2 ? months : []
    }
    private var validEnteredClimb: Double? {
        guard let enteredClimb = entries.value(.climb, recap) ?? enteredClimb,
              enteredClimb.isFinite, enteredClimb > 0, enteredClimb <= 5_000_000 else { return nil }
        return enteredClimb
    }
    var climb: Double? {
        guard let meters = validEnteredClimb ?? synced?.climbMeters ?? recap.story?.milestones?.ownClimb?.meters,
              meters.isFinite, meters > 0 else { return nil }
        return meters
    }
    var climbLabel: String { validEnteredClimb != nil ? RunCopy.t("Self-reported climb") : RunCopy.t("Recorded climb") }
    private var eligible: NativeYearInReview.Story.ShareableHighlights? { synced?.highlights ?? recap.story?.shareableHighlights }

    private func editable(_ field: ReviewPosterEntries.Field, _ label: String,
                          _ value: Double?, _ format: (Double) -> String) -> Stat? {
        if let override = entries.value(field, recap) {
            return Stat(label: label, value: format(override), entered: true)
        }
        return stat(label, value, format)
    }

    var standoutStats: [Stat] {
        [
            editable(.longest, RunCopy.t("Longest run"), eligible?.longestRunMeters, recap.distance),
            editable(.five, RunCopy.t("Fastest recorded 5K"), eligible?.fastest5kSeconds, ReviewDates.effort),
            editable(.ten, RunCopy.t("Fastest logged 10K"), eligible?.fastest10kSeconds, ReviewDates.effort),
            stat(RunCopy.t("Most elevation gained"), eligible?.biggestClimbMeters, recap.climbDistance),
            stat(RunCopy.t("Highest point reached"), eligible?.highestPointMeters, recap.climbDistance, permitsNonpositive: true)
        ].compactMap { $0 }
    }

    var rhythmStats: [Stat] {
        let busiest = eligible?.favoriteWeekday.flatMap { day in
            (1...7).contains(day) ? Stat(label: RunCopy.t("Favorite day to run"), value: NativeYearInReview.utc.weekdaySymbols[day % 7]) : nil
        }
        let early = eligible?.earliestStartMinute.flatMap { minute in
            (0..<1440).contains(minute) ? Stat(label: RunCopy.t("Earliest start"), value: ReviewDates.localTime(minute)) : nil
        }
        let pace: Stat?
        if let seconds = entries.value(.pace, recap) {
            pace = Stat(label: RunCopy.t("Average pace"), value: ReviewDates.effort(seconds) + " /" + recap.unit, entered: true)
        } else {
            pace = stat(RunCopy.t("Average pace"), eligible?.paceSecondsPerKm, recap.pace)
        }
        return [stat(RunCopy.t("Average run"), eligible?.averageRunMeters, recap.distance), pace, busiest, early].compactMap { $0 }
    }

    var timeOnFeet: String? {
        // A private total is not a substitute for an approved export when sources are mixed.
        let allRecorded = recap.runCount > 0 && recap.story?.shareableMileage?.runCount == recap.runCount
        guard let seconds = entries.value(.time, recap) ?? eligible?.movingSeconds ?? (allRecorded ? recap.movingSeconds : nil),
              seconds.isFinite, seconds > 0, seconds < Double(Int.max) else { return nil }
        return seconds < 60 ? RunCopy.t("<1 min") : ReviewDates.duration(seconds)
    }

    var tiles: [Stat] {
        var items = [Stat(label: RunCopy.t("Active days"), value: recap.activeDays.formatted(), overall: true)]
        if recap.distanceMeters > 0 {
            items.insert(Stat(label: RunCopy.t("Runs"), value: recap.runCount.formatted(), overall: true), at: 0)
        }
        if let timeOnFeet {
            let manual = entries.value(.time, recap) != nil
            items.append(Stat(label: RunCopy.t("Time on feet"), value: timeOnFeet, entered: manual))
        } else if recap.distanceMeters > 0 && recap.runCount > 1 {
            items.append(Stat(label: RunCopy.t("Distance / run"), value: recap.distance(recap.distanceMeters / Double(recap.runCount)), overall: true))
        }
        return items
    }

    // Ratios use only the three printed totals and the reporting cutoff. Never
    // reconstruct imported months, split times, dates or streaks for sharing.
    var elapsedDays: Int? {
        let calendar = NativeYearInReview.utc
        guard let date = ReviewDates.parse(recap.asOfDate),
              calendar.component(.year, from: date) == recap.year,
              let days = calendar.ordinality(of: .day, in: .year, for: date),
              (1...days).contains(recap.activeDays), recap.activeDays <= recap.runCount else { return nil }
        return days
    }

    var secondaryDistance: String? {
        guard recap.distanceMeters.isFinite, recap.distanceMeters >= 100 else { return nil }
        let converted = recap.distanceMeters / (recap.miles ? 1000 : 1609.344)
        return converted.formatted(.number.precision(.fractionLength(0...1))) + (recap.miles ? RunCopy.t(" km") : RunCopy.t(" mi"))
    }

    var highlights: [Stat] {
        var result = standoutStats
        if let climb {
            result.insert(Stat(label: RunCopy.t("Elevation gain"), value: recap.climbDistance(climb), entered: validEnteredClimb != nil,
                               spokenLabelWithSource: validEnteredClimb != nil ? climbLabel : nil),
                          at: min(result.count, 3))
        }
        result += rhythmStats
        if let weeks = synced?.streakWeeks ?? recap.story?.shareableWeeks?.longest.length, (2...54).contains(weeks) {
            result.append(Stat(label: RunCopy.t("Weekly streak"), value: RunCopy.t("{0} weeks", "\(weeks)")))
        }
        if eligible?.averageRunMeters == nil, timeOnFeet != nil, recap.runCount > 1, recap.distanceMeters > 0 {
            result.append(Stat(label: RunCopy.t("Distance / run"), value: recap.distance(recap.distanceMeters / Double(recap.runCount)), overall: true))
        }
        if let days = elapsedDays, days >= 7, recap.runCount > 1 {
            let weeks = Double(days) / 7
            if recap.distanceMeters.isFinite && recap.distanceMeters > 0 {
                result.append(Stat(label: RunCopy.t("Distance / week"), value: recap.distance(recap.distanceMeters / weeks), overall: true))
            }
            let frequency = Double(recap.runCount) / weeks
            let value = frequency.formatted(.number.precision(.fractionLength(frequency < 0.1 ? 2 : 1)))
            result.append(Stat(label: RunCopy.t("Runs / week"), value: value, overall: true))
        }
        if recap.activeDays > 0, recap.activeDays < recap.runCount, recap.distanceMeters > 0 {
            result.append(Stat(label: RunCopy.t("Per active day"), value: recap.distance(recap.distanceMeters / Double(recap.activeDays)), overall: true))
        }
        // Prioritize actual records. Only use derived ratios to fill the remaining slots.
        return Array(result.prefix(12))
    }

    var dayCoverage: (text: String, fraction: Double, percent: String)? {
        guard let days = elapsedDays else { return nil }
        let fraction = Double(recap.activeDays) / Double(days)
        return (RunCopy.t("{0} of {1} days", "\(recap.activeDays)", "\(days)"), fraction,
                fraction.formatted(.percent.precision(.fractionLength(0...1))))
    }

    var equivalent: (value: Double, label: String)? {
        let meters = recap.distanceMeters
        guard meters.isFinite && meters >= 400 else { return nil }
        if meters >= 42_195 { return (meters / 42_195, RunCopy.t("the marathon distance")) }
        if meters >= 5_000 { return (meters / 5_000, RunCopy.t("the 5K distance")) }
        return (meters / 400, RunCopy.t("a 400 m lap"))
    }

    var trackLaps: String? {
        guard recap.distanceMeters.isFinite, recap.distanceMeters >= 5_000 else { return nil }
        return (recap.distanceMeters / 400).formatted(.number.precision(.fractionLength(0...1)))
    }

    private func stat(_ label: String, _ value: Double?, _ format: (Double) -> String,
                      permitsNonpositive: Bool = false) -> Stat? {
        guard let value, value.isFinite, permitsNonpositive || value > 0 else { return nil }
        let formatted = format(value)
        return formatted == RunCopy.t("Not recorded") ? nil : Stat(label: label, value: formatted)
    }
    var headline: String {
        switch recap.overviewHeadline {
        case "You kept showing up.": RunCopy.t("I kept showing up.")
        case "You went farther.": RunCopy.t("I went farther.")
        case "You went the distance.": RunCopy.t("I went the distance.")
        case "One run. Yours.": RunCopy.t("One run. Mine.")
        default: RunCopy.t(recap.overviewHeadline)
        }
    }
    var accessibilityText: String {
        var description = "\(recap.period)."
        if recap.distanceMeters > 0 {
            description += RunCopy.t(" {0} total.", "\(recap.distance(recap.distanceMeters))")
            if let secondaryDistance { description += " \(secondaryDistance)." }
        } else {
            description += RunCopy.t(" {0} runs.", "\(recap.runCount)")
        }
        for item in tiles + highlights {
            if let label = item.spokenLabelWithSource {
                description += " \(label): \(item.value)."
                continue
            }
            let origin = item.entered ? RunCopy.t(", self-reported") : (item.overall ? "" : ", \(source)")
            description += " \(item.label): \(item.value)\(origin)."
        }
        if let coverage = dayCoverage {
            description += RunCopy.t(" Ran on {0}, {1}.", "\(coverage.text)", "\(coverage.percent)")
        }
        if !mileage.isEmpty {
            description += RunCopy.t(" Distance by month, {0}: ", "\(source)") + mileage.filter { $0.distanceMeters > 0 }.map {
                "\(monthLabel($0.month, full: true)): \(recap.distance($0.distanceMeters))"
            }.joined(separator: ", ") + "."
        } else if let equivalent {
            description += RunCopy.t(" Total distance equivalent to {0} times {1}.", "\(equivalent.value.formatted(.number.precision(.fractionLength(0...1))))", "\(equivalent.label)")
            if let trackLaps { description += RunCopy.t(" Equivalent to {0} laps of a 400 meter track.", "\(trackLaps)") }
        }
        return description
    }
}

struct ReviewPNGShare: Transferable {
    let data: Data
    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: .png) { item in item.data }
    }
}

// Serialize large PNG conversions away from the controls. A superseded draft
// waiting behind another encode never needs to be compressed.
private actor PosterEncoder {
    static let shared = PosterEncoder()
    func png(_ image: UIImage) -> Data? { Task.isCancelled ? nil : image.pngData() }
}

@MainActor enum ReviewPosterRenderer {
    static func render(_ content: ReviewPosterContent, artwork: ReviewArtwork, format: ReviewPosterFormat) -> UIImage? {
        guard content.entries.isValid(content.recap), let image = artwork.image else { return nil }
        let config = UIGraphicsImageRendererFormat()
        config.scale = 1
        config.opaque = true
        let story = format == .stories
        let recap = content.recap
        let ink = UIColor(cgColor: ReviewFilmPalette.ink)
        let rust = UIColor(cgColor: ReviewFilmPalette.rust)
        let muted = UIColor(cgColor: ReviewFilmPalette.muted)
        let tint = UIColor(cgColor: ReviewFilmPalette.tint)
        let line = UIColor(cgColor: ReviewFilmPalette.line)
        let paper = UIColor(cgColor: ReviewFilmPalette.paper)
        let chart = content.mileage
        let stats = content.highlights
        let tiles = content.tiles
        return UIGraphicsImageRenderer(size: format.pixels, format: config).image { context in
            let cg = context.cgContext
            cg.setFillColor(paper.cgColor)
            cg.fill(CGRect(origin: .zero, size: format.pixels))
            let scaleFactor = format.pixels.width / 360
            cg.scaleBy(x: scaleFactor, y: scaleFactor)
            if story { cg.translateBy(x: 0, y: 64) }

            func box(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat,
                     _ color: UIColor, _ radius: CGFloat = 0) {
                color.setFill()
                UIBezierPath(roundedRect: CGRect(x: x, y: y, width: width, height: height), cornerRadius: radius).fill()
            }
            func text(_ value: String, _ x: CGFloat, _ y: CGFloat, _ width: CGFloat,
                      _ size: CGFloat, _ color: UIColor, right: Bool = false) {
                let string = value as NSString
                let weight: UIFont.Weight = size > 14 ? .black : .bold
                let initial = UIFont.systemFont(ofSize: size, weight: weight)
                let measured = string.size(withAttributes: [.font: initial]).width
                let font = UIFont.systemFont(ofSize: size * min(1, width / max(1, measured)), weight: weight)
                let xPos = right ? x - string.size(withAttributes: [.font: font]).width : x
                string.draw(at: CGPoint(x: xPos, y: y - font.ascender), withAttributes: [.font: font, .foregroundColor: color])
            }

            cg.saveGState()
            cg.translateBy(x: 24, y: 15)
            cg.concatenate(CGAffineTransform(a: 1, b: 0, c: -0.36, d: 1, tx: 0, ty: 0))
            for i in 0..<3 { box(CGFloat(i) * 5, 0, 3.5, 12, rust) }
            cg.restoreGState()
            text(RunCopy.t("RUN ANALYTICS"), 42, 27, 138, 12, ink)
            text(RunCopy.t("{0}  /  YEAR IN REVIEW", "\(recap.year)"), 340, 26, 154, 9, rust, right: true)
            box(20, 38, 320, 0.8, line)
            let distance = recap.distanceMeters > 0 && recap.distanceMeters.isFinite
            let number = distance ? recap.scaledDistance(recap.distanceMeters).formatted(.number.precision(.fractionLength(0...1))) : recap.runCount.formatted()
            let unit = distance ? (recap.miles ? RunCopy.t("MILES RUN") : RunCopy.t("KILOMETERS RUN")) : (recap.runCount == 1 ? RunCopy.t("RUN LOGGED") : RunCopy.t("RUNS LOGGED"))
            let artWidth: CGFloat = number.count > 6 ? 92 : 108
            let scale = min(artWidth / image.size.width, 80 / image.size.height)
            let w = image.size.width * scale, h = image.size.height * scale
            let artRect = CGRect(x: 340 - w, y: 84 - h / 2, width: w, height: h)
            cg.saveGState()
            UIBezierPath(roundedRect: artRect, cornerRadius: 10).addClip()
            image.draw(in: artRect)
            cg.restoreGState()
            text(number, 17, 97, 313 - artWidth, 68, rust)
            text(unit, 20, 117, 113, 12, ink)
            if let alternate = content.secondaryDistance {
                text(alternate, 330 - artWidth, 117, 87, 13, muted, right: true)
            }
            let bandHeight: CGFloat = story ? 72 : 59
            let bandTop: CGFloat = story ? 139 : 128
            let bandEnd = bandTop + bandHeight
            box(0, bandTop, 360, bandHeight, rust)
            let cell = 320 / CGFloat(tiles.count)
            for (i, item) in tiles.enumerated() {
                let x = 20 + CGFloat(i) * cell
                if i > 0 { box(x - 8, bandTop + 10, 0.6, bandHeight - 20, UIColor(cgColor: ReviewFilmPalette.apricot)) }
                let mark = item.entered ? " *" : item.overall ? "" : " †"
                let label = item.label == RunCopy.t("Distance / run") ? RunCopy.t("Avg. run") : item.label
                text(label.uppercased() + mark, x, bandTop + bandHeight * 0.31, cell - 12, 10, tint)
                text(item.value, x, bandEnd - 10, cell - 11, story ? 34 : 29, .white)
            }
            let coverage = content.dayCoverage
            let manual = (tiles + stats).contains { $0.entered }
            let recorded = (tiles + stats).contains { !$0.entered && !$0.overall }
            let legend = [recorded ? (content.includesStrava ? RunCopy.t("† INCL. STRAVA") : RunCopy.t("† APP RUNS")) : "", manual ? RunCopy.t("* SELF-REPORTED") : ""]
                .filter { !$0.isEmpty }.joined(separator: "    ")
            let rowCount = (stats.count + 2) / 3
            let bottom: CGFloat = story ? 484 : 416
            let gridStart = bandEnd + (story ? 29 : 26)
            let hasPanel = !chart.isEmpty || content.equivalent != nil
            let roomy = coverage != nil && (rowCount <= 2 || !hasPanel)
            let panelHeight: CGFloat = !hasPanel ? 0 : (story ? 94 : 78)
            let coverageHeight: CGFloat = roomy ? (story ? 64 : 57) : 0
            let available = bottom - gridStart - panelHeight - coverageHeight
            let step = min(story ? 72 : 59, available / CGFloat(max(1, rowCount)))
            let gridEnd = gridStart + step * CGFloat(rowCount)
            let panelTop = hasPanel ? (roomy ? max(gridEnd + coverageHeight, bottom - panelHeight - 12) : gridEnd) : bottom
            let heading: String
            if let coverage, !roomy {
                heading = "\(coverage.text) · \(coverage.percent)"
            } else {
                heading = recorded || manual ? RunCopy.t("My highlights") : RunCopy.t("My running rhythm")
            }
            text(heading, 20, gridStart - 7, legend.isEmpty ? 320 : 158, 15, ink)
            text(legend, 340, gridStart - 8, 156, 9, muted, right: true)

            let columns = stats.count == 4 ? 2 : 3
            let names = Dictionary([(RunCopy.t("Fastest recorded 5K"), RunCopy.t("Fastest 5K")), (RunCopy.t("Fastest logged 10K"), RunCopy.t("Fastest 10K")),
                         (RunCopy.t("Highest point reached"), RunCopy.t("Highest point")), (RunCopy.t("Most elevation gained"), RunCopy.t("Biggest climb")),
                         (RunCopy.t("Average pace"), RunCopy.t("Avg. pace")), (RunCopy.t("Favorite day to run"), RunCopy.t("Favorite day")),
                         (RunCopy.t("Distance / week"), RunCopy.t("Dist. / week"))], uniquingKeysWith: { first, _ in first })
            for (i, item) in stats.enumerated() {
                let row = i / columns
                let count = min(columns, stats.count - row * columns)
                let width = 320 / CGFloat(count)
                let x = 20 + CGFloat(i % columns) * width
                let y = gridStart + CGFloat(row) * step
                if row > 0 && i % columns == 0 { box(20, y, 320, 0.6, line) }
                let mark = item.entered ? " *" : item.overall ? "" : " †"
                let title = (names[item.label] ?? item.label).uppercased() + mark
                text(title, x, y + step * 0.32, width - 6, min(10, step * 0.265), muted)
                text(item.value, x, y + step * 0.86, width - 6, min(30, step * 0.48), rust)
            }

            if let coverage, roomy {
                let center = (gridEnd + panelTop) / 2
                let compact = panelTop - gridEnd < 90
                if rowCount > 0 { box(20, gridEnd, 320, 0.7, line) }
                let baseline = center + (compact ? 0 : -6)
                text(RunCopy.t("Ran on {0}", "\(coverage.text)"), 20, baseline, 229, compact ? 17 : 21, ink)
                text(coverage.percent, 340, baseline, 86, compact ? 21 : 26, rust, right: true)
                // A proportion, not a heatmap: the dates of imported runs remain private.
                let track = CGRect(x: 20, y: baseline + 9, width: 320, height: compact ? 9 : 15)
                cg.saveGState()
                UIBezierPath(roundedRect: track, cornerRadius: track.height / 2).addClip()
                cg.setFillColor(line.cgColor)
                cg.fill(track)
                cg.setFillColor(rust.cgColor)
                cg.fill(CGRect(x: track.minX, y: track.minY, width: track.width * CGFloat(coverage.fraction), height: track.height))
                cg.restoreGState()
            }
            if hasPanel { box(20, panelTop, 320, bottom - panelTop, tint, 10) }
            if let peak = chart.max(by: { $0.distanceMeters < $1.distanceMeters }) {
                text(RunCopy.t("Monthly distance"), 30, panelTop + 16, 117, 12, ink)
                let best = monthLabel(peak.month, full: true) + " · " + recap.distance(peak.distanceMeters)
                text(best, 330, panelTop + 16, 172, 12, rust, right: true)
                let runs = content.mileageSource?.runCount ?? 0
                let sourceLabel = content.includesStrava ? RunCopy.t("INCLUDING STRAVA") : RunCopy.t("RUN ANALYTICS RECORDINGS")
                text(RunCopy.t("{0}  /  {1} RUNS", "\(sourceLabel)", "\(runs)"), 30, panelTop + 28, 296, 8.5, muted)
                let slot = 300 / CGFloat(chart.count)
                for (i, month) in chart.enumerated() {
                    let x = 30 + CGFloat(i) * slot
                    let isPeak = month.distanceMeters == peak.distanceMeters
                    let height = max(1, (bottom - panelTop - 52) * CGFloat(month.distanceMeters / peak.distanceMeters))
                    let color = isPeak ? rust : UIColor(cgColor: ReviewFilmPalette.apricot)
                    let bar = bottom - 16 - height
                    let barWidth = min(26, slot * 0.64)
                    box(x + (slot - barWidth) / 2, bar, barWidth, height, color, 2)
                    if isPeak { box(x + slot * 0.5 - 1.5, bar - 4.5, 3, 3, rust, 1.5) }
                    let label = String(monthLabel(month.month).prefix(3))
                    text(label, x + slot * 0.5 - 8, bottom - 5, min(20, slot - 2), 8.5, muted)
                }
            } else if let equivalent = content.equivalent {
                let mid = (panelTop + bottom) / 2
                let value = equivalent.value.formatted(.number.precision(.fractionLength(0...1))) + "×"
                text(RunCopy.t("DISTANCE EQUIVALENT"), 31, mid - 22, 290, 9, muted)
                text(value, 30, mid + 7, 143, 27, rust)
                text(equivalent.label, 31, mid + 23, 143, 12, ink)
                if let laps = content.trackLaps {
                    box(179, mid - 12, 0.8, 36, line)
                    text(laps, 192, mid + 7, 136, 27, rust)
                    text(RunCopy.t("400 m track laps"), 193, mid + 23, 136, 12, ink)
                }
            }
            box(20, bottom + 8, 320, 0.8, line)
            text("aitracker.run", 20, bottom + 25, 95, 12, rust)
            text(recap.period.uppercased(), 340, bottom + 24, 213, 9, muted, right: true)
        }
    }
}

struct ReviewPosterView: View {
    let recap: NativeYearInReview
    @Binding var artwork: ReviewArtwork
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var format: ReviewPosterFormat = .feed
    @State private var preview: UIImage?
    @State private var share: ReviewPNGShare?
    private struct Selection: Equatable {
        let format: ReviewPosterFormat
        let artwork: ReviewArtwork
        let entries: ReviewPosterEntries
        let attempt: Int
    }
    @State private var renderedSelection: Selection?
    @State private var entries = ReviewPosterEntries()
    @State private var editing = false
    @State private var failed = false
    @State private var attempt = 0

    var body: some View {
        NavigationStack {
            GeometryReader { geometry in
                ScrollView {
                    let wide = geometry.size.width >= 650 && !typeSize.isAccessibilitySize
                    let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 26)) :
                        AnyLayout(VStackLayout(alignment: .leading, spacing: 18))
                    layout {
                        controls.frame(maxWidth: .infinity, alignment: .leading)
                        if let preview, renderedSelection == selection {
                            Image(uiImage: preview).resizable().scaledToFit()
                                .frame(maxWidth: 520).frame(maxWidth: .infinity)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                                .accessibilityLabel(content.accessibilityText)
                                .accessibilityValue(format.title)
                                .accessibilityIdentifier("review-poster-image")
                        } else if !failed && entries.isValid(recap) {
                            ProgressView("Preparing your poster…").frame(maxWidth: .infinity)
                        }
                    }.padding(.horizontal, wide ? 20 : 12).padding(.vertical, 18)
                        .frame(maxWidth: 1060).frame(maxWidth: .infinity)
                }.scrollDismissesKeyboard(.interactively)
            }
            .background(RunDesign.canvas)
            .navigationTitle("Your running poster").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() }.accessibilityIdentifier("review-poster-done") } }
        }
        .task(id: selection) {
            failed = false
            let requested = selection
            guard entries.isValid(recap) else { preview = nil; share = nil; renderedSelection = nil; return }
            if renderedSelection == requested, preview != nil, share != nil { return }
            do { try await Task.sleep(for: .milliseconds(150)) } catch { return }
            guard !Task.isCancelled, requested == selection else { return }
            preview = nil
            share = nil
            renderedSelection = nil
            guard let rendered = ReviewPosterRenderer.render(content, artwork: artwork, format: format) else {
                failed = true
                return
            }
            let png = await PosterEncoder.shared.png(rendered)
            guard !Task.isCancelled, requested == selection else { return }
            guard let png else { failed = true; return }
            preview = rendered
            share = ReviewPNGShare(data: png)
            renderedSelection = requested
        }
    }
    private var selection: Selection { Selection(format: format, artwork: artwork, entries: entries, attempt: attempt) }
    private var content: ReviewPosterContent {
        ReviewPosterContent(recap: recap, entries: entries)
    }
    private var controls: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Your name, routes and GPS data stay private.")
                .font(.subheadline).foregroundStyle(.secondary)
            Picker("Artwork", selection: $artwork) {
                ForEach(ReviewArtwork.allCases) { Text($0.title).tag($0) }
            }.pickerStyle(.menu).frame(minHeight: 44).accessibilityIdentifier("review-poster-artwork")
            Group {
                if typeSize.isAccessibilitySize { formatPicker.pickerStyle(.menu) }
                else { formatPicker.pickerStyle(.segmented) }
            }.frame(minHeight: 44).accessibilityIdentifier("review-poster-format")
            Text(verbatim: RunCopy.t("{0} × {1} PNG", "\(Int(format.pixels.width))", "\(Int(format.pixels.height))"))
                .font(.footnote).foregroundStyle(.secondary)
                .accessibilityIdentifier("review-poster-dimensions")
            Text(content.includesStrava ? RunCopy.t("Highlights include eligible Strava runs.")
                 : content.mileage.isEmpty ? RunCopy.t("Highlights use runs recorded in RunAnalytics.")
                 : RunCopy.t("Monthly chart: runs recorded in RunAnalytics only."))
                .font(.footnote).foregroundStyle(.secondary).accessibilityIdentifier("review-poster-chart-scope")
            Text("Available stats fill in automatically. Edits are optional. Routes and start locations stay private.")
                .font(.footnote).foregroundStyle(.secondary)
            DisclosureGroup(RunCopy.t("Add your own highlights"), isExpanded: $editing) {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Optional. Your entries replace matching stats and are marked self-reported. They stay on this device until you close the poster.")
                        .font(.footnote).foregroundStyle(.secondary)
                    ForEach(ReviewPosterEntries.Field.allCases) { field in
                        let title = field.title(recap)
                        Text(title).font(.subheadline).accessibilityHidden(true)
                        TextField(title, text: Binding(get: { entries[field] }, set: { entries[field] = $0 }))
                            .keyboardType(field == .longest || field == .climb ? .decimalPad : .numbersAndPunctuation)
                            .textFieldStyle(.roundedBorder).frame(minHeight: 44)
                            .accessibilityLabel(title)
                            .accessibilityIdentifier("poster-input-\(field.rawValue)")
                        if entries.invalid(field, recap) {
                            Text(field.validation).foregroundStyle(.red).font(.footnote)
                        }
                    }
                    Button("Reset my entries") { entries = ReviewPosterEntries() }.frame(minHeight: 44)
                }
            }.frame(minHeight: 44)
            if !entries.isValid(recap) {
                Text("Check your entries to prepare the poster.").font(.callout)
            }
            if let share, let preview, renderedSelection == selection {
                ShareLink(item: share, preview: SharePreview(RunCopy.t("Run Analytics · Year in Review"), image: Image(uiImage: preview))) {
                    Label("Share poster", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity, minHeight: 44)
                }.buttonStyle(.borderedProminent).tint(RunDesign.action).accessibilityIdentifier("review-poster-share")
            } else if failed {
                Button("Try again") { attempt += 1 }.buttonStyle(.bordered).frame(minHeight: 44)
            }
        }
    }
    private var formatPicker: some View {
        Picker("Poster format", selection: $format) {
            ForEach(ReviewPosterFormat.allCases) { Text($0.title).tag($0) }
        }
    }
}
