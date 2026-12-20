import Foundation

/// The app and Live Activity each use their own main bundle. Apple's per-app
/// language setting takes precedence over the device's language preferences.
enum RunCopy {
    static let languages = ["en", "es", "pt-BR", "de", "it", "ja", "fr", "nl", "ko", "pl", "sv", "zh-Hans"]

    static var language: String {
        Bundle.main.preferredLocalizations.first.flatMap { languages.contains($0) ? $0 : nil } ?? "en"
    }

    static var locale: Locale { Locale(identifier: language) }

    static var speechLanguage: String {
        switch language {
        case "zh-Hans": "zh-CN"
        case "ko": "ko-KR"
        case "ja": "ja-JP"
        case "sv": "sv-SE"
        case "nl": "nl-NL"
        case "fr": "fr-FR"
        case "it": "it-IT"
        case "de": "de-DE"
        case "es": "es-ES"
        case "pl": "pl-PL"
        case "pt-BR": "pt-BR"
        default: Locale.current.language.languageCode?.identifier == "en" ? Locale.current.identifier.replacingOccurrences(of: "_", with: "-") : "en-US"
        }
    }

    /// Numbered tokens support reordered arguments without using localized
    /// strings as printf format strings. Never re-parse inserted runner text.
    static func t(_ key: String, _ values: String...) -> String {
        let localized = Bundle.main.localizedString(forKey: key, value: key, table: nil)
        guard !values.isEmpty else { return localized }
        return render(localized, values) ?? render(key, values) ?? key
    }

    static func render(_ template: String, _ values: [String]) -> String? {
        var rest = template[...]
        var result = ""
        var seen = Set<Int>()
        while let left = rest.firstIndex(of: "{") {
            guard let right = rest[left...].firstIndex(of: "}"),
                  let index = Int(rest[rest.index(after: left)..<right]),
                  values.indices.contains(index) else { return nil }
            result.append(contentsOf: rest[..<left])
            result += values[index]
            seen.insert(index)
            rest = rest[rest.index(after: right)...]
        }
        guard seen.count == values.count else { return nil }
        return result + String(rest)
    }
}
