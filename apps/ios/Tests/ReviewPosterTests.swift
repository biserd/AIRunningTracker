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

        let personal = ReviewPosterContent(recap: content.recap, enteredClimb: 8_848.86)
        XCTAssertEqual(personal.climbLabel, "Self-reported climb")
        XCTAssertEqual(personal.climb, 8_848.86)
        XCTAssertTrue(personal.accessibilityText.contains("Self-reported climb"))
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
        ], recordedClimb: 9_450))
        for (format, expectedHeight) in [(ReviewPosterFormat.feed, 1350), (.stories, 1920)] {
            let image = try XCTUnwrap(ReviewPosterRenderer.render(content, artwork: .newYork, format: format))
            XCTAssertEqual(image.cgImage?.width, 1080)
            XCTAssertEqual(image.cgImage?.height, expectedHeight)
            let png = try XCTUnwrap(image.pngData())
            XCTAssertEqual(Array(png.prefix(8)), [137, 80, 78, 71, 13, 10, 26, 10])
        }
    }

    private func makeRecap(
        _ months: [NativeYearInReview.Story.ShareableMileage.MonthDistance]? = nil,
        recordedClimb: Double? = nil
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
                shareableMileage: months.map { .init(runCount: 17, months: $0) }))
    }
}
