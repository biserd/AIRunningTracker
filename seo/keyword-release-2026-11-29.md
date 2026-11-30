# RunAnalytics keyword-focused release

Input: the November 29 U.S. DataForSEO audit. This release retains the existing
comparison and calculator URLs. No ranking, traffic or sales lift is claimed.

## Changes and checks

- New canonical ASICS Novablast 5 vs 6 comparison. The catalogue-only D1 SQL
  validates both existing model identities before updating the older sourced
  specs and adding one row. The existing comparison API, model links and
  sitemap consume that row; the SQL does not delete shoe or comparison records.
- Nimbus opens with the keep-vs-upgrade answer, with no numerical claim about
  the old record. Glycerin separates the U.S. catalogue date from live stock
  and the GTS variant. Both retain their canonical URLs.
- The comparison chooser stays first. The shoe catalogue adds a same-scale
  stack and drop example backed by comparable Running Warehouse measurements.
- The calculator still takes one submission to deliver a free race estimate,
  with no extra decision or login. The optional next step opens the coach for a
  signed-in runner or uses the existing account flow. Existing campaign paths
  retain their own behavior. The fueling example preserves printable and
  copyable results and distinguishes in-race totals from pre-start gels.
- The coach landing delivers one readable sample without login or payment.
  The next user action is one link to a new chat or, for a guest, to the
  existing sign-in flow. The first actual response requires a submitted
  question and an available service; elapsed time was not measured. Account
  verification, existing free-message limits, prices and entitlements are
  unchanged. Direct Garmin data remains outside the AI coach.

## Release and measurement

Deploy the verified site build and run
[the additive catalogue SQL](../data/shoes/2026-11-29-novablast-5-vs-6.sql)
against the existing catalogue during the same release. Verify the new
matchup's 200 response, canonical, model links, hub link, and sitemap entry on
production. Review the catalogue, comparison and calculators at mobile and
desktop widths. Check a free result before optional coaching, and a complete
coach answer before interpreting conversion.

Compare a full 28-day post-release Search Console window with the prior 28
days, by URL and query. Keep comparisons and signups separate. Organic coach
and post-prediction entry events carry a fixed source only; successful replies
record a completion once per session, never the question or the reply.
Account continuation may mean an existing account, not signup. Use actual
account-created events and payment-provider-confirmed trials as their separate
sources of truth; do not infer either from a CTA click.

Public dataset: [RunAnalytics Running Shoe Model History on Hugging Face](https://huggingface.co/datasets/BigAppleDigital/runanalytics-running-shoe-model-history).
