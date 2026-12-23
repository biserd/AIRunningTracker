import Foundation

/// An in-memory gate. It deliberately stores no coordinates or workout
/// data. Date validates GPS samples; monotonic uptime drives the countdown.
struct RunStartGate {
    enum Decision: Equatable {
        case searching
        case countdown(Int)
        case ready
        case timedOut
    }

    static let maximumAccuracy = 30.0 // Same threshold as recorded route fixes.
    static let maximumAge: TimeInterval = 5
    static let countdownLength: TimeInterval = 3
    static let searchLimit: TimeInterval = 60

    private let requestedAt: Date
    private let requestedUptime: TimeInterval
    private var latestObservation: Date?
    private var reliableAt: Date?
    private var countdownDeadline: TimeInterval?

    init(now: Date, uptime: TimeInterval) {
        requestedAt = now
        requestedUptime = uptime
    }

    mutating func receive(timestamp: Date, accuracy: Double, coordinateValid: Bool,
                          now: Date, uptime: TimeInterval) {
        // Never let a cached pre-start fix, future timestamp, or out-of-order
        // sample refresh the countdown's evidence.
        guard timestamp >= requestedAt, timestamp <= now.addingTimeInterval(1),
              latestObservation.map({ timestamp > $0 }) ?? true else { return }
        if !hasFreshSignal(at: now) { loseSignal() }
        latestObservation = timestamp
        guard coordinateValid, accuracy.isFinite, accuracy >= 0, accuracy <= Self.maximumAccuracy,
              now.timeIntervalSince(timestamp) <= Self.maximumAge else {
            loseSignal()
            return
        }
        reliableAt = timestamp
        if countdownDeadline == nil { countdownDeadline = uptime + Self.countdownLength }
    }

    mutating func loseSignal() {
        reliableAt = nil
        countdownDeadline = nil
    }

    mutating func decision(now: Date, uptime: TimeInterval) -> Decision {
        guard hasFreshSignal(at: now), let countdownDeadline else {
            loseSignal()
            return uptime - requestedUptime >= Self.searchLimit ? .timedOut : .searching
        }
        let remaining = countdownDeadline - uptime
        return remaining <= 0 ? .ready : .countdown(Int(ceil(remaining)))
    }

    private func hasFreshSignal(at now: Date) -> Bool {
        guard let reliableAt else { return false }
        return (-1...Self.maximumAge).contains(now.timeIntervalSince(reliableAt))
    }
}

enum RunPreparationPhase: Equatable {
    case idle
    case requestingPermission
    case searching
    case countdown(Int)
    case timedOut
}
