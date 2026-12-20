import XCTest

final class FreeAnalysisUITests: XCTestCase {
    func testFreeAnalysisWithoutTrial() { exerciseReport(dark: false) }
    func testFreeAnalysisAtLargestTextSize() { exerciseReport(dark: true) }

    func testInlineOfferOnlyAfterReport() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-free-analysis", "--test-premium-ux"]
        app.launch()
        XCTAssertTrue(app.staticTexts["home-next-step"].firstMatch.waitForExistence(timeout: 12))
        capture("Run · immediate coaching and next step")
        let buy = app.buttons["continue-apple-purchase"].firstMatch
        for _ in 0..<6 where !buy.isHittable { app.swipeUp(velocity: .slow) }
        XCTAssertTrue(buy.isEnabled)
        XCTAssertEqual(buy.label, "Start free trial with Apple")
        capture("Run · eligible Apple trial")
        let dismiss = app.buttons["dismiss-home-offer"].firstMatch
        for _ in 0..<5 where !dismiss.isHittable { app.swipeUp(velocity: .slow) }
        dismiss.tap()
        XCTAssertTrue(app.buttons["View Premium options"].firstMatch.waitForExistence(timeout: 6))
        XCTAssertFalse(buy.exists)
    }

    func testWatchOfferNeedsAnActualReport() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-garmin-display", "--test-premium-ux"]
        app.launch()
        XCTAssertTrue(app.buttons["garmin-recovery"].firstMatch.waitForExistence(timeout: 12))
        XCTAssertFalse(app.buttons["continue-apple-purchase"].exists)
        app.terminate()
        app.launchArguments = ["--test-standalone", "--test-watch-report", "--test-premium-ux"]
        app.launch()
        XCTAssertTrue(app.staticTexts["garmin-report-title"].waitForExistence(timeout: 12))
        let buy = app.buttons["continue-apple-purchase"].firstMatch
        for _ in 0..<6 where !buy.isHittable { app.swipeUp(velocity: .slow) }
        XCTAssertEqual(buy.label, "Start free trial with Apple")
        capture("Garmin · plan after real summary")
    }

    private func exerciseReport(dark: Bool) {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-free-analysis", "--test-run-history"]
        if dark { app.launchArguments.append("--test-dark-accessibility") }
        app.launch()
        let tip = app.staticTexts["home-next-step"].firstMatch
        XCTAssertTrue(tip.waitForExistence(timeout: 12))
        XCTAssertTrue(tip.label.contains("conversational effort"))
        let entry = app.buttons["open-free-analysis"].firstMatch
        for _ in 0..<5 where !entry.isHittable { app.swipeUp(velocity: .slow) }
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
