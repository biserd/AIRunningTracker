import UIKit
import XCTest
@testable import AITracker

final class ReviewPosterTests: XCTestCase {
    func testPrivateTotalsAreNotUsedAsPosterChartOrClimb() {
        let content = ReviewPosterContent(recap: makeRecap())
        XCTAssertTrue(content.mileage.isEmpty)
        XCTAssertNil(content.climb)
        XCTAssertFalse(content.accessibilityText.contains("Distance by month"))
        XCTAssertFalse(content.accessibilityText.contains("calories"))
        XCTAssertFalse(content.accessibilityText.contains("steps"))
        XCTAssertFalse(content.accessibilityText.contains("Fastest recorded 5K"))
        XCTAssertFalse(content.accessibilityText.contains("Earliest start"))
        XCTAssertTrue(content.standoutStats.isEmpty)
        XCTAssertTrue(content.rhythmStats.isEmpty)
        XCTAssertNil(content.timeOnFeet)

        let personal = ReviewPosterContent(recap: content.recap, enteredClimb: 8_848.86)
        XCTAssertEqual(personal.climbLabel, "Self-reported climb")
        XCTAssertEqual(personal.climb, 8_848.86)
        XCTAssertTrue(personal.accessibilityText.contains("Self-reported climb"))
    }

    func testEligibleStandoutsAndRhythmKeepUnitsAndLeaveRunDatesPrivate() {
        let content = ReviewPosterContent(recap: makeRecap(highlights: sampleHighlights))
        XCTAssertEqual(content.standoutStats.map(\.label), ["Longest run", "Fastest recorded 5K", "Fastest logged 10K",
            "Most elevation gained", "Highest point reached"])
        XCTAssertEqual(content.standoutStats[1].value, "23:31")
        XCTAssertEqual(content.standoutStats[2].value, "59:56")
        XCTAssertTrue(content.standoutStats[0].value.hasSuffix(" mi"))
        XCTAssertTrue(content.standoutStats[4].value.hasSuffix(" ft"))
        XCTAssertEqual(content.timeOnFeet, "20 h 0 min")
        XCTAssertEqual(content.rhythmStats.map(\.label), ["Average run", "Average pace", "Favorite day to run", "Earliest start"])
        XCTAssertTrue(content.accessibilityText.contains("RunAnalytics recordings only"))
        XCTAssertFalse(content.accessibilityText.contains("2026-01-05"))
    }

    func testChartRequiresTwoPositiveRecordedMonthsWithinTheRecap() {
        let january = NativeYearInReview.Story.ShareableMileage.MonthDistance(month: 1, distanceMeters: 1_000)
        let empty = NativeYearInReview.Story.ShareableMileage.MonthDistance(month: 2, distanceMeters: 0)
        let march = NativeYearInReview.Story.ShareableMileage.MonthDistance(month: 3, distanceMeters: 5_000)
        let future = NativeYearInReview.Story.ShareableMileage.MonthDistance(month: 4, distanceMeters: 5_000)
        XCTAssertTrue(ReviewPosterContent(recap: makeRecap([january, empty, future])).mileage.isEmpty)
        let withChart = ReviewPosterContent(recap: makeRecap([future, empty, march, january], recordedClimb: 500))
        XCTAssertEqual(withChart.mileage.map(\.month), [1, 2, 3])
        XCTAssertEqual(withChart.climb, 500)
        XCTAssertTrue(withChart.accessibilityText.contains("RunAnalytics recordings only"))
    }

    @MainActor func testAllArtworkIsBundledAndBothFormatsRenderRealPNG() throws {
        for artwork in ReviewArtwork.allCases { XCTAssertNotNil(artwork.image, "Missing \(artwork.title)") }
        let content = ReviewPosterContent(recap: makeRecap([
            .init(month: 1, distanceMeters: 62_000), .init(month: 3, distanceMeters: 37_000)
        ], recordedClimb: 9_450, highlights: sampleHighlights))
        for (format, expectedHeight) in [(ReviewPosterFormat.feed, 1350), (.stories, 1920)] {
            let image = try XCTUnwrap(ReviewPosterRenderer.render(content, artwork: .track, format: format))
            XCTAssertEqual(image.cgImage?.width, 1080)
            XCTAssertEqual(image.cgImage?.height, expectedHeight)
            let png = try XCTUnwrap(image.pngData())
            XCTAssertEqual(Array(png.prefix(8)), [137, 80, 78, 71, 13, 10, 26, 10])
            let attachment = XCTAttachment(data: png, uniformTypeIdentifier: "public.png")
            attachment.name = "Year in Review poster - \(format.title)"
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }

    private func makeRecap(
        _ months: [NativeYearInReview.Story.ShareableMileage.MonthDistance]? = nil,
        recordedClimb: Double? = nil,
        highlights: NativeYearInReview.Story.ShareableHighlights? = nil
    ) -> NativeYearInReview {
        NativeYearInReview(year: 2026, asOfDate: "2026-03-20", inProgress: true, unitPreference: "miles",
            runCount: 30, activeDays: 27, distanceMeters: 252_000, movingSeconds: 72_000,
            longestRunMeters: 17_000, biggestMonth: 2,
            months: (1...3).map { .init(month: $0, runCount: 10, distanceMeters: 84_000) },
            story: .init(weekdays: [], activeWeeks: 12, longestWeekStreak: 5, biggestWeekMeters: 10_000,
                averageRunMeters: 8_400, distanceBands: [], paceSecondsPerKm: 303,
                paceRunCount: 29, elevationGainMeters: 8_900, elevationRunCount: 24, previous: nil,
                milestones: .init(steps: .init(total: 300_000, recordedRuns: 27, estimatedRuns: 3),
                    energy: .init(kilocalories: 11_000, runCount: 20),
                    ownClimb: recordedClimb.map { .init(meters: $0, runCount: 9) }),
                shareableMileage: months.map { .init(runCount: 17, months: $0) },
                activity: .init(days: [], longestDaily: nil, longestWeekly: nil, completedWeeks: 10, activeCompletedWeeks: 9,
                    standouts: .init(longestRun: nil, fastest5k: .init(value: 1200, date: "2026-01-05"),
                        fastest10k: nil, biggestClimb: nil, highestPoint: nil, mostCalories: nil,
                        earliestLocalStart: .init(value: 380, date: "2026-01-05"))),
                shareableHighlights: highlights))
    }

    private var sampleHighlights: NativeYearInReview.Story.ShareableHighlights {
        .init(longestRunMeters: 48_601, fastest5kSeconds: 1411, fastest10kSeconds: 3596, biggestClimbMeters: 430,
              highestPointMeters: 84, averageRunMeters: 12_875, paceSecondsPerKm: 371.6, favoriteWeekday: 6,
              earliestStartMinute: 420, movingSeconds: 72_000)
    }
}
