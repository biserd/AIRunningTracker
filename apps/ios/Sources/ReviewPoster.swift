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
    }
    let recap: NativeYearInReview
    var enteredClimb: Double? = nil

    var mileage: [NativeYearInReview.Story.ShareableMileage.MonthDistance] {
        // The all-source story months, Garmin calories and cadence never feed the export chart.
        let months = (recap.story?.shareableMileage?.months ?? []).filter {
            (1...recap.monthLimit).contains($0.month) && $0.distanceMeters.isFinite && $0.distanceMeters >= 0
        }.sorted { $0.month < $1.month }
        return Set(months.filter { $0.distanceMeters > 0 }.map(\.month)).count >= 2 ? months : []
    }
    private var validEnteredClimb: Double? {
        guard let enteredClimb, enteredClimb.isFinite, enteredClimb > 0, enteredClimb <= 5_000_000 else { return nil }
        return enteredClimb
    }
    var climb: Double? {
        guard let meters = validEnteredClimb ?? recap.story?.milestones?.ownClimb?.meters,
              meters.isFinite, meters > 0 else { return nil }
        return meters
    }
    var climbLabel: String { validEnteredClimb != nil ? "Self-reported climb" : "Recorded climb" }
    private var eligible: NativeYearInReview.Story.ShareableHighlights? { recap.story?.shareableHighlights }

    var standoutStats: [Stat] {
        guard let eligible else { return [] }
        return [
            stat("Longest run", eligible.longestRunMeters, recap.distance),
            stat("Fastest recorded 5K", eligible.fastest5kSeconds, ReviewDates.effort),
            stat("Fastest logged 10K", eligible.fastest10kSeconds, ReviewDates.effort),
            stat("Most elevation gained", eligible.biggestClimbMeters, recap.climbDistance),
            stat("Highest point reached", eligible.highestPointMeters, recap.climbDistance, permitsNonpositive: true)
        ].compactMap { $0 }
    }

    var rhythmStats: [Stat] {
        guard let eligible else { return [] }
        let busiest = eligible.favoriteWeekday.flatMap { day in
            (1...7).contains(day) ? Stat(label: "Favorite day to run", value: NativeYearInReview.utc.weekdaySymbols[day % 7]) : nil
        }
        let early = eligible.earliestStartMinute.flatMap { minute in
            (0..<1440).contains(minute) ? Stat(label: "Earliest start", value: ReviewDates.localTime(minute)) : nil
        }
        return [stat("Average run", eligible.averageRunMeters, recap.distance),
                stat("Average pace", eligible.paceSecondsPerKm, recap.pace), busiest, early].compactMap { $0 }
    }

    var timeOnFeet: String? {
        // Older responses can prove first-party coverage only if every run was
        // counted in the first-party mileage series. Never fill gaps from mixed history.
        let allRunsAreRecorded = recap.runCount > 0 && recap.story?.shareableMileage?.runCount == recap.runCount
        guard let seconds = eligible?.movingSeconds ?? (allRunsAreRecorded ? recap.movingSeconds : nil),
              seconds.isFinite, seconds > 0, seconds < Double(Int.max) else { return nil }
        return ReviewDates.duration(seconds)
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
        var description = "\(headline) \(recap.period). \(recap.distance(recap.distanceMeters)) total. \(recap.runCount) runs. \(recap.activeDays) active days."
        if let timeOnFeet { description += " Time on feet: \(timeOnFeet), RunAnalytics recordings only." }
        if let climb { description += " \(climbLabel): \(recap.climbDistance(climb))." }
        let highlights = standoutStats + rhythmStats
        if !highlights.isEmpty {
            description += " Highlights from RunAnalytics recordings only: " + highlights.map { "\($0.label): \($0.value)" }
                .joined(separator: ", ") + "."
        }
        if !mileage.isEmpty {
            description += " Distance by month, RunAnalytics recordings only: " + mileage.filter { $0.distanceMeters > 0 }.map {
                "\(monthLabel($0.month, full: true)): \(recap.distance($0.distanceMeters))"
            }.joined(separator: ", ") + "."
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
        guard let image = artwork.image else { return nil }
        let size = format.pixels
        let rendererFormat = UIGraphicsImageRendererFormat()
        rendererFormat.scale = 1
        rendererFormat.opaque = true
        let renderer = UIGraphicsImageRenderer(size: size, format: rendererFormat)
        let margin: CGFloat = 76, safeWidth = size.width - 2 * margin
        let stories = format == .stories
        let accent = UIColor(cgColor: ReviewFilmPalette.rust), ink = UIColor(cgColor: ReviewFilmPalette.ink)
        let muted = UIColor(cgColor: ReviewFilmPalette.muted), line = UIColor(cgColor: ReviewFilmPalette.line)
        let tint = UIColor(cgColor: ReviewFilmPalette.tint)
        let chart = content.mileage
        let sections = [("Standout runs", content.standoutStats), ("Running rhythm", content.rhythmStats)]
            .filter { !$0.1.isEmpty }
        return renderer.image { context in
            let cg = context.cgContext
            let top: CGFloat = stories ? 226 : 72
            let footer: CGFloat = stories ? 1584 : 1240
            cg.setFillColor(ReviewFilmPalette.paper)
            cg.fill(CGRect(origin: .zero, size: size))
            func drawArtwork(in box: CGRect) {
                cg.saveGState()
                UIBezierPath(roundedRect: box, cornerRadius: 24).addClip()
                let scale = max(box.width / image.size.width, box.height / image.size.height)
                let drawSize = CGSize(width: image.size.width * scale, height: image.size.height * scale)
                image.draw(in: CGRect(x: box.minX + (box.width - drawSize.width) * artwork.crop,
                                      y: box.midY - drawSize.height / 2, width: drawSize.width, height: drawSize.height))
                cg.restoreGState()
            }
            func text(_ value: String, x suppliedX: CGFloat? = nil, y: CGFloat, width suppliedWidth: CGFloat? = nil, size: CGFloat,
                      weight: UIFont.Weight = .bold, color suppliedColor: UIColor? = nil, alignment: NSTextAlignment = .left) {
                let x = suppliedX ?? margin, width = suppliedWidth ?? safeWidth, color = suppliedColor ?? ink
                let string = value as NSString
                var font = UIFont.systemFont(ofSize: size, weight: weight)
                while font.pointSize > 14 && string.size(withAttributes: [.font: font]).width > width {
                    font = UIFont.systemFont(ofSize: font.pointSize - 1, weight: weight)
                }
                let paragraph = NSMutableParagraphStyle()
                paragraph.alignment = alignment
                paragraph.lineBreakMode = .byClipping
                string.draw(in: CGRect(x: x, y: y, width: width, height: font.lineHeight + 6),
                            withAttributes: [.font: font, .foregroundColor: color, .paragraphStyle: paragraph])
            }
            func panel(_ rect: CGRect, color: UIColor, border: Bool = false) {
                let box = UIBezierPath(roundedRect: rect, cornerRadius: 22)
                color.setFill(); box.fill()
                if border { line.setStroke(); box.lineWidth = 2; box.stroke() }
            }
            func rule(_ y: CGFloat, x: CGFloat, width: CGFloat) {
                cg.setStrokeColor(line.cgColor); cg.setLineWidth(2)
                cg.beginPath(); cg.move(to: CGPoint(x: x, y: y)); cg.addLine(to: CGPoint(x: x + width, y: y)); cg.strokePath()
            }
            text("RUN ANALYTICS  /  YEAR IN REVIEW", y: top, size: 29, weight: .heavy, color: accent)
            text(content.recap.period.uppercased(), y: top + 44, size: 23, weight: .semibold, color: muted)
            rule(top + 84, x: margin, width: safeWidth)

            let heroY = top + 111
            let hasDetails = !sections.isEmpty || !chart.isEmpty
            let heroHeight: CGFloat = stories ? (sections.isEmpty ? 374 : 304) : (sections.isEmpty ? 297 : 258)
            let artWidth = safeWidth * 0.36
            let numberWidth = hasDetails ? safeWidth - artWidth - 22 : safeWidth
            if hasDetails {
                drawArtwork(in: CGRect(x: margin + safeWidth - artWidth, y: heroY, width: artWidth, height: heroHeight))
            }
            let hasDistance = content.recap.distanceMeters.isFinite && content.recap.distanceMeters > 0
            let hero = hasDistance ? content.recap.scaledDistance(content.recap.distanceMeters)
                .formatted(.number.precision(.fractionLength(0...1))) : content.recap.runCount.formatted()
            text("THE RUNNING EDITION", y: heroY + 6, width: numberWidth, size: 28, weight: .heavy, color: muted)
            text(hero, y: heroY + 42, width: numberWidth, size: 132, weight: .black, color: accent)
            text(hasDistance ? (content.recap.miles ? "MILES RUN" : "KILOMETERS RUN") : "RUNS LOGGED",
                 y: heroY + 191, width: numberWidth, size: 27, weight: .heavy)
            text(content.headline, y: heroY + 226, width: numberWidth, size: 32, weight: .semibold, color: muted)

            let statsY = heroY + (hasDetails ? heroHeight : 270) + 22
            let tileHeight: CGFloat = stories ? 138 : 125
            var stats = [(content.recap.runCount.formatted(), "RUNS", ""), (content.recap.activeDays.formatted(), "ACTIVE DAYS", "")]
            if let time = content.timeOnFeet { stats.append((time, "TIME ON FEET", "Run Analytics only")) }
            if let climb = content.climb {
                let equivalent = content.recap.everest(climb).map { "≈ " + $0 } ?? ""
                stats.append((content.recap.climbDistance(climb), content.climbLabel.uppercased(), equivalent))
            }
            let gap: CGFloat = 14
            let column = (safeWidth - gap * CGFloat(stats.count - 1)) / CGFloat(stats.count)
            for (index, stat) in stats.enumerated() {
                let x = margin + CGFloat(index) * (column + gap)
                panel(CGRect(x: x, y: statsY, width: column, height: tileHeight), color: tint)
                text(stat.1, x: x + 16, y: statsY + 16, width: column - 32, size: 23, weight: .heavy, color: accent)
                text(stat.0, x: x + 16, y: statsY + 47, width: column - 32, size: 43, weight: .heavy)
                if !stat.2.isEmpty { text(stat.2, x: x + 16, y: statsY + 96, width: column - 32, size: 22, color: muted) }
            }
            var nextY = statsY + tileHeight + 28
            if !sections.isEmpty {
                text("HIGHLIGHTS FROM RUN ANALYTICS RECORDINGS", y: nextY, size: 24, weight: .heavy, color: accent)
                nextY += 42
                let rowHeight: CGFloat = stories ? (chart.isEmpty ? 76 : 60) : (chart.isEmpty ? 58 : 44)
                let cardHeight = 74 + CGFloat(sections.map { $0.1.count }.max() ?? 0) * rowHeight
                let width = (safeWidth - gap * CGFloat(sections.count - 1)) / CGFloat(sections.count)
                for (index, section) in sections.enumerated() {
                    let x = margin + CGFloat(index) * (width + gap)
                    panel(CGRect(x: x, y: nextY, width: width, height: cardHeight), color: UIColor.white, border: true)
                    text(section.0, x: x + 20, y: nextY + 16, width: width - 40, size: 33, weight: .heavy)
                    let labelWidth = (width - 43) * 0.57
                    for (lineIndex, stat) in section.1.enumerated() {
                        let y = nextY + 68 + CGFloat(lineIndex) * rowHeight
                        text(stat.label, x: x + 20, y: y + 3, width: labelWidth, size: 24, weight: .medium, color: muted)
                        text(stat.value, x: x + 24 + labelWidth, y: y, width: width - labelWidth - 43,
                             size: 28, weight: .heavy, alignment: .right)
                        if lineIndex < section.1.count - 1 { rule(y + rowHeight - 6, x: x + 20, width: width - 40) }
                    }
                }
                nextY += cardHeight + 22
            }
            if !chart.isEmpty {
                let chartY = nextY
                let chartHeight: CGFloat = stories ? (sections.isEmpty ? 311 : 193) : (sections.isEmpty ? 225 : 172)
                panel(CGRect(x: margin, y: chartY, width: safeWidth, height: chartHeight), color: tint)
                text("DISTANCE BY MONTH", x: margin + 21, y: chartY + 13, width: 390, size: 24, weight: .heavy)
                let count = content.recap.story?.shareableMileage?.runCount ?? 0
                text("RUN ANALYTICS RECORDINGS · \(count) RUNS", x: margin + 405, y: chartY + 15,
                     width: safeWidth - 426, size: 20, color: accent, alignment: .right)
                let innerWidth = safeWidth - 44, left = margin + 22, baseline = chartY + chartHeight - 38
                let barArea = chartHeight - 95
                let peak = max(chart.map(\.distanceMeters).max() ?? 0, 1)
                for y in [baseline, baseline - barArea / 2, baseline - barArea] { rule(y, x: left, width: innerWidth) }
                let slot = innerWidth / CGFloat(chart.count)
                for (index, month) in chart.enumerated() {
                    let x = left + slot * CGFloat(index)
                    let barHeight = CGFloat(month.distanceMeters / peak) * barArea
                    if barHeight > 0 {
                        (month.distanceMeters == peak ? accent : UIColor(cgColor: ReviewFilmPalette.apricot)).setFill()
                        let rect = CGRect(x: x + slot * 0.22, y: baseline - barHeight, width: slot * 0.56, height: barHeight)
                        UIBezierPath(roundedRect: rect, cornerRadius: min(6, barHeight / 2)).fill()
                    }
                    text(monthLabel(month.month).uppercased(), x: x, y: baseline + 8, width: slot, size: 19, alignment: .center)
                }
            } else if !hasDetails {
                drawArtwork(in: CGRect(x: margin, y: nextY, width: safeWidth, height: footer - nextY - 32))
            }
            rule(footer, x: margin, width: safeWidth)
            text("AITRACKER.RUN", y: footer + 14, size: 24, weight: .heavy, color: accent)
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
    @State private var renderedSelection = ""
    @State private var climbText = ""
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
                        } else if !failed {
                            ProgressView("Preparing your poster…").frame(maxWidth: .infinity)
                        }
                    }.padding(20).frame(maxWidth: 880).frame(maxWidth: .infinity)
                }
            }
            .background(RunDesign.canvas)
            .navigationTitle("Your running poster").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() }.accessibilityIdentifier("review-poster-done") } }
        }
        .task(id: "\(selection):\(attempt)") {
            failed = false
            let requested = selection
            guard !Task.isCancelled else { return }
            if let rendered = ReviewPosterRenderer.render(content, artwork: artwork, format: format),
               let png = rendered.pngData() {
                preview = rendered
                share = ReviewPNGShare(data: png)
                renderedSelection = requested
            } else { preview = nil; share = nil; failed = true }
        }
    }
    private var selection: String { "\(format.rawValue):\(artwork.rawValue):\(climbText)" }
    private var content: ReviewPosterContent {
        let entered = Double(climbText.replacingOccurrences(of: ",", with: ".")).map { $0 * (recap.miles ? 0.3048 : 1) }
        return ReviewPosterContent(recap: recap, enteredClimb: entered)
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
            if (recap.story?.milestones?.ownClimb?.meters ?? 0) <= 0 {
                DisclosureGroup("Add your own climb total") {
                    TextField("Climb gain (\(recap.miles ? "ft" : "m"))", text: $climbText)
                        .keyboardType(.decimalPad).textFieldStyle(.roundedBorder).frame(minHeight: 44)
                    Text("Shown as self-reported on the poster; never saved to your account.").font(.footnote).foregroundStyle(.secondary)
                }.frame(minHeight: 44)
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
