import AVFoundation
import AVKit
import CoreGraphics
import CoreText
import CoreTransferable
import Photos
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

/// The owner-only streak is read from the same field as the private recap.
/// A first-party streak may be exported only if it reaches the same length.
struct ReviewReelStreak {
    let weeks: Int
    let isShareable: Bool

    init?(recap: NativeYearInReview) {
        guard let story = recap.story else { return nil }
        let candidates: [Int?] = [story.activity?.longestWeekly?.length, story.longestWeekStreak]
        guard let weeks = candidates.compactMap({ $0 }).first(where: { (1...54).contains($0) }) else { return nil }
        self.weeks = weeks
        isShareable = story.shareableWeeks?.longest.length == weeks
    }

    var duration: String {
        weeks == 1 ? RunCopy.t("1 week") : RunCopy.t("{0} weeks", "\(weeks.formatted())")
    }
}

/// The encoder receives this allowlisted snapshot only: no source IDs, dates of runs, titles,
/// health, precise location, exported files from providers, all-source monthly data,
/// or an imported-data-dependent weekly streak.
struct ReviewReelContent: Sendable {
    struct Bar: Sendable {
        let month: Int
        let value: Double
    }
    struct Closing: Sendable {
        let value, label: String
    }
    let period, number, numberLabel, active, secondaryTitle, secondaryValue, secondaryLabel: String
    let closing: Closing?
    let year: Int
    let bars: [Bar]
    let peak: Int?

    init(recap: NativeYearInReview) {
        let poster = ReviewPosterContent(recap: recap, includeSynced: false)
        year = recap.year
        period = recap.inProgress ? RunCopy.t("{0} SO FAR", "\(recap.year)") : RunCopy.t("{0} YEAR IN REVIEW", "\(recap.year)")
        let hasDistance = recap.distanceMeters.isFinite && recap.distanceMeters > 0
        number = hasDistance ? recap.scaledDistance(recap.distanceMeters).formatted(.number.precision(.fractionLength(0...1))) :
            recap.runCount.formatted()
        numberLabel = hasDistance ? (recap.miles ? RunCopy.t("miles run") : RunCopy.t("kilometers run")) : (recap.runCount == 1 ? RunCopy.t("run logged") : RunCopy.t("runs logged"))
        active = recap.activeDays == 1 ? RunCopy.t("You showed up on 1 day.") : RunCopy.t("You showed up on {0} days.", "\(recap.activeDays.formatted())")
        bars = poster.mileage.map { Bar(month: $0.month, value: $0.distanceMeters) }
        let strongest = poster.mileage.max { $0.distanceMeters < $1.distanceMeters }
        peak = strongest?.month
        if let strongest {
            secondaryTitle = monthLabel(strongest.month, full: true)
            secondaryValue = recap.distance(strongest.distanceMeters)
            secondaryLabel = RunCopy.t("RUNANALYTICS RECORDINGS")
        } else {
            secondaryTitle = RunCopy.t("Run by run.")
            secondaryValue = recap.runCount == 1 ? RunCopy.t("1 run") : RunCopy.t("{0} runs", "\(recap.runCount.formatted())")
            secondaryLabel = RunCopy.t("SAVED THIS YEAR")
        }
        if let streak = ReviewReelStreak(recap: recap) {
            closing = streak.isShareable ? Closing(value: streak.duration, label: RunCopy.t("LONGEST WEEKLY STREAK")) : nil
        } else if recap.movingSeconds > 0 {
            closing = Closing(value: ReviewDates.duration(recap.movingSeconds), label: RunCopy.t("TIME ON FEET"))
        } else {
            closing = Closing(value: recap.activeDays.formatted(), label: recap.activeDays == 1 ? RunCopy.t("ACTIVE DAY") : RunCopy.t("ACTIVE DAYS"))
        }
    }

    var accessibleSummary: String {
        let base = "\(period). \(number) \(numberLabel). \(active) \(secondaryTitle): \(secondaryValue), \(secondaryLabel)."
        return closing.map { base + " \($0.value), \($0.label)." } ?? base
    }
}

/// Deterministic 9:16 composition for a file, not a capture of the app interface.
enum ReviewReelFrames {
    static let canvas = CGSize(width: 360, height: 640)
    static let width = 1080, height = 1920, fps: Int32 = 30, duration = 12
    static let closingCard = CGRect(x: 30, y: 359, width: 300, height: 80)
    static var frameCount: Int { duration * Int(fps) }
    private typealias P = ReviewFilmPalette
    private static let margin: CGFloat = 30
    private static let fonts: NSCache<NSString, CTFont> = {
        let cache = NSCache<NSString, CTFont>()
        cache.countLimit = 40
        return cache
    }()

    static func showsPrivateFinale(at seconds: Double, reduceMotion: Bool) -> Bool {
        seconds >= 8 && seconds < (reduceMotion ? Double(duration) : 11.62)
    }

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
    static func drawingFrame(_ frame: Int, reduceMotion: Bool, hasTrackFootage: Bool = false) -> Int {
        let sceneLength = Int(fps) * 4
        let first = frame / sceneLength * sceneLength
        if reduceMotion { return first + Int(fps) }
        if first == 0, hasTrackFootage, frame <= Int(fps) * 362 / 100 {
            return min(frame / ReviewTrackFootage.frameStride, ReviewTrackFootage.frameCount - 1) * ReviewTrackFootage.frameStride
        }
        let elapsed = frame - first
        let hold = Int(fps) * 6 / 5
        let transition = Int(fps) * 362 / 100
        return elapsed > hold && elapsed <= transition ? first + hold : frame
    }

    static func draw(_ content: ReviewReelContent, frame: Int, reduceMotion: Bool,
                     trackFootage: ReviewTrackFootage? = nil, into context: CGContext) {
        let seconds = Double(frame % frameCount) / Double(fps)
        let scene = min(2, Int(seconds / 4))
        let t = seconds - Double(scene * 4)
        plate(content, scene: scene, t: t, reduced: reduceMotion, trackFootage: trackFootage, into: context)
        // Match the final frame with the opening for a clean repeat; no sweeping
        // motion or fades are necessary for the Reduce Motion version.
        if !reduceMotion, t > 3.62 {
            let mix = ease((t - 3.62) / 0.38)
            context.saveGState()
            context.setAlpha(mix)
            context.beginTransparencyLayer(auxiliaryInfo: nil)
            plate(content, scene: (scene + 1) % 3, t: 0, reduced: false, trackFootage: trackFootage, into: context)
            context.endTransparencyLayer()
            context.restoreGState()
        }
    }

    private static func plate(_ item: ReviewReelContent, scene: Int, t: Double, reduced: Bool,
                              trackFootage: ReviewTrackFootage?, into ctx: CGContext) {
        let speed = reduced ? 1 : ease(t / 0.76)
        fill(CGRect(origin: .zero, size: canvas), scene == 1 ? P.tint : P.paper, ctx)
        let plateSize: CGFloat = 300
        if scene == 0 {
            if !reduced, let trackFootage {
                trackShot(trackFootage.frame(at: Int((t * Double(fps)).rounded())), ctx)
            } else {
                lanes(center: CGPoint(x: 187, y: 191), angle: -0.63, phase: t, reduced: reduced, opacity: 1, ctx)
            }
            label(RunCopy.t("A YEAR IN MOTION"), 30, 331, 12, P.rust, ctx, weight: .heavy)
            label(item.number, 30, 398, 71, P.ink, ctx, width: plateSize, weight: .heavy)
            label(item.numberLabel, 30, 441, 30, P.ink, ctx, weight: .bold)
            label(item.active, 30, 477, 16, P.muted, ctx, weight: .medium)
        } else if scene == 1 {
            label(item.peak == nil ? RunCopy.t("THE RUNS THAT ADDED UP") : RunCopy.t("PEAK MONTH"), 30, 166, 12, P.rust, ctx, weight: .heavy)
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
            label(RunCopy.t("FINAL LAP"), 30, 165, 12, P.rust, ctx, weight: .heavy)
            label(RunCopy.t("See you"), 30, 230, 57, P.ink, ctx, weight: .heavy)
            label(RunCopy.t("out there."), 30, 287, 57, P.ink, ctx, weight: .heavy)
            label(RunCopy.t("Here’s to the next one."), 30, 318, 16, P.muted, ctx, weight: .medium)
            if let closing = item.closing {
                fill(closingCard, P.tint, ctx, radius: 13)
                label(closing.value, 45, 394, 27, P.rust, ctx, weight: .heavy)
                label(closing.label, 45, 420, 10, P.muted, ctx, width: 270, weight: .bold)
            }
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

    private static func trackShot(_ image: CGImage, _ ctx: CGContext) {
        let window = CGRect(x: 30, y: 111, width: 300, height: 196)
        let scale = max(window.width / CGFloat(image.width), window.height / CGFloat(image.height))
        let height = CGFloat(image.height) * scale
        let width = CGFloat(image.width) * scale
        let shot = CGRect(x: window.midX - width / 2, y: window.minY - (height - window.height) * 0.33,
                          width: width, height: height)
        ctx.saveGState()
        ctx.addPath(CGPath(roundedRect: window, cornerWidth: 14, cornerHeight: 14, transform: nil))
        ctx.clip()
        // The local type layout is top-down; turn the image back upright.
        ctx.translateBy(x: 0, y: shot.midY * 2)
        ctx.scaleBy(x: 1, y: -1)
        ctx.interpolationQuality = .medium
        ctx.draw(image, in: shot)
        ctx.restoreGState()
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

enum ReviewReelPhotos {
    enum Result: String, Identifiable {
        case saved, permissionDenied, failed
        var id: Self { self }
        var title: String {
            switch self {
            case .saved: RunCopy.t("Reel saved")
            case .permissionDenied: RunCopy.t("Photos access is off")
            case .failed: RunCopy.t("Couldn’t save the reel")
            }
        }
        var message: String {
            switch self {
            case .saved: RunCopy.t("Open Instagram, create a Reel, and select the video from Photos.")
            case .permissionDenied: RunCopy.t("Allow Run Analytics to add to Photos in Settings, or use Share reel to save it to Files.")
            case .failed: RunCopy.t("Try saving again, or use Share reel to save a copy to Files.")
            }
        }
    }

    static func save(_ movie: ReviewMovie) async -> Result {
        guard movie.url.isFileURL, movie.url.pathExtension.lowercased() == "mp4",
              FileManager.default.isReadableFile(atPath: movie.url.path) else { return .failed }
        var status = PHPhotoLibrary.authorizationStatus(for: .addOnly)
        if status == .notDetermined { status = await PHPhotoLibrary.requestAuthorization(for: .addOnly) }
        guard status == .authorized || status == .limited else { return .permissionDenied }
        let file = movie.url
        do {
            try await PHPhotoLibrary.shared().performChanges {
                let request = PHAssetCreationRequest.forAsset()
                let options = PHAssetResourceCreationOptions()
                // Copy the same validated MP4. Keep the preview and share file intact.
                options.shouldMoveFile = false
                options.originalFilename = RunCopy.t("Run Analytics Year in Review.mp4")
                request.addResource(with: .video, fileURL: file, options: options)
            }
            return .saved
        } catch { return .failed }
    }
}

#if DEBUG && targetEnvironment(simulator)
/// Only the offline UI-test fixture can preserve the files passed to ShareLink
/// for the independent macOS media inspection. Never records UI overlays.
private enum ReviewReelVerification {
    static let enabled = ["--test-standalone", "--test-year-in-review", "--test-capture-reel-exports"]
        .allSatisfy(ProcessInfo.processInfo.arguments.contains)

    static func save(_ file: URL, withSound: Bool) throws {
        let storage = try FileManager.default.url(for: .applicationSupportDirectory,
            in: .userDomainMask, appropriateFor: nil, create: true)
        let directory = storage.appendingPathComponent("ReviewReelVerification", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let name = withSound ? "with-sound.mp4" : "silent.mp4"
        try Data(contentsOf: file).write(to: directory.appendingPathComponent(name), options: .atomic)
    }
}
#endif

enum ReviewReelEncoder {
    private enum Failure: Error { case setup, frame, writer, timeout, soundtrack }

    static func encode(_ content: ReviewReelContent, reduceMotion: Bool,
                       progress: @Sendable (Double) async -> Void = { _ in }) async throws -> URL {
        let trackFootage = reduceMotion ? nil : (try? await ReviewTrackFootage.load())
        try Task.checkCancellation()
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
        // Preview and sharing consume a completed local file. Avoid the extra
        // network-layout rewrite and keep any scratch files in our own folder.
        writer.shouldOptimizeForNetworkUse = false
        writer.directoryForTemporaryFiles = dir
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
        guard writer.startWriting() else { throw writer.error ?? Failure.writer }
        writer.startSession(atSourceTime: .zero)
        guard let pool = adapter.pixelBufferPool, let space = CGColorSpace(name: CGColorSpace.sRGB) else { throw Failure.setup }
        let deadline = ContinuousClock.now + .seconds(85)
        let frameCount = ReviewReelFrames.frameCount
        var lastDrawn: (index: Int, buffer: CVPixelBuffer)?
        for frame in 0..<frameCount {
            while !input.isReadyForMoreMediaData {
                try Task.checkCancellation()
                guard writer.status == .writing else { throw writer.error ?? Failure.writer }
                guard ContinuousClock.now < deadline else { throw Failure.timeout }
                try await Task.sleep(for: .milliseconds(6))
            }
            try Task.checkCancellation()
            let drawing = ReviewReelFrames.drawingFrame(frame, reduceMotion: reduceMotion, hasTrackFootage: trackFootage != nil)
            let buffer: CVPixelBuffer
            if let lastDrawn, lastDrawn.index == drawing {
                buffer = lastDrawn.buffer
            } else {
                buffer = try makeFrame(drawing, content: content, reduced: reduceMotion, trackFootage: trackFootage,
                                       pool: pool, space: space)
                lastDrawn = (drawing, buffer)
            }
            guard adapter.append(buffer, withPresentationTime: CMTime(value: Int64(frame), timescale: fps)) else {
                throw writer.error ?? Failure.writer
            }
            if (frame + 1) % 15 == 0, frame + 1 < frameCount { await progress(Double(frame + 1) / Double(frameCount)) }
        }
        writer.endSession(atSourceTime: CMTime(value: Int64(frameCount), timescale: fps))
        input.markAsFinished()
        await writer.finishWriting()
        try Task.checkCancellation()
        guard writer.status == .completed else { throw writer.error ?? Failure.writer }
        finished = true
        await progress(1)
        return output
    }

    /// Encode the audio independently, then copy the compressed video and audio into
    /// the share file without a second video render or competing writer inputs.
    static func addingSound(to movie: URL) async throws -> URL {
        try Task.checkCancellation()
        let folder = movie.deletingLastPathComponent()
        let name = "run-analytics-sound-\(UUID().uuidString)"
        let sound = folder.appendingPathComponent(name).appendingPathExtension("m4a")
        let output = folder.appendingPathComponent(name).appendingPathExtension("mp4")
        var completed = false
        defer {
            try? FileManager.default.removeItem(at: sound)
            if !completed { try? FileManager.default.removeItem(at: output) }
        }
        try ReviewReelSound.write(to: sound, seconds: ReviewReelFrames.duration)
        let picture = AVURLAsset(url: movie)
        let soundtrack = AVURLAsset(url: sound)
        guard let video = try await picture.loadTracks(withMediaType: .video).first,
              let audio = try await soundtrack.loadTracks(withMediaType: .audio).first else { throw Failure.soundtrack }
        let videoRange = try await video.load(.timeRange)
        let audioRange = try await audio.load(.timeRange)
        let composition = AVMutableComposition()
        guard let videoLayer = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
              let soundLayer = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else {
            throw Failure.soundtrack
        }
        try videoLayer.insertTimeRange(videoRange, of: video, at: .zero)
        let audioDuration = CMTimeMinimum(audioRange.duration, videoRange.duration)
        try soundLayer.insertTimeRange(CMTimeRange(start: audioRange.start, duration: audioDuration), of: audio, at: .zero)
        guard let exporter = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetPassthrough),
              exporter.supportedFileTypes.contains(.mp4) else { throw Failure.soundtrack }
        exporter.metadata = []
        if #available(iOS 18, *) {
            try await exporter.export(to: output, as: .mp4)
        } else {
            exporter.outputURL = output
            exporter.outputFileType = .mp4
            try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
                exporter.exportAsynchronously {
                    if exporter.status == .completed { continuation.resume() }
                    else { continuation.resume(throwing: exporter.error ?? Failure.soundtrack) }
                }
            }
        }
        try Task.checkCancellation()
        completed = true
        return output
    }

    private static func makeFrame(_ frame: Int, content: ReviewReelContent, reduced: Bool, trackFootage: ReviewTrackFootage?,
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
            ReviewReelFrames.draw(content, frame: frame, reduceMotion: reduced, trackFootage: trackFootage, into: context)
            return buffer
        }
    }

    private static func cleanExpired(in dir: URL) {
        let key = URLResourceKey.contentModificationDateKey
        let cutoff = Date().addingTimeInterval(-86_400)
        for file in (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [key])) ?? [] {
            guard ["mp4", "m4a"].contains(file.pathExtension), file.lastPathComponent.hasPrefix("run-analytics-"),
                  let date = try? file.resourceValues(forKeys: [key]).contentModificationDate, date < cutoff else { continue }
            try? FileManager.default.removeItem(at: file)
        }
    }
}

struct ReviewReelView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.scenePhase) private var scenePhase
    let content: ReviewReelContent
    let streak: ReviewReelStreak?
    var onSaved: () -> Void = {}
    @State private var player: AVPlayer?
    @State private var movie: ReviewMovie?
    @State private var progress = 0.0
    @State private var failed = false
    @State private var attempt = 0
    @State private var includesSound = false
    @State private var soundUnavailable = false
    @State private var completedKey: String?
    @State private var autoplayedKey: String?
    @State private var silentMovie: (motionReduced: Bool, url: URL)?
    @State private var privateFinaleVisible = false
    @State private var savingToPhotos = false
    @State private var photoResult: ReviewReelPhotos.Result?
    #if DEBUG
    @State private var playbackAdvanced = false
    private var observingPlaybackForTests: Bool {
        ProcessInfo.processInfo.arguments.contains("--test-year-in-review")
    }
    #endif

    private var renderKey: String { "\(attempt):\(reduceMotion):\(includesSound)" }
    private var previewOnlyStreak: ReviewReelStreak? { streak?.isShareable == false ? streak : nil }
    private var shareIdentifier: String {
        #if DEBUG && targetEnvironment(simulator)
        if ReviewReelVerification.enabled && includesSound { return "review-reel-share-with-sound" }
        #endif
        return "review-reel-share"
    }

    var body: some View {
        NavigationStack {
            GeometryReader { geometry in
                let wide = geometry.size.width >= 540 && !typeSize.isAccessibilitySize
                // Fit the moving preview into the initial compact viewport, with
                // room for the action bar, while still scrolling at large type.
                let inset: CGFloat = wide ? 36 : previewOnlyStreak == nil ? 178 : 242
                let mediaWidth = min(wide ? 252 : 290, max(112, (geometry.size.height - inset) * 9 / 16))
                let layout = wide ? AnyLayout(HStackLayout(alignment: .center, spacing: 24)) :
                    AnyLayout(VStackLayout(alignment: .leading, spacing: 16))
                ScrollView {
                    layout {
                        if wide { preview(width: mediaWidth) }
                        VStack(alignment: .leading, spacing: 12) {
                            Text("A Year in Motion").font(.title2.bold()).accessibilityAddTraits(.isHeader)
                            previewLength
                            if let streak = previewOnlyStreak { privateStreakNote(streak) }
                            if !wide { preview(width: mediaWidth) }
                            if wide { actions }
                            Text("Just your highlights. No routes, start locations or GPS data.")
                                .font(.subheadline).foregroundStyle(.secondary)
                            Toggle("Add sound effects", isOn: $includesSound)
                                .frame(minHeight: RunDesign.minimumTarget)
                                .accessibilityIdentifier("review-reel-sound")
                            if soundUnavailable {
                                Text("Sound couldn’t be added. You can still share the silent reel.")
                                    .font(.footnote).foregroundStyle(.secondary)
                            }
                            DisclosureGroup(RunCopy.t("Reel summary")) { Text(content.accessibleSummary).padding(.vertical, 6) }
                                .frame(minHeight: RunDesign.minimumTarget)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(20).frame(maxWidth: 860).frame(maxWidth: .infinity)
                }
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    if !wide {
                        actions.padding(.horizontal, 20).padding(.vertical, 8)
                            .frame(maxWidth: .infinity)
                            .background(RunDesign.canvas)
                    }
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
            let motionReduced = reduceMotion
            if sound { soundUnavailable = false }
            player?.pause()
            player = nil; movie = nil; failed = false; progress = 0; completedKey = nil
            privateFinaleVisible = false
            #if DEBUG
            playbackAdvanced = false
            #endif
            do {
                let base: URL
                if let cached = silentMovie, cached.motionReduced == motionReduced,
                   FileManager.default.fileExists(atPath: cached.url.path) {
                    base = cached.url
                } else {
                    base = try await ReviewReelEncoder.encode(content, reduceMotion: motionReduced) { value in
                        await MainActor.run { if renderKey == requested { progress = value * 0.94 } }
                    }
                    guard !Task.isCancelled, requested == renderKey else { return }
                    silentMovie = (motionReduced, base)
                }
                progress = 0.94
                let url: URL
                do { url = sound ? try await ReviewReelEncoder.addingSound(to: base) : base }
                catch {
                    guard !Task.isCancelled, requested == renderKey else { return }
                    soundUnavailable = true
                    includesSound = false
                    return
                }
                guard !Task.isCancelled, requested == renderKey else { return }
                #if DEBUG && targetEnvironment(simulator)
                if ReviewReelVerification.enabled { try ReviewReelVerification.save(url, withSound: sound) }
                #endif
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
        .alert(photoResult?.title ?? "", isPresented: Binding(
            get: { photoResult != nil }, set: { if !$0 { photoResult = nil } }
        )) {
            Button("OK", role: .cancel) { photoResult = nil }
        } message: {
            Text(photoResult?.message ?? "")
        }
        .onChange(of: scenePhase) { _, phase in
            if phase != .active { player?.pause() }
            else { startPreviewIfNew() }
        }
    }

    private func startPreviewIfNew() {
        guard !reduceMotion, scenePhase == .active, let player, let completedKey,
              completedKey == renderKey, autoplayedKey != completedKey else { return }
        autoplayedKey = completedKey
        player.play()
    }

    private var previewLength: some View {
        let label = Text("12 seconds · Vertical video").font(.subheadline).foregroundStyle(.secondary)
        #if DEBUG
        return label.accessibilityIdentifier(playbackAdvanced ? "review-reel-playback-advanced" : "review-reel-length")
        #else
        return label
        #endif
    }

    private func privateStreakNote(_ streak: ReviewReelStreak) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(RunCopy.t("{0} · Longest weekly streak", "\(streak.duration)"))
                .font(.subheadline.weight(.semibold))
            Label("Private · not in the shared video", systemImage: "lock")
                .font(.footnote).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("review-reel-private-streak")
        #if DEBUG
        .accessibilityValue(privateFinaleVisible ? "Private finale visible" : "")
        #endif
    }

    private func preview(width: CGFloat) -> some View {
        Group {
            if let player, completedKey == renderKey {
                ReviewReelPlayer(player: player, privateStreak: previewOnlyStreak,
                                 reduceMotion: reduceMotion, finaleVisible: $privateFinaleVisible)
                    .accessibilityLabel("Reel preview")
                    .accessibilityIdentifier("review-reel-player")
                    .id(completedKey)
                    .task(id: completedKey) {
                        // Start after the native player is mounted, not while the
                        // loading poster is still occupying its place.
                        startPreviewIfNew()
                        #if DEBUG
                        if observingPlaybackForTests, !reduceMotion {
                            // The UI test observes decoded time advancing, not
                            // merely a player being created or play() being called.
                            for _ in 0..<80 {
                                guard !Task.isCancelled, completedKey == renderKey else { break }
                                if player.currentTime().seconds > 0.4 {
                                    playbackAdvanced = true
                                    break
                                }
                                try? await Task.sleep(for: .milliseconds(125))
                            }
                        }
                        #endif
                    }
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
        .frame(width: width).frame(maxWidth: .infinity)
        .clipShape(RoundedRectangle(cornerRadius: RunDesign.radius))
    }

    @ViewBuilder private var actions: some View {
        if let movie, completedKey == renderKey {
            if typeSize.isAccessibilitySize {
                VStack(spacing: 6) { readyActions(movie, horizontal: false) }
            } else {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 8) { readyActions(movie, horizontal: true) }
                    VStack(spacing: 6) { readyActions(movie, horizontal: false) }
                }
            }
        } else if failed {
            Text("The reel couldn’t be generated. Your recap and poster are still available.")
                .font(.footnote).foregroundStyle(.secondary)
            Button("Try again") { attempt += 1 }.buttonStyle(.bordered).frame(minHeight: RunDesign.minimumTarget)
        } else {
            ProgressView("Making your reel…", value: progress)
                .accessibilityIdentifier("review-reel-progress")
        }
    }

    @ViewBuilder private func readyActions(_ movie: ReviewMovie, horizontal: Bool) -> some View {
        Button {
            guard !savingToPhotos else { return }
            savingToPhotos = true
            player?.pause()
            Task {
                photoResult = await ReviewReelPhotos.save(movie)
                if case .saved? = photoResult { onSaved() }
                savingToPhotos = false
            }
        } label: {
            Label(savingToPhotos ? RunCopy.t("Saving…") : RunCopy.t("Save to Photos"), systemImage: "arrow.down.to.line")
                .fixedSize(horizontal: horizontal, vertical: false)
                .frame(maxWidth: .infinity, minHeight: RunDesign.minimumTarget)
        }
        .buttonStyle(.borderedProminent).tint(RunDesign.action).disabled(savingToPhotos)
        .accessibilityHint("Save the video to post it from inside Instagram.")
        .accessibilityIdentifier("review-reel-save-photos")
        ShareLink(item: movie, preview: SharePreview(RunCopy.t("Run Analytics · Year in Review"))) {
            Label("Share reel", systemImage: "square.and.arrow.up")
                .fixedSize(horizontal: horizontal, vertical: false)
                .frame(maxWidth: .infinity, minHeight: RunDesign.minimumTarget)
        }
        .buttonStyle(.bordered).tint(RunDesign.action).accessibilityIdentifier(shareIdentifier)
    }
}

/// This overlay belongs to the on-screen player only. ShareLink still receives
/// the original export URL, never a recording or capture of this view.
private struct ReviewReelPlayer: View {
    let player: AVPlayer
    let privateStreak: ReviewReelStreak?
    let reduceMotion: Bool
    @Binding var finaleVisible: Bool
    @State private var timeObserver: Any?

    var body: some View {
        VideoPlayer(player: player) {
            if let privateStreak, finaleVisible {
                GeometryReader { geometry in
                    let scale = min(geometry.size.width / ReviewReelFrames.canvas.width,
                                    geometry.size.height / ReviewReelFrames.canvas.height)
                    let centerY = geometry.size.height / 2 +
                        (ReviewReelFrames.closingCard.midY - ReviewReelFrames.canvas.height / 2) * scale
                    VStack(alignment: .leading, spacing: 5 * scale) {
                        Text(privateStreak.duration)
                            .font(.system(size: 27 * scale, weight: .heavy))
                            .foregroundStyle(Color(cgColor: ReviewFilmPalette.rust))
                        Text("LONGEST WEEKLY STREAK")
                            .font(.system(size: 12 * scale, weight: .bold))
                            .foregroundStyle(Color(cgColor: ReviewFilmPalette.muted))
                    }
                    .padding(.horizontal, 15 * scale)
                    .frame(width: ReviewReelFrames.closingCard.width * scale,
                           height: ReviewReelFrames.closingCard.height * scale, alignment: .leading)
                    .background(Color(cgColor: ReviewFilmPalette.tint), in: RoundedRectangle(cornerRadius: 13 * scale))
                    .position(x: geometry.size.width / 2, y: centerY)
                }
                .allowsHitTesting(false)
                .accessibilityHidden(true) // The scalable note exposes the same value throughout playback.
            }
        }
        .onAppear {
            guard privateStreak != nil, timeObserver == nil else { return }
            let motion = reduceMotion
            let visible = $finaleVisible
            finaleVisible = ReviewReelFrames.showsPrivateFinale(at: player.currentTime().seconds, reduceMotion: motion)
            timeObserver = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 10), queue: .main) { [weak player] time in
                MainActor.assumeIsolated {
                    let next = ReviewReelFrames.showsPrivateFinale(at: time.seconds, reduceMotion: motion)
                    guard visible.wrappedValue != next else { return }
                    visible.wrappedValue = next
                    #if DEBUG
                    // Capture the actual autoplayed final scene without racing
                    // its four-second playback window on a slower simulator.
                    if next && ProcessInfo.processInfo.arguments.contains("--test-hold-reel-finale") {
                        player?.pause()
                    }
                    #endif
                }
            }
        }
        .onDisappear {
            if let timeObserver { player.removeTimeObserver(timeObserver) }
            timeObserver = nil
        }
    }
}
