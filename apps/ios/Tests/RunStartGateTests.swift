import XCTest
@testable import AITracker

final class RunStartGateTests: XCTestCase {
    private let base = Date(timeIntervalSince1970: 1_790_000_000)

    func testNoStartFromCachedWeakInvalidOrFutureFixes() {
        var gate = RunStartGate(now: base, uptime: 100)
        for (offset, accuracy, valid) in [(-2.0, 5.0, true), (0.1, 80.0, true),
                                          (0.2, -1.0, true), (0.3, 4.0, false),
                                          (40.0, 5.0, true)] {
            gate.receive(timestamp: base.addingTimeInterval(offset), accuracy: accuracy,
                         coordinateValid: valid, now: base.addingTimeInterval(1), uptime: 101)
            XCTAssertEqual(gate.decision(now: base.addingTimeInterval(1), uptime: 101), .searching)
        }
        XCTAssertEqual(gate.decision(now: base.addingTimeInterval(60), uptime: 160), .timedOut)
    }

    func testRequiresThreeFullSecondsAfterAUsableFix() {
        var gate = RunStartGate(now: base, uptime: 100)
        XCTAssertEqual(gate.decision(now: base.addingTimeInterval(20), uptime: 120), .searching)
        let fix = base.addingTimeInterval(20)
        gate.receive(timestamp: fix, accuracy: 10, coordinateValid: true, now: fix, uptime: 120)
        XCTAssertEqual(gate.decision(now: fix, uptime: 120), .countdown(3))
        XCTAssertEqual(gate.decision(now: fix.addingTimeInterval(1), uptime: 121), .countdown(2))
        XCTAssertEqual(gate.decision(now: fix.addingTimeInterval(2.9), uptime: 122.9), .countdown(1))
        XCTAssertEqual(gate.decision(now: fix.addingTimeInterval(3), uptime: 123), .ready)
        // The actual recording is created at GO, not at the original tap or
        // the first fix. No warmup time, distance, or route enters its payload.
        let run = PhoneRecording(now: fix.addingTimeInterval(3))
        XCTAssertEqual(run.startedAt, base.addingTimeInterval(23))
        XCTAssertEqual(run.seconds, 0)
        XCTAssertEqual(run.distance, 0)
        XCTAssertTrue(run.fixes.isEmpty)
    }

    func testLossOfAccuracyOrStalenessRestartsCountdown() {
        var gate = RunStartGate(now: base, uptime: 100)
        gate.receive(timestamp: base, accuracy: 8, coordinateValid: true, now: base, uptime: 100)
        gate.receive(timestamp: base.addingTimeInterval(1), accuracy: 70, coordinateValid: true,
                     now: base.addingTimeInterval(1), uptime: 101)
        XCTAssertEqual(gate.decision(now: base.addingTimeInterval(3), uptime: 103), .searching)
        let newFix = base.addingTimeInterval(4)
        gate.receive(timestamp: newFix, accuracy: 9, coordinateValid: true, now: newFix, uptime: 104)
        XCTAssertEqual(gate.decision(now: newFix, uptime: 104), .countdown(3))
        XCTAssertEqual(gate.decision(now: base.addingTimeInterval(10), uptime: 110), .searching)
        // A newer sample after a stale gap must start a new countdown.
        let regained = base.addingTimeInterval(11)
        gate.receive(timestamp: regained, accuracy: 10, coordinateValid: true, now: regained, uptime: 111)
        XCTAssertEqual(gate.decision(now: regained, uptime: 111), .countdown(3))
        XCTAssertEqual(gate.decision(now: base.addingTimeInterval(14), uptime: 114), .ready)
    }

    func testOutOfOrderFixCannotRestoreLostSignalAndWallClockCannotSkipCountdown() {
        var gate = RunStartGate(now: base, uptime: 100)
        let initial = base.addingTimeInterval(1)
        gate.receive(timestamp: initial, accuracy: 6, coordinateValid: true, now: initial, uptime: 101)
        let weak = base.addingTimeInterval(2)
        gate.receive(timestamp: weak, accuracy: 40, coordinateValid: true, now: weak, uptime: 102)
        gate.receive(timestamp: initial, accuracy: 6, coordinateValid: true, now: weak, uptime: 102)
        XCTAssertEqual(gate.decision(now: weak, uptime: 102), .searching)
        let fresh = base.addingTimeInterval(3)
        gate.receive(timestamp: fresh, accuracy: 9, coordinateValid: true, now: fresh, uptime: 103)
        XCTAssertEqual(gate.decision(now: fresh.addingTimeInterval(4), uptime: 104), .countdown(2))
    }

    func testFixJustBeforeTimeoutCanCompleteCountdown() {
        var gate = RunStartGate(now: base, uptime: 100)
        let fix = base.addingTimeInterval(59)
        gate.receive(timestamp: fix, accuracy: 8, coordinateValid: true, now: fix, uptime: 159)
        XCTAssertEqual(gate.decision(now: base.addingTimeInterval(60), uptime: 160), .countdown(2))
        XCTAssertEqual(gate.decision(now: base.addingTimeInterval(62), uptime: 162), .ready)
    }
}
