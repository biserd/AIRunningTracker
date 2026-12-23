import SwiftUI
import CryptoKit
import Combine

@MainActor final class CoachStore: ObservableObject {
    let api = CoachAPI()
    let recorder = PhoneRunRecorder()
    @Published var setupComplete = false
    @Published var runFeed:NativeRunFeed?
    @Published var runOverview:NativeRunOverview?
    @Published var runFeedError:String?
    @Published var refreshingRuns = false
    private let runRefreshes = RunRefreshQueue()
    @Published var garminConnection: NativeGarminStatus?
    @Published var garminStatusError: String?
    let voice = NativeVoiceCoach()
    let push = ApplePush()
    private var pushObservation: AnyCancellable?
    private var voiceObservation: AnyCancellable?
    private var sessionGeneration = UUID()
    private var conversationGeneration = 0
    private var didRestore = false
    private var pendingSignIn: String?
    private var lastLinkDigest: String?
    private var retrySignInLink: String?
    @Published var signInFailure: String?
    @Published private(set) var verifyingSignIn = false
    @Published private(set) var canRetrySignIn = false
    @Published var snapshot: Snapshot?
    @Published var messages: [Message] = []
    @Published var reminders: [Reminder] = []
    @Published var whatsapp: WhatsAppStatus?
    @Published var review: Review?
    @Published var reminderReview: ReminderReview?
    @Published var verifiedEmail = ""
    @Published var error: String?
    @Published var busy = false
    @Published var requestedCoach = UUID()
    @Published var pendingDestination: StoreDestination?
    @Published var pendingRun: RecapRoute?
    @Published var activeRecap: RecapRoute?

    func recordRecap(_ event: String, runID: Int?) async {
        guard let route = activeRecap, let id = route.attribution, route.activity == runID else { return }
        await api.trackRecap(event, id: id, activity: route.activity)
    }
    @Published var loading = true
    @Published var needsSignIn = true
    @Published var onboarding:NativeOnboarding?
    @Published var subscriptions:AppleSubscriptions?
    @Published var settingsSheet: SettingsDestination?
    @Published var companion: CompanionData?
    @Published var companionError:String?
    @Published var scheduleError: String?
    @Published var refreshingSchedule = false
    @Published var savingCheckIn = false
    @Published private(set) var refreshedAt: Date?
    private var reminderClarification:String?

    init() {
        voiceObservation = voice.objectWillChange.sink { [weak self] _ in self?.objectWillChange.send() }
        pushObservation = push.objectWillChange.sink { [weak self] _ in self?.objectWillChange.send() }
    }

    func report(_ failure: Error) {
        if failure is CancellationError { return }
        error = failure.localizedDescription
        if case APIError.server(401, _) = failure {
            pendingDestination = nil
            Task { await push.detach() }
            recorder.selectAccount(nil); runFeed=nil; runOverview=nil; garminConnection=nil; garminStatusError=nil; setupComplete=false
            snapshot = nil; companion=nil; refreshedAt=nil; reminderClarification=nil; messages = []; reminders = []; whatsapp = nil; review = nil; reminderReview = nil; verifiedEmail = ""; needsSignIn = true
        }
    }
    func restore() async {
        guard !didRestore else { return }
        didRestore = true
        defer { loading = false }
        do {
            try api.restore()
            if api.credential != nil {
                needsSignIn = false
                if let key=accountCacheKey, let data=UserDefaults.standard.data(forKey:key),let cached=try? JSONDecoder().decode(NativeOnboarding.self,from:data) { useAccount(cached) }
                await refresh()
            }
        }
        catch { report(error) }
    }
    func receiveLink(_ url: URL) {
        if let run = RecapRoute(url) {
            pendingDestination = nil
            pendingRun = run
        } else if let destination = StoreDestination(url) {
            pendingRun = nil
            pendingDestination = destination
        } else if url.path == "/auth/magic-link" || !url.path.hasPrefix("/open/") {
            receiveSignInLink(url)
        }
    }
    func receiveSignInLink(_ url: URL) {
        do {
            let token = try SignInLink.token(from: url.absoluteString)
            let digest = SHA256.hash(data: Data(token.utf8)).map { String(format: "%02x", $0) }.joined()
            // iOS can deliver the same link through both lifecycle callbacks.
            guard digest != lastLinkDigest else { return }
            lastLinkDigest = digest
            pendingSignIn = url.absoluteString
            processPendingSignIn()
        } catch { signInFailure = error.localizedDescription }
    }
    func processPendingSignIn() {
        guard !loading, !busy, !verifyingSignIn, let link = pendingSignIn else { return }
        pendingSignIn = nil
        Task { await verify(link: link) }
    }
    func requestSignInLink(email: String, signup:Bool = false) async -> Bool {
        guard !busy else { return false }
        busy = true; error = nil; signInFailure = nil; defer { busy = false }
        do {
            let normalized = try SignInEmail.normalize(email)
            let _: OK = try await api.request("/api/account/email", body: ["email": normalized,"signup":signup])
            retrySignInLink = nil; canRetrySignIn = false; lastLinkDigest = nil
            return true
        } catch { signInFailure = error.localizedDescription; return false }
    }
    func reviewerSignIn(email:String,password:String) async -> Bool {
        guard !busy,!verifyingSignIn else { return false }
        let generation=sessionGeneration
        busy=true; verifyingSignIn=true; signInFailure=nil
        defer { busy=false; verifyingSignIn=false }
        do {
            try await api.reviewerSignIn(email:email.trimmingCharacters(in:.whitespacesAndNewlines).lowercased(),password:password)
            guard generation==sessionGeneration else { return false }
            sessionGeneration=UUID(); pendingSignIn=nil; retrySignInLink=nil; canRetrySignIn=false
            subscriptions?.stop(); subscriptions=nil; onboarding=nil
            snapshot=nil; companion=nil; messages=[]; reminders=[]; whatsapp=nil; review=nil; reminderReview=nil; verifiedEmail=""
            needsSignIn=false; await refresh()
            return !needsSignIn
        } catch {
            if generation==sessionGeneration { signInFailure=error.localizedDescription }
            return false
        }
    }
    func retrySignIn() async {
        guard let retrySignInLink, canRetrySignIn else { return }
        await verify(link: retrySignInLink)
    }
    func verify(link: String) async {
        guard !busy, !verifyingSignIn else { return }
        let generation = sessionGeneration
        busy = true; verifyingSignIn = true; error = nil; signInFailure = nil; canRetrySignIn = false
        defer { busy = false; verifyingSignIn = false }
        await voice.end()
        guard generation == sessionGeneration else { return }
        do {
            await push.detach()
            guard generation == sessionGeneration else { return }
            let token = try SignInLink.token(from: link)
            let _: OK = try await api.request("/api/account/verify", body: ["token":token])
            guard generation == sessionGeneration else { return }
            retrySignInLink = nil; canRetrySignIn = false
            sessionGeneration = UUID()
            subscriptions?.stop(); subscriptions=nil; onboarding=nil
            recorder.selectAccount(nil); runFeed=nil; runOverview=nil; setupComplete=false
            snapshot = nil; companion=nil; refreshedAt=nil; reminderClarification=nil; messages = []; reminders = []; whatsapp = nil; review = nil; reminderReview = nil; verifiedEmail = ""; settingsSheet = nil
            needsSignIn = false; await refresh()
        } catch {
            guard generation == sessionGeneration else { return }
            // Failed transport must not permanently suppress the same universal link.
            lastLinkDigest = nil
            canRetrySignIn = SignInRecovery.canRetry(error)
            retrySignInLink = canRetrySignIn ? link : nil
            signInFailure = canRetrySignIn
                ? RunCopy.t("We couldn’t finish signing you in. Check your connection and try again. If the link has already been used, request a new one.")
                : RunCopy.t("This link couldn’t sign you in. Send a new link to continue.")
            if !needsSignIn { self.error = signInFailure }
        }
    }
    func refresh() async {
        let generation = sessionGeneration
        let conversation = conversationGeneration
        do {
            try await refreshOnboarding()
            guard generation == sessionGeneration, !needsSignIn else { return }
            await refreshRuns()
            guard generation == sessionGeneration, !needsSignIn else { return }
            if onboarding?.hasAccess != true { return }
            await refreshSchedule(force:true)
            let status: CoachStatus = try await api.request("/api/ai/status")
            guard generation == sessionGeneration, !needsSignIn else { return }
            if conversation == conversationGeneration { messages = status.history }
        } catch { if generation == sessionGeneration { report(error) } }
        if let next:WhatsAppStatus = try? await api.request("/api/whatsapp"), generation == sessionGeneration, !needsSignIn { whatsapp=next }
        if let next:ReminderStatus = try? await api.request("/api/reminders"), generation == sessionGeneration, !needsSignIn {
            reminders=next.reminders; verifiedEmail=next.verified ? next.email : ""
        }
    }
    func refreshOnboarding() async throws {
        let generation=sessionGeneration
        let next=try await api.onboarding()
        guard generation==sessionGeneration,!needsSignIn else { throw CancellationError() }
        useAccount(next)
        if subscriptions == nil, let token=UUID(uuidString:next.appAccountToken) {
            let manager=AppleSubscriptions(accountToken:token) { [weak self] signed in
                guard let self,generation==self.sessionGeneration,!self.needsSignIn else { throw CancellationError() }
                try await self.api.deliverApple(signed)
                let updated=try await self.api.onboarding()
                guard generation==self.sessionGeneration,!self.needsSignIn else { throw CancellationError() }
                self.useAccount(updated)
                if updated.hasAccess { await self.refreshSchedule(force:true) }
            }
            subscriptions=manager
            await manager.start()
        } else if let subscriptions, subscriptions.products.isEmpty {
            await subscriptions.reloadProducts()
        }
    }
    private var accountCacheKey:String? {
        api.credential.map { "native-account-" + SHA256.hash(data:Data($0.token.utf8)).map { String(format:"%02x",$0) }.joined() }
    }
    private func useAccount(_ status:NativeOnboarding) {
        if recorder.account != status.appAccountToken { runFeed=nil;runOverview=nil;runFeedError=nil;garminConnection=nil;garminStatusError=nil }
        onboarding=status
        recorder.selectAccount(status.appAccountToken)
        if runFeed == nil { runFeed=recorder.cachedFeed() }
        setupComplete=status.stravaConnected || status.sampleData == true || UserDefaults.standard.bool(forKey:"native-setup-"+status.appAccountToken)
        if let key=accountCacheKey,let data=try? JSONEncoder().encode(status) { UserDefaults.standard.set(data,forKey:key) }
    }
    func completeSetup() {
        guard let onboarding else { return }
        UserDefaults.standard.set(true,forKey:"native-setup-"+onboarding.appAccountToken)
        setupComplete=true
    }
    func refreshRuns(manual: Bool = false) async {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--test-standalone"),
           ProcessInfo.processInfo.arguments.contains("--test-home-refresh"), manual {
            // A manual refresh response for UI tests; never contact a real account.
            guard !refreshingRuns else { return }
            refreshingRuns = true
            defer { refreshingRuns = false }
            try? await Task.sleep(for: .milliseconds(350))
            var feed = runFeed ?? NativeRunFeed(activities: [], total: 0, totalPages: 1, page: 1, unitPreference: "km")
            feed.fetchedAt = Date()
            runFeed = feed
            return
        }
        if ProcessInfo.processInfo.arguments.contains("--test-adaptive-layout") || ProcessInfo.processInfo.arguments.contains("--test-standalone") { return }
        #endif
        guard !needsSignIn,onboarding != nil else { return }
        let generation=sessionGeneration
        await runRefreshes.run { [self] in
            guard generation==sessionGeneration,!needsSignIn else { return }
            refreshingRuns=true;defer{refreshingRuns=false}
            await recorder.sync(api:api)
            guard generation==sessionGeneration,!needsSignIn else { return }
            do {
                var next=try await api.runs()
                next.fetchedAt=Date()
                guard generation==sessionGeneration,!needsSignIn else { return }
                runFeed=next;recorder.cacheFeed(next);runFeedError=nil
                let overview=try await api.runOverview()
                guard generation==sessionGeneration,!needsSignIn else { return }
                runOverview=overview
            }catch {
                guard generation==sessionGeneration else { return }
                runFeedError=RunCopy.t("Couldn’t refresh. Showing saved runs; pull down to retry.")
                if case APIError.server(401,_)=error { report(error) }
            }
            guard generation==sessionGeneration,!needsSignIn else { return }
            do {
                let connection = try await api.garminStatus()
                guard generation==sessionGeneration,!needsSignIn else { return }
                garminConnection = connection; garminStatusError = nil
                if connection.connected && !setupComplete { completeSetup() }
            } catch {
                guard generation==sessionGeneration,!needsSignIn else { return }
                garminStatusError = RunCopy.t("Garmin status could not refresh. Pull down to retry.")
            }
        }
    }
    func loadMoreRuns() async {
        guard !refreshingRuns,let current=runFeed,current.page<current.totalPages else { return }
        let generation=sessionGeneration
        await runRefreshes.run { [self] in
            guard generation==sessionGeneration,!needsSignIn else { return }
            refreshingRuns=true;defer{refreshingRuns=false}
            do {
                var next=try await api.runs(page:current.page+1)
                guard generation==sessionGeneration,!needsSignIn else { return }
                let ids=Set(current.activities.map(\.id))
                next.fetchedAt=current.fetchedAt
                next.activities=current.activities+next.activities.filter{!ids.contains($0.id)}
                runFeed=next;recorder.cacheFeed(next);runFeedError=nil
            }catch { if generation==sessionGeneration { runFeedError=RunCopy.t("Couldn’t load older runs. Please retry.") } }
        }
    }
    func refreshSchedule(force:Bool = false) async {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--test-adaptive-layout") || ProcessInfo.processInfo.arguments.contains("--test-standalone") { return }
        #endif
        guard !needsSignIn, onboarding?.hasAccess == true, !refreshingSchedule else { return }
        if !force, let refreshedAt, Date().timeIntervalSince(refreshedAt)<60 { return }
        refreshingSchedule=true; defer { refreshingSchedule=false }
        let generation=sessionGeneration
        do {
            let next=try await api.runningSnapshot()
            guard generation==sessionGeneration, !needsSignIn else { return }
            snapshot=next; scheduleError=nil; refreshedAt=Date()
            await push.attach(api:api,runner:next.runner.id)
        } catch { if generation==sessionGeneration { scheduleError=RunCopy.t("Could not refresh. Showing the last loaded schedule."); report(error) } }
        await refreshCompanion()
        try? await push.refresh()
    }
    func refreshCompanion() async {
        let generation=sessionGeneration
        do {
            let next:CompanionData=try await api.companion("read")
            guard generation==sessionGeneration, !needsSignIn else { return }
            companion=next; companionError=nil
        } catch { if generation==sessionGeneration { companionError=RunCopy.t("Could not refresh coaching details. Pull down to retry.") } }
    }
    func checkIn(_ feeling:String,activity:Int=0) async {
        guard !savingCheckIn, !busy, !voice.active else { return }
        savingCheckIn=true; defer { savingCheckIn=false }
        let generation=sessionGeneration
        do {
            let _:OK=try await api.companion("checkin",body:["feeling":feeling,"activityId":activity])
            guard generation==sessionGeneration,!needsSignIn else { return }
            await refreshSchedule(force:true)
            guard generation==sessionGeneration,!needsSignIn else { return }
            await send(RunCopy.t("I feel {0}{1}. Use my saved check-in and actual plan. Suggest one next step; do not change my plan without confirmation.", "\(feeling.replacingOccurrences(of: "_", with: " "))", "\(activity>0 ? " after run ID \(activity)" : " today")"))
        } catch { report(error) }
    }
    func send(_ text: String) async {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !busy, !voice.active, !text.isEmpty, text.count <= 2000 else { return }
        conversationGeneration += 1
        busy = true; error = nil; defer { busy = false }
        messages.append(Message(role: "user", content: text))
        do {
            let answer = try await coachAnswer(text)
            messages.append(Message(role: "assistant", content: answer.message))
            review = answer.planReview
            reminderReview = answer.reminderProposal
        } catch { report(error) }
    }
    func voiceAnswer(_ text: String) async throws -> Answer {
        guard !needsSignIn, !busy else { throw APIError.missingSession }
        conversationGeneration += 1
        messages.append(Message(role: "user", content: text))
        return try await coachAnswer(text)
    }
    private func coachAnswer(_ text:String) async throws -> Answer {
        if push.enabled && (reminderClarification != nil || text.range(of:"\\b(remind|reminder|reminders|notify|notification|alarm|ping me|wake me)\\b",options:[.regularExpression,.caseInsensitive]) != nil) {
            let request=[reminderClarification,text].compactMap{$0}.joined(separator:"\nFollow-up: ")
            let answer:Answer=try await api.companion("reminder-draft",body:["message":String(request.suffix(2000))])
            reminderClarification=answer.handled != false && answer.reminderProposal == nil ? String(request.suffix(1400)) : nil
            if answer.handled != false { return answer }
        }
        return try await api.request("/api/ai/chat",body:["id":UUID().uuidString,"message":text])
    }
    func receiveVoiceAnswer(_ answer: Answer) {
        messages.append(Message(role: "assistant", content: answer.message))
        review = answer.planReview
        reminderReview = answer.reminderProposal
    }
    func confirmPlan() async {
        guard let review, !busy else { return }
        busy = true; error = nil; defer { busy = false }
        do {
            let result: Confirmation = try await api.request("/api/ai/plan-confirm", body: ["id":review.id,"confirm":true])
            self.review = nil
            await refresh()
            messages.append(Message(role: "assistant", content: result.message))
        } catch {
            // An expired, stale or uncertain server action cannot be safely
            // repeated from the same review. Show the server's recovery message.
            if case APIError.server(let status, _) = error, status == 409 || status == 503 {
                if self.review?.id == review.id { self.review = nil }
            }
            report(error)
        }
    }
    func signOut() async {
        pendingDestination = nil
        pendingRun = nil
        activeRecap = nil
        recorder.selectAccount(nil); runFeed=nil; runOverview=nil; runFeedError=nil; garminConnection=nil; garminStatusError=nil; setupComplete=false
        if let key=accountCacheKey { UserDefaults.standard.removeObject(forKey:key) }
        let cleanup = api.signOutCleanupClient()
        subscriptions?.stop(); subscriptions=nil; onboarding=nil
        sessionGeneration = UUID()
        conversationGeneration += 1
        pendingSignIn = nil; lastLinkDigest = nil
        retrySignInLink = nil; canRetrySignIn = false; signInFailure = nil; verifyingSignIn = false
        busy = false; loading = false; error = nil
        companionError = nil; scheduleError = nil
        // Local sign-out must not depend on connectivity or provider cleanup.
        do { try api.clear() } catch { self.error = error.localizedDescription }
        snapshot = nil; companion=nil; refreshedAt=nil; reminderClarification=nil; messages = []; reminders = []; whatsapp = nil; review = nil; reminderReview = nil; verifiedEmail = ""; settingsSheet = nil; needsSignIn = true
        async let endVoice: Void = voice.end(cleanupAPI: cleanup)
        async let detachPush: Void = push.detach(cleanupAPI: cleanup)
        let _: OK? = try? await cleanup.request("/api/account/logout", body: [:])
        _ = await (endVoice, detachPush)
    }
    func confirmReminder(channel: String) async {
        guard let reminderReview, !busy else { return }
        busy = true; error = nil; defer { busy = false }
        do {
            if channel == "push" {
                if reminderReview.kind == "cancel" { try await push.cancel(reminderReview.id) }
                else {
                    let formatter = DateFormatter()
                    formatter.locale = Locale(identifier: "en_US_POSIX")
                    formatter.timeZone = TimeZone(identifier: reminderReview.timezone)
                    formatter.dateFormat = "yyyy-MM-dd'T'HH:mm"
                    guard let date = reminderReview.dueAt.map({Date(timeIntervalSince1970:$0)}) ?? formatter.date(from: reminderReview.localTime) else { throw APIError.invalidResponse }
                    try await push.schedule(title: reminderReview.title, date: date, id: reminderReview.id, recurrence:reminderReview.recurrence ?? "none", timezone:reminderReview.timezone)
                }
                self.reminderReview = nil
                messages.append(Message(role: "assistant", content: reminderReview.kind == "cancel" ? RunCopy.t("Apple reminder cancelled.") : RunCopy.t("Apple notification scheduled. You can manage it in Notifications.")))
                return
            }
            let _: OK = try await api.request("/api/reminders/confirm", body: ["id":reminderReview.id,"kind":reminderReview.kind,"confirm":true,"channel":channel])
            self.reminderReview = nil
            await refresh()
            messages.append(Message(role: "assistant", content: reminderReview.kind == "cancel" ? RunCopy.t("Reminder cancelled.") : RunCopy.t("Reminder scheduled.")))
        } catch { report(error) }
    }
}
