import SwiftUI

/// The runner can cancel at every stage. Nothing on this sheet creates
/// recording statistics; PhoneRunRecorder owns the actual start gate.
struct RunGPSPreparationView: View {
    @ObservedObject var recorder: PhoneRunRecorder
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric(relativeTo: .largeTitle) private var numeralSize = 112.0

    var body: some View {
        NavigationStack {
            GeometryReader { geometry in
                ScrollView {
                    VStack(spacing: 24) {
                        status
                        Text("Time and distance start after the countdown.")
                            .font(.body)
                            .foregroundStyle(RunDesign.mutedText)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                        if recorder.preparation == .timedOut {
                            Button("Retry") { recorder.retryPreparation() }
                                .buttonStyle(RunActionStyle())
                        }
                        #if DEBUG
                        if ProcessInfo.processInfo.arguments.contains("--test-gps-start") {
                            Button("Send weak GPS fix") { recorder.injectPreparationFix(accuracy: 80) }
                                .accessibilityIdentifier("fixture-gps-weak")
                            Button("Send reliable GPS fix") { recorder.injectPreparationFix(accuracy: 8) }
                                .accessibilityIdentifier("fixture-gps-good")
                        }
                        #endif
                        Button("Cancel", role: .cancel) { recorder.cancelPreparation() }
                            .buttonStyle(RunActionStyle(prominence: .secondary))
                            .accessibilityIdentifier("cancel-gps-preparation")
                    }
                    .frame(maxWidth: 420)
                    .padding(24)
                    .frame(maxWidth: .infinity, minHeight: max(0, geometry.size.height))
                }
                .scrollBounceBehavior(.basedOnSize)
            }
            .background(RunDesign.canvas.ignoresSafeArea())
            .navigationTitle("Start run")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    @ViewBuilder private var status: some View {
        switch recorder.preparation {
        case .requestingPermission:
            ProgressView().controlSize(.large)
            Text("Waiting for location permission…").font(.title2.bold())
                .multilineTextAlignment(.center)
                .accessibilityIdentifier("gps-preparation-permission")
        case .countdown(let remaining):
            Label("GPS ready", systemImage: "checkmark.circle.fill")
                .font(.headline)
                .foregroundStyle(RunDesign.trend)
                .accessibilityElement(children: .combine)
            Text(remaining.formatted(.number.locale(RunCopy.locale)))
                .font(.system(size: numeralSize, weight: .bold, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(RunDesign.action)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
                .contentTransition(.numericText(countsDown: true))
                .animation(reduceMotion ? nil : .easeOut(duration: 0.18), value: remaining)
                .accessibilityLabel(RunCopy.t("Starting in {0}", remaining.formatted(.number.locale(RunCopy.locale))))
                .accessibilityIdentifier("gps-countdown")
        case .timedOut:
            Image(systemName: "location.slash")
                .font(.system(size: 48, weight: .medium))
                .foregroundStyle(RunDesign.action)
                .accessibilityHidden(true)
            Text("No reliable GPS signal yet").font(.title2.bold())
                .multilineTextAlignment(.center)
                .accessibilityIdentifier("gps-preparation-timeout")
            skyHint
        case .idle, .searching:
            ZStack {
                Circle().fill(RunDesign.highlight).frame(width: 110, height: 110)
                Image(systemName: "location.fill")
                    .font(.system(size: 42, weight: .semibold))
                    .foregroundStyle(RunDesign.action)
            }
            .accessibilityHidden(true)
            ProgressView().controlSize(.large).accessibilityHidden(true)
            Text("Waiting for GPS…").font(.title2.bold())
                .multilineTextAlignment(.center)
                .accessibilityIdentifier("gps-preparation-waiting")
            skyHint
        }
    }

    private var skyHint: some View {
        Text("Move outdoors with a clear view of the sky.")
            .font(.subheadline)
            .foregroundStyle(RunDesign.mutedText)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
    }
}
