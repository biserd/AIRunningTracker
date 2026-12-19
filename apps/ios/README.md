# AITracker iOS: first native client

SwiftUI app for the existing coach backend. No new APIs, database, provider secrets,
subscription or server permissions. Existing `apps/mobile` (Expo/classic UI) is
left untouched. The first simulator build and contract tests passed on GitHub's
macOS runner. Device validation remains required before public release.

## TestFlight cloud builds (no local Mac required)

Work is isolated on `codex/ios-testflight`. The `iOS simulator check` workflow runs
on app changes. The `iOS TestFlight upload` workflow runs only when an
`ios-testflight-*` tag is explicitly pushed. It tests first, signs using encrypted
repository secrets, then uploads an internal-only TestFlight build. It never
submits an App Store release or deploys either website. Build numbers use the
release workflow's increasing run number; use a new tag for a new upload.

Apple team: `DB5JRGGB6A`; bundle: `run.aitracker.coach`; App Store ID: `6813680941`.
Signing secrets: `IOS_DISTRIBUTION_P12`, `IOS_DISTRIBUTION_PASSWORD`,
`IOS_PROVISIONING_PROFILE`, and the three `APP_STORE_CONNECT_*` secrets.
Private keys and profiles must never be committed. The runner removes temporary
credentials even when a build fails. Provisioning expires September 18, 2027.

First signed upload: version `1.0`, build `2`, tag `ios-testflight-1.0-2`.
GitHub run `35403956674` passed tests, archive, export and Apple upload on
September 18, 2026 using Xcode 26.3. Apple processing and tester availability are
separate from successful upload. App Store Connect currently labels this app
`Run Analytics`; its bundle ID remains `run.aitracker.coach`.

## Run on a Mac

1. Install Xcode with iOS 17+ SDK support and XcodeGen (`brew install xcodegen`).
2. From `apps/ios`, run `swift scripts/prepare-icon.swift ../mobile/assets/icon.png Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png`,
   then `xcodegen generate` and open `AITracker.xcodeproj`.
3. Select your Apple development team under Signing & Capabilities. Confirm that
   `run.aitracker.coach` is available in your account, or change it in project.yml.
4. Choose an iPhone simulator and run the AITracker scheme. Test microphone and
   WhatsApp on an actual device before TestFlight distribution.
5. Run Product > Test. Archive/upload only after the device checklist below passes.

No Apple credentials or OpenAI/Twilio secrets belong in this app or repository.
The generated Xcode project is ignored; project.yml is the source of truth.

## Implemented

- Free native Year in Review under Progress: swipe or jump between eligible story
  chapters, with monthly distance and run counts, running rhythm, distance mix,
  recorded effort, and year-over-year comparison when available. Accessibility
  sizes use a linear story and readable monthly values. Tap Make a poster to pick
  optional city scenery and share a 2160 × 2700 Feed or 2160 × 3840 Stories PNG
  via the system share sheet. No subscription, GPS permission, or upload is
  required. Both formats use the optional owner-only story.posterStats summary
  for eligible Strava and RunAnalytics records, including measured efforts,
  elevation and monthly mileage. Charts require two months with distance.
  Manual edits override a single value and clearing it restores the original.
  Garmin, merged and unknown sources cannot populate these additional details.
  Older APIs fall back to the first-party fields. Steps, calories and routes
  stay private; the reel does not consume the new poster summary.
- Native Run, Coach, Plan, Progress and Settings tabs, Dynamic Type, orange primary actions.
- Plan has its own tab/sidebar destination. Progress and the Run connection card
  open native Garmin sleep/HRV/recovery readings from the existing read-only web
  recovery endpoint. Missing values, observation dates and incomplete baselines
  remain explicit. Sharing permissions are managed through the existing web flow.
- iOS 26 Liquid Glass navigation, voice controls, chat composer and sign-in
  surfaces. The tab bar stays visible; Coach has one voice entry point.
  iOS 17–25 retain the existing high-contrast material fallbacks.
- Phone recording uses the saved account distance preference from the run feed,
  cached per account for offline use. A first run waits for the profile to load;
  an ongoing run keeps its original units. Pause/Resume and Finish stay pinned
  above the tabs; sensor and audio controls live in Run settings.
- Coach shows a short briefing with Read summary and Daily check-in buttons.
- Email-link-only sign-in; no password field or password-login call in the client.
  Keychain session persistence and device-local logout are unchanged.
- Universal Links open email sign-in directly in the app; paste-link recovery is
  available under “Trouble signing in?”.
- Native real-account schedule, chat history, thinking state and message submission.
- Native plan and reminder reviews with explicit server confirmation. Existing
  entitlement and test-runner write restrictions remain authoritative.
- Reminder list and WhatsApp connection status.
- Native WebRTC voice runs inline in the Coach tab, with mute/end controls,
  connection state, transcript captions and a bounded call duration. It uses the
  existing voice SDP handshake and chat delegation API with the same runner context.
  End, background, audio interruption and headset removal shut off local audio.
  Pending startup is finalized before another call can begin; the server's existing
  durable alarm remains the final safety net when offline. No provider key reaches
  the device. Plan/reminder proposals still require on-screen confirmation.
- Native WhatsApp consent, pairing status and disconnect controls. Existing issuer
  APIs handle consent and PKCE exchange; tokens never go to redirect destinations.
  Only an explicit pairing button opens the WhatsApp app, with no browser fallback.
- Native email-code verification and one-time reminder creation, review and cancel.
  Email disconnect clearly warns that the existing backend also disconnects WhatsApp.
  No settings screen uses WKWebView.
- WebRTC is pinned to the community distribution `stasel/WebRTC` 153.0.0, whose
  Swift package checksums its binary. No camera or background-audio entitlement.

## API audit: reuse, not replacement

| Existing route on new.aitracker.run | iOS use |
| --- | --- |
| POST /api/account/email, /api/account/verify | Existing magic-link flow |
| POST /api/account/logout | Existing cookie logout, plus local Keychain removal |
| GET /api/state | Runner, entitlement and current week |
| GET /api/ai/status | Existing shared chat history |
| POST /api/ai/chat | Same coach, tools, context and guardrails |
| POST /api/ai/plan-confirm | Explicit reviewed plan write |
| GET /api/reminders, POST /api/reminders/confirm | Existing reminders/reviews |
| GET /api/whatsapp | Connection status |
| POST /api/ai/voice, /api/ai/voice/stop | Native audio SDP handshake and finalization |

The API accepts a secure host-only account cookie, not an additional mobile token
scheme. URLSession uses ephemeral storage; only the account cookie is persisted in
Keychain (WhenUnlockedThisDeviceOnly). API redirects are rejected. Web flows use
nonpersistent storage and a cookie scoped to new.aitracker.run. Existing Origin
checks remain enabled. The app supplies Origin on native POSTs, which does not
replace account authentication or server authorization.

## Known gaps before public release

- Cloud simulator compilation/tests pass; actual-device WebKit and microphone
  validation is still required.
- Actual-device WhatsApp pairing and email verification still require validation.
- Native voice requires device validation for Bluetooth/speaker routing, microphone
  permission, interruptions, offline teardown and actual audio quality.
- Email links use Universal Links on `new.aitracker.run/auth/magic-link`.
  The app queues cold-start links until session restoration finishes and validates
  the host, scheme, path and single token before verification. Paste-link recovery
  remains under “Trouble signing in?”. Real-device link routing must be checked
  after installing the updated TestFlight build and requesting a fresh email.
- Existing logout does not revoke a stolen server token. Mobile refresh/revocation
  requirements need a separate backend security review before public distribution.
- APNs device registration/delivery is not implemented. No push permission is
  requested and no notification claim is made. Existing email/WhatsApp still work.
- Current-week schedule only. Full plans remain accessible to the coach.
- Chat endpoint returns one JSON answer, not streaming text. The app shows a
  thinking indicator and does not simulate streaming.
- Account deletion, privacy disclosures/manifests, App Store subscription policy,
  screenshots and public-release preparation remain outstanding.

## Required device checks

Use a dedicated runner account. These calls use live data, so approve plan or
reminder changes only when intended.

1. Email-link login, cold restart, expired session, sign out, then a second account.
   No data from the previous runner may remain visible.
2. Single-use email-link verification; expired/reused/wrong-host link rejection.
3. Chat success, timeout, offline, entitlement denied, no automatic POST retries.
4. Plan/reminder preview does not write; confirm writes only the intended action.
5. Voice permission denied/granted, interruption, background, sheet dismissal.
   Check provider finalization and microphone indicator after leaving.
6. Native WhatsApp consent, app handoff and return; email verification; reminder
   create/cancel, expired pairing link, missing WhatsApp installation, disconnect.
7. Dynamic Type, VoiceOver, dark mode, keyboard and smaller iPhone layouts.

The association file is served as JSON without redirects at
`https://new.aitracker.run/.well-known/apple-app-site-association`.
Only this sign-in path is associated with `DB5JRGGB6A.run.aitracker.coach`.
The main domain is unchanged. Regenerate the Apple distribution profile whenever
Associated Domains changes and replace `IOS_PROVISIONING_PROFILE` before upload.
