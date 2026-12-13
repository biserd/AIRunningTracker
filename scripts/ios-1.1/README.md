# Run Analytics 1.1 (57)

App Store ID 6813680941 • iOS 17+ • iPhone and iPad • US English

- Source tag: `ios-testflight-runanalytics-1-1-57` (41d1e12). [Tests, archive, and upload](https://github.com/biserd/AIRunningTracker/actions/runs/49146200032). [Medium display captures](https://github.com/biserd/AIRunningTracker/actions/runs/49146665554).
- Use [App Store Connect](https://appstoreconnect.apple.com/apps/6813680941/distribution) for the listing. Apple’s build role can upload and check processing but returned 403 creating a new version. No credentials or demo passwords belong in this file.
- Source copy: [en-US.json](en-US.json). Retain the app name, current review accounts, store ratings, automatic release preference, existing subscription products, prices, and country availability. Check that the version, two reviewer flows and EULA are retained when editing.
- In Run, a connected free Strava account sees one analysis. Only the server-assigned run with matching IDs and explicit access can show the report. A second Strava run offers a return to the first analysis or optional Premium plans. Never generate splits where recorded laps are absent. No direct Garmin health data is used here.
- During an active voice conversation, Speaker toggles the audio route. Hardware QA: check the first unconnected iPhone call, switch to the earpiece and back, connect/disconnect earbuds, test an iPad without an earpiece, and check VoiceOver announces audio output and selected state.
- Apple's native review request follows saves on two distinct local days per account, never on initial launch. The request is limited to once per version and at least 120 days apart on that device. Verify eligibility in unit tests, not by assuming a system prompt will appear.
- Manual QA: physical device audio, real Strava import and delayed recap availability, VoiceOver, Reduce Motion, GPS in the background, and external share extensions. Simulator fixtures are not evidence of hardware behavior.

## Release verification

- December 13, 2026: Apple processed TestFlight build 1.1 (57) as VALID. [App Store Connect](https://appstoreconnect.apple.com/apps/6813680941/distribution/ios/version/inflight) confirmed “1 Item Submitted”, “1.1 Waiting for Review” and build 57 attached. This is the status at submission, not evidence of approval or public availability. Automatic release after approval and existing pricing were unchanged.
- Saved the English (U.S.) subtitle, keywords, promotional text, description, What's New and reviewer instructions. All 21 screenshot thumbnails processed before submission. Seven simulator captures each for iPhone 17 Pro (1206 × 2622), iPhone 17 Pro Max (1320 × 2868) and iPad Pro 13-inch M5 (2064 × 2752, reversed for landscape). Sample data only.
- Unsigned simulator checks: iPhone 17 Pro Max passed 93 unit and 25 UI tests with one iPad-only skip. iPad Pro 13-inch M5 passed 93 unit and 26 UI tests. iPhone 17 Pro passed 14 targeted UI tests. Zero failures. Includes dark appearance, accessibility text sizes and, on the full runs, reel export checks.
- The release branch no longer includes the one-off listing workflow or special screenshot job. The app source matches the signed tag. See the linked CI runs for the exact test and capture configurations.
