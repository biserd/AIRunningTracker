import SwiftUI

enum SignInRecovery {
    static func canRetry(_ error: Error) -> Bool {
        if error is URLError { return true }
        if case APIError.server(let status, _) = error { return status >= 500 }
        if case APIError.invalidResponse = error { return true }
        return false
    }
}

enum RunBrand {
    static let orange = Color(red: 200 / 255, green: 59 / 255, blue: 10 / 255)
    static let teal = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red:0.30,green:0.83,blue:0.73,alpha:1) : UIColor(red:0.04,green:0.43,blue:0.39,alpha:1) })
    static let blue = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red:0.48,green:0.70,blue:1,alpha:1) : UIColor(red:0.17,green:0.36,blue:0.68,alpha:1) })
    static let rose = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red:1,green:0.55,blue:0.65,alpha:1) : UIColor(red:0.68,green:0.19,blue:0.32,alpha:1) })
    static let canvas = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor.systemGroupedBackground : UIColor(red:0.98,green:0.97,blue:0.95,alpha:1) })
    static let surface = Color(UIColor.secondarySystemGroupedBackground)
}

struct SignInView: View {
    @EnvironmentObject var store: CoachStore
    @Environment(\.colorScheme) private var scheme
    @State private var email = ""
    @State private var link = ""
    @State private var sentTo: String?
    @State private var showLink = false
    @State private var sending = false
    @State private var signup = false
    @State private var acceptedTerms = false
    @State private var showReviewer = false
    @State private var showSampleRun = false
    @FocusState private var emailFocused: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                HStack(spacing: 12) {
                    Image(systemName: "waveform.path.ecg")
                        .font(.title2.bold()).foregroundStyle(.white).padding(14)
                        .background(RunBrand.orange, in: RoundedRectangle(cornerRadius: 15))
                    Text("Run Analytics").font(.title.bold())
                }.padding(.top, 36)

                VStack(alignment: .leading, spacing: 12) {
                    Text("Make sense of\nyour running.").font(.largeTitle.bold())
                        .accessibilityAddTraits(.isHeader)
                    Text("Record a run and see your progress. Sign in by email, no password or watch required.")
                        .font(.body).foregroundStyle(.secondary)
                    Button("See a sample run", systemImage: "chart.bar.xaxis") { showSampleRun = true }
                        .font(.headline).foregroundStyle(RunDesign.action)
                        .frame(minHeight: RunDesign.minimumTarget)
                        .accessibilityIdentifier("open-sample-run")
                }

                VStack(alignment: .leading, spacing: 18) {
                    if store.verifyingSignIn {
                        ProgressView("Signing you in…").font(.headline)
                            .accessibilityIdentifier("sign-in-verifying")
                    }
                    if let failure = store.signInFailure {
                        Label(failure, systemImage: "exclamationmark.triangle").foregroundStyle(.red).font(.callout)
                            .accessibilityIdentifier("sign-in-recovery-message")
                        if store.canRetrySignIn {
                            Button("Try again") { Task { await store.retrySignIn() } }
                                .buttonStyle(.borderedProminent).disabled(store.busy)
                        }
                    }
                    Picker("Account",selection:$signup) {
                        Text("Sign in").tag(false)
                        Text("Create account").tag(true)
                    }.pickerStyle(.segmented)
                    Text("Email address").font(.headline)
                    TextField("you@example.com", text: $email)
                        .textContentType(.emailAddress).keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                        .submitLabel(.go).focused($emailFocused)
                        .padding(16).background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
                        .accessibilityLabel("Email address")
                        .onSubmit { sendLink() }
                    if signup {
                        Toggle("I agree to the terms and privacy policy",isOn:$acceptedTerms).font(.callout)
                        HStack {
                            Link("Terms",destination:URL(string:"https://aitracker.run/terms")!)
                            Link("Privacy",destination:URL(string:"https://aitracker.run/privacy")!)
                        }.font(.caption)
                    }
                    Button(action: sendLink) {
                        HStack {
                            if sending { ProgressView().tint(.white) }
                            Text(sending ? RunCopy.t("Sending your link…") : sentTo == nil && store.signInFailure == nil ? RunCopy.t("Email me a sign-in link") : RunCopy.t("Send a new link"))
                                .font(.headline)
                        }.frame(maxWidth: .infinity).padding(.vertical, 12)
                    }.buttonStyle(RunActionStyle())
                        .disabled(store.busy || (signup && !acceptedTerms) || email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                    if let sentTo, store.signInFailure == nil && !store.verifyingSignIn {
                        Label("Check your inbox", systemImage: "envelope.badge").font(.headline).foregroundStyle(RunBrand.orange)
                        Text(RunCopy.t("Check {0} for your secure link. Tap it on this device to continue. Check spam too.", "\(sentTo)"))
                            .font(.callout).foregroundStyle(.secondary)
                    } else {
                        Text(signup ? RunCopy.t("Verify your email to start recording runs. Garmin and Strava are optional.") : RunCopy.t("Use the email for your existing account.")).font(.callout).foregroundStyle(.secondary)
                    }
                }.padding(20).background(RunDesign.surface, in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))

                DisclosureGroup(RunCopy.t("Already joined with Garmin?")) {
                    VStack(alignment: .leading, spacing: RunDesign.gap) {
                        Text("Use the email you verified on the web. No email yet? Sign in with Garmin on the web, verify an email there, then return here and choose Sign in. Don’t create another account.")
                        Link("Use my existing Garmin account on the web", destination: URL(string: "https://aitracker.run/auth?redirect=%2Fdashboard%3Fsetup%3Dgarmin-email")!)
                            .frame(minHeight: RunDesign.minimumTarget)
                    }.padding(.top, RunDesign.gap)
                }.padding(RunDesign.insetPadding)
                    .background(RunDesign.surface, in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))
                    .accessibilityIdentifier("garmin-account-help")

                DisclosureGroup(isExpanded: $showLink) {
                    VStack(alignment: .leading, spacing: 16) {
                        Button("Reviewer sign-in") { showReviewer=true }
                            .accessibilityIdentifier("reviewer-sign-in")
                        Text("If your email opens a browser instead, request a fresh link. Press and hold its sign-in button, copy the link, and paste it here without opening it first.")
                            .font(.callout).foregroundStyle(.secondary)
                        TextField("Paste your sign-in link", text: $link, axis: .vertical)
                            .lineLimit(2...3).textInputAutocapitalization(.never).autocorrectionDisabled()
                            .privacySensitive().padding(14)
                            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
                        Button {
                            Task { await store.verify(link: link); if !store.needsSignIn { link = "" } }
                        } label: {
                            HStack {
                                if store.busy && !sending { ProgressView().tint(.white) }
                                Text("Open Run Analytics").font(.headline)
                            }.frame(maxWidth: .infinity).padding(.vertical, 10)
                        }.buttonStyle(.borderedProminent).disabled(store.busy || link.isEmpty)
                    }.padding(.top, 16)
                } label: {
                    Text("Trouble signing in?").font(.headline)
                }.padding(20).background(RunDesign.surface, in: RoundedRectangle(cornerRadius: RunDesign.panelRadius))

                Label("Your account. Your running data.", systemImage: "lock.shield")
                    .font(.callout).foregroundStyle(.secondary).frame(maxWidth: .infinity)
            }.frame(maxWidth: 480).padding(24).frame(maxWidth: .infinity)
        }
        .background(RunDesign.canvas.ignoresSafeArea())
        .scrollDismissesKeyboard(.interactively)
        .sheet(isPresented:$showReviewer) { ReviewerSignInView() }
        .sheet(isPresented:$showSampleRun) { SampleRunPreview() }
    }

    private func sendLink() {
        guard !store.busy, !sending, !signup || acceptedTerms else { return }
        emailFocused = false
        let requestedEmail = email
        sending = true
        Task {
            defer { sending = false }
            if await store.requestSignInLink(email: requestedEmail,signup:signup) {
                sentTo = requestedEmail.trimmingCharacters(in: .whitespacesAndNewlines)
            }
        }
    }
}

/// Deliberately local and read-only. It cannot load, save or share a runner's data.
struct SampleRunPreview: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: RunDesign.insetPadding) {
                    Text("Example data · Not your activity")
                        .font(.callout).foregroundStyle(RunDesign.mutedText)
                    Text("5 km in 30 minutes").font(.title.bold()).accessibilityAddTraits(.isHeader)
                    LabeledContent("Average pace", value: "6:00/km")
                    Divider()
                    Text("One useful next step").font(.headline).accessibilityAddTraits(.isHeader)
                    Text("Keep your next easy run at a pace where you can speak in full sentences.")
                }
                .modifier(NativeVisualTestSettings())
                .padding(.horizontal, 24).padding(.vertical, 20)
                .frame(maxWidth: 560, alignment: .leading).frame(maxWidth: .infinity)
            }
            .background(RunDesign.canvas.ignoresSafeArea())
            .navigationTitle("Sample run").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Back to sign-in") { dismiss() } }
            }
        }
        .tint(RunDesign.action)
    }
}

struct ReviewerSignInView:View {
    @EnvironmentObject var store:CoachStore
    @Environment(\.dismiss) private var dismiss
    @State private var email=""
    @State private var password=""
    var body:some View {
        NavigationStack {
            Form {
                Section("App review account") {
                    Text("Use the dedicated credentials supplied in App Store Connect. This account contains sample running data, not a connected runner’s Strava account.")
                        .font(.footnote).foregroundStyle(.secondary)
                    TextField("Review account email",text:$email)
                        .textContentType(.username).keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                        .accessibilityIdentifier("reviewer-email")
                    SecureField(RunCopy.t("Review account password"),text:$password)
                        .textContentType(.password).accessibilityIdentifier("reviewer-password")
                    if let failure=store.signInFailure { Text(failure).foregroundStyle(.red) }
                    Button { Task {
                        if await store.reviewerSignIn(email:email,password:password) { password=""; dismiss() }
                    } } label: {
                        HStack { if store.verifyingSignIn { ProgressView() }; Text("Sign in to review account") }
                    }.disabled(store.busy||email.isEmpty||password.isEmpty)
                        .accessibilityIdentifier("reviewer-submit")
                }
            }.navigationTitle("Reviewer sign-in")
                .toolbar { ToolbarItem(placement:.cancellationAction) { Button("Cancel") { password=""; dismiss() } } }
                .tint(RunBrand.orange)
        }
    }
}
