import XCTest
@testable import AITracker

final class RunHistoryLayoutTests: XCTestCase {
    func testSplitUsesAvailableWidthAndFallsBackForAccessibilityText() {
        XCTAssertFalse(RunHistoryLayout.usesSplit(width: 500, accessibilitySize: false))
        XCTAssertFalse(RunHistoryLayout.usesSplit(width: 719, accessibilitySize: false))
        XCTAssertTrue(RunHistoryLayout.usesSplit(width: 720, accessibilitySize: false))
        XCTAssertTrue(RunHistoryLayout.usesSplit(width: 1040, accessibilitySize: false))
        XCTAssertFalse(RunHistoryLayout.usesSplit(width: 1040, accessibilitySize: true))
        XCTAssertEqual(RunHistoryLayout.listWidth(for: 720), 256)
        XCTAssertEqual(RunHistoryLayout.listWidth(for: 1040), 320)
    }

    func testNavigationIdentityIsTheRunIDNotTheRefreshedTitle() {
        let original = RunSummary(id: 42, name: "Original title", date: "2026-11-21", km: 10, minutes: 60)
        let refreshed = RunSummary(id: 42, name: "Updated title", date: "2026-11-21", km: 10.1, minutes: 61)
        let other = RunSummary(id: 43, name: "Original title", date: "2026-11-21", km: 10, minutes: 60)
        let cached = RunHistoryItem(run: original)
        XCTAssertEqual(cached, RunHistoryItem(run: refreshed))
        XCTAssertNotEqual(cached, RunHistoryItem(run: other))
        XCTAssertEqual(cached.run.name, "Original title")
        XCTAssertEqual(Set([cached, RunHistoryItem(run: refreshed), RunHistoryItem(run: other)]).count, 2)
    }

    func testWideProgressKeepsTheSelectedRunInTheHistoryDestination() {
        let run = RunSummary(id: 42, name: "Selected", date: "2026-11-21", km: 8, minutes: 40)
        let path: [ProgressRoute] = [.insights, .history, .run(.init(run: run))]
        XCTAssertEqual(RunHistoryLayout.progressStackPath(path, split: true), [.insights, .history])
        XCTAssertEqual(RunHistoryLayout.progressStackPath(path, split: false), path)
        XCTAssertEqual(RunHistoryLayout.progressStackPath([.insights], split: true), [.insights])
    }

    func testHomeRecapRemainsAStackDestinationAtAnyWidth() {
        let recap: [NativeRunRoute] = [.yearInReview]
        XCTAssertEqual(RunHistoryLayout.nativeStackPath(recap, split: true), recap)
        XCTAssertEqual(RunHistoryLayout.nativeStackPath(recap, split: false), recap)
        XCTAssertFalse(RunHistoryLayout.showsNativeSplit(recap, split: true))
        XCTAssertTrue(RunHistoryLayout.showsNativeSplit([.history], split: true))
        XCTAssertEqual(RunHistoryLayout.nativeStackPath([.history], split: true), [])
        XCTAssertEqual(RunHistoryLayout.nativeStackPath([.history], split: false), [.history])
    }
}
