import XCTest
@testable import AITracker

final class LocalizationTests: XCTestCase {
    func testArgumentsAreReorderedAndNeverReinterpreted() {
        XCTAssertEqual(RunCopy.render("{1} / {0}", ["{1}", "50%"]), "50% / {1}")
        XCTAssertNil(RunCopy.render("{0}", ["a", "b"]))
        XCTAssertNil(RunCopy.render("{2}", ["a"]))
    }

    func testLocalizedResourcesShipWithTheApp() throws {
        let app = Bundle.main
        var keys: Set<String>?
        for code in RunCopy.languages {
            XCTAssertTrue(app.localizations.contains(code), code)
            let folder = app.bundleURL.appendingPathComponent(code + ".lproj")
            func table(_ name: String) throws -> [String: String] {
                let data = try Data(contentsOf: folder.appendingPathComponent(name + ".strings"))
                return try XCTUnwrap(PropertyListSerialization.propertyList(from: data, format: nil) as? [String: String])
            }
            let strings = try table("Localizable")
            XCTAssertGreaterThan(strings.count, 1000)
            for key in [
                "Your new run has synced. How did it feel?",
                "Your running reminder is ready. Open your schedule.",
                "Notifications are connected.",
                "Tomorrow’s run briefing is ready.",
                "Your weekly running review is ready.",
                "Your coach has a check-in for you.",
                "Long run",
                "Rest day",
                "Training plan: {0}",
                "{0}  /  YEAR IN REVIEW",
                "Pull down to refresh",
                "Refresh running data",
                "Waiting for location permission…",
                "GPS ready",
                "Time and distance start after the countdown.",
                "Starting in {0}",
                "No reliable GPS signal yet",
                "Move outdoors with a clear view of the sky.",
            ] {
                let localized = try XCTUnwrap(strings[key], code + " " + key)
                if code != "en" { XCTAssertNotEqual(localized, key, code + " " + key) }
            }
            if let keys { XCTAssertEqual(Set(strings.keys), keys, code) }
            keys = Set(strings.keys)
            let permissions = try table("InfoPlist")
            XCTAssertEqual(permissions.count, 7)
            if code != "en" {
                XCTAssertNotEqual(strings["Year in Review"], "Year in Review")
                XCTAssertNotEqual(permissions["NSMicrophoneUsageDescription"], "Speak with your running coach when you start a voice conversation.")
            }
        }
    }
}
