import AVFoundation
import AudioToolbox
import CoreMedia
import CoreText
import UIKit
import XCTest
@testable import AITracker

final class ReviewReelTests: XCTestCase {
    func testFilmUsesSystemSansSerifInsteadOfPrivateFontNameFallback() {
        let font = ReviewReelFrames.systemFont(size: 71, emphasized: true)
        let family = CTFontCopyFamilyName(font) as String
        XCTAssertFalse(family.localizedCaseInsensitiveContains("times"))
    }

    func testStaticHoldsReuseFramesWithoutDroppingRevealOrLoop() {
        XCTAssertEqual(ReviewReelFrames.drawingFrame(18, reduceMotion: false), 18)
        XCTAssertEqual(ReviewReelFrames.drawingFrame(70, reduceMotion: false), 36)
        XCTAssertEqual(ReviewReelFrames.drawingFrame(119, reduceMotion: false), 119)
        XCTAssertEqual(ReviewReelFrames.drawingFrame(71, reduceMotion: false, hasTrackFootage: true), 70)
        XCTAssertEqual(ReviewReelFrames.drawingFrame(197, reduceMotion: false, hasTrackFootage: true), 156)
        XCTAssertEqual(ReviewReelFrames.drawingFrame(71, reduceMotion: true, hasTrackFootage: true), 30)
        XCTAssertEqual(ReviewReelFrames.drawingFrame(150, reduceMotion: true),
                       ReviewReelFrames.drawingFrame(205, reduceMotion: true))
    }

    func testBundledVeoTrackDecodesDistinctPortraitFrames() async throws {
        let track = try await ReviewTrackFootage.load()
        let footage = try XCTUnwrap(track, "The release must include a readable portrait track master.")
        XCTAssertEqual(footage.frames.count, ReviewTrackFootage.frameCount)
        let start = footage.frame(at: 0)
        let end = footage.frame(at: 106)
        XCTAssertEqual(Double(start.width) / Double(start.height), 9.0 / 16.0, accuracy: 0.01)
        XCTAssertLessThanOrEqual(start.height, 640)
        let startBytes = try XCTUnwrap(start.dataProvider?.data)
        let endBytes = try XCTUnwrap(end.dataProvider?.data)
        XCTAssertNotEqual(startBytes as Data, endBytes as Data)
    }

    func testExportUsesOnlyEligibleMonthsAndStreaks() {
        let eligible = ReviewReelContent(recap: fixture(eligible: true))
        XCTAssertEqual(eligible.peak, 2)
        XCTAssertEqual(eligible.bars.map(\.month), [1, 2])
        XCTAssertEqual(eligible.closing?.value, "4 weeks")
        XCTAssertFalse(eligible.accessibleSummary.contains("2026-02-12"))
        XCTAssertFalse(eligible.accessibleSummary.contains("secret"))
        let imported = ReviewReelContent(recap: fixture(eligible: false))
        XCTAssertNil(imported.peak)
        XCTAssertEqual(imported.bars.count, 0)
        XCTAssertEqual(imported.secondaryValue, "12 runs")
        XCTAssertNil(imported.closing)
        XCTAssertFalse(imported.accessibleSummary.contains("FASTEST"))
    }

    func testFullPrivateStreakNeverBecomesAShorterOrImportedExportStreak() throws {
        let recap = fixture(eligible: true, activityWeeks: 13, ownWeeks: 1)
        let visible = try XCTUnwrap(ReviewReelStreak(recap: recap))
        XCTAssertEqual(visible.duration, "13 weeks")
        XCTAssertFalse(visible.isShareable)
        let export = ReviewReelContent(recap: recap)
        XCTAssertNil(export.closing)
        XCTAssertFalse(export.accessibleSummary.contains("13 weeks"))
        XCTAssertFalse(export.accessibleSummary.contains("1 week"))

        let ownOnly = fixture(eligible: true, longestWeeks: 1, ownWeeks: 1)
        XCTAssertTrue(try XCTUnwrap(ReviewReelStreak(recap: ownOnly)).isShareable)
        XCTAssertEqual(ReviewReelContent(recap: ownOnly).closing?.value, "1 week")

        let noStreak = fixture(eligible: false, longestWeeks: 0)
        XCTAssertNil(ReviewReelStreak(recap: noStreak))
        XCTAssertEqual(ReviewReelContent(recap: noStreak).closing?.label, "TIME ON FEET")
    }

    func testPrivateFinaleOnlyAppearsInClosingScene() {
        XCTAssertFalse(ReviewReelFrames.showsPrivateFinale(at: 7.99, reduceMotion: false))
        XCTAssertTrue(ReviewReelFrames.showsPrivateFinale(at: 8, reduceMotion: false))
        XCTAssertFalse(ReviewReelFrames.showsPrivateFinale(at: 11.63, reduceMotion: false))
        XCTAssertTrue(ReviewReelFrames.showsPrivateFinale(at: 11.99, reduceMotion: true))
        XCTAssertFalse(ReviewReelFrames.showsPrivateFinale(at: 12, reduceMotion: true))
        XCTAssertFalse(ReviewReelFrames.showsPrivateFinale(at: .nan, reduceMotion: false))
    }

    func testGridUsesMondayRowsAndDoesNotFillFutureDays() {
        let recap = fixture(eligible: true)
        let calendar = ReviewCalendarGrid(recap: recap, days: [
            .init(date: "2026-01-01", runCount: 2),
            .init(date: "2026-01-05", runCount: 1),
            .init(date: "2026-04-08", runCount: 3)
        ])
        XCTAssertEqual(calendar.weeks, 53)
        XCTAssertEqual(calendar.cells.first?.row, 3)
        XCTAssertEqual(calendar.cells.first?.runs, 2)
        XCTAssertEqual(calendar.cells[4].row, 0)
        XCTAssertEqual(calendar.cells[4].column, 1)
        XCTAssertEqual(calendar.cells[4].runs, 1)
        XCTAssertEqual(calendar.cells.last?.runs, -1)
        XCTAssertNil(ReviewDates.parse("2026-02-29"))
    }

    func testEncoderWritesPlayableVerticalH264WithoutLocationMetadata() async throws {
        let url = try await ReviewReelEncoder.encode(ReviewReelContent(recap: fixture(eligible: true)),
                                                    reduceMotion: false)
        defer { try? FileManager.default.removeItem(at: url) }
        let asset = AVURLAsset(url: url)
        let duration = try await asset.load(.duration)
        XCTAssertEqual(CMTimeGetSeconds(duration), 12, accuracy: 0.08)
        let tracks = try await asset.loadTracks(withMediaType: .video)
        let track = try XCTUnwrap(tracks.first)
        let dimensions = try await track.load(.naturalSize)
        XCTAssertEqual(dimensions, CGSize(width: 1080, height: 1920))
        let formats = try await track.load(.formatDescriptions)
        let format = try XCTUnwrap(formats.first)
        XCTAssertEqual(CMFormatDescriptionGetMediaSubType(format), kCMVideoCodecType_H264)
        let frameRate = try await track.load(.nominalFrameRate)
        XCTAssertEqual(frameRate, 30, accuracy: 0.5)
        let audioTracks = try await asset.loadTracks(withMediaType: .audio)
        XCTAssertTrue(audioTracks.isEmpty)
        let metadata = try await asset.load(.metadata)
        XCTAssertFalse(metadata.contains { $0.identifier?.rawValue.localizedCaseInsensitiveContains("location") == true })
        let generator = AVAssetImageGenerator(asset: asset)
        generator.requestedTimeToleranceBefore = .zero
        generator.requestedTimeToleranceAfter = .zero
        for sample in [(15, "0.5"), (84, "2.8"), (150, "5"), (270, "9")] {
            let frame = try await generator.image(at: CMTime(value: Int64(sample.0), timescale: 30))
            XCTAssertEqual(frame.image.width, 1080)
            XCTAssertEqual(frame.image.height, 1920)
            let still = XCTAttachment(image: UIImage(cgImage: frame.image))
            still.name = "Reel frame at \(sample.1) seconds"
            still.lifetime = .keepAlways
            add(still)
        }
        let attachment = XCTAttachment(contentsOfFile: url)
        attachment.name = "Year in Review demo reel · synthetic runner"
        attachment.lifetime = .keepAlways
        add(attachment)

        let withSound = try await ReviewReelEncoder.addingSound(to: url)
        defer { try? FileManager.default.removeItem(at: withSound) }
        let scored = AVURLAsset(url: withSound)
        let scoredDuration = try await scored.load(.duration)
        XCTAssertEqual(CMTimeGetSeconds(scoredDuration), 12, accuracy: 0.08)
        let scoredAudio = try await scored.loadTracks(withMediaType: .audio)
        let audio = try XCTUnwrap(scoredAudio.first)
        let audioFormats = try await audio.load(.formatDescriptions)
        XCTAssertEqual(CMFormatDescriptionGetMediaSubType(try XCTUnwrap(audioFormats.first)), kAudioFormatMPEG4AAC)
        let scoredVideo = try await scored.loadTracks(withMediaType: .video)
        let scoredDimensions = try await XCTUnwrap(scoredVideo.first).load(.naturalSize)
        XCTAssertEqual(scoredDimensions, dimensions)
        let scoredMetadata = try await scored.load(.metadata)
        XCTAssertFalse(scoredMetadata.contains { $0.identifier?.rawValue.localizedCaseInsensitiveContains("location") == true })
        let scoredAttachment = XCTAttachment(contentsOfFile: withSound)
        scoredAttachment.name = "Year in Review demo reel with sound · synthetic runner"
        scoredAttachment.lifetime = .keepAlways
        add(scoredAttachment)
    }

    private func fixture(eligible: Bool, longestWeeks: Int = 4, activityWeeks: Int? = nil, ownWeeks: Int = 4) -> NativeYearInReview {
        let decoded = """
        {
          "year":2026,"asOfDate":"2026-02-28","inProgress":true,"unitPreference":"miles",
          "runCount":12,"activeDays":10,"distanceMeters":128750,"movingSeconds":42000,
          "longestRunMeters":14000,"biggestMonth":2,
          "months":[{"month":1,"runCount":5,"distanceMeters":40750},{"month":2,"runCount":7,"distanceMeters":88000}],
          "story":{
            "weekdays":[],"activeWeeks":6,"longestWeekStreak":\(longestWeeks),"biggestWeekMeters":22000,
            "distanceBands":[],"paceRunCount":12,"elevationRunCount":1,
            "activity":{"days":[{"date":"2026-02-12","runCount":1}],"completedWeeks":8,"activeCompletedWeeks":6,
              \(activityWeeks.map { #""longestWeekly":{"length":\#($0),"startDate":"2026-01-01","endDate":"2026-03-29"},"# } ?? "")
              "standouts":{"fastest5k":{"value":1440,"date":"2026-02-12"}}}
            \(eligible ? """
            ,"shareableMileage":{"runCount":5,"months":[{"month":1,"distanceMeters":11000},{"month":2,"distanceMeters":36800},
                                                     {"month":3,"distanceMeters":329500}]},
             "shareableWeeks":{"longest":{"length":\(ownWeeks),"startDate":"2026-01-12","endDate":"2026-02-08"}}
            """ : "")
          },"privateRoute":"secret"
        }
        """
        return try! JSONDecoder().decode(NativeYearInReview.self, from: Data(decoded.utf8))
    }
}
