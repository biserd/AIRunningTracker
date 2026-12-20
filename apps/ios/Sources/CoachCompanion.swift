import SwiftUI

struct CompanionPreferences: Codable, Equatable {
    var notes:String
    var evening,weekly:Bool
    var followup:Bool? = false
    var delivery:String? = "auto"
    var hour,quietStart,quietEnd:Int
}
struct SavedInsight:Decodable,Identifiable { let id:Int; let title,content:String; let date:String? }
struct CoachBriefing:Decodable,Identifiable {
    let kind,reference,title,body,date:String
    var id:String { kind+reference }
    var createdAt:Date? {
        let formatter=ISO8601DateFormatter()
        formatter.formatOptions=[.withInternetDateTime,.withFractionalSeconds]
        if let date=formatter.date(from:date) { return date }
        formatter.formatOptions=[.withInternetDateTime]
        return formatter.date(from:date)
    }
}
struct CoachCheckIn:Decodable { let date,feeling:String; let activityId:Int }
struct CompanionData:Decodable {
    let preferences:CompanionPreferences
    let insights:[SavedInsight]
    let briefings:[CoachBriefing]
    let checkins:[CoachCheckIn]
}
func runnerDistance(_ km:Double,units:String)->String { String(format:"%.1f %@",units == "miles" ? km*0.621371 : km,units == "miles" ? "mi" : "km") }
// Treat date-only values as calendar days, never UTC instants that shift a day locally.
func runnerDay(_ value: String, today: String? = nil) -> String {
    let parser = DateFormatter()
    parser.locale = Locale(identifier: "en_US_POSIX")
    parser.calendar = Calendar(identifier: .gregorian)
    parser.timeZone = TimeZone(secondsFromGMT: 0)
    parser.dateFormat = "yyyy-MM-dd"
    guard let day = parser.date(from: value) else { return value }
    if let today, let reference = parser.date(from: today) {
        if value == today { return RunCopy.t("Today") }
        if day == reference.addingTimeInterval(-86400) { return RunCopy.t("Yesterday") }
        if day == reference.addingTimeInterval(86400) { return RunCopy.t("Tomorrow") }
    }
    parser.locale = RunCopy.locale
    parser.setLocalizedDateFormatFromTemplate("EEE MMM d")
    return parser.string(from: day)
}
func runnerMonth(_ value: String) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.timeZone = TimeZone(secondsFromGMT: 0)
    formatter.dateFormat = "yyyy-MM"
    guard let date = formatter.date(from: value) else { return value }
    formatter.locale = RunCopy.locale
    formatter.setLocalizedDateFormatFromTemplate("MMMM yyyy")
    return formatter.string(from: date)
}
func coachTimestamp(_ value:String)->String {
    let formatter=ISO8601DateFormatter(); formatter.formatOptions=[.withInternetDateTime,.withFractionalSeconds]
    if let date=formatter.date(from:value) { return date.formatted(date:.abbreviated,time:.shortened) }
    formatter.formatOptions=[.withInternetDateTime]
    return formatter.date(from:value)?.formatted(date:.abbreviated,time:.shortened) ?? value
}
func workoutSummary(_ day:Workout,units:String)->String {
    if day.kind == "rest" { return RunCopy.t("Rest day") }
    var parts:[String]=[]
    if let km=day.distanceKm,km>0 { parts.append(runnerDistance(km,units:units)) }
    if day.minutes>0 { parts.append(RunCopy.t("{0} min", "\(Int(day.minutes))")) }
    if RunCopy.language == "en" { parts.append(day.kind.capitalized) }
    else if let label = TrainingLanguage.workout(day.workoutType ?? day.kind),
            label != TrainingLanguage.workout(day.title) { parts.append(label) }
    return parts.joined(separator:" · ")
}
struct CoachCompanionCards:View {
    @EnvironmentObject var store:CoachStore
    var body:some View {
        VStack(alignment:.leading,spacing:12) {
            Text("How are you feeling?").font(.headline)
            ScrollView(.horizontal,showsIndicators:false) {
                HStack {
                    ForEach([("good",RunCopy.t("Good")),("tired",RunCopy.t("Tired")),("sore",RunCopy.t("Sore")),("short_on_time",RunCopy.t("Short on time"))],id:\.0) { value in
                        Button(value.1) { Task { await store.checkIn(value.0) } }.buttonStyle(.bordered).disabled(store.busy || store.voice.active)
                    }
                }
            }
            if let saved=store.companion?.checkins.first(where:{$0.date==store.snapshot?.state.today && $0.activityId==0}) {
                Text(RunCopy.t("Today: {0}", "\(saved.feeling.replacingOccurrences(of:"_",with:" "))")).font(.caption).foregroundStyle(.secondary)
            }
            if let run=store.snapshot?.state.activities?.last {
                DisclosureGroup(RunCopy.t("Your latest run · {0}", "\(runnerDay(run.date, today: store.snapshot?.state.today))")) {
                    VStack(alignment:.leading,spacing:10) {
                        Text("\(run.name ?? "Run") · \(runnerDistance(run.km,units:store.snapshot?.runner.unitPreference ?? "km"))")
                        Button("Talk about this run") { Task { await store.send(RunCopy.t("Review my run ID {0} on {1}, using my actual running data. Ask how the final part felt and connect it to my next planned session.", "\(run.id)", "\(run.date)")) } }.buttonStyle(.borderedProminent).disabled(store.busy || store.voice.active)
                        HStack { ForEach(["good","tired","sore"],id:\.self) { feeling in
                            Button(feeling.capitalized) { Task { await store.checkIn(feeling,activity:run.id) } }.buttonStyle(.bordered).disabled(store.busy || store.voice.active)
                        } }
                    }.padding(.top,8)
                }
            }
            if let briefing=store.companion?.briefings.first {
                DisclosureGroup(briefing.title) {
                    Text(briefing.body).frame(maxWidth:.infinity,alignment:.leading).padding(.top,8)
                    Text(coachTimestamp(briefing.date)).font(.caption).foregroundStyle(.secondary)
                    Button("Discuss with coach") { Task { await store.send(RunCopy.t("Discuss my saved {0} briefing for {1}, using fresh training data.", "\(briefing.kind)", "\(briefing.reference)")) } }.buttonStyle(.bordered).disabled(store.busy || store.voice.active)
                }
            }
        }.padding(.vertical, 8)
    }
}
struct CoachBriefingView: View {
    @EnvironmentObject private var store: CoachStore
    @Environment(\.dismiss) private var dismiss
    let briefing: CoachBriefing

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text(briefing.title).font(.largeTitle.bold())
                    Text(coachTimestamp(briefing.date)).font(.subheadline).foregroundStyle(.secondary)
                    Text(briefing.body).font(.body).textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Button("Discuss with coach") {
                        dismiss()
                        Task { await store.send(RunCopy.t("Discuss my saved {0} briefing for {1}, using fresh training data.", "\(briefing.kind)", "\(briefing.reference)")) }
                    }
                    .runPrimaryActionStyle()
                    .disabled(store.busy || store.voice.active || store.snapshot?.canUseAI != true)
                }
                .padding(24)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .background { RunAmbientBackdrop() }
            .navigationTitle("Coaching update")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
struct RunHistoryView:View {
    @EnvironmentObject var store:CoachStore
    var selection: Int? = nil
    var select: ((RunSummary) -> Void)? = nil
    var body:some View {
        List {
            Section(select == nil ? RunCopy.t("Recent runs · last 90 days") : RunCopy.t("Browse · last 90 days")) {
                ForEach((store.snapshot?.state.activities ?? []).reversed()) { run in
                    let isSelected = selection == run.id
                    let row = RunHistoryRow(title: run.name ?? RunCopy.t("Run"),
                                            subtitle: runnerDay(run.date, today: store.snapshot?.state.today),
                                            distance: runnerDistance(run.km, units: store.snapshot?.runner.unitPreference ?? "km"),
                                            selected: isSelected)
                    if let select {
                        Button { select(run) } label: { row }
                            .buttonStyle(.plain)
                            .listRowBackground(isSelected ? RunDesign.highlight : RunDesign.surface)
                            .accessibilityAddTraits(isSelected ? .isSelected : [])
                            .accessibilityIdentifier("progress-history-\(run.id)")
                    } else {
                        NavigationLink(value: ProgressRoute.run(.init(run: run))) { row }
                            .accessibilityIdentifier("progress-history-\(run.id)")
                    }
                }
                if store.snapshot?.state.activities?.isEmpty != false {
                    ContentUnavailableView(RunCopy.t("No recorded runs available"), systemImage: "figure.run")
                }
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(select == nil ? RunDesign.canvas : RunDesign.inset)
        .navigationTitle("Run history")
        .refreshable { await store.refreshSchedule(force:true) }
    }
}
struct SavedCoachNotesView:View {
    @EnvironmentObject var store:CoachStore
    var body:some View {
        List {
            ForEach(store.companion?.insights ?? []) { insight in
                Section(insight.title) {
                    Text(insight.content)
                    if let date=insight.date { Text(RunCopy.t("Saved {0}", "\(coachTimestamp(date))")).font(.caption).foregroundStyle(.secondary) }
                }
            }
            if let error=store.companionError { Text(error).foregroundStyle(.red) }
            else if store.companion?.insights.isEmpty != false { Text("No saved insights available. AI insights require an eligible subscription.") }
        }.navigationTitle("Coach insights").refreshable { await store.refreshSchedule(force:true) }
    }
}
struct CoachingPreferencesView:View {
    @EnvironmentObject var store:CoachStore
    @State private var preferences=CompanionPreferences(notes:"",evening:false,weekly:false,hour:18,quietStart:21,quietEnd:7)
    @State private var saving=false
    @State private var original:CompanionPreferences?
    @State private var discard=false
    private var dirty:Bool { original.map { $0 != preferences } ?? false }
    var body:some View {
        Form {
            Section("What your coach should remember") {
                ZStack(alignment:.topLeading) {
                    if preferences.notes.isEmpty { Text("Your goals and preferred running days…").foregroundStyle(.secondary).padding(.top,8).padding(.leading,5).allowsHitTesting(false) }
                    TextEditor(text:$preferences.notes).scrollContentBackground(.hidden).frame(minHeight:80)
                }
                Text("Preferred running days, upcoming races and time constraints. These notes inform advice but do not change your plan. Avoid private medical details.").font(.caption).foregroundStyle(.secondary)
            }
            Section("Helpful check-ins") {
                Picker("Send coaching updates to",selection:Binding(get:{preferences.delivery ?? "auto"},set:{preferences.delivery=$0})) {
                    Text("Automatic: app, then email").tag("auto")
                    Text("App notifications").tag("push")
                    Text("WhatsApp").tag("whatsapp")
                    Text("Email").tag("email")
                    Text("No proactive alerts").tag("none")
                }
                Text("One channel per update. Connect your selected channel first. Reminders you explicitly schedule keep their chosen channel.").font(.caption).foregroundStyle(.secondary)
                Toggle("Tomorrow’s run briefing",isOn:$preferences.evening)
                Toggle("Sunday progress story",isOn:$preferences.weekly)
                Toggle("Follow up on my check-ins",isOn:Binding(get:{preferences.followup ?? false},set:{preferences.followup=$0}))
                Text("A short next-day check-in when you reported tired legs or a busy day. Plan changes still need your approval.").font(.caption).foregroundStyle(.secondary)
                Stepper(RunCopy.t("Briefing hour: {0}:00", "\(preferences.hour)"),value:$preferences.hour,in:0...23)
                Text("Uses your account timezone. Briefings appear in the app; Apple alerts require notifications enabled. Weather uses your existing opted-in location.").font(.caption).foregroundStyle(.secondary)
            }
            Section("Quiet hours") {
                Stepper(RunCopy.t("From {0}:00", "\(preferences.quietStart)"),value:$preferences.quietStart,in:0...23)
                Stepper(RunCopy.t("Until {0}:00", "\(preferences.quietEnd)"),value:$preferences.quietEnd,in:0...23)
                Text("Applies to proactive coaching, not reminders you explicitly schedule. Equal times turn quiet hours off.").font(.caption).foregroundStyle(.secondary)
            }
        }.navigationTitle("Your coach")
        .disabled(saving)
        .interactiveDismissDisabled(dirty || saving)
        .toolbar {
            ToolbarItem(placement:.cancellationAction) {
                Button("Cancel") { if dirty { discard=true } else { store.settingsSheet=nil } }.disabled(saving)
            }
            ToolbarItem(placement:.confirmationAction) {
            Button(saving ? RunCopy.t("Saving…") : RunCopy.t("Save")) {
                Task {
                    saving=true; defer { saving=false }
                    do {
                        let data=try JSONEncoder().encode(preferences)
                        let body=try JSONSerialization.jsonObject(with:data) as! [String:Any]
                        let _:OK=try await store.api.companion("preferences",body:body)
                        original=preferences
                        store.settingsSheet=nil
                        await store.refreshSchedule(force:true)
                    } catch { store.report(error) }
                }
            }.buttonStyle(.borderedProminent).disabled(saving || preferences.notes.count>1500 || original==nil)
            }
        }
        .onAppear { if let current=store.companion?.preferences { preferences=current; original=current } }
        .confirmationDialog("Discard unsaved changes?",isPresented:$discard) {
            Button("Discard changes",role:.destructive) { store.settingsSheet=nil }
            Button("Keep editing",role:.cancel) {}
        }
    }
}
