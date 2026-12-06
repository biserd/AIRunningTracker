import AVFoundation
import AVKit
import AudioToolbox
import CoreGraphics
import CoreText
import CoreTransferable
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Export colors follow the site's cream paper, clay track and warm charcoal, independent of device appearance.
enum ReviewFilmPalette {
    private static func srgb(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat) -> CGColor {
        CGColor(red: r / 255, green: g / 255, blue: b / 255, alpha: 1)
    }
    static let paper = srgb(255, 247, 237)
    static let clay = srgb(194, 65, 12)
    static let rust = srgb(154, 52, 18)
    static let ink = srgb(45, 38, 33)
    static let muted = srgb(91, 75, 64)
    static let apricot = srgb(244, 178, 133)
    static let line = srgb(237, 206, 182)
    static let tint = srgb(252, 235, 218)
}

/// The encoder receives this allowlisted snapshot only: no source IDs, dates of runs, titles,
/// health, precise location, exported files from providers, or all-source monthly data.
struct ReviewReelContent: Sendable {
    struct Bar: Sendable {
        let month: Int
        let value: Double
    }
    let period, number, numberLabel, active, secondaryTitle, secondaryValue, secondaryLabel, closingValue, closingLabel: String
    let year: Int
    let bars: [Bar]
    let peak: Int?

    init(recap: NativeYearInReview) {
        let poster = ReviewPosterContent(recap: recap)
        year = recap.year
        period = recap.inProgress ? "\(recap.year) SO FAR" : "\(recap.year) YEAR IN REVIEW"
        let hasDistance = recap.distanceMeters.isFinite && recap.distanceMeters > 0
        number = hasDistance ? recap.scaledDistance(recap.distanceMeters).formatted(.number.precision(.fractionLength(0...1))) :
            recap.runCount.formatted()
        numberLabel = hasDistance ? (recap.miles ? "miles run" : "kilometers run") : (recap.runCount == 1 ? "run logged" : "runs logged")
        active = recap.activeDays == 1 ? "You showed up on 1 day." : "You showed up on \(recap.activeDays.formatted()) days."
        bars = poster.mileage.map { Bar(month: $0.month, value: $0.distanceMeters) }
        let strongest = poster.mileage.max { $0.distanceMeters < $1.distanceMeters }
        peak = strongest?.month
        if let strongest {
            secondaryTitle = monthLabel(strongest.month, full: true)
            secondaryValue = recap.distance(strongest.distanceMeters)
            secondaryLabel = "RUNANALYTICS RECORDINGS"
        } else {
            secondaryTitle = "Run by run."
            secondaryValue = recap.runCount == 1 ? "1 run" : "\(recap.runCount.formatted()) runs"
            secondaryLabel = "SAVED THIS YEAR"
        }
        if let streak = recap.story?.shareableWeeks?.longest.length, streak > 0, streak <= 54 {
            closingValue = streak == 1 ? "1 week" : "\(streak) weeks"
            closingLabel = "STREAK · RUNANALYTICS RECORDINGS"
        } else if recap.movingSeconds > 0 {
            closingValue = ReviewDates.duration(recap.movingSeconds)
            closingLabel = "TIME ON FEET"
        } else {
            closingValue = "\(recap.activeDays.formatted())"
            closingLabel = recap.activeDays == 1 ? "ACTIVE DAY" : "ACTIVE DAYS"
        }
    }

    var accessibleSummary: String {
        "\(period). \(number) \(numberLabel). \(active) \(secondaryTitle): \(secondaryValue), \(secondaryLabel). \(closingValue), \(closingLabel)."
    }
}

/// Deterministic 9:16 composition for a file, not a capture of the app interface.
enum ReviewReelFrames {
    static let canvas = CGSize(width: 360, height: 640)
    static let width = 1080, height = 1920, fps: Int32 = 30, duration = 12
    static var frameCount: Int { duration * Int(fps) }
    private typealias P = ReviewFilmPalette
    private static let margin: CGFloat = 30
    private static let fonts: NSCache<NSString, CTFont> = {
        let cache = NSCache<NSString, CTFont>()
        cache.countLimit = 40
        return cache
    }()

    static func systemFont(size: CGFloat, emphasized: Bool) -> CTFont {
        let key = "\(size):\(emphasized)" as NSString
        if let cached = fonts.object(forKey: key) { return cached }
        // UIFont's private .SFUI-* PostScript names cannot be reopened by name.
        let font = CTFontCreateUIFontForLanguage(emphasized ? .emphasizedSystem : .system, size, nil) ??
            CTFontCreateWithName((emphasized ? "HelveticaNeue-Bold" : "HelveticaNeue") as CFString, size, nil)
        fonts.setObject(font, forKey: key)
        return font
    }

    /// Hold each composition still after its reveal. The writer can reuse these
    /// immutable frames while delivering the same real 30 fps output.
    static func drawingFrame(_ frame: Int, reduceMotion: Bool) -> Int {
        let sceneLength = Int(fps) * 4
        let first = frame / sceneLength * sceneLength
        if reduceMotion { return first + Int(fps) }
        let elapsed = frame - first
        let hold = Int(fps) * 6 / 5
        let transition = Int(fps) * 362 / 100
        return elapsed > hold && elapsed <= transition ? first + hold : frame
    }

    static func draw(_ content: ReviewReelContent, frame: Int, reduceMotion: Bool, into context: CGContext) {
        let seconds = Double(frame % frameCount) / Double(fps)
        let scene = min(2, Int(seconds / 4))
        let t = seconds - Double(scene * 4)
        plate(content, scene: scene, t: t, reduced: reduceMotion, into: context)
        // Match the final frame with the opening for a clean repeat; no sweeping
        // motion or fades are necessary for the Reduce Motion version.
        if !reduceMotion, t > 3.62 {
            let mix = ease((t - 3.62) / 0.38)
            context.saveGState()
            context.setAlpha(mix)
            context.beginTransparencyLayer(auxiliaryInfo: nil)
            plate(content, scene: (scene + 1) % 3, t: 0, reduced: false, into: context)
            context.endTransparencyLayer()
            context.restoreGState()
        }
    }

    private static func plate(_ item: ReviewReelContent, scene: Int, t: Double, reduced: Bool, into ctx: CGContext) {
        let speed = reduced ? 1 : ease(t / 0.76)
        fill(CGRect(origin: .zero, size: canvas), scene == 1 ? P.tint : P.paper, ctx)
        let plateSize: CGFloat = 300
        if scene == 0 {
            lanes(center: CGPoint(x: 187, y: 191), angle: -0.63, phase: t, reduced: reduced, opacity: 1, ctx)
            label("A YEAR IN MOTION", 30, 331, 12, P.rust, ctx, weight: .heavy)
            label(item.number, 30, 398, 71, P.ink, ctx, width: plateSize, weight: .heavy)
            label(item.numberLabel, 30, 441, 30, P.ink, ctx, weight: .bold)
            label(item.active, 30, 477, 16, P.muted, ctx, weight: .medium)
        } else if scene == 1 {
            label(item.peak == nil ? "THE RUNS THAT ADDED UP" : "PEAK MONTH", 30, 166, 12, P.rust, ctx, weight: .heavy)
            label(item.secondaryTitle, 30, 222, 49, P.ink, ctx, width: plateSize, weight: .heavy)
            label(item.secondaryValue, 30, 263, 27, P.rust, ctx, weight: .bold)
            if item.bars.isEmpty {
                lanes(center: CGPoint(x: 182, y: 400), angle: -0.18, phase: t, reduced: reduced, opacity: 0.78, ctx)
            } else {
                chart(item, at: speed, ctx)
            }
            label(item.secondaryLabel, 30, 494, 11, P.muted, ctx, weight: .bold)
        } else {
            lanes(center: CGPoint(x: 203, y: 414), angle: -0.62, phase: t, reduced: reduced, opacity: 0.55, ctx)
            label("FINAL LAP", 30, 165, 12, P.rust, ctx, weight: .heavy)
            label("See you", 30, 230, 57, P.ink, ctx, weight: .heavy)
            label("out there.", 30, 287, 57, P.ink, ctx, weight: .heavy)
            label("Here’s to the next one.", 30, 318, 16, P.muted, ctx, weight: .medium)
            fill(CGRect(x: 30, y: 359, width: 300, height: 80), P.tint, ctx, radius: 13)
            label(item.closingValue, 45, 394, 27, P.rust, ctx, weight: .heavy)
            label(item.closingLabel, 45, 420, 10, P.muted, ctx, width: 270, weight: .bold)
        }
        // Safe positioning keeps essentials away from overlaid social controls.
        label("aitracker.run", 30, 91, 17, P.ink, ctx, weight: .heavy)
        label("0\(scene + 1) / 03", 279, 89, 11, P.rust, ctx, width: 54, weight: .bold)
        label(item.period, 30, 548, 10, P.muted, ctx, width: 195, weight: .bold)
        for index in 0..<3 {
            fill(CGRect(x: 268 + 21 * index, y: 543, width: 17, height: 3),
                 index <= scene ? P.clay : P.line, ctx, radius: 1.5)
        }
    }

    private static func ease(_ value: Double) -> CGFloat {
        let x = min(1, max(0, value))
        return CGFloat(x * x * (3 - 2 * x))
    }

    private static func chart(_ item: ReviewReelContent, at progress: CGFloat, _ ctx: CGContext) {
        let largest = max(1, item.bars.map(\.value).max() ?? 0)
        let base: CGFloat = 448, column: CGFloat = 25
        fill(CGRect(x: 30, y: base, width: 300, height: 1), P.line, ctx)
        for bar in item.bars {
            let left = margin + column * CGFloat(bar.month - 1)
            let height = CGFloat(bar.value / largest) * 149 * progress
            let peak = bar.month == item.peak
            if height > 0.5 {
                fill(CGRect(x: left + 2, y: base - height, width: column - 5, height: height),
                     peak ? P.clay : P.apricot, ctx, radius: 3)
            }
            if [1, 4, 7, 10, 12].contains(bar.month) {
                label(monthLabel(bar.month).uppercased(), left + 2, base + 19, 9, P.muted, ctx, width: column - 2, weight: .bold)
            }
        }
    }

    private static func lanes(center: CGPoint, angle: CGFloat, phase: Double, reduced: Bool, opacity: CGFloat, _ ctx: CGContext) {
        ctx.saveGState()
        defer { ctx.restoreGState() }
        ctx.translateBy(x: center.x, y: center.y)
        ctx.rotate(by: angle)
        ctx.setAlpha(opacity)
        for lane in 0..<6 {
            let inset = CGFloat(lane) * 9
            let bounds = CGRect(x: -161 + inset, y: -83 + inset, width: 322 - inset * 2, height: 166 - inset * 2)
            let path = CGPath(roundedRect: bounds, cornerWidth: bounds.height / 2, cornerHeight: bounds.height / 2, transform: nil)
            ctx.setStrokeColor(lane == 1 ? P.apricot : P.line)
            ctx.setLineWidth(lane == 1 ? 2.8 : 1.4)
            ctx.addPath(path)
            ctx.strokePath()
            if lane == 1 {
                ctx.saveGState()
                ctx.setStrokeColor(P.clay)
                ctx.setLineCap(.round)
                ctx.setLineWidth(3.3)
                if !reduced { ctx.setLineDash(phase: CGFloat(-phase * 107), lengths: [116, 180]) }
                ctx.addPath(path)
                ctx.strokePath()
                ctx.restoreGState()
            }
        }
    }

    private static func fill(_ rect: CGRect, _ color: CGColor, _ ctx: CGContext, radius: CGFloat = 0) {
        ctx.setFillColor(color)
        if radius > 0 {
            ctx.addPath(CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil))
            ctx.fillPath()
        } else { ctx.fill(rect) }
    }

    private static func label(_ text: String, _ x: CGFloat, _ baseline: CGFloat, _ size: CGFloat, _ color: CGColor,
                              _ ctx: CGContext, width: CGFloat = 300, weight: UIFont.Weight) {
        let font = systemFont(size: size, emphasized: weight.rawValue >= UIFont.Weight.bold.rawValue)
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [
            NSAttributedString.Key(kCTFontAttributeName as String): font,
            NSAttributedString.Key(kCTForegroundColorAttributeName as String): color
        ]))
        let measured = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
        ctx.saveGState()
        ctx.textMatrix = CGAffineTransform(scaleX: min(1, width / max(1, measured)), y: -1)
        ctx.textPosition = CGPoint(x: x, y: baseline)
        CTLineDraw(line, ctx)
        ctx.restoreGState()
    }
}

struct ReviewMovie: Transferable {
    let url: URL
    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .mpeg4Movie) { movie in SentTransferredFile(movie.url) }
    }
}

enum ReviewReelEncoder {
    private enum Failure: Error { case setup, frame, writer, timeout }

    static func encode(_ content: ReviewReelContent, reduceMotion: Bool, includeSound: Bool = false,
                       progress: @Sendable (Double) async -> Void = { _ in }) async throws -> URL {
        let width = ReviewReelFrames.width, height = ReviewReelFrames.height, fps = ReviewReelFrames.fps
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("RunAnalyticsRecapReels", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        cleanExpired(in: dir)
        let output = dir.appendingPathComponent("run-analytics-\(content.year)-\(UUID().uuidString).mp4")
        let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: width, AVVideoHeightKey: height,
            AVVideoColorPropertiesKey: [
                AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
                AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
                AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2
            ],
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: 6_000_000, AVVideoExpectedSourceFrameRateKey: Int(fps),
                AVVideoMaxKeyFrameIntervalKey: Int(fps) * 2,
                AVVideoAllowFrameReorderingKey: false
            ]
        ])
        input.expectsMediaDataInRealTime = false
        let adapter = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
            kCVPixelBufferCGImageCompatibilityKey as String: true,
            kCVPixelBufferCGBitmapContextCompatibilityKey as String: true
        ])
        // Sharing a local file does not need a post-encode pass to relocate the MP4 index.
        writer.shouldOptimizeForNetworkUse = false
        writer.metadata = []
        var finished = false
        defer {
            if !finished {
                if writer.status == .writing { writer.cancelWriting() }
                try? FileManager.default.removeItem(at: output)
            }
        }
        guard writer.canAdd(input) else { throw Failure.setup }
        writer.add(input)
        let audio: (input: AVAssetWriterInput, soundtrack: ReviewReelSound)?
        if includeSound {
            guard let soundtrack = ReviewReelSound() else { throw Failure.setup }
            let audioInput = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: Int(ReviewReelSound.rate),
                AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 96_000
            ], sourceFormatHint: soundtrack.format)
            guard writer.canAdd(audioInput) else { throw Failure.setup }
            writer.add(audioInput)
            audio = (audioInput, soundtrack)
        } else { audio = nil }
        guard writer.startWriting() else { throw writer.error ?? Failure.writer }
        writer.startSession(atSourceTime: .zero)
        guard let pool = adapter.pixelBufferPool, let space = CGColorSpace(name: CGColorSpace.sRGB) else { throw Failure.setup }
        let deadline = ContinuousClock.now + .seconds(85)
        let frameCount = ReviewReelFrames.frameCount
        let audioSamples = includeSound ? ReviewReelFrames.duration * Int(ReviewReelSound.rate) : 0
        var frame = 0, sample = 0
        var lastDrawn: (index: Int, buffer: CVPixelBuffer)?
        // Feed whichever input is ready. Waiting for audio can require draining
        // video first (and vice versa), especially under simulator load.
        while frame < frameCount || sample < audioSamples {
            try Task.checkCancellation()
            guard writer.status == .writing else { throw writer.error ?? Failure.writer }
            guard ContinuousClock.now < deadline else { throw Failure.timeout }
            var advanced = false
            if let audio, sample < audioSamples, audio.input.isReadyForMoreMediaData {
                guard let pcm = audio.soundtrack.sampleBuffer(start: sample), audio.input.append(pcm) else {
                    throw writer.error ?? Failure.frame
                }
                sample += ReviewReelSound.chunk
                if sample == audioSamples { audio.input.markAsFinished() }
                advanced = true
            }
            if frame < frameCount, input.isReadyForMoreMediaData {
                let drawing = ReviewReelFrames.drawingFrame(frame, reduceMotion: reduceMotion)
                let buffer: CVPixelBuffer
                if let lastDrawn, lastDrawn.index == drawing {
                    buffer = lastDrawn.buffer
                } else {
                    buffer = try makeFrame(drawing, content: content, reduced: reduceMotion, pool: pool, space: space)
                    lastDrawn = (drawing, buffer)
                }
                guard adapter.append(buffer, withPresentationTime: CMTime(value: Int64(frame), timescale: fps)) else {
                    throw writer.error ?? Failure.writer
                }
                frame += 1
                if frame == frameCount { input.markAsFinished() }
                if frame % 15 == 0, frame < frameCount { await progress(Double(frame) / Double(frameCount)) }
                advanced = true
            }
            if !advanced { try await Task.sleep(for: .milliseconds(6)) }
        }
        writer.endSession(atSourceTime: CMTime(value: Int64(frameCount), timescale: fps))
        await writer.finishWriting()
        try Task.checkCancellation()
        guard writer.status == .completed else { throw writer.error ?? Failure.writer }
        finished = true
        await progress(1)
        return output
    }

    private static func makeFrame(_ frame: Int, content: ReviewReelContent, reduced: Bool,
                                  pool: CVPixelBufferPool, space: CGColorSpace) throws -> CVPixelBuffer {
        try autoreleasepool {
            let width = ReviewReelFrames.width, height = ReviewReelFrames.height
            var fresh: CVPixelBuffer?
            guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &fresh) == kCVReturnSuccess, let buffer = fresh,
                  CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess else { throw Failure.frame }
            defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
            let bitmap = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
            guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height,
                bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: space, bitmapInfo: bitmap) else {
                throw Failure.frame
            }
            context.translateBy(x: 0, y: CGFloat(height))
            context.scaleBy(x: CGFloat(width) / ReviewReelFrames.canvas.width, y: -CGFloat(height) / ReviewReelFrames.canvas.height)
            ReviewReelFrames.draw(content, frame: frame, reduceMotion: reduced, into: context)
            return buffer
        }
    }

    private static func cleanExpired(in dir: URL) {
        let key = URLResourceKey.contentModificationDateKey
        let cutoff = Date().addingTimeInterval(-86_400)
        for file in (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [key])) ?? [] {
            guard file.pathExtension == "mp4", file.lastPathComponent.hasPrefix("run-analytics-"),
                  let date = try? file.resourceValues(forKeys: [key]).contentModificationDate, date < cutoff else { continue }
            try? FileManager.default.removeItem(at: file)
        }
    }
}

struct ReviewReelView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    let content: ReviewReelContent
    @State private var player: AVPlayer?
    @State private var movie: ReviewMovie?
    @State private var progress = 0.0
    @State private var failed = false
    @State private var attempt = 0
    @State private var includesSound = false
    @State private var completedKey: String?

    private var renderKey: String { "\(attempt):\(reduceMotion):\(includesSound)" }

    var body: some View {
        NavigationStack {
            GeometryReader { geometry in
                let wide = geometry.size.width >= 540 && !typeSize.isAccessibilitySize
                let layout = wide ? AnyLayout(HStackLayout(alignment: .center, spacing: 24)) :
                    AnyLayout(VStackLayout(alignment: .leading, spacing: 16))
                ScrollView {
                    layout {
                        if wide { preview.frame(maxWidth: 232) }
                        VStack(alignment: .leading, spacing: 12) {
                            Text("A Year in Motion").font(.title2.bold()).accessibilityAddTraits(.isHeader)
                            Text("12 seconds · Vertical video").font(.subheadline).foregroundStyle(.secondary)
                            Text("Just your highlights. No routes, start locations or GPS data.")
                                .font(.subheadline).foregroundStyle(.secondary)
                            actions
                            if !wide { preview }
                            Toggle("Add sound effects", isOn: $includesSound)
                                .frame(minHeight: RunDesign.minimumTarget)
                                .accessibilityIdentifier("review-reel-sound")
                            DisclosureGroup("Reel summary") { Text(content.accessibleSummary).padding(.vertical, 6) }
                                .frame(minHeight: RunDesign.minimumTarget)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(20).frame(maxWidth: 860).frame(maxWidth: .infinity)
                }
            }
            .background(RunDesign.canvas)
            .navigationTitle("Your running reel").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }.accessibilityIdentifier("review-reel-done")
                }
            }
        }
        .task(id: renderKey) {
            let requested = renderKey
            let sound = includesSound
            player?.pause()
            player = nil; movie = nil; failed = false; progress = 0; completedKey = nil
            do {
                let url = try await ReviewReelEncoder.encode(content, reduceMotion: reduceMotion, includeSound: sound) { value in
                    await MainActor.run { if renderKey == requested { progress = value } }
                }
                guard !Task.isCancelled, requested == renderKey else { return }
                let preview = AVPlayer(url: url)
                preview.isMuted = !sound
                player = preview
                movie = ReviewMovie(url: url)
                completedKey = requested
            } catch {
                if !Task.isCancelled && renderKey == requested { failed = true }
            }
        }
        .onDisappear { player?.pause() }
    }

    private var preview: some View {
        Group {
            if let player, completedKey == renderKey {
                VideoPlayer(player: player).accessibilityLabel("Reel preview")
                    .accessibilityIdentifier("review-reel-player")
            } else {
                Canvas { context, size in
                    context.withCGContext { cg in
                        cg.scaleBy(x: size.width / ReviewReelFrames.canvas.width, y: size.height / ReviewReelFrames.canvas.height)
                        ReviewReelFrames.draw(content, frame: 0, reduceMotion: true, into: cg)
                    }
                }.accessibilityHidden(true)
            }
        }
        .aspectRatio(9 / 16.0, contentMode: .fit)
        .frame(maxWidth: 270).frame(maxWidth: .infinity)
        .clipShape(RoundedRectangle(cornerRadius: RunDesign.radius))
    }

    @ViewBuilder private var actions: some View {
        if let movie, completedKey == renderKey {
            ShareLink(item: movie, preview: SharePreview("Run Analytics · Year in Review")) {
                Label("Share reel", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity, minHeight: RunDesign.minimumTarget)
            }.buttonStyle(.borderedProminent).tint(RunDesign.action).accessibilityIdentifier("review-reel-share")
        } else if failed {
            Text("The reel couldn’t be generated. Your recap and poster are still available.")
                .font(.footnote).foregroundStyle(.secondary)
            Button("Try again") { attempt += 1 }.buttonStyle(.bordered).frame(minHeight: RunDesign.minimumTarget)
        } else {
            ProgressView("Making your reel…", value: progress)
                .accessibilityIdentifier("review-reel-progress")
        }
    }
}
