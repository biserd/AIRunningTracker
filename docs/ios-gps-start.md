# GPS-ready recording start

## Baseline and interaction

Previously the New Run button created a durable draft, started its elapsed-time timer and began the Live Activity before Core Location supplied a usable fix. Waiting for GPS was included in elapsed time. The new flow uses the same one-tap Start Run action with a cancellable preparation sheet: location permission if needed, wait for a fresh full-accuracy fix, a three-second countdown, then recording. No intermediate tap is necessary; loss of a usable fix restarts the countdown. A runner can cancel during acquisition or countdown, or retry when acquisition times out after 60 seconds. Leaving the Run screen or putting the app into the background before GO cancels preparation. Returning from a normal pause retains the original immediate resume behavior.

## Recording and privacy contract

- Require a location observation taken since the start request, age of at most five seconds, valid coordinates, and horizontal accuracy between 0 and 30 meters (the existing recording filter's accuracy threshold). Future/cached and out-of-order observations do not extend the countdown.
- Countdown uses monotonic uptime. A fresh but weak observation invalidates the previous fix; stale evidence also resets the countdown. Timeout does not force recording start.
- Use an in-memory gate, with no stored route, timer, draft, heart-rate samples, or Live Activity before GO. A new recording uses the actual start time. Its first recorded point must be a real post-start sample, not a synthetic or pre-start coordinate. Restore the normal distance filter on the first recorded point.
- Retain existing location permission errors, precise-location requirement, account isolation, file protection, sync behavior, run recovery, and background tracking after GO. No pricing or backend changes.

## Acceptance

- Unit tests exercise stale/cached/invalid/weak/out-of-order locations, monotonic countdown timing, interrupted and regained GPS, timeout, and recording's zero starting statistics.
- Offline UI tests inject only test-only location quality samples: wait on bad accuracy, cancel with no recording, start again, view countdown, and verify the started run has no pre-start distance. Check dark appearance and largest accessibility size, with cancellation reachable. Existing recording and persistence tests run alongside them.
- The entire flow can operate without a network after the existing profile is available. Real-world acquisition timing, precise-location permission settings, actual VoiceOver, and physical-device GPS are not proven by simulator fixtures and require physical testing.
