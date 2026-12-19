import UIKit
import XCTest
@testable import AITracker

final class ReviewPosterTests: XCTestCase {
    @MainActor func testSyncedYearUsesOnlyPrintedTotalsAndInclusiveElapsedWeeks() throws {
        let recap = NativeYearInReview(year: 2026, asOfDate: "2026-12-16", inProgress: true,
            unitPreference: "miles", runCount: 80, activeDays: 63, distanceMeters: 612.5 * 1609.344,
            movingSeconds: 72_000, longestRunMeters: 17_000, biggestMonth: 2, months: [], story: makeRecap().story)
        let poster = ReviewPosterContent(recap: recap)
        XCTAssertEqual(poster.elapsedDays, 350)
        XCTAssertEqual(poster.dayCoverage?.text, "63 of 350 days")
        XCTAssertEqual(try XCTUnwrap(poster.dayCoverage).fraction, 0.18, accuracy: 0.0001)
        XCTAssertEqual(poster.highlights.map(\.label), ["Distance / week", "Runs / week", "Per active day"])
        XCTAssertTrue(poster.highlights.allSatisfy(\.overall))
        XCTAssertEqual(poster.highlights.first?.value, recap.distance(recap.distanceMeters / 50))
        XCTAssertEqual(poster.highlights[1].value, 1.6.formatted(.number.precision(.fractionLength(1))))
        XCTAssertTrue(poster.secondaryDistance?.hasSuffix(" km") == true)
        XCTAssertNotNil(poster.trackLaps)
        XCTAssertFalse(poster.accessibilityText.contains("20 h"))
        XCTAssertFalse(poster.accessibilityText.contains("5 weeks"))
        XCTAssertTrue(poster.mileage.isEmpty)
        for format in ReviewPosterFormat.allCases {
            let rendered = try XCTUnwrap(ReviewPosterRenderer.render(poster, artwork: .track, format: format))
            let image = try XCTUnwrap(UIImage(data: try XCTUnwrap(rendered.pngData())))
            XCTAssertEqual(image.size, format.pixels)
            let attachment = XCTAttachment(image: image, quality: .original)
            attachment.name = "Year-end synced poster \(format.title)"
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }

    func testFirstWeekNoProjectionAndLeapDayDenominator() {
        func poster(_ date: String) -> ReviewPosterContent {
            .init(recap: .init(year: 2024, asOfDate: date, inProgress: true, unitPreference: "km",
                runCount: 2, activeDays: 2, distanceMeters: 8_000, movingSeconds: 600,
                longestRunMeters: 4_000, biggestMonth: 1, months: [], story: nil))
        }
        let early = poster("2024-01-02")
        XCTAssertTrue(early.highlights.isEmpty)
        XCTAssertTrue(early.secondaryDistance?.hasSuffix(" mi") == true)
        XCTAssertEqual(early.dayCoverage?.fraction, 1)
        XCTAssertEqual(poster("2024-02-29").elapsedDays, 60)
        XCTAssertEqual(poster("2024-12-31").elapsedDays, 366)
        XCTAssertNil(poster("2024-01-01").dayCoverage)
        XCTAssertNil(poster("2025-01-02").dayCoverage)
        XCTAssertNil(poster("invalid").dayCoverage)
    }

    @MainActor func testSparseAndUserEnteredPostersInBothSizes() throws {
        let recap = makeRecap()
        var poster = ReviewPosterContent(recap: recap)
        XCTAssertEqual(poster.tiles.map(\.label), ["Runs", "Active days", "Distance / run"])
        XCTAssertNotNil(poster.equivalent)
        XCTAssertFalse(poster.accessibilityText.contains("20 h"))
        XCTAssertFalse(poster.accessibilityText.contains("5K:"))
        for manual in [false, true] {
            if manual {
                poster.entries[.longest] = "18.2"
                poster.entries[.five] = "24:13"
                poster.entries[.ten] = "52:15"
                poster.entries[.pace] = "9:40"
                poster.entries[.climb] = "12000"
                poster.entries[.time] = "26:19"
                XCTAssertTrue(poster.accessibilityText.contains("24:13, self-reported"))
                let enteredGain = try XCTUnwrap(poster.climb)
                XCTAssertTrue(poster.accessibilityText.contains("Self-reported climb: \(recap.climbDistance(enteredGain))."))
                XCTAssertEqual(poster.timeOnFeet, "26 h 19 min")
                XCTAssertEqual(poster.highlights.filter(\.entered).count, 5)
                XCTAssertNil(recap.story?.shareableHighlights)
            }
            for format in ReviewPosterFormat.allCases {
                let image = try XCTUnwrap(ReviewPosterRenderer.render(poster, artwork: .track, format: format))
                XCTAssertEqual(image.size, format.pixels)
                let attachment = XCTAttachment(data: try XCTUnwrap(image.pngData()), uniformTypeIdentifier: "public.png")
                attachment.name = "Stats poster \(manual ? "manual" : "synced") \(format.title)"
                attachment.lifetime = .keepAlways
                add(attachment)
            }
        }
        poster.entries[.time] = "98:60"
        XCTAssertNil(ReviewPosterRenderer.render(poster, artwork: .track, format: .feed))
        poster.entries = ReviewPosterEntries()
        XCTAssertNil(poster.timeOnFeet)
    }

    func testManualPosterValidationAndReset() {
        var poster = ReviewPosterContent(recap: makeRecap(highlights: sampleHighlights))
        for (field, value) in [(ReviewPosterEntries.Field.longest, "170"), (.five,"5:77"), (.climb, "-10"),
                               (.ten,"place"), (.time,"24:5"), (.pace,"0:00")] {
            poster.entries[field] = value
            XCTAssertTrue(poster.entries.invalid(field, poster.recap))
            poster.entries[field] = ""
            XCTAssertTrue(poster.entries.isValid(poster.recap))
        }
        poster.entries[.five] = "24:01"
        XCTAssertEqual(poster.standoutStats[1].value, "24:01")
        poster.entries[.five] = ""
        XCTAssertEqual(poster.standoutStats[1].value, "23:31")
    }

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
        for (format, expectedHeight) in [(ReviewPosterFormat.feed, 2700), (.stories, 3840)] {
            let image = try XCTUnwrap(ReviewPosterRenderer.render(content, artwork: .track, format: format))
            XCTAssertEqual(image.cgImage?.width, 2160)
            XCTAssertEqual(image.cgImage?.height, expectedHeight)
            let png = try XCTUnwrap(image.pngData())
            XCTAssertEqual(Array(png.prefix(8)), [137, 80, 78, 71, 13, 10, 26, 10])
            let attachment = XCTAttachment(data: png, uniformTypeIdentifier: "public.png")
            attachment.name = "Year in Review poster - \(format.title)"
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }

    @MainActor func testAutomaticSyncedPosterAndOverrideReset() throws {
        let stats = NativeYearInReview.Story.PosterStats(highlights: sampleHighlights,
            mileage: .init(runCount: 29, months: [.init(month: 1, distanceMeters: 120_000),
                                                  .init(month: 2, distanceMeters: 80_000)]),
            climbMeters: 8_002, streakWeeks: 7)
        let recap = makeRecap(posterStats: stats)
        var content = ReviewPosterContent(recap: recap)
        XCTAssertEqual(content.climb, 8_002)
        XCTAssertEqual(content.mileage.count, 2)
        XCTAssertTrue(content.accessibilityText.contains("Strava"))
        XCTAssertTrue(content.highlights.contains { $0.value == "7 weeks" })
        XCTAssertTrue(content.accessibilityText.contains("23:31"))
        XCTAssertFalse(content.accessibilityText.contains("2026-01-05"))
        XCTAssertTrue(ReviewPosterContent(recap: recap, includeSynced: false).mileage.isEmpty)
        content.entries[.five] = "22:12"
        XCTAssertTrue(content.accessibilityText.contains("22:12"))
        content.entries[.five] = ""
        XCTAssertTrue(content.accessibilityText.contains("23:31"))
        for format in [ReviewPosterFormat.feed, .stories] {
            let image = try XCTUnwrap(ReviewPosterRenderer.render(content, artwork: .track, format: format))
            let attachment = XCTAttachment(image: image)
            attachment.name = "Auto-filled Strava poster - \(format.title)"
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }

    private func makeRecap(
        _ months: [NativeYearInReview.Story.ShareableMileage.MonthDistance]? = nil,
        recordedClimb: Double? = nil,
        highlights: NativeYearInReview.Story.ShareableHighlights? = nil,
        posterStats: NativeYearInReview.Story.PosterStats? = nil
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
                shareableHighlights: highlights, posterStats: posterStats))
    }

    private var sampleHighlights: NativeYearInReview.Story.ShareableHighlights {
        .init(longestRunMeters: 48_601, fastest5kSeconds: 1411, fastest10kSeconds: 3596, biggestClimbMeters: 430,
              highestPointMeters: 84, averageRunMeters: 12_875, paceSecondsPerKm: 371.6, favoriteWeekday: 6,
              earliestStartMinute: 420, movingSeconds: 72_000)
    }
}
