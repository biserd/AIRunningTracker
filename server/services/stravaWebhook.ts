import { storage, RUNNING_ACTIVITY_TYPES } from "../storage";
import { prepareRecap, deliverRecap } from "./postRunDelivery";
import { stravaService } from "./strava";

import crypto from "crypto";
import { getUnsubscribeTokenSecret } from "../config/security";


interface StravaWebhookEvent {
  object_type: "activity" | "athlete";
  object_id: number;
  aspect_type: "create" | "update" | "delete";
  owner_id: number;
  subscription_id: number;
  event_time: number;
  updates?: Record<string, any>;
}



const VERIFY_TOKEN = process.env.STRAVA_VERIFY_TOKEN || "runanalytics_webhook_verify_2024";
// Unsubscribe links have their own key so rotating web sessions does not
// invalidate email preferences, and a leaked unsubscribe key cannot mint JWTs.
const UNSUBSCRIBE_SECRET = getUnsubscribeTokenSecret();



export class StravaWebhookService {
  generateUnsubscribeToken(userId: number): string {
    const payload = `unsub:${userId}`;
    const signature = crypto.createHmac("sha256", UNSUBSCRIBE_SECRET).update(payload).digest("hex").slice(0, 16);
    return Buffer.from(`${userId}:${signature}`).toString("base64url");
  }

  verifyUnsubscribeToken(token: string): number | null {
    try {
      const decoded = Buffer.from(token, "base64url").toString();
      const [userIdStr, signature] = decoded.split(":");
      const userId = parseInt(userIdStr);
      if (isNaN(userId)) return null;
      const expected = crypto.createHmac("sha256", UNSUBSCRIBE_SECRET).update(`unsub:${userId}`).digest("hex").slice(0, 16);
      if (signature !== expected) return null;
      return userId;
    } catch {
      return null;
    }
  }

  generateWeeklyUnsubscribeToken(userId: number): string {
    const payload = `unsub-weekly:${userId}`;
    const signature = crypto.createHmac("sha256", UNSUBSCRIBE_SECRET).update(payload).digest("hex").slice(0, 16);
    return Buffer.from(`${userId}:${signature}`).toString("base64url");
  }

  verifyWeeklyUnsubscribeToken(token: string): number | null {
    try {
      const decoded = Buffer.from(token, "base64url").toString();
      const [userIdStr, signature] = decoded.split(":");
      const userId = parseInt(userIdStr);
      if (isNaN(userId)) return null;
      const expected = crypto.createHmac("sha256", UNSUBSCRIBE_SECRET).update(`unsub-weekly:${userId}`).digest("hex").slice(0, 16);
      if (signature !== expected) return null;
      return userId;
    } catch {
      return null;
    }
  }

  async verifySubscription(hubMode: string, hubChallenge: string, hubVerifyToken: string): Promise<{ valid: boolean; challenge?: string }> {
    if (hubMode === "subscribe" && hubVerifyToken === VERIFY_TOKEN) {
      console.log("[Strava Webhook] Subscription verified");
      return { valid: true, challenge: hubChallenge };
    }
    console.log("[Strava Webhook] Verification failed - token mismatch");
    return { valid: false };
  }

  async handleEvent(event: StravaWebhookEvent): Promise<string> {
    console.log(`[Strava Webhook] Received event: ${event.aspect_type} ${event.object_type} ${event.object_id} for athlete ${event.owner_id}`);

    if (event.object_type === "activity" && event.aspect_type === "create") {
      return await this.handleNewActivity(event);
    }

    return `skipped:${event.aspect_type}_${event.object_type}`;
  }

  private async handleNewActivity(event: StravaWebhookEvent): Promise<string> {
    try {
      const stravaAthleteId = String(event.owner_id);
      const user = await storage.getUserByStravaId(stravaAthleteId);
      
      if (!user) {
        console.log(`[Strava Webhook] No user found for Strava athlete ${stravaAthleteId}`);
        return "skipped:no_user_found";
      }

      if (!user.stravaConnected) {
        console.log(`[Strava Webhook] User ${user.id} is not connected to Strava`);
        return "skipped:strava_not_connected";
      }

      // Free webhook runs appear in the feed. The lock protects advanced details.
      // Enforce the 30-day free-account pause before making any Strava API
      // call or doing any activity processing. Paid and trial users are
      // explicitly exempt inside the dormancy policy.
      const { enforceAccountDormancy } = await import("./accountDormancy");
      const dormancy = await enforceAccountDormancy(user.id);
      if (dormancy.paused) {
        console.log(`[Strava Webhook] User ${user.id} is an inactive free account; activity ${event.object_id} acknowledged without processing`);
        return dormancy.newlyPaused
          ? "skipped:free_account_became_dormant"
          : "skipped:dormant_free_account";
      }

      const { isPaidPlan } = await import("../rateLimits");
      const userIsPaid = isPaidPlan(user.subscriptionPlan ?? null, user.subscriptionStatus ?? null);

      // Notification preferences should suppress only the email, not activity
      // ingestion or Premium Preview creation.
      let emailSkipReason: "notifications_disabled" | "weekly_throttle" | null = null;
      if (!user.notifyPostRun) {
        console.log(`[Strava Webhook] User ${user.id} has post-run notifications disabled; storing activity without email`);
        emailSkipReason = "notifications_disabled";
      }

      const frequency = user.postRunEmailFrequency ?? "every_run";
      if (frequency === "weekly" && user.lastPostRunEmailAt) {
        const daysSinceLastEmail = (Date.now() - new Date(user.lastPostRunEmailAt).getTime()) / (1000 * 60 * 60 * 24);
        if (daysSinceLastEmail < 7) {
          console.log(`[Strava Webhook] User ${user.id} set to weekly emails, last sent ${daysSinceLastEmail.toFixed(1)} days ago: storing without email`);
          emailSkipReason = "weekly_throttle";
        }
      }

      if (!user.stravaAccessToken) {
        console.log(`[Strava Webhook] User ${user.id} missing Strava access token`);
        return "skipped:no_access_token";
      }

      let accessToken = user.stravaAccessToken;

      let activity = null;
      try {
        activity = await stravaService.getActivityById(accessToken, event.object_id);
      } catch (fetchError: any) {
        if (fetchError.message?.includes('Unauthorized') && user.stravaRefreshToken) {
          console.log(`[Strava Webhook] Token expired for user ${user.id}, refreshing...`);
          try {
            const tokenData = await stravaService.refreshAccessToken(user.stravaRefreshToken);
            accessToken = tokenData.access_token;
            await storage.updateUser(user.id, {
              stravaAccessToken: tokenData.access_token,
              stravaRefreshToken: tokenData.refresh_token,
            });
            console.log(`[Strava Webhook] Token refreshed for user ${user.id}`);
            activity = await stravaService.getActivityById(accessToken, event.object_id);
          } catch (refreshError) {
            console.error(`[Strava Webhook] Token refresh failed for user ${user.id}:`, refreshError);
            return `error:token_refresh_failed:${String(refreshError)}`;
          }
        } else {
          return `error:activity_fetch:${String(fetchError)}`;
        }
      }

      if (!activity) {
        console.log(`[Strava Webhook] Failed to fetch activity ${event.object_id}`);
        return "skipped:activity_fetch_failed";
      }

      if (!RUNNING_ACTIVITY_TYPES.includes(activity.type)) {
        console.log(`[Strava Webhook] Activity ${event.object_id} is not a run (${activity.type})`);
        return `skipped:not_a_run(${activity.type})`;
      }

      // Tiny activities (warmups, accidental starts, treadmill blips) get stored
      // for history but never trigger an email: so there's no point spending a
      // Strava streams call or AI analysis on a run that won't be emailed.
      const minDistanceMeters = (user.unitPreference ?? "miles") === "km" ? 1000 : 1609.34;
      const meetsDistanceThreshold = (activity.distance ?? 0) >= minDistanceMeters;
      const willEmail = meetsDistanceThreshold && emailSkipReason === null;

      // Best-effort: pull the detailed streams (GPS/HR/cadence) so the recap
      // can talk about pacing, fade, and aerobic decoupling instead of just
      // restating the summary stats. A streams failure must never block the email.
      let streams: any = null;
      if (willEmail) {
        try {
          streams = await stravaService.getActivityStreams(accessToken, event.object_id);
        } catch (streamErr) {
          console.warn(`[Strava Webhook] Could not fetch streams for ${event.object_id}:`, streamErr);
        }
      }

      // Store the activity in the DB so training context queries have accurate history.
      // Duplicate-safe: the regular sync job may also store this later; we skip if it exists.
      const stravaId = String(event.object_id);
      const existing = await storage.getActivityByStravaIdAndUser(stravaId, user.id);
      let activityDbId: number | null = existing?.id ?? null;
      if (!existing) {
        try {
          const created = await storage.createActivity({
            userId: user.id,
            stravaId,
            name: activity.name,
            distance: activity.distance,
            movingTime: activity.moving_time,
            totalElevationGain: activity.total_elevation_gain || 0,
            averageSpeed: activity.average_speed,
            maxSpeed: activity.max_speed,
            averageHeartrate: activity.average_heartrate || null,
            maxHeartrate: activity.max_heartrate || null,
            startDate: new Date(activity.start_date),
            type: activity.sport_type || activity.type,
            calories: activity.calories || null,
            averageCadence: activity.average_cadence ? activity.average_cadence * 2 : null,
            maxCadence: activity.max_cadence ? activity.max_cadence * 2 : null,
            averageWatts: activity.average_watts || null,
            maxWatts: activity.max_watts || null,
            sufferScore: activity.suffer_score || null,
            commentsCount: activity.comment_count || 0,
            kudosCount: activity.kudos_count || 0,
            achievementCount: activity.achievement_count || 0,
            startLatitude: activity.start_latlng?.[0] || null,
            startLongitude: activity.start_latlng?.[1] || null,
            endLatitude: activity.end_latlng?.[0] || null,
            endLongitude: activity.end_latlng?.[1] || null,
            polyline: activity.map?.summary_polyline || null,
            detailedPolyline: null,
            streamsData: streams ? JSON.stringify(streams) : null,
            lapsData: null,
            averageTemp: activity.average_temp || null,
            hasHeartrate: activity.has_heartrate || false,
            deviceWatts: activity.device_watts || false,
            elapsedTime: activity.elapsed_time || null,
            workoutType: activity.workout_type ?? null,
            prCount: activity.pr_count || 0,
            hydrationStatus: "pending",
            lockedForFree: !userIsPaid,
          });
          activityDbId = created?.id ?? null;
          console.log(`[Strava Webhook] Stored activity ${stravaId} for user ${user.id}`);
        } catch (storeErr) {
          console.error(`[Strava Webhook] Failed to store activity ${stravaId}:`, storeErr);
          // Non-fatal: email can still go out with whatever context the DB has
        }
      } else {
        console.log(`[Strava Webhook] Activity ${stravaId} already in DB for user ${user.id}, skipping insert`);
      }

      // Summary fields make the run visible immediately. Fetch missing laps
      // and prepare the saved coach recap in the durable queue, including for
      // a run that a concurrent manual sync inserted first.
      if (activityDbId) {
        try {
          const saved = await storage.getActivityByIdForUser(activityDbId, user.id);
          if (saved) {
            const { queueRunEnrichment } = await import("./runEnrichment");
            await queueRunEnrichment(user, saved);
          }
        } catch (enrichmentError) {
          // Email delivery and the Strava acknowledgement must not be lost if
          // enrichment cannot be queued. Opening the run can repair it later.
          console.error(`[Strava Webhook] Could not queue run enrichment for ${stravaId}:`, enrichmentError);
        }
      }

      // Webhook ingestion is a complete sync path of its own. Reconcile the
      // active plan immediately so the runner sees completion and the correct
      // calendar week before email or Telegram coaching is generated.
      if (activityDbId) {
        try {
          const { autoLinkActivitiesForUser } = await import("./activityLinker");
          const reconciled = await autoLinkActivitiesForUser(user.id);
          const linkedCount = Array.from(reconciled.values()).reduce((sum, links) => sum + links.length, 0);
          console.log(`[TrainingPlan] Webhook reconciled ${linkedCount} activities for user ${user.id}`);
        } catch (reconciliationError) {
          console.error(`[TrainingPlan] Webhook reconciliation failed for user ${user.id}:`, reconciliationError);
        }
      }

      // The first eligible run may arrive only through a webhook. Preview
      // creation is best-effort and exactly-once, so webhook retries and a
      // concurrent manual sync cannot create duplicates.
      if (!userIsPaid && activityDbId) {
        try {
          const { createPremiumPreviewForUser } = await import("./premiumPreview");
          const previewResult = await createPremiumPreviewForUser(user.id);
          console.log(
            `[PremiumPreview] Webhook preview for user ${user.id}: ` +
            (previewResult.created ? `created from activity ${previewResult.payload.activityId}` : `skipped (${previewResult.reason})`),
          );
        } catch (previewErr) {
          console.error(`[PremiumPreview] Webhook preview failed for user ${user.id}:`, previewErr);
        }
      }

      // Optional Hermes/agent handoff. Keep the existing eligibility gate:
      // paid, coach-enabled, onboarded runners only.
      if (userIsPaid && user.coachEnabled !== false && user.coachOnboardingCompleted && activityDbId) {
        const { emitBoundCoachActivityEvent, isMultiRunnerCoachEnabled } = await import("./coachChannelBindings");
        if (isMultiRunnerCoachEnabled()) {
          // The binding lookup derives the exact tenant server-side and sends
          // only an opaque binding ID to Hermes.
          void emitBoundCoachActivityEvent(user.id, activityDbId);
        } else {
          const { emitSignedCoachEvent } = await import("./proactiveCoach");
          void emitSignedCoachEvent({ activityId: activityDbId, userId: user.id });
        }
      }

      const {applicationSqlDatabase: recapDB}=await import('../d1/runtimeDatabase');
      const recap=activityDbId && meetsDistanceThreshold
        ? await prepareRecap(recapDB,user.id,activityDbId,!userIsPaid) : null;
      // Respect the runner's channel before sending.
      if(activityDbId){
        const {permitCoachNotification}=await import('./coachNotifications');
        if(!await permitCoachNotification(user.id,'run:'+activityDbId,'email',undefined,willEmail))return 'stored_no_email:preferred_coach_channel';
      }
      if (!meetsDistanceThreshold) {
        console.log(`[Strava Webhook] Activity ${event.object_id} too short (${activity.distance}m < ${minDistanceMeters}m): stored but skipping email`);
        return `stored_no_email:below_min_distance(${Math.round(activity.distance ?? 0)}m)`;
      }
      if (emailSkipReason) {
        return `stored_no_email:${emailSkipReason}`;
      }

      console.log(`[Strava Webhook] Processing run activity ${event.object_id} for user ${user.id}`);
      if(!recap) return "stored_no_email:no_new_recap";
      if(!await deliverRecap(recapDB,recap,this.generateUnsubscribeToken(user.id))) return "stored_no_email:delivery_not_accepted";
      await storage.updateUser(user.id, { lastPostRunEmailAt: new Date() });
      return "email_sent";
    } catch (error) {
      console.error("[Strava Webhook] Error processing new activity:", error);
      return `error:${String(error)}`;
    }
  }


}

export const stravaWebhookService = new StravaWebhookService();
