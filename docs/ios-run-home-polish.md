# iPhone and iPad run-home polish

Baseline: TestFlight 1.3 (70), source ba7edcd; user supplied iPhone screenshots of the save sheet and plain loading spinner. The existing Run toolbar hid Discard in an overflow menu, and the list already supported native pull-to-refresh.

| Task | Before | After |
| --- | --- | --- |
| Abandon an unfinished recording | Overflow → Discard run → confirm (3 taps) | Discard beside Pause/Resume → confirm (2 taps). Cancel must preserve the run and its pause state. |
| Start/open | Wait for existing restore task | Same restore task; branded track motion only while loading, static progress artwork under Reduce Motion. No new wait or screen. |
| Update running data | Discover the hidden gesture (1 pull) | Visible pull hint (1 pull or 1 button tap); displays last successful feed timestamp when available. Existing offline, retry, and session ownership handling remain unchanged. |

Use semantic colors, standard destructive confirmation, accessible labels, readable width and large-type controls. All new strings are localized in 12 bundled languages. No change to billing, session links, activity data, GPS behavior or provider sync permissions. The loading view doesn't modify the static OS launch screen.

Acceptance checks: existing StandaloneTests, new launch/refresh/discard tests, RunHistoryUITests (including the simulated narrow iPad history layout), and LocalizationTests. Capture normal and dark accessibility-sized screens; verify the no-motion rendering with an offline test fixture. Confirm a canceled discard keeps the recording active; confirmed discard removes the local draft. Verify a pull and a button tap both enter the existing refresh path. No live provider calls from fixtures. First-value timing, actual multitasking and interactive VoiceOver have not been measured by these fixtures; no conversion improvement is claimed.

Initial compact iPhone result (375×667 pt): all 11 StandaloneTests and both LocalizationTests passed; the AX5 Run History test reached history and run detail but failed its initial assertion that the Start Run button was already materialized below the fold. At accessibility sizes, the recap now shows its title with the descriptive text retained as an accessibility hint; Start Run comes before its supporting text. The regression test requires Start Run to be hittable and enabled within three scrolls, then exercises the same run-history navigation. Regular-size controls and copy are unchanged. The other three simulator jobs were cancelled before a Mac runner was assigned and must be rechecked.

Standard iPhone (402×874 pt) in run 126: the revised AX5 flow passed, with Start Run visible below the condensed recap. The tap-refresh test passed; the fixed-distance simulated pull didn't trigger on this taller screen. The test now performs a proportional, slow drag on the actual collection view and asserts a refresh completion without falling back to tapping.
