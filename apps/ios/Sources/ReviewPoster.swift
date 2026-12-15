import CoreTransferable
import SwiftUI
import UIKit
import UniformTypeIdentifiers

enum ReviewArtwork: String, CaseIterable, Identifiable {
    case track, mountain, newYork, london, sanFrancisco, tokyo
    var id: Self { self }
    var title: String {
        switch self {
        case .track: "Orange track"
        case .mountain: "Mountain sunset"
        case .newYork: "New York"
        case .london: "London"
        case .sanFrancisco: "San Francisco"
        case .tokyo: "Tokyo"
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
    var title: String { self == .feed ? "Feed" : "Stories" }
    var pixels: CGSize { CGSize(width: 1080, height: self == .feed ? 1350 : 1920) }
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

    var mileage: [NativeYearInReview.Story.ShareableMileage.MonthDistance] {
        // The all-source story months, Garmin calories and cadence never feed the export chart.
        let months = (recap.story?.shareableMileage?.months ?? []).filter {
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
        guard let meters = validEnteredClimb ?? recap.story?.milestones?.ownClimb?.meters,
              meters.isFinite, meters > 0 else { return nil }
        return meters
    }
    var climbLabel: String { validEnteredClimb != nil ? "Self-reported climb" : "Recorded climb" }
    private var eligible: NativeYearInReview.Story.ShareableHighlights? { recap.story?.shareableHighlights }

    private func editable(_ field: ReviewPosterEntries.Field, _ label: String,
                          _ value: Double?, _ format: (Double) -> String) -> Stat? {
        if let override = entries.value(field, recap) {
            return Stat(label: label, value: format(override), entered: true)
        }
        return stat(label, value, format)
    }

    var standoutStats: [Stat] {
        [
            editable(.longest, "Longest run", eligible?.longestRunMeters, recap.distance),
            editable(.five, "Fastest recorded 5K", eligible?.fastest5kSeconds, ReviewDates.effort),
            editable(.ten, "Fastest logged 10K", eligible?.fastest10kSeconds, ReviewDates.effort),
            stat("Most elevation gained", eligible?.biggestClimbMeters, recap.climbDistance),
            stat("Highest point reached", eligible?.highestPointMeters, recap.climbDistance, permitsNonpositive: true)
        ].compactMap { $0 }
    }

    var rhythmStats: [Stat] {
        let busiest = eligible?.favoriteWeekday.flatMap { day in
            (1...7).contains(day) ? Stat(label: "Favorite day to run", value: NativeYearInReview.utc.weekdaySymbols[day % 7]) : nil
        }
        let early = eligible?.earliestStartMinute.flatMap { minute in
            (0..<1440).contains(minute) ? Stat(label: "Earliest start", value: ReviewDates.localTime(minute)) : nil
        }
        let pace: Stat?
        if let seconds = entries.value(.pace, recap) {
            pace = Stat(label: "Average pace", value: ReviewDates.effort(seconds) + " /" + recap.unit, entered: true)
        } else {
            pace = stat("Average pace", eligible?.paceSecondsPerKm, recap.pace)
        }
        return [stat("Average run", eligible?.averageRunMeters, recap.distance), pace, busiest, early].compactMap { $0 }
    }

    var timeOnFeet: String? {
        // A private total is not a substitute for an approved export when sources are mixed.
        let allRecorded = recap.runCount > 0 && recap.story?.shareableMileage?.runCount == recap.runCount
        guard let seconds = entries.value(.time, recap) ?? eligible?.movingSeconds ?? (allRecorded ? recap.movingSeconds : nil),
              seconds.isFinite, seconds > 0, seconds < Double(Int.max) else { return nil }
        return seconds < 60 ? "<1 min" : ReviewDates.duration(seconds)
    }

    var tiles: [Stat] {
        var items = [Stat(label: "Active days", value: recap.activeDays.formatted(), overall: true)]
        if recap.distanceMeters > 0 {
            items.insert(Stat(label: "Runs", value: recap.runCount.formatted(), overall: true), at: 0)
        }
        if let timeOnFeet {
            let manual = entries.value(.time, recap) != nil
            items.append(Stat(label: manual ? "Time on feet" : "Time in app", value: timeOnFeet, entered: manual))
        } else if recap.distanceMeters > 0 && recap.runCount > 1 {
            items.append(Stat(label: "Distance / run", value: recap.distance(recap.distanceMeters / Double(recap.runCount)), overall: true))
        }
        return items
    }

    var highlights: [Stat] {
        var result = standoutStats
        if let climb {
            result.insert(Stat(label: "Elevation gain", value: recap.climbDistance(climb), entered: validEnteredClimb != nil,
                               spokenLabelWithSource: validEnteredClimb != nil ? climbLabel : nil),
                          at: min(result.count, 3))
        }
        result += rhythmStats
        if let weeks = recap.story?.shareableWeeks?.longest.length, (2...54).contains(weeks) {
            result.append(Stat(label: "Weekly streak", value: "\(weeks) weeks"))
        }
        if eligible?.averageRunMeters == nil, timeOnFeet != nil, recap.runCount > 1, recap.distanceMeters > 0 {
            result.append(Stat(label: "Distance / run", value: recap.distance(recap.distanceMeters / Double(recap.runCount)), overall: true))
        }
        if result.isEmpty && recap.activeDays > 0 && recap.distanceMeters > 0 {
            result.append(Stat(label: "Per active day", value: recap.distance(recap.distanceMeters / Double(recap.activeDays)), overall: true))
            if let date = ReviewDates.parse(recap.asOfDate),
               let days = NativeYearInReview.utc.ordinality(of: .day, in: .year, for: date), days > 0 {
                let rate = Double(recap.activeDays) / Double(days)
                result.append(Stat(label: "Days with a run", value: rate.formatted(.percent.precision(.fractionLength(0...1))), overall: true))
            }
        }
        return result
    }

    var equivalent: (value: Double, label: String)? {
        let meters = recap.distanceMeters
        guard meters.isFinite && meters >= 400 else { return nil }
        if meters >= 42_195 { return (meters / 42_195, "the marathon distance") }
        if meters >= 5_000 { return (meters / 5_000, "the 5K distance") }
        return (meters / 400, "a 400 m lap")
    }

    private func stat(_ label: String, _ value: Double?, _ format: (Double) -> String,
                      permitsNonpositive: Bool = false) -> Stat? {
        guard let value, value.isFinite, permitsNonpositive || value > 0 else { return nil }
        let formatted = format(value)
        return formatted == "Not recorded" ? nil : Stat(label: label, value: formatted)
    }
    var headline: String {
        switch recap.overviewHeadline {
        case "You kept showing up.": "I kept showing up."
        case "You went farther.": "I went farther."
        case "You went the distance.": "I went the distance."
        case "One run. Yours.": "One run. Mine."
        default: recap.overviewHeadline
        }
    }
    var accessibilityText: String {
        var description = "\(recap.period). \(recap.distance(recap.distanceMeters)) total. \(recap.runCount) runs. \(recap.activeDays) active days."
        if let timeOnFeet {
            let origin = entries.value(.time, recap) == nil ? "RunAnalytics recordings only" : "self-reported"
            description += " Time on feet: \(timeOnFeet), \(origin)."
        }
        for item in highlights {
            if let label = item.spokenLabelWithSource {
                description += " \(label): \(item.value)."
                continue
            }
            let origin = item.entered ? ", self-reported" : (item.overall ? "" : ", RunAnalytics recordings only")
            description += " \(item.label): \(item.value)\(origin)."
        }
        if !mileage.isEmpty {
            description += " Distance by month, RunAnalytics recordings only: " + mileage.filter { $0.distanceMeters > 0 }.map {
                "\(monthLabel($0.month, full: true)): \(recap.distance($0.distanceMeters))"
            }.joined(separator: ", ") + "."
        } else if let equivalent {
            description += " Total distance equivalent to \(equivalent.value.formatted(.number.precision(.fractionLength(0...1)))) times \(equivalent.label)."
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
            cg.scaleBy(x: 3, y: 3)
            if story { cg.translateBy(x: 0, y: 68) }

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
            text("RUN ANALYTICS", 42, 27, 138, 12, ink)
            text("\(recap.year)  /  YEAR IN REVIEW", 340, 26, 154, 9, rust, right: true)
            box(20, 38, 320, 0.8, line)
            let distance = recap.distanceMeters > 0 && recap.distanceMeters.isFinite
            let number = distance ? recap.scaledDistance(recap.distanceMeters).formatted(.number.precision(.fractionLength(0...1))) : recap.runCount.formatted()
            let unit = distance ? (recap.miles ? "MILES RUN" : "KILOMETERS RUN") : (recap.runCount == 1 ? "RUN LOGGED" : "RUNS LOGGED")
            let artWidth: CGFloat = number.count > 6 ? 114 : 142
            let scale = min(artWidth / image.size.width, 85 / image.size.height)
            let w = image.size.width * scale, h = image.size.height * scale
            let artRect = CGRect(x: 340 - w, y: 87 - h / 2, width: w, height: h)
            cg.saveGState()
            UIBezierPath(roundedRect: artRect, cornerRadius: 10).addClip()
            image.draw(in: artRect)
            cg.restoreGState()
            text(number, 18, 98, 310 - artWidth, 58, rust)
            text(unit, 20, 121, 160, 12, ink)
            box(0, 137, 360, 58, rust)
            let cell = 320 / CGFloat(tiles.count)
            for (i, item) in tiles.enumerated() {
                let x = 20 + CGFloat(i) * cell
                if i > 0 { box(x - 9, 149, 0.6, 34, UIColor(cgColor: ReviewFilmPalette.apricot)) }
                text(item.label.uppercased() + (item.entered ? " *" : ""), x, 156, cell - 14, 9, tint)
                text(item.value, x, 181, cell - 12, 23, .white)
            }
            if story { cg.translateBy(x: 0, y: 13) }
            let manual = (tiles + stats).contains { $0.entered }
            let recorded = stats.contains { !$0.entered && !$0.overall }
            let rowCount = (stats.count + 2) / 3
            if !stats.isEmpty || manual {
                text(stats.isEmpty ? "My year" : "My highlights", 20, 216, 129, 14, ink)
                let legend = [recorded ? "APP RECORDINGS" : "", manual ? "* SELF-REPORTED" : ""]
                    .filter { !$0.isEmpty }.joined(separator: "   /   ")
                text(legend, 340, 215, 185, 8.5, muted, right: true)
            }
            let columns = rowCount == 2 && stats.count == 4 ? 2 : 3
            let step: CGFloat = rowCount > 3 ? 29 : rowCount == 3 ? 35 : 44
            let names = ["Fastest recorded 5K": "Fastest 5K", "Fastest logged 10K": "Fastest 10K",
                         "Highest point reached": "Highest point", "Most elevation gained": "Biggest climb",
                         "Average pace": "Avg. pace", "Favorite day to run": "Favorite day"]
            for (i, item) in stats.enumerated() {
                let row = i / columns
                let count = min(columns, stats.count - row * columns)
                let width = 320 / CGFloat(count)
                let x = 20 + CGFloat(i % columns) * width
                let y = CGFloat(231) + CGFloat(row) * step
                if row > 0 && i % columns == 0 { box(20, y - 10, 320, 0.6, line) }
                let title = (names[item.label] ?? item.label).uppercased() + (item.entered ? " *" : "")
                text(title, x, y, width - 7, rowCount > 3 ? 8 : 9, muted)
                text(item.value, x, y + step * 0.49, width - 7, min(22, step * 0.43), rust)
            }

            if story { cg.translateBy(x: 0, y: 12) }
            let top = rowCount > 0 ? CGFloat(229) + step * CGFloat(rowCount) : CGFloat(232)
            let bottom: CGFloat = 414
            box(20, top, 320, bottom - top, tint, 10)
            if let peak = chart.max(by: { $0.distanceMeters < $1.distanceMeters }) {
                text("Monthly distance", 30, top + 16, 117, 12, ink)
                let best = monthLabel(peak.month, full: true) + " · " + recap.distance(peak.distanceMeters)
                text(best, 330, top + 16, 172, 12, rust, right: true)
                let runs = recap.story?.shareableMileage?.runCount ?? 0
                text("RUN ANALYTICS RECORDINGS  /  \(runs) RUNS", 30, top + 27, 296, 8, muted)
                let slot = 300 / CGFloat(chart.count)
                for (i, month) in chart.enumerated() {
                    let x = 30 + CGFloat(i) * slot
                    let isPeak = month.distanceMeters == peak.distanceMeters
                    let height = max(1, (bottom - top - 50) * CGFloat(month.distanceMeters / peak.distanceMeters))
                    let color = isPeak ? rust : UIColor(cgColor: ReviewFilmPalette.apricot)
                    let bar = bottom - 15 - height
                    box(x + slot * 0.2, bar, slot * 0.60, height, color, 2)
                    if isPeak { box(x + slot * 0.5 - 1.5, bar - 4.5, 3, 3, rust, 1.5) }
                    text(String(monthLabel(month.month).prefix(1)), x + slot * 0.5 - 3, bottom - 4, slot, 8, muted)
                }
            } else {
                let mid = (top + bottom) / 2
                if let equivalent = content.equivalent {
                    text("DISTANCE EQUIVALENT", 32, mid - 18, 146, 9, rust)
                    let value = equivalent.value.formatted(.number.precision(.fractionLength(0...1))) + "×"
                    text(value, 31, mid + 9, 139, 28, rust)
                    text(equivalent.label, 32, mid + 24, 146, 12, ink)
                    let units = equivalent.value / max(1, ceil(equivalent.value / 30))
                    let slots = max(1, min(30, Int(ceil(units))))
                    let cols = min(slots, 6)
                    let rows = (slots + cols - 1) / cols
                    let gap = min(23, (bottom - top - 16) / CGFloat(rows) * 1.6)
                    for index in 0..<slots {
                        let x = 328 + CGFloat(index % cols - cols) * gap
                        let y = mid + (CGFloat(index / cols) - CGFloat(rows) / 2) * gap * 0.625
                        let width = gap * 0.83, height = gap * 0.42
                        box(x, y, width, height, line, height / 2)
                        cg.saveGState()
                        let pct = min(1, max(0, units - Double(index)))
                        cg.clip(to: CGRect(x: x, y: y, width: width * CGFloat(pct), height: height))
                        box(x, y, width, height, rust, height / 2)
                        cg.restoreGState()
                        box(x + height * 0.31, y + height * 0.31, width - height * 0.62, height * 0.38, tint, height * 0.19)
                    }
                } else {
                    text("DAYS WITH A RUN", 32, mid - 12, 290, 11, muted)
                    if let date = ReviewDates.parse(recap.asOfDate),
                       let days = NativeYearInReview.utc.ordinality(of: .day, in: .year, for: date) {
                        text("\(recap.activeDays) of \(days) days", 32, mid + 18, 290, 24, rust)
                    } else {
                        text("\(recap.activeDays) active", 32, mid + 18, 290, 24, rust)
                    }
                }
            }
            if story { cg.translateBy(x: 0, y: 10) }
            box(20, 422, 320, 0.8, line)
            text("aitracker.run", 20, 439, 95, 12, rust)
            text(recap.period.uppercased(), 340, 438, 213, 9, muted, right: true)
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
                                .frame(maxWidth: 335).frame(maxWidth: .infinity)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                                .accessibilityLabel(content.accessibilityText)
                                .accessibilityValue(format.title)
                                .accessibilityIdentifier("review-poster-image")
                        } else if !failed && entries.isValid(recap) {
                            ProgressView("Preparing your poster…").frame(maxWidth: .infinity)
                        }
                    }.padding(20).frame(maxWidth: 880).frame(maxWidth: .infinity)
                }.scrollDismissesKeyboard(.interactively)
            }
            .background(RunDesign.canvas)
            .navigationTitle("Your running poster").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() }.accessibilityIdentifier("review-poster-done") } }
        }
        .task(id: selection) {
            failed = false
            let requested = selection
            guard entries.isValid(recap) else { return }
            do { try await Task.sleep(for: .milliseconds(150)) } catch { return }
            guard !Task.isCancelled, requested == selection else { return }
            if let rendered = ReviewPosterRenderer.render(content, artwork: artwork, format: format),
               let png = rendered.pngData() {
                preview = rendered
                share = ReviewPNGShare(data: png)
                renderedSelection = requested
            } else { preview = nil; share = nil; failed = true }
        }
    }
    private var selection: Selection { Selection(format: format, artwork: artwork, entries: entries, attempt: attempt) }
    private var content: ReviewPosterContent {
        ReviewPosterContent(recap: recap, entries: entries)
    }
    private var controls: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Artwork is just scenery. The poster never includes names, routes or GPS data.")
                .font(.subheadline).foregroundStyle(.secondary)
            Picker("Artwork", selection: $artwork) {
                ForEach(ReviewArtwork.allCases) { Text($0.title).tag($0) }
            }.pickerStyle(.menu).frame(minHeight: 44).accessibilityIdentifier("review-poster-artwork")
            Group {
                if typeSize.isAccessibilitySize { formatPicker.pickerStyle(.menu) }
                else { formatPicker.pickerStyle(.segmented) }
            }.frame(minHeight: 44).accessibilityIdentifier("review-poster-format")
            Text(verbatim: "\(Int(format.pixels.width)) × \(Int(format.pixels.height)) PNG")
                .font(.footnote).foregroundStyle(.secondary)
                .accessibilityIdentifier("review-poster-dimensions")
            Text(content.mileage.isEmpty ? "The monthly chart needs RunAnalytics recordings in at least two months."
                 : "Monthly chart: runs recorded in RunAnalytics only.")
                .font(.footnote).foregroundStyle(.secondary).accessibilityIdentifier("review-poster-chart-scope")
            Text("Detailed highlights use Run Analytics recordings. Imported-run details stay in your private recap.")
                .font(.footnote).foregroundStyle(.secondary)
            DisclosureGroup("Add your own highlights", isExpanded: $editing) {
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
                ShareLink(item: share, preview: SharePreview("Run Analytics · Year in Review", image: Image(uiImage: preview))) {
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
