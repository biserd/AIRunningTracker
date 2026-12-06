import AVFoundation
import CoreGraphics

/// A small frame bank from the app-owned Veo master. No runner information, audio,
/// network service or provider credentials ever enter the footage path.
struct ReviewTrackFootage {
    static let resourceName = "RecapVeo-Track"
    static let frameStride = 2
    static let frameCount = 54
    let frames: [CGImage]

    static func load() async throws -> Self? {
        guard let url = Bundle.main.url(forResource: resourceName, withExtension: "mp4") else { return nil }
        let asset = AVURLAsset(url: url)
        let duration = try await asset.load(.duration).seconds
        guard duration.isFinite, duration >= 4 else { return nil }
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: 360, height: 640)
        generator.requestedTimeToleranceBefore = CMTime(value: 1, timescale: 30)
        generator.requestedTimeToleranceAfter = CMTime(value: 1, timescale: 30)

        // Use most of the camera move by cutting an eight-second master into the
        // opening scene. Sample at 15 fps; titles and the final MP4 remain 30 fps.
        let usable = min(duration - 0.12, 7.1)
        let times = (0..<frameCount).map {
            CMTime(seconds: 0.08 + (usable - 0.08) * Double($0) / Double(frameCount - 1), preferredTimescale: 600)
        }
        let indices = Dictionary(uniqueKeysWithValues: times.enumerated().map { ($0.element.value, $0.offset) })
        var images = [CGImage?](repeating: nil, count: frameCount)
        for await result in generator.images(for: times) {
            try Task.checkCancellation()
            if case .success(let requested, let image, _) = result,
               let index = indices[CMTimeConvertScale(requested, timescale: 600, method: .default).value] {
                images[index] = image
            }
        }
        // A damaged or missing asset must not take out an otherwise valid reel.
        let decoded = images.compactMap { $0 }
        guard decoded.count == frameCount else { return nil }
        return Self(frames: decoded)
    }

    func frame(at sceneFrame: Int) -> CGImage {
        frames[min(frames.count - 1, max(0, sceneFrame / Self.frameStride))]
    }
}
