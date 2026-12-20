import Foundation

/// Never populated from an imported activity. A draft lives only while the poster sheet is open.
struct ReviewPosterEntries: Equatable {
    enum Field: String, CaseIterable, Identifiable {
        case longest, five, ten, climb, pace, time
        var id: String { rawValue }

        func title(_ recap: NativeYearInReview) -> String {
            switch self {
            case .longest: RunCopy.t("Longest run ({0})", "\(recap.unit)")
            case .five: RunCopy.t("5K time (m:ss)")
            case .ten: RunCopy.t("10K time (m:ss)")
            case .climb: RunCopy.t("Elevation gain ({0})", "\(recap.miles ? "ft" : "m")")
            case .pace: RunCopy.t("Average pace (m:ss/{0})", "\(recap.unit)")
            case .time: RunCopy.t("Time on feet (hours:minutes)")
            }
        }
        var validation: String {
            switch self {
            case .climb: RunCopy.t("Enter a positive number without thousands separators.")
            case .longest: RunCopy.t("Enter a positive distance within your total.")
            case .time: RunCopy.t("Use hours:minutes, such as 98:06.")
            default: RunCopy.t("Use m:ss or h:mm:ss, such as 25:10.")
            }
        }
    }

    private var draft: [Field: String] = [:]
    subscript(_ field: Field) -> String {
        get { draft[field] ?? "" }
        set { draft[field] = String(newValue.prefix(12)) }
    }

    func value(_ field: Field, _ recap: NativeYearInReview) -> Double? {
        let raw = self[field].trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else { return nil }
        if field == .longest || field == .climb {
            let clean = raw.replacingOccurrences(of: ",", with: ".")
            guard clean.range(of: #"^[0-9]{1,8}(\.[0-9]{1,2})?$"#, options: .regularExpression) != nil,
                  let number = Double(clean), number > 0 else { return nil }
            if field == .climb {
                let meters = number * (recap.miles ? 0.3048 : 1)
                return number >= 1 && meters <= 5_000_000 ? meters : nil
            }
            let meters = number * (recap.miles ? 1609.344 : 1000)
            return recap.distanceMeters > 0 && meters <= recap.distanceMeters + (recap.miles ? 81 : 50) ? meters : nil
        }
        let parts = raw.split(separator: ":", omittingEmptySubsequences: false)
        guard parts.count == 2 || (field != .time && parts.count == 3),
              parts.allSatisfy({ !$0.isEmpty && $0.allSatisfy { $0.isASCII && $0.isNumber } }),
              parts.dropFirst().allSatisfy({ $0.count == 2 && (Int($0) ?? 60) < 60 }),
              let first = Int(parts[0]), first < (field == .time ? 8784 : (parts.count == 2 ? 60 : 24))
        else { return nil }
        let total = parts.reduce(0) { $0 * 60 + (Int($1) ?? 0) }
        return total > 0 ? Double(total) * (field == .time ? 60 : 1) : nil
    }

    func invalid(_ field: Field, _ recap: NativeYearInReview) -> Bool {
        !self[field].trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && value(field, recap) == nil
    }
    func isValid(_ recap: NativeYearInReview) -> Bool {
        !Field.allCases.contains { invalid($0, recap) }
    }
}
