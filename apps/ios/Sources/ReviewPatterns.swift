import SwiftUI

extension NativeYearInReview {
    var seasonSummary: String {
        if distanceMeters > 0, let previous = story?.previous, previous.distanceMeters > 0 {
            let delta = distanceMeters - previous.distanceMeters
            if abs(scaledDistance(delta)) >= 0.1 {
                let period = inProgress ? "by this point in" : "in"
                return "You ran \(distance(abs(delta))) \(delta > 0 ? "more" : "less") than \(period) \(previous.year)."
            }
        }
        if let longest = story?.activity?.longestWeekly, longest.length > 1 {
            return "You ran \(longest.length) weeks in a row, from \(ReviewDates.label(longest.startDate)) to \(ReviewDates.label(longest.endDate))."
        }
        if let peak = biggestMonth, let month = visibleMonths.first(where: { $0.month == peak }), month.distanceMeters > 0 {
            return "\(monthLabel(peak, full: true)) was your biggest month at \(distance(month.distanceMeters))."
        }
        return runCount == 1 ? "Your first run of the year." : "You logged \(runCount) runs across \(activeDays) active \(activeDays == 1 ? "day" : "days")."
    }
}

struct ReviewPatterns: View {
    let recap: NativeYearInReview
    let story: NativeYearInReview.Story
    let wide: Bool

    var body: some View {
        let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 12)) :
            AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
        layout {
            if story.weekdays.contains(where: { $0.runCount > 0 }) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("When you ran").font(.headline).accessibilityAddTraits(.isHeader)
                    ReviewBars(items: story.weekdays.map { .init(label: reviewWeekday($0.weekday), value: $0.runCount) })
                    Text("Days use UTC.").font(.caption).foregroundStyle(.secondary)
                }.reviewCard()
            }
            VStack(alignment: .leading, spacing: 12) {
                if story.distanceBands.contains(where: { $0.runCount > 0 }) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("How far you went").font(.headline).accessibilityAddTraits(.isHeader)
                        ReviewBars(items: story.distanceBands.map { .init(label: bandLabel($0.band), value: $0.runCount) })
                    }.reviewCard()
                }
                effort
            }
        }
    }

    @ViewBuilder private var effort: some View {
        if story.biggestWeekMeters > 0 || (story.elevationGainMeters ?? 0) > 0 ||
            story.milestones?.steps != nil || story.milestones?.energy != nil {
            VStack(alignment: .leading, spacing: 12) {
                Text("What it took").font(.headline).accessibilityAddTraits(.isHeader)
                if story.biggestWeekMeters > 0 {
                    measure("Biggest week", recap.distance(story.biggestWeekMeters), "Monday to Sunday")
                }
                if let climb = story.elevationGainMeters, climb > 0 {
                    let scale = recap.everest(climb).map { " · \($0) in total ascent" } ?? ""
                    measure("Climbing", recap.climbDistance(climb), "\(story.elevationRunCount) runs with elevation" + scale)
                }
                if let steps = story.milestones?.steps {
                    measure("Running steps", (steps.estimatedRuns > 0 ? "≈" : "") + steps.total.formatted(),
                            "\(steps.recordedRuns) runs measured, \(steps.estimatedRuns) estimated from cadence")
                }
                if let energy = story.milestones?.energy {
                    measure("Reported calories", energy.kilocalories.formatted() + " kcal",
                            "Device readings from \(energy.runCount) runs")
                }
            }.reviewCard()
        }
    }

    private func measure(_ title: String, _ value: String, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.subheadline)
            Text(value).font(.title3.bold()).monospacedDigit().foregroundStyle(RunDesign.trend)
            Text(detail).font(.caption).foregroundStyle(.secondary)
        }.accessibilityElement(children: .combine)
    }
}
