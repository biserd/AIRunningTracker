import AudioToolbox
import CoreMedia
import Foundation

/// Original synthetic sound cues. No recorded voice, external assets, or microphone use.
struct ReviewReelSound {
    static let rate: Int32 = 48_000
    static let chunk = Int(rate) / 2
    let format: CMAudioFormatDescription

    init?() {
        var stream = AudioStreamBasicDescription(
            mSampleRate: Double(Self.rate), mFormatID: kAudioFormatLinearPCM,
            mFormatFlags: kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked,
            mBytesPerPacket: 2, mFramesPerPacket: 1, mBytesPerFrame: 2, mChannelsPerFrame: 1,
            mBitsPerChannel: 16, mReserved: 0)
        var description: CMAudioFormatDescription?
        let result = CMAudioFormatDescriptionCreate(allocator: kCFAllocatorDefault, asbd: &stream,
            layoutSize: 0, layout: nil, magicCookieSize: 0, magicCookie: nil, extensions: nil,
            formatDescriptionOut: &description)
        guard result == noErr, let description else { return nil }
        format = description
    }

    func sampleBuffer(start: Int) -> CMSampleBuffer? {
        let count = Self.chunk
        let byteCount = count * MemoryLayout<Int16>.size
        var storage: CMBlockBuffer?
        guard CMBlockBufferCreateWithMemoryBlock(allocator: kCFAllocatorDefault, memoryBlock: nil,
            blockLength: byteCount, blockAllocator: kCFAllocatorDefault, customBlockSource: nil, offsetToData: 0,
            dataLength: byteCount, flags: CMBlockBufferFlags(kCMBlockBufferAssureMemoryNowFlag),
            blockBufferOut: &storage) == kCMBlockBufferNoErr, let storage else { return nil }
        let pcm = (start..<(start + count)).map { index in Int16(sample(index) * Double(Int16.max)).littleEndian }
        let status = pcm.withUnsafeBytes { bytes -> OSStatus in
            guard let address = bytes.baseAddress else { return -1 }
            return CMBlockBufferReplaceDataBytes(with: address, blockBuffer: storage,
                                                 offsetIntoDestination: 0, dataLength: byteCount)
        }
        guard status == kCMBlockBufferNoErr else { return nil }
        var timing = CMSampleTimingInfo(duration: CMTime(value: 1, timescale: Self.rate),
            presentationTimeStamp: CMTime(value: Int64(start), timescale: Self.rate), decodeTimeStamp: .invalid)
        var sampleSize = MemoryLayout<Int16>.size
        var result: CMSampleBuffer?
        guard CMSampleBufferCreateReady(allocator: kCFAllocatorDefault, dataBuffer: storage, formatDescription: format,
            sampleCount: count, sampleTimingEntryCount: 1, sampleTimingArray: &timing, sampleSizeEntryCount: 1,
            sampleSizeArray: &sampleSize, sampleBufferOut: &result) == noErr else { return nil }
        return result
    }

    private func sample(_ index: Int) -> Double {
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
