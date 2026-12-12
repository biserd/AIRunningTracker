import assert from "node:assert/strict";
import test from "node:test";
import { canGenerateRunCoachRecap, canNotifyRunCoachRecap, canViewRunAnalysis, isFreeAnalysisRun, savedPreviewRunId } from "./runAnalysisAccess";

const run = { id: 41, userId: 8, stravaId: "970", type: "Run" };
const runner = { id: 8, stravaConnected: true, subscriptionPlan: "free", subscriptionStatus: "active",
  premiumPreview: { activityId: 41, sourceData: { activityId: 41 } } };

test("the saved eligible Strava run is the only full analysis for a free owner", () => {
  assert.equal(isFreeAnalysisRun(runner, run), true);
  assert.equal(canViewRunAnalysis(runner, run), true);
  assert.equal(canGenerateRunCoachRecap(runner, run), true);
  for (const other of [{ ...run, id: 42 }, { ...run, userId: 9 }, { ...run, stravaId: null }, { ...run, type: "Ride" }]) {
    assert.equal(canViewRunAnalysis(runner, other), false);
    assert.equal(canGenerateRunCoachRecap(runner, other), false);
  }
  assert.equal(isFreeAnalysisRun({ ...runner, stravaConnected: false }, run), false);
  assert.equal(canViewRunAnalysis({ ...runner, premiumPreview: null }, run), false);
  assert.equal(canGenerateRunCoachRecap({ ...runner, coachEnabled: false }, run), false);
});

test("legacy preview IDs work, mismatched or malformed IDs fail closed", () => {
  assert.equal(savedPreviewRunId({ activityId: 41 }), 41);
  assert.equal(savedPreviewRunId({ sourceData: { activityId: 41 } }), 41);
  for (const preview of [null, {}, { activityId: "41" }, { activityId: -4 }, { activityId: 41, sourceData: { activityId: 42 } }]) {
    assert.equal(savedPreviewRunId(preview), null);
  }
});

test("paid and trial owners can still analyze other runs; an expired plan doesn't get unrestricted access", () => {
  const another = { ...run, id: 42 };
  for (const subscriptionStatus of ["active","trialing"]) {
    const paid = { ...runner, subscriptionPlan: "premium", subscriptionStatus };
    assert.equal(canViewRunAnalysis(paid, another), true);
    assert.equal(isFreeAnalysisRun(paid, run), false);
    assert.equal(canViewRunAnalysis(paid, { ...run, userId: 9 }), false);
    assert.equal(canGenerateRunCoachRecap(paid, another), true);
    assert.equal(canNotifyRunCoachRecap({ ...paid, coachNotifyRecap: true }, another), false);
    assert.equal(canNotifyRunCoachRecap({ ...paid, coachOnboardingCompleted: true, coachNotifyRecap: true }, another), true);
    assert.equal(canNotifyRunCoachRecap({ ...paid, coachOnboardingCompleted: true, coachNotifyRecap: false }, another), false);
    assert.equal(canGenerateRunCoachRecap({ ...paid, coachEnabled: false }, another), false);
    assert.equal(canGenerateRunCoachRecap({ ...paid, stravaConnected: false }, another), false);
    assert.equal(canGenerateRunCoachRecap({ ...paid, subscriptionStatus: "canceled" }, another), false);
    for (const bad of [{ ...another, stravaId: null }, { ...another, type: "Ride" }, { ...another, userId: 9 }])
      assert.equal(canGenerateRunCoachRecap(paid, bad), false);
    assert.equal(canGenerateRunCoachRecap({ ...paid, coachOnboardingCompleted: true }, another), true);
  }
  assert.equal(canViewRunAnalysis({ ...runner, subscriptionPlan: "premium", subscriptionStatus: "canceled" }, another), false);
});
