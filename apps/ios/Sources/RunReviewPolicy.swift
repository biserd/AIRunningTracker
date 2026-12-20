import Foundation
import CryptoKit
import StoreKit
import SwiftUI

/// Count a completed action, never a screen impression. Only offer a review
/// from the underlying view after the action sheet has closed.
struct MilestoneReview: ViewModifier {
    @EnvironmentObject private var store: CoachStore
    @Environment(\.requestReview) private var requestReview
    @Environment(\.scenePhase) private var scenePhase
    @Binding var completedBy: String?
    let presented: Bool

    func body(content: Content) -> some View {
        content.task(id: presented) {
            guard !presented, let account = completedBy else { return }
            completedBy = nil
            guard store.onboarding?.appAccountToken == account,
                  !ProcessInfo.processInfo.arguments.contains(where: { $0.hasPrefix("--test-") }) else { return }
            RunReviewPolicy().recordSave(account: account)
            do { try await Task.sleep(for: .seconds(3)) } catch { return }
            guard !Task.isCancelled, scenePhase == .active, !store.needsSignIn, !store.busy,
                  store.onboarding?.appAccountToken == account, store.settingsSheet == nil,
                  store.recorder.draft == nil, !store.voice.active, store.error == nil,
                  let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String,
                  RunReviewPolicy().reserveRequest(account: account, version: version) else { return }
            requestReview()
        }
    }
}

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
