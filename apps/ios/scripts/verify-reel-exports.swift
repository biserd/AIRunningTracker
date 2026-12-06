import AVFoundation
import AudioToolbox
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

struct VerificationError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

func check(_ condition: Bool, _ failure: String) throws {
    guard condition else { throw VerificationError(failure) }
}

func validatePrivateFinale(_ frame: CGImage) throws {
    let recognition = VNRecognizeTextRequest()
    recognition.recognitionLanguages = ["en-US"]
    try VNImageRequestHandler(cgImage: frame, options: [:]).perform([recognition])
    let text = (recognition.results ?? []).compactMap { $0.topCandidates(1).first?.string }
        .joined(separator: " ").lowercased()
    try check(text.contains("final lap"), "Expected the closing scene in the exported frame")
    try check(!text.contains("longest weekly streak") &&
        text.range(of: #"\b(1|13)\s*weeks?\b"#, options: .regularExpression) == nil,
        "The shared video must not contain a private or partial streak")
}

func inspect(_ file: URL, withSound: Bool, artifacts: URL) async throws {
    let name = file.lastPathComponent
    let attributes = try file.resourceValues(forKeys: [.fileSizeKey])
    try check((attributes.fileSize ?? 0) > 0, "\(name): the app did not produce an MP4")

    let asset = AVURLAsset(url: file)
    let duration = try await asset.load(.duration).seconds
    try check(abs(duration - 12) < 0.08, "\(name): expected a 12-second video, got \(duration)")
    let videos = try await asset.loadTracks(withMediaType: .video)
    guard videos.count == 1, let video = videos.first else { throw VerificationError("\(name): expected one video track") }
    let size = try await video.load(.naturalSize)
    try check(size == CGSize(width: 1080, height: 1920), "\(name): expected 1080×1920, got \(size)")
    let formats = try await video.load(.formatDescriptions)
    try check(formats.first.map { CMFormatDescriptionGetMediaSubType($0) } == kCMVideoCodecType_H264,
        "\(name): the video track is not H.264")
    let fps = try await video.load(.nominalFrameRate)
    try check(abs(fps - 30) < 0.5, "\(name): expected 30 fps, got \(fps)")

    let sounds = try await asset.loadTracks(withMediaType: .audio)
    try check(sounds.count == (withSound ? 1 : 0), "\(name): unexpected number of audio tracks")
    if let sound = sounds.first {
        let format = try await sound.load(.formatDescriptions).first
        try check(format.map { CMFormatDescriptionGetMediaSubType($0) } == kAudioFormatMPEG4AAC,
            "\(name): the optional soundtrack is not AAC")
    }
    let metadata = try await asset.load(.metadata)
    try check(!metadata.contains { $0.identifier?.rawValue.localizedCaseInsensitiveContains("location") == true },
        "\(name): found location metadata")

    let generator = AVAssetImageGenerator(asset: asset)
    generator.requestedTimeToleranceBefore = .zero
    generator.requestedTimeToleranceAfter = .zero
    // Decode all three scenes in the same files the app passed to ShareLink.
    let samples = withSound ? [(270, "9")] : [(15, "0.5"), (84, "2.8"), (150, "5"), (270, "9")]
    for (frame, seconds) in samples {
        let image = try await generator.image(at: CMTime(value: Int64(frame), timescale: 30)).image
        try check(image.width == 1080 && image.height == 1920, "\(name): frame at \(seconds)s decoded incorrectly")
        if frame == 270 { try validatePrivateFinale(image) }
        let still = artifacts.appendingPathComponent("\(file.deletingPathExtension().lastPathComponent)-\(seconds)s.png")
        guard let destination = CGImageDestinationCreateWithURL(still as CFURL, UTType.png.identifier as CFString, 1, nil) else {
            throw VerificationError("Could not create \(still.lastPathComponent)")
        }
        CGImageDestinationAddImage(destination, image, nil)
        try check(CGImageDestinationFinalize(destination), "Could not write \(still.lastPathComponent)")
    }
    try FileManager.default.copyItem(at: file, to: artifacts.appendingPathComponent(name))
    print("Verified actual shared \(name): \(duration)s, 1080×1920, H.264 30 fps, \(withSound ? "AAC" : "silent"), no location metadata or private or partial streak.")
}

do {
    try check(CommandLine.arguments.count == 3, "Usage: verify-reel-exports.swift <simulator fixture directory> <artifacts directory>")
    let input = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
    let artifacts = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
    try FileManager.default.createDirectory(at: artifacts, withIntermediateDirectories: true)
    try await inspect(input.appendingPathComponent("silent.mp4"), withSound: false, artifacts: artifacts)
    try await inspect(input.appendingPathComponent("with-sound.mp4"), withSound: true, artifacts: artifacts)
} catch {
    FileHandle.standardError.write(Data("Reel export verification failed: \(error.localizedDescription)\n".utf8))
    exit(1)
}
