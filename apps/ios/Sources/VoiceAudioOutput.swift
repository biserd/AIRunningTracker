import AVFoundation

enum VoiceAudioOutput: Equatable {
    case unavailable, receiver, speaker, accessory(String)

    init(port: AVAudioSession.Port?, name: String) {
        switch port {
        case nil: self = .unavailable
        case .builtInSpeaker: self = .speaker
        case .builtInReceiver: self = .receiver
        default: self = .accessory(name.isEmpty ? "Connected audio device" : name)
        }
    }

    var name: String {
        switch self {
        case .unavailable: return "Selecting audio output…"
        case .receiver: return "Earpiece"
        case .speaker: return "Speaker"
        case .accessory(let name): return name
        }
    }
}

// Scoped to one call. Apply the hands-free default once, never on every route
// change: plugging in headphones or selecting a route in iOS must take priority.
struct VoiceSpeakerRouting {
    private var needsInitialRoute = true
    private(set) var appliedSpeakerOverride = false

    mutating func useInitialOutput(_ output: VoiceAudioOutput, setSpeaker: (Bool) throws -> Void) throws {
        guard needsInitialRoute, output != .unavailable else { return }
        needsInitialRoute = false
        if output == .receiver { try selectSpeaker(true, setSpeaker: setSpeaker) }
    }

    func canToggle(_ output: VoiceAudioOutput, hasReceiver: Bool) -> Bool {
        output != .unavailable && (output != .speaker || hasReceiver || appliedSpeakerOverride)
    }

    mutating func toggle(_ output: VoiceAudioOutput, hasReceiver: Bool, setSpeaker: (Bool) throws -> Void) throws {
        guard canToggle(output, hasReceiver: hasReceiver) else { return }
        try selectSpeaker(output != .speaker, setSpeaker: setSpeaker)
    }

    private mutating func selectSpeaker(_ enabled: Bool, setSpeaker: (Bool) throws -> Void) throws {
        try setSpeaker(enabled)
        appliedSpeakerOverride = enabled
    }

    mutating func systemSelected(_ output: VoiceAudioOutput) {
        if output != .speaker && output != .unavailable { appliedSpeakerOverride = false }
    }
}
