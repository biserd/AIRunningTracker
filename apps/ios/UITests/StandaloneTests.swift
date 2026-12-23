import XCTest
import UIKit
final class StandaloneTests:XCTestCase {
    func testGPSPreparationWaitsCancelsAndStartsAfterCountdown() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-gps-start"]
        app.launch()
        let start = app.buttons["start-phone-run"]
        for _ in 0..<3 where !start.isHittable { app.swipeUp() }
        XCTAssertTrue(start.isHittable)
        start.tap()
        let waiting = app.staticTexts["gps-preparation-waiting"]
        let pause = app.buttons["run-pause-resume"]
        XCTAssertTrue(waiting.waitForExistence(timeout: 8))
        XCTAssertFalse(pause.exists)
        capture("GPS acquisition before any recording")
        app.buttons["fixture-gps-weak"].tap()
        XCTAssertTrue(waiting.exists)
        XCTAssertFalse(pause.exists)
        app.buttons["cancel-gps-preparation"].tap()
        XCTAssertTrue(start.waitForExistence(timeout: 8))
        XCTAssertFalse(pause.exists)
        // A second start still requires its own fresh GPS evidence.
        start.tap()
        XCTAssertTrue(waiting.waitForExistence(timeout: 8))
        app.buttons["fixture-gps-good"].tap()
        let countdown = app.staticTexts["gps-countdown"]
        XCTAssertTrue(countdown.waitForExistence(timeout: 2))
        XCTAssertFalse(pause.exists)
        capture("Three-second GPS-ready countdown")
        XCTAssertTrue(pause.waitForExistence(timeout: 10))
        XCTAssertEqual(pause.label, "Pause")
        XCTAssertFalse(countdown.exists)
        XCTAssertTrue(app.staticTexts["0.00 km"].exists)
        capture("Recording starts with zero distance")
    }

    func testGPSPreparationCancelIsReachableAtAccessibilitySize() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-gps-start", "--test-dark-accessibility", "--test-reduced-motion"]
        app.launch()
        let start = app.buttons["start-phone-run"]
        for _ in 0..<4 where !start.isHittable { app.swipeUp() }
        XCTAssertTrue(start.isHittable)
        start.tap()
        XCTAssertTrue(app.staticTexts["gps-preparation-waiting"].waitForExistence(timeout: 8))
        capture("GPS acquisition in dark appearance at accessibility size 5")
        let cancel = app.buttons["cancel-gps-preparation"]
        for _ in 0..<5 where !cancel.isHittable { app.swipeUp(velocity: .slow) }
        XCTAssertTrue(cancel.isHittable)
        cancel.tap()
        XCTAssertFalse(app.buttons["run-pause-resume"].exists)
    }

    func testBrandedOpeningWhileLoading() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-opening-preview"]
        app.launch()
        XCTAssertTrue(app.descendants(matching: .any)["opening-run-analytics"].firstMatch.waitForExistence(timeout: 6))
        capture("Branded running-track launch, light appearance")
        XCTAssertTrue(app.buttons["Email me a sign-in link"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.descendants(matching: .any)["opening-run-analytics"].firstMatch.exists)
    }

    func testOpeningReducedMotionAtAccessibilityTextSize() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-opening-preview", "--test-dark-accessibility", "--test-reduced-motion"]
        app.launch()
        let status = app.descendants(matching: .any)["opening-run-analytics"].firstMatch
        XCTAssertTrue(status.waitForExistence(timeout: 6))
        XCTAssertTrue(status.isHittable)
        capture("Static opening artwork, dark appearance and accessibility size 5")
        XCTAssertTrue(app.buttons["Email me a sign-in link"].waitForExistence(timeout: 15))
    }

    func testDashboardRefreshHintSupportsPullAndTap() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-home-refresh"]
        app.launch()
        let refresh = app.buttons["dashboard-refresh"]
        XCTAssertTrue(refresh.waitForExistence(timeout: 10))
        XCTAssertTrue(refresh.isHittable)
        capture("Dashboard with visible pull-to-refresh hint")
        // Exercise the native List's actual pull gesture, not a drag anchored
        // to a Button whose position is moving with the scroll view. A fixed
        // 240pt drag did not cross the threshold on the 874pt-tall iPhone.
        let list = app.collectionViews.containing(.button, identifier: "dashboard-refresh").firstMatch
        XCTAssertTrue(list.exists)
        let start = list.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.25))
        let end = list.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.85))
        let updated = NSPredicate(format: "value BEGINSWITH %@", "Updated")
        var pulled = false
        for _ in 0..<2 {
            start.press(forDuration: 0.05, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.5)
            if XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: updated, object: refresh)], timeout: 6) == .completed {
                pulled = true
                break
            }
        }
        XCTAssertTrue(pulled, "A native pull-down gesture must refresh the dashboard; tapping is tested separately.")
        capture("Dashboard after native pull-to-refresh")
        app.terminate()
        app.launchArguments.append("--test-dark-accessibility")
        app.launch()
        XCTAssertTrue(refresh.waitForExistence(timeout: 10))
        capture("Refresh hint at accessibility size 5")
        refresh.tap()
        expectation(for: updated, evaluatedWith: refresh)
        waitForExpectations(timeout: 6)
    }

    func testDiscardBesidePauseAndConfirmationPreservesDraftOnCancel() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-run-display", "--test-run-active"]
        app.launch()
        let pause = app.buttons["run-pause-resume"]
        let discard = app.buttons["discard-phone-run"]
        XCTAssertTrue(pause.waitForExistence(timeout: 10))
        XCTAssertTrue(discard.isHittable)
        XCTAssertGreaterThanOrEqual(discard.frame.height, 44)
        XCTAssertEqual(pause.frame.midY, discard.frame.midY, accuracy: 4)
        capture("Discard beside pause, all recording controls visible")
        discard.tap()
        let confirmation = app.alerts["Discard this unfinished run?"]
        XCTAssertTrue(confirmation.waitForExistence(timeout: 5))
        capture("Confirmation before destructive action")
        confirmation.buttons["Cancel"].tap()
        XCTAssertEqual(pause.label, "Pause")
        pause.tap()
        XCTAssertEqual(pause.label, "Resume")
        XCTAssertTrue(discard.isHittable)
        discard.tap()
        XCTAssertTrue(confirmation.waitForExistence(timeout: 5))
        confirmation.buttons["Discard run"].tap()
        XCTAssertTrue(app.buttons["start-phone-run"].waitForExistence(timeout: 8))
        XCTAssertFalse(discard.exists)
    }

    func testNewRunnerCanContinueWithoutOpeningConnections() {
        let app=XCUIApplication()
        app.launchArguments=["--test-standalone", "--test-first-run-setup"]
        app.launch()
        let continueButton=app.buttons["setup-continue-to-run"]
        XCTAssertTrue(continueButton.waitForExistence(timeout: 10))
        XCTAssertTrue(continueButton.isHittable)
        XCTAssertFalse(app.buttons["Connect Garmin"].exists)
        XCTAssertFalse(app.buttons["Connect Strava"].exists)
        capture("Setup prioritizes the first run without a provider")
        continueButton.tap()
        let start=app.buttons["start-phone-run"]
        XCTAssertTrue(start.waitForExistence(timeout: 8))
        XCTAssertTrue(start.isEnabled)
        XCTAssertFalse(app.buttons["continue-apple-purchase"].exists)
        capture("First Run screen reached in one setup tap")
    }
    func testFreeAccountOpensRunWithoutProviderOrPaywall() {
        XCUIDevice.shared.orientation = UIDevice.current.userInterfaceIdiom == .pad ? .landscapeLeft : .portrait
        defer { XCUIDevice.shared.orientation = .portrait }
        let app=XCUIApplication();app.launchArguments=["--test-standalone"];app.launch()
        XCTAssertTrue(app.buttons["start-phone-run"].waitForExistence(timeout:10))
        XCTAssertTrue(app.buttons["start-phone-run"].isEnabled)
        XCTAssertFalse(app.buttons["Connect Strava"].exists)
        XCTAssertFalse(app.buttons["Subscribe"].exists)
        capture("Free account Run home")
        if UIDevice.current.userInterfaceIdiom == .pad {
            let coach = app.descendants(matching: .any)["sidebar-coach"].firstMatch
            XCTAssertTrue(coach.waitForExistence(timeout: 5)); coach.tap()
        }
        else { app.tabBars.buttons["Coach"].tap() }
        XCTAssertTrue(app.staticTexts["Know what to run next"].waitForExistence(timeout:5))
        XCTAssertFalse(app.buttons["continue-apple-purchase"].exists)
        if UIDevice.current.userInterfaceIdiom == .pad { app.descendants(matching:.any)["sidebar-runs"].firstMatch.tap() }
        else { app.tabBars.buttons["Run"].tap() }
        XCTAssertTrue(app.buttons["start-phone-run"].waitForExistence(timeout:5))
    }
    func testRecordingDisplayAndEffortFormAreReachable() {
        let app=XCUIApplication();app.launchArguments=["--test-standalone","--test-run-display"];app.launch()
        XCTAssertTrue(app.descendants(matching:.any)["live-run-map"].firstMatch.waitForExistence(timeout:10))
        let lapPace = app.staticTexts["Current lap pace"]
        for _ in 0..<4 where !lapPace.isHittable {
            let edge = app.coordinate(withNormalizedOffset: CGVector(dx: 0.07, dy: 0.63))
            edge.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.07, dy: 0.31)))
        }
        XCTAssertTrue(lapPace.exists)
        XCTAssertTrue(app.buttons["finish-phone-run"].exists)
        capture("Standalone live route and recording metrics")
        for _ in 0..<4 { if app.buttons["finish-phone-run"].isHittable { break }; app.swipeUp() }
        app.buttons["finish-phone-run"].tap()
        XCTAssertTrue(app.navigationBars["Save your run"].waitForExistence(timeout:5))
        XCTAssertTrue(app.staticTexts["1 = very easy · 10 = maximum effort"].exists)
        XCTAssertTrue(app.buttons["Save run"].exists)
        capture("Standalone save effort and notes")
    }
    func testProfileMilesAndRecordingActionsStayReachable() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-run-display", "--test-run-active", "--test-profile-miles"]
        app.launch()
        XCTAssertTrue(app.staticTexts["1.55 mi"].waitForExistence(timeout: 10))
        XCTAssertFalse(app.segmentedControls.buttons["Miles"].exists)
        XCTAssertFalse(app.buttons["Talk to your coach"].exists)
        XCTAssertFalse(app.buttons["Disconnect sensor"].exists)
        let pause = app.buttons["run-pause-resume"], finish = app.buttons["finish-phone-run"]
        XCTAssertTrue(pause.isHittable); XCTAssertTrue(finish.isHittable)
        let lap = app.buttons["run-mark-lap"]
        XCTAssertTrue(lap.isHittable)
        XCTAssertTrue(lap.isEnabled)
        XCTAssertGreaterThanOrEqual(lap.frame.height, 44)
        capture("Simple recording with saved miles and pinned controls")
        pause.tap()
        XCTAssertTrue(app.staticTexts["Paused"].waitForExistence(timeout: 5))
        XCTAssertEqual(pause.label, "Resume")
        XCTAssertFalse(lap.isEnabled)
        app.buttons["run-toolbar-settings"].tap()
        XCTAssertTrue(app.navigationBars["Run settings"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ OR value == %@", "Miles", "Miles")).firstMatch.waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Connect heart-rate sensor"].exists)
        XCTAssertFalse(app.buttons["Disconnect sensor"].exists)
        capture("Run settings follow profile units")
        app.buttons["Done"].tap()
        XCTAssertTrue(finish.isHittable)
        finish.tap()
        XCTAssertTrue(app.buttons["Save run"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Save run"].isHittable)
    }
    func testRecordingControlsRemainReachableAtAccessibilityTextSize() {
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments = [
            "--test-standalone", "--test-run-display", "--test-run-active", "--test-dark-accessibility"
        ]
        app.launch()
        let pause = app.buttons["run-pause-resume"]
        let finish = app.buttons["finish-phone-run"]
        XCTAssertTrue(pause.waitForExistence(timeout: 10))
        XCTAssertTrue(pause.isHittable)
        XCTAssertTrue(finish.isHittable)
        XCTAssertTrue(app.buttons["discard-phone-run"].isHittable)
        XCTAssertGreaterThanOrEqual(finish.frame.height, 44)
        capture("Recording controls in dark appearance with accessibility size 5")
        pause.tap()
        XCTAssertEqual(pause.label, "Resume")
        finish.tap()
        XCTAssertTrue(app.navigationBars["Save your run"].waitForExistence(timeout: 8))
    }
    func testGarminReportOpensSourceRunWithoutStrava() {
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone","--test-watch-report","--test-dark-accessibility"]
        app.launch()
        XCTAssertTrue(app.staticTexts["garmin-report-title"].waitForExistence(timeout: 12))
        let result = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "6 sec/km faster")).firstMatch
        for _ in 0..<5 { if result.isHittable { break }; app.swipeUp() }
        XCTAssertTrue(result.exists)
        capture("Garmin watch report at accessibility size")
        let open = app.buttons["garmin-open-run"]
        for _ in 0..<5 { if open.isHittable { break }; app.swipeUp() }
        XCTAssertTrue(open.isHittable)
        open.tap()
        XCTAssertTrue(app.navigationBars["Park loop"].waitForExistence(timeout: 10))
        // SwiftUI exposes LabeledContent as a single accessible label, even at AX sizes.
        let time = app.staticTexts["Running time, 27:30"]
        for _ in 0..<4 { if time.isHittable { break }; app.swipeUp() }
        XCTAssertTrue(time.exists)
        capture("Selected Garmin run detail at accessibility size")
    }

    func testGarminConnectionAndRecoveryAreVisibleWithoutStrava() {
        XCUIDevice.shared.orientation = UIDevice.current.userInterfaceIdiom == .pad ? .landscapeLeft : .portrait
        defer { XCUIDevice.shared.orientation = .portrait }
        let app = XCUIApplication()
        app.launchArguments = ["--test-standalone", "--test-garmin-display"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Garmin connected"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Waiting for your first direct Garmin run")).firstMatch.exists)
        let recovery = app.buttons["garmin-recovery"]
        for _ in 0..<4 { if recovery.isHittable { break }; app.swipeUp() }
        XCTAssertTrue(recovery.isHittable)
        capture("Run with connected Garmin delivery status")
        recovery.tap()
        XCTAssertTrue(app.navigationBars["Garmin recovery"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["8h 0m"].waitForExistence(timeout: 5))
        for _ in 0..<4 { if app.staticTexts["42 ms"].isHittable { break }; app.swipeUp() }
        XCTAssertTrue(app.staticTexts["42 ms"].exists)
        capture("Private Garmin sleep and HRV in the existing app")
        if UIDevice.current.userInterfaceIdiom == .pad {
            let settings = app.descendants(matching: .any)["sidebar-settings"].firstMatch
            XCTAssertTrue(settings.waitForExistence(timeout: 5)); settings.tap()
        } else { app.tabBars.buttons["Settings"].tap() }
        let signOut = app.buttons["Sign out"]
        for _ in 0..<5 { if signOut.isHittable { break }; app.swipeUp() }
        signOut.tap()
        app.buttons.matching(identifier: "confirm-sign-out").firstMatch.tap()
        XCTAssertTrue(app.buttons["Email me a sign-in link"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["42 ms"].exists)
        XCTAssertFalse(app.navigationBars["Garmin recovery"].exists)
    }
    private func capture(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name; attachment.lifetime = .keepAlways; add(attachment)
    }
}
