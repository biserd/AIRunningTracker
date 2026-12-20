import XCTest

final class LocalizationUITests: XCTestCase {
    func testLocalizedRecapFromRunHome() {
        continueAfterFailure = false
        let cases = [
            ("en", "en_US", "Year in Review"),
            ("es", "es_ES", "Resumen del año"),
            ("pt-BR", "pt_BR", "Retrospectiva do ano"),
            ("de", "de_DE", "Jahresrückblick"),
            ("it", "it_IT", "Riepilogo annuale"),
            ("ja", "ja_JP", "年間ハイライト"),
            ("fr", "fr_FR", "Bilan de l’année"),
            ("nl", "nl_NL", "Jaaroverzicht"),
            ("ko", "ko_KR", "올해의 기록"),
            ("pl", "pl_PL", "Podsumowanie roku"),
            ("sv", "sv_SE", "Årsöversikt"),
            ("zh-Hans", "zh_CN", "年度回顾"),
        ]
        for (code, locale, title) in cases {
            let app = XCUIApplication()
            app.launchArguments = ["--test-standalone", "--test-year-in-review", "--test-review-imported",
                                   "-AppleLanguages", "(\(code))", "-AppleLocale", locale]
            if ["de", "ko", "pl"].contains(code) { app.launchArguments.append("--test-dark-accessibility") }
            app.launch()
            let link = app.descendants(matching: .any)["home-year-in-review"].firstMatch
            XCTAssertTrue(link.waitForExistence(timeout: 12), code)
            XCTAssertTrue(link.isHittable, code)
            capture("Home " + code)
            link.tap()
            XCTAssertTrue(app.navigationBars[title].waitForExistence(timeout: 10), title)
            capture("Recap " + code)
            let makePoster = app.buttons["year-in-review-poster"]
            for _ in 0..<4 where !makePoster.isHittable { app.swipeUp(velocity: .slow) }
            XCTAssertTrue(makePoster.isHittable, code)
            makePoster.tap()
            let poster = app.descendants(matching: .any)["review-poster-image"].firstMatch
            XCTAssertTrue(poster.waitForExistence(timeout: 12), code)
            XCTAssertTrue(poster.label.contains("23:31"), code)
            if code != "en" {
                XCTAssertFalse(poster.label.contains("Time on feet"), code)
                XCTAssertFalse(poster.label.contains("Fastest recorded 5K"), code)
            }
            for _ in 0..<5 where !poster.isHittable { app.swipeUp(velocity: .slow) }
            capture("Localized poster " + code)
            app.terminate()
        }
    }

    private func capture(_ name: String) {
        let screenshot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        screenshot.name = name
        screenshot.lifetime = .keepAlways
        add(screenshot)
    }
}
