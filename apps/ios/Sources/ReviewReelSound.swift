import AVFAudio
import AudioToolbox
import Foundation

/// Original synthetic sound cues. No recorded voice, external assets, or microphone use.
enum ReviewReelSound {
    private static let rate = 48_000
    private static let chunk = 4096

    static func write(to url: URL, seconds: Int) throws {
        let file = try AVAudioFile(forWriting: url, settings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVSampleRateKey: Double(rate),
            AVNumberOfChannelsKey: 1,
            AVEncoderBitRateKey: 96_000
        ], commonFormat: .pcmFormatFloat32, interleaved: false)
        defer { if #available(iOS 18, *) { file.close() } }
        guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(chunk)),
              let channel = buffer.floatChannelData?[0] else { throw CocoaError(.fileWriteUnknown) }
        let total = rate * seconds
        var start = 0
        while start < total {
            try Task.checkCancellation()
            let count = min(chunk, total - start)
            buffer.frameLength = AVAudioFrameCount(count)
            for frame in 0..<count { channel[frame] = Float(sample(start + frame)) }
            try file.write(from: buffer)
            start += count
        }
    }

    private static func sample(_ index: Int) -> Double {
        let t = Double(index) / Double(Self.rate)
        let tau = Double.pi * 2
        func tone(at start: Double, duration: Double, frequency: Double, volume: Double) -> Double {
            let age = t - start
            guard age >= 0, age < duration else { return 0 }
            let edge = min(1, age / 0.01) * pow(1 - age / duration, 2)
            return sin(tau * frequency * age) * edge * volume
        }
        // Warm starting chime, soft footfalls and a two-note finish; no continuous bed.
        let beatStart = 0.74
        let stride = 0.45
        let sinceStart = t - beatStart
        var step = 0.0
        if sinceStart >= 0, t < 7.75 {
            let age = sinceStart.truncatingRemainder(dividingBy: stride)
            if age < 0.105 {
                let random = UInt32(truncatingIfNeeded: index) &* 1664525 &+ 1013904223
                let grit = Double((random ^ (random >> 13)) & 0xff) / 127.5 - 1
                let envelope = min(1, age / 0.008) * pow(1 - age / 0.105, 2)
                step = (sin(tau * (69 - 140 * age) * age) * 0.11 + grit * 0.022) * envelope
            }
        }
        let cues = tone(at: 0.08, duration: 0.25, frequency: 440, volume: 0.14)
            + tone(at: 0.32, duration: 0.37, frequency: 660, volume: 0.14)
            + tone(at: 8.21, duration: 0.46, frequency: 330, volume: 0.12)
            + tone(at: 8.50, duration: 0.66, frequency: 495, volume: 0.12)
        return step + cues
    }
}
