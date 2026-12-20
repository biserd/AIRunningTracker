import SwiftUI
import Translation

enum TrainingLanguage {
    static func planName(_ name: String?) -> String {
        guard let name else { return RunCopy.t("Your training plan") }
        guard RunCopy.language != "en", name.hasSuffix(" training") else { return name }
        let goal = String(name.dropLast(" training".count))
        let display = ["half marathon": RunCopy.t("Half marathon"), "marathon": RunCopy.t("Marathon"),
                       "general fitness": RunCopy.t("General fitness")][goal] ?? goal.uppercased()
        return RunCopy.t("Training plan: {0}", display)
    }

    static func weekday(_ name: String) -> String {
        let days = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"]
        guard let index = days.firstIndex(of: name.lowercased()) else { return name }
        return NativeYearInReview.utc.weekdaySymbols[index].capitalized(with: RunCopy.locale)
    }

    static func workout(_ type: String) -> String? {
        switch type.lowercased().replacingOccurrences(of: "_", with: " ") {
        case "easy", "easy run": RunCopy.t("Easy run")
        case "long", "long run": RunCopy.t("Long run")
        case "rest", "rest day": RunCopy.t("Rest day")
        case "tempo", "tempo run": RunCopy.t("Tempo run")
        case "interval", "intervals", "interval training": RunCopy.t("Interval training")
        case "recovery", "recovery run": RunCopy.t("Recovery run")
        case "cross training": RunCopy.t("Cross training")
        case "hills", "hill repeats": RunCopy.t("Hill repeats")
        case "progression", "progression run": RunCopy.t("Progression run")
        case "fartlek", "fartlek run": "Fartlek"
        case "workout": RunCopy.t("Workout")
        default: nil
        }
    }
}

// Localize unstructured plan prose without modifying the stored workout.
// Never download language packs silently or send private notes to a translator.
struct PlanProse: View {
    let source: String
    @State private var translated: String?
    @State private var showOriginal = false
    @State private var request = false
    @State private var needsPack = false

    var body: some View {
        if RunCopy.language == "en" {
            Text(source)
        } else if #available(iOS 18.0, *) {
            VStack(alignment: .leading, spacing: 2) {
                Text(showOriginal ? source : translated ?? source)
                if translated != nil || needsPack {
                    Button(showOriginal || translated == nil ? RunCopy.t("Translate workout") : RunCopy.t("Show original")) {
                        if translated != nil { showOriginal.toggle() }
                        else { request.toggle() }
                    }
                    .font(.footnote).buttonStyle(.borderless).frame(minHeight: 44)
                }
            }
            .translationTask(source: Locale.Language(identifier: "en"), target: RunCopy.locale.language) { session in
                let status = await LanguageAvailability().status(from: Locale.Language(identifier: "en"), to: RunCopy.locale.language)
                guard !Task.isCancelled else { return }
                guard status == .installed || (request && status == .supported) else {
                    needsPack = status == .supported
                    return
                }
                do {
                    let value = try await session.translate(source)
                    if !Task.isCancelled { translated = value.targetText }
                } catch { needsPack = true }
            }
            .id(request)
        } else {
            Text(source)
        }
    }
}
