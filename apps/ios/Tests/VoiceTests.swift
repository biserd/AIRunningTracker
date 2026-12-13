import XCTest
import AVFoundation
@testable import AITracker

final class VoiceTests: XCTestCase {
    func testOnlyKnownVoiceEventsAreAccepted() {
        XCTAssertNil(VoiceEvent.parse(Data("not-json".utf8)))
        XCTAssertNil(VoiceEvent.parse(Data(#"{"type":"unknown"}"#.utf8)))
        XCTAssertNil(VoiceEvent.parse(Data(#"{"type":"session.delegation.created","delegation":{"id":""}}"#.utf8)))
        if case .started? = VoiceEvent.parse(Data(#"{"type":"session.started"}"#.utf8)) {} else { XCTFail("Missing ready event") }
        if case .delegation(let id)? = VoiceEvent.parse(Data(#"{"type":"session.delegation.created","delegation":{"id":"one"}}"#.utf8)) {
            XCTAssertEqual(id, "one")
        } else { XCTFail("Missing delegation") }
    }
    func testTranscriptAndPayloadAreBounded() throws {
        let data = try JSONSerialization.data(withJSONObject: ["type": "session.input_transcript.delta", "delta": String(repeating: "x", count: 2500)])
        if case .transcript(let text)? = VoiceEvent.parse(data) { XCTAssertEqual(text.count, 1800) }
        else { XCTFail("Missing transcript") }
        XCTAssertNil(VoiceEvent.parse(Data(repeating: 32, count: 65_537)))
    }
    @MainActor func testNoCallStartsForAnonymousOrUnentitledRunner() {
        let store = CoachStore()
        store.voice.start(store: store)
        XCTAssertFalse(store.voice.active)
        XCTAssertEqual(store.voice.phase, .off)
    }
    @MainActor func testStoppingIdleVoiceIsSafe() async {
        let voice = NativeVoiceCoach()
        await voice.end()
        voice.toggleMute()
        voice.toggleSpeaker()
        XCTAssertEqual(voice.phase, .off)
        XCTAssertFalse(voice.muted)
        XCTAssertEqual(voice.output, .unavailable)
        XCTAssertFalse(voice.canToggleSpeaker)
    }
    @MainActor func testVoiceSessionAllowsFiveMinutes() {
        XCTAssertEqual(NativeVoiceCoach.maximumDuration, 300)
    }
    func testBarePhoneStartsOnSpeakerOnceAndCanSwitchBothWays() throws {
        var route = VoiceSpeakerRouting()
        var changes: [Bool] = []
        try route.useInitialOutput(.unavailable) { changes.append($0) }
        try route.useInitialOutput(.receiver) { changes.append($0) }
        try route.toggle(.speaker, hasReceiver: true) { changes.append($0) }
        // A route notification must not undo the choice to use the earpiece.
        try route.useInitialOutput(.receiver) { changes.append($0) }
        try route.toggle(.receiver, hasReceiver: true) { changes.append($0) }
        XCTAssertEqual(changes, [true, false, true])
    }
    func testHeadphonesStaySelectedUnlessRunnerTapsSpeaker() throws {
        for port: AVAudioSession.Port in [.headphones, .bluetoothHFP] {
            let headphones = VoiceAudioOutput(port: port, name: "My headphones")
            XCTAssertEqual(headphones, .accessory("My headphones"))
            var route = VoiceSpeakerRouting()
            var changes: [Bool] = []
            try route.useInitialOutput(headphones) { changes.append($0) }
            XCTAssertTrue(changes.isEmpty)
            try route.toggle(headphones, hasReceiver: false) { changes.append($0) }
            try route.toggle(.speaker, hasReceiver: false) { changes.append($0) }
            XCTAssertEqual(changes, [true, false])
            route.systemSelected(headphones)
            try route.useInitialOutput(.receiver) { changes.append($0) }
            XCTAssertFalse(route.appliedSpeakerOverride)
            XCTAssertEqual(changes, [true, false])
        }
    }
    func testIPadWithoutAnAlternateOutputHasNoFalseSpeakerOffState() throws {
        var route = VoiceSpeakerRouting()
        XCTAssertFalse(route.canToggle(.unavailable, hasReceiver: true))
        try route.useInitialOutput(.speaker) { _ in XCTFail("Do not override an already active speaker") }
        XCTAssertFalse(route.canToggle(.speaker, hasReceiver: false))
        try route.toggle(.speaker, hasReceiver: false) { _ in XCTFail("No alternate output") }
    }
    func testFailedSwitchCanBeRetriedWithoutReportingSuccess() throws {
        var route = VoiceSpeakerRouting()
        XCTAssertThrowsError(try route.useInitialOutput(.receiver) { _ in throw URLError(.unknown) })
        XCTAssertFalse(route.appliedSpeakerOverride)
        try route.toggle(.receiver, hasReceiver: true) { XCTAssertTrue($0) }
        XCTAssertTrue(route.appliedSpeakerOverride)
    }
}
