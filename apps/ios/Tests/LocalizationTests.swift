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
