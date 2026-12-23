import XCTest
@testable import AITracker

final class FreeAnalysisTests: XCTestCase {
    func testRecapIsANavigationHintNotAnAuthenticationLink() throws {
        let key = UUID().uuidString
        func parse(_ path: String) -> RecapRoute? {
            URL(string: path).flatMap { RecapRoute($0) }
        }
        let valid = "https://aitracker.run/activity/123?recap=" + key
        XCTAssertEqual(parse(valid)?.activity, 123)
        XCTAssertEqual(parse(valid)?.attribution, UUID(uuidString: key))
        XCTAssertNil(parse(valid + "&token=test"))
        XCTAssertNil(parse(valid.replacingOccurrences(of: "123?", with: "0?")))
        XCTAssertNil(parse(valid.replacingOccurrences(of: "https:", with: "http:")))
        XCTAssertNil(parse(valid.replacingOccurrences(of: ".run/", with: ".run.example/")))
        XCTAssertNil(parse(valid.replacingOccurrences(of: key, with: "test")))
        XCTAssertNil(RecapRoute(push: 123).attribution)
    }
    func testVictoryLapWindowAndJanuaryDestination() throws {
        for day in ["2026-12-20", "2027-01-01", "2027-01-31"] {
            let date = try XCTUnwrap(ReviewDates.parse(day))
            XCTAssertEqual(NativeYearInReview.initialYear(now: date), 2026)
            XCTAssertTrue(VictoryLap.isOpen(year: 2026, now: date))
            XCTAssertFalse(VictoryLap.isOpen(year: 2025, now: date))
        }
        for day in ["2026-12-19", "2027-02-01"] {
            let date = try XCTUnwrap(ReviewDates.parse(day))
            XCTAssertFalse(VictoryLap.isOpen(year: 2026, now: date))
        }
    }
    func testVictoryLapCrossingsRequireCompleteHistory() {
        let months: [NativeYearInReview.Month] = [
            .init(month: 8, runCount: 4, distanceMeters: 5000),
            .init(month: 1, runCount: 1, distanceMeters: 2500),
            .init(month: 4, runCount: 2, distanceMeters: 2500),
            .init(month: 12, runCount: 0, distanceMeters: 0)
        ]
        XCTAssertEqual(VictoryLap.crossings(months: months, total: 10000), [1,4,8])
        XCTAssertEqual(VictoryLap.crossings(months: [months[0]], total: 5000), [8,8,8])
        XCTAssertEqual(VictoryLap.crossings(months: months, total: 11000), [])
        XCTAssertEqual(VictoryLap.crossings(months: months + [months[3]], total: 10000), [])
        XCTAssertEqual(VictoryLap.crossings(months: [], total: 0), [])
    }
    @MainActor func testStorePathsAreNavigationOnly() throws {
        let store = CoachStore()
        for destination in StoreDestination.allCases {
            store.receiveLink(try XCTUnwrap(URL(string: "https://new.aitracker.run/open/" + destination.rawValue)))
            XCTAssertEqual(store.pendingDestination, destination)
            XCTAssertTrue(store.needsSignIn)
            XCTAssertNil(store.signInFailure)
        }
        for bad in ["http://new.aitracker.run/open/coach", "https://new.aitracker.run/open/coach?token=x",
                    "https://example.org/open/run", "https://new.aitracker.run/open/buy",
                    "https://new.aitracker.run/auth/magic-link#token=x"] {
            XCTAssertNil(StoreDestination(try XCTUnwrap(URL(string: bad))))
        }
    }
    func testOnlyOneServerAssignedRunIsPermitted() throws {
        let preview = try XCTUnwrap(FreeAnalysisFixture.preview().selected)
        XCTAssertTrue(preview.allows(try FreeAnalysisFixture.detail()))
        let denied = [
            #"{"activity":{"id":41,"locked":false,"deepDiveLocked":false},"freeRunAnalysis":true,"locked":false}"#,
            #"{"activity":{"id":42,"locked":false,"deepDiveLocked":true},"freeRunAnalysis":true,"locked":false}"#,
            #"{"activity":{"id":42,"locked":true,"deepDiveLocked":false},"freeRunAnalysis":true,"locked":false}"#,
            #"{"activity":{"id":42,"locked":false,"deepDiveLocked":false},"freeRunAnalysis":false,"locked":false}"#,
            #"{"activity":{"id":42,"locked":false,"deepDiveLocked":false},"freeRunAnalysis":true,"locked":true}"#,
            #"{"activity":{"id":42}}"#
        ]
        for payload in denied {
            XCTAssertFalse(preview.allows(try JSONDecoder().decode(RunDetailResponse.self, from: Data(payload.utf8))))
        }
        for response in [
            #"{"status":"preparing","preview":null}"#,
            #"{"status":"ready","preview":{"activityId":43,"sourceData":{"activityId":42},"findings":["Steady"],"nextAction":"Rest"}}"#
        ] {
            XCTAssertNil(try JSONDecoder().decode(FreeAnalysisEnvelope.self, from: Data(response.utf8)).selected)
        }
    }

    @MainActor func testFreeEntryDoesNotOverrideOtherProvidersOrSubscriptions() {
        func eligible(connected: Bool = true, paid: Bool = false, sample: Bool = false) -> Bool {
            NativeOnboarding(sampleData: sample, stravaConnected: connected, syncStatus: nil, hasAccess: paid,
                             billingProvider: nil, appAccountToken: "example", purchasesAvailable: false).canCheckFreeAnalysis
        }
        XCTAssertTrue(eligible())
        XCTAssertFalse(eligible(connected: false))
        XCTAssertFalse(eligible(paid: true))
        XCTAssertFalse(eligible(sample: true))
        XCTAssertTrue(CoachAPI.isInsightReadPath("/api/premium-preview"))
        XCTAssertFalse(CoachAPI.isInsightReadPath("/api/premium-preview/retry"))
        XCTAssertFalse(CoachAPI.isRunPreparationPath("/api/premium-preview"))
    }

    func testRatingRequiresSeparateDaysAndRespectsCooldownAndVersion() throws {
        let suite = "test.review." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try XCTUnwrap(TimeZone(secondsFromGMT: 0))
        let policy = RunReviewPolicy(defaults: defaults, calendar: calendar)
        func day(_ d: Int) -> Date { Date(timeIntervalSince1970: Double(d * 86400 + 3600)) }
        policy.recordSave(account: "first", now: day(0))
        policy.recordSave(account: "first", now: day(0).addingTimeInterval(1800))
        XCTAssertFalse(policy.reserveRequest(account: "first", version: "1.1", now: day(0)))
        policy.recordSave(account: "first", now: day(1))
        XCTAssertFalse(policy.reserveRequest(account: "second", version: "1.1", now: day(1)))
        XCTAssertTrue(policy.reserveRequest(account: "first", version: "1.1", now: day(1)))
        XCTAssertFalse(policy.reserveRequest(account: "first", version: "1.2", now: day(120)))
        XCTAssertFalse(policy.reserveRequest(account: "first", version: "1.1", now: day(121)))
        XCTAssertTrue(policy.reserveRequest(account: "first", version: "1.2", now: day(121)))
    }
}
