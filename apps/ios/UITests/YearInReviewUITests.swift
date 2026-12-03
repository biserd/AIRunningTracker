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
        let capture = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        capture.name = dark ? "Free recap — dark, accessibility type" : "Free recap — default appearance"
        capture.lifetime = .keepAlways
        add(capture)
    }
}
