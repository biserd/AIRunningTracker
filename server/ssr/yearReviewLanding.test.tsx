import assert from "node:assert/strict";
import test from "node:test";
import { renderYearReviewLanding } from "./yearReviewLanding";
import { isPrivateCrawlerPath } from "./crawlerPolicy";
import { yearInReviewLandingPath, yearInReviewPagePath, yearInReviewPath } from "../../shared/yearInReview";
import { sanitizeReturnTo } from "../../shared/upgradeIntent";
import { publicSiteNavigation } from "../../shared/publicSiteNavigation";

test("public landing is separate from private pages and points sign-in back to the recap", () => {
  const html = renderYearReviewLanding();
  assert.equal(isPrivateCrawlerPath(yearInReviewLandingPath), false);
  assert.equal(isPrivateCrawlerPath(yearInReviewPagePath), true);
  assert.equal(isPrivateCrawlerPath(yearInReviewPath), true);
  assert.equal(sanitizeReturnTo(yearInReviewPagePath), yearInReviewPagePath);
  assert.match(html, /name="robots" content="index, follow"/);
  assert.match(html, /canonical" href="https:\/\/aitracker\.run\/running-year-in-review"/);
  assert.match(html, /href="\/auth\?redirect=%2Fyear-in-review"/);
  assert.match(html, /href="#example"/);
  assert.match(html, /SAMPLE DATA/);
  assert.match(html, /src="\/year-review-sample-feed-v5\.png" width="2160" height="2700"/);
  assert.match(html, /4:5 Feed or 9:16 Stories/);
  assert.match(html, /href="\/running-year-in-review-v2\.css"/);
  assert.match(html, /<details class="ra-mobile">/);
  for (const link of publicSiteNavigation) assert.ok(html.includes(`href="${link.href}"`));
  assert.match(html, /No card or trial needed/);
  assert.doesNotMatch(html, /api\/runs\/year-in-review|auth_token|<script/);
});

test("staging uses the same content, stays noindex, and targets a real sign-in page", () => {
  const html = renderYearReviewLanding({ preview: true });
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.match(html, /href="https:\/\/aitracker\.run\/auth\?redirect=%2Fyear-in-review"/);
});
