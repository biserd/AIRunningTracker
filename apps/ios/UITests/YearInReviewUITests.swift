import XCTest
import UIKit

final class YearInReviewUITests: XCTestCase {
    func testRecapLinkOpensTheFreeStory() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-year-in-review", "--test-recap-entry"]
        app.launch()
        XCTAssertTrue(app.navigationBars["Year in Review"].waitForExistence(timeout: 12))
        XCTAssertTrue(app.buttons["year-in-review-full-story"].waitForExistence(timeout: 8))
        capture("Direct recap destination")
    }
    func testFreeRunnerCanOpenNativeRecap() { exercise(dark: false) }
    func testRecapRemainsAvailableAtAccessibilitySize() { exercise(dark: true) }

    func testSyncedPosterAtAccessibilitySize() {
        let app = openRecap(dark: true, fromHome: true, imported: true)
        let button = app.buttons["year-in-review-poster"]
        for _ in 0..<4 where !button.isHittable { app.swipeUp(velocity: .slow) }
        XCTAssertTrue(button.isHittable)
        button.tap()
        let poster = app.descendants(matching: .any)["review-poster-image"].firstMatch
        XCTAssertTrue(poster.waitForExistence(timeout: 12))
        XCTAssertTrue(poster.label.contains("23:31"))
        XCTAssertTrue(poster.label.contains("Strava"))
        XCTAssertTrue(poster.label.contains("Elevation gain"))
        XCTAssertTrue(poster.label.contains("Ran on 99 of"))
        XCTAssertTrue(poster.label.contains("Time on feet"))
        XCTAssertTrue(poster.label.contains("Distance by month"))
        XCTAssertTrue(poster.label.contains("Fastest recorded 5K"))
        capture("Synced poster controls - dark accessibility")
        for _ in 0..<5 where !poster.isHittable { app.swipeUp(velocity: .slow) }
        capture("Synced poster preview - dark accessibility")
    }

    private func openRecap(dark: Bool, fromHome: Bool = false, resize: Bool = false, privateStreak: Bool = false, imported: Bool = false) -> XCUIApplication {
        let tablet = UIDevice.current.userInterfaceIdiom == .pad
        XCUIDevice.shared.orientation = tablet && !dark ? .landscapeLeft : .portrait
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-year-in-review"]
        if imported { app.launchArguments += ["--test-review-imported"] }
        if dark { app.launchArguments += ["--test-dark-accessibility"] }
        if resize { app.launchArguments += ["--test-history-resize"] }
        if privateStreak { app.launchArguments += ["--test-review-private-streak"] }
        if privateStreak && !dark {
            app.launchArguments += ["--test-hold-reel-finale", "--test-capture-reel-exports"]
        }
        app.launch()
        if !fromHome {
            let sidebar = app.descendants(matching: .any)["sidebar-progress"].firstMatch
            let progress = tablet && sidebar.waitForExistence(timeout: 3) ? sidebar : app.tabBars.buttons["Progress"]
            XCTAssertTrue(progress.waitForExistence(timeout: 8))
            progress.tap()
        }
        let recap = app.descendants(matching: .any)[fromHome ? "home-year-in-review" : "year-in-review-link"].firstMatch
        XCTAssertTrue(recap.waitForExistence(timeout: 8))
        XCTAssertTrue(recap.isHittable, "The recap link must be reachable without scrolling")
        if fromHome { capture(dark ? "Run home — dark, accessibility type" : "Run home — Year in Review first") }
        recap.tap()
        XCTAssertTrue(app.navigationBars["Year in Review"].waitForExistence(timeout: 8))
        return app
    }

    func testFreeRunnerCanGenerateAndPreviewReel() {
        let tablet = UIDevice.current.userInterfaceIdiom == .pad
        let app = openRecap(dark: false, fromHome: true, resize: tablet, privateStreak: true)
        defer { XCUIDevice.shared.orientation = .portrait }
        if tablet {
            let resize = app.buttons["history-test-resize"]
            XCTAssertTrue(resize.waitForExistence(timeout: 5))
            resize.tap()
            XCTAssertTrue(app.navigationBars["Year in Review"].exists)
            XCTAssertTrue(app.buttons["year-in-review-reel"].isHittable)
            resize.tap()
            XCTAssertTrue(app.navigationBars["Year in Review"].exists)
        }
        let reel = app.buttons["year-in-review-reel"]
        XCTAssertTrue(reel.isHittable)
        reel.tap()
        XCTAssertTrue(app.navigationBars["Your running reel"].waitForExistence(timeout: 8))
        let streak = app.descendants(matching: .any)["review-reel-private-streak"].firstMatch
        XCTAssertTrue(streak.waitForExistence(timeout: 5))
        XCTAssertTrue(streak.label.contains("13 weeks"))
        XCTAssertTrue(streak.label.contains("not in the shared video"))
        let share = app.descendants(matching: .any)["review-reel-share"].firstMatch
        XCTAssertTrue(share.waitForExistence(timeout: 95))
        XCTAssertTrue(share.isHittable && share.isEnabled)
        let save = app.buttons["review-reel-save-photos"]
        XCTAssertTrue(save.waitForExistence(timeout: 5))
        XCTAssertTrue(save.isHittable && save.isEnabled)
        let advancing = app.staticTexts["review-reel-playback-advanced"]
        XCTAssertTrue(advancing.waitForExistence(timeout: 8), "The exported reel must advance without a play tap")
        XCTAssertFalse(app.buttons["See Premium options"].exists)
        capture("Generated reel playing before Share")
        let finale = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", "Private finale visible"), object: streak)
        XCTAssertEqual(XCTWaiter.wait(for: [finale], timeout: 18), .completed)
        capture("Full private 13-week streak in the final lap")
        #if targetEnvironment(simulator)
        let sound = app.switches.matching(identifier: "review-reel-sound").firstMatch
        XCTAssertTrue(sound.waitForExistence(timeout: 5))
        // On short phones the persistent Share bar can cover the offscreen
        // switch. Scroll the sheet, rather than tapping through the bar.
        for _ in 0..<4 where !sound.isHittable || sound.frame.intersects(share.frame) {
            let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.72))
            let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.32))
            from.press(forDuration: 0.05, thenDragTo: to)
        }
        guard sound.isHittable, !sound.frame.intersects(share.frame) else {
            XCTFail("The sound control must be reachable by scrolling past the Share bar")
            return
        }
        sound.tap()
        let scoredShare = app.descendants(matching: .any)["review-reel-share-with-sound"].firstMatch
        XCTAssertTrue(scoredShare.waitForExistence(timeout: 25), "The same reel must be available with optional sound")
        XCTAssertEqual(sound.value as? String, "1")
        save.tap()
        let saved = app.alerts["Reel saved"]
        if !saved.waitForExistence(timeout: 4) {
            let photoPermission = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.buttons["Allow"].firstMatch
            if photoPermission.waitForExistence(timeout: 6) { photoPermission.tap() }
        }
        XCTAssertTrue(saved.waitForExistence(timeout: 12), "The generated MP4 should be added to the simulator photo library")
        if saved.exists { saved.buttons["OK"].tap() }
        XCTAssertTrue(scoredShare.exists, "Saving a copy must not take away the original share file")
        #endif
        app.buttons["review-reel-done"].tap()
        XCTAssertTrue(reel.waitForExistence(timeout: 5))
        app.navigationBars["Year in Review"].buttons.firstMatch.tap()
        XCTAssertTrue(app.descendants(matching: .any)["home-year-in-review"].firstMatch.waitForExistence(timeout: 5))
    }

    func testPrivateStreakIsReadableAtAccessibilitySize() {
        let app = openRecap(dark: true, fromHome: true, privateStreak: true)
        defer { XCUIDevice.shared.orientation = .portrait }
        let reel = app.buttons["year-in-review-reel"]
        // At accessibility sizes the recap intentionally puts totals first.
        // Let XCTest scroll the native control into view before tapping it.
        XCTAssertTrue(reel.waitForExistence(timeout: 8))
        reel.tap()
        XCTAssertTrue(app.navigationBars["Your running reel"].waitForExistence(timeout: 8))
        let streak = app.descendants(matching: .any)["review-reel-private-streak"].firstMatch
        XCTAssertTrue(streak.waitForExistence(timeout: 8))
        for _ in 0..<3 where !streak.isHittable { app.swipeUp(velocity: .slow) }
        XCTAssertTrue(streak.isHittable)
        XCTAssertTrue(streak.label.contains("13 weeks"))
        capture("Full private streak in dark mode at accessibility size")
    }

    private func exercise(dark: Bool) {
        let tablet = UIDevice.current.userInterfaceIdiom == .pad
        let app = openRecap(dark: dark, fromHome: dark)
        defer { XCUIDevice.shared.orientation = .portrait }
        let total = app.descendants(matching: .any)["year-in-review-total"].firstMatch
        capture(dark ? "Recap overview — dark, accessibility type" : "Recap overview — default appearance")
        for _ in 0..<3 where !total.exists { app.swipeUp(velocity: .slow) }
        XCTAssertTrue(total.waitForExistence(timeout: 8))
        XCTAssertTrue(total.label.contains("500"))
        XCTAssertTrue(total.label.contains("mi"))
        XCTAssertEqual(app.webViews.count, 0)
        XCTAssertFalse(app.buttons["See Premium options"].exists)
        if dark {
            for _ in 0..<4 where !total.isHittable { app.swipeUp(velocity: .slow) }
            XCTAssertTrue(total.isHittable)
            capture("Year totals — dark, accessibility type")
            return
        }
        let story = app.buttons["year-in-review-full-story"]
        XCTAssertTrue(story.isHittable, "The running story should open without scrolling")
        story.tap()
        XCTAssertTrue(app.navigationBars["Your running story"].waitForExistence(timeout: 8))
        let next = app.buttons["year-in-review-next"], previous = app.buttons["year-in-review-previous"]
        XCTAssertTrue(next.waitForExistence(timeout: 5))
        XCTAssertFalse(previous.isEnabled)
        let play = app.buttons["review-play-year"]
        XCTAssertTrue(play.waitForExistence(timeout: 6))
        play.tap()
        let advanced = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == YES"), object: previous)
        XCTAssertEqual(XCTWaiter.wait(for: [advanced], timeout: 16), .completed)
        play.tap()
        previous.tap()
        XCTAssertTrue(app.staticTexts["year-in-review-chapter-0"].waitForExistence(timeout: 6))
        for chapter in 1...6 {
            next.tap()
            let title = app.staticTexts["year-in-review-chapter-\(chapter)"]
            XCTAssertTrue(title.waitForExistence(timeout: 6), "Chapter \(chapter + 1) should open")
            if chapter == 1 {
                XCTAssertTrue(app.staticTexts["review-monthly-chart-title"].waitForExistence(timeout: 5))
                let measure = app.segmentedControls["year-in-review-measure"].firstMatch
                XCTAssertTrue(measure.waitForExistence(timeout: 6))
                measure.buttons["Runs"].tap()
                let readout = app.staticTexts["review-month-readout"].firstMatch
                XCTAssertTrue(readout.label.contains("14 runs"), readout.label)
                measure.buttons["Total"].tap()
                XCTAssertTrue(readout.label.contains("Through"), readout.label)
                capture("Month comparison - running total")
                measure.buttons["Distance"].tap()
            }
            if !dark && [1, 2, 5].contains(chapter) { capture("Recap chapter \(chapter + 1)") }
        }
        let finish = app.buttons["year-in-review-finish-poster"]
        XCTAssertTrue(finish.waitForExistence(timeout: 5))
        finish.tap()
        XCTAssertTrue(app.navigationBars["Your running poster"].waitForExistence(timeout: 8))
        let dimensions = app.staticTexts["review-poster-dimensions"]
        XCTAssertTrue(dimensions.waitForExistence(timeout: 8))
        XCTAssertTrue(dimensions.label.contains("2160 × 2700"))
        let scope = app.staticTexts["review-poster-chart-scope"]
        XCTAssertTrue(scope.label.contains("runs recorded in RunAnalytics only"))
        let share = app.descendants(matching: .any)["review-poster-share"].firstMatch
        XCTAssertTrue(share.waitForExistence(timeout: 12))
        if !dark {
            let image = app.descendants(matching: .any)["review-poster-image"].firstMatch
            if !image.isHittable { app.swipeUp(velocity: .slow) }
            XCTAssertTrue(image.waitForExistence(timeout: 6))
            XCTAssertEqual(image.value as? String, "Feed")
            XCTAssertTrue(image.label.contains("Distance by month"))
            XCTAssertTrue(image.label.contains("Time on feet"))
            XCTAssertTrue(image.label.contains("Fastest recorded 5K: 23:31"))
            XCTAssertTrue(image.label.contains("Favorite day to run"))
            capture("Feed poster with monthly chart")
            if tablet {
                app.buttons["Stories"].firstMatch.tap()
            } else {
                app.swipeDown(velocity: .slow)
                app.buttons["Stories"].firstMatch.tap()
            }
            let stories = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@", "2160 × 3840"),
                                                    object: dimensions)
            XCTAssertEqual(XCTWaiter.wait(for: [stories], timeout: 8), .completed)
            if !image.isHittable { app.swipeUp(velocity: .slow) }
            let rendered = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", "Stories"), object: image)
            // Rendering the 2160 × 3840 poster can exceed 12s on a busy CI simulator.
            XCTAssertEqual(XCTWaiter.wait(for: [rendered], timeout: 40), .completed)
            XCTAssertTrue(image.label.contains("Distance by month"))
            XCTAssertTrue(image.label.contains("Highest point reached"))
            XCTAssertTrue(image.label.contains("Earliest start"))
            if !tablet { app.swipeUp(velocity: .slow) }
            capture("Stories poster with monthly chart")
        }
        app.buttons["review-poster-done"].tap()
        previous.tap()
        XCTAssertTrue(app.staticTexts["year-in-review-chapter-5"].waitForExistence(timeout: 6))
        XCTAssertFalse(app.buttons["See Premium options"].exists)
    }

    private func capture(_ name: String) {
        let screenshot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        screenshot.name = name
        screenshot.lifetime = .keepAlways
        add(screenshot)
    }
}
