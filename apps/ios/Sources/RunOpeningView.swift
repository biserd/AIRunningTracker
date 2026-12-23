import SwiftUI

/// Shown only while the existing startup work is in progress. No artificial
/// wait, network request or persisted state is introduced by the animation.
struct RunOpeningView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var staticArtwork: Bool {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--test-reduced-motion") { return true }
        #endif
        return reduceMotion
    }

    var body: some View {
        GeometryReader { geometry in
            ScrollView {
                VStack(spacing: 22) {
                    Group {
                        if staticArtwork {
                            track(phase: 0.18)
                        } else {
                            TimelineView(.animation(minimumInterval: 1.0 / 30)) { context in
                                let phase = context.date.timeIntervalSinceReferenceDate
                                    .truncatingRemainder(dividingBy: 2.2) / 2.2
                                track(phase: phase)
                            }
                        }
                    }
                    .accessibilityHidden(true)
                    VStack(spacing: 8) {
                        Text("Run Analytics").font(.title2.bold())
                        Text("Opening RunAnalytics…")
                            .font(.subheadline)
                            .foregroundStyle(RunDesign.mutedText)
                    }
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("opening-run-analytics")
                }
                .frame(maxWidth: 380)
                .padding(24)
                .frame(maxWidth: .infinity, minHeight: max(0, geometry.size.height))
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .background(RunDesign.canvas.ignoresSafeArea())
    }

    private func track(phase: Double) -> some View {
        ZStack {
            ForEach(0..<3) { lane in
                let width = CGFloat(174 - lane * 28)
                let height = CGFloat(100 - lane * 28)
                let start = CGFloat((phase + Double(lane) * 0.13).truncatingRemainder(dividingBy: 1))
                let end = start + 0.20
                ZStack {
                    Capsule().stroke(RunDesign.action.opacity(0.17), lineWidth: 3)
                    Capsule().trim(from: start, to: min(end, 1))
                        .stroke(RunDesign.action, style: StrokeStyle(lineWidth: 3, lineCap: .round))
                    if end > 1 {
                        Capsule().trim(from: 0, to: end - 1)
                            .stroke(RunDesign.action, style: StrokeStyle(lineWidth: 3, lineCap: .round))
                    }
                }
                .frame(width: width, height: height)
            }
            Image(systemName: "figure.run")
                .font(.system(size: 29, weight: .semibold))
                .foregroundStyle(RunDesign.action)
        }
        .frame(width: 190, height: 116)
    }
}
