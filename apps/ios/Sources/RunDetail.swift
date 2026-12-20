import SwiftUI
import MapKit

struct RunDetailResponse:Decodable { let activity:RunDetail; let locked:Bool?; let freeRunAnalysis:Bool? }
struct RunPreparationResponse:Decodable { let success:Bool }
struct RunPreparationStatus:Decodable { let lapsData:String?; let hydrationStatus:String? }
struct RunDetail:Decodable {
    let id:Int?
    let formattedDistance:String?
    let formattedPace:String?
    let formattedDuration:String?
    let distanceUnit:String?
    let paceUnit:String?
    let averageHeartrate:Double?
    let maxHeartrate:Double?
    let totalElevationGain:Double?
    var lapsData:String?
    let polyline:String?
    let detailedPolyline:String?
    let locked:Bool?
    let deepDiveLocked:Bool?
    var laps:[RunLap] {
        guard let data=lapsData?.data(using:.utf8) else { return [] }
        return (try? JSONDecoder().decode([RunLap].self,from:data)) ?? []
    }
    var lapsFetched:Bool { lapsData != nil && lapsData != "null" }
}
struct RunLap:Decodable {
    let distance:Double?
    let moving_time:Double?
    let average_heartrate:Double?
}
func runPace(minutes:Double,km:Double,miles:Bool)->String {
    guard minutes.isFinite,km.isFinite,minutes>0,km>0 else { return RunCopy.t("Not recorded") }
    let seconds=Int((minutes*60/(miles ? km/1.609344 : km)).rounded())
    return "\(seconds/60):\(String(format:"%02d",seconds%60)) /\(miles ? "mi" : "km")"
}
func runRoute(_ encoded:String)->[CLLocationCoordinate2D] {
    let bytes=Array(encoded.utf8); var index=0; var lat=0; var lon=0
    var points:[CLLocationCoordinate2D]=[]
    func component()->Int? {
        var result=0; var shift=0
        while index<bytes.count && shift<=30 {
            let byte=Int(bytes[index])-63; index+=1
            guard byte>=0,byte<=63 else { return nil }
            result |= (byte & 31)<<shift; shift+=5
            if byte<32 { return result & 1 == 1 ? ~(result>>1) : result>>1 }
        }
        return nil
    }
    while index<bytes.count && points.count<50_000 {
        guard let a=component(),let b=component() else { return [] }
        lat+=a; lon+=b
        let point=CLLocationCoordinate2D(latitude:Double(lat)/1e5,longitude:Double(lon)/1e5)
        guard CLLocationCoordinate2DIsValid(point) else { return [] }
        points.append(point)
    }
    return points
}
struct RunDetailView:View {
    @EnvironmentObject var store:CoachStore
    let run:RunSummary
    var embeddedInHistory = false
    @State private var detail:RunDetail?
    @State private var failure:String?
    @State private var loading=false
    @State private var preparingLaps=false
    @State private var preparationFailure:String?
    @State private var analysisRefresh=0
    private var miles:Bool { store.snapshot?.runner.unitPreference == "miles" }
    @ViewBuilder var body:some View {
        if embeddedInHistory { detailList }
        else { detailList.navigationTitle(run.name ?? RunCopy.t("Run")).navigationBarTitleDisplayMode(.inline) }
    }
    private var detailList: some View {
        List {
            if embeddedInHistory {
                Section {
                    Text(run.name ?? RunCopy.t("Run")).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                        .accessibilityIdentifier("progress-history-detail-title")
                }
            }
            Section(runnerDay(run.date, today: store.snapshot?.state.today)) {
                LabeledContent("Distance",value:runnerDistance(run.km,units:miles ? "miles" : "km"))
                LabeledContent("Moving time",value:detail?.formattedDuration ?? (run.minutes > 0 ? RunCopy.t("{0} min", "\(Int(run.minutes))") : (loading ? RunCopy.t("Loading…") : RunCopy.t("Not recorded"))))
                LabeledContent("Average pace",value:detail?.formattedPace.map { "\($0) \(detail?.paceUnit ?? (miles ? "/mi" : "/km"))" } ?? runPace(minutes:run.minutes,km:run.km,miles:miles))
                LabeledContent("Average HR",value:heartRate(detail?.averageHeartrate))
                LabeledContent("Max HR",value:heartRate(detail?.maxHeartrate))
                LabeledContent("Elevation gain",value:detail?.totalElevationGain.map { "\(Int(($0 * (miles ? 3.28084 : 1)).rounded())) \(miles ? "ft" : "m")" } ?? RunCopy.t("Not recorded"))
            }
            Section {
                Button("Ask coach about this run") {
                    store.requestedCoach=UUID()
                    Task { await store.send(RunCopy.t("Explain my run ID {0} on {1}. Use actual data and relate it to my training plan.", "\(run.id)", "\(run.date)")) }
                }.buttonStyle(.borderedProminent).disabled(store.busy || store.voice.active)
            }
            Section("Coach analysis") { RunAnalysisView(activityID:run.id,refreshID:analysisRefresh) }
            if loading { ProgressView("Loading run details…") }
            if let failure { Section { Text(failure); Button("Retry") { Task { await load() } } } }
            if let detail {
                if detail.locked == true || detail.deepDiveLocked == true {
                    Text("Some run details require an eligible subscription.").foregroundStyle(.secondary)
                }
                Section("Recorded laps") {
                    if !detail.lapsFetched && preparingLaps { ProgressView("Loading laps from Strava…") }
                    else if !detail.lapsFetched {
                        Text(preparationFailure ?? RunCopy.t("Laps are still being prepared. Pull down to refresh.")).foregroundStyle(.secondary)
                    }
                    else if detail.laps.isEmpty { Text("Strava did not provide recorded laps for this run.").foregroundStyle(.secondary) }
                    ForEach(Array(detail.laps.enumerated()),id:\.offset) { index,lap in
                        VStack(alignment:.leading,spacing:6) {
                            Text(RunCopy.t("Lap {0}", "\(index+1)")).font(.headline)
                            if let distance=lap.distance,let duration=lap.moving_time {
                                Text("\(runnerDistance(distance/1000,units:miles ? "miles" : "km")) · \(runPace(minutes:duration/60,km:distance/1000,miles:miles))")
                            }
                            if let hr=lap.average_heartrate { Text(heartRate(hr)).foregroundStyle(.secondary) }
                        }
                    }
                }
                Section("Route") {
                    let points=runRoute(detail.detailedPolyline ?? detail.polyline ?? "")
                    if points.count>1 {
                        Map { MapPolyline(coordinates:points).stroke(RunBrand.orange,lineWidth:4) }
                            .frame(height:240).clipShape(RoundedRectangle(cornerRadius:16))
                    } else { Text("No route recorded for this run.").foregroundStyle(.secondary) }
                }
            }
        }
            .scrollContentBackground(.hidden).background(RunDesign.canvas)
            .task(id:run.id) { await load() }
            .refreshable { await load() }
    }
    private func heartRate(_ value:Double?)->String { value.map { RunCopy.t("{0} bpm", "\(Int($0.rounded()))") } ?? RunCopy.t("Not recorded") }
    private func load() async {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--test-calendar-navigation") {
            detail=try? JSONDecoder().decode(RunDetail.self,from:Data(#"{"formattedDuration":"30:00","formattedPace":"9:39","paceUnit":"/mi","averageHeartrate":145,"lapsData":"[]"}"#.utf8))
            loading=false; preparingLaps=false
            return
        }
        #endif
        loading=true; failure=nil; preparationFailure=nil; preparingLaps=true
        analysisRefresh += 1
        do { detail=try await store.api.runDetail(run.id).activity; loading=false }
        catch { failure=RunCopy.t("Could not load the full run details. Please retry."); loading=false; preparingLaps=false; return }
        if detail?.locked == true || detail?.deepDiveLocked == true { preparingLaps=false; return }
        do { _ = try await store.api.prepareRun(run.id) }
        catch { preparationFailure=RunCopy.t("Could not prepare laps. Pull down to retry."); preparingLaps=false; return }
        if detail?.lapsFetched == true { preparingLaps=false; return }
        for _ in 0..<10 {
            do { try await Task.sleep(nanoseconds:3_000_000_000) } catch { return }
            guard !Task.isCancelled else { return }
            if let status=try? await store.api.runPreparationStatus(run.id) {
                if status.lapsData != nil { detail?.lapsData=status.lapsData; break }
                if status.hydrationStatus == "failed" {
                    preparationFailure=RunCopy.t("Laps could not be prepared. Please try again later.")
                    break
                }
            }
        }
        preparingLaps=false
    }
}
