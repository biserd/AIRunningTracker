import Foundation
import CryptoKit

/// Local counters only. No run contents, user identifiers, or sentiment signals.
struct RunReviewPolicy {
    let defaults: UserDefaults
    let calendar: Calendar

    init(defaults: UserDefaults = .standard, calendar: Calendar = .current) {
        self.defaults = defaults
        self.calendar = calendar
    }

    func recordSave(account: String, now: Date = Date()) {
        guard !account.isEmpty else { return }
        let key = scope(account)
        if let last = defaults.object(forKey: key + ".last") as? Date,
           last >= now || calendar.isDate(last, inSameDayAs: now) { return }
        defaults.set(now, forKey: key + ".last")
        defaults.set(min(2, defaults.integer(forKey: key + ".days") + 1), forKey: key + ".days")
    }

    /// Check and reserve together on the main thread just before requesting.
    /// Share the cooldown across accounts, but not the activity threshold.
    func reserveRequest(account: String, version: String, now: Date = Date()) -> Bool {
        guard !account.isEmpty, !version.isEmpty, defaults.integer(forKey: scope(account) + ".days") >= 2,
              defaults.string(forKey: "rating.lastVersion") != version else { return false }
        if let previous = defaults.object(forKey: "rating.lastRequest") as? Date,
           now.timeIntervalSince(previous) < 120 * 86_400 { return false }
        defaults.set(version, forKey: "rating.lastVersion")
        defaults.set(now, forKey: "rating.lastRequest")
        return true
    }

    private func scope(_ account: String) -> String {
        "rating." + Data(SHA256.hash(data: Data(account.utf8))).base64EncodedString()
    }
}
