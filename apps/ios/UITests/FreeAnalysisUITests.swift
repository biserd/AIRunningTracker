import XCTest

final class FreeAnalysisUITests: XCTestCase {
    func testFreeAnalysisWithoutTrial() { exerciseReport(dark: false) }
    func testFreeAnalysisAtLargestTextSize() { exerciseReport(dark: true) }

    private func exerciseReport(dark: Bool) {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-free-analysis", "--test-run-history"]
        if dark { app.launchArguments.append("--test-dark-accessibility") }
        app.launch()
        let entry = app.buttons["open-free-analysis"].firstMatch
        XCTAssertTrue(entry.waitForExistence(timeout: 12))
        capture(dark ? "Free Run home AX" : "Run with free analysis")
        entry.tap()
        let report = app.descendants(matching: .any)["analysis-next-step"].firstMatch
        for _ in 0..<5 where !report.waitForExistence(timeout: 1) { app.swipeUp() }
        XCTAssertTrue(report.exists)
        XCTAssertFalse(app.buttons["See Premium plans for more runs"].exists)
        capture(dark ? "Personalized analysis AX" : "Personalized analysis")
        app.buttons["Done"].firstMatch.tap()
        XCTAssertTrue(entry.waitForExistence(timeout: 6))
    }

    private func capture(_ label: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = label
        shot.lifetime = .keepAlways
        add(shot)
    }
}
