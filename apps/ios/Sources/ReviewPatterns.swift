import SwiftUI

extension NativeYearInReview {
    var seasonSummary: String {
        if distanceMeters > 0, let previous = story?.previous, previous.distanceMeters > 0 {
            let delta = distanceMeters - previous.distanceMeters
            if abs(scaledDistance(delta)) >= 0.1 {
                let period = inProgress ? RunCopy.t("by this point in") : "in"
                return RunCopy.t("You ran {0} {1} than {2} {3}.", "\(distance(abs(delta)))", "\(delta > 0 ? RunCopy.t("more") : RunCopy.t("less"))", "\(period)", "\(previous.year)")
            }
        }
        if let longest = story?.activity?.longestWeekly, longest.length > 1 {
            return RunCopy.t("You ran {0} weeks in a row, from {1} to {2}.", "\(longest.length)", "\(ReviewDates.label(longest.startDate))", "\(ReviewDates.label(longest.endDate))")
        }
        if let peak = biggestMonth, let month = visibleMonths.first(where: { $0.month == peak }), month.distanceMeters > 0 {
            return RunCopy.t("{0} was your biggest month at {1}.", "\(monthLabel(peak, full: true))", "\(distance(month.distanceMeters))")
        }
        return runCount == 1 ? RunCopy.t("Your first run of the year.") : RunCopy.t("You logged {0} runs across {1} active {2}.", "\(runCount)", "\(activeDays)", "\(activeDays == 1 ? RunCopy.t("day") : RunCopy.t("days"))")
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
                    measure(RunCopy.t("Biggest week"), recap.distance(story.biggestWeekMeters), RunCopy.t("Monday to Sunday"))
                }
                if let climb = story.elevationGainMeters, climb > 0 {
                    let scale = recap.everest(climb).map { RunCopy.t(" · {0} in total ascent", "\($0)") } ?? ""
                    measure(RunCopy.t("Climbing"), recap.climbDistance(climb), RunCopy.t("{0} runs with elevation", "\(story.elevationRunCount)") + scale)
                }
                if let steps = story.milestones?.steps {
                    measure(RunCopy.t("Running steps"), (steps.estimatedRuns > 0 ? "≈" : "") + steps.total.formatted(),
                            RunCopy.t("{0} runs measured, {1} estimated from cadence", "\(steps.recordedRuns)", "\(steps.estimatedRuns)"))
                }
                if let energy = story.milestones?.energy {
                    measure(RunCopy.t("Reported calories"), energy.kilocalories.formatted() + RunCopy.t(" kcal"),
                            RunCopy.t("Device readings from {0} runs", "\(energy.runCount)"))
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
