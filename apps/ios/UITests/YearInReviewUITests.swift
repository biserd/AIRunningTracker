import XCTest
import UIKit

final class YearInReviewUITests: XCTestCase {
    func testFreeRunnerCanOpenNativeRecap() { exercise(dark: false) }
    func testRecapRemainsAvailableAtAccessibilitySize() { exercise(dark: true) }

    private func exercise(dark: Bool) {
        let tablet = UIDevice.current.userInterfaceIdiom == .pad
        XCUIDevice.shared.orientation = tablet && !dark ? .landscapeLeft : .portrait
        defer { XCUIDevice.shared.orientation = .portrait }
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-year-in-review"]
        if dark { app.launchArguments += ["--test-dark-accessibility"] }
        app.launch()
        let sidebar = app.descendants(matching: .any)["sidebar-progress"].firstMatch
        let progress = tablet && sidebar.waitForExistence(timeout: 3) ? sidebar : app.tabBars.buttons["Progress"]
        XCTAssertTrue(progress.waitForExistence(timeout: 8))
        progress.tap()
        let recap = app.descendants(matching: .any)["year-in-review-link"].firstMatch
        XCTAssertTrue(recap.waitForExistence(timeout: 8))
        recap.tap()
        XCTAssertTrue(app.navigationBars["Year in Review"].waitForExistence(timeout: 8))
        let total = app.staticTexts["year-in-review-total"]
        XCTAssertTrue(total.waitForExistence(timeout: 8))
        XCTAssertTrue(total.label.contains("500"))
        XCTAssertTrue(total.label.contains("mi"))
        XCTAssertEqual(app.webViews.count, 0)
        XCTAssertFalse(app.buttons["See Premium options"].exists)
        capture(dark ? "Recap overview — dark, accessibility type" : "Recap overview — default appearance")
        let next = app.buttons["year-in-review-next"], previous = app.buttons["year-in-review-previous"]
        XCTAssertTrue(next.waitForExistence(timeout: 5))
        XCTAssertFalse(previous.isEnabled)
        for chapter in 1...5 {
            next.tap()
            let title = app.staticTexts["year-in-review-chapter-\(chapter)"]
            XCTAssertTrue(title.waitForExistence(timeout: 6), "Chapter \(chapter + 1) should open")
            if !dark && [1, 2, 5].contains(chapter) { capture("Recap chapter \(chapter + 1)") }
        }
        XCTAssertFalse(next.isEnabled)
        previous.tap()
        XCTAssertTrue(app.staticTexts["year-in-review-chapter-4"].waitForExistence(timeout: 6))
        XCTAssertFalse(app.buttons["See Premium options"].exists)
    }

    private func capture(_ name: String) {
        let screenshot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        screenshot.name = name
        screenshot.lifetime = .keepAlways
        add(screenshot)
    }
}
