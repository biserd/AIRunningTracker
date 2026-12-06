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
        if let climb { description += " \(climbLabel): \(recap.climbDistance(climb))." }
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
        let margin: CGFloat = 88, safeWidth = size.width - 2 * margin
        let stories = format == .stories, branded = artwork == .track, accent = artwork.tint
        let ink = branded ? UIColor(cgColor: ReviewFilmPalette.ink) : UIColor(white: 0.98, alpha: 1)
        let line = branded ? UIColor(cgColor: ReviewFilmPalette.line) : UIColor.white.withAlphaComponent(0.24)
        let chart = content.mileage
        return renderer.image { context in
            let cg = context.cgContext
            let top: CGFloat = stories ? (branded ? 189 : 244) : (branded ? 79 : 114)
            let bottom: CGFloat = chart.isEmpty ? (stories ? 1400 : 952) : (stories ? 1290 : 831)
            cg.setFillColor(branded ? ReviewFilmPalette.paper : UIColor.black.cgColor)
            cg.fill(CGRect(origin: .zero, size: size))
            if branded {
                let box = CGRect(x: margin, y: top + 365, width: safeWidth, height: bottom - top - 404)
                let scale = min(box.width / image.size.width, box.height / image.size.height)
                let drawSize = CGSize(width: image.size.width * scale, height: image.size.height * scale)
                UIColor(cgColor: ReviewFilmPalette.tint).setFill()
                UIBezierPath(roundedRect: box, cornerRadius: 18).fill()
                image.draw(in: CGRect(x: box.midX - drawSize.width / 2, y: box.midY - drawSize.height / 2,
                                      width: drawSize.width, height: drawSize.height))
            } else {
                let scale = max(size.width / image.size.width, size.height / image.size.height)
                let drawSize = CGSize(width: image.size.width * scale, height: image.size.height * scale)
                image.draw(in: CGRect(x: (size.width - drawSize.width) * artwork.crop,
                                      y: (size.height - drawSize.height) * 0.5, width: drawSize.width, height: drawSize.height))
                let colors = [0.65, 0.29, 0.02, 0.47, 0.96].map { UIColor(white: 0.03, alpha: $0).cgColor }
                if let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray,
                                             locations: [0, 0.36, 0.54, 0.74, 1]) {
                    cg.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
                }
            }
            func text(_ value: String, x suppliedX: CGFloat? = nil, y: CGFloat, width suppliedWidth: CGFloat? = nil, size: CGFloat,
                      weight: UIFont.Weight = .bold, color suppliedColor: UIColor? = nil, centered: Bool = false) {
                let x = suppliedX ?? margin, width = suppliedWidth ?? safeWidth, color = suppliedColor ?? ink
                let string = value as NSString
                var font = UIFont.systemFont(ofSize: size, weight: weight)
                while font.pointSize > 14 && string.size(withAttributes: [.font: font]).width > width {
                    font = UIFont.systemFont(ofSize: font.pointSize - 1, weight: weight)
                }
                let paragraph = NSMutableParagraphStyle()
                paragraph.alignment = centered ? .center : .left
                paragraph.lineBreakMode = .byClipping
                string.draw(in: CGRect(x: x, y: y, width: width, height: font.lineHeight + 6),
                            withAttributes: [.font: font, .foregroundColor: color, .paragraphStyle: paragraph])
            }
            text("RUN ANALYTICS / YEAR IN REVIEW", y: top, size: 31, weight: .heavy, color: accent)
            text(content.recap.period.uppercased(), y: top + 47, size: 27, weight: .semibold)
            let words = content.headline.uppercased().split(separator: " ")
            var lines = [content.headline.uppercased()]
            let titleFont = UIFont.systemFont(ofSize: 104, weight: .black)
            func width(of line: String) -> CGFloat { (line as NSString).size(withAttributes: [.font: titleFont]).width }
            if width(of: lines[0]) > safeWidth && words.count > 1 {
                let splits = (1..<words.count).map { [words.prefix($0).joined(separator: " "), words.dropFirst($0).joined(separator: " ")] }
                if let balanced = splits.min(by: { max(width(of: $0[0]), width(of: $0[1])) < max(width(of: $1[0]), width(of: $1[1])) }) {
                    lines = balanced
                }
            }
            for (i, line) in lines.enumerated() { text(line, y: top + 119 + CGFloat(i) * 105, size: 104, weight: .black) }
            text(content.recap.distanceMeters > 0 ? "TOTAL DISTANCE" : "RUNS LOGGED", y: bottom, size: 28, color: accent)
            let total = content.recap.distanceMeters > 0 ? content.recap.distance(content.recap.distanceMeters) : content.recap.runCount.formatted()
            text(total, y: bottom + 26, size: chart.isEmpty ? 119 : 98, weight: .black)
            let statsY = bottom + (chart.isEmpty ? 157 : 135)
            var stats = [(content.recap.runCount.formatted(), "RUNS", ""), (content.recap.activeDays.formatted(), "ACTIVE DAYS", "")]
            if let climb = content.climb {
                let height = content.recap.everest(climb)
                stats.append((height.map { "≈ " + $0 } ?? content.recap.climbDistance(climb),
                              content.climbLabel.uppercased(), height == nil ? "" : content.recap.climbDistance(climb)))
            }
            let column = safeWidth / CGFloat(stats.count)
            for (index, stat) in stats.enumerated() {
                let x = margin + CGFloat(index) * column
                text(stat.0, x: x, y: statsY, width: column - 15, size: 51, weight: .heavy)
                text(stat.1, x: x, y: statsY + 56, width: column - 15, size: 23, weight: .heavy)
                if !stat.2.isEmpty { text(stat.2, x: x, y: statsY + 84, width: column - 15, size: 21) }
            }
            if !chart.isEmpty {
                let chartY = statsY + 119
                let box = UIBezierPath(roundedRect: CGRect(x: margin, y: chartY, width: safeWidth, height: 170), cornerRadius: 18)
                (branded ? UIColor(cgColor: ReviewFilmPalette.tint) : UIColor(red: 0.075, green: 0.06, blue: 0.09, alpha: 0.94)).setFill()
                box.fill()
                line.setStroke(); box.lineWidth = 2; box.stroke()
                text("DISTANCE BY MONTH", x: margin + 21, y: chartY + 13, width: 350, size: 24, weight: .heavy)
                let count = content.recap.story?.shareableMileage?.runCount ?? 0
                text("RUNANALYTICS RECORDINGS · \(count) RUNS", x: margin + 418, y: chartY + 16, width: 465, size: 20, color: accent)
                let innerWidth = safeWidth - 44, left = margin + 22, baseline = chartY + 127
                let peak = max(chart.map(\.distanceMeters).max() ?? 0, 1)
                cg.setStrokeColor(line.cgColor)
                cg.setLineWidth(1.5)
                for y in [baseline, baseline - 33, baseline - 66] {
                    cg.move(to: CGPoint(x: left, y: y)); cg.addLine(to: CGPoint(x: left + innerWidth, y: y)); cg.strokePath()
                }
                let slot = innerWidth / CGFloat(chart.count)
                for (index, month) in chart.enumerated() {
                    let x = left + slot * CGFloat(index)
                    let barHeight = CGFloat(month.distanceMeters / peak) * 66
                    if barHeight > 0 {
                        cg.setFillColor((month.distanceMeters == peak ? accent :
                            branded ? UIColor(cgColor: ReviewFilmPalette.apricot) : ink.withAlphaComponent(0.63)).cgColor)
                        cg.fill(CGRect(x: x + slot * 0.21, y: baseline - barHeight, width: slot * 0.58, height: barHeight))
                    }
                    text(monthLabel(month.month).uppercased(), x: x, y: baseline + 8, width: slot, size: 19, centered: true)
                }
                text("AITRACKER.RUN", y: chartY + 181, size: 24, color: accent)
            } else {
                text("AITRACKER.RUN", y: statsY + 135, size: 24, color: accent)
            }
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
