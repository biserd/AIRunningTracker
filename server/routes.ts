import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import * as fs from "fs";
import * as path from "path";
import crypto from "crypto";
import { storage, RUNNING_ACTIVITY_TYPES } from "./storage";
import { canRecommendShoe } from "@shared/shoeEvidence";
import { stravaService } from "./services/strava";
import { registerWebStravaConnect, webStravaClientId } from "./services/webStravaConnect";
import { registerWebWhatsApp } from "./services/webWhatsApp";
import { registerGarminRoutes, maintainGarminConnection } from './garmin/routes';
import { GarminStore } from './garmin/store';
import {registerRunningFeed} from './garmin/runningFeed';
import {registerGarminOnboarding} from './garmin/onboarding';
import {VerifiedAccountEmail} from './services/verifiedAccountEmail';
import {registerPhoneRuns} from './services/phoneRuns';
import { GarminClient, garminConfig } from './garmin/client';
import { signupRemindersEnabled } from "../shared/signupReminders";
import { getJwtSecret } from "./config/security";
import { stravaClient } from "./services/stravaClient";
import { createYearReviewRecorded5k } from "./services/yearReviewRecorded5k";
import { jobQueue, createListActivitiesJob, createHydrateActivityJob, metrics } from "./services/queue";
import { aiService } from "./services/ai";
import { mlService } from "./services/ml";
import { performanceService } from "./services/performance";
import { coachExperience } from "./services/coachExperience";
import { authService, AuthError } from "./services/auth";
import { emailService } from "./services/email";
import { runnerScoreService } from "./services/runnerScore";
import goalsService from "./services/goals";
import { ChatService } from "./services/chat";
import { freeCoachMessagesRemaining, refundFreeCoachMessage, reserveFreeCoachMessage } from "./services/coachChatAllowance";
import { FREE_COACH_CHAT_LIMIT_REACHED, FREE_COACH_CHAT_MESSAGES, type CoachChatAllowance } from "@shared/coachChatAllowance";
import { fitnessService } from "./services/fitness";
import { actualMetrics, autoLinkActivitiesForPlan, reconcileTrainingPlanProgress } from "./services/activityLinker";
import { calculateYearlyStats, reverseGeocode } from "./services/yearEndRecap";
import { effortScoreService } from "./services/effortScore";
import { coachVerdictService } from "./services/coachVerdict";
import { getRecoveryState } from "./services/recoveryService";
import { dataQualityService } from "./services/dataQuality";
import { efficiencyService } from "./services/efficiency";
import { dripCampaignService, LIFECYCLE_CAMPAIGNS } from "./services/dripCampaign";
import { dripCampaignWorker } from "./services/dripCampaignWorker";
import { createMarketingToken, verifyMarketingToken, isRecentCampaignClick, legacySignupValuePath } from "./services/campaignSecurity";
import { sendWeeklySummaries, weeklySummaryWorker } from "./services/weeklySummaryWorker";
import { accountDormancyWorker, reactivateDormantAccount } from "./services/accountDormancy";
import { stravaWebhookService } from "./services/stravaWebhook";
import { canViewRunAnalysis, isFreeAnalysisRun, savedPreviewRunId } from "./services/runAnalysisAccess";
import { nextRunSummary } from "./services/nextRunSummary";
import { proactiveCoachWorker, ensureProactiveCoachSchema, isValidTimezone } from "./services/proactiveCoach";
import { notificationDeliveryWorker } from "./services/notificationProcessor";
import { insertUserSchema, loginSchema, registerSchema, insertFeedbackSchema, insertGoalSchema, emailWaitlist, users, funnelEvents, stravaWebhookLogs, type Activity, type RunningShoe } from "@shared/schema";
import { shoeData } from "./shoe-data";
import { validateAllShoes, getPipelineStats, findDuplicates, getShoeDataWithMetadata, getShoesWithMetadataFromStorage, getEnrichedShoeData, enrichShoeWithAIData } from "./shoe-pipeline";
import { z } from "zod";
import { getUncachableStripeClient, getStripePublishableKey } from "./stripeClient";
import { BillingCatalog } from './services/billingCatalog';
import { checkoutDiscountOptions, configuredWebIntroCoupon, introOfferDeadline, matchesWebIntroCoupon, webIntroOfferForPrice } from './services/webIntroOffer';
import { iosWebOfferFromQuotes, type IosWebOffer } from '@shared/iosAppContent';
import { completedGuestCheckout, emailGuestCheckoutClaim } from './services/guestCheckout';
import { resolvePlan } from "./webhookHandlers";
import { db } from "./db";
import { sql, eq, isNull, and, desc, gt } from "drizzle-orm";
import { checkInsightRateLimit, incrementInsightCount, getUserUsageStats, getActivityHistoryLimit, getFreeActivityLimit, RATE_LIMITS, canSyncFromStrava, getInitialSyncCap, isPaidPlan } from "./rateLimits";
import { renderBlogPost, renderShoePage, renderComparisonPage, renderHomepage, renderToolPage, getAllToolSlugs, renderFaqPage, renderBlogIndex, renderPricingPage, renderFeaturesPage, renderAboutPage, renderEbookLandingPage, renderDevelopersPage, renderDevelopersApiPage, renderToolsHubPage, renderProactiveRunningCoachPage, renderMcpLandingPage, renderMcpDocsPage } from "./ssr/renderer";
import {renderIosAppPage} from './ssr/iosApp';
import { renderYearReviewLanding } from "./ssr/yearReviewLanding";
import { yearInReviewLandingPath } from "@shared/yearInReview";
import { yearInReviewAnnouncement } from './ssr/yearInReviewAnnouncement';
import { getAllBlogPosts } from "./ssr/blogContent";
import { buildRobotsTxt, isCrawler, isPrivateCrawlerPath } from "./ssr/crawlerPolicy";
import { registerShoePages } from './ssr/shoePages';
import { publicShoe } from '../shared/shoeEditorial';
import { shoePayload, comparisonPayload, comparisonList, comparisonDirectory, publicComparison } from './shoeCatalogPresentation';
import { comparisonHubCopy } from '../shared/searchPageCopy';
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";
import { ownsScheduledJobs, mayInitializeSchema, isMigrationStaging, isCloudflareRuntime } from './config/runtime';
import { startRuntimeScheduler } from './runtimeServices';
import { runAsD1SchedulerLeader } from './d1/schedulerLeadership';
import type { SqlDatabase } from './d1/activities';
import { parseStravaEvent, stravaEventJobId } from './services/queue/stravaEvent';
import {
  type Capability,
  canAccessCapability,
  getCapabilityMatrix,
  hasPremiumAccess,
} from "@shared/entitlements";
import { normalizeCadenceToSpm } from "@shared/cadenceNormalization";
import { buildUpgradeUrl, isBenefitKey, sanitizeReturnTo } from "@shared/upgradeIntent";
import { recordFunnelEvent } from "./services/funnelAnalytics";
import { resolveSignupEmailReference, signupEmailFromCookie, signupEmailStripeMetadata } from "./services/signupEmailMetrics";
import { signupEmailCookie, signupEmailResultMatches, signupEmailStep, SIGNUP_EMAIL_TTL_SECONDS } from "./services/signupEmailReference";
import { signupEmailFunnelQuery } from "./services/signupEmailFunnelQuery";
import { registerStarterJourneyRoutes } from "./services/starterJourneyRoutes";
import { daySevenPlanGoal, LATEST_RACE_ESTIMATE, raceEstimateSchema } from "@shared/daySevenRace";
import { readRaceEstimate, saveRaceEstimate } from "./services/raceEstimateStore";
import { validToolOfferSource } from "@shared/funnelEvents";
import { isClientFunnelEvent, buildFunnelDedupeKey, billingPeriodFromInterval } from "@shared/funnelEvents";
import { getDashboardCalendarPeriods, getLastMonthComparisonEnd, partitionDashboardActivities } from "./services/dashboardPeriods";
import { formatRunDistance, formatRunDuration, formatRunPace, runUnitLabels } from "@shared/runFormatting";
import { summarizeTrainingSplit } from "@shared/trainingSplit";
import { canonicalizeShoeCatalog, canonicalizeComparisons, normalizedShoeModelKey } from "@shared/shoeCanonicalization";
import { saveLanding } from "./seo/conversions";
import { registerSearchJobs } from "./seo/scheduler";
import { catalog as seoCatalog, slugPath as publishedGuidePath } from "./seo/catalog";
import { collections } from "@shared/shoeCollections";
import { recipes } from "@shared/seoTools";
import { publicAcquisitionPaths } from "@shared/acquisition";
import { sitemapDate } from "./ssr/sitemapDates";
import { languages, localizedURL, publicPaths } from "../shared/webLocale";
import { registerPublicMarkdown } from './ssr/publicMarkdown';
import { registerMcpRoutes } from "./mcp/router";
import { toClientUser } from "./services/clientUser";
import {
  CoachChannelError,
  completeTelegramBinding,
  createTelegramLink,
  disconnectTelegram,
  getCoachChannelStatus,
} from "./services/coachChannelBindings";

// Authentication middleware
const authenticateJWT = async (req: any, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: "Access token required" });
  }

  try {
    const user = await authService.verifyToken(token);
    if (!user) {
      return res.status(401).json({ message: "Invalid token" });
    }
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

async function requireCapability(
  req: any,
  res: Response,
  capability: Capability,
) {
  const user = await storage.getUser(req.user.id);
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return null;
  }

  if (!canAccessCapability(user, capability)) {
    res.status(403).json({
      code: "PREMIUM_REQUIRED",
      capability,
      message: "Premium access required.",
    });
    return null;
  }

  return user;
}

async function requireRunAnalysis(req: any, res: Response, activity: Pick<Activity, "id" | "userId" | "stravaId" | "type">) {
  if (activity.userId !== req.user.id) {
    res.status(404).json({ message: "Activity not found" });
    return null;
  }
  const user = await storage.getUser(req.user.id);
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return null;
  }
  if (!canViewRunAnalysis(user, activity)) {
    res.status(403).json({ code: "PREMIUM_REQUIRED", capability: "activity_deep_dive", message: "Premium is required to analyze another run." });
    return null;
  }
  return user;
}

// Admin middleware
const authenticateAdmin = async (req: any, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: "Access token required" });
  }

  try {
    const user = await authService.verifyToken(token);
    if (!user) {
      return res.status(401).json({ message: "Invalid token" });
    }
    
    // Check if user is admin
    const fullUser = await storage.getUser(user.id);
    if (!fullUser?.isAdmin) {
      return res.status(403).json({ message: "Admin access required" });
    }
    
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

// Simple in-memory cache for expensive endpoints (60 second TTL)
// NOTE: This cache is reset on server restart/deployment. For production with multiple
// instances, consider using Redis or similar shared cache layer for consistency.
// Single-process deployments (like Replit) work fine with in-memory cache.
interface CacheEntry {
  data: any;
  timestamp: number;
}

const responseCache = new Map<string, CacheEntry>();
const CACHE_TTL = 60 * 1000; // 60 seconds (default)
const CACHE_TTL_LONG = 5 * 60 * 1000; // 5 minutes (for expensive/stable endpoints like platform-stats)
const ENABLE_CACHE_LOGGING = process.env.NODE_ENV !== 'production'; // Disable verbose logging in production

function getCachedResponse(key: string, ttl: number = CACHE_TTL): any | null {
  const entry = responseCache.get(key);
  if (!entry) {
    if (ENABLE_CACHE_LOGGING) {
      console.log(`[CACHE] Key "${key}" not found in cache. Cache size: ${responseCache.size}`);
    }
    return null;
  }
  
  const now = Date.now();
  const age = now - entry.timestamp;
  if (age > ttl) {
    if (ENABLE_CACHE_LOGGING) {
      console.log(`[CACHE] Key "${key}" expired (age: ${age}ms, TTL: ${ttl}ms)`);
    }
    responseCache.delete(key);
    return null;
  }
  
  if (ENABLE_CACHE_LOGGING) {
    console.log(`[CACHE] Key "${key}" found in cache (age: ${age}ms)`);
  }
  return entry.data;
}

function setCachedResponse(key: string, data: any): void {
  if (ENABLE_CACHE_LOGGING) {
    console.log(`[CACHE] Setting cache for key "${key}". Cache size before: ${responseCache.size}`);
  }
  responseCache.set(key, {
    data,
    timestamp: Date.now()
  });
  if (ENABLE_CACHE_LOGGING) {
    console.log(`[CACHE] Cache set. Cache size after: ${responseCache.size}`);
  }
}

export function deleteCachedResponse(key: string): void {
  const deleted = responseCache.delete(key);
  if (ENABLE_CACHE_LOGGING) {
    console.log(`[CACHE] ${deleted ? 'Deleted' : 'Attempted to delete'} cache key "${key}". Cache size: ${responseCache.size}`);
  }
}

export function deleteCachedByPrefix(prefix: string): void {
  for (const key of responseCache.keys()) {
    if (key.startsWith(prefix)) {
      responseCache.delete(key);
    }
  }
}

// Resolve the price ID for the Premium plan (current Stripe environment).
// Strategy:
//   1. Env-var override (STRIPE_PRICE_PREMIUM_MONTHLY / STRIPE_PRICE_PREMIUM_ANNUAL)
//   2. Active Stripe price whose product/price metadata
//      matches { plan: 'premium', billing: 'monthly' | 'annual' }.
// Returns null if nothing matches so the caller can return a clear 500.
const billingCatalog = new BillingCatalog(getUncachableStripeClient);
async function resolvePremiumPriceId(billing: 'monthly' | 'annual'): Promise<string | null> {
  const envName = billing === 'monthly' ? 'STRIPE_PRICE_PREMIUM_MONTHLY' : 'STRIPE_PRICE_PREMIUM_ANNUAL';
  const envVal = process.env[envName];
  if (envVal) return envVal;

  try {
    return await billingCatalog.resolvePremium(billing);
  } catch (err) {
    console.warn('[BillingCatalog] Price resolution unavailable');
    return null;
  }
}

const validIntroCoupons = new Map<string, number>();
let introCouponWarningAfter = 0;
function warnIntroCoupon(reason: string, details: Record<string, unknown> = {}) {
  if (Date.now() < introCouponWarningAfter) return;
  introCouponWarningAfter = Date.now() + 60_000;
  console.warn('[checkout] web intro offer inactive', {reason, ...details});
}
async function liveIntroCoupon(billingPeriod: 'monthly' | 'annual',
  stripe?: Awaited<ReturnType<typeof getUncachableStripeClient>>) {
  const id = configuredWebIntroCoupon(billingPeriod);
  if (Date.now() >= Date.parse(introOfferDeadline(billingPeriod))) return;
  if (!id) {
    if (process.env.APP_ENV === 'production') warnIntroCoupon('missing_configuration', {billingPeriod});
    return;
  }
  const key = billingPeriod + ':' + id;
  if ((validIntroCoupons.get(key) ?? 0) > Date.now()) return id;
  try {
    const coupon = await (stripe ?? await getUncachableStripeClient()).coupons.retrieve(id);
    if (!matchesWebIntroCoupon(billingPeriod, coupon)) {
      warnIntroCoupon('terms_mismatch', {billingPeriod, id, valid: coupon.valid, amount: coupon.amount_off,
        currency: coupon.currency, duration: coupon.duration, months: coupon.duration_in_months, redeemBy: coupon.redeem_by});
      return;
    }
    validIntroCoupons.set(key, Date.now() + 60_000);
    return id;
  } catch (error) {
    const status = (error as {statusCode?:number})?.statusCode;
    warnIntroCoupon('stripe_lookup_failed', {billingPeriod, id, status});
    return; // Never advertise or apply an unverified discount.
  }
}

async function publicWebIntroQuote(billingPeriod: 'monthly' | 'annual') {
  const couponId = await liveIntroCoupon(billingPeriod);
  const [priceId, products] = await Promise.all([resolvePremiumPriceId(billingPeriod), billingCatalog.publicProducts()]);
  const price = products.flatMap(product => product.prices).find(candidate => candidate.id === priceId);
  const offer = price?.unit_amount != null
    ? webIntroOfferForPrice({ billingPeriod, regularUnitAmount: price.unit_amount, currency: price.currency,
      firstTimeSubscriber: true, couponId })
    : null;
  if (couponId && !offer) warnIntroCoupon('unmatched_price', {billingPeriod, priceFound: Boolean(price), amount: price?.unit_amount, currency: price?.currency});
  return { active: Boolean(offer), billingPeriod,
    ...(price?.unit_amount && price.currency ? {regularUnitAmount:price.unit_amount,currency:price.currency} : {}),
    ...(offer ? { introductoryUnitAmount: offer.introductoryUnitAmount, regularUnitAmount: offer.regularUnitAmount,
      currency: price!.currency, introductoryPayments: offer.introductoryPayments, offerEndsAt: offer.offerEndsAt } : {}) };
}

async function iosPageOffer(): Promise<IosWebOffer | null> {
  // An unavailable catalog must not delay the download page or advertise stale terms.
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      publicWebIntroQuote('monthly').then(month => iosWebOfferFromQuotes(month)),
      new Promise<null>(resolve => { timeout = setTimeout(() => resolve(null), 1800); }),
    ]);
  } catch { return null; } finally { clearTimeout(timeout); }
}

// Server-side allow-list for /api/stripe/create-checkout-session. We never
// trust a client-supplied priceId blindly: it must either match a configured
// env override or be tagged as Premium in the Stripe catalog.
// 60s cache to keep happy paths fast.
async function isAllowedCheckoutPriceId(priceId: unknown): Promise<boolean> {
  try {
    return await billingCatalog.isAllowed(priceId, [process.env.STRIPE_PRICE_PREMIUM_MONTHLY, process.env.STRIPE_PRICE_PREMIUM_ANNUAL]);
  } catch (err) {
    console.warn('[BillingCatalog] Price validation unavailable');
    return false;
  }
}

async function isStripeTrialEligible(
  user: { stripeCustomerId?: string | null; stripeSubscriptionId?: string | null },
  stripe: Awaited<ReturnType<typeof getUncachableStripeClient>>,
): Promise<boolean> {
  if (user.stripeSubscriptionId) return false;
  if (!user.stripeCustomerId) return true;
  try {
    const existing = await stripe.subscriptions.list({ customer: user.stripeCustomerId, status: 'all', limit: 1 });
    return existing.data.length === 0;
  } catch (error) {
    // A transient failure must not promise a trial or silently start paid billing.
    throw new Error('We could not verify trial eligibility. Please try again.');
  }
}

// Guest Checkout cannot verify a buyer's history before applying a discount.
// Only authenticated web accounts can claim the introductory offer.
async function isFirstTimeWebSubscriber(
  user: { id: number; email?: string | null; stripeCustomerId?: string | null; stripeSubscriptionId?: string | null },
  stripe: Awaited<ReturnType<typeof getUncachableStripeClient>>,
) {
  if (!user.email || user.email.endsWith('@garmin.invalid') || user.stripeSubscriptionId) return false;
  try {
    if (process.env.D1_TRANSPORT_SECRET) {
      const { applicationSqlDatabase } = await import('./d1/runtimeDatabase');
      const prior = await applicationSqlDatabase
        .prepare("SELECT 1 FROM apple_subscriptions WHERE user_id=? AND environment='Production' LIMIT 1")
        .bind(user.id).first();
      if (prior) return false;
    }
    const customers = await stripe.customers.list({ email: user.email.trim().toLowerCase(), limit: 20 });
    if (customers.has_more) return false;
    const ids = new Set(customers.data.map(customer => customer.id));
    if (user.stripeCustomerId) ids.add(user.stripeCustomerId);
    const histories = await Promise.all([...ids].map(customer =>
      stripe.subscriptions.list({ customer, status: 'all', limit: 1 })));
    return histories.every(history => history.data.length === 0);
  } catch {
    return false;
  }
}

export async function registerRoutes(app: Express, runtime?: { schedulerDatabase: SqlDatabase }): Promise<Server> {
  registerSearchJobs(app, authenticateAdmin);
  app.post("/api/seo/first-touch",authenticateJWT,saveLanding);
  app.use(yearInReviewAnnouncement);
  registerStarterJourneyRoutes(app, { authenticate: authenticateJWT, admin: authenticateAdmin,
    database: async () => (await import("./d1/runtimeDatabase")).applicationSqlDatabase });
  const garminStore = async () => {
    if (!process.env.D1_TRANSPORT_SECRET) throw new Error('GARMIN_D1_REQUIRED');
    const { applicationSqlDatabase } = await import('./d1/runtimeDatabase');
    return new GarminStore(applicationSqlDatabase, process.env.GARMIN_TOKEN_ENCRYPTION_KEY || '');
  };
  const disconnectGarminForDeletion = async (userId: number) => {
    if (process.env.GARMIN_SYNC_ENABLED !== 'true') return;
    const store = await garminStore();
    const connection = await store.connection(userId);
    if (!connection || connection.status === 'not_connected') return;
    await store.disconnect(userId);
    await maintainGarminConnection(store, new GarminClient(garminConfig()), userId);
    const remaining = await store.connection(userId);
    if (remaining?.status === 'disconnect_pending') throw new Error('Please retry account deletion after Garmin disconnection completes.');
  };
  registerPhoneRuns(app,{authenticate:authenticateJWT,db:async()=>(await garminStore()).db});
  registerRunningFeed(app,{authenticate:authenticateJWT,db:async()=>(await garminStore()).db,
    recorded5k:createYearReviewRecorded5k((owner,id,signal)=>stravaClient.getRecordedRunEfforts(owner,id,signal))});
  registerGarminOnboarding(app,{authenticate:authenticateJWT,store:garminStore,user:id=>storage.getUser(id)});
  registerGarminRoutes(app, { authenticate: authenticateJWT, store: garminStore,
    planDays:async(userId,planId)=>{
      const plan=await storage.getTrainingPlanById(planId);
      if(!plan||plan.userId!==userId)return null;
      return (await storage.getPlanDaysByPlanId(planId)).map(day=>({...day,date:day.date,workoutType:day.workoutType||'easy',title:day.title||'Run'}));
    }, session:async(userId)=>{
    const user=await storage.getUser(userId);
    if(!user)throw new Error('GARMIN_ACCOUNT_UNAVAILABLE');
    await reactivateDormantAccount(userId);
    return authService.generateToken(user);
  },
    onConnected: async userId => {
      const user = await storage.getUser(userId);
      if (!user) throw new Error('GARMIN_NOTIFICATION_USER_NOT_FOUND');
      const accepted = await emailService.sendGarminConnectionNotification({ userId,
        firstName: user.firstName, lastName: user.lastName, email: user.email });
      if (!accepted) throw new Error('GARMIN_ADMIN_EMAIL_NOT_ACCEPTED');
    },
  });
  registerWebWhatsApp(app, { authenticate: authenticateJWT, signingSecret: getJwtSecret });
  registerObjectStorageRoutes(app);
  await registerMcpRoutes(app);
  registerPublicMarkdown(app);
  if (mayInitializeSchema()) await ensureProactiveCoachSchema();

  
  // SEO: Page-specific meta data for dynamic rendering
  // Maps routes to SEO metadata for crawler-optimized responses
  const SEO_PAGES: Record<string, { title: string; description: string; keywords?: string; ogImage?: string }> = {
    "/": {
      title: "RunAnalytics - AI-Powered Running Insights & Analytics",
      description: "Get personalized running analytics with AI coaching, race predictions, and training insights. Connect Strava for free and unlock your running potential.",
      keywords: "running analytics, AI running coach, Strava analytics, runner score, race predictions"
    },
    "/tools": {
      title: "Free Running Tools & Calculators | RunAnalytics",
      description: "Free running calculators for pacing, splits and fueling, plus connected Strava analyzers for cadence, training balance and aerobic drift.",
      keywords: "running tools, running calculators, free running apps, marathon calculator, running analysis"
    },
    "/tools/race-predictor": {
      title: "Race Time Predictor | Free 5K to Marathon Calculator | RunAnalytics",
      description: "Predict your 5K, 10K, half marathon & marathon times using the Riegel formula. Import Strava data for personalized race predictions. Free calculator.",
      keywords: "race time predictor, marathon time calculator, running pace calculator, Riegel formula"
    },
    "/tools/marathon-fueling": {
      title: "Marathon Fueling Calculator | Gel Timing & Nutrition Plan | RunAnalytics",
      description: "Turn practiced carbohydrate and product targets into a simple marathon fueling schedule, with clear sodium and fluid limitations.",
      keywords: "marathon fueling, gel timing calculator, marathon nutrition plan, race nutrition"
    },
    "/tools/aerobic-decoupling-calculator": {
      title: "Aerobic Decoupling Calculator | Running Endurance Test | RunAnalytics",
      description: "Measure aerobic fade on long runs. Calculate your Pa:HR ratio and endurance efficiency score. Free tool with Strava import.",
      keywords: "aerobic decoupling, running endurance test, cardiac drift calculator, Pa:HR ratio"
    },
    "/tools/training-split-analyzer": {
      title: "Training Split Analyzer | Polarized vs Pyramidal Training | RunAnalytics",
      description: "Analyze your running intensity distribution. Discover if you're training polarized, pyramidal, or threshold-heavy. Free with Strava sync.",
      keywords: "training split analyzer, polarized training, pyramidal training, running zones"
    },
    "/tools/cadence-analyzer": {
      title: "Running Cadence Analyzer | Form Stability Score | RunAnalytics",
      description: "Review cadence stability and late-run change from connected activity data, with pace context, methodology and clear limitations.",
      keywords: "running cadence analyzer, form stability, stride length, running form analysis"
    },
    "/tools/training-pace-calculator": {
      title: "Training Pace Calculator | Free Running Pace Zones",
      description: "Calculate broad easy, long-run, steady, threshold and interval pace ranges from a recent race with transparent assumptions.",
      keywords: "training pace calculator, running pace zones, easy run pace, threshold pace"
    },
    "/tools/race-split-calculator": {
      title: "Race Split Calculator | Mile & Kilometer Pace Chart",
      description: "Create exact mile or kilometer race splits for even, conservative-start or negative-split pacing strategies.",
      keywords: "race split calculator, marathon pace chart, mile splits, negative split"
    },
    "/tools/heatmap": {
      title: "Running Heatmap | Visualize Your Training Routes | RunAnalytics",
      description: "See your most-run routes on an interactive heatmap. Discover training patterns and favorite paths from your Strava activities.",
      keywords: "running heatmap, training routes, Strava heatmap, route visualization"
    },
    "/tools/shoes": {
      title: "Running Shoe Database | Compare 100+ Running Shoes | RunAnalytics",
      description: "Browse and compare 100+ running shoes with specs, reviews & AI insights. Find the best shoes for your running needs.",
      keywords: "running shoes database, compare running shoes, best running shoes 2026"
    },
    "/tools/shoe-finder": {
      title: "Running Shoe Finder: Build a Shortlist in 3 Questions",
      description: "Find running-shoe options by goal, body weight and support preference. Review catalogue matches, compare specifications and check fit before buying.",
      keywords: "running shoe finder, best running shoes, shoe recommendations"
    },
    "/tools/rotation-planner": {
      title: "Running Shoe Rotation Planner | Build Your Shoe Lineup | RunAnalytics",
      description: "Explore shoe roles for daily mileage, long runs, speed and races using your weight and weekly mileage. Compare options and save a rotation to review.",
      keywords: "shoe rotation, running shoe lineup, multiple running shoes"
    },
    "/blog": {
      title: "Running Blog | Training Tips & AI Coaching Insights | RunAnalytics",
      description: "Expert running advice, training tips, and AI coaching insights. Learn how to improve your pace, pick training plans, and run smarter.",
      keywords: "running blog, training tips, running advice, AI running coach"
    },
    "/blog/ai-running-coach-complete-guide-2026": {
      title: "AI Running Coach Complete Guide 2026 | RunAnalytics Blog",
      description: "Everything you need to know about AI running coaches in 2026. Compare features, benefits, and find the best AI coach for your training.",
      keywords: "AI running coach, AI training, running coach app, AI fitness"
    },
    "/blog/best-strava-analytics-tools-2026": {
      title: "Best Strava Analytics Tools 2026 | RunAnalytics Blog",
      description: "Compare the best Strava analytics tools for runners in 2026. Find deeper insights, better visualizations, and smarter training analysis.",
      keywords: "Strava analytics, Strava tools, running analytics, Strava apps"
    },
    "/blog/how-to-improve-running-pace": {
      title: "How to Improve Your Running Pace | RunAnalytics Blog",
      description: "Proven strategies to get faster: interval training, tempo runs, and pace improvement techniques for runners of all levels.",
      keywords: "improve running pace, run faster, speed training, running tips"
    },
    "/blog/ai-agent-coach-proactive-coaching": {
      title: "AI Agent Coach: Proactive Coaching That Knows You | RunAnalytics Blog",
      description: "Discover how AI Agent Coach provides personalized, proactive coaching based on your training patterns and goals. Premium feature spotlight.",
      keywords: "AI agent coach, proactive coaching, personalized training, running AI"
    },
    "/blog/how-to-pick-a-training-plan": {
      title: "How to Pick a Training Plan | RunAnalytics Blog",
      description: "Choose the right training plan for your goals, experience level, and schedule. Expert guidance for 5K to marathon training.",
      keywords: "training plan, marathon training, 5K plan, running schedule"
    },
    "/pricing": {
      title: "Pricing | Free & Premium Plans | RunAnalytics",
      description: "Start free with basic analytics. Upgrade to Premium for AI insights, training plans, Coach Chat, and unlimited features.",
      keywords: "running app pricing, strava analytics cost, AI coach pricing"
    },
    "/features": {
      title: "Features | AI Analytics & Coaching | RunAnalytics",
      description: "Explore RunAnalytics features: Runner Score, AI insights, race predictions, training plans, shoe tracking, and proactive AI coaching.",
      keywords: "running app features, AI running features, Strava analytics features"
    },
    "/ai-running-coach": {
      title: "AI Running Coach | Personalized Training Advice | RunAnalytics",
      description: "Get personalized running advice from an AI coach that knows your training. Ask questions, get insights, and improve your running.",
      keywords: "AI running coach, running advice, AI training, personalized coaching"
    },
    "/ai-running-coaching-guide": {
      title: "Free AI Running Coaching Ebook | RunAnalytics",
      description: "Start a 7-day RunAnalytics Premium trial and get the $49 Runner's Guide to AI Coaching free. Learn what AI does well and where it fails.",
      keywords: "AI running coaching ebook, AI running coach guide, running analytics guide",
      ogImage: "https://aitracker.run/ebook/ai-coaching-guide-cover.webp"
    },
    "/chrome-extension": {
      title: "RunAnalytics Chrome Extension for Strava | AI Insights on Every Run",
      description: "Add AI-powered running insights to every Strava activity with the free RunAnalytics Chrome extension. Get run grades, your Runner Score, readiness, and injury-risk signals without leaving Strava.",
      keywords: "Strava Chrome extension, RunAnalytics extension, Strava AI insights, running analytics chrome extension, Strava run grade, Runner Score extension",
      ogImage: "https://aitracker.run/public-objects/og/chrome-extension.jpg"
    },
    "/ai-agent-coach": {
      title: "AI Agent Coach | Proactive Training Intelligence | RunAnalytics",
      description: "Premium AI coaching that proactively analyzes your runs and provides personalized recommendations before you ask. The future of running coaching.",
      keywords: "AI agent coach, proactive coaching, premium running coach, AI training"
    },
    "/proactive-running-coach": {
      title: "Proactive Running Coach on Telegram | RunAnalytics",
      description: "Get concise, runner-specific post-run coaching in Telegram through a private, read-only connection. Available with Premium and the 7-day trial.",
      keywords: "Telegram running coach, proactive running coach, WhatsApp running coach, Strava Telegram coach"
    },
    // Additional pages from sitemap
    "/about": {
      title: "About RunAnalytics | AI-Powered Running Analytics",
      description: "Learn about RunAnalytics - the AI-powered platform helping runners improve with personalized insights, training analytics, and smart coaching.",
      keywords: "about RunAnalytics, running analytics company, AI running platform"
    },
    "/auth": {
      title: "Sign In or Sign Up | RunAnalytics",
      description: "Sign in to RunAnalytics to access your personalized running insights, or create a free account to get started with AI-powered analytics.",
      keywords: "login, sign up, create account, running app"
    },
    "/faq": {
      title: "FAQ | Frequently Asked Questions | RunAnalytics",
      description: "Get answers to common questions about RunAnalytics, Strava integration, AI coaching, subscriptions, and how to get the most from your training data.",
      keywords: "FAQ, frequently asked questions, help, support, running analytics help"
    },
    "/contact": {
      title: "Contact Us | RunAnalytics Support",
      description: "Get in touch with the RunAnalytics team. We're here to help with questions about your running analytics, account, or technical support.",
      keywords: "contact, support, help, customer service, running analytics support"
    },
    "/privacy": {
      title: "Privacy Policy | RunAnalytics",
      description: "Read the RunAnalytics privacy policy. Learn how we protect your running data, Strava information, and personal details.",
      keywords: "privacy policy, data protection, GDPR, running data privacy"
    },
    "/terms": {
      title: "Terms of Service | RunAnalytics",
      description: "Read the RunAnalytics terms of service. Understand your rights and responsibilities when using our running analytics platform.",
      keywords: "terms of service, terms and conditions, user agreement"
    },
    "/developers": {
      title: "Developer Portal | RunAnalytics API",
      description: "Build with RunAnalytics. Access our API documentation, integration guides, and developer resources for running analytics.",
      keywords: "API, developers, integration, running API, developer portal"
    },
    "/developers/api": {
      title: "API Documentation | RunAnalytics Developers",
      description: "Complete API documentation for RunAnalytics. Learn how to integrate running analytics, access activity data, and build custom solutions.",
      keywords: "API documentation, REST API, running data API, developer docs"
    },
    "/mcp-server": {
      title: "Read-Only Running Data MCP Server | RunAnalytics",
      description: "Connect authorized AI clients to your RunAnalytics activities, analytics, goals, plans, and public running-shoe catalog through secure read-only MCP tools.",
      keywords: "running MCP server, read-only MCP, Model Context Protocol running data"
    },
    "/developers/mcp": {
      title: "RunAnalytics MCP Documentation | Read-Only Running Data",
      description: "Production endpoints, OAuth scopes, read-only tools, limits, and setup details for the RunAnalytics MCP server.",
      keywords: "MCP documentation, MCP OAuth, running data tools, Streamable HTTP"
    },
    "/tools/shoes/compare": {
      title: comparisonHubCopy.title,
      description: "Compare running shoes side by side. Choose two models or browse guides for weight, drop, stack, recorded prices and dated sources.",
      keywords: "compare running shoes, shoe comparison, running shoe specs"
    }
  };

  // SEO: 301 redirects for renamed blog posts (preserve indexed URLs)
  app.get("/blog/best-strava-analytics-tools-2025", (req, res) => {
    res.redirect(301, "/blog/best-strava-analytics-tools-2026");
  });

  // SEO: emit `X-Robots-Tag: noindex` for utility/auth pages so Google drops
  // them from the index even if discovered via internal links or backlinks.
  // (These are also excluded from the sitemap above.)
  app.use((req, res, next) => {
    if (isPrivateCrawlerPath(req.path)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    next();
  });

  // SEO: IndexNow key verification file. Bing/Yandex/Seznam fetch this to
  // confirm we own the key when we submit URLs to api.indexnow.org.
  // Key is set via INDEXNOW_KEY env var; falls back to a baked-in default
  // so submissions still work even if the secret hasn't been provisioned.
  app.get("/:key([a-f0-9]{8,128}).txt", (req, res, next) => {
    const expected = process.env.INDEXNOW_KEY || "ae4e97b2aac152e8b1c19837d99227fd";
    if (req.params.key === expected) {
      res.type("text/plain").send(expected);
    } else {
      next();
    }
  });

  // SEO: robots.txt
  app.get("/robots.txt", (req, res) => {
    res.type("text/plain");
    res.send(buildRobotsTxt());
  });

  // SEO: Sitemap (dynamic with shoe pages and lastmod timestamps)
  // These public app pages render for every visitor, not just user-agent bots.
  app.get(['/ios-app', '/ios-app/privacy'], async (req, res) => {
    const privacy = req.path.replace(/\/$/, '') === '/ios-app/privacy';
    res.setHeader('X-Robots-Tag', 'index, follow');
    res.setHeader('Cache-Control', privacy ? 'public, max-age=300' : 'public, max-age=0, must-revalidate');
    res.type('html').send(renderIosAppPage(privacy, privacy ? null : await iosPageOffer()));
  });

  app.get(yearInReviewLandingPath, (_req, res) => {
    res.setHeader("X-Robots-Tag", "index, follow");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.type("html").send(renderYearReviewLanding());
  });

  app.get("/sitemap.xml", async (req, res) => {
    try {
      const baseUrl = "https://aitracker.run";
      
      const staticPages = [
        { url: "/", changefreq: "daily", priority: "1.0" },
        // Utility pages (auth/forgot-password/reset-password) are intentionally
        // excluded: they have no indexable content and just dilute crawl budget.
        { url: "/about", changefreq: "monthly", priority: "0.7" },
        { url: "/features", changefreq: "monthly", priority: "0.8" },
        { url: yearInReviewLandingPath, changefreq: "monthly", priority: "0.8" },
        { url: "/pricing", changefreq: "weekly", priority: "0.9" },
        
        ...recipes.map(({path:url})=>({url,changefreq:"monthly",priority:"0.8"})),
        ...publicAcquisitionPaths.map(url=>({url,changefreq:"monthly",priority:"0.8"})),
        // Blog & Content Marketing: derived from blogContent.ts so no post is ever missed
        { url: "/blog", changefreq: "weekly", priority: "0.9" },
        { url: "/ai-running-coach", changefreq: "weekly", priority: "0.9" },
        { url: "/ai-running-coaching-guide", changefreq: "weekly", priority: "0.9" },
        { url: "/ai-agent-coach", changefreq: "weekly", priority: "0.9" },
        { url: "/proactive-running-coach", changefreq: "weekly", priority: "0.9" },
        { url: "/ios-app", changefreq: "monthly", priority: "0.9" },
        { url: "/ios-app/privacy", changefreq: "monthly", priority: "0.4" },
        { url: "/integrations", changefreq: "monthly", priority: "0.8" },
        { url: "/garmin", changefreq: "monthly", priority: "0.8" },
        { url: "/garmin/recovery", changefreq: "monthly", priority: "0.8" },
        { url: "/garmin/setup", changefreq: "monthly", priority: "0.7" },
        { url: "/strava", changefreq: "monthly", priority: "0.8" },
        { url: "/chrome-extension", changefreq: "weekly", priority: "0.8" },
        
        // Free Tools
        { url: "/tools", changefreq: "weekly", priority: "0.9" },
        { url: "/tools/aerobic-decoupling-calculator", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/training-split-analyzer", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/marathon-fueling", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/race-predictor", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/cadence-analyzer", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/training-pace-calculator", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/race-split-calculator", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/heatmap", changefreq: "weekly", priority: "0.7" },
        
        // Running Shoe Hub
        { url: "/tools/shoes", changefreq: "weekly", priority: "0.9" },
        { url: "/tools/shoes/compare", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/shoe-finder", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/shoe-compare", changefreq: "weekly", priority: "0.8" },
        { url: "/tools/rotation-planner", changefreq: "weekly", priority: "0.8" },
        
        // Developer API
        { url: "/developers", changefreq: "weekly", priority: "0.8" },
        { url: "/developers/api", changefreq: "weekly", priority: "0.8" },
        { url: "/mcp-server", changefreq: "weekly", priority: "0.8" },
        { url: "/developers/mcp", changefreq: "weekly", priority: "0.8" },
        
        // Other Pages
        { url: "/faq", changefreq: "monthly", priority: "0.6" },
        { url: "/contact", changefreq: "monthly", priority: "0.5" },
        { url: "/privacy", changefreq: "yearly", priority: "0.3" },
        { url: "/terms", changefreq: "yearly", priority: "0.3" },
      ];

      // Fetch all shoes for individual shoe pages
      const shoes = await storage.getShoes({});
      const { canonicalShoes } = canonicalizeShoeCatalog(shoes);
      const shoePages = canonicalShoes.map(shoe => ({
        url: `/tools/shoes/${shoe.slug}`,
        changefreq: "monthly",
        priority: "0.7",
        lastmod: sitemapDate(shoe.lastVerified || shoe.createdAt)
      }));

      // Fetch all shoe comparisons for comparison pages
      const comparisons = await storage.getShoeComparisons({});
      const comparisonPages = canonicalizeComparisons(comparisons, shoes).canonicalComparisons.map(comparison => ({
        url: `/tools/shoes/compare/${comparison.slug}`,
        changefreq: "monthly",
        priority: "0.7",
        // A comparison also changes when either model's evidence changes.
        lastmod: [comparison.createdAt, ...shoes.filter(s => s.id === comparison.shoe1Id || s.id === comparison.shoe2Id).map(s => s.lastVerified)].map(sitemapDate).filter(Boolean).sort().at(-1)
      }));

      // Blog pages: derived from blogContent.ts so the sitemap stays in sync
      // automatically whenever a new post is added to the content source.
      const blogPages = getAllBlogPosts().map(post => ({
        url: `/blog/${post.slug}`,
        changefreq: "monthly",
        priority: "0.9",
        lastmod: sitemapDate(post.updated ?? post.date)
      }));

      // Static routes have no maintained editorial revision dates. Omission is
      // more honest than request time or a guessed historical date.
      const liveGuides = (await seoCatalog()).posts.map(g=>({
        url:"/blog/"+g.slug, changefreq:"monthly", priority:"0.8", lastmod:sitemapDate(g.published)
      }));
      const byUse=collections(shoes).map(c=>({url:c.path,changefreq:"weekly",priority:"0.7",lastmod:undefined}));
      const allPages = [...byUse,...liveGuides, ...staticPages.map(page => ({ ...page, lastmod: undefined })), ...blogPages, ...shoePages, ...comparisonPages];

      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allPages.flatMap(page => publicPaths.has(page.url)
      ? languages.map(language=>({...page,url:localizedURL(page.url,language)}))
      : [page]).map(page => `  <url>
    <loc>${baseUrl}${page.url}</loc>
    ${page.lastmod ? `<lastmod>${page.lastmod}</lastmod>` : ''}
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

      res.header("Content-Type", "application/xml");
      res.send(sitemap);
    } catch (error: any) {
      console.error('Sitemap generation error:', error);
      res.status(500).send("Error generating sitemap");
    }
  });

  // Dynamic Rendering for SEO: Serve enhanced HTML to crawlers
  // This middleware intercepts requests to public pages and injects proper meta tags for search engines
  // Regular users get the SPA experience (handled by Vite's catch-all)
  const fs = await import('fs');
  const path = await import('path');
  
  // Helper to generate pre-rendered HTML with SEO meta tags.
  // Served only to crawlers: real users get the SPA from Vite's catch-all.
  // IMPORTANT: do NOT include a window.location redirect here. Googlebot
  // renders JS and treats it as a redirect → "Page with redirect" / soft 404.
  const generateSEOHtml = (pageMeta: { title: string; description: string; keywords?: string; ogImage?: string }, url: string): string => {
    const baseUrl = "https://aitracker.run";
    // Strip the leading title segment ("Foo | RunAnalytics" → "Foo") for the visible H1.
    const h1 = pageMeta.title.split("|")[0].trim();
    const ogImage = pageMeta.ogImage ?? `${baseUrl}/og-image.jpg`;
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5, user-scalable=yes" />
  <title>${pageMeta.title}</title>
  <meta name="description" content="${pageMeta.description}" />
  ${pageMeta.keywords ? `<meta name="keywords" content="${pageMeta.keywords}" />` : ''}
  <meta name="author" content="RunAnalytics" />
  <meta name="theme-color" content="#fc4c02" />
  <link rel="canonical" href="${baseUrl}${url}" />

  <!-- Open Graph -->
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${baseUrl}${url}" />
  <meta property="og:title" content="${pageMeta.title}" />
  <meta property="og:description" content="${pageMeta.description}" />
  <meta property="og:image" content="${ogImage}" />
  <meta property="og:site_name" content="RunAnalytics" />

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:url" content="${baseUrl}${url}" />
  <meta name="twitter:title" content="${pageMeta.title}" />
  <meta name="twitter:description" content="${pageMeta.description}" />
  <meta name="twitter:image" content="${ogImage}" />

  <!-- Structured Data -->
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": "${pageMeta.title}",
    "description": "${pageMeta.description}",
    "url": "${baseUrl}${url}",
    "publisher": {
      "@type": "Organization",
      "name": "RunAnalytics",
      "url": "${baseUrl}",
      "logo": "${baseUrl}/icons/icon-192.png"
    }
  }
  </script>

  <link rel="icon" type="image/png" href="/icons/icon-192.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
</head>
<body>
  <header>
    <nav aria-label="Primary">
      <a href="${baseUrl}/"><strong>RunAnalytics</strong></a>
      <ul>
        <li><a href="${baseUrl}/features">Features</a></li>
        <li><a href="${baseUrl}/pricing">Pricing</a></li>
        <li><a href="${baseUrl}/tools">Free Tools</a></li>
        <li><a href="${baseUrl}/tools/shoes">Running Shoes</a></li>
        <li><a href="${baseUrl}/blog">Blog</a></li>
        <li><a href="${baseUrl}/ai-running-coach">AI Coach</a></li>
        <li><a href="${baseUrl}/faq">FAQ</a></li>
      </ul>
    </nav>
  </header>
  <main>
    <article>
      <h1>${h1}</h1>
      <p>${pageMeta.description}</p>
      <section>
        <h2>About RunAnalytics</h2>
        <p>RunAnalytics is an AI-powered running analytics platform that integrates with
        Strava to deliver personalized insights, race predictions, training plan generation,
        recovery analysis, and a conversational AI running coach. We help runners of every
        level train smarter and avoid injury.</p>
      </section>
      <section>
        <h2>Explore the platform</h2>
        <ul>
          <li><a href="${baseUrl}/tools/race-predictor">Race Time Predictor</a>: predict 5K, 10K, half &amp; marathon finish times.</li>
          <li><a href="${baseUrl}/tools/marathon-fueling">Marathon Fueling Planner</a>: build a personalized fueling strategy.</li>
          <li><a href="${baseUrl}/tools/aerobic-decoupling-calculator">Aerobic Decoupling Calculator</a>: measure aerobic efficiency.</li>
          <li><a href="${baseUrl}/tools/training-split-analyzer">Training Split Analyzer</a>: see your easy/hard balance.</li>
          <li><a href="${baseUrl}/tools/cadence-analyzer">Cadence Analyzer</a>: analyze running form stability.</li>
          <li><a href="${baseUrl}/tools/shoes">Running Shoe Database</a>: Specifications, dated sources and evidence-labeled buying guides.</li>
          <li><a href="${baseUrl}/tools/shoe-finder">Shoe Finder</a>: get matched to the right pair.</li>
          <li><a href="${baseUrl}/tools/rotation-planner">Rotation Planner</a>: build a smart shoe rotation.</li>

        </ul>
      </section>
    </article>
  </main>
  <footer>
    <nav aria-label="Footer">
      <a href="${baseUrl}/about">About</a> ·
      <a href="${baseUrl}/contact">Contact</a> ·
      <a href="${baseUrl}/privacy">Privacy</a> ·
      <a href="${baseUrl}/terms">Terms</a> ·
      <a href="${baseUrl}/sitemap.xml">Sitemap</a>
    </nav>
    <p>&copy; RunAnalytics: AI-powered running analytics for Strava athletes.</p>
  </footer>
  <noscript>
    <p>RunAnalytics is best experienced with JavaScript enabled.</p>
  </noscript>
</body>
</html>`;
  };


  // Tool slugs that get full SSR with content (not just meta)
  const fullSsrToolSlugs = [
    'race-predictor', 'marathon-fueling', 'aerobic-decoupling-calculator',
    'training-split-analyzer', 'cadence-analyzer', 'heatmap', 
    'shoe-finder', 'rotation-planner'
  ];

  const unifiedDocuments = new Set(["/about","/ai-running-coaching-guide","/developers","/developers/api","/mcp-server","/developers/mcp","/contact","/privacy","/terms"]);
  // Middleware to handle crawler requests for SEO pages (static marketing/tool pages)
  Object.entries(SEO_PAGES).forEach(([route, meta]) => {
    if (unifiedDocuments.has(route)) return;
    // Use one React document for both human visitors and crawlers.
    if (["/blog","/pricing","/faq","/tools","/features","/chrome-extension","/proactive-running-coach","/ai-agent-coach"].includes(route)) return;
    // Skip homepage - it gets full SSG above
    if (route === '/' || route === '/tools/shoes' || route === '/tools/shoes/compare' || route === '/ai-running-coach') {
      return;
    }
    // Skip blog posts - they get full SSR below
    if (route.startsWith('/blog/') && route !== '/blog') {
      return;
    }
    // Skip tool pages that get full SSR with content below
    if (route.startsWith('/tools/') && fullSsrToolSlugs.some(slug => route === `/tools/${slug}`)) {
      return;
    }
    
    app.get(route, (req: any, res, next) => {
      const userAgent = req.get('user-agent') || '';
      
      // Only serve pre-rendered HTML to crawlers for non-blog pages
      if (isCrawler(userAgent)) {
        console.log(`[SEO] Serving pre-rendered HTML for crawler on ${route}: ${userAgent.substring(0, 50)}`);
        res.setHeader('Content-Type', 'text/html');
        res.setHeader('X-Robots-Tag', 'index, follow');
        res.setHeader('Cache-Control', 'public, max-age=3600');

        // Route-specific renderers return real page content; fall back to the
        // generic template for utility pages (contact, privacy, terms, etc.).
        let html: string | null = null;
        switch (route) {
          case '/faq':            html = renderFaqPage(); break;
          case '/blog':           html = renderBlogIndex(); break;
          case '/pricing':        html = renderPricingPage(); break;
          case '/features':       html = renderFeaturesPage(); break;
          case '/about':          html = renderAboutPage(); break;
          case '/ai-running-coaching-guide': html = renderEbookLandingPage(); break;
          case '/proactive-running-coach': html = renderProactiveRunningCoachPage(); break;
          case '/tools':          html = renderToolsHubPage(); break;
          case '/developers':     html = renderDevelopersPage(); break;
          case '/developers/api': html = renderDevelopersApiPage(); break;
          case '/mcp-server':     html = renderMcpLandingPage(); break;
          case '/developers/mcp': html = renderMcpDocsPage(); break;
        }
        res.send(html ?? generateSEOHtml(meta, route));
      } else {
        // Let Vite/static serving handle regular users
        next();
      }
    });
  });

  // SSG for blog posts - serves to crawlers only for SEO, regular users get SPA
  app.get("/blog/:slug", (req: any, res, next) => {
    if (publishedGuidePath.test(req.path.replace(/\/$/,""))) return next();
    if (getAllBlogPosts().some(post => post.slug === req.params.slug)) return next();
    if (publicAcquisitionPaths.includes(req.path) || ["best-strava-analytics-tools-2026","how-to-improve-running-pace"].includes(req.params.slug)) return next();
    const userAgent = req.get('user-agent') || '';

    // Only serve SSG to crawlers (search engines + AI bots): regular users get the rich SPA
    if (!isCrawler(userAgent)) {
      next();
      return;
    }
    
    const { slug } = req.params;
    const staticFilePath = path.join(process.cwd(), 'dist', 'prerender', `blog-${slug}.html`);
    
    // Try to serve pre-rendered static file first (SSG)
    if (fs.existsSync(staticFilePath)) {
      console.log(`[SSG] Serving static blog post to crawler: ${slug}`);
      res.setHeader('Content-Type', 'text/html');
      res.setHeader('X-Robots-Tag', 'index, follow');
      res.setHeader('Cache-Control', 'public, max-age=86400'); // 24 hour cache
      const html = fs.readFileSync(staticFilePath, 'utf-8');
      res.send(html);
      return;
    }
    
    // Fallback to SSR if static file doesn't exist
    const html = renderBlogPost(slug);
    if (html) {
      console.log(`[SSR] Fallback: serving server-rendered blog post to crawler: ${slug}`);
      res.setHeader('Content-Type', 'text/html');
      res.setHeader('X-Robots-Tag', 'index, follow');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(html);
    } else {
      // Blog post not found, let React handle it
      next();
    }
  });


  // One data-filled React document for visitors and crawlers; no bot-only shoe content.
  registerShoePages(app, storage);

  // Waitlist for email capture (public endpoint)
  app.post("/api/waitlist", async (req, res) => {
    try {
      const { email } = z.object({ email: z.string().email() }).parse(req.body);
      
      // Check if email already exists
      const existing = await db.select().from(emailWaitlist).where(eq(emailWaitlist.email, email)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ message: "Email already registered" });
      }
      
      await db.insert(emailWaitlist).values({ email });
      res.json({ success: true, message: "You're on the list!" });
    } catch (error: any) {
      if (error.code === '23505') { // Unique constraint violation
        return res.status(409).json({ message: "Email already registered" });
      }
      console.error('Waitlist error:', error);
      res.status(500).json({ message: "Failed to join waitlist" });
    }
  });

  // Platform stats for landing page (public endpoint)
  // Uses 5-minute cache since stats don't change frequently and this is on the homepage
  app.get("/api/platform-stats", async (req, res) => {
    try {
      const cacheKey = "platform-stats";
      const cached = getCachedResponse(cacheKey, CACHE_TTL_LONG);
      
      if (cached) {
        res.setHeader('Cache-Control', 'public, max-age=300'); // 5 min browser cache
        return res.json(cached);
      }

      const stats = { ...await storage.getPlatformStats(), asOf:new Date().toISOString() };
      
      setCachedResponse(cacheKey, stats);
      res.setHeader('Cache-Control', 'public, max-age=300'); // 5 min browser cache
      res.json(stats);
    } catch (error: any) {
      console.error('Platform stats error:', error);
      res.status(500).json({ message: "Failed to get platform stats" });
    }
  });

  // =====================
  // Stripe Payment Routes
  // =====================

  // Get Stripe publishable key for client
  app.get("/api/stripe/config", async (req, res) => {
    try {
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch (error: any) {
      console.error('Stripe config error:', error);
      res.status(500).json({ message: "Stripe not configured" });
    }
  });

  // Get subscription products and prices
  app.get("/api/stripe/products", async (req, res) => {
    try {
      res.json({ products: await billingCatalog.publicProducts() });
    } catch (error: any) {
      console.error('Stripe products error:', error);
      res.status(500).json({ message: "Failed to fetch products" });
    }
  });

  // Public, server-authoritative campaign terms for visitors comparing plans.
  app.get('/api/stripe/web-intro-offer', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const billingPeriod = req.query.billingPeriod === 'annual' ? 'annual' : 'monthly';
      return res.json(await publicWebIntroQuote(billingPeriod));
    } catch (error) {
      console.warn('[checkout] public introductory offer unavailable', error);
      return res.json({ active: false });
    }
  });

  // The same live price and first-time trial rule used by Checkout, shown
  // before a runner makes a billing decision. Checkout confirms the exact date.
  app.get("/api/stripe/trial-offer", authenticateJWT, async (req: any, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const user = await storage.getUser(req.user.id);
      if (!user) return res.status(404).json({ message: "User not found" });
      const billingPeriod = req.query.billingPeriod === 'annual' ? 'annual' : 'monthly';
      const priceId = await resolvePremiumPriceId(billingPeriod);
      if (!priceId) return res.status(503).json({ message: "Premium pricing is temporarily unavailable" });
      const [stripe, products] = await Promise.all([getUncachableStripeClient(), billingCatalog.publicProducts()]);
      const price = products.flatMap((product) => product.prices).find((candidate) => candidate.id === priceId);
      if (!price || price.unit_amount === null || !price.currency) {
        return res.status(503).json({ message: "Premium pricing is temporarily unavailable" });
      }
      const trialEligible = await isStripeTrialEligible(user, stripe);
      const couponId = await liveIntroCoupon(billingPeriod, stripe);
      const introOffer = webIntroOfferForPrice({ billingPeriod, regularUnitAmount: price.unit_amount,
        currency: price.currency, firstTimeSubscriber: Boolean(couponId && trialEligible && await isFirstTimeWebSubscriber(user, stripe)),
        couponId });
      return res.json({
        billingPeriod,
        trialEligible,
        trialDays: trialEligible ? 7 : 0,
        estimatedFirstChargeAt: trialEligible ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() : null,
        unitAmount: price.unit_amount,
        currency: price.currency,
        ...(introOffer ? { introductoryUnitAmount: introOffer.introductoryUnitAmount,
          regularUnitAmount: introOffer.regularUnitAmount,
          introductoryPayments: introOffer.introductoryPayments,
          introOfferEndsAt: introOffer.offerEndsAt } : {}),
      });
    } catch (error) {
      console.error('[checkout] trial offer unavailable', error);
      return res.status(503).json({ message: "Premium trial details are temporarily unavailable" });
    }
  });

  // A return prompt is based on a real Checkout session, not a speculative
  // client click. Never prompt after a completed session or trial activation.
  app.get("/api/stripe/checkout-recovery", authenticateJWT, async (req: any, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || hasPremiumAccess(user)) return res.json({ recovery: null });
      const [checkout] = await db.select({
        id: funnelEvents.id,
        occurredAt: funnelEvents.occurredAt,
        source: funnelEvents.source,
        capability: funnelEvents.capability,
        properties: funnelEvents.properties,
      }).from(funnelEvents).where(and(
        eq(funnelEvents.userId, user.id),
        eq(funnelEvents.event, 'checkout_session_created'),
        gt(funnelEvents.occurredAt, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
      )).orderBy(desc(funnelEvents.occurredAt)).limit(1);
      if (!checkout) return res.json({ recovery: null });
      const [activated] = await db.select({ id: funnelEvents.id }).from(funnelEvents).where(and(
        eq(funnelEvents.userId, user.id),
        eq(funnelEvents.event, 'trial_started'),
        gt(funnelEvents.occurredAt, checkout.occurredAt),
      )).limit(1);
      if (activated) return res.json({ recovery: null });
      const sessionId = (checkout.properties as { checkoutSessionId?: unknown } | null)?.checkoutSessionId;
      if (typeof sessionId !== 'string' || !sessionId.startsWith('cs_')) return res.json({ recovery: null });
      const session = await (await getUncachableStripeClient()).checkout.sessions.retrieve(sessionId);
      if (session.status === 'complete') return res.json({ recovery: null });
      if (session.status !== 'expired' && Date.now() - checkout.occurredAt.getTime() < 30 * 60 * 1000) {
        return res.json({ recovery: null });
      }
      return res.json({ recovery: { id: checkout.id, source: checkout.source, capability: checkout.capability } });
    } catch (error) {
      // A Stripe outage must not show a false abandonment message.
      console.warn('[checkout] recovery status unavailable', error);
      return res.json({ recovery: null });
    }
  });

  // Funnel analytics ingestion (client-emitted events only). Auth is
  // optional: anonymous visitors can still emit pricing/offer events.
  // Server-authoritative events (trial/paid/cancellation) are rejected here;
  // they may only be written by checkout + Stripe webhook code paths.
  app.post("/api/analytics/funnel", async (req: any, res) => {
    try {
      const bodySchema = z.object({
        event: z.string().min(1).max(64),
        dedupeKey: z.string().min(8).max(512),
        props: z.record(z.unknown()).optional(),
      });
      const parsed = bodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid analytics payload" });
      }
      const { event, dedupeKey, props } = parsed.data;

      if (!isClientFunnelEvent(event)) {
        return res.status(400).json({ message: "Event not accepted from client" });
      }

      // Optional auth: attribute to the user when a valid token is present.
      let userId: number | null = null;
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.split(' ')[1];
      if (token) {
        try {
          const user = await authService.verifyToken(token);
          if (user) userId = user.id;
        } catch {
          // ignore: event stays anonymous
        }
      }

      const safeProps = { ...(props ?? {}) };
      // Never trust an email delivery identifier supplied by the client.
      delete safeProps.signupEmailJobId;
      const step = signupEmailStep(safeProps.source);
      if (event === "tool_completed" && step && signupEmailResultMatches(step, safeProps.capability)) {
        const job = await signupEmailFromCookie(req.headers.cookie, safeProps.source, userId);
        if (job) safeProps.signupEmailJobId = String(job.id);
      }
      const result = await recordFunnelEvent({
        event,
        dedupeKey,
        userId,
        props: safeProps as any,
      });
      if (result.errors?.length) {
        return res.status(400).json({ message: "Invalid event", errors: result.errors });
      }
      res.json({ recorded: result.recorded, deduped: result.deduped ?? false });
    } catch (error: any) {
      console.error('Funnel analytics error:', error);
      res.status(500).json({ message: "Failed to record event" });
    }
  });

  // Premium/trial bonus: authenticated ebook download. The PDF remains outside
  // the public static directory so the $49 standalone asset is not exposed by
  // a guessable URL. Active trial and paid accounts may keep the downloaded file.
  app.get("/api/ebook/ai-coaching-guide", authenticateJWT, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user) return res.status(404).json({ message: "User not found" });
      if (!hasPremiumAccess(user)) {
        return res.status(403).json({ message: "Start a Premium trial to download the guide" });
      }

      const ebookPath = path.resolve(
        process.cwd(),
        "attached_assets",
        "ebook",
        "the-runners-guide-to-ai-coaching.pdf",
      );
      if (!fs.existsSync(ebookPath)) {
        console.error("[Ebook] PDF asset missing:", ebookPath);
        return res.status(503).json({ message: "The guide is temporarily unavailable" });
      }

      await recordFunnelEvent({
        event: "ebook_downloaded",
        dedupeKey: buildFunnelDedupeKey("ebook_downloaded", [user.id]),
        userId: user.id,
        props: { source: "ebook_landing", capability: "ebook_bundle" },
      });

      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.download(ebookPath, "the-runners-guide-to-ai-coaching.pdf");
    } catch (error: any) {
      console.error("[Ebook] Download failed:", error);
      return res.status(500).json({ message: "Failed to download the guide" });
    }
  });

  // Public Pricing checkout: Stripe collects the email; access is only granted
  // after that address redeems the one-time sign-in challenge.
  app.post('/api/stripe/create-guest-checkout-session', async (req, res) => {
    try {
      const { billingPeriod, source, returnTo } = z.object({
        billingPeriod: z.enum(['monthly', 'annual']),
        source: z.string().max(80).optional(),
        returnTo: z.string().max(300).optional(),
      }).parse(req.body);
      const priceId = await resolvePremiumPriceId(billingPeriod);
      if (!priceId || !(await isAllowedCheckoutPriceId(priceId))) {
        return res.status(503).json({ message: 'Premium checkout is temporarily unavailable.' });
      }
      const stripe = await getUncachableStripeClient();
      const signupEmail = signupEmailStripeMetadata(await signupEmailFromCookie(req.headers.cookie, source), source);
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        line_items: [{ price: priceId, quantity: 1 }],
        payment_method_collection: 'always',
        ...checkoutDiscountOptions(),
        success_url: 'https://aitracker.run/checkout/complete?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: 'https://aitracker.run/pricing?canceled=true',
        metadata: {
          app: process.env.APP_SLUG || 'aitracker', guestCheckout: 'true',
          source: source || 'pricing',
          ...(sanitizeReturnTo(returnTo) ? { returnTo: sanitizeReturnTo(returnTo)! } : {}),
        },
        subscription_data: {
          trial_period_days: 7,
          metadata: {
            app: process.env.APP_SLUG || 'aitracker', guestCheckout: 'true', ...signupEmail,
            source: source || 'pricing',
          },
        },
      });
      await recordFunnelEvent({
        event: 'checkout_session_created',
        dedupeKey: buildFunnelDedupeKey('checkout_session_created', [session.id]),
        props: { billingPeriod, priceId, trialEligible: true, introOfferApplied: false,
          source: source || 'pricing', capability: 'premium', checkoutSessionId: session.id },
      });
      return res.json({ url: session.url });
    } catch (error) {
      console.error('[checkout] guest session failed', error);
      return res.status(503).json({ message: 'Checkout is temporarily unavailable. Please try again.' });
    }
  });

  app.post('/api/stripe/resend-guest-checkout-link', async (req, res) => {
    try {
      const { sessionId } = z.object({ sessionId: z.string().max(250) }).parse(req.body);
      await emailGuestCheckoutClaim(sessionId);
    } catch (error) {
      // The response must not reveal the buyer's email or whether a session exists.
      console.warn('[checkout] claim-link request unavailable', error);
    }
    return res.json({ message: 'If checkout completed, a sign-in link is on its way to the email used at checkout.' });
  });

  app.post('/api/stripe/claim-guest-checkout', authenticateJWT, async (req: any, res) => {
    try {
      const { sessionId, checkoutClaimProof } = z.object({ sessionId: z.string().max(250), checkoutClaimProof: z.string().min(1) }).parse(req.body);
      const proof = authService.verifyCheckoutClaimProof(checkoutClaimProof);
      if (!proof || proof.userId !== req.user.id) {
        return res.status(403).json({ message: 'Open the one-time link sent to your checkout email to connect this trial.' });
      }
      const { stripe, session, customerId, subscriptionId, email } = await completedGuestCheckout(sessionId);
      const user = await storage.getUser(req.user.id);
      if (!user?.email || user.email.trim().toLowerCase() !== email || proof.email !== email) {
        return res.status(403).json({ message: 'Sign in with the email used at checkout to connect this trial.' });
      }
      const owner = await storage.getUserByStripeCustomerId(customerId);
      if (owner && owner.id !== user.id) {
        return res.status(409).json({ message: 'This checkout is already connected to an account.' });
      }
      if (user.stripeSubscriptionId && user.stripeSubscriptionId !== subscriptionId) {
        return res.status(409).json({ message: 'This email has subscribed before. Please choose a plan from your signed-in account.' });
      }
      if (process.env.D1_TRANSPORT_SECRET) {
        const { applicationSqlDatabase } = await import('./d1/runtimeDatabase');
        const { AppleSubscriptionLedger } = await import('./services/appleSubscriptions');
        if (await new AppleSubscriptionLedger(applicationSqlDatabase).access(user.id)) {
          return res.status(409).json({ message: 'Your account already has an Apple subscription. Contact support to resolve this checkout.' });
        }
      }
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      if (subscription.customer !== customerId || subscription.metadata?.app !== (process.env.APP_SLUG || 'aitracker') ||
          subscription.metadata?.guestCheckout !== 'true' || !['active', 'trialing'].includes(subscription.status) ||
          !(await isAllowedCheckoutPriceId(subscription.items.data[0]?.price?.id))) {
        return res.status(409).json({ message: 'This checkout cannot be connected yet. Contact support.' });
      }
      if (session.customer_details?.email?.trim().toLowerCase() !== email) {
        return res.status(409).json({ message: 'Checkout email verification failed. Contact support.' });
      }
      if (user.stripeCustomerId !== customerId) await storage.updateStripeCustomerId(user.id, customerId);
      await stripe.customers.update(customerId, { metadata: { userId: String(user.id), app: process.env.APP_SLUG || 'aitracker' } });
      await stripe.subscriptions.update(subscriptionId, { metadata: { ...subscription.metadata, userId: String(user.id) } });
      await storage.updateSubscriptionStatus(user.id, subscription.status, 'premium', subscriptionId);
      if (user.stravaConnected && user.subscriptionPlan === 'free') {
        try { await storage.updateUser(user.id, { needsHistoricalBackfill: true }); }
        catch (backfillError) { console.warn('[checkout] historical backfill flag unavailable', backfillError); }
      }
      const conversionEvent = subscription.status === 'trialing' ? 'trial_started' : 'subscription_activated';
      const conversion = await recordFunnelEvent({
        event: conversionEvent,
        dedupeKey: buildFunnelDedupeKey(conversionEvent, [subscriptionId]),
        userId: user.id,
        props: {
          subscriptionId, priceId: subscription.items.data[0]?.price?.id,
          billingPeriod: billingPeriodFromInterval(subscription.items.data[0]?.price?.recurring?.interval),
          plan: 'premium', previousPlan: user.subscriptionPlan || 'free',
          source: subscription.metadata?.source || 'guest_checkout',
        },
      });
      if (conversion.recorded) {
        try {
          if (conversionEvent === 'trial_started') {
            await dripCampaignService.exitCampaignForUser(user.id, 'trial_started');
            await dripCampaignService.scheduleNextEmailForUser(user.id);
          } else {
            await dripCampaignService.onUserSubscribed(user.id);
          }
        } catch (campaignError) {
          console.warn('[checkout] post-claim lifecycle update unavailable', campaignError);
        }
      }
      const returnTo = sanitizeReturnTo(session.metadata?.returnTo);
      return res.json({ connected: true, returnTo: user.stravaConnected || daySevenPlanGoal(returnTo) ? returnTo : null });
    } catch (error) {
      console.error('[checkout] guest claim failed', error);
      return res.status(400).json({ message: 'We could not connect this checkout. Please try again or contact support.' });
    }
  });

  // Create checkout session
  app.post("/api/stripe/create-checkout-session", authenticateJWT, async (req: any, res) => {
    try {
      const { priceId, billingPeriod: requestedBillingPeriod, returnTo, source, capability, activityId, benefitKey, pendingResourceId, experimentVariant, requireIntroOffer } = req.body;
      const userId = req.user.id;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      if(process.env.D1_TRANSPORT_SECRET) {
        const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
        const {AppleSubscriptionLedger}=await import('./services/appleSubscriptions');
        if(await new AppleSubscriptionLedger(applicationSqlDatabase).access(userId)) {
          return res.status(409).json({message:'You already have an Apple subscription. Manage it in Apple subscription settings.'});
        }
      }
      // High-intent feature gates can request a billing period instead of
      // making a separate client-side products request. The server resolves
      // only the tagged Premium price; explicit price IDs remain supported by
      // the pricing page and are still allow-listed below.
      const safeBillingPeriod = requestedBillingPeriod === 'annual' ? 'annual' : 'monthly';
      const canonicalPriceId = await resolvePremiumPriceId(safeBillingPeriod);
      const resolvedPriceId = typeof priceId === 'string' && priceId
        ? priceId
        : canonicalPriceId;

      // Don't trust client-supplied priceId blindly. Allow only Premium-tagged
      // prices (env override or metadata in the Stripe catalog).
      const allowed = await isAllowedCheckoutPriceId(resolvedPriceId);
      if (!allowed) {
        console.warn('[checkout] rejected priceId not tagged as premium', { userId, priceId: resolvedPriceId, billingPeriod: safeBillingPeriod });
        return res.status(400).json({ message: 'Premium checkout is temporarily unavailable' });
      }

      const stripe = await getUncachableStripeClient();

      // Create or get Stripe customer. Email is optional: if missing,
      // Stripe Checkout collects billing email on the linked Stripe Customer.
      // Only verified account flows may attach a sign-in address.
      let customerId = user.stripeCustomerId;
      if (!customerId) {
        const customer = await stripe.customers.create({
          ...(user.email ? { email: user.email } : {}),
          metadata: { userId: String(userId) }
        });
        await storage.updateStripeCustomerId(userId, customer.id);
        customerId = customer.id;
      }

      // Quote and Checkout share the same first-time trial rule.
      const trialEligible = await isStripeTrialEligible({ ...user, stripeCustomerId: customerId }, stripe);
      if (req.body.requireTrial === true && !trialEligible) {
        return res.status(409).json({ message: 'Trial eligibility has changed. Refresh to review the current terms.' });
      }
      const checkoutPrice = await stripe.prices.retrieve(resolvedPriceId!);
      const couponId = resolvedPriceId === canonicalPriceId ? await liveIntroCoupon(safeBillingPeriod, stripe) : undefined;
      const introOffer = resolvedPriceId === canonicalPriceId && checkoutPrice.unit_amount != null
        ? webIntroOfferForPrice({ billingPeriod: safeBillingPeriod,
          regularUnitAmount: checkoutPrice.unit_amount, currency: checkoutPrice.currency,
          firstTimeSubscriber: Boolean(couponId && trialEligible && await isFirstTimeWebSubscriber({ ...user, stripeCustomerId: customerId }, stripe)),
          couponId })
        : null;
      if (requireIntroOffer === true && !introOffer) {
        return res.status(409).json({ message: 'The introductory offer is no longer available for this account. Refresh pricing to review the regular plan.' });
      }

      // Preserve the user's upgrade intent: a sanitized relative returnTo
      // path rides along on the success URL so the billing page can send
      // the user straight back to the feature they were trying to use.
      const safeReturnTo = sanitizeReturnTo(returnTo);

      // Stripe must return to the environment where checkout started. This is
      // especially important for Replit/dev testing, and avoids silently
      // dropping a runner into production after they cancel.
      const forwardedHost = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      const forwardedProto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
      const requestBaseUrl = forwardedHost && /^(https?)$/.test(forwardedProto)
        ? `${forwardedProto}://${forwardedHost}`
        : 'https://aitracker.run';
      const checkoutBaseUrl = requestBaseUrl;

      const safeCapability = typeof capability === 'string' ? capability.slice(0, 80) : 'premium';
      const attributionCookie = String(req.headers.cookie || '').split(';').map((value: string) => value.trim()).find((value: string) => value.startsWith('lifecycle_attribution='));
      let attributionToken: string | undefined;
      try { attributionToken = attributionCookie ? decodeURIComponent(attributionCookie.slice('lifecycle_attribution='.length)) : undefined; } catch { attributionToken = undefined; }
      const attribution = verifyMarketingToken(attributionToken, "attribution");
      const attributionJob = attribution && attribution.userId === userId && attribution.jobId ? await storage.getEmailJob(attribution.jobId) : undefined;
      const attributedSource = attributionJob ? `lifecycle:${attributionJob.campaign}:${attributionJob.step}` : undefined;
      const safeSource = (attributedSource || (typeof source === 'string' ? source : 'pricing')).slice(0, 80);
      const checkoutRef = crypto.randomUUID();
      const signupEmail = signupEmailStripeMetadata(await signupEmailFromCookie(req.headers.cookie, source, userId), source);
      const safeActivityId = Number.isInteger(activityId) && activityId > 0 ? activityId : undefined;
      const safeBenefitKey = isBenefitKey(benefitKey) ? benefitKey : undefined;
      const safePendingResourceId = typeof pendingResourceId === 'string' ? pendingResourceId.slice(0, 80) : undefined;
      const safeExperimentVariant = (attributionJob?.experimentVariant || (typeof experimentVariant === 'string' ? experimentVariant : undefined))?.slice(0, 80);
      const cancelPath = buildUpgradeUrl({
        source: safeSource,
        capability: safeCapability,
        activityId: safeActivityId,
        benefitKey: safeBenefitKey,
        returnTo: safeReturnTo || '/dashboard',
        pendingResourceId: safePendingResourceId,
        experimentVariant: safeExperimentVariant,
      });

      // Create checkout session
      const appSlug = process.env.APP_SLUG || 'aitracker';
      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        line_items: [{ price: resolvedPriceId!, quantity: 1 }],
        mode: 'subscription',
        ...checkoutDiscountOptions(introOffer?.couponId),
        success_url: `${checkoutBaseUrl}/billing?success=true${safeReturnTo ? `&returnTo=${encodeURIComponent(safeReturnTo)}` : ''}`,
        cancel_url: `${checkoutBaseUrl}${cancelPath}&canceled=true`,
        metadata: {
          userId: String(userId),
          app: appSlug,
          source: safeSource,
          capability: safeCapability,
          ...(introOffer ? { webIntroCampaign: 'web_intro_2026' } : {}),
          ...(safeActivityId ? { activityId: String(safeActivityId) } : {}),
          ...(safePendingResourceId ? { pendingResourceId: safePendingResourceId } : {}),
          ...(safeExperimentVariant ? { experimentVariant: safeExperimentVariant } : {}),
          ...(attributionJob?.campaign ? { lifecycleCampaign: attributionJob.campaign } : {}),
          ...(attributionJob?.step ? { lifecycleStep: attributionJob.step } : {}),
          ...(attributionJob?.campaignVersion ? { lifecycleCampaignVersion: String(attributionJob.campaignVersion) } : {}),
        },
        subscription_data: {
          ...(trialEligible ? { trial_period_days: 7 } : {}),
          metadata: {
            checkoutRef,
            app: appSlug,
            userId: String(userId),
            source: safeSource,
            capability: safeCapability,
            ...(introOffer ? { webIntroCampaign: 'web_intro_2026' } : {}),
            ...(safePendingResourceId ? { pendingResourceId: safePendingResourceId } : {}),
            ...(safeExperimentVariant ? { experimentVariant: safeExperimentVariant } : {}),
            ...(attributionJob?.campaign ? { lifecycleCampaign: attributionJob.campaign } : {}),
            ...(attributionJob?.step ? { lifecycleStep: attributionJob.step } : {}),
            ...(attributionJob?.campaignVersion ? { lifecycleCampaignVersion: String(attributionJob.campaignVersion) } : {}),
            ...signupEmail,
          }
        }
      });

      // Server-authoritative funnel event, idempotent on the session id.
      let resolvedBillingPeriod = 'unknown';
      try {
        resolvedBillingPeriod = billingPeriodFromInterval(await billingCatalog.interval(resolvedPriceId!));
      } catch {
        // leave 'unknown': analytics must not block checkout
      }
      await recordFunnelEvent({
        event: 'checkout_session_created',
        dedupeKey: buildFunnelDedupeKey('checkout_session_created', [session.id]),
        userId,
        props: {
          priceId: resolvedPriceId!,
          billingPeriod: resolvedBillingPeriod,
          trialEligible,
          introOfferApplied: Boolean(introOffer),
          checkoutRef,
          attributionSource: safeSource,
          source: typeof source === 'string' ? source.slice(0, 100) : undefined,
          capability: typeof capability === 'string' ? capability.slice(0, 100) : undefined,
          checkoutSessionId: session.id,
        },
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error('Checkout session error details:', {
        message: error.message,
        type: error.type,
        code: error.code,
        statusCode: error.statusCode,
        raw: error.raw,
        requestId: error.requestId,
        stack: error.stack
      });
      res.status(500).json({ 
        message: error.message || "Failed to create checkout session",
        code: error.code,
        type: error.type
      });
    }
  });

  // Sync the current user's subscription from Stripe directly. Used by the
  // /billing?success=true landing page so
  // the UI shows Premium immediately, even if the webhook is delayed,
  // filtered, or replayed out of order.
  app.post("/api/stripe/sync-subscription", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      if (!user.stripeCustomerId) {
        return res.json({ synced: false, reason: 'no_stripe_customer' });
      }

      const stripe = await getUncachableStripeClient();
      const subs = await stripe.subscriptions.list({
        customer: user.stripeCustomerId,
        status: 'all',
        limit: 5,
      });

      // Pick the most relevant subscription. Priority:
      //   1. Newest active/trialing/past_due (a real paying state)
      //   2. Newest non-terminal (e.g. incomplete, paused) -- avoids picking
      //      a stale `incomplete` over a real `active` one
      //   3. Newest of anything (terminal subs)
      const TERMINAL = new Set(['canceled', 'incomplete_expired', 'unpaid']);
      const ACTIVE = new Set(['active', 'trialing', 'past_due']);
      const sorted = [...subs.data].sort((a, b) => (b.created || 0) - (a.created || 0));
      const chosen =
        sorted.find(s => ACTIVE.has(s.status)) ||
        sorted.find(s => !TERMINAL.has(s.status)) ||
        sorted[0];

      if (!chosen) {
        return res.json({ synced: false, reason: 'no_subscriptions' });
      }

      const resolved = await resolvePlan(chosen);
      const previousPlan = user.subscriptionPlan || 'free';
      let planToWrite = resolved.plan;
      // Same downgrade safety as the webhook handler.
      if (
        previousPlan === 'premium' &&
        planToWrite === 'free' &&
        !TERMINAL.has(chosen.status)
      ) {
        planToWrite = 'premium';
      }

      await storage.updateStripeSubscriptionId(userId, chosen.id);
      await storage.updateSubscriptionStatus(userId, chosen.status, planToWrite);

      console.log('[sync-subscription] updated user', {
        userId,
        previousPlan,
        plan: planToWrite,
        status: chosen.status,
        source: resolved.source,
        priceId: resolved.priceId,
      });

      return res.json({
        synced: true,
        subscriptionId: chosen.id,
        status: chosen.status,
        plan: planToWrite,
        source: resolved.source,
      });
    } catch (error: any) {
      console.error('Sync subscription error:', error);
      res.status(500).json({ message: error.message || 'Failed to sync subscription' });
    }
  });

  // Get user subscription status
  app.get("/api/stripe/subscription", authenticateJWT, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const usageStats = await getUserUsageStats(req.user.id);

      res.json({
        subscriptionStatus: user.subscriptionStatus || 'free',
        subscriptionPlan: user.subscriptionPlan || 'free',
        stripeSubscriptionId: user.stripeSubscriptionId,
        trialEndsAt: user.trialEndsAt,
        subscriptionEndsAt: user.subscriptionEndsAt,
        usage: usageStats,
      });
    } catch (error: any) {
      console.error('Subscription status error:', error);
      res.status(500).json({ message: "Failed to get subscription status" });
    }
  });

  // Create customer portal session
  app.post("/api/stripe/create-portal-session", authenticateJWT, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user?.stripeCustomerId) {
        return res.status(400).json({ message: "No active subscription" });
      }

      const stripe = await getUncachableStripeClient();

      const session = await stripe.billingPortal.sessions.create({
        customer: user.stripeCustomerId,
        return_url: `https://aitracker.run/billing`
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error('Portal session error:', error);
      res.status(500).json({ message: "Failed to create portal session" });
    }
  });
  
  // Authentication routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const userData = registerSchema.parse(req.body);
      const result = await authService.register(userData);
      if (validToolOfferSource(req.body.toolSource)) await recordFunnelEvent({
        event: "tool_signup_created", userId: result.user.id, dedupeKey: `tool_signup_created:${result.user.id}`,
        props: { source: req.body.toolSource, capability: "training_history", experimentVariant: "contextual_v1" },
      });
      
      // Send welcome email to new user
      await emailService.sendWelcomeEmail(userData.email, userData.firstName);
      
      // Send notification to admin
      await emailService.sendRegistrationNotification(userData.email);
      
      // Schedule first drip email for new user (Segment A - not connected to Strava yet)
      try {
        await dripCampaignService.scheduleNextEmailForUser(result.user.id);
        console.log('New user drip email scheduled');
      } catch (campaignError) {
        console.error('Drip campaign scheduling failed:', campaignError);
      }
      
      res.json(result);
    } catch (error: any) {
      console.error('Registration error:', error);
      res.status(400).json({ message: error.message || "Failed to register user" });
    }
  });

  app.post('/api/auth/reviewer-login', async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    try {
      const {reviewerLogin}=await import('./services/reviewerAccess');
      const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
      res.json(await reviewerLogin(applicationSqlDatabase,req.body,req.ip||'unknown',credentials=>authService.login(credentials)));
    } catch(error) {
      const limited=error instanceof Error&&error.message==='REVIEW_RATE_LIMIT';
      if(limited)res.setHeader('Retry-After','600');
      res.status(limited?429:401).json({message:limited?'Too many attempts. Please retry in ten minutes.':'Reviewer sign-in failed. Check the review account credentials.'});
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const loginData = loginSchema.parse(req.body);
      const result = await authService.login(loginData);
      const reactivation = isMigrationStaging() ? { reactivated: false } : await reactivateDormantAccount(result.user.id);
      res.json({ ...result, accountReactivated: reactivation.reactivated });
    } catch (error: any) {
      // Surface a machine-readable code so the web client can switch the UI
      // (e.g. show a "Sign in with Strava" CTA on STRAVA_ONLY accounts
      // instead of a generic "invalid credentials" toast).
      if (error instanceof AuthError) {
        const status = error.code === 'STRAVA_ONLY' ? 409 : 401;
        return res.status(status).json({ message: error.message, code: error.code });
      }
      console.error('Login error:', error);
      res.status(400).json({ message: error.message || "Failed to login" });
    }
  });

  app.get("/api/auth/identity", authenticateJWT, (req: any, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ id: req.user.id });
  });

  app.get("/api/auth/user", authenticateJWT, async (req: any, res) => {
    try {
      // Loading any authenticated app screen counts as a return visit, not
      // only loading the dashboard.
      if (!isMigrationStaging()) await reactivateDormantAccount(req.user.id);
      const user = await storage.getUser(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      res.json(toClientUser(user));
    } catch (error: any) {
      console.error('Get user error:', error);
      res.status(500).json({ message: "Failed to get user" });
    }
  });

  // Get current user data (for authenticated queries)
  app.get("/api/user", authenticateJWT, async (req: any, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const user = await storage.getUser(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      res.json(toClientUser(user));
    } catch (error: any) {
      console.error('Get user error:', error);
      res.status(500).json({ message: "Failed to get user" });
    }
  });

  // Return the one-time Premium Preview. If an eligible free runner predates
  // the feature, recover it on demand from their latest stored run. The same
  // exactly-once service is shared by sync and webhook ingestion.
  app.get("/api/premium-preview", authenticateJWT, async (req: any, res) => {
    try {
      let user = await storage.getUser(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      let creationReason: string | undefined;
      if (user.stravaConnected && !hasPremiumAccess(user)) {
        const { createPremiumPreviewForUser } = await import("./services/premiumPreview");
        const result = await createPremiumPreviewForUser(user.id);
        creationReason = result.created ? "created" : result.reason;
        if (result.created || result.reason === "already_exists") {
          user = (await storage.getUser(req.user.id)) || user;
        }
      }
      const preview = (user as any).premiumPreview ?? null;
      let status: "ready" | "preparing" | "waiting_for_run" | "not_connected" | "not_eligible";
      if (preview) status = "ready";
      else if (hasPremiumAccess(user)) status = "not_eligible";
      else if (!user.stravaConnected) status = "not_connected";
      else if (user.syncStatus === "running") status = "preparing";
      else if (creationReason === "no_eligible_run") status = "waiting_for_run";
      else status = "not_eligible";
      let nextRun = null;
      const pinnedId = savedPreviewRunId(preview);
      if (pinnedId && user.stravaConnected && !hasPremiumAccess(user) && (user.subscriptionPlan ?? "free") === "free") {
        try {
          const { applicationSqlDatabase } = await import("./d1/runtimeDatabase");
          nextRun = await nextRunSummary(applicationSqlDatabase, user.id, pinnedId, preview.unitPreference ?? user.unitPreference);
        } catch {
          // Follow-up totals are optional. Never break the original free report.
          console.warn("[PremiumPreview] New run comparison unavailable");
        }
      }
      res.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      res.json({
        preview, nextRun,
        createdAt: (user as any).premiumPreviewCreatedAt ?? null,
        status,
        reason: creationReason ?? null,
      });
    } catch (error: any) {
      console.error('Get premium preview error:', error);
      res.status(500).json({ message: "Failed to get premium preview", status: "failed" });
    }
  });

  app.post("/api/premium-preview/retry", authenticateJWT, async (req: any, res) => {
    try {
      const { createPremiumPreviewForUser } = await import("./services/premiumPreview");
      const result = await createPremiumPreviewForUser(req.user.id);
      const user = await storage.getUser(req.user.id);
      const preview = (user as any)?.premiumPreview ?? null;
      const outcome = result.created ? "created" : result.reason;
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.json({
        preview,
        createdAt: (user as any)?.premiumPreviewCreatedAt ?? null,
        status: preview
          ? "ready"
          : !user?.stravaConnected
            ? "not_connected"
            : outcome === "no_eligible_run"
              ? "waiting_for_run"
              : "not_eligible",
        reason: outcome,
      });
    } catch (error: any) {
      console.error('Retry premium preview error:', error);
      res.status(500).json({ message: "Failed to prepare premium preview", status: "failed" });
    }
  });

  // Get fitness metrics (CTL/ATL/TSB chart data)
  app.get("/api/fitness/:userId", authenticateJWT, async (req: any, res) => {
    try {
      // Validate request parameters using Zod
      const paramsSchema = z.object({
        userId: z.coerce.number().int().positive(),
      });
      
      const querySchema = z.object({
        days: z.enum(["30", "90", "180"]).default("90").transform((val) => parseInt(val)),
      });
      
      const { userId } = paramsSchema.parse(req.params);
      const { days } = querySchema.parse(req.query);
      
      // Ensure user can only access their own data
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      
      // Check cache first
      const cacheKey = `fitness:${userId}:${days}`;
      const cached = getCachedResponse(cacheKey);
      if (cached) {
        return res.json(cached);
      }
      
      // Get all activities for the specified time period
      // Fitness needs summary fields only, not GPS streams, laps or polylines.
      const activities = await storage.getActivitiesByUserId(userId, days * 2, undefined, { summaryOnly: true });
      const metrics = await fitnessService.calculateFitnessMetrics(activities, days);
      
      const response = {
        metrics,
        currentForm: metrics.length > 0 ? metrics[metrics.length - 1] : null,
        interpretation: metrics.length > 0 
          ? fitnessService.getFormInterpretation(metrics[metrics.length - 1].tsb)
          : null
      };
      
      // Cache for 5 minutes, but never cache an empty result, so new users
      // whose first sync is still running get fresh data as soon as it lands.
      if (metrics.length > 0) {
        setCachedResponse(cacheKey, response);
      }
      
      res.json(response);
    } catch (error: any) {
      console.error('Get fitness metrics error:', error);
      
      // Handle Zod validation errors
      if (error.name === 'ZodError') {
        return res.status(400).json({ 
          message: "Invalid request parameters", 
          errors: error.errors 
        });
      }
      
      res.status(500).json({ message: "Failed to get fitness metrics" });
    }
  });

  // Delete user account (GDPR compliance)
  app.delete("/api/user", authenticateJWT, async (req: any, res) => {
    try {
      // Get user email before deletion for confirmation email
      const user = await storage.getUser(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const userEmail = user.email;
      const userId = req.user.id;

      // Revoke Strava OAuth before deleting so the user stops counting against
      // our app's athlete quota and we stop getting webhook events for them.
      if (user.stravaConnected && user.stravaAccessToken) {
        let token = user.stravaAccessToken;
        let ok = await stravaService.deauthorize(token);
        if (!ok && user.stravaRefreshToken) {
          try {
            const refreshed = await stravaService.refreshAccessToken(user.stravaRefreshToken);
            token = refreshed.access_token;
            ok = await stravaService.deauthorize(token);
          } catch (refreshErr) {
            console.error(`[API DELETE /api/user] Strava token refresh before deauth failed for user ${userId}:`, refreshErr);
          }
        }
        console.log(`[API DELETE /api/user] Strava deauthorize for user ${userId}: ${ok ? 'success' : 'failed (proceeding with deletion)'}`);
      }

      // Delete all user data
      await disconnectGarminForDeletion(userId);
      await storage.deleteAccount(userId);

      // Send confirmation email to user (skip if Strava-only user with no email)
      if (userEmail) {
        await emailService.sendAccountDeletionConfirmation(userEmail);
        await emailService.sendAccountDeletionNotification(userEmail, userId);
      }

      console.log(`[API DELETE /api/user] Account deleted for user ID: ${userId}, email: ${userEmail}`);
      
      res.json({ 
        success: true, 
        message: "Your account and all associated data have been permanently deleted. A confirmation email has been sent." 
      });
    } catch (error: any) {
      console.error('Delete account error:', error);
      res.status(500).json({ message: error.message || "Failed to delete account" });
    }
  });

  // Delete user account with feedback (new flow)
  app.post("/api/user/delete-with-feedback", authenticateJWT, async (req: any, res) => {
    try {
      const feedbackSchema = z.object({
        reason: z.enum(["too_expensive", "not_using", "missing_features", "found_alternative", "technical_issues", "privacy_concerns", "other"]),
        details: z.string().optional(),
      });

      const parseResult = feedbackSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid feedback data", 
          errors: parseResult.error.flatten().fieldErrors 
        });
      }

      const { reason, details } = parseResult.data;

      const user = await storage.getUser(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const userEmail = user.email;
      const userId = req.user.id;
      const subscriptionPlan = user.subscriptionPlan || "free";
      
      // Calculate account age
      const accountAgeInDays = user.createdAt 
        ? Math.floor((Date.now() - new Date(user.createdAt).getTime()) / (1000 * 60 * 60 * 24))
        : 0;

      // Store feedback before deletion
      await storage.createDeletionFeedback({
        userId,
        userEmail,
        reason,
        details: details || null,
        wasRetained: false,
        subscriptionPlan,
        accountAgeInDays,
      });

      // Revoke Strava OAuth before deleting so the user stops counting against
      // our app's athlete quota and we stop getting webhook events for them.
      if (user.stravaConnected && user.stravaAccessToken) {
        let token = user.stravaAccessToken;
        let ok = await stravaService.deauthorize(token);
        if (!ok && user.stravaRefreshToken) {
          try {
            const refreshed = await stravaService.refreshAccessToken(user.stravaRefreshToken);
            token = refreshed.access_token;
            ok = await stravaService.deauthorize(token);
          } catch (refreshErr) {
            console.error(`[API POST /api/user/delete-with-feedback] Strava token refresh before deauth failed for user ${userId}:`, refreshErr);
          }
        }
        console.log(`[API POST /api/user/delete-with-feedback] Strava deauthorize for user ${userId}: ${ok ? 'success' : 'failed (proceeding with deletion)'}`);
      }

      // Delete all user data
      await disconnectGarminForDeletion(userId);
      await storage.deleteAccount(userId);

      // Send confirmation + feedback emails (skip if Strava-only user with no email)
      if (userEmail) {
        await emailService.sendAccountDeletionConfirmation(userEmail);
        await emailService.sendAccountDeletionWithFeedback(userEmail, userId, reason, details, subscriptionPlan, accountAgeInDays);
      }

      console.log(`[API POST /api/user/delete-with-feedback] Account deleted for user ID: ${userId}, email: ${userEmail}, reason: ${reason}`);
      
      res.json({ 
        success: true, 
        message: "Your account and all associated data have been permanently deleted. A confirmation email has been sent." 
      });
    } catch (error: any) {
      console.error('Delete account with feedback error:', error);
      res.status(500).json({ message: error.message || "Failed to delete account" });
    }
  });

  app.get("/api/logout", (req, res) => {
    // Clear any server-side session data if needed
    res.redirect("/");
  });

  // Password reset endpoints
  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = z.object({ email: z.string().email() }).parse(req.body);

      // If the account was created via Strava OAuth there is no password to
      // reset: send a "sign in with Strava" reminder instead of a useless
      // password reset link. Otherwise fall through to the regular flow.
      const stravaOnly = await authService.isStravaOnlyAccount(email);
      if (stravaOnly) {
        await emailService.sendStravaLoginReminderEmail(email);
      } else {
        const resetToken = await authService.generatePasswordResetToken(email);
        if (resetToken) {
          await emailService.sendPasswordResetEmail(email, resetToken);
        }
      }

      // Always return success to prevent email enumeration
      res.json({ message: "If an account exists with that email, a sign-in link has been sent." });
    } catch (error: any) {
      console.error('Forgot password error:', error);
      res.status(400).json({ message: "Invalid email address" });
    }
  });

  // ─── Magic-link sign-in (one-tap, no password) ─────────────────────────
  // Works for both password-based and Strava-only accounts. Tokens expire
  // in 15 minutes and are signed JWTs (no DB writes needed).
  app.get("/api/coach/experience", authenticateJWT, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const snapshot = await coachExperience(req.user.id);
      return snapshot ? res.json(snapshot) : res.status(401).json({ message: "Sign in again." });
    } catch {
      return res.status(503).json({ message: "Your running data could not load. Please retry." });
    }
  });

  app.post("/api/auth/magic-link/request", async (req, res) => {
    try {
      const { email, redirect, client, signup } = z.object({
        email: z.string().email(),
        redirect: z.string().max(300).optional(),
        client: z.literal("coach").optional(),
        signup: z.boolean().optional(),
      }).parse(req.body);
      if (signup && client === "coach") {
        const {NativeSignup}=await import('./services/nativeSignup');
        const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
        await new NativeSignup(applicationSqlDatabase,(to,token)=>emailService.sendMagicLinkEmail(to,token,'https://new.aitracker.run').then(()=>undefined)).request(email);
        return res.json({message:"Check your inbox to continue."});
      }
      const safeRedirect = sanitizeReturnTo(redirect);
      const token = await authService.generateMagicLinkToken(email);
      if (token) {
        // Use the actual request origin so the link works in dev / preview
        // environments too. Falls back to https://aitracker.run inside the
        // email service if the host header is somehow missing.
        const host = req.get('host');
        const proto = req.get('x-forwarded-proto') || req.protocol;
        const baseUrl = client === "coach" ? "https://new.aitracker.run" : host ? `${proto}://${host}` : 'https://aitracker.run';
        await emailService.sendMagicLinkEmail(email, token, baseUrl, safeRedirect || undefined);
      }
      // Always return 200 to prevent email enumeration.
      res.json({ message: "If an account exists with that email, a sign-in link has been sent." });
    } catch (error: any) {
      if (error?.message === 'EMAIL_DELIVERY_FAILED') {
        console.error(JSON.stringify({event:'magic_link_delivery_failed'}));
        return res.status(503).json({message:'We could not send your sign-in link. Please try again shortly.'});
      }
      if (error?.message === 'MAGIC_LINK_EMAIL_FAILED') {
        // Existing-account sign-in must not reveal whether the address exists.
        console.error(JSON.stringify({event:'magic_link_delivery_failed'}));
        return res.json({message:'If an account exists with that email, a sign-in link has been sent.'});
      }
      console.error('Magic link request error:', error);
      res.status(400).json({ message: "Invalid email address" });
    }
  });

  app.post("/api/auth/magic-link/verify", async (req, res) => {
    try {
      const { token } = z.object({ token: z.string().min(1) }).parse(req.body);
      if (token.startsWith('email_link_')) {
        const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
        const userId=await new VerifiedAccountEmail(applicationSqlDatabase,async()=>{}).verify(token).catch(()=>null);
        if(!userId)return res.status(400).set('Cache-Control','no-store').json({message:'This email verification link has expired or was already used. Request a new link from your signed-in account.'});
        const user=await storage.getUser(userId);
        if(!user)return res.status(401).json({message:'Request a new verification link.'});
        deleteCachedByPrefix(`dashboard:${userId}:`);
        res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
        return res.json({token:authService.generateToken(user),user:{id:user.id,email:user.email},accountReactivated:false});
      }
      if (token.startsWith('signup_')) {
        const {NativeSignup}=await import('./services/nativeSignup');
        const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
        const userId=await new NativeSignup(applicationSqlDatabase,async()=>{}).verify(token);
        const user=await storage.getUser(userId);
        if(!user)return res.status(401).json({message:'Request a new sign-in link.'});
        return res.json({token:authService.generateToken(user),user:{id:user.id,email:user.email},accountReactivated:false,
          checkoutClaimProof:authService.generateCheckoutClaimProof(user)});
      }
      const result = await authService.verifyMagicLinkToken(token);
      const reactivation = await reactivateDormantAccount(result.user.id);
      res.json({ ...result, accountReactivated: reactivation.reactivated,
        checkoutClaimProof: authService.generateCheckoutClaimProof(result.user) });
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(401).json({ message: error.message, code: error.code });
      }
      console.error('Magic link verify error:', error);
      res.status(400).json({ message: error.message || "Invalid sign-in link" });
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { token, password } = z.object({ 
        token: z.string(),
        password: z.string().min(6)
      }).parse(req.body);
      
      // Reset password using token
      const success = await authService.resetPassword(token, password);
      
      if (!success) {
        return res.status(400).json({ message: "Invalid or expired reset token" });
      }
      
      res.json({ message: "Password successfully reset. You can now log in with your new password." });
    } catch (error: any) {
      console.error('Reset password error:', error);
      res.status(400).json({ message: error.message || "Failed to reset password" });
    }
  });

  // =============================================
  // Strava OAuth Login (unauthenticated: new signup / returning login)
  // =============================================

  // Step 1: redirect browser to Strava consent page
  // ?mobile=1 → after OAuth callback, redirect into the native app via the
  // `aitracker://auth-callback?token=…` deep link (used by the Expo app's
  // "Continue with Strava" flow). Without it, falls back to the normal
  // web cookie + redirect to /dashboard.
  app.get("/api/auth/strava-login", async (req, res) => {
    let clientId: string;
    try { clientId = webStravaClientId(); }
    catch { return res.status(503).json({ message: "Strava sign-in is temporarily unavailable. Please try again later." }); }
    res.set("Cache-Control", "no-store");
    const origin = `${req.protocol}://${req.get('host')}`;
    const redirectUri = `${origin}/auth/strava/login/callback`;
    // Generate a cryptographically secure random state to prevent CSRF.
    // Encode the mobile flag into the state itself so the callback can
    // recognise it without trusting a separate cookie (mobile browsers
    // launched from the app may not share cookies cleanly).
    const { randomBytes } = await import('crypto');
    const isMobile = req.query.mobile === '1';
    const prefix = isMobile ? 'strava_login_m_' : 'strava_login_';
    const state = `${prefix}${randomBytes(16).toString('hex')}`;
    res.cookie('strava_oauth_state', state, { maxAge: 300000, httpOnly: true, sameSite: 'lax', path: '/' });
    const safeRedirect = sanitizeReturnTo(req.query.redirect);
    if (safeRedirect) {
      res.cookie('strava_oauth_redirect', encodeURIComponent(safeRedirect), { maxAge: 300000, httpOnly: true, sameSite: 'lax', path: '/' });
    }
    const stravaUrl = `https://www.strava.com/oauth/authorize?client_id=${clientId}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&approval_prompt=auto&scope=read,activity:read_all&state=${encodeURIComponent(state)}`;
    res.redirect(stravaUrl);
  });

  // Step 2: Strava redirects back here with ?code=...
  app.get("/auth/strava/login/callback", async (req, res) => {
    try {
      const { code, error: stravaError, state } = req.query;

      // Validate state to prevent CSRF (fail-closed: reject if cookie absent or mismatch)
      const rawCookies = req.headers.cookie || '';
      const expectedState = rawCookies.split(';')
        .map(c => c.trim())
        .find(c => c.startsWith('strava_oauth_state='))
        ?.split('=').slice(1).join('=');
      const redirectCookie = rawCookies.split(';')
        .map(c => c.trim())
        .find(c => c.startsWith('strava_oauth_redirect='))
        ?.split('=').slice(1).join('=');
      const requestedRedirect = sanitizeReturnTo(redirectCookie ? decodeURIComponent(redirectCookie) : undefined);
      if (!expectedState || !state || state !== expectedState) {
        return res.redirect("/auth?error=strava_failed");
      }
      // Clear the state cookie
      res.cookie('strava_oauth_state', '', { maxAge: 0, path: '/', sameSite: 'lax' });
      res.cookie('strava_oauth_redirect', '', { maxAge: 0, path: '/', sameSite: 'lax' });

      // Mobile flag was encoded into the state prefix in step 1: extract it
      // before the success/error branches so both can redirect appropriately.
      const isMobile = typeof state === 'string' && state.startsWith('strava_login_m_');
      const mobileScheme = 'aitracker://auth-callback';

      if (stravaError || !code) {
        if (isMobile) {
          return res.redirect(`${mobileScheme}?error=strava_denied`);
        }
        return res.redirect("/auth?error=strava_denied"+(requestedRedirect?"&redirect="+encodeURIComponent(requestedRedirect):""));
      }

      // Exchange code for tokens
      const tokenData = await stravaService.exchangeCodeForTokens(code as string);

      // Fetch full athlete profile from Strava API (token exchange payload may be partial)
      const athleteResponse = await fetch('https://www.strava.com/api/v3/athlete', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const athleteProfile = athleteResponse.ok ? await athleteResponse.json() : tokenData.athlete;

      const athleteId = (athleteProfile.id || tokenData.athlete.id).toString();
      const firstName = athleteProfile.firstname || tokenData.athlete.firstname || "";
      const lastName = athleteProfile.lastname || tokenData.athlete.lastname || "";

      // Look for existing user by Strava athlete ID
      const existingUser = await storage.getUserByStravaAthleteId(athleteId);

      if (existingUser) {
        // Returning user: refresh their tokens and log in
        await storage.updateUser(existingUser.id, {
          stravaAccessToken: tokenData.access_token,
          stravaRefreshToken: tokenData.refresh_token,
          stravaConnected: true,
        });
        await reactivateDormantAccount(existingUser.id);
        const token = authService.generateToken(existingUser);
        if (isMobile) {
          // Hand the JWT back to the native app via custom-scheme deep link.
          // Custom schemes can't share cookies, so the token rides the URL:
          // it's a 7-day JWT that only the registered Expo app will receive.
          return res.redirect(`${mobileScheme}?token=${encodeURIComponent(token)}`);
        }
        // Pass JWT via short-lived cookie to avoid token in URL (security)
        res.cookie('_sta', token, { maxAge: 60000, path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
        return res.redirect(requestedRedirect || '/dashboard?strava_login=success');
      }

      // New user: create account silently, no email or password required.
      // New Strava signups go through the onboarding wizard and start the
      // 7-day PAID trial (credit card required) via Stripe checkout.
      const newUser = await storage.createUser({
        firstName,
        lastName,
        stravaAthleteId: athleteId,
        stravaAccessToken: tokenData.access_token,
        stravaRefreshToken: tokenData.refresh_token,
        stravaConnected: true,
        subscriptionPlan: 'free',
      });

      const toolSource = requestedRedirect ? new URL(requestedRedirect, "https://aitracker.run").searchParams.get("fromTool") : null;
      if (validToolOfferSource(toolSource)) await recordFunnelEvent({
        event: "tool_signup_created", userId: newUser.id, dedupeKey: `tool_signup_created:${newUser.id}`,
        props: { source: toolSource, capability: "training_history", experimentVariant: "contextual_v1" },
      });
      // Enqueue initial Strava sync. New accounts default to 'free', so cap
      // the very first pull at 20 activities: they can upgrade to expand it.
      try {
        const initialCap = getInitialSyncCap(
          newUser.subscriptionPlan ?? null,
          newUser.subscriptionStatus ?? null,
          200
        );
        await jobQueue.addJob(createListActivitiesJob(newUser.id, 1, 200, initialCap));
        console.log(`[StravaLogin] Queued initial sync for new user ${newUser.id} (cap=${initialCap})`);
      } catch (syncError) {
        console.error('[StravaLogin] Failed to queue sync:', syncError);
      }

      // Trigger drip campaign enrollment
      try {
        await dripCampaignService.onStravaConnected(newUser.id);
      } catch (campaignError) {
        console.error('[StravaLogin] Drip campaign error:', campaignError);
      }

      // Notify admin of the new Strava signup (non-blocking)
      try {
        await emailService.sendStravaSignupNotification({
          userId: newUser.id,
          firstName: newUser.firstName,
          lastName: newUser.lastName,
          stravaAthleteId: athleteId,
        });
      } catch (notifyError) {
        console.error('[StravaLogin] Admin notification error:', notifyError);
      }

      const token = authService.generateToken(newUser);
      if (isMobile) {
        // Native sign-up via Strava: same deep-link handoff as returning user.
        return res.redirect(`${mobileScheme}?token=${encodeURIComponent(token)}&new=1`);
      }
      // Pass JWT via short-lived cookie to avoid token in URL (security)
      res.cookie('_sta', token, { maxAge: 60000, path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
      return res.redirect(requestedRedirect || '/dashboard?welcome=1');
    } catch (error: any) {
      console.error('[StravaLogin] Callback error:', error);
      const isMobile =
        typeof req.query.state === 'string' && req.query.state.startsWith('strava_login_m_');
      if (isMobile) {
        return res.redirect('aitracker://auth-callback?error=strava_failed');
      }
      res.redirect("/auth?error=strava_failed");
    }
  });

  // No email is attached, or marketing consent applied, until mailbox verification.
  app.post("/api/auth/add-email", authenticateJWT, async (req: any, res) => {
    try {
      const { email, marketingConsent, returnTo } = z.object({ email: z.string().email(), marketingConsent: z.boolean().optional(), returnTo: z.string().optional() }).parse(req.body);
      const userId = req.user.id;

      const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
      const destination = sanitizeReturnTo(returnTo) ?? undefined;
      await new VerifiedAccountEmail(applicationSqlDatabase,(to,token)=>emailService.sendAccountEmailVerification(to,token,destination)).request(userId,email,marketingConsent===true);
      res.set('Cache-Control','no-store');
      res.status(202).json({verificationRequired:true,message:'Check your inbox. Verify the link to add this email to your account.'});
    } catch (error: any) {
      const code=error instanceof Error?error.message:'';
      console.error(JSON.stringify({event:'account_email_request_failed',code:['EMAIL_RATE_LIMIT','EMAIL_DELIVERY_FAILED','EMAIL_IN_USE','EMAIL_ALREADY_SET'].includes(code)?code:'invalid_request'}));
      const status=code==='EMAIL_DELIVERY_FAILED'?503:code==='EMAIL_RATE_LIMIT'?429:code==='EMAIL_IN_USE'?409:400;
      res.status(status).json({message:code==='EMAIL_IN_USE'?'That email belongs to another account. Sign in to it instead; accounts are not merged.':code==='EMAIL_RATE_LIMIT'?'Please wait a minute before requesting another link.':code==='EMAIL_DELIVERY_FAILED'?'The verification email could not be sent. Please try again.':'Could not request verification. Check the email and try again.'});
    }
  });

  // =============================================
  // Mobile Auth Endpoints (for iOS/Android apps)
  // =============================================

  // Mobile login - returns access token and refresh token
  app.post("/api/mobile/login", async (req, res) => {
    try {
      const { email, password, deviceName, deviceId } = z.object({
        email: z.string().email(),
        password: z.string().min(6),
        deviceName: z.string().optional(),
        deviceId: z.string().optional(),
      }).parse(req.body);
      
      // Verify credentials using existing auth service
      const result = await authService.login({ email, password });
      await reactivateDormantAccount(result.user.id);
      
      // Get full user data from storage for complete mobile response
      const fullUser = await storage.getUser(result.user.id);
      if (!fullUser) {
        return res.status(401).json({ message: "User not found" });
      }
      
      // Create refresh token for mobile session
      const refreshTokenData = await storage.createRefreshToken(
        result.user.id,
        deviceName,
        deviceId
      );
      
      res.json({
        accessToken: result.token,
        refreshToken: refreshTokenData.rawToken,
        expiresIn: 900, // 15 minutes in seconds
        refreshExpiresAt: refreshTokenData.expiresAt.toISOString(),
        user: {
          id: fullUser.id,
          email: fullUser.email,
          firstName: fullUser.firstName,
          lastName: fullUser.lastName,
          username: fullUser.username,
          unitPreference: fullUser.unitPreference,
          stravaConnected: fullUser.stravaConnected,
        }
      });
    } catch (error: any) {
      console.error('Mobile login error:', error);
      res.status(401).json({ message: error.message || "Invalid credentials" });
    }
  });

  // Mobile token refresh - exchange refresh token for new access token
  app.post("/api/mobile/refresh", async (req, res) => {
    try {
      const { refreshToken } = z.object({
        refreshToken: z.string(),
      }).parse(req.body);
      
      // Validate refresh token
      const validation = await storage.validateRefreshToken(refreshToken);
      
      if (!validation.valid || !validation.userId || !validation.tokenId) {
        return res.status(401).json({ message: "Invalid or expired refresh token" });
      }
      
      // Get user and generate new access token
      const user = await storage.getUser(validation.userId);
      if (!user) {
        return res.status(401).json({ message: "User not found" });
      }
      
      // Generate new access token
      const newAccessToken = await authService.generateToken(user);
      
      // Update refresh token last used timestamp
      await storage.updateRefreshTokenLastUsed(validation.tokenId);
      
      res.json({
        accessToken: newAccessToken,
        expiresIn: 900, // 15 minutes in seconds
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          username: user.username,
          unitPreference: user.unitPreference,
          stravaConnected: user.stravaConnected,
        }
      });
    } catch (error: any) {
      console.error('Mobile refresh error:', error);
      res.status(401).json({ message: "Failed to refresh token" });
    }
  });

  // Mobile logout - revoke refresh token
  app.post("/api/mobile/logout", async (req, res) => {
    try {
      const { refreshToken } = z.object({
        refreshToken: z.string(),
      }).parse(req.body);
      
      // Validate and get token ID
      const validation = await storage.validateRefreshToken(refreshToken);
      
      if (validation.valid && validation.tokenId) {
        await storage.revokeRefreshToken(validation.tokenId);
      }
      
      // Always return success (don't reveal if token was valid)
      res.json({ success: true, message: "Logged out successfully" });
    } catch (error: any) {
      console.error('Mobile logout error:', error);
      res.json({ success: true, message: "Logged out successfully" });
    }
  });

  // Get current user profile and settings (mobile-optimized)
  app.get("/api/me", authenticateJWT, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Return user profile without sensitive data
      res.json({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        username: user.username,
        unitPreference: user.unitPreference,
        stravaConnected: user.stravaConnected,
        stravaAthleteId: user.stravaAthleteId,
        subscriptionPlan: user.subscriptionPlan,
        subscriptionStatus: user.subscriptionStatus,
        lastSyncAt: user.lastSyncAt,
        createdAt: user.createdAt,
      });
    } catch (error: any) {
      console.error('Get /api/me error:', error);
      res.status(500).json({ message: "Failed to get user profile" });
    }
  });

  // Get active mobile sessions for current user
  app.get("/api/mobile/sessions", authenticateJWT, async (req: any, res) => {
    try {
      const sessions = await storage.getActiveRefreshTokens(req.user.id);
      res.json(sessions);
    } catch (error: any) {
      console.error('Get sessions error:', error);
      res.status(500).json({ message: "Failed to get sessions" });
    }
  });

  // Revoke all mobile sessions (logout everywhere)
  app.post("/api/mobile/logout-all", authenticateJWT, async (req: any, res) => {
    try {
      await storage.revokeAllUserRefreshTokens(req.user.id);
      res.json({ success: true, message: "All sessions logged out" });
    } catch (error: any) {
      console.error('Logout all error:', error);
      res.status(500).json({ message: "Failed to logout all sessions" });
    }
  });

  // Feedback endpoint
  app.post("/api/feedback", authenticateJWT, async (req: any, res) => {
    try {
      const feedbackData = insertFeedbackSchema.parse(req.body);
      
      // Create feedback in database
      const feedback = await storage.createFeedback(feedbackData);
      
      // Send email notification
      await emailService.sendFeedbackNotification(
        feedbackData.type,
        feedbackData.title,
        feedbackData.description,
        feedbackData.userEmail || 'Unknown'
      );
      
      res.json({ success: true, message: "Feedback submitted successfully" });
    } catch (error: any) {
      console.error('Feedback error:', error);
      res.status(500).json({ message: "Failed to submit feedback" });
    }
  });

  // Goal endpoints
  app.get("/api/goals/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const { status } = req.query;
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      
      if (req.user.id !== userId) return res.status(403).json({ message: 'Access denied' });
      const goals = await storage.getGoalsByUserId(req.user.id, status as string);
      res.json(goals);
    } catch (error: any) {
      console.error('Get goals error:', error);
      res.status(500).json({ message: "Failed to get goals" });
    }
  });

  app.post("/api/goals", authenticateJWT, async (req: any, res) => {
    try {
      const goalData = insertGoalSchema.parse({ ...req.body, userId: req.user.id });
      const goal = await storage.createGoal(goalData);
      res.json(goal);
    } catch (error: any) {
      console.error('Create goal error:', error);
      res.status(400).json({ message: error.message || "Failed to create goal" });
    }
  });

  app.patch("/api/goals/:id/complete", authenticateJWT, async (req: any, res) => {
    try {
      const goalId = parseInt(req.params.id);
      
      if (isNaN(goalId)) {
        return res.status(400).json({ message: "Invalid goal ID" });
      }
      
      const goal = await storage.completeGoal(goalId, req.user.id);
      if (!goal) {
        return res.status(404).json({ message: "Goal not found" });
      }
      
      res.json(goal);
    } catch (error: any) {
      console.error('Complete goal error:', error);
      res.status(500).json({ message: "Failed to complete goal" });
    }
  });

  app.delete("/api/goals/:id", authenticateJWT, async (req: any, res) => {
    try {
      const goalId = parseInt(req.params.id);
      
      if (isNaN(goalId)) {
        return res.status(400).json({ message: "Invalid goal ID" });
      }
      
      await storage.deleteGoal(goalId, req.user.id);
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete goal error:', error);
      res.status(500).json({ message: "Failed to delete goal" });
    }
  });

  // Strava OAuth
  app.post("/api/strava/connect", authenticateJWT, async (req: any, res) => {
    try {
      const { code } = req.body;
      const userId = req.user.id;
      if (req.body.userId !== undefined && Number(req.body.userId) !== userId) {
        return res.status(403).json({ message: 'Access denied' });
      }
      
      if (!code || !userId) {
        return res.status(400).json({ message: "Code and userId are required" });
      }

      const tokenData = await stravaService.exchangeCodeForTokens(code);
      
      await storage.updateUser(userId, {
        stravaAccessToken: tokenData.access_token,
        stravaRefreshToken: tokenData.refresh_token,
        stravaAthleteId: tokenData.athlete.id.toString(),
        stravaConnected: true,
      });

      // Trigger drip campaign for Strava connection
      try {
        await dripCampaignService.onStravaConnected(userId);
        console.log('Drip campaign triggered for Strava connection');
      } catch (campaignError) {
        console.error('Drip campaign trigger failed:', campaignError);
      }

      // Auto-sync activities and generate insights after connecting.
      // Free users get a one-time pull of their last 20 activities; paid/trialing users get 50.
      try {
        const connectedUser = await storage.getUser(userId);
        const initialCap = getInitialSyncCap(
          connectedUser?.subscriptionPlan ?? null,
          connectedUser?.subscriptionStatus ?? null,
          50
        );
        await stravaService.syncActivitiesForUser(userId, initialCap);
        console.log('Auto-sync completed after Strava connection');
        
        // Generate AI insights after sync
        try {
          await aiService.generateInsights(userId);
          console.log('AI insights generated after Strava connection');
        } catch (insightError) {
          console.error('AI insight generation failed after connection:', insightError);
        }
      } catch (syncError) {
        console.error('Auto-sync failed after Strava connection:', syncError);
        // Don't fail the connection if sync fails
      }

      res.json({ success: true, autoSyncCompleted: true });
    } catch (error) {
      console.error('Strava connection error:', error);
      res.status(500).json({ message: "Failed to connect to Strava" });
    }
  });

  // Strava Webhook Verification (GET request from Strava to verify subscription)
  app.get("/api/strava/webhook", async (req, res) => {
    try {
      const mode = req.query["hub.mode"] as string;
      const challenge = req.query["hub.challenge"] as string;
      const verifyToken = req.query["hub.verify_token"] as string;

      const result = await stravaWebhookService.verifySubscription(mode, challenge, verifyToken);
      
      if (result.valid && result.challenge) {
        console.log("[Strava Webhook] Verification successful");
        return res.json({ "hub.challenge": result.challenge });
      }
      
      console.log("[Strava Webhook] Verification failed");
      return res.status(403).json({ error: "Verification failed" });
    } catch (error) {
      console.error("[Strava Webhook] Verification error:", error);
      return res.status(500).json({ error: "Verification error" });
    }
  });

  // Strava Webhook Events (POST request when activities happen)
  app.post("/api/strava/webhook", async (req, res) => {
    const body = req.body;
    if (isCloudflareRuntime()) {
      const event = parseStravaEvent(body, process.env.STRAVA_SUBSCRIPTION_ID);
      if (!event) return res.status(400).json({ error: 'Invalid event' });
      try {
        const runner = await storage.getUserByStravaId(String(event.owner_id));
        if (runner?.stravaConnected) {
          await jobQueue.addJob({ type: 'STRAVA_WEBHOOK', userId: runner.id, data: event,
            priority: 1, scheduledAt: new Date(), maxAttempts: 5 }, stravaEventJobId(event));
        }
        return res.status(200).send('EVENT_RECEIVED');
      } catch { return res.status(503).json({ error: 'Please retry delivery' }); }
    }
    console.log("[Strava Webhook] Received event:", JSON.stringify(body));
    res.status(200).send("EVENT_RECEIVED");

    setImmediate(async () => {
      let logId: number | null = null;
      try {
        const [logEntry] = await db.insert(stravaWebhookLogs).values({
          eventType: body.aspect_type || "unknown",
          objectType: body.object_type || "unknown",
          objectId: String(body.object_id || ""),
          athleteId: String(body.owner_id || ""),
          subscriptionId: body.subscription_id || null,
          status: "received",
          rawPayload: JSON.stringify(body),
        }).returning({ id: stravaWebhookLogs.id });
        logId = logEntry.id;
      } catch (logError) {
        console.error("[Strava Webhook] Failed to log event to DB:", logError);
      }

      try {
        const result = await stravaWebhookService.handleEvent(body);
        if (logId) {
          const status = result.startsWith("error:") ? "failed" : result === "email_sent" ? "processed" : "skipped";
          await db.update(stravaWebhookLogs)
            .set({ status, errorMessage: result, processedAt: new Date() })
            .where(eq(stravaWebhookLogs.id, logId));
        }
      } catch (error) {
        console.error("[Strava Webhook] Event processing error:", error);
        if (logId) {
          await db.update(stravaWebhookLogs)
            .set({ status: "failed", errorMessage: String(error), processedAt: new Date() })
            .where(eq(stravaWebhookLogs.id, logId));
        }
      }
    });
  });

  app.get("/api/notifications/unsubscribe", async (req, res) => {
    try {
      const token = req.query.token as string;
      if (!token) {
        return res.status(400).send("<html><body><h2>Invalid unsubscribe link.</h2></body></html>");
      }

      const userId = stravaWebhookService.verifyUnsubscribeToken(token);
      if (!userId) {
        return res.status(400).send("<html><body><h2>Invalid or expired unsubscribe link.</h2></body></html>");
      }

      await storage.updateUser(userId, { notifyPostRun: false });
      console.log(`[Notifications] User ${userId} unsubscribed from post-run emails via one-click link`);

      res.send(`
        <html>
          <head><title>Unsubscribed | RunAnalytics</title></head>
          <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 500px; margin: 80px auto; text-align: center; padding: 20px;">
            <h1 style="color: #2c3e50;">You've been unsubscribed</h1>
            <p style="color: #666; font-size: 16px; line-height: 1.6;">You will no longer receive post-run analysis emails from RunAnalytics.</p>
            <p style="color: #999; font-size: 14px; margin-top: 20px;">You can re-enable these notifications anytime in your <a href="https://aitracker.run/settings" style="color: #FC5200;">account settings</a>.</p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("[Notifications] Unsubscribe error:", error);
      res.status(500).send("<html><body><h2>Something went wrong. Please try again.</h2></body></html>");
    }
  });

  app.get("/api/notifications/unsubscribe-weekly", async (req, res) => {
    try {
      const token = req.query.token as string;
      if (!token) {
        return res.status(400).send("<html><body><h2>Invalid unsubscribe link.</h2></body></html>");
      }

      const userId = stravaWebhookService.verifyWeeklyUnsubscribeToken(token);
      if (!userId) {
        return res.status(400).send("<html><body><h2>Invalid or expired unsubscribe link.</h2></body></html>");
      }

      await storage.updateUser(userId, { coachNotifyWeeklySummary: false });
      console.log(`[Notifications] User ${userId} unsubscribed from weekly summary emails`);

      res.send(`
        <html>
          <head><title>Unsubscribed | RunAnalytics</title></head>
          <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 500px; margin: 80px auto; text-align: center; padding: 20px;">
            <h1 style="color: #2c3e50;">You've been unsubscribed</h1>
            <p style="color: #666; font-size: 16px; line-height: 1.6;">You will no longer receive weekly running summary emails from RunAnalytics.</p>
            <p style="color: #999; font-size: 14px; margin-top: 20px;">You can re-enable these anytime in your <a href="https://aitracker.run/settings" style="color: #FC5200;">account settings</a>.</p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("[Notifications] Weekly unsubscribe error:", error);
      res.status(500).send("<html><body><h2>Something went wrong. Please try again.</h2></body></html>");
    }
  });

  // Admin: send weekly summary emails to all opted-in users
  app.post("/api/admin/send-weekly-summaries", authenticateAdmin, async (req: any, res) => {
    try {
      let refDate: Date | undefined;
      if (req.query.date) {
        const d = new Date(req.query.date as string);
        if (isNaN(d.getTime())) {
          return res.status(400).json({ message: "Invalid date parameter" });
        }
        refDate = d;
      }
      const result = await sendWeeklySummaries(refDate);
      res.json({ success: true, ...result });
    } catch (error: any) {
      console.error("[WeeklySummary] Admin send failed:", error);
      res.status(500).json({ message: error.message || "Failed to send weekly summaries" });
    }
  });

  // Create short-lived SSE nonces for sync
  const sseNonces = new Map<string, { userId: number; maxActivities: number; expiresAt: number }>();
  
  app.post("/api/strava/sync/:userId/start-stream", authenticateJWT, async (req: any, res) => {
    const userId = parseInt(req.params.userId);
    let maxActivities = parseInt(req.body?.maxActivities) || 50;
    
    if (isNaN(userId) || req.user.id !== userId) {
      return res.status(403).json({ message: "Access denied" });
    }
    
    // Check subscription for extended activity sync
    const user = await storage.getUser(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Free users get exactly one Strava sync. After that, block until they upgrade.
    if (!canSyncFromStrava(user)) {
      return res.status(402).json({
        code: 'TRIAL_REQUIRED',
        message: "You've already used your one free Strava sync. Start a free Premium trial to keep syncing new activities.",
      });
    }

    // Free users are capped to 20 activities on their initial (and only) sync.
    if (!isPaidPlan(user.subscriptionPlan ?? null, user.subscriptionStatus ?? null)) {
      maxActivities = Math.min(maxActivities, RATE_LIMITS.FREE_ACTIVITY_LIMIT);
    }

    // Clamp maxActivities to prevent abuse (500 max with queue-based rate limiting)
    maxActivities = Math.max(1, Math.min(500, maxActivities));
    
    // Generate cryptographically random nonce (NOT a JWT)
    const crypto = await import('crypto');
    const nonce = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
    
    sseNonces.set(nonce, { userId, maxActivities, expiresAt });
    
    // Clean up expired nonces
    for (const [n, data] of Array.from(sseNonces.entries())) {
      if (data.expiresAt < Date.now()) {
        sseNonces.delete(n);
      }
    }
    
    res.json({ sseNonce: nonce });
  });

  // Sync activities from Strava with SSE progress
  app.get("/api/strava/sync/:userId/stream", async (req: any, res) => {
    const userId = parseInt(req.params.userId);
    const nonce = req.query.nonce as string;
    
    if (isNaN(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }
    
    // Validate single-use nonce (cannot be used for other API calls)
    const nonceData = sseNonces.get(nonce);
    if (!nonceData || nonceData.userId !== userId || nonceData.expiresAt < Date.now()) {
      return res.status(401).json({ message: "Invalid or expired sync session" });
    }
    
    // Consume the single-use nonce immediately
    sseNonces.delete(nonce);
    
    const maxActivities = nonceData.maxActivities;

    // Set headers for SSE
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable buffering for nginx
    
    // Send initial connection confirmation
    res.write(': connected\n\n');
    
    // Keep-alive ping every 15 seconds to prevent timeout
    const keepAliveInterval = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 15000);
    
    // Clean up on client disconnect or any connection close
    const cleanup = () => {
      clearInterval(keepAliveInterval);
    };
    
    req.on('close', cleanup);
    res.on('close', cleanup);
    
    // Progress callback
    const onProgress = (current: number, total: number, activityName: string) => {
      res.write(`data: ${JSON.stringify({ current, total, activityName })}\n\n`);
    };
    
    try {
      // Start sync with progress callback
      const result = await stravaService.syncActivitiesForUser(userId, maxActivities, onProgress);
      
      // Send completion event
      res.write(`data: ${JSON.stringify({ 
        type: 'complete', 
        syncedCount: result.syncedCount,
        totalActivities: result.totalActivities 
      })}\n\n`);
      
      // Auto-generate AI insights after sync if there were new activities
      if (result.syncedCount > 0) {
        try {
          res.write(`data: ${JSON.stringify({ type: 'insights', message: 'Generating insights...' })}\n\n`);
          await aiService.generateInsights(userId);
          res.write(`data: ${JSON.stringify({ type: 'insights_complete', message: 'Insights generated' })}\n\n`);
        } catch (insightError) {
          console.error('AI insight generation failed after sync:', insightError);
        }
        
        // Invalidate cache for user's dashboard and chart data since new data was synced
        deleteCachedByPrefix(`dashboard:${userId}:`);
        deleteCachedResponse(`chart:${userId}:30days`);
        console.log(`Cache invalidated for user ${userId} after SSE sync with ${result.syncedCount} new activities`);
      }
      
      cleanup();
      res.end();
    } catch (error: any) {
      console.error('Sync error:', error);
      res.write(`data: ${JSON.stringify({ type: 'error', message: error.message || 'Failed to sync activities' })}\n\n`);
      cleanup();
      res.end();
    }
  });

  // Sync activities from Strava (legacy endpoint)
  app.post("/api/strava/sync/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      let maxActivities = req.body?.maxActivities || 50; // Default to 50 for dashboard
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Ownership check: prevent authenticated users from triggering syncs on other accounts.
      if (req.user?.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const syncUser = await storage.getUser(userId);
      if (!syncUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Free users get exactly one Strava sync. After that, block until they upgrade.
      if (!canSyncFromStrava(syncUser)) {
        return res.status(402).json({
          code: 'TRIAL_REQUIRED',
          message: "You've already used your one free Strava sync. Start a free Premium trial to keep syncing new activities.",
        });
      }

      // Free users are capped to 20 activities on their initial (and only) sync.
      if (!isPaidPlan(syncUser.subscriptionPlan ?? null, syncUser.subscriptionStatus ?? null)) {
        maxActivities = Math.min(maxActivities, RATE_LIMITS.FREE_ACTIVITY_LIMIT);
      }

      const result = await stravaService.syncActivitiesForUser(userId, maxActivities);
      
      // Auto-generate AI insights after sync if new activities were synced
      if (result.syncedCount > 0) {
        try {
          await aiService.generateInsights(userId);
          console.log('AI insights generated after sync');
        } catch (insightError) {
          console.error('AI insight generation failed after sync:', insightError);
        }
        
        // Invalidate cache for user's dashboard and chart data since new data was synced
        deleteCachedByPrefix(`dashboard:${userId}:`);
        deleteCachedResponse(`chart:${userId}:30days`);
        console.log(`Cache invalidated for user ${userId} after legacy sync with ${result.syncedCount} new activities`);
      }
      
      res.json({ success: true });
    } catch (error: any) {
      console.error('Sync error:', error);
      res.status(500).json({ message: error.message || "Failed to sync activities" });
    }
  });

  // Get user dashboard data
  app.get("/api/dashboard/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Security check: ensure user can only access their own dashboard
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied: cannot access another user's dashboard" });
      }

      // Bind cache and calculations to one calendar clock reading. A response
      // produced before midnight can never leak into a new dashboard day.
      const calendarPeriods = getDashboardCalendarPeriods();
      const cacheKey = `dashboard:${userId}:${calendarPeriods.cachePartition}`;
      const cachedData = getCachedResponse(cacheKey);
      if (cachedData) {
        // Prevent browser caching with 304 responses
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.set('Pragma', 'no-cache');
        return res.json(cachedData);
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Auto-trigger historical Strava backfill for users who just upgraded
      // from free → paid. Flag is set in the Stripe webhook; cleared here so
      // it only runs once per upgrade. Safe to enqueue on the dashboard hit
      // because the LIST_ACTIVITIES job dedupes existing strava IDs.
      if (
        user.needsHistoricalBackfill &&
        user.stravaConnected &&
        isPaidPlan(user.subscriptionPlan ?? null, user.subscriptionStatus ?? null)
      ) {
        try {
          await storage.updateUser(user.id, { needsHistoricalBackfill: false });
          await jobQueue.addJob(createListActivitiesJob(user.id, 1, 200, 500));
          console.log(`[Dashboard] Auto-enqueued historical Strava backfill for user ${user.id}`);
        } catch (backfillErr) {
          console.error(`[Dashboard] Failed to enqueue backfill for user ${user.id}:`, backfillErr);
        }
      }

      // Get sync state to determine insights status
      const syncState = await storage.getSyncState(userId);

      // Dashboard widget always shows the most-recent 10 runs. For free
      // users, webhook-ingested activities are hidden (lockedForFree):
      // they're surfaced only via the post-run email link → blurred
      // detail page with upgrade CTA.
      const dashUserForCap = await storage.getUser(userId);
      const { isPaidPlan: dashIsPaidPlanFn } = await import("./rateLimits");
      const dashIsPaidUser = dashIsPaidPlanFn(dashUserForCap?.subscriptionPlan ?? null, dashUserForCap?.subscriptionStatus ?? null);
      const activities = await storage.getActivitiesByUserId(userId, 10, undefined, { excludeLockedForFree: !dashIsPaidUser });
      
      const insights = await storage.getAIInsightsByUserId(userId);
      
      // OPTIMIZATION: Only fetch activities from last 3 months instead of all activities
      // This filters at the DATABASE level for maximum performance
      const { threeMonthsAgo } = calendarPeriods;

      // Calendar totals must not inherit the activity-list pagination or
      // entitlement cap. A card labelled "this month" must include every
      // eligible imported run in that month, even when the list view shows a
      // smaller recent subset. Locked free-tier webhook rows remain excluded.
      const recentActivities = await storage.getActivitiesByUserId(userId, 500, threeMonthsAgo, { excludeLockedForFree: !dashIsPaidUser });
      
      // Filter to running activities only for stats (exclude walks, weight training, etc.)
      const runningActivities = recentActivities.filter(a => RUNNING_ACTIVITY_TYPES.includes(a.type));
      
      // Calendar labels must describe the actual current period. Invalid,
      // future-dated, and previous-month rows are excluded from current totals.
      const partitionedActivities = partitionDashboardActivities(runningActivities, calendarPeriods);
      const thisMonthActivities = partitionedActivities.thisMonth;
      // Compare month-to-date with the same elapsed portion of last month,
      // rather than comparing a partial current month with a complete month.
      const lastMonthComparisonEnd = getLastMonthComparisonEnd(calendarPeriods);
      const lastMonthActivities = partitionedActivities.lastMonth.filter((activity) =>
        new Date(activity.startDate).getTime() <= lastMonthComparisonEnd.getTime()
      );
      const thisWeekActivities = partitionedActivities.thisWeek;
      const lastWeekActivities = partitionedActivities.lastWeek;
      
      // Calculate this month stats
      const totalDistance = thisMonthActivities.reduce((sum, a) => sum + a.distance, 0);
      const totalTime = thisMonthActivities.reduce((sum, a) => sum + a.movingTime, 0);
      const avgPace = totalDistance > 0 ? (totalTime / 60) / (totalDistance / 1000) : 0;
      const totalActivities = thisMonthActivities.length;
      
      // Calculate last month stats for comparison
      const lastMonthDistance = lastMonthActivities.reduce((sum, a) => sum + a.distance, 0);
      const lastMonthTime = lastMonthActivities.reduce((sum, a) => sum + a.movingTime, 0);
      const lastMonthAvgPace = lastMonthDistance > 0 ? (lastMonthTime / 60) / (lastMonthDistance / 1000) : 0;
      const lastMonthActivitiesCount = lastMonthActivities.length;
      
      // Calculate this week stats
      const thisWeekDistance = thisWeekActivities.reduce((sum, a) => sum + a.distance, 0);
      const thisWeekTime = thisWeekActivities.reduce((sum, a) => sum + a.movingTime, 0);
      const thisWeekAvgPace = thisWeekDistance > 0 ? (thisWeekTime / 60) / (thisWeekDistance / 1000) : 0;
      const thisWeekActivitiesCount = thisWeekActivities.length;
      
      // Calculate last week stats for comparison
      const lastWeekDistance = lastWeekActivities.reduce((sum, a) => sum + a.distance, 0);
      const lastWeekTime = lastWeekActivities.reduce((sum, a) => sum + a.movingTime, 0);
      const lastWeekAvgPace = lastWeekDistance > 0 ? (lastWeekTime / 60) / (lastWeekDistance / 1000) : 0;
      const lastWeekActivitiesCount = lastWeekActivities.length;
      
      // Calculate percentage changes (monthly comparisons)
      const monthlyDistanceChange = lastMonthDistance > 0 && totalDistance > 0 ? 
        ((totalDistance - lastMonthDistance) / lastMonthDistance) * 100 : null;
      const monthlyPaceChange = lastMonthAvgPace > 0 && avgPace > 0 && lastMonthActivitiesCount >= 3 && totalActivities >= 3 ? 
        ((avgPace - lastMonthAvgPace) / lastMonthAvgPace) * 100 : null; // Positive means slower, negative means faster
      const monthlyActivitiesChange = lastMonthActivitiesCount > 0 ? 
        ((totalActivities - lastMonthActivitiesCount) / lastMonthActivitiesCount) * 100 : null;
      const monthlyRunningTimeChange = lastMonthTime > 0 && totalTime > 0
        ? ((totalTime - lastMonthTime) / lastMonthTime) * 100
        : null;
      
      // Calculate percentage changes (weekly comparisons)
      const weeklyDistanceChange = lastWeekDistance > 0 && thisWeekDistance > 0 ? 
        ((thisWeekDistance - lastWeekDistance) / lastWeekDistance) * 100 : null;
      const weeklyPaceChange = lastWeekAvgPace > 0 && thisWeekAvgPace > 0 && lastWeekActivitiesCount >= 2 && thisWeekActivitiesCount >= 2 ? 
        ((thisWeekAvgPace - lastWeekAvgPace) / lastWeekAvgPace) * 100 : null;
      const weeklyActivitiesChange = lastWeekActivitiesCount > 0 ? 
        ((thisWeekActivitiesCount - lastWeekActivitiesCount) / lastWeekActivitiesCount) * 100 : null;
      const weeklyRunningTimeChange = lastWeekTime > 0 && thisWeekTime > 0
        ? ((thisWeekTime - lastWeekTime) / lastWeekTime) * 100
        : null;
      
      // Get usage stats for the response
      const usageStats = await getUserUsageStats(userId);
      
      const dashboardData = {
        user: {
          name: user.username,
          email: user.email || null,
          stravaConnected: user.stravaConnected,
          stravaHasWriteScope: user.stravaHasWriteScope || false,
          stravaBrandingEnabled: user.stravaBrandingEnabled || false,
          stravaBrandingTemplate: user.stravaBrandingTemplate || "🏃 Runner Score: {score} | {insight}: Analyzed with RunAnalytics",
          unitPreference: user.unitPreference || "km",
          lastSyncAt: user.lastSyncAt,
          subscriptionPlan: user.subscriptionPlan || 'free',
          subscriptionStatus: user.subscriptionStatus || 'free',
          activityHistoryLimitDays: null,
          coachOnboardingCompleted: user.coachOnboardingCompleted || false,
          coachDailyAvailability: user.coachDailyAvailability,
          coachDailyAvailabilityDate: user.coachDailyAvailabilityDate,
          coachGoal: user.coachGoal,
          coachRaceDate: user.coachRaceDate,
          coachTargetTime: user.coachTargetTime,
          coachDaysAvailable: user.coachDaysAvailable,
          coachWeeklyMileageCap: user.coachWeeklyMileageCap,
          coachTone: user.coachTone,
          coachNotifyRecap: user.coachNotifyRecap ?? true,
          coachNotifyWeeklySummary: user.coachNotifyWeeklySummary ?? true,
          coachQuietHoursStart: user.coachQuietHoursStart,
          coachQuietHoursEnd: user.coachQuietHoursEnd,
          notifyPostRun: user.notifyPostRun ?? true,
          postRunEmailFrequency: user.postRunEmailFrequency ?? "every_run",
          marketingOptOut: user.marketingOptOut ?? false,
          marketingConsentStatus: user.marketingConsentStatus ?? "unknown",
        },
        usage: usageStats,
        stats: {
          asOf: calendarPeriods.now.toISOString(),
          monthStart: calendarPeriods.thisMonth.toISOString(),
          weekStart: calendarPeriods.thisWeek.toISOString(),
          // Monthly totals (current behavior)
          monthlyTotalDistance: user.unitPreference === "miles" ? 
            ((totalDistance / 1000) * 0.621371).toFixed(1) : 
            (totalDistance / 1000).toFixed(1),
          monthlyAvgPace: avgPace > 0 ? (() => {
            const paceToShow = user.unitPreference === "miles" ? avgPace / 0.621371 : avgPace;
            return `${Math.floor(paceToShow)}:${String(Math.round((paceToShow % 1) * 60)).padStart(2, '0')}`;
          })() : "0:00",
          monthlyTotalActivities: totalActivities,
          monthlyTotalMinutes: Math.round(totalTime / 60),
          monthlyPreviousActivities: lastMonthActivitiesCount,
          
          // Weekly totals
          weeklyTotalDistance: user.unitPreference === "miles" ? 
            ((thisWeekDistance / 1000) * 0.621371).toFixed(1) : 
            (thisWeekDistance / 1000).toFixed(1),
          weeklyAvgPace: thisWeekAvgPace > 0 ? (() => {
            const paceToShow = user.unitPreference === "miles" ? thisWeekAvgPace / 0.621371 : thisWeekAvgPace;
            return `${Math.floor(paceToShow)}:${String(Math.round((paceToShow % 1) * 60)).padStart(2, '0')}`;
          })() : "0:00",
          weeklyTotalActivities: thisWeekActivitiesCount,
          weeklyTotalMinutes: Math.round(thisWeekTime / 60),
          weeklyPreviousActivities: lastWeekActivitiesCount,
          
          // Recovery based on weekly activity
          recovery: thisWeekActivitiesCount >= 4 ? "Good" : thisWeekActivitiesCount >= 2 ? "Moderate" : thisWeekActivitiesCount === 1 ? "Light" : "No recent runs",
          unitPreference: user.unitPreference || "km",
          
          // Monthly percentage changes
          monthlyDistanceChange: monthlyDistanceChange !== null ? Math.round(monthlyDistanceChange) : null,
          monthlyPaceChange: monthlyPaceChange !== null ? Math.round(monthlyPaceChange) : null,
          monthlyActivitiesChange: monthlyActivitiesChange !== null ? Math.round(monthlyActivitiesChange) : null,
          monthlyRunningTimeChange: monthlyRunningTimeChange !== null ? Math.round(monthlyRunningTimeChange) : null,
          
          // Weekly percentage changes
          weeklyDistanceChange: weeklyDistanceChange !== null ? Math.round(weeklyDistanceChange) : null,
          weeklyPaceChange: weeklyPaceChange !== null ? Math.round(weeklyPaceChange) : null,
          weeklyActivitiesChange: weeklyActivitiesChange !== null ? Math.round(weeklyActivitiesChange) : null,
          weeklyRunningTimeChange: weeklyRunningTimeChange !== null ? Math.round(weeklyRunningTimeChange) : null,
          
          // Backward compatibility (default to monthly)
          totalDistance: user.unitPreference === "miles" ? 
            ((totalDistance / 1000) * 0.621371).toFixed(1) : 
            (totalDistance / 1000).toFixed(1),
          avgPace: avgPace > 0 ? (() => {
            const paceToShow = user.unitPreference === "miles" ? avgPace / 0.621371 : avgPace;
            return `${Math.floor(paceToShow)}:${String(Math.round((paceToShow % 1) * 60)).padStart(2, '0')}`;
          })() : "0:00",
          runningTimeMinutes: Math.round(totalTime / 60),
          totalActivities: totalActivities,
          distanceChange: monthlyDistanceChange !== null ? Math.round(monthlyDistanceChange) : null,
          paceChange: monthlyPaceChange !== null ? Math.round(monthlyPaceChange) : null,
          activitiesChange: monthlyActivitiesChange !== null ? Math.round(monthlyActivitiesChange) : null,
          runningTimeChange: monthlyRunningTimeChange !== null ? Math.round(monthlyRunningTimeChange) : null,
        },
        activities: (() => {
          return activities.map(activity => {
            return {
              id: activity.id,
              name: activity.name,
              distance: user.unitPreference === "miles" ? 
                ((activity.distance / 1000) * 0.621371).toFixed(1) : 
                (activity.distance / 1000).toFixed(1),
              pace: activity.distance > 0 ? (() => {
                const distanceInKm = activity.distance / 1000;
                const pacePerKm = (activity.movingTime / 60) / distanceInKm;
                const paceToShow = user.unitPreference === "miles" ? pacePerKm / 0.621371 : pacePerKm;
                return `${Math.floor(paceToShow)}:${String(Math.round((paceToShow % 1) * 60)).padStart(2, '0')}`;
              })() : "0:00",
              duration: `${Math.floor(activity.movingTime / 60)}:${String(activity.movingTime % 60).padStart(2, '0')}`,
              elevation: `+${Math.round(activity.totalElevationGain)}m`,
              date: new Date(activity.startDate).toLocaleDateString(),
              startDate: activity.startDate,
              // Only show a grade generated from the complete activity
              // analysis. Page/filter-relative fallback grades were unstable.
              grade: activity.cachedGrade || null,
            };
          });
        })(),
        insights: {
          performance: insights.find(i => i.type === 'performance'),
          pattern: insights.find(i => i.type === 'pattern'),
          recovery: insights.find(i => i.type === 'recovery'),
          motivation: insights.find(i => i.type === 'motivation'),
          technique: insights.find(i => i.type === 'technique'),
          recommendations: insights.filter(i => i.type === 'recommendation'),
        },
        // Insights status: syncing | generating | ready
        // - syncing: activities are still being synced from Strava (with progress)
        // - generating: sync complete but insights not yet generated (just synced, waiting for AI)
        // - ready: insights exist or no activities to analyze
        insightsStatus: (() => {
          if (syncState.syncStatus === 'running') return 'syncing';
          
          // If sync completed recently (within 2 minutes) and no insights yet, AI is generating
          const hasActivities = activities.length > 0;
          const hasInsights = insights.length > 0;
          const syncCompletedRecently = syncState.lastSyncAt && 
            (Date.now() - new Date(syncState.lastSyncAt).getTime()) < 2 * 60 * 1000;
          if (hasActivities && !hasInsights && syncCompletedRecently) return 'generating';
          return 'ready';
        })(),
        chartData: activities.slice(0, 6).reverse().map((activity, index) => {
          const distanceInKm = activity.distance / 1000;
          const distanceConverted = user.unitPreference === "miles" ? distanceInKm * 0.621371 : distanceInKm;
          const pacePerKm = activity.distance > 0 ? (activity.movingTime / 60) / distanceInKm : 0;
          const paceConverted = user.unitPreference === "miles" ? pacePerKm / 0.621371 : pacePerKm;
          
          return {
            week: `Week ${index + 1}`,
            pace: paceConverted,
            distance: distanceConverted,
          };
        }),
      };
      
      // Only cache when there are activities: skip caching for brand-new users
      // so their polling picks up data the moment the sync completes rather
      // than waiting for the 60-second TTL to expire.
      if (activities.length > 0) {
        setCachedResponse(cacheKey, dashboardData);
      }
      
      // Prevent browser caching with 304 responses
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.set('Pragma', 'no-cache');
      
      res.json(dashboardData);
    } catch (error) {
      console.error('Dashboard error:', error);
      res.status(500).json({ message: "Failed to fetch dashboard data" });
    }
  });

  // Get historical insights for timeline view
  app.get("/api/insights/history/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Security check: ensure user can only access their own insights history
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied: cannot access another user's insights history" });
      }

      const historicalInsights = await storage.getHistoricalAIInsights(userId, 50);
      
      // Group insights by date for timeline display
      type InsightsGrouped = {
        performance: any[];
        pattern: any[];
        recovery: any[];
        motivation: any[];
        technique: any[];
        recommendation: any[];
      };
      
      const timelineData = historicalInsights.reduce((acc: Record<string, { date: string; insights: InsightsGrouped }>, insight) => {
        const dateStr = new Date(insight.createdAt || new Date()).toISOString().split('T')[0]; // YYYY-MM-DD format
        
        if (!acc[dateStr]) {
          acc[dateStr] = {
            date: dateStr,
            insights: {
              performance: [],
              pattern: [],
              recovery: [],
              motivation: [],
              technique: [],
              recommendation: []
            }
          };
        }
        
        acc[dateStr].insights[insight.type as keyof InsightsGrouped].push({
          id: insight.id,
          title: insight.title,
          content: insight.content,
          confidence: insight.confidence,
          createdAt: insight.createdAt
        });
        
        return acc;
      }, {});

      // Convert to array and sort by date (newest first)
      const timeline = Object.values(timelineData).sort((a: any, b: any) => 
        new Date(b.date).getTime() - new Date(a.date).getTime()
      );

      res.json({ timeline });
    } catch (error) {
      console.error('Insights history error:', error);
      res.status(500).json({ message: "Failed to fetch insights history" });
    }
  });

  // Get chart data with time range
  app.get("/api/chart/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const timeRange = req.query.range as string || "30days";
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Security check: ensure user can only access their own chart data
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied: cannot access another user's chart data" });
      }

      // Check cache first (include timeRange in cache key)
      const cacheKey = `chart:${userId}:${timeRange}`;
      const cachedData = getCachedResponse(cacheKey);
      if (cachedData) {
        // Prevent browser caching with 304 responses
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.set('Pragma', 'no-cache');
        return res.json(cachedData);
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Calculate date range
      const now = new Date();
      let startDate = new Date();
      let activityLimit = 6;

      switch (timeRange) {
        case "7days":
          startDate.setDate(now.getDate() - 7);
          activityLimit = 7; // One data point per day
          break;
        case "3months":
          startDate.setMonth(now.getMonth() - 3);
          activityLimit = 12; // Group by week
          break;
        case "6months":
          startDate.setMonth(now.getMonth() - 6);
          activityLimit = 26; // Group by week (~6 months = 26 weeks)
          break;
        case "year":
          // This year - from January 1st to now
          startDate = new Date(now.getFullYear(), 0, 1);
          activityLimit = 12; // Group by month
          break;
        case "1year":
          // Last 12 months from today
          startDate.setFullYear(now.getFullYear() - 1);
          activityLimit = 12; // Group by month
          break;
        default: // 30days
          startDate.setDate(now.getDate() - 30);
          activityLimit = 6; // Group by week
      }

      // OPTIMIZATION: Filter at database level using startDate parameter
      const filteredActivities = await storage.getActivitiesByUserId(userId, 100, startDate);
      
      // Filter to running activities only (exclude walks, weight training, etc.)
      const runOnlyActivities = filteredActivities.filter(a => RUNNING_ACTIVITY_TYPES.includes(a.type));

      // Group activities by week/month
      const groupedData = new Map();
      
      runOnlyActivities.forEach(activity => {
        const activityDate = new Date(activity.startDate);
        if (isNaN(activityDate.getTime())) {
          console.warn(`[Chart] Skipping activity ${activity.id} with invalid startDate: ${activity.startDate}`);
          return;
        }
        let groupKey: string;
        
        if (timeRange === "7days") {
          // Group by day for 7-day view
          groupKey = activityDate.toISOString().split('T')[0]; // YYYY-MM-DD format
        } else if (timeRange === "year" || timeRange === "1year") {
          // Group by month for year views
          groupKey = `${activityDate.getFullYear()}-${String(activityDate.getMonth() + 1).padStart(2, '0')}`;
        } else {
          // Group by week for 30days, 3months, and 6months views
          const weekStart = new Date(activityDate);
          weekStart.setDate(activityDate.getDate() - ((activityDate.getDay() + 6) % 7)); // Start of week (Monday)
          groupKey = weekStart.toISOString().split('T')[0]; // YYYY-MM-DD format
        }
        
        if (!groupedData.has(groupKey)) {
          groupedData.set(groupKey, {
            activities: [],
            totalDistance: 0,
            totalTime: 0,
            date: activityDate
          });
        }
        
        const group = groupedData.get(groupKey);
        group.activities.push(activity);
        group.totalDistance += activity.distance;
        group.totalTime += activity.movingTime;
      });

      // Convert grouped data to chart format
      const chartData = Array.from(groupedData.entries())
        .sort(([a], [b]) => a.localeCompare(b)) // Sort by date
        .map(([key, group], index) => {
          const distanceInKm = group.totalDistance / 1000;
          const distanceConverted = user.unitPreference === "miles" ? distanceInKm * 0.621371 : distanceInKm;
          
          // Calculate weighted average pace across all activities in the group
          let totalPaceWeightedDistance = 0;
          let totalDistanceForPace = 0;
          
          group.activities.forEach((activity: Activity) => {
            if (activity.distance > 0) {
              const activityDistanceKm = activity.distance / 1000;
              const activityPace = (activity.movingTime / 60) / activityDistanceKm; // min/km
              totalPaceWeightedDistance += activityPace * activityDistanceKm;
              totalDistanceForPace += activityDistanceKm;
            }
          });
          
          const averagePace = totalDistanceForPace > 0 ? totalPaceWeightedDistance / totalDistanceForPace : 0;
          const paceConverted = user.unitPreference === "miles" ? averagePace / 0.621371 : averagePace;
          
          let label: string;
          if (timeRange === "7days") {
            // Daily labels for 7-day view
            const date = new Date(key);
            label = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
          } else if (timeRange === "year" || timeRange === "1year") {
            // Monthly labels for year views
            const date = new Date(key + "-01");
            label = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
          } else {
            // Weekly labels for 30days, 3months, and 6months views
            const weekStart = new Date(key);
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);
            label = `${weekStart.getMonth() + 1}/${weekStart.getDate()}-${weekEnd.getMonth() + 1}/${weekEnd.getDate()}`;
          }
          
          return {
            week: label,
            pace: paceConverted,
            distance: distanceConverted,
            activitiesCount: group.activities.length
          };
        })
        .slice(-activityLimit); // Limit to requested number of periods
      
      const responseData = { chartData };
      
      // Cache the response, but never cache an empty chart. New users hit this
      // endpoint while their first Strava sync is still running; caching the
      // empty result would keep serving it after activities land.
      if (chartData.length > 0) {
        setCachedResponse(cacheKey, responseData);
      }
      
      // Prevent browser caching with 304 responses
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.set('Pragma', 'no-cache');
      
      res.json(responseData);
    } catch (error) {
      console.error('Chart data error:', error);
      res.status(500).json({ message: "Failed to fetch chart data" });
    }
  });

  // Generate AI insights (with rate limiting)
  app.post("/api/ai/insights/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Verify the user owns this resource
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Check rate limit for free users
      const rateLimit = await checkInsightRateLimit(userId);
      if (!rateLimit.allowed) {
        return res.status(429).json({ 
          message: rateLimit.message,
          remaining: rateLimit.remaining,
          limit: rateLimit.limit,
          resetAt: rateLimit.resetAt
        });
      }

      await aiService.generateInsights(userId);
      
      // Increment usage count after successful generation
      await incrementInsightCount(userId);
      
      res.json({ success: true, remaining: rateLimit.remaining - 1 });
    } catch (error: any) {
      console.error('AI insights error:', error);
      res.status(500).json({ message: error.message || "Failed to generate insights" });
    }
  });

  // Generate AI insights (with rate limiting)
  app.post("/api/insights/generate/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Verify the user owns this resource
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Check rate limit for free users
      const rateLimit = await checkInsightRateLimit(userId);
      if (!rateLimit.allowed) {
        return res.status(429).json({ 
          message: rateLimit.message,
          remaining: rateLimit.remaining,
          limit: rateLimit.limit,
          resetAt: rateLimit.resetAt
        });
      }

      await aiService.generateInsights(userId);
      
      // Increment usage count after successful generation
      await incrementInsightCount(userId);
      
      res.json({ success: true, message: "Insights generated successfully", remaining: rateLimit.remaining - 1 });
    } catch (error: any) {
      console.error('Insights generation error:', error);
      res.status(500).json({ message: error.message || "Failed to generate insights" });
    }
  });

  // Get user usage stats
  app.get("/api/usage/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const usage = await getUserUsageStats(userId);
      res.json(usage);
    } catch (error: any) {
      console.error('Usage stats error:', error);
      res.status(500).json({ message: error.message || "Failed to get usage stats" });
    }
  });

  // ===== AI Running Coach Chat Endpoints =====

  app.get("/api/chat/allowance", authenticateJWT, async (req: any, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const user = await storage.getUser(req.user.id);
      if (!user) return res.status(404).json({ message: "User not found" });
      const allowance: CoachChatAllowance = {
        remaining: canAccessCapability(user, "ai_coach")
          ? null
          : await freeCoachMessagesRemaining(query => db.execute(query), user.id),
      };
      return res.json(allowance);
    } catch {
      return res.status(503).json({ message: "Chat availability could not be loaded." });
    }
  });
  
  // Create a new conversation
  app.post("/api/chat/conversations", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const { title } = req.body;
      
      const conversation = await storage.createConversation({
        userId,
        title: title || "New Conversation"
      });
      
      res.json(conversation);
    } catch (error: any) {
      console.error('Create conversation error:', error);
      res.status(500).json({ message: error.message || "Failed to create conversation" });
    }
  });

  // Get user's conversations
  app.get("/api/chat/conversations/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Verify the user owns this resource
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const conversations = await storage.getConversationsByUserId(userId);
      res.json(conversations);
    } catch (error: any) {
      console.error('Get conversations error:', error);
      res.status(500).json({ message: error.message || "Failed to get conversations" });
    }
  });

  // Get conversation messages
  app.get("/api/chat/:conversationId/messages", authenticateJWT, async (req: any, res) => {
    try {
      const conversationId = parseInt(req.params.conversationId);
      
      if (isNaN(conversationId)) {
        return res.status(400).json({ message: "Invalid conversation ID" });
      }

      const messages = await storage.getMessagesByConversationId(conversationId, req.user.id);
      if (!messages) return res.status(404).json({ message: "Conversation not found" });
      res.json(messages);
    } catch (error: any) {
      console.error('Get messages error:', error);
      res.status(500).json({ message: error.message || "Failed to get messages" });
    }
  });

  // Send a chat message with streaming response
  app.post("/api/chat/:conversationId/messages", authenticateJWT, async (req: any, res) => {
    const userId: number = req.user.id;
    let reservedFreeMessage = false;
    const releaseUnusedMessage = async () => {
      if (!reservedFreeMessage) return;
      reservedFreeMessage = false;
      await refundFreeCoachMessage(query => db.execute(query), userId).catch(() => {
        console.error("Could not refund a free coach message");
      });
    };
    try {
      const conversationId = Number(req.params.conversationId);
      const { message, context } = req.body ?? {};
      
      if (!Number.isSafeInteger(conversationId) || conversationId < 1) {
        return res.status(400).json({ message: "Invalid conversation ID" });
      }

      if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ message: "Message is required" });
      }

      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      const hasPremiumChat = canAccessCapability(user, "ai_coach");
      if (!hasPremiumChat) {
        if (!await storage.getConversation(conversationId, userId)) {
          return res.status(404).json({ message: "Conversation not found" });
        }
        reservedFreeMessage = await reserveFreeCoachMessage(query => db.execute(query), userId);
        if (!reservedFreeMessage) {
          return res.status(403).json({
            code: FREE_COACH_CHAT_LIMIT_REACHED,
            message: `You've used your ${FREE_COACH_CHAT_MESSAGES} free messages. Continue with Premium.`,
          });
        }
      }

      // The storage method enforces ownership before writing, so a caller
      // cannot attach content to another runner's conversation.
      const userMessage = await storage.addMessage({
        conversationId,
        role: "user",
        content: message
      }, userId);
      if (!userMessage) {
        await releaseUnusedMessage();
        return res.status(404).json({ message: "Conversation not found" });
      }

      // Set up SSE
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      
      // Send initial connection confirmation
      res.write(': connected\n\n');

      const chatService = new ChatService();
      
      // Stream AI response
      const onStream = (chunk: string) => {
        res.write(`data: ${JSON.stringify({ type: 'chunk', content: chunk })}\n\n`);
      };

      try {
        const aiResponse = await chatService.chat(userId, conversationId, message, onStream, context, hasPremiumChat, req.get("X-RunAnalytics-Language"));
        if (!aiResponse.trim()) throw new Error("The coach returned an empty response");
        
        // Save AI message
        const savedAssistantMessage = await storage.addMessage({
          conversationId,
          role: "assistant",
          content: aiResponse
        }, userId);
        if (!savedAssistantMessage) throw new Error("Conversation is no longer available");
        reservedFreeMessage = false;

        // Send completion event
        res.write(`data: ${JSON.stringify({ type: 'complete', messageId: userMessage.id })}\n\n`);
        res.end();
      } catch (error: any) {
        console.error('Chat error:', error);
        // Detect quota / rate-limit errors and surface a helpful message
        const isQuotaError = error.status === 429 || /quota|rate.?limit|billing/i.test(error.message || '');
        const userMessage_err = isQuotaError
          ? "The AI coach is temporarily unavailable due to high demand. Please try again in a few minutes."
          : "Sorry, I couldn't generate a response. Please try again.";
        await releaseUnusedMessage();
        res.write(`data: ${JSON.stringify({ type: 'error', message: userMessage_err, isQuota: isQuotaError })}\n\n`);
        res.end();
      }
    } catch (error: any) {
      console.error('Chat message error:', error);
      await releaseUnusedMessage();
      
      // If headers not sent yet, send JSON error
      if (!res.headersSent) {
        res.status(500).json({ message: error.message || "Failed to send message" });
      } else {
        // If streaming already started, send SSE error
        res.write(`data: ${JSON.stringify({ type: 'error', message: error.message || 'Failed to send message' })}\n\n`);
        res.end();
      }
    }
  });

  // Get conversation summaries with message counts
  app.get("/api/chat/summaries", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const limit = parseInt(req.query.limit as string) || 20;
      
      const summaries = await storage.getConversationSummaries(userId, limit);
      res.json(summaries);
    } catch (error: any) {
      console.error('Get conversation summaries error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch conversation summaries" });
    }
  });

  // Update conversation title
  app.patch("/api/chat/conversations/:conversationId", authenticateJWT, async (req: any, res) => {
    try {
      const conversationId = parseInt(req.params.conversationId);
      const { title } = req.body;
      
      if (isNaN(conversationId)) {
        return res.status(400).json({ message: "Invalid conversation ID" });
      }

      if (!title || typeof title !== 'string') {
        return res.status(400).json({ message: "Title is required" });
      }

      const updated = await storage.updateConversationTitle(conversationId, req.user.id, title);
      if (!updated) {
        return res.status(404).json({ message: "Conversation not found" });
      }

      res.json(updated);
    } catch (error: any) {
      console.error('Update conversation title error:', error);
      res.status(500).json({ message: error.message || "Failed to update conversation title" });
    }
  });

  // Delete a conversation
  app.delete("/api/chat/conversations/:conversationId", authenticateJWT, async (req: any, res) => {
    try {
      const conversationId = parseInt(req.params.conversationId);
      
      if (isNaN(conversationId)) {
        return res.status(400).json({ message: "Invalid conversation ID" });
      }

      const deleted = await storage.deleteConversation(conversationId, req.user.id);
      if (!deleted) return res.status(404).json({ message: "Conversation not found" });
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete conversation error:', error);
      res.status(500).json({ message: error.message || "Failed to delete conversation" });
    }
  });

  // Update message feedback (thumbs up/down)
  app.patch("/api/chat/messages/:messageId/feedback", authenticateJWT, async (req: any, res) => {
    try {
      const messageId = parseInt(req.params.messageId);
      const { feedback } = req.body;
      const userId = req.user.id;
      
      if (isNaN(messageId)) {
        return res.status(400).json({ message: "Invalid message ID" });
      }

      // Validate feedback value
      if (feedback !== null && feedback !== "positive" && feedback !== "negative") {
        return res.status(400).json({ message: "Feedback must be 'positive', 'negative', or null" });
      }

      // Verify ownership: check the message belongs to a conversation owned by this user
      const ownsMessage = await storage.verifyMessageOwnership(messageId, userId);
      if (!ownsMessage) {
        return res.status(403).json({ message: "Access denied" });
      }

      const updated = await storage.updateMessageFeedback(messageId, feedback);
      if (!updated) {
        return res.status(404).json({ message: "Message not found" });
      }

      res.json(updated);
    } catch (error: any) {
      console.error('Update message feedback error:', error);
      res.status(500).json({ message: error.message || "Failed to update message feedback" });
    }
  });

  // Logout endpoint
  app.get("/api/logout", (req, res) => {
    res.redirect("/");
  });

  // ============================================================
  // Chrome extension endpoints
  // ============================================================
  // The content script runs on www.strava.com and calls aitracker.run:
  // that's cross-origin, so both routes need explicit CORS headers.
  // We allow only the Strava origin (where the extension injects) and
  // the RunAnalytics origin itself (for the popup's direct fetch).
  const EXTENSION_ALLOWED_ORIGINS = new Set([
    'https://www.strava.com',
    'https://aitracker.run',
  ]);

  function extensionCors(req: any, res: any, next: any) {
    const origin = req.headers['origin'] || '';
    if (EXTENSION_ALLOWED_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    } else {
      // Non-browser calls (e.g. curl) still work: just no CORS header.
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  }

  // Preflight for both extension routes
  app.options('/api/brief', extensionCors);
  app.options('/api/athlete/summary', extensionCors);

  // GET /api/brief?stravaActivityId={id}
  //   Returns the panel payload the extension injects into a Strava
  //   activity page. 401 → logged out, 404 → activity not synced yet.
  app.get("/api/brief", extensionCors, authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const stravaActivityId = String(req.query.stravaActivityId || "").trim();
      if (!stravaActivityId) {
        return res.status(400).json({ message: "stravaActivityId is required" });
      }

      const [user, activity] = await Promise.all([
        storage.getUser(userId),
        storage.getActivityByStravaIdAndUser(stravaActivityId, userId),
      ]);
      if (!user) return res.status(401).json({ message: "Invalid token" });
      if (!activity) {
        return res.status(404).json({ message: "Activity not synced to RunAnalytics yet." });
      }

      // Extension brief is intentionally free for all signed-in users during the
      // open-beta period so we can collect feedback. No paid-plan gate here.
      const unitPreference = user.unitPreference || "miles";

      // Compose the payload from existing services. Each is wrapped in
      // catch() so a single failure (e.g. not enough history for runner
      // score) still returns a usable brief.
      const [runnerScoreData, recovery, injuryRisk, recap, verdict] = await Promise.all([
        runnerScoreService.calculateRunnerScore(userId).catch(() => null),
        getRecoveryState(userId).catch(() => null),
        mlService.analyzeInjuryRisk(userId).catch(() => null),
        // Prefer the GPT-generated coach recap (webhook-fired, full context)
        storage.getCoachRecapByActivityId(activity.id).catch(() => null),
        coachVerdictService.generateVerdict(activity.id, userId, unitPreference).catch(() => null),
      ]);

      const readinessLabelFromRisk: Record<string, string> = {
        low: "Go run",
        moderate: "Easy",
        high: "Recover",
        critical: "Rest",
      };
      const injuryRiskShortMap: Record<string, string> = {
        Low: "Low",
        Medium: "Med",
        High: "High",
      };
      const injuryRiskTagMap: Record<string, string> = {
        Low: "Clear",
        Medium: "Monitor",
        High: "Caution",
      };

      const readiness = recovery ? Math.round(recovery.freshnessScore) : 70;
      const readinessLabel = recovery
        ? readinessLabelFromRisk[recovery.riskLevel] || "Ready"
        : "Ready";

      const riskLabel = injuryRisk?.riskLevel || "Low";
      const injuryRiskShort = injuryRiskShortMap[riskLabel] || "Low";
      const injuryRiskLabel = injuryRiskTagMap[riskLabel] || "Clear";

      // ── Format run-specific stats ──────────────────────────────────
      const useMiles = unitPreference === "miles";
      const distanceKm = activity.distance / 1000;
      const distanceMiles = distanceKm * 0.621371;
      const displayDist = useMiles
        ? `${distanceMiles.toFixed(2)} mi`
        : `${distanceKm.toFixed(2)} km`;

      // Time: H:MM:SS or M:SS
      const totalSec = activity.movingTime;
      const hrs = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      const timeDisplay = hrs > 0
        ? `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
        : `${mins}:${String(secs).padStart(2, "0")}`;

      // Pace M:SS /mi or /km
      const distUnit = useMiles ? distanceMiles : distanceKm;
      const paceMin = distUnit > 0 ? (totalSec / 60) / distUnit : 0;
      const paceTotalSec = Math.round(paceMin * 60);
      const paceWhole = Math.floor(paceTotalSec / 60);
      const paceSec = paceTotalSec % 60;
      const paceDisplay = distUnit > 0
        ? `${paceWhole}:${String(paceSec).padStart(2, "0")} /${useMiles ? "mi" : "km"}`
        : "";

      // Elevation ft or m
      const elevM = activity.totalElevationGain;
      const elevDisplay = useMiles
        ? `${Math.round(elevM * 3.28084)} ft`
        : `${Math.round(elevM)} m`;

      // Heart rate
      const hrDisplay = activity.averageHeartrate
        ? `${Math.round(activity.averageHeartrate)} bpm`
        : null;

      // Run type label
      const workoutTypeMap: Record<number, string> = { 1: "Race", 2: "Long Run", 3: "Workout" };
      const runType = (workoutTypeMap as any)[activity.workoutType ?? -1] || activity.type || "Run";

      // Summary: prefer GPT coach recap (full context), then computed verdict, then fallback
      const summary =
        recap?.coachingCue?.trim() ||
        verdict?.summary?.trim() ||
        `${activity.name}: ${displayDist} at ${paceDisplay} pace.`;

      // Next steps: prefer recap bullets (AI-written), then verdict next steps
      const nextSteps: string[] = recap?.recapBullets?.slice(0, 2) ||
        (verdict as any)?.nextSteps ||
        [];

      const gradeLabel = verdict?.gradeLabel || "";
      const grade = verdict?.grade || runnerScoreData?.grade || "";
      const runnerScore = runnerScoreData ? Math.round(runnerScoreData.totalScore) : null;

      // Never cache: each brief contains a fresh short-lived magic-link token.
      res.setHeader('Cache-Control', 'no-store');

      // Mint a short-lived magic-link so the CTA opens the activity page
      // with the user already signed in, even if their browser session expired.
      const activityPath = `/activity/${activity.id}`;
      const activityUrl = await authService
        .wrapWithEmailMagicLink(user.email, activityPath, "https://aitracker.run")
        .catch(() => `https://aitracker.run${activityPath}?utm_source=extension`);

      const isPremium = isPaidPlan(user.subscriptionPlan, user.subscriptionStatus);

      res.json({
        // Deep-link with auto sign-in
        activityUrl,
        // AI analysis
        summary,
        grade,
        gradeLabel,
        nextSteps,
        runnerScore: runnerScore ?? 0,
        // Recovery signals
        readiness,
        readinessLabel,
        injuryRisk: injuryRiskShort,
        injuryRiskLabel,
        // Plan info: used by extension to show upgrade CTA
        isPremium,
      });
    } catch (error: any) {
      console.error("[GET /api/brief] error:", error);
      res.status(500).json({ message: error.message || "Failed to build brief" });
    }
  });

  // GET /api/athlete/summary
  //   Popup payload: name, most-recent unlocked run, readiness, injury risk.
  app.get("/api/athlete/summary", extensionCors, authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const user = await storage.getUser(userId);
      if (!user) return res.status(401).json({ message: "Invalid token" });

      // Extension athlete summary is free for all signed-in users (open beta).
      const unitPreference = user.unitPreference || "miles";

      const [activities, recovery, injuryRisk] = await Promise.all([
        storage.getActivitiesByUserId(userId, 10, undefined, { excludeLockedForFree: false }),
        getRecoveryState(userId).catch(() => null),
        mlService.analyzeInjuryRisk(userId).catch(() => null),
      ]);

      const lastRun = (activities || [])
        .filter((a) => a.type === "Run" || a.type === "TrailRun")
        .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())[0]
        || activities?.[0]
        || null;

      let lastRunPayload: {
        date: string;
        distance: string;
        pace: string;
        summary: string;
      } | null = null;

      if (lastRun) {
        const distanceKm = lastRun.distance / 1000;
        const distanceMiles = distanceKm * 0.621371;
        const useMiles = unitPreference === "miles";
        const distanceDisplay = useMiles
          ? `${distanceMiles.toFixed(1)} mi`
          : `${distanceKm.toFixed(1)} km`;

        // Pace = minutes per mile/km, formatted M:SS.
        const minutesTotal = lastRun.movingTime / 60;
        const paceMinPerUnit = useMiles
          ? minutesTotal / distanceMiles
          : minutesTotal / distanceKm;
        // Convert to total seconds then split so 59.6s rounds up to the next minute
        // instead of emitting "M:60".
        let paceDisplay = "";
        if (Number.isFinite(paceMinPerUnit) && paceMinPerUnit > 0) {
          const totalSeconds = Math.round(paceMinPerUnit * 60);
          const paceWhole = Math.floor(totalSeconds / 60);
          const paceSeconds = totalSeconds % 60;
          paceDisplay = `${paceWhole}:${String(paceSeconds).padStart(2, "0")} /${useMiles ? "mi" : "km"}`;
        }

        const verdict = await coachVerdictService
          .generateVerdict(lastRun.id, userId, unitPreference)
          .catch(() => null);

        lastRunPayload = {
          date: new Date(lastRun.startDate).toISOString(),
          distance: distanceDisplay,
          pace: paceDisplay,
          summary: verdict?.summary?.trim() || lastRun.name || "No summary available.",
        };
      }

      const readinessLabelFromRisk: Record<string, string> = {
        low: "Ready",
        moderate: "Easy",
        high: "Recover",
        critical: "Rest",
      };
      const injuryRiskShortMap: Record<string, string> = {
        Low: "Low",
        Medium: "Med",
        High: "High",
      };
      const injuryRiskTagMap: Record<string, string> = {
        Low: "Clear",
        Medium: "Monitor",
        High: "Caution",
      };

      const readiness = recovery ? Math.round(recovery.freshnessScore) : 70;
      const readinessLabel = recovery
        ? readinessLabelFromRisk[recovery.riskLevel] || "Ready"
        : "Ready";
      const riskLabel = injuryRisk?.riskLevel || "Low";

      res.json({
        firstName: user.firstName || "",
        lastRun: lastRunPayload,
        readiness,
        readinessLabel,
        injuryRisk: injuryRiskShortMap[riskLabel] || "Low",
        injuryRiskLabel: injuryRiskTagMap[riskLabel] || "Clear",
      });
    } catch (error: any) {
      console.error("[GET /api/athlete/summary] error:", error);
      res.status(500).json({ message: error.message || "Failed to build athlete summary" });
    }
  });

  // Runner Score endpoint (authenticated)
  app.get("/api/runner-score/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Verify the user owns this resource
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const runnerScore = await runnerScoreService.calculateRunnerScore(userId);
      res.json(runnerScore);
    } catch (error: any) {
      console.error('Runner score error:', error);
      res.status(500).json({ message: error.message || "Failed to calculate runner score" });
    }
  });

  // Historical Runner Score endpoint (authenticated)
  app.get("/api/runner-score/:userId/history", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Verify the user owns this resource
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const historicalData = await runnerScoreService.calculateHistoricalRunnerScore(userId);
      res.json(historicalData);
    } catch (error: any) {
      console.error('Historical runner score error:', error);
      res.status(500).json({ message: error.message || "Failed to get historical runner score" });
    }
  });

  // Public Runner Score endpoint (for sharing)
  app.get("/api/runner-score/public/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const runnerScore = await runnerScoreService.calculateRunnerScore(userId);
      
      // Add user name for public display
      const publicScore = {
        ...runnerScore,
        userName: user.firstName && user.lastName 
          ? `${user.firstName} ${user.lastName}` 
          : user.email?.split('@')[0] || "Runner"
      };
      
      res.json(publicScore);
    } catch (error: any) {
      console.error('Public runner score error:', error);
      res.status(500).json({ message: error.message || "Failed to get runner score" });
    }
  });

  app.post("/api/calibration", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ message: "Unauthorized" });

      const { goal, struggle, days } = req.body;
      
      const validGoals = ["race", "faster", "endurance", "injury_free"];
      const validStruggles = ["plateau", "burnout", "inconsistency", "guesswork"];
      const validDays = ["3", "4", "5+"];

      if (!validGoals.includes(goal) || !validStruggles.includes(struggle) || !validDays.includes(days)) {
        return res.status(400).json({ message: "Invalid calibration answers" });
      }

      await db.update(users).set({
        onboardingGoal: goal,
        onboardingStruggle: struggle,
        onboardingDays: days,
        onboardingCompletedAt: new Date(),
      }).where(eq(users.id, userId));

      res.json({ success: true });
    } catch (error: any) {
      console.error("Calibration save error:", error);
      res.status(500).json({ message: "Failed to save calibration" });
    }
  });

  app.get("/api/calibration", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ message: "Unauthorized" });

      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      res.json({
        goal: user.onboardingGoal || null,
        struggle: user.onboardingStruggle || null,
        days: user.onboardingDays || null,
        completedAt: user.onboardingCompletedAt || null,
      });
    } catch (error: any) {
      console.error("Calibration fetch error:", error);
      res.status(500).json({ message: "Failed to fetch calibration" });
    }
  });


  // Update user settings
  app.patch("/api/users/:userId/settings", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const { unitPreference } = req.body;
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Verify the user owns this resource
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (unitPreference && !["km", "miles"].includes(unitPreference)) {
        return res.status(400).json({ message: "Invalid unit preference" });
      }

      const updatedUser = await storage.updateUser(userId, { unitPreference });
      
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Invalidate cached dashboard and chart data since they depend on unit preference
      deleteCachedByPrefix(`dashboard:${userId}:`);
      deleteCachedResponse(`chart:${userId}:30days`);
      console.log(`[Settings] Invalidated cache for user ${userId} after unit preference change to ${unitPreference}`);

      res.json({ success: true, user: toClientUser(updatedUser) });
    } catch (error: any) {
      console.error('Settings update error:', error);
      res.status(500).json({ message: error.message || "Failed to update settings" });
    }
  });

  // Update user branding settings
  app.patch("/api/users/:userId/branding", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const { stravaBrandingEnabled, stravaBrandingTemplate } = req.body;
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Verify the user owns this resource
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const updatedUser = await storage.updateUser(userId, { 
        stravaBrandingEnabled,
        stravaBrandingTemplate
      });
      
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Invalidate cached dashboard
      deleteCachedByPrefix(`dashboard:${userId}:`);
      console.log(`[Branding] Updated branding settings for user ${userId}: enabled=${stravaBrandingEnabled}`);

      res.json({ success: true, user: toClientUser(updatedUser) });
    } catch (error: any) {
      console.error('Branding settings update error:', error);
      res.status(500).json({ message: error.message || "Failed to update branding settings" });
    }
  });

  // Update user notification settings
  app.patch("/api/users/:userId/notifications", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const { notifyPostRun, postRunEmailFrequency, coachNotifyWeeklySummary } = req.body;
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const updateData: Record<string, any> = {};

      if (typeof notifyPostRun === "boolean") {
        updateData.notifyPostRun = notifyPostRun;
      }

      if (postRunEmailFrequency && ["every_run", "weekly"].includes(postRunEmailFrequency)) {
        updateData.postRunEmailFrequency = postRunEmailFrequency;
      }

      if (typeof coachNotifyWeeklySummary === "boolean") {
        updateData.coachNotifyWeeklySummary = coachNotifyWeeklySummary;
      }

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({ message: "No valid notification settings provided" });
      }

      const updatedUser = await storage.updateUser(userId, updateData);
      
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      deleteCachedByPrefix(`dashboard:${userId}:`);
      console.log(`[Notifications] Updated notification settings for user ${userId}:`, updateData);

      res.json({ success: true, user: toClientUser(updatedUser) });
    } catch (error: any) {
      console.error('Notification settings update error:', error);
      res.status(500).json({ message: error.message || "Failed to update notification settings" });
    }
  });

  // Runner-owned coach channel controls. Eligibility comes from the signed-in
  // account and its entitlement; the completed private connection is the
  // runner's explicit opt-in. No caller-provided user ID is used.
  app.get("/api/coach/channels", authenticateJWT, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user) return res.status(404).json({ message: "User not found" });
      res.json(await getCoachChannelStatus(user));
    } catch {
      res.status(500).json({ code: "status_failed", message: "Could not load coach connection status" });
    }
  });

  app.post("/api/coach/channels/telegram/link", authenticateJWT, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user) return res.status(404).json({ message: "User not found" });
      res.setHeader("Cache-Control", "no-store");
      res.status(201).json(await createTelegramLink(user));
    } catch (error) {
      if (error instanceof CoachChannelError) {
        return res.status(error.status).json({ code: error.code, message: error.message });
      }
      res.status(500).json({ code: "link_failed", message: "Could not create a Telegram link" });
    }
  });

  app.delete("/api/coach/channels/telegram", authenticateJWT, async (req: any, res) => {
    try {
      res.json(await disconnectTelegram(req.user.id));
    } catch {
      res.status(500).json({ code: "disconnect_failed", message: "Could not disconnect Telegram" });
    }
  });

  // Hermes service callback. It is unauthenticated by runner session on
  // purpose, but requires a timestamp-bound HMAC and single-use delivery ID.
  app.post("/api/integrations/hermes/telegram-binding", async (req: any, res) => {
    try {
      if (!Buffer.isBuffer(req.rawBody)) {
        throw new CoachChannelError("invalid_payload", "Raw callback body is required", 400);
      }
      const header = (name: string) => {
        const value = req.headers[name.toLowerCase()];
        return Array.isArray(value) ? value[0] : value;
      };
      const result = await completeTelegramBinding({
        rawBody: req.rawBody,
        timestampHeader: header("x-hermes-timestamp"),
        signatureHeader: header("x-hermes-signature"),
        deliveryId: header("x-hermes-delivery"),
      });
      res.setHeader("Cache-Control", "no-store");
      res.json(result);
    } catch (error) {
      if (error instanceof CoachChannelError) {
        return res.status(error.status).json({ code: error.code, message: error.message });
      }
      res.status(503).json({ code: "binding_failed", message: "Telegram binding could not be completed" });
    }
  });

  // Update AI Coach preferences (Premium feature)
  app.patch("/api/users/:userId/coach-preferences", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Verify the user owns this resource
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Verify user has Premium subscription
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      if (!canAccessCapability(user, "ai_coach")) {
        return res.status(403).json({ message: "AI Coach is a Premium feature" });
      }

      const {
        coachGoal,
        coachRaceDate,
        coachTargetTime,
        coachDaysAvailable,
        coachWeeklyMileageCap,
        coachTone,
        coachNotifyRecap,
        coachNotifyWeeklySummary,
        coachQuietHoursStart,
        coachQuietHoursEnd,
        coachOnboardingCompleted,
        coachEnabled,
        coachTimezone,
        coachDailyBriefingEnabled,
        coachDailyBriefingHour,
        coachWeatherEnabled,
        coachWeatherLocation,
        coachPreferredChannel,
        coachSnoozedUntil,
        coachDailyAvailability
      } = req.body;

      // Build update object with only provided fields
      const updates: Record<string, any> = {};
      
      if (coachGoal !== undefined) {
        const validGoals = ["5k", "10k", "half_marathon", "marathon", "general_fitness"];
        if (!validGoals.includes(coachGoal)) {
          return res.status(400).json({ message: "Invalid coach goal" });
        }
        updates.coachGoal = coachGoal;
      }
      
      if (coachRaceDate !== undefined) {
        if (coachRaceDate) {
          const parsed = new Date(coachRaceDate);
          if (isNaN(parsed.getTime())) {
            return res.status(400).json({ message: "Invalid race date format" });
          }
          updates.coachRaceDate = parsed;
        } else {
          updates.coachRaceDate = null;
        }
      }
      
      if (coachTargetTime !== undefined) {
        updates.coachTargetTime = coachTargetTime || null;
      }
      
      if (coachDaysAvailable !== undefined) {
        updates.coachDaysAvailable = coachDaysAvailable;
      }
      
      if (coachWeeklyMileageCap !== undefined) {
        updates.coachWeeklyMileageCap = coachWeeklyMileageCap;
      }
      
      if (coachTone !== undefined) {
        const validTones = ["gentle", "direct", "data_nerd"];
        if (!validTones.includes(coachTone)) {
          return res.status(400).json({ message: "Invalid coach tone" });
        }
        updates.coachTone = coachTone;
      }
      
      if (coachNotifyRecap !== undefined) {
        updates.coachNotifyRecap = coachNotifyRecap;
      }
      
      if (coachNotifyWeeklySummary !== undefined) {
        updates.coachNotifyWeeklySummary = coachNotifyWeeklySummary;
      }
      
      if (coachQuietHoursStart !== undefined) {
        updates.coachQuietHoursStart = coachQuietHoursStart;
      }
      
      if (coachQuietHoursEnd !== undefined) {
        updates.coachQuietHoursEnd = coachQuietHoursEnd;
      }
      
      if (coachOnboardingCompleted !== undefined) {
        updates.coachOnboardingCompleted = coachOnboardingCompleted;
      }

      // ---- Proactive coach preferences ----
      if (coachEnabled !== undefined) {
        updates.coachEnabled = Boolean(coachEnabled);
      }

      if (coachTimezone !== undefined && coachTimezone !== null) {
        if (typeof coachTimezone !== "string" || !isValidTimezone(coachTimezone)) {
          return res.status(400).json({ message: "Invalid timezone" });
        }
        updates.coachTimezone = coachTimezone;
      }

      if (coachDailyBriefingEnabled !== undefined) {
        updates.coachDailyBriefingEnabled = Boolean(coachDailyBriefingEnabled);
      }

      if (coachDailyBriefingHour !== undefined && coachDailyBriefingHour !== null) {
        const hour = Number(coachDailyBriefingHour);
        if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
          return res.status(400).json({ message: "Invalid daily briefing hour" });
        }
        updates.coachDailyBriefingHour = hour;
      }

      if (coachWeatherEnabled !== undefined) {
        updates.coachWeatherEnabled = Boolean(coachWeatherEnabled);
      }

      if (coachWeatherLocation !== undefined) {
        if (coachWeatherLocation === null) {
          updates.coachWeatherLocation = null;
        } else if (
          typeof coachWeatherLocation === "object" &&
          typeof coachWeatherLocation.latitude === "number" &&
          typeof coachWeatherLocation.longitude === "number"
        ) {
          updates.coachWeatherLocation = {
            label: typeof coachWeatherLocation.label === "string" ? coachWeatherLocation.label : "Saved location",
            latitude: coachWeatherLocation.latitude,
            longitude: coachWeatherLocation.longitude,
          };
        } else {
          return res.status(400).json({ message: "Invalid weather location" });
        }
      }

      if (coachPreferredChannel !== undefined) {
        const validChannels = ["email", "push", "in_app"];
        if (!validChannels.includes(coachPreferredChannel)) {
          return res.status(400).json({ message: "Invalid preferred channel" });
        }
        updates.coachPreferredChannel = coachPreferredChannel;
      }

      if (coachSnoozedUntil !== undefined) {
        if (coachSnoozedUntil === null) {
          updates.coachSnoozedUntil = null;
        } else {
          const parsed = new Date(coachSnoozedUntil);
          if (isNaN(parsed.getTime())) {
            return res.status(400).json({ message: "Invalid snooze date" });
          }
          updates.coachSnoozedUntil = parsed;
        }
      }

      if (coachDailyAvailability !== undefined) {
        if (coachDailyAvailability === null) {
          updates.coachDailyAvailability = null;
          updates.coachDailyAvailabilityDate = null;
        } else {
          const validAvailability = ["available", "limited", "unavailable"];
          if (!validAvailability.includes(coachDailyAvailability)) {
            return res.status(400).json({ message: "Invalid availability" });
          }
          updates.coachDailyAvailability = coachDailyAvailability;
          // Stamp availability against the runner's local date so a stale value
          // from a previous day is never applied to today's briefing.
          const tz = (typeof coachTimezone === "string" && isValidTimezone(coachTimezone))
            ? coachTimezone
            : (user.coachTimezone || "UTC");
          updates.coachDailyAvailabilityDate = new Intl.DateTimeFormat("en-CA", {
            timeZone: tz,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date());
        }
      }

      const updatedUser = await storage.updateUser(userId, updates);
      
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Invalidate cached dashboard
      deleteCachedByPrefix(`dashboard:${userId}:`);
      console.log(`[Coach] Updated coach preferences for user ${userId}`);

      res.json({ success: true, user: toClientUser(updatedUser) });
    } catch (error: any) {
      console.error('Coach preferences update error:', error);
      res.status(500).json({ message: error.message || "Failed to update coach preferences" });
    }
  });

  // Get coach recaps for user (Premium feature)
  app.get("/api/users/:userId/coach-recaps", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const limit = parseInt(req.query.limit as string) || 10;
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      
      // Authorization check: user can only fetch their own recaps
      if (req.user?.id !== userId && !req.user?.isAdmin) {
        return res.status(403).json({ message: "Not authorized to view this user's recaps" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      if (!canAccessCapability(user, "ai_coach")) {
        return res.status(403).json({ message: "Premium subscription required for coach recaps" });
      }

      const recaps = await storage.getCoachRecapsByUserId(userId, limit);
      res.json({ recaps });
    } catch (error: any) {
      console.error('Coach recaps fetch error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch coach recaps" });
    }
  });

  // Full coach recap for Premium and the account's one complimentary run.
  app.get("/api/activities/:activityId/coach-recap", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      
      if (isNaN(activityId)) {
        return res.status(400).json({ message: "Invalid activity ID" });
      }
      
      const activity = await storage.getActivityById(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Activity not found" });
      }
      
      if (!await requireRunAnalysis(req, res, activity)) return;

      const recap = await storage.getCoachRecapByActivityId(activityId);
      res.json({ recap: recap || null });
    } catch (error: any) {
      console.error('Coach recap fetch error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch coach recap" });
    }
  });

  // Get coach recaps for a user (Premium feature)
  app.get("/api/coach-recaps", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const limit = parseInt(req.query.limit as string) || 20;
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      if (!canAccessCapability(user, "ai_coach")) {
        return res.status(403).json({ message: "Premium subscription required for coach recaps" });
      }
      
      const recaps = await storage.getCoachRecapsByUserId(userId, limit);
      res.json({ recaps });
    } catch (error: any) {
      console.error('Coach recaps list error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch coach recaps" });
    }
  });

  // Mark coach recap as viewed (Premium feature)
  app.patch("/api/coach-recaps/:recapId/viewed", authenticateJWT, async (req: any, res) => {
    try {
      const recapId = parseInt(req.params.recapId);
      
      if (isNaN(recapId)) {
        return res.status(400).json({ message: "Invalid recap ID" });
      }
      
      // Get the recap to verify ownership
      const recaps = await storage.getCoachRecapsByUserId(req.user?.id, 100);
      const recap = recaps.find(r => r.id === recapId);
      if (!recap && !req.user?.isAdmin) {
        return res.status(403).json({ message: "Not authorized to update this recap" });
      }
      
      await storage.markCoachRecapViewed(recapId);
      res.json({ success: true });
    } catch (error: any) {
      console.error('Coach recap mark viewed error:', error);
      res.status(500).json({ message: error.message || "Failed to mark recap as viewed" });
    }
  });

  // Disconnect Strava
  app.post("/api/strava/disconnect/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);

      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      // Only allow a user to disconnect their own Strava account
      if (req.user!.id !== userId) {
        return res.status(403).json({ message: "Forbidden" });
      }

      // Note: we intentionally KEEP stravaAthleteId so that if the user
      // reconnects later, they land back on the same account instead of
      // creating a duplicate NULL-email user via the Strava login flow.
      const updatedUser = await storage.updateUser(userId, {
        stravaConnected: false,
        stravaAccessToken: null,
        stravaRefreshToken: null,
      });
      
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Clear backend caches for this user
      deleteCachedByPrefix(`dashboard:${userId}:`);
      deleteCachedResponse(`chart:${userId}:7days`);
      deleteCachedResponse(`chart:${userId}:30days`);
      deleteCachedResponse(`chart:${userId}:90days`);
      deleteCachedResponse(`fitness:${userId}:30`);
      deleteCachedResponse(`fitness:${userId}:90`);
      deleteCachedResponse(`fitness:${userId}:180`);
      deleteCachedResponse(`fitness:${userId}:365`);
      console.log(`[CACHE] Cleared caches for user ${userId} after Strava disconnect`);

      res.json({ success: true });
    } catch (error: any) {
      console.error('Strava disconnect error:', error);
      res.status(500).json({ message: error.message || "Failed to disconnect Strava" });
    }
  });

  // Strava queue status and rate limiter monitoring (admin only)
  app.get("/api/strava/queue/status", authenticateAdmin, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const queueStats = await jobQueue.getStats();
      const rateLimitState = stravaClient.getRateLimitState();
      const userJobs = await jobQueue.getJobsForUser(userId);
      const metricsSnapshot = metrics.getSnapshot();
      
      res.json({
        queue: queueStats,
        rateLimit: {
          shortTermUsage: rateLimitState.shortTermUsage,
          shortTermLimit: rateLimitState.shortTermLimit,
          longTermUsage: rateLimitState.longTermUsage,
          longTermLimit: rateLimitState.longTermLimit,
          isPaused: rateLimitState.isPaused,
          pauseUntil: rateLimitState.pauseUntil,
          lastUpdated: rateLimitState.lastUpdated,
        },
        userJobs: {
          pending: userJobs.pending.length,
          processing: userJobs.processing.length,
          completed: userJobs.completed.length,
          failed: userJobs.failed.length,
        },
        metrics: metricsSnapshot,
      });
    } catch (error: any) {
      console.error('Queue status error:', error);
      res.status(500).json({ message: error.message || "Failed to get queue status" });
    }
  });

  // User sync status endpoint - for frontend progress polling
  app.get("/api/strava/sync-status", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const syncState = await storage.getSyncState(userId);
      
      if (!syncState) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Also get current queue state for this user
      const userJobs = await jobQueue.getJobsForUser(userId);
      
      res.json({
        syncStatus: syncState.syncStatus,
        syncProgress: syncState.syncProgress,
        syncTotal: syncState.syncTotal,
        syncError: syncState.syncError,
        lastSyncAt: syncState.lastSyncAt,
        lastIncrementalSince: syncState.lastIncrementalSince,
        queueState: {
          pendingJobs: userJobs.pending.length,
          processingJobs: userJobs.processing.length,
          completedJobs: userJobs.completed.length,
          failedJobs: userJobs.failed.length,
        },
      });
    } catch (error: any) {
      console.error('Sync status error:', error);
      res.status(500).json({ message: error.message || "Failed to get sync status" });
    }
  });

  // Repair endpoint to requeue activities missing hydration data
  // Now smarter: checks sync state to decide between full re-list vs just hydrate
  app.post("/api/strava/queue/repair/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const limit = parseInt(req.query?.limit as string) || 500;
      const forceRelist = req.body?.forceRelist === true;
      
      if (isNaN(userId) || req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Check sync state to decide repair strategy
      const syncState = await storage.getSyncState(userId);
      const user = await storage.getUser(userId);
      
      if (!user || !user.stravaAccessToken) {
        return res.status(400).json({ message: "User not connected to Strava" });
      }
      
      // If sync is currently running, don't allow repair
      if (syncState?.syncStatus === 'running') {
        return res.status(409).json({ 
          message: "Sync is currently in progress. Please wait for it to complete.",
          syncStatus: syncState.syncStatus,
        });
      }
      
      // If last sync failed or never completed, or forceRelist requested, do a full re-list
      const needsRelist = forceRelist || 
        syncState?.syncStatus === 'error' || 
        !syncState?.lastSyncAt;
      
      if (needsRelist) {
        // Free users get exactly one Strava sync. After that, block re-list until they upgrade.
        if (!canSyncFromStrava(user)) {
          return res.status(402).json({
            code: 'TRIAL_REQUIRED',
            message: "You've already used your one free Strava sync. Start a free Premium trial to re-sync.",
          });
        }

        // Full re-list: queue LIST_ACTIVITIES job to fetch all activities
        const { createListActivitiesJob } = await import("./services/queue/jobTypes");
        const maxActivities = isPaidPlan(user.subscriptionPlan ?? null, user.subscriptionStatus ?? null)
          ? 500
          : RATE_LIMITS.FREE_ACTIVITY_LIMIT;
        
        const job = await jobQueue.addJob(createListActivitiesJob(
          userId,
          1,       // Start from page 1
          200,     // Per page
          maxActivities,
          undefined, // No 'after' - fetch from beginning
          1        // Priority
        ));
        
        return res.json({ 
          success: true, 
          message: `Started full activity re-sync${syncState?.syncError ? ` (previous error: ${syncState.syncError})` : ''}`,
          strategy: 'relist',
          jobId: job.id,
        });
      }
      
      // Otherwise, just hydrate activities missing streams/laps
      const activitiesNeedingHydration = await storage.getActivitiesNeedingHydration(userId, limit);
      
      if (activitiesNeedingHydration.length === 0) {
        return res.json({ 
          success: true, 
          message: "All activities are fully hydrated", 
          strategy: 'hydrate',
          requeued: 0,
        });
      }
      
      const { createHydrateActivityJob } = await import("./services/queue/jobTypes");
      
      for (const activity of activitiesNeedingHydration) {
        const needsStreams = !activity.streamsData || !activity.streamsData.includes('"status":"not_available"');
        const needsLaps = !activity.lapsData || !activity.lapsData.includes('"status":"not_available"');
        
        if (needsStreams || needsLaps) {
          await jobQueue.addJob(createHydrateActivityJob(
            userId,
            activity.id,
            activity.stravaId,
            needsStreams,
            needsLaps,
            3
          ));
        }
      }
      
      res.json({ 
        success: true, 
        message: `Requeued ${activitiesNeedingHydration.length} activities for hydration`,
        strategy: 'hydrate',
        requeued: activitiesNeedingHydration.length,
      });
    } catch (error: any) {
      console.error('Queue repair error:', error);
      res.status(500).json({ message: error.message || "Failed to repair queue" });
    }
  });

  // Queue-based Strava sync (alternative to direct sync)
  app.post("/api/strava/queue/sync/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      let maxActivities = parseInt(req.body?.maxActivities) || 500;
      
      if (isNaN(userId) || req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const user = await storage.getUser(userId);
      if (!user || !user.stravaAccessToken) {
        return res.status(400).json({ message: "User not connected to Strava" });
      }

      // Free users get exactly one Strava sync. After that, block until they upgrade.
      if (!canSyncFromStrava(user)) {
        return res.status(402).json({
          code: 'TRIAL_REQUIRED',
          message: "You've already used your one free Strava sync. Start a free Premium trial to keep syncing new activities.",
        });
      }
      if (!isPaidPlan(user.subscriptionPlan ?? null, user.subscriptionStatus ?? null)) {
        maxActivities = Math.min(maxActivities, RATE_LIMITS.FREE_ACTIVITY_LIMIT);
      }

      // Get most recent activity for incremental sync
      const mostRecentActivity = await storage.getMostRecentActivityByUserId(userId);
      let afterTimestamp: number | undefined;
      
      if (mostRecentActivity?.startDate) {
        const recentStartDate = new Date(mostRecentActivity.startDate);
        afterTimestamp = Math.floor(recentStartDate.getTime() / 1000) - 3600;
      }

      // Add the initial LIST_ACTIVITIES job to the queue
      const job = await jobQueue.addJob(createListActivitiesJob(
        userId,
        1,
        200,
        maxActivities,
        afterTimestamp,
        1
      ));

      res.json({ 
        success: true, 
        message: "Sync job queued", 
        jobId: job.id,
        incremental: !!afterTimestamp,
      });
    } catch (error: any) {
      console.error('Queue sync error:', error);
      res.status(500).json({ message: error.message || "Failed to queue sync" });
    }
  });

  // Get activities suitable for aerobic decoupling analysis
  app.get("/api/activities/decoupling-suitable", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      
      // Get user for unit preference
      const user = await storage.getUser(userId);
      const unitPreference = user?.unitPreference || 'km';

      // Fetch recent activities with minimum 45 minutes duration and heart rate data
      const result = await storage.getActivitiesByUserIdPaginated(userId, {
        page: 1,
        pageSize: 20,
        minDistance: undefined,
        maxDistance: undefined,
        startDate: undefined,
        endDate: undefined,
      });

      // Filter for decoupling-suitable activities (60+ minutes, has HR data)
      const suitableActivities = result.activities.filter(activity => 
        activity.movingTime >= 3600 && // 60 minutes minimum
        activity.hasHeartrate &&
        activity.averageHeartrate !== null
      ).map(activity => {
        const distanceInKm = activity.distance / 1000;
        const distanceConverted = unitPreference === 'miles' ? distanceInKm * 0.621371 : distanceInKm;
        const pacePerKm = activity.distance > 0 ? (activity.movingTime / 60) / distanceInKm : 0;
        const paceConverted = unitPreference === 'miles' ? pacePerKm / 0.621371 : pacePerKm;

        return {
          id: activity.id,
          name: activity.name,
          distance: distanceConverted,
          distanceFormatted: distanceConverted.toFixed(2),
          movingTime: activity.movingTime,
          durationFormatted: `${Math.floor(activity.movingTime / 60)}:${String(Math.floor(activity.movingTime % 60)).padStart(2, '0')}`,
          averageHeartrate: activity.averageHeartrate,
          averageSpeed: activity.averageSpeed,
          paceFormatted: paceConverted > 0 ? `${Math.floor(paceConverted)}:${String(Math.round((paceConverted % 1) * 60)).padStart(2, '0')}` : "0:00",
          startDate: activity.startDate,
          distanceUnit: unitPreference === 'miles' ? 'mi' : 'km',
        };
      });

      res.json({ activities: suitableActivities });
    } catch (error: any) {
      console.error('Get decoupling-suitable activities error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch activities" });
    }
  });

  // Analyze training split (polarized vs pyramidal)
  app.get("/api/training-split/analyze", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const periodDays = parseInt(req.query.periodDays as string) || 28;
      
      // Get user for HR zones and preferences
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Calculate date range
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - periodDays);

      // Fetch activities with HR data in the period
      const result = await storage.getActivitiesByUserIdPaginated(userId, {
        page: 1,
        pageSize: 500, // Get all activities in period
        minDistance: undefined,
        maxDistance: undefined,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      });

      // Filter for activities with HR data
      const activitiesWithHR = result.activities.filter(activity => 
        activity.hasHeartrate && 
        activity.averageHeartrate !== null &&
        activity.movingTime >= 600 // At least 10 minutes
      );

      if (activitiesWithHR.length === 0) {
        return res.status(400).json({ 
          message: "No activities with heart rate data found in the selected period"
        });
      }

      // Estimate HR zones - use default values
      // TODO: Could enhance by adding maxHeartRate and thresholdHeartRate to user schema
      const hrMax = 185; // Default max HR estimate
      const lt1HR = Math.round(hrMax * 0.75); // ~75% HRmax (Zone 1/2 boundary)
      const lt2HR = Math.round(hrMax * 0.88); // ~88% HRmax (Zone 2/3 boundary)

      // Calculate time in each zone for each activity
      interface ActivityZones {
        activityId: number;
        date: Date;
        zone1Minutes: number;
        zone2Minutes: number;
        zone3Minutes: number;
      }

      const activityZones: ActivityZones[] = [];

      for (const activity of activitiesWithHR) {
        const avgHR = activity.averageHeartrate!;
        const durationMinutes = activity.movingTime / 60;

        // Simple estimation: allocate all time to the zone matching avg HR
        // In a real implementation, we'd fetch HR streams for detailed analysis
        let z1 = 0, z2 = 0, z3 = 0;
        
        if (avgHR < lt1HR) {
          z1 = durationMinutes;
        } else if (avgHR < lt2HR) {
          z2 = durationMinutes;
        } else {
          z3 = durationMinutes;
        }

        activityZones.push({
          activityId: activity.id,
          date: new Date(activity.startDate),
          zone1Minutes: z1,
          zone2Minutes: z2,
          zone3Minutes: z3,
        });
      }

      // Aggregate total time in zones
      const totalZ1 = activityZones.reduce((sum, a) => sum + a.zone1Minutes, 0);
      const totalZ2 = activityZones.reduce((sum, a) => sum + a.zone2Minutes, 0);
      const totalZ3 = activityZones.reduce((sum, a) => sum + a.zone3Minutes, 0);
      const totalMinutes = totalZ1 + totalZ2 + totalZ3;

      if (totalMinutes === 0) {
        return res.status(400).json({ message: "No valid training data found" });
      }

      // Calculate percentages
      const z1Pct = (totalZ1 / totalMinutes) * 100;
      const z2Pct = (totalZ2 / totalMinutes) * 100;
      const z3Pct = (totalZ3 / totalMinutes) * 100;

      // Classify distribution
      let classification = "Mixed";
      let classificationColor = "bg-gray-500";

      if (z1Pct >= 70 && z3Pct >= 10 && z2Pct <= 20) {
        classification = "Polarized";
        classificationColor = "bg-blue-500";
      } else if (z2Pct >= 25) {
        classification = "Threshold-Heavy";
        classificationColor = "bg-orange-500";
      } else if (z1Pct > z2Pct && z2Pct > z3Pct && z2Pct >= 10 && z2Pct <= 25) {
        classification = "Pyramidal";
        classificationColor = "bg-green-500";
      }

      // Generate weekly breakdown
      const weeks = Math.ceil(periodDays / 7);
      const weeklyData = [];
      
      for (let i = 0; i < weeks; i++) {
        const weekStart = new Date(startDate);
        weekStart.setDate(weekStart.getDate() + (i * 7));
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 7);

        const weekActivities = activityZones.filter(a => 
          a.date >= weekStart && a.date < weekEnd
        );

        const weekZ1 = weekActivities.reduce((sum, a) => sum + a.zone1Minutes, 0);
        const weekZ2 = weekActivities.reduce((sum, a) => sum + a.zone2Minutes, 0);
        const weekZ3 = weekActivities.reduce((sum, a) => sum + a.zone3Minutes, 0);

        weeklyData.push({
          week: `Week ${i + 1}`,
          zone1: Math.round(weekZ1),
          zone2: Math.round(weekZ2),
          zone3: Math.round(weekZ3),
          total: Math.round(weekZ1 + weekZ2 + weekZ3),
        });
      }

      // Generate recommendations
      const recommendations = [];
      
      if (classification === "Threshold-Heavy") {
        const reduceZ2 = Math.round((z2Pct - 20) * totalMinutes / 100);
        const addZ1 = Math.round(reduceZ2 * 0.7);
        const addZ3 = Math.round(reduceZ2 * 0.3);
        
        recommendations.push({
          zone: "Zone 1",
          adjustment: `+${addZ1} min/week`,
          rationale: "Increase aerobic base to balance intensity"
        });
        recommendations.push({
          zone: "Zone 2",
          adjustment: `-${reduceZ2} min/week`,
          rationale: "Reduce threshold work to prevent overtraining"
        });
        recommendations.push({
          zone: "Zone 3",
          adjustment: `+${addZ3} min/week`,
          rationale: "Add high-intensity to maintain fitness"
        });
      } else if (classification === "Polarized" || classification === "Pyramidal") {
        recommendations.push({
          zone: "Current Split",
          adjustment: "Maintain",
          rationale: "Your distribution is well-balanced for sustainable progress"
        });
        
        if (z3Pct < 15) {
          recommendations.push({
            zone: "Zone 3",
            adjustment: `+${Math.round((15 - z3Pct) * totalMinutes / 100)} min/week`,
            rationale: "Consider adding more high-intensity for speed development"
          });
        }
      } else {
        const targetZ1 = 75;
        const targetZ2 = 15;
        const targetZ3 = 10;
        
        const z1Delta = Math.round((targetZ1 - z1Pct) * totalMinutes / 100);
        const z2Delta = Math.round((targetZ2 - z2Pct) * totalMinutes / 100);
        const z3Delta = Math.round((targetZ3 - z3Pct) * totalMinutes / 100);
        
        if (Math.abs(z1Delta) > 30) {
          recommendations.push({
            zone: "Zone 1",
            adjustment: `${z1Delta > 0 ? '+' : ''}${z1Delta} min/week`,
            rationale: z1Delta > 0 ? "Build aerobic base" : "Reduce easy volume slightly"
          });
        }
        if (Math.abs(z2Delta) > 20) {
          recommendations.push({
            zone: "Zone 2",
            adjustment: `${z2Delta > 0 ? '+' : ''}${z2Delta} min/week`,
            rationale: z2Delta > 0 ? "Add threshold work" : "Reduce threshold volume"
          });
        }
        if (Math.abs(z3Delta) > 15) {
          recommendations.push({
            zone: "Zone 3",
            adjustment: `${z3Delta > 0 ? '+' : ''}${z3Delta} min/week`,
            rationale: z3Delta > 0 ? "Increase high-intensity" : "Reduce high-intensity volume"
          });
        }
      }

      const safeSummary = summarizeTrainingSplit(totalZ1, totalZ2, totalZ3, periodDays, user.coachGoal || "general");

      res.json({
        zone1Percent: safeSummary.zone1Percent,
        zone2Percent: safeSummary.zone2Percent,
        zone3Percent: safeSummary.zone3Percent,
        zone1Minutes: Math.round(totalZ1),
        zone2Minutes: Math.round(totalZ2),
        zone3Minutes: Math.round(totalZ3),
        totalMinutes: Math.round(totalMinutes),
        periodDays,
        weeksInPeriod: safeSummary.weeksInPeriod,
        weeklyAverageMinutes: safeSummary.weeklyAverageMinutes,
        classification: safeSummary.classification,
        classificationColor: safeSummary.classificationColor,
        weeklyData,
        recommendations: safeSummary.recommendations,
        hrZones: {
          lt1HR,
          lt2HR,
          hrMax,
        },
        activitiesAnalyzed: activitiesWithHR.length,
      });
    } catch (error: any) {
      console.error('Training split analysis error:', error);
      res.status(500).json({ message: error.message || "Failed to analyze training split" });
    }
  });

  // Race Predictor - Calculate race time prediction
  app.get(LATEST_RACE_ESTIMATE, authenticateJWT, async (req: any, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const { applicationSqlDatabase } = await import("./d1/runtimeDatabase");
      return res.json({ estimate: await readRaceEstimate(applicationSqlDatabase, req.user.id) });
    } catch {
      return res.status(503).json({ message: "Saved race estimate is temporarily unavailable." });
    }
  });
  app.put(LATEST_RACE_ESTIMATE, authenticateJWT, async (req: any, res) => {
    res.set("Cache-Control", "private, no-store");
    const parsed = raceEstimateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid race estimate." });
    try {
      const { applicationSqlDatabase } = await import("./d1/runtimeDatabase");
      await saveRaceEstimate(applicationSqlDatabase, req.user.id, parsed.data);
      return res.json({ estimate: parsed.data });
    } catch {
      return res.status(503).json({ message: "Could not save your race estimate." });
    }
  });
  app.post("/api/race-predictor/calculate", async (req, res) => {
    try {
      const { predictRaceTime } = await import("@shared/racePrediction");
      const result = predictRaceTime(req.body);
      res.json(result);
    } catch (error: any) {
      console.error('Race prediction error:', error);
      res.status(500).json({ message: error.message || "Failed to calculate race prediction" });
    }
  });

  // Race Predictor - Get suitable activities for base effort (recent race efforts)
  app.get("/api/race-predictor/suitable-activities", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      
      // Get user for unit preference
      const user = await storage.getUser(userId);
      const unitPreference = user?.unitPreference || 'km';

      // Fetch recent activities (last 90 days)
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 90);

      const recentActivities = await storage.getActivitiesByUserId(userId, 100, startDate, { summaryOnly: true });

      // Candidates are saved runs, not automatically detected race efforts.
      const { raceActivityCandidates } = await import("@shared/raceActivityCandidates");
      const suitableActivities = raceActivityCandidates(recentActivities.filter(a => new Date(a.startDate) <= endDate))
        .map(activity => {
          const distanceInKm = activity.distance / 1000;
          const distanceConverted = unitPreference === 'miles' ? distanceInKm * 0.621371 : distanceInKm;
          const pacePerKm = activity.distance > 0 ? (activity.movingTime / 60) / distanceInKm : 0;
          const paceConverted = unitPreference === 'miles' ? pacePerKm / 0.621371 : pacePerKm;

          return {
            id: activity.id,
            stravaId: activity.stravaId,
            name: activity.name,
            distance: activity.distance, // Keep in meters for calculation
            distanceFormatted: distanceConverted.toFixed(2),
            movingTime: activity.movingTime,
            raceTime: activity.raceTime,
            timeBasis: activity.timeBasis,
            isTaggedRace: activity.isTaggedRace,
            durationFormatted: `${Math.floor(activity.movingTime / 60)}:${String(Math.floor(activity.movingTime % 60)).padStart(2, '0')}`,
            averageSpeed: activity.averageSpeed,
            paceFormatted: paceConverted > 0 ? `${Math.floor(paceConverted)}:${String(Math.round((paceConverted % 1) * 60)).padStart(2, '0')}` : "0:00",
            startDate: activity.startDate,
            distanceUnit: unitPreference === 'miles' ? 'mi' : 'km',
          };
        })
        .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()); // Most recent first

      res.json({ activities: suitableActivities });
    } catch (error: any) {
      console.error('Get race predictor suitable activities error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch activities" });
    }
  });

  // Cadence Analyzer - Analyze cadence from activity
  app.post("/api/cadence/analyze", authenticateJWT, async (req: any, res) => {
    try {
      const { activityId } = req.body;
      const userId = req.user!.id;

      if (!activityId) {
        return res.status(400).json({ message: "Activity ID required" });
      }

      // Fetch activity
      const activity = await storage.getActivityById(activityId);
      if (!activity || activity.userId !== userId) {
        return res.status(404).json({ message: "Activity not found" });
      }

      // Check if activity has cadence data
      if (!activity.averageCadence) {
        return res.status(400).json({ message: "Activity does not have cadence data" });
      }

      // Parse streams data
      let streamsData: any = {};
      if (activity.streamsData) {
        try {
          streamsData = typeof activity.streamsData === 'string' 
            ? JSON.parse(activity.streamsData) 
            : activity.streamsData;
        } catch (e) {
          console.error('Failed to parse streams data:', e);
        }
      }

      // Extract cadence time series
      const times = streamsData.time?.data || [];
      // Strava cadence streams may be per-leg RPM while stored activity
      // summaries are steps/minute. Normalize at the analysis boundary so the
      // selected-run value and detailed result use the same unit exactly once.
      const cadences = (streamsData.cadence?.data || []).map((value: number) => normalizeCadenceToSpm(value));
      const velocities = streamsData.velocity_smooth?.data || [];

      if (cadences.length === 0) {
        // Trigger on-demand hydration if streams not available
        const needsStreams = !activity.streamsData || activity.streamsData === 'null';
        if (needsStreams) {
          await jobQueue.addJob(createHydrateActivityJob(
            userId,
            activity.id,
            activity.stravaId,
            true, // needsStreams
            !activity.lapsData, // needsLaps
            0 // Priority 0 = highest
          ));
          return res.status(202).json({ 
            message: "Fetching detailed activity data from Strava. Please try again in a few seconds.",
            hydrating: true
          });
        }
        return res.status(400).json({ message: "No cadence stream data available for this activity" });
      }

      // Sample and analyze
      const { sampleCadenceData, analyzeCadence } = await import("@shared/cadenceAnalysis");
      const sampledData = sampleCadenceData(times, cadences, velocities);
      
      const analysis = analyzeCadence({
        dataPoints: sampledData,
        activityDuration: activity.movingTime,
        activityName: activity.name,
        distance: activity.distance
      });

      res.json(analysis);
    } catch (error: any) {
      console.error('Cadence analysis error:', error);
      res.status(500).json({ message: error.message || "Failed to analyze cadence" });
    }
  });

  // Cadence Analyzer - Get suitable activities (45+ min with cadence data)
  app.get("/api/cadence/suitable-activities", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      
      // Get user for unit preference
      const user = await storage.getUser(userId);
      const unitPreference = user?.unitPreference || 'km';

      // Fetch recent activities (last 60 days)
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 60);

      const result = await storage.getActivitiesByUserIdPaginated(userId, {
        page: 1,
        pageSize: 100,
        minDistance: undefined,
        maxDistance: undefined,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      });

      // Filter for cadence-suitable activities (45+ min with cadence data)
      const suitableActivities = result.activities
        .filter(activity => 
          activity.movingTime >= 2700 && // At least 45 minutes
          activity.averageCadence !== null &&
          activity.averageCadence > 0
        )
        .map(activity => {
          const distanceInKm = activity.distance / 1000;
          const distanceConverted = unitPreference === 'miles' ? distanceInKm * 0.621371 : distanceInKm;

          return {
            id: activity.id,
            name: activity.name,
            distance: distanceConverted.toFixed(2),
            movingTime: activity.movingTime,
            durationFormatted: `${Math.floor(activity.movingTime / 60)}:${String(Math.floor(activity.movingTime % 60)).padStart(2, '0')}`,
            averageCadence: activity.averageCadence,
            startDate: activity.startDate,
            distanceUnit: unitPreference === 'miles' ? 'mi' : 'km',
          };
        })
        .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());

      res.json({ activities: suitableActivities });
    } catch (error: any) {
      console.error('Get cadence suitable activities error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch activities" });
    }
  });

  // Get activities heatmap data (GitHub-style contribution graph)
  app.get("/api/activities/heatmap", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const range = (req.query.range as string) || "3m"; // "3m" or "6m"
      
      const user = await storage.getUser(userId);
      const unitPreference = user?.unitPreference || 'km';
      
      // Calculate date range
      const endDate = new Date();
      const startDate = new Date();
      if (range === "6m") {
        startDate.setMonth(startDate.getMonth() - 6);
      } else {
        startDate.setMonth(startDate.getMonth() - 3);
      }
      
      // Fetch activities within the date range. Free users must NOT see
      // webhook-ingested locked runs in the heatmap: those are paid-only.
      const { isPaidPlan: heatmapIsPaid } = await import("./rateLimits");
      const heatmapIsPaidUser = heatmapIsPaid(user?.subscriptionPlan ?? null, user?.subscriptionStatus ?? null);
      const activities = await storage.getActivitiesByUserId(userId, 1000, startDate, { excludeLockedForFree: !heatmapIsPaidUser, summaryOnly: true });
      
      // Aggregate activities by day
      const dailyData: Map<string, { totalDistanceKm: number; activities: Array<{ id: number; name: string; distanceKm: number; grade?: string }> }> = new Map();
      
      for (const activity of activities) {
        if (!RUNNING_ACTIVITY_TYPES.includes(activity.type)) continue;
        
        const activityDate = new Date(activity.startDate);
        if (activityDate < startDate || activityDate > endDate) continue;
        
        const dateKey = activityDate.toISOString().split('T')[0]; // YYYY-MM-DD
        const distanceKm = activity.distance / 1000;
        
        if (!dailyData.has(dateKey)) {
          dailyData.set(dateKey, { totalDistanceKm: 0, activities: [] });
        }
        
        const dayData = dailyData.get(dateKey)!;
        dayData.totalDistanceKm += distanceKm;
        dayData.activities.push({
          id: activity.id,
          name: activity.name,
          distanceKm: distanceKm,
          grade: activity.cachedGrade || undefined
        });
      }
      
      // Generate all days in range with empty days filled
      const result: Array<{ date: string; totalDistanceKm: number; activities: Array<{ id: number; name: string; distanceKm: number; grade?: string }> }> = [];
      const current = new Date(startDate);
      
      while (current <= endDate) {
        const dateKey = current.toISOString().split('T')[0];
        const dayData = dailyData.get(dateKey);
        
        result.push({
          date: dateKey,
          totalDistanceKm: dayData?.totalDistanceKm || 0,
          activities: dayData?.activities || []
        });
        
        current.setDate(current.getDate() + 1);
      }
      
      // Calculate max distance for color scaling
      const maxDistance = Math.max(...result.map(d => d.totalDistanceKm), 0);
      
      res.json({
        days: result,
        maxDistance,
        rangeStart: startDate.toISOString().split('T')[0],
        rangeEnd: endDate.toISOString().split('T')[0],
        unitPreference
      });
    } catch (error: any) {
      console.error('Get activities heatmap error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch heatmap data" });
    }
  });

  // Get all activities for a user with pagination and filtering
  app.get("/api/activities", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = parseInt(req.query.pageSize as string) || 25;
      const minDistance = req.query.minDistance ? parseFloat(req.query.minDistance as string) : undefined;
      const maxDistance = req.query.maxDistance ? parseFloat(req.query.maxDistance as string) : undefined;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;

      // Get user for unit preference
      const user = await storage.getUser(userId);
      const unitPreference = user?.unitPreference || 'km';

      // Convert distance filters to meters based on unit preference
      let minDistanceMeters = minDistance;
      let maxDistanceMeters = maxDistance;
      
      if (minDistance) {
        minDistanceMeters = unitPreference === 'miles' ? minDistance * 1609.34 : minDistance * 1000;
      }
      if (maxDistance) {
        maxDistanceMeters = unitPreference === 'miles' ? maxDistance * 1609.34 : maxDistance * 1000;
      }

      // Free users only see their most-recent N activities (the count cap
      // for the free-tier funnel). We enforce by computing the cutoff date
      // of the user's Nth-most-recent activity FIRST (independent of any
      // filters the client supplied) and using it as a floor on startDate.
      // This prevents free users from bypassing the cap by paging or
      // distance/date-filtering into older activities.
      const freeLimit = getFreeActivityLimit(user?.subscriptionPlan ?? null, user?.subscriptionStatus ?? null);
      let effectiveStartDate = startDate;
      let freeCapInfo: { capped: true; limit: number } | undefined;

      if (freeLimit !== null) {
        // Webhook-ingested activities (marked lockedForFree) are excluded
        // from the visible cap: free users see only their original 10-run
        // window, and new post-run activities are unlocked behind the
        // upgrade CTA on the detail page.
        const newestN = await storage.getActivitiesByUserId(userId, freeLimit, undefined, { excludeLockedForFree: true });
        if (newestN.length === 0) {
          return res.json({
            activities: [],
            total: 0,
            page,
            pageSize,
            totalPages: 0,
            freeTier: { capped: true, limit: freeLimit },
          });
        }
        // Activities are returned newest-first; the last entry is the oldest
        // one inside the allowed window.
        const cutoff = new Date(newestN[newestN.length - 1].startDate);
        const cutoffIso = cutoff.toISOString();
        if (!effectiveStartDate || new Date(effectiveStartDate) < cutoff) {
          effectiveStartDate = cutoffIso;
        }
        freeCapInfo = { capped: true, limit: freeLimit };
      }

      const result = await storage.getActivitiesByUserIdPaginated(userId, {
        page,
        pageSize,
        minDistance: minDistanceMeters,
        maxDistance: maxDistanceMeters,
        startDate: effectiveStartDate,
        endDate,
        excludeLockedForFree: freeLimit !== null,
      });

      if (freeCapInfo) {
        // Belt-and-suspenders: never report more than the cap to the client.
        result.total = Math.min(result.total, freeCapInfo.limit);
        result.totalPages = Math.ceil(result.total / pageSize);
      }

      // A grade is only trustworthy after the complete verdict pipeline has
      // analyzed the activity. Do not invent a grade from the current page or
      // filters; that made the same run change grade as the user browsed.
      const activitiesWithGrades = (result.activities || []).map((activity: any) => ({
        ...activity,
        grade: activity.cachedGrade || null,
      }));

      res.json({ ...result, activities: activitiesWithGrades });
    } catch (error: any) {
      console.error('Get activities error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch activities" });
    }
  });

  // Get activities with polylines for heatmap visualization
  app.get("/api/activities/routes", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const requestedLimit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 30));
      
      // Free users: webhook-ingested activities (lockedForFree) must not
      // leak into the heatmap. Filter them out post-fetch since the helper
      // doesn't support a lock filter yet.
      const routesUser = await storage.getUser(userId);
      const { isPaidPlan: routesIsPaid } = await import("./rateLimits");
      const routesIsPaidUser = routesIsPaid(routesUser?.subscriptionPlan ?? null, routesUser?.subscriptionStatus ?? null);
      const freeRouteLimit = getFreeActivityLimit(routesUser?.subscriptionPlan ?? null, routesUser?.subscriptionStatus ?? null);
      let visibleActivityCount: number | null = null;
      let routes = await storage.getActivitiesWithPolylines(userId, routesIsPaidUser ? requestedLimit : 100);
      if (!routesIsPaidUser) {
        // The map must use the exact same newest-N activity window as the
        // free activity list. Filtering only locked webhook rows allowed old
        // initial-sync routes to appear on the map and made its count exceed
        // the visible activity count.
        const visibleActivities = await storage.getActivitiesByUserId(
          userId,
          freeRouteLimit ?? 0,
          undefined,
          { excludeLockedForFree: true },
        );
        const visibleIds = new Set(visibleActivities.map((activity) => activity.id));
        visibleActivityCount = visibleIds.size;
        routes = routes.filter((route: any) => visibleIds.has(route.id) && !route.lockedForFree);
      }
      
      // Filter out activities without polylines and format for frontend
      // Use detailed polyline if summary polyline is not available
      const routesWithPolylines = routes
        .filter(route => route.polyline || route.detailedPolyline)
        .slice(0, requestedLimit)
        .map(route => ({
          id: route.id,
          name: route.name,
          distance: route.distance,
          startDate: route.startDate,
          polyline: route.polyline || route.detailedPolyline,
        }));
      
      res.json({ 
        routes: routesWithPolylines,
        count: routesWithPolylines.length,
        visibleActivityCount,
      });
    } catch (error: any) {
      console.error('Get routes error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch routes" });
    }
  });

  // 2025 Running Wrapped - Year in Review stats
  app.get("/api/wrapped/2025", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Get all activities for 2025
      const activities = await storage.getActivitiesByUserId(userId);
      const runningTypes = ['Run', 'TrailRun', 'VirtualRun'];
      
      // Filter to 2025 running activities only
      const activities2025 = activities.filter(a => {
        const activityDate = new Date(a.startDate);
        return activityDate.getFullYear() === 2025 && runningTypes.includes(a.type);
      });

      if (activities2025.length === 0) {
        return res.json({
          hasData: false,
          message: "No running activities found for 2025"
        });
      }

      // Calculate stats
      const totalDistanceMeters = activities2025.reduce((sum, a) => sum + (a.distance || 0), 0);
      const totalTimeSeconds = activities2025.reduce((sum, a) => sum + (a.movingTime || 0), 0);
      const totalRuns = activities2025.length;
      
      // Longest run
      const longestRun = activities2025.reduce((max, a) => 
        (a.distance || 0) > (max.distance || 0) ? a : max, activities2025[0]);
      
      // Fastest pace (lowest min/km for runs over 1km)
      const runsOver1km = activities2025.filter(a => (a.distance || 0) >= 1000);
      let fastestPace = null;
      let fastestPaceActivity = null;
      if (runsOver1km.length > 0) {
        fastestPaceActivity = runsOver1km.reduce((fastest, a) => {
          const paceA = a.movingTime / (a.distance / 1000);
          const paceFastest = fastest.movingTime / (fastest.distance / 1000);
          return paceA < paceFastest ? a : fastest;
        }, runsOver1km[0]);
        fastestPace = fastestPaceActivity.movingTime / (fastestPaceActivity.distance / 1000);
      }

      // Most active month
      const monthCounts: Record<number, number> = {};
      activities2025.forEach(a => {
        const month = new Date(a.startDate).getMonth();
        monthCounts[month] = (monthCounts[month] || 0) + 1;
      });
      const mostActiveMonth = Object.entries(monthCounts).reduce((max, [month, count]) => 
        count > max.count ? { month: parseInt(month), count } : max, { month: 0, count: 0 });
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 
                          'July', 'August', 'September', 'October', 'November', 'December'];

      // Favorite day of week
      const dayCounts: Record<number, number> = {};
      activities2025.forEach(a => {
        const day = new Date(a.startDate).getDay();
        dayCounts[day] = (dayCounts[day] || 0) + 1;
      });
      const favoriteDay = Object.entries(dayCounts).reduce((max, [day, count]) => 
        count > max.count ? { day: parseInt(day), count } : max, { day: 0, count: 0 });
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

      // Average distance per run
      const avgDistanceMeters = totalDistanceMeters / totalRuns;

      // Total elevation gain
      const totalElevationGain = activities2025.reduce((sum, a) => sum + (a.totalElevationGain || 0), 0);

      // Calculate percentile compared to all platform users (simplified)
      const platformStats = await storage.getPlatformStats();
      const avgMilesPerUser = platformStats.totalDistance / 1609.34 / Math.max(platformStats.totalUsers, 1);
      const userMiles = totalDistanceMeters / 1609.34;
      const percentile = Math.min(99, Math.round((userMiles / Math.max(avgMilesPerUser * 2, 1)) * 50));

      // Fetch top AI insights for the user
      const allInsights = await storage.getAIInsightsByUserId(userId);
      const topInsights = allInsights
        .filter(i => ['performance', 'recommendation', 'pattern'].includes(i.type))
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 2)
        .map(i => ({
          type: i.type,
          title: i.title,
          content: i.content.length > 100 ? i.content.substring(0, 100) + '...' : i.content
        }));

      // Unit conversions
      const unitPref = user.unitPreference || 'km';
      const distanceMultiplier = unitPref === 'miles' ? 0.000621371 : 0.001;
      const distanceUnit = unitPref === 'miles' ? 'mi' : 'km';
      const elevationUnit = unitPref === 'miles' ? 'ft' : 'm';
      const elevationMultiplier = unitPref === 'miles' ? 3.28084 : 1;

      res.json({
        hasData: true,
        year: 2025,
        stats: {
          totalDistance: Math.round(totalDistanceMeters * distanceMultiplier * 10) / 10,
          totalDistanceUnit: distanceUnit,
          totalHours: Math.round(totalTimeSeconds / 3600 * 10) / 10,
          totalRuns,
          longestRun: {
            distance: Math.round((longestRun.distance || 0) * distanceMultiplier * 10) / 10,
            name: longestRun.name,
            date: longestRun.startDate
          },
          fastestPace: fastestPace ? {
            paceMinutes: Math.floor(fastestPace / 60),
            paceSeconds: Math.round(fastestPace % 60),
            activityName: fastestPaceActivity?.name,
            date: fastestPaceActivity?.startDate
          } : null,
          mostActiveMonth: {
            name: monthNames[mostActiveMonth.month],
            runCount: mostActiveMonth.count
          },
          favoriteDay: {
            name: dayNames[favoriteDay.day],
            runCount: favoriteDay.count
          },
          avgDistancePerRun: Math.round(avgDistanceMeters * distanceMultiplier * 10) / 10,
          totalElevationGain: Math.round(totalElevationGain * elevationMultiplier),
          elevationUnit,
          percentile,
          unitPreference: unitPref
        },
        userName: user.firstName || user.username || 'Runner',
        aiInsights: topInsights
      });
    } catch (error: any) {
      console.error('Wrapped 2025 error:', error);
      res.status(500).json({ message: error.message || "Failed to generate wrapped stats" });
    }
  });

  // Get activity details
  app.delete("/api/activities/:activityId", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      const userId = req.user!.id;

      if (isNaN(activityId)) {
        return res.status(400).json({ message: "Invalid activity ID" });
      }

      const activity = await storage.getActivityById(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Activity not found" });
      }

      if (activity.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }

      await storage.deleteActivity(activityId);
      deleteCachedByPrefix(`dashboard:${userId}:`);
      deleteCachedByPrefix(`chart:${userId}:`);
      deleteCachedByPrefix(`fitness:${userId}:`);
      deleteCachedResponse(`analytics-batch:${userId}`);
      deleteCachedResponse(`predictions:${userId}`);
      res.json({ message: "Activity deleted successfully" });
    } catch (error: any) {
      console.error('Delete activity error:', error);
      res.status(500).json({ message: error.message || "Failed to delete activity" });
    }
  });

  app.get("/api/activities/:activityId", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      
      if (isNaN(activityId)) {
        return res.status(400).json({ message: "Invalid activity ID" });
      }

      const activity = await storage.getActivityById(activityId);
      
      if (!activity) {
        return res.status(404).json({ message: "Activity not found" });
      }

      // Ownership check: activity detail is private per-user.
      if (activity.userId !== req.user.id) {
        return res.status(404).json({ message: "Activity not found" });
      }

      let user = await storage.getUser(activity.userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // A direct link can be the first page opened following an import.
      // Only the existing server-side selection can assign the free run.
      if (!user.premiumPreview && user.stravaConnected && user.subscriptionPlan === "free" && !hasPremiumAccess(user)) {
        const { createPremiumPreviewForUser } = await import("./services/premiumPreview");
        await createPremiumPreviewForUser(user.id).catch(() => {});
        user = await storage.getUser(user.id) ?? user;
      }
      res.set('Cache-Control', 'private, no-store');
      const freeRunAnalysis = isFreeAnalysisRun(user, activity);
      const mayViewDeepDive = canViewRunAnalysis(user, activity);
      const isLocked = !!activity.lockedForFree && !mayViewDeepDive;

      // When locked, return ONLY preview-safe fields (name, date, totals).
      // No streams, laps, HR, splits, GPS: those are paid-only.
      if (isLocked) {
        const units = runUnitLabels(user.unitPreference);
        return res.json({
          locked: true,
          activity: {
            id: activity.id,
            name: activity.name,
            startDate: activity.startDate,
            type: activity.type,
            formattedDistance: formatRunDistance(activity.distance, user.unitPreference),
            formattedDuration: formatRunDuration(activity.movingTime),
            formattedPace: formatRunPace(activity.movingTime, activity.distance, user.unitPreference),
            distanceUnit: units.distanceUnit,
            paceUnit: units.paceUnit,
            unitPreference: user.unitPreference,
            locked: true,
            deepDiveLocked: true,
          },
        });
      }

      // Format activity data with unit conversions
      const units = runUnitLabels(user.unitPreference);
      
      const {
        streamsData,
        lapsData,
        detailedPolyline,
        averageHeartrate,
        maxHeartrate,
        averageCadence,
        maxCadence,
        averageWatts,
        maxWatts,
        sufferScore,
        ...activitySummary
      } = activity;
      const formattedActivity = {
        ...activitySummary,
        ...(mayViewDeepDive ? {
          streamsData,
          lapsData,
          detailedPolyline,
          averageHeartrate,
          maxHeartrate,
          averageCadence,
          maxCadence,
          averageWatts,
          maxWatts,
          sufferScore,
        } : {}),
        formattedDistance: formatRunDistance(activity.distance, user.unitPreference),
        formattedPace: formatRunPace(activity.movingTime, activity.distance, user.unitPreference),
        formattedDuration: formatRunDuration(activity.movingTime),
        formattedSpeed: user.unitPreference === "miles" ? 
          (activity.averageSpeed * 2.23694).toFixed(1) : 
          (activity.averageSpeed * 3.6).toFixed(1),
        formattedMaxSpeed: user.unitPreference === "miles" ? 
          (activity.maxSpeed * 2.23694).toFixed(1) : 
          (activity.maxSpeed * 3.6).toFixed(1),
        unitPreference: user.unitPreference,
        distanceUnit: units.distanceUnit,
        paceUnit: units.paceUnit,
        speedUnit: user.unitPreference === "miles" ? "mph" : "km/h",
        // Include GPS coordinates for mapping
        startLatitude: activity.startLatitude,
        startLongitude: activity.startLongitude,
        endLatitude: activity.endLatitude,
        endLongitude: activity.endLongitude,
        locked: isLocked,
        deepDiveLocked: !mayViewDeepDive,
      };

      res.json({ activity: formattedActivity, locked: isLocked, freeRunAnalysis });
    } catch (error: any) {
      console.error('Activity fetch error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch activity" });
    }
  });

  // Small, owner-scoped status read for native polling. Do not resend the
  // potentially large streams/route payload on every preparation check.
  app.get("/api/activities/:activityId/hydrate", authenticateJWT, async (req: any, res) => {
    const activityId = Number(req.params.activityId);
    if (!Number.isSafeInteger(activityId) || activityId <= 0) return res.status(400).json({ message: "Invalid activity ID" });
    try {
      if (isCloudflareRuntime()) {
        const { applicationSqlDatabase } = await import("./d1/runtimeDatabase");
        const row = await applicationSqlDatabase.prepare(
          "SELECT id,user_id,strava_id,type,laps_data,hydration_status FROM activities WHERE id=? AND user_id=?"
        ).bind(activityId, req.user.id).first<{ id: number; user_id: number; strava_id: string | null; type: string | null; laps_data: string | null; hydration_status: string | null }>();
        if (!row) return res.status(404).json({ message: "Activity not found" });
        if (!await requireRunAnalysis(req, res, { id: row.id, userId: row.user_id, stravaId: row.strava_id, type: row.type })) return;
        return res.json({ lapsData: row.laps_data, hydrationStatus: row.hydration_status });
      }
      const activity = await storage.getActivityByIdForUser(activityId, req.user.id);
      if (!activity) return res.status(404).json({ message: "Activity not found" });
      if (!await requireRunAnalysis(req, res, activity)) return;
      res.json({ lapsData: activity.lapsData, hydrationStatus: activity.hydrationStatus });
    } catch {
      res.status(500).json({ message: "Could not read run preparation" });
    }
  });

  // On-demand activity hydration - fetches streams/laps when needed
  app.post("/api/activities/:activityId/hydrate", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      
      if (isNaN(activityId)) {
        return res.status(400).json({ message: "Invalid activity ID" });
      }
      const activity = await storage.getActivityByIdForUser(activityId, req.user.id);
      if (!activity) {
        return res.status(404).json({ message: "Activity not found" });
      }

      const hydrateOwner = await requireRunAnalysis(req, res, activity);
      if (!hydrateOwner) return;

      const { queueRunEnrichment } = await import("./services/runEnrichment");
      const result = await queueRunEnrichment(hydrateOwner, activity);
      res.json({
        success: true,
        message: result.hydrationQueued ? "Run details are being prepared" :
          result.recapQueued ? "Coach analysis is being prepared" : "Activity already hydrated",
        ...result,
        queuePosition: result.hydrationQueued || result.recapQueued
          ? (await jobQueue.getStats()).pending : 0,
      });
    } catch (error: any) {
      console.error('Activity hydration error:', error);
      res.status(500).json({ message: error.message || "Failed to hydrate activity" });
    }
  });

  // Bulk hydration endpoint - hydrate activities that need streams for specific tools
  app.post("/api/activities/hydrate-bulk", authenticateJWT, async (req: any, res) => {
    try {
      const { activityIds, limit = 50 } = req.body;
      const userId = req.user.id;
      
      // Get activities that need hydration
      let activities: Activity[];
      if (activityIds && Array.isArray(activityIds)) {
        // Hydrate specific activities
        const allActivities = await Promise.all(
          activityIds.slice(0, limit).map((id: number) => storage.getActivityById(id))
        );
        activities = allActivities.filter((a): a is Activity => a !== null && a.userId === userId && !a.streamsData);
      } else {
        // Get activities that need hydration for this user
        activities = await storage.getActivitiesNeedingHydration(userId, limit);
      }
      
      if (activities.length === 0) {
        return res.json({ 
          success: true, 
          message: "No activities need hydration",
          queued: 0
        });
      }
      
      // Queue hydration jobs with high priority
      let queued = 0;
      for (const activity of activities) {
        await jobQueue.addJob(createHydrateActivityJob(
          userId,
          activity.id,
          activity.stravaId,
          true, // needsStreams
          !activity.lapsData, // needsLaps
          1 // Priority 1 = high
        ));
        queued++;
      }
      
      console.log(`[Bulk Hydration] Queued ${queued} activities for user ${userId}`);
      
      res.json({ 
        success: true, 
        message: `Queued ${queued} activities for hydration`,
        queued
      });
    } catch (error: any) {
      console.error('Bulk hydration error:', error);
      res.status(500).json({ message: error.message || "Failed to queue bulk hydration" });
    }
  });

  // Subscription status endpoint - Returns Premium for all users (no payment required)
  app.get("/api/subscription/status", authenticateJWT, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json({ 
        status: 'active',
        plan: 'premium'
      });
    } catch (error: any) {
      console.error('Subscription status error:', error);
      res.status(500).json({ message: error.message || "Failed to get subscription status" });
    }
  });

  // Browser reconnect uses runtime configuration, an authenticated start and
  // signed, expiring, browser-bound state. Never accept a plain account ID.
  registerWebStravaConnect(app, {
    authenticate: authenticateJWT,
    clientId: () => webStravaClientId(),
    signingSecret: getJwtSecret,
    getUser: id => storage.getUser(id),
    findAthlete: id => storage.getUserByStravaAthleteId(id),
    exchange: code => stravaService.exchangeCodeForTokens(code),
    save: (id, connection) => storage.updateUser(id, connection),
    afterConnect: async userId => {
      let sync: "queued" | "upgrade_required" | "unavailable" = "unavailable";
      try {
        const connectedUser = await storage.getUser(userId);
        if (connectedUser && canSyncFromStrava(connectedUser)) {
          const cap = getInitialSyncCap(
            connectedUser.subscriptionPlan ?? null,
            connectedUser.subscriptionStatus ?? null,
            200
          );
          await jobQueue.addJob(createListActivitiesJob(userId, 1, 200, cap));
          sync = "queued";
          console.log(`[Strava] Queued initial activity sync for user ${userId} (cap=${cap})`);
        } else if (connectedUser) {
          sync = "upgrade_required";
          console.log(`[Strava] Skipped resync for free user ${userId} on reconnect (already used one-time sync)`);
        }
      } catch (syncError) {
        console.error('Failed to queue initial sync:', syncError);
      }

      // Trigger drip campaign transition from segment_a to segment_b
      try {
        await dripCampaignService.onStravaConnected(userId);
        console.log(`[DripCampaign] Strava callback triggered segment transition for user ${userId}`);
      } catch (campaignError) {
        console.error('Drip campaign trigger failed in Strava callback:', campaignError);
      }

      return sync;
    },
  });

  // Manual Strava activity sync endpoint
  app.post("/api/strava/sync-activities", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      let { maxActivities = 500 } = req.body;

      const user = await storage.getUser(userId);
      if (!user || !user.stravaConnected) {
        return res.status(400).json({ message: "Strava not connected" });
      }

      // Free users get exactly one Strava sync. After that, block until they upgrade.
      if (!canSyncFromStrava(user)) {
        return res.status(402).json({
          code: 'TRIAL_REQUIRED',
          message: "You've already used your one free Strava sync. Start a free Premium trial to keep syncing new activities.",
        });
      }
      if (!isPaidPlan(user.subscriptionPlan ?? null, user.subscriptionStatus ?? null)) {
        maxActivities = Math.min(maxActivities, RATE_LIMITS.FREE_ACTIVITY_LIMIT);
      }

      const result = await stravaService.syncActivitiesForUser(userId, maxActivities);
      
      // Auto-generate AI insights only if new activities were synced
      if (result.syncedCount > 0) {
        try {
          await aiService.generateInsights(userId);
          console.log('AI insights regenerated after manual sync');
        } catch (error) {
          console.error('Error generating AI insights after sync:', error);
        }
        
        // Check and auto-complete goals based on new activities
        try {
          const goalsResult = await goalsService.checkAndCompleteGoals(userId);
          if (goalsResult.completedGoals > 0) {
            console.log(`Auto-completed ${goalsResult.completedGoals} goals for user ${userId}`);
          }
        } catch (error) {
          console.error('Error checking goals after sync:', error);
        }
        
        // Invalidate cache for user's dashboard and chart data since new data was synced
        deleteCachedByPrefix(`dashboard:${userId}:`);
        deleteCachedResponse(`chart:${userId}:30days`);
        console.log(`Cache invalidated for user ${userId} after syncing ${result.syncedCount} new activities`);
      }
      
      res.json({
        success: true,
        syncedCount: result.syncedCount,
        totalActivities: result.totalActivities,
        message: `Successfully synced ${result.syncedCount} new activities out of ${result.totalActivities} total activities`
      });
    } catch (error: any) {
      console.error('Manual sync error:', error);
      res.status(500).json({ message: error.message || "Failed to sync activities" });
    }
  });

  // Create a demo user for testing
  app.post("/api/demo/user", async (req, res) => {
    try {
      const user = await storage.createUser({
        email: "demo@runner.com",
        username: "demo_runner",
        password: "demo123",
      });

      // Add some demo activities for testing
      const demoActivities = [
        {
          userId: user.id,
          stravaId: "demo_1",
          name: "Morning Run",
          distance: 5200, // 5.2km in meters
          movingTime: 1560, // 26 minutes
          totalElevationGain: 45,
          averageSpeed: 3.33, // m/s
          maxSpeed: 4.5,
          averageHeartrate: 165,
          maxHeartrate: 180,
          startDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
          type: "Run",
        },
        {
          userId: user.id,
          stravaId: "demo_2", 
          name: "Easy Recovery Run",
          distance: 3800, // 3.8km
          movingTime: 1320, // 22 minutes
          totalElevationGain: 20,
          averageSpeed: 2.88, // m/s
          maxSpeed: 3.2,
          averageHeartrate: 145,
          maxHeartrate: 160,
          startDate: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), // 4 days ago
          type: "Run",
        },
        {
          userId: user.id,
          stravaId: "demo_3",
          name: "Tempo Run",
          distance: 8000, // 8km
          movingTime: 2400, // 40 minutes
          totalElevationGain: 80,
          averageSpeed: 3.33, // m/s
          maxSpeed: 4.0,
          averageHeartrate: 175,
          maxHeartrate: 185,
          startDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), // 6 days ago
          type: "Run",
        }
      ];

      for (const activity of demoActivities) {
        await storage.createActivity(activity);
      }

      res.json({ user });
    } catch (error: any) {
      console.error('Demo user creation error:', error);
      res.status(500).json({ message: "Failed to create demo user" });
    }
  });

  // ML Features - Race Predictions
  app.get("/api/ml/predictions/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!await requireCapability(req, res, "race_predictions")) return;

      // Check cache first
      const cacheKey = `predictions:${userId}`;
      const cachedData = getCachedResponse(cacheKey);
      if (cachedData) {
        // Prevent browser caching with 304 responses
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.set('Pragma', 'no-cache');
        return res.json(cachedData);
      }

      const predictions = await mlService.predictRacePerformance(userId);
      const response = { predictions };
      
      // Cache the result
      setCachedResponse(cacheKey, response);
      
      res.json(response);
    } catch (error: any) {
      console.error('Race prediction error:', error);
      res.status(500).json({ message: error.message || "Failed to generate race predictions" });
    }
  });

  // ML Features - Training Plans
  app.post("/api/ml/training-plan/:userId", authenticateJWT, async (req: any, res) => {
    const startTime = Date.now();
    try {
      const userId = parseInt(req.params.userId);
      const { 
        weeks = 4, 
        goal = 'general', 
        daysPerWeek = 4, 
        targetDistance, 
        raceDate,
        fitnessLevel = 'intermediate'
      } = req.body;
      
      console.log(`[Training Plan] Request received for user ${userId}:`, { weeks, goal, daysPerWeek, targetDistance, raceDate, fitnessLevel });
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!await requireCapability(req, res, "training_plans")) return;

      const params = {
        weeks,
        goal,
        daysPerWeek,
        targetDistance,
        raceDate,
        fitnessLevel
      };

      console.log("[Training Plan] Generating plan with the configured coach model...");
      const trainingPlan = await mlService.generateTrainingPlan(userId, params, req.get("X-RunAnalytics-Language"));
      const generationTime = Date.now() - startTime;
      console.log(`[Training Plan] Model generation completed in ${generationTime}ms`);
      
      // Save the training plan to database with metadata
      console.log(`[Training Plan] Saving plan to database...`);
      await storage.createTrainingPlan({
        userId,
        weeks,
        planData: trainingPlan
      });
      console.log(`[Training Plan] Plan saved successfully`);
      
      // Invalidate batch analytics cache so it includes the new plan
      deleteCachedResponse(`analytics-batch:${userId}`);
      console.log(`[Training Plan] Invalidated batch cache for user ${userId}`);
      
      res.json({ trainingPlan });
    } catch (error: any) {
      const errorTime = Date.now() - startTime;
      console.error(`[Training Plan] Generation error after ${errorTime}ms:`, error);
      res.status(500).json({ message: error.message || "Failed to generate training plan" });
    }
  });

  // Get latest training plan
  app.get("/api/ml/training-plan/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!await requireCapability(req, res, "training_plans")) return;

      const savedPlan = await storage.getLatestTrainingPlan(userId);
      
      if (savedPlan) {
        res.json({ trainingPlan: savedPlan.planData });
      } else {
        res.json({ trainingPlan: null });
      }
    } catch (error: any) {
      console.error('Error fetching training plan:', error);
      res.status(500).json({ message: error.message || "Failed to fetch training plan" });
    }
  });

  // Delete training plans
  app.delete("/api/ml/training-plan/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      await storage.deleteTrainingPlans(userId);
      res.json({ success: true, message: "Training plan deleted" });
    } catch (error: any) {
      console.error('Error deleting training plan:', error);
      res.status(500).json({ message: error.message || "Failed to delete training plan" });
    }
  });

  // Goals Progress Tracking
  app.get("/api/goals/progress/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      if (req.user.id !== userId) return res.status(403).json({ message: 'Access denied' });
      const activities = await storage.getActivitiesByUserId(req.user.id, 100);
      
      // Calculate current month's progress
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      
      const currentMonthActivities = activities.filter(activity => {
        const activityDate = new Date(activity.startDate);
        return activityDate.getMonth() === currentMonth && activityDate.getFullYear() === currentYear;
      });

      // Calculate monthly distance (convert from meters to km)
      const monthlyDistance = currentMonthActivities.reduce((total, activity) => {
        return total + ((activity.distance || 0) / 1000); // Convert meters to km
      }, 0);

      // Calculate best 5K time from recent activities
      const fiveKActivities = activities.filter(activity => {
        const distance = (activity.distance || 0) / 1000; // Convert to km
        return distance >= 4.5 && distance <= 5.5; // 5K range
      }).sort((a, b) => (a.movingTime || 0) - (b.movingTime || 0));

      const best5K = fiveKActivities[0];
      
      // Calculate weekly distance (last 7 days)
      const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const weeklyActivities = activities.filter(activity => {
        return new Date(activity.startDate) >= oneWeekAgo;
      });
      
      const weeklyDistance = weeklyActivities.reduce((total, activity) => {
        return total + ((activity.distance || 0) / 1000); // Convert meters to km
      }, 0);

      // Format distance based on user preference
      const isMetric = user.unitPreference === 'km' || user.unitPreference === null;
      
      const goals = [];

      // Monthly distance goal
      const monthlyTarget = isMetric ? 150 : 93; // 150km or 93 miles
      const monthlyProgress = Math.round((monthlyDistance / monthlyTarget) * 100);
      const daysLeftInMonth = new Date(currentYear, currentMonth + 1, 0).getDate() - now.getDate();
      
      goals.push({
        title: 'Monthly Distance',
        current: (monthlyDistance / (isMetric ? 1 : 1.60934)).toFixed(1),
        target: monthlyTarget.toString(),
        unit: isMetric ? 'km' : 'mi',
        progress: monthlyProgress,
        timeLeft: `${daysLeftInMonth} days remaining`,
        status: monthlyProgress >= 100 ? 'Completed!' : monthlyProgress >= 80 ? 'On track' : monthlyProgress >= 50 ? 'Behind pace' : 'Needs focus'
      });

      // 5K time goal (if user has 5K activities)
      if (best5K) {
        const currentTime = best5K.movingTime || 0;
        const targetTime = 20 * 60; // 20 minutes in seconds
        const currentTimeMinutes = Math.floor(currentTime / 60);
        const currentTimeSeconds = currentTime % 60;
        const targetProgress = Math.max(0, 100 - ((currentTime - targetTime) / targetTime * 100));
        
        goals.push({
          title: 'Sub-20 5K Goal',
          current: `${currentTimeMinutes}:${currentTimeSeconds.toString().padStart(2, '0')}`,
          target: '20:00',
          unit: 'PB',
          progress: Math.round(Math.min(100, targetProgress)),
          timeLeft: currentTime <= targetTime ? 'Achieved!' : `${Math.ceil((currentTime - targetTime) / 60)}min to improve`,
          status: currentTime <= targetTime ? 'Goal achieved!' : currentTime <= targetTime + 60 ? 'Very close' : 'Keep training'
        });
      }

      // Weekly consistency goal
      const weeklyTarget = isMetric ? 30 : 18.6; // 30km or 18.6 miles per week
      const weeklyProgress = Math.round((weeklyDistance / weeklyTarget) * 100);
      
      goals.push({
        title: 'Weekly Consistency',
        current: (weeklyDistance / (isMetric ? 1 : 1.60934)).toFixed(1),
        target: (weeklyTarget / (isMetric ? 1 : 1.60934)).toFixed(0),
        unit: isMetric ? 'km/week' : 'mi/week',
        progress: weeklyProgress,
        timeLeft: 'This week',
        status: weeklyProgress >= 100 ? 'Exceeded!' : weeklyProgress >= 80 ? 'Strong week' : 'Build it up'
      });

      res.json({ goals });
    } catch (error: any) {
      console.error('Error calculating goal progress:', error);
      res.status(500).json({ message: error.message || "Failed to calculate goal progress" });
    }
  });



  // Get activity with performance data
  app.get("/api/activities/:activityId/performance", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      
      if (isNaN(activityId)) {
        return res.status(400).json({ message: "Invalid activity ID" });
      }

      const activity = await storage.getActivityById(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Activity not found" });
      }

      if (activity.userId !== req.user.id) {
        return res.status(404).json({ message: "Activity not found" });
      }
      if (!await requireRunAnalysis(req, res, activity)) return;

      // Parse stored streams and laps data
      let streams = null;
      let laps = null;
      
      if (activity.streamsData) {
        try {
          streams = JSON.parse(activity.streamsData);
          
          // Normalize cadence to canonical steps/minute exactly once.
          if (streams?.cadence?.data) {
            streams.cadence.data = streams.cadence.data.map((value: number) => normalizeCadenceToSpm(value));
          }
        } catch (e) {
          console.error('Error parsing streams data:', e);
        }
      }
      
      if (activity.lapsData) {
        try {
          laps = JSON.parse(activity.lapsData);
          
          // Normalize lap cadence to canonical steps/minute exactly once.
          if (laps && Array.isArray(laps)) {
            laps = laps.map(lap => ({
              ...lap,
              average_cadence: normalizeCadenceToSpm(lap.average_cadence),
              max_cadence: normalizeCadenceToSpm(lap.max_cadence)
            }));
          }
        } catch (e) {
          console.error('Error parsing laps data:', e);
        }
      }

      res.json({
        activity,
        streams,
        laps,
        hasPerformanceData: !!(streams || laps)
      });
    } catch (error: any) {
      console.error('Error fetching activity performance data:', error);
      res.status(500).json({ message: error.message || "Failed to fetch activity performance data" });
    }
  });

  // Get user performance baseline (6-week rolling averages)
  app.get("/api/performance/baseline/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      if (!await requireCapability(req, res, "activity_deep_dive")) return;

      const cacheKey = `baseline:${userId}`;
      const cached = getCachedResponse(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const baseline = await effortScoreService.calculateUserBaseline(userId, 42);
      
      setCachedResponse(cacheKey, baseline);
      res.json(baseline);
    } catch (error: any) {
      console.error('Error calculating baseline:', error);
      res.status(500).json({ message: error.message || "Failed to calculate baseline" });
    }
  });

  // Get user recovery state (time-aware freshness and injury risk)
  app.get("/api/performance/recovery/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      if (!await requireCapability(req, res, "injury_risk")) return;

      const cacheKey = `recovery:${userId}`;
      const cached = getCachedResponse(cacheKey, 30);
      if (cached) {
        return res.json(cached);
      }

      const recoveryState = await getRecoveryState(userId);
      
      if (!recoveryState) {
        return res.status(404).json({ message: "User not found" });
      }

      setCachedResponse(cacheKey, recoveryState);
      res.json(recoveryState);
    } catch (error: any) {
      console.error('Error getting recovery state:', error);
      res.status(500).json({ message: error.message || "Failed to get recovery state" });
    }
  });

  // Get coach verdict for an activity (Premium tier feature)
  app.get("/api/activities/:activityId/verdict", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      const userId = req.user.id;
      
      if (isNaN(activityId)) {
        return res.status(400).json({ message: "Invalid activity ID" });
      }

      // Lock-gate before any compute: locked free activities show no verdict.
      const verdictActivity = await storage.getActivityById(activityId);
      if (!verdictActivity || verdictActivity.userId !== userId) {
        return res.status(404).json({ message: "Activity not found" });
      }
      const user = await requireRunAnalysis(req, res, verdictActivity);
      if (!user) return;

      // The verdict is part of the Premium Activity Deep Dive capability.
      const unitPreference = user.unitPreference || 'km';
      const cacheKey = `verdict:${activityId}:${userId}:${unitPreference}`;
      const cached = getCachedResponse(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const verdict = await coachVerdictService.generateVerdict(activityId, userId, unitPreference);
      
      if (!verdict) {
        return res.status(404).json({ message: "Activity not found or not accessible" });
      }

      // Cache the grade on the activity for dashboard consistency
      try {
        await storage.updateActivityGrade(activityId, verdict.grade);
      } catch (e) {
        console.error('Failed to cache activity grade:', e);
      }

      setCachedResponse(cacheKey, verdict);
      res.json(verdict);
    } catch (error: any) {
      console.error('Error generating verdict:', error);
      res.status(500).json({ message: error.message || "Failed to generate verdict" });
    }
  });

  // Get data quality analysis for an activity
  app.get("/api/activities/:activityId/quality", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      const userId = req.user.id;

      const activity = await storage.getActivityById(activityId);
      if (!activity || activity.userId !== userId) {
        return res.status(404).json({ message: "Activity not found" });
      }
      if (!await requireRunAnalysis(req, res, activity)) return;

      const cacheKey = `quality:${activityId}`;
      const cached = getCachedResponse(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const streams = await storage.getActivityStreams(activityId);
      if (!streams) {
        return res.json({
          score: 0,
          flags: [],
          hrQuality: 0,
          gpsQuality: 0,
          pauseQuality: 0,
          totalDataPoints: 0,
          affectedPercentage: 0
        });
      }

      const qualityResult = dataQualityService.analyzeStreamQuality(
        streams,
        activity.movingTime || 0,
        activity.elapsedTime || activity.movingTime || 0
      );

      setCachedResponse(cacheKey, qualityResult);
      res.json(qualityResult);
    } catch (error: any) {
      console.error('Error analyzing data quality:', error);
      res.status(500).json({ message: error.message || "Failed to analyze data quality" });
    }
  });

  // Get efficiency metrics for an activity
  app.get("/api/activities/:activityId/efficiency", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      const userId = req.user.id;

      const activity = await storage.getActivityById(activityId);
      if (!activity || activity.userId !== userId) {
        return res.status(404).json({ message: "Activity not found" });
      }
      if (!await requireRunAnalysis(req, res, activity)) return;

      const cacheKey = `efficiency:${activityId}`;
      const cached = getCachedResponse(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const rawStreams = await storage.getActivityStreams(activityId);
      if (!rawStreams) {
        return res.json({
          aerobicDecoupling: null,
          decouplingLabel: "unknown",
          paceHrEfficiency: null,
          pacingStability: 50,
          pacingLabel: "variable",
          cadenceDrift: null,
          firstHalfPace: null,
          secondHalfPace: null,
          firstHalfHr: null,
          secondHalfHr: null,
          splitVariance: 0
        });
      }

      // Normalize streams format - Strava stores as { streamType: { data: [...] } }
      // but efficiency service expects { streamType: [...] }
      const normalizedStreams: any = {};
      for (const key of Object.keys(rawStreams)) {
        normalizedStreams[key] = rawStreams[key]?.data || rawStreams[key];
      }

      const efficiencyResult = efficiencyService.calculateEfficiencyMetrics(
        normalizedStreams,
        activity.distance || 0
      );

      setCachedResponse(cacheKey, efficiencyResult);
      res.json(efficiencyResult);
    } catch (error: any) {
      console.error('Error calculating efficiency:', error);
      res.status(500).json({ message: error.message || "Failed to calculate efficiency" });
    }
  });

  // Update user preferences (including activityViewMode)
  app.patch("/api/user/preferences", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const { activityViewMode } = req.body;
      
      const validModes = ['story', 'deep_dive', 'minimal'];
      if (activityViewMode && !validModes.includes(activityViewMode)) {
        return res.status(400).json({ message: "Invalid view mode" });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const updatedUser = await storage.updateUser(userId, { activityViewMode });
      if (!updatedUser) return res.status(404).json({ message: "User not found" });
      res.json(toClientUser(updatedUser));
    } catch (error: any) {
      console.error('Error updating preferences:', error);
      res.status(500).json({ message: error.message || "Failed to update preferences" });
    }
  });

  // Batch Analytics Endpoint - Combines all ML and performance calculations
  app.get("/api/analytics/batch/:userId", authenticateJWT, async (req: any, res) => {
    const startTime = Date.now();
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }

      const requestingUser = await storage.getUser(userId);
      if (!requestingUser) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!canAccessCapability(requestingUser, "advanced_insights")) {
        return res.json({
          predictions: [],
          injuryRisk: null,
          trainingPlan: null,
          vo2Max: null,
          efficiency: null,
          hrZones: null,
          unitPreference: requestingUser.unitPreference || "miles",
          entitlements: getCapabilityMatrix(requestingUser),
        });
      }

      // Check cache first
      const cacheKey = `analytics-batch:${userId}`;
      const cachedData = getCachedResponse(cacheKey);
      if (cachedData) {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.set('Pragma', 'no-cache');
        console.log(`[Batch Analytics] Returned cached data in ${Date.now() - startTime}ms`);
        return res.json(cachedData);
      }

      console.log(`[Batch Analytics] Starting batch calculation for user ${userId}`);
      const unavailable: string[] = [];

      // Execute all calculations in parallel (include user for unit preference)
      const [user, predictions, injuryRisk, trainingPlan, vo2Max, efficiency, hrZones] = await Promise.all([
        storage.getUser(userId).catch(err => {
          console.error('[Batch] User error:', err.message);
          unavailable.push('profile');
          return null;
        }),
        mlService.predictRacePerformance(userId).catch(err => {
          console.error('[Batch] Predictions error:', err.message);
          unavailable.push('predictions');
          return null;
        }),
        mlService.analyzeInjuryRisk(userId).catch(err => {
          console.error('[Batch] Injury risk error:', err.message);
          unavailable.push('injuryRisk');
          return null;
        }),
        storage.getLatestTrainingPlan(userId).catch(err => {
          console.error('[Batch] Training plan error:', err.message);
          unavailable.push('trainingPlan');
          return null;
        }),
        performanceService.calculateVO2Max(userId).catch(err => {
          console.error('[Batch] VO2 Max error:', err.message);
          unavailable.push('vo2Max');
          return null;
        }),
        performanceService.analyzeRunningEfficiency(userId).catch(err => {
          console.error('[Batch] Efficiency error:', err.message);
          unavailable.push('efficiency');
          return null;
        }),
        performanceService.calculateHeartRateZones(userId).catch(err => {
          console.error('[Batch] HR Zones error:', err.message);
          unavailable.push('hrZones');
          return null;
        })
      ]);

      const response = {
        predictions: predictions || [],
        unavailable,
        injuryRisk,
        trainingPlan: trainingPlan?.planData || null,
        vo2Max,
        efficiency,
        hrZones: hrZones ? { heartRateZones: hrZones } : null,
        unitPreference: user?.unitPreference || 'miles'
      };

      // Cache the result
      if (unavailable.length === 0) setCachedResponse(cacheKey, response);
      
      const totalTime = Date.now() - startTime;
      console.log(`[Batch Analytics] Completed all calculations in ${totalTime}ms`);
      
      res.json(response);
    } catch (error: any) {
      const errorTime = Date.now() - startTime;
      console.error(`[Batch Analytics] Error after ${errorTime}ms:`, error);
      res.status(500).json({ message: error.message || "Failed to generate analytics" });
    }
  });

  // ML Features - Injury Risk Analysis
  app.get("/api/ml/injury-risk/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!await requireCapability(req, res, "injury_risk")) return;

      // Check cache first
      const cacheKey = `injury-risk:${userId}`;
      const cachedData = getCachedResponse(cacheKey);
      if (cachedData) {
        // Prevent browser caching with 304 responses
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.set('Pragma', 'no-cache');
        return res.json(cachedData);
      }

      const riskAnalysis = await mlService.analyzeInjuryRisk(userId);
      
      // Cache the result
      setCachedResponse(cacheKey, riskAnalysis);
      
      res.json(riskAnalysis);
    } catch (error: any) {
      console.error('Injury risk analysis error:', error);
      res.status(500).json({ message: error.message || "Failed to analyze injury risk" });
    }
  });

  // Performance Analytics - VO2 Max
  app.get("/api/performance/vo2max/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!await requireCapability(req, res, "advanced_insights")) return;

      const vo2MaxData = await performanceService.calculateVO2Max(userId);
      res.json(vo2MaxData);
    } catch (error: any) {
      console.error('VO2 Max calculation error:', error);
      res.status(500).json({ message: error.message || "Failed to calculate VO2 Max" });
    }
  });

  // Performance Analytics - Heart Rate Zones
  app.get("/api/performance/hr-zones/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const { maxHR, restingHR } = req.query;
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!await requireCapability(req, res, "advanced_insights")) return;

      // Check cache first (only if no custom HR values provided)
      const cacheKey = `hr-zones:${userId}`;
      if (!maxHR && !restingHR) {
        const cachedData = getCachedResponse(cacheKey);
        if (cachedData) {
          // Prevent browser caching with 304 responses
          res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
          res.set('Pragma', 'no-cache');
          return res.json(cachedData);
        }
      }

      const heartRateZones = await performanceService.calculateHeartRateZones(
        userId,
        maxHR ? parseInt(maxHR as string) : undefined,
        restingHR ? parseInt(restingHR as string) : undefined
      );
      
      const response = { heartRateZones };
      
      // Cache the result (only if no custom HR values provided)
      if (!maxHR && !restingHR) {
        setCachedResponse(cacheKey, response);
      }
      
      res.json(response);
    } catch (error: any) {
      console.error('Heart rate zones calculation error:', error);
      res.status(500).json({ message: error.message || "Failed to calculate heart rate zones" });
    }
  });

  // Performance Analytics - Running Efficiency
  app.get("/api/performance/efficiency/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!await requireCapability(req, res, "advanced_insights")) return;

      const efficiencyData = await performanceService.analyzeRunningEfficiency(userId);
      
      // If no data available, return null (user will see fallback UI)
      if (!efficiencyData) {
        return res.json(null);
      }
      
      // Get user's unit preference
      const user = await storage.getUser(userId);
      const unitPreference = user?.unitPreference || 'km';
      
      res.json({
        ...efficiencyData,
        unitPreference
      });
    } catch (error: any) {
      console.error('Running efficiency analysis error:', error);
      res.status(500).json({ message: error.message || "Failed to analyze running efficiency" });
    }
  });

  // Performance Analytics - Complete Metrics
  app.get("/api/performance/metrics/:userId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }
      if (req.user.id !== userId) {
        return res.status(404).json({ message: "User not found" });
      }
      if (!await requireCapability(req, res, "advanced_insights")) return;

      const performanceMetrics = await performanceService.getPerformanceMetrics(userId);
      res.json(performanceMetrics);
    } catch (error: any) {
      console.error('Performance metrics calculation error:', error);
      res.status(500).json({ message: error.message || "Failed to calculate performance metrics" });
    }
  });

  // Admin routes
  app.get("/api/admin/stats", authenticateAdmin, async (req, res) => {
    try {
      const stats = await storage.getAdminStats();
      res.json(stats);
    } catch (error: any) {
      console.error('Admin stats error:', error);
      res.status(500).json({ message: error.message || "Failed to get admin stats" });
    }
  });

  app.get("/api/admin/users", authenticateAdmin, async (req, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const pageSize = Math.max(10, Math.min(100, parseInt(req.query.pageSize as string) || 25));
      const offset = (page - 1) * pageSize;
      const search = String(req.query.search || "").trim().slice(0, 100);
      const searchPattern = `%${search}%`;
      const plan = ["all", "free", "trial", "paid", "canceled"].includes(String(req.query.plan)) ? String(req.query.plan) : "all";
      const strava = ["all", "connected", "disconnected"].includes(String(req.query.strava)) ? String(req.query.strava) : "all";
      const consent = ["all", "consented", "unknown", "unsubscribed", "suppressed"].includes(String(req.query.consent)) ? String(req.query.consent) : "all";
      const userWhere = sql`
        (${search} = '' OR lower(users.email) LIKE lower(${searchPattern}) OR lower(users.first_name) LIKE lower(${searchPattern}) OR lower(users.last_name) LIKE lower(${searchPattern}) OR CAST(users.id AS TEXT) = ${search})
        AND (${plan} = 'all'
          OR (${plan} = 'free' AND COALESCE(users.subscription_plan, 'free') = 'free' AND COALESCE(users.subscription_status, '') <> 'trialing')
          OR (${plan} = 'trial' AND users.subscription_status = 'trialing')
          OR (${plan} = 'paid' AND users.subscription_plan <> 'free' AND users.subscription_status = 'active')
          OR (${plan} = 'canceled' AND users.subscription_status IN ('canceled', 'past_due', 'unpaid')))
        AND (${strava} = 'all' OR (${strava} = 'connected' AND users.strava_connected = true) OR (${strava} = 'disconnected' AND users.strava_connected = false))
        AND (${consent} = 'all' OR users.marketing_consent_status = ${consent})
      `;
      const countResult = await db.execute(sql`SELECT CAST(COUNT(*) AS INTEGER) AS count FROM users WHERE ${userWhere}`);
      const total = Number((countResult.rows[0] as any)?.count || 0);
      const userResult = await db.execute(sql`
        SELECT id, email, first_name, last_name, strava_connected, unit_preference, is_admin,
          created_at, last_sync_at, last_seen_at, subscription_plan, subscription_status,
          trial_ends_at, marketing_consent_status, marketing_opt_out, premium_preview_created_at,
          coach_enabled
        FROM users
        WHERE ${userWhere}
        ORDER BY created_at DESC NULLS LAST, id DESC
        LIMIT ${pageSize} OFFSET ${offset}
      `);
      const sanitizedUsers = (userResult.rows as any[]).map((user) => ({
        id: Number(user.id), email: user.email, firstName: user.first_name, lastName: user.last_name,
        stravaConnected: Boolean(user.strava_connected), unitPreference: user.unit_preference,
        isAdmin: Boolean(user.is_admin), createdAt: user.created_at, lastSyncAt: user.last_sync_at,
        lastSeenAt: user.last_seen_at, subscriptionPlan: user.subscription_plan || "free",
        subscriptionStatus: user.subscription_status, trialEndsAt: user.trial_ends_at,
        marketingConsentStatus: user.marketing_consent_status || "unknown",
        marketingOptOut: Boolean(user.marketing_opt_out), premiumPreviewCreatedAt: user.premium_preview_created_at,
        coachEnabled: Boolean(user.coach_enabled),
      }));
      
      res.json({
        users: sanitizedUsers,
        total,
        page,
        pageSize
      });
    } catch (error: any) {
      console.error('Admin users error:', error);
      res.status(500).json({ message: error.message || "Failed to get users" });
    }
  });

  app.get("/api/admin/growth", authenticateAdmin, async (req, res) => {
    try {
      const days = Math.max(7, Math.min(90, Number(req.query.days) || 30));
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const cohortResult = await db.execute(sql`
        SELECT
          CAST(COUNT(*) AS INTEGER) AS signups,
          CAST(COUNT(*) FILTER (WHERE strava_connected = true) AS INTEGER) AS connected,
          CAST(COUNT(*) FILTER (WHERE premium_preview_created_at IS NOT NULL) AS INTEGER) AS preview_ready,
          CAST(COUNT(*) FILTER (WHERE subscription_status = 'trialing') AS INTEGER) AS currently_trialing,
          CAST(COUNT(*) FILTER (WHERE subscription_plan <> 'free' AND subscription_status = 'active') AS INTEGER) AS currently_paid
        FROM users WHERE created_at >= ${cutoff}
      `);
      const eventResult = await db.execute(sql`
        SELECT stage, CAST(COUNT(DISTINCT user_id) AS INTEGER) AS users
        FROM (
          SELECT user_id,
            CASE
              WHEN event IN ('checkout_started', 'checkout_session_created') THEN 'checkout'
              WHEN event = 'subscription_payment_confirmed' THEN 'paid'
              ELSE event
            END AS stage
          FROM funnel_events
          WHERE occurred_at >= ${cutoff}
            AND event IN ('offer_viewed', 'offer_clicked', 'preview_viewed', 'checkout_started', 'checkout_session_created', 'trial_started', 'subscription_payment_confirmed', 'subscription_canceled')
        ) staged_events
        GROUP BY stage
      `);
      const globalResult = await db.execute(sql`
        SELECT
          CAST(COUNT(*) FILTER (WHERE subscription_plan <> 'free' AND subscription_status = 'active') AS INTEGER) AS active_paid,
          CAST(COUNT(*) FILTER (WHERE subscription_status = 'trialing') AS INTEGER) AS active_trials,
          CAST(COUNT(*) FILTER (WHERE last_seen_at >= ${cutoff}) AS INTEGER) AS active_runners
        FROM users
      `);
      const eventCounts = Object.fromEntries((eventResult.rows as any[]).map((row) => [row.stage, Number(row.users || 0)]));
      const cohort = cohortResult.rows[0] as any;
      const global = globalResult.rows[0] as any;
      const stages = [
        { key: "offer_viewed", label: "Premium offer viewed", count: eventCounts.offer_viewed || 0 },
        { key: "offer_clicked", label: "Offer clicked", count: eventCounts.offer_clicked || 0 },
        { key: "preview_viewed", label: "Preview viewed", count: eventCounts.preview_viewed || 0 },
        { key: "checkout", label: "Checkout started", count: eventCounts.checkout || 0 },
        { key: "trial_started", label: "Trial started", count: eventCounts.trial_started || 0 },
        { key: "paid", label: "Paid conversion", count: eventCounts.paid || 0 },
      ].map((stage, index, all) => ({
        ...stage,
        conversionFromPrevious: index === 0 || all[index - 1].count === 0 || stage.count > all[index - 1].count ? null : Math.round((stage.count / all[index - 1].count) * 1000) / 10,
      }));
      res.json({
        periodDays: days,
        generatedAt: new Date().toISOString(),
        cohort: {
          signups: Number(cohort?.signups || 0), connected: Number(cohort?.connected || 0),
          previewReady: Number(cohort?.preview_ready || 0), currentlyTrialing: Number(cohort?.currently_trialing || 0),
          currentlyPaid: Number(cohort?.currently_paid || 0),
        },
        current: { activePaid: Number(global?.active_paid || 0), activeTrials: Number(global?.active_trials || 0), activeRunners: Number(global?.active_runners || 0) },
        cancellations: eventCounts.subscription_canceled || 0,
        stages,
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to get growth analytics" });
    }
  });


  app.get("/api/admin/analytics", authenticateAdmin, async (req, res) => {
    try {
      const analytics = await storage.getUserAnalytics();
      res.json(analytics);
    } catch (error: any) {
      console.error('Admin analytics error:', error);
      res.status(500).json({ message: error.message || "Failed to get user analytics" });
    }
  });

  // Get performance logs with filtering options
  app.get("/api/admin/performance-logs", authenticateAdmin, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const userId = req.query.userId ? parseInt(req.query.userId as string) : undefined;
      const endpoint = req.query.endpoint as string | undefined;
      const method = req.query.method as string | undefined;
      const minStatusCode = req.query.minStatusCode ? parseInt(req.query.minStatusCode as string) : undefined;
      const maxStatusCode = req.query.maxStatusCode ? parseInt(req.query.maxStatusCode as string) : undefined;
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;

      const logs = await storage.getPerformanceLogs({
        limit,
        userId,
        endpoint,
        method,
        minStatusCode,
        maxStatusCode,
        startDate,
        endDate,
      });

      res.json({ logs, count: logs.length });
    } catch (error: any) {
      console.error('Performance logs error:', error);
      res.status(500).json({ message: error.message || "Failed to get performance logs" });
    }
  });

  app.get("/api/admin/performance", authenticateAdmin, async (req, res) => {
    try {
      const performance = await storage.getSystemPerformance();
      res.json(performance);
    } catch (error: any) {
      console.error('Admin performance error:', error);
      res.status(500).json({ message: error.message || "Failed to get system performance" });
    }
  });

  // Admin: Agent runs statistics
  app.get("/api/admin/agent-stats", authenticateAdmin, async (req, res) => {
    try {
      const agentStats = await storage.getAgentRunStats();
      res.json(agentStats);
    } catch (error: any) {
      console.error('Admin agent stats error:', error);
      res.status(500).json({ message: error.message || "Failed to get agent stats" });
    }
  });

  // ================== RUNNING SHOES API ==================

  // Get all shoes with optional filtering
  app.get("/api/shoes", async (req, res) => {
    try {
      const { brand, category, minPrice, maxPrice, hasCarbonPlate, stability } = req.query;
      
      const filters: any = {};
      if (brand) filters.brand = brand as string;
      if (category) filters.category = category as string;
      if (minPrice) filters.minPrice = parseFloat(minPrice as string);
      if (maxPrice) filters.maxPrice = parseFloat(maxPrice as string);
      if (hasCarbonPlate !== undefined) filters.hasCarbonPlate = hasCarbonPlate === 'true';
      if (stability) filters.stability = stability as string;

      const shoes = await storage.getShoes(filters);
      const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().slice(0,120) : '';
      const matches = search ? shoes.filter(shoe => search.split(/\s+/).every(word => `${shoe.brand} ${shoe.model} ${shoe.seriesName || ''}`.toLowerCase().includes(word))) : shoes;
      if (req.query.sort === 'verified') matches.sort((a,b) => (b.lastVerified ? new Date(b.lastVerified).getTime() : 0) - (a.lastVerified ? new Date(a.lastVerified).getTime() : 0) || a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model));
      res.json(canonicalizeShoeCatalog(matches).canonicalShoes.map(publicShoe));
    } catch (error: any) {
      console.error('Get shoes error:', error);
      res.status(500).json({ message: error.message || "Failed to get shoes" });
    }
  });

  // Get unique brands for filtering
  app.get("/api/shoes/brands", async (req, res) => {
    try {
      const shoes = await storage.getShoes({});
      const brands = Array.from(new Set(shoes.map(s => s.brand))).sort();
      res.json(brands);
    } catch (error: any) {
      console.error('Get shoe brands error:', error);
      res.status(500).json({ message: error.message || "Failed to get brands" });
    }
  });

  // Get personalized shoe recommendations based on user profile
  app.get("/api/shoes/recommend", async (req, res) => {
    try {
      const { weight, height, weeklyMileage, goal, footType } = req.query;
      
      const userWeight = weight ? parseInt(weight as string) : 160;
      const userGoal = (goal as string) || 'general';
      const userFootType = (footType as string) || 'neutral';
      if (!Number.isFinite(userWeight) || userWeight < 50 || userWeight > 500 || !['daily','racing','marathon','speed','recovery','general'].includes(userGoal) || !['neutral','overpronator','supinator','unsure'].includes(userFootType)) {
        return res.status(400).json({ message: "Choose a valid running goal, support preference and weight between 50 and 500 lb." });
      }
      
      const allShoes = (await storage.getShoes({})).map(publicShoe);
      
      // Filter and score shoes based on user profile
      const recommendations = allShoes
        .filter(canRecommendShoe)
        .map(shoe => {
          let score = 0;
          
          // Weight compatibility (higher score if within recommended range)
          if (shoe.minRunnerWeight && shoe.maxRunnerWeight) {
            if (userWeight >= shoe.minRunnerWeight && userWeight <= shoe.maxRunnerWeight) {
              score += 30;
            } else if (userWeight > shoe.maxRunnerWeight) {
              // Heavier runners need more cushion/durability
              if (shoe.cushioningLevel === 'soft') {
                score += 15;
              }
            }
          } else {
            score += 10; // No weight restriction
          }
          
          // Goal matching
          if (userGoal === 'racing' && shoe.category === 'racing') {
            score += 25;
          } else if (userGoal === 'marathon' && (shoe.category === 'long_run' || shoe.category === 'racing')) {
            score += 25;
          } else if (userGoal === 'speed' && (shoe.category === 'speed_training' || shoe.category === 'racing')) {
            score += 25;
          } else if (userGoal === 'recovery' && shoe.category === 'recovery') {
            score += 25;
          } else if (userGoal === 'daily' && shoe.category === 'daily_trainer') {
            score += 25;
          } else if (userGoal === 'general') {
            score += 15;
          }
          
          // Foot type / stability matching
          if (userFootType === 'neutral' && shoe.stability === 'neutral') {
            score += 20;
          } else if (userFootType === 'overpronator' && shoe.stability !== 'neutral') {
            score += 20;
          } else if (userFootType === 'supinator' && shoe.stability === 'neutral') {
            score += 15;
          }
          
          // Rank suitability, not mixed-source/untested performance ratings.
          
          return { shoe, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
        .map(r => ({ ...r.shoe, matchScore: Math.round(r.score), matchReasons: [
          `Catalogue role: ${r.shoe.category.replace(/_/g, ' ')}`,
          `Support category: ${r.shoe.stability.replace(/_/g, ' ')}`,
          ...(r.shoe.minRunnerWeight && r.shoe.maxRunnerWeight && userWeight >= r.shoe.minRunnerWeight && userWeight <= r.shoe.maxRunnerWeight ? ['Within the catalogued runner-weight range'] : []),
        ] }));
      
      res.json(recommendations);
    } catch (error: any) {
      console.error('Shoe recommendations error:', error);
      res.status(500).json({ message: error.message || "Failed to get recommendations" });
    }
  });

  // Get shoe rotation recommendation based on user profile
  app.get("/api/shoes/rotation", async (req, res) => {
    try {
      const { weight, weeklyMileage } = req.query;
      const userWeight = weight ? parseInt(weight as string) : 160;
      const mileage = weeklyMileage ? parseInt(weeklyMileage as string) : 30;
      
      const allShoes = (await storage.getShoes({})).map(publicShoe);
      
      // Helper function to find best shoe for category
      const findBestForCategory = (category: string, preference: 'cushion' | 'responsive' | 'balanced') => {
        return allShoes
          .filter(canRecommendShoe)
          .filter(s => s.category === category)
          .filter(s => {
            // For heavier runners, prefer more durable/cushioned options
            if (userWeight > 180) {
              return s.cushioningLevel === 'soft';
            }
            return true;
          })
          .sort((a, b) => {
            if (preference === 'cushion') {
              return Number(b.cushioningLevel === 'soft') - Number(a.cushioningLevel === 'soft') || a.price - b.price;
            } else if (preference === 'responsive') {
              return (a.weight ?? Infinity) - (b.weight ?? Infinity);
            }
            return a.price - b.price || (a.weight ?? Infinity) - (b.weight ?? Infinity);
          })[0];
      };
      
      const rotation: { role: string; shoe: RunningShoe | null; usage: string; description: string }[] = [
        {
          role: "Daily Trainer",
          shoe: findBestForCategory('daily_trainer', 'balanced'),
          usage: "60-70% of runs",
          description: "Your go-to shoe for most training runs. Versatile and durable."
        },
        {
          role: "Long Run",
          shoe: findBestForCategory('long_run', 'cushion') || findBestForCategory('recovery', 'cushion'),
          usage: "Weekly long runs",
          description: "Extra cushioning for those longer efforts when your legs need protection."
        },
        {
          role: "Speed Work",
          shoe: findBestForCategory('speed_training', 'responsive'),
          usage: "Tempo runs & intervals",
          description: "Lighter and more responsive for faster workouts and track sessions."
        },
        {
          role: "Race Day",
          shoe: findBestForCategory('racing', 'responsive'),
          usage: "Races & time trials",
          description: "Maximum performance for when it counts. Save these for race day."
        },
        {
          role: "Recovery",
          shoe: findBestForCategory('recovery', 'cushion'),
          usage: "Easy/recovery days",
          description: "Ultra-cushioned for recovery runs when your legs need a break."
        }
      ];
      
      // Filter out null shoes
      const validRotation = rotation.filter(r => r.shoe !== null);
      
      res.json({
        rotation: validRotation,
        userProfile: { weight: userWeight, weeklyMileage: mileage },
        tip: userWeight > 200 
          ? "As a heavier runner, prioritize cushioning and durability in your rotation."
          : userWeight < 140
          ? "As a lighter runner, you can benefit from responsive, lighter shoes."
          : "Focus on a balanced rotation that covers all your training needs."
      });
    } catch (error: any) {
      console.error('Shoe rotation error:', error);
      res.status(500).json({ message: error.message || "Failed to get rotation" });
    }
  });

  // Get multiple shoes by slugs (for comparison page)
  app.get("/api/shoes/compare", async (req, res) => {
    try {
      const { slugs } = req.query;
      
      if (!slugs || typeof slugs !== 'string') {
        return res.status(400).json({ message: "slugs query parameter is required" });
      }
      
      const slugList = slugs.split(',').map(s => s.trim()).filter(s => s.length > 0);
      
      if (slugList.length === 0) {
        return res.status(400).json({ message: "No valid slugs provided" });
      }
      
      if (slugList.length > 10) {
        return res.status(400).json({ message: "Maximum 10 shoes can be compared at once" });
      }
      
      // Fetch all shoes by their slugs
      const shoes = await Promise.all(
        slugList.map(slug => storage.getShoeBySlug(slug))
      );
      
      // Filter out nulls (invalid slugs)
      const validShoes = shoes.filter((shoe): shoe is RunningShoe => shoe !== null);
      
      res.json({
        shoes: validShoes.map(publicShoe),
        requestedCount: slugList.length,
        foundCount: validShoes.length
      });
    } catch (error: any) {
      console.error('Shoe comparison error:', error);
      res.status(500).json({ message: error.message || "Failed to get shoes for comparison" });
    }
  });

  // Get a single shoe by slug (for SEO-friendly URLs)
  app.get("/api/shoes/by-slug/:slug", async (req,res) => {
    try { const data=await shoePayload(storage,req.params.slug); if(!data)return res.status(404).json({message:'Shoe not found'}); res.json(data); }
    catch { res.status(503).json({message:'Shoe data temporarily unavailable'}); }
  });

  app.get("/api/shoes/by-slug/:slug/similar", async (req, res) => {
    try {
      const { slug } = req.params;
      const shoe = await storage.getShoeBySlug(slug);
      if (!shoe) {
        return res.status(404).json({ message: "Shoe not found" });
      }
      const similar = await storage.getSimilarShoes(shoe, 3);
      res.json(similar.map(publicShoe));
    } catch (error: any) {
      console.error('Get similar shoes error:', error);
      res.status(500).json({ message: error.message || "Failed to get similar shoes" });
    }
  });

  // Shoe Comparison endpoints (pre-generated comparisons for SEO)
  app.get("/api/shoes/comparison-directory", async (_req, res) => {
    try {
      const directory = await comparisonDirectory(storage);
      res.set("Cache-Control", "public, max-age=60, s-maxage=300").json(directory);
    } catch {
      res.status(503).set("Cache-Control", "no-store").json({message: "Comparisons temporarily unavailable"});
    }
  });
  app.get("/api/shoes/comparisons", async(req,res)=>{
    try { res.json(await comparisonList(storage,{type:typeof req.query.type==='string'?req.query.type:undefined,limit:req.query.limit?Math.min(500,Math.max(1,Number(req.query.limit)||100)):undefined})); }
    catch {res.status(503).json({message:'Comparisons temporarily unavailable'});}
  });
  app.get("/api/shoes/comparisons/by-slug/:slug",async(req,res)=>{
    try { const data=await comparisonPayload(storage,req.params.slug);if(!data)return res.status(404).json({message:'Comparison not found'});res.json(data); }
    catch {res.status(503).json({message:'Comparison temporarily unavailable'});}
  });

  app.get("/api/shoes/comparisons/for-shoe/:shoeId", async (req, res) => {
    try {
      const shoeId = parseInt(req.params.shoeId);
      const comparisons = await storage.getShoeComparisonsByShoeId(shoeId);
      
      // Fetch shoe details for each comparison
      const comparisonsWithShoes = await Promise.all(
        comparisons.map(async (comparison) => {
          const [shoe1, shoe2] = await Promise.all([
            storage.getShoeById(comparison.shoe1Id),
            storage.getShoeById(comparison.shoe2Id)
          ]);
          return shoe1 && shoe2 ? publicComparison(comparison,shoe1,shoe2) : null;
        })
      );
      
      res.json(comparisonsWithShoes.filter(Boolean));
    } catch (error: any) {
      console.error('Get comparisons for shoe error:', error);
      res.status(500).json({ message: error.message || "Failed to get comparisons" });
    }
  });

  // Get a single shoe by ID (must be after specific routes like /recommend and /rotation)
  app.get("/api/shoes/:id", async (req, res) => {
    try {
      const shoeId = parseInt(req.params.id);
      const shoe = await storage.getShoeById(shoeId);
      
      if (!shoe) {
        return res.status(404).json({ message: "Shoe not found" });
      }
      
      res.json(publicShoe(shoe));
    } catch (error: any) {
      console.error('Get shoe error:', error);
      res.status(500).json({ message: error.message || "Failed to get shoe" });
    }
  });

  // Seed shoes database (admin only for security)
  app.post("/api/shoes/seed", authenticateAdmin, async (req: any, res) => {
    try {
      const force = req.query.force === 'true';
      
      // Check if shoes already exist
      const existingShoes = await storage.getShoes({});
      
      if (existingShoes.length > 0 && !force) {
        return res.json({ 
          message: `Database already has ${existingShoes.length} shoes. Use ?force=true to reseed.`,
          count: existingShoes.length 
        });
      }

      // If force, clear existing shoes first
      if (force && existingShoes.length > 0) {
        await storage.clearAllShoes();
      }

      // Seed the database with enriched shoe data (including AI fields)
      const enrichedShoes = getEnrichedShoeData();
      let seededCount = 0;
      for (const shoe of enrichedShoes) {
        await storage.createShoe(shoe);
        seededCount++;
      }

      res.json({ 
        message: `Successfully seeded ${seededCount} shoes with AI data${force ? ' (force reseed)' : ''}`,
        count: seededCount 
      });
    } catch (error: any) {
      console.error('Seed shoes error:', error);
      res.status(500).json({ message: error.message || "Failed to seed shoes" });
    }
  });

  // Generate shoe comparisons (admin only)
  app.post("/api/shoes/comparisons/generate", authenticateAdmin, async (req: any, res) => {
    try {
      const { generateAllComparisons } = await import("./services/shoeComparisonGenerator");
      const result = await generateAllComparisons();
      
      res.json({
        message: "Successfully generated shoe comparisons",
        ...result
      });
    } catch (error: any) {
      console.error('Generate comparisons error:', error);
      res.status(500).json({ message: error.message || "Failed to generate comparisons" });
    }
  });

  // Get pipeline stats from database (admin only)
  app.get("/api/shoes/pipeline/stats", authenticateAdmin, async (req: any, res) => {
    try {
      // Fetch shoes from database (live data)
      const dbShoes = await storage.getShoes({});
      const shoes = getShoesWithMetadataFromStorage(dbShoes as any);
      const stats = getPipelineStats(shoes);
      const duplicates = findDuplicates(shoes);
      
      res.json({
        stats,
        duplicates,
        databaseCount: dbShoes.length,
        seedDataCount: shoeData.length
      });
    } catch (error: any) {
      console.error('Pipeline stats error:', error);
      res.status(500).json({ message: error.message || "Failed to get pipeline stats" });
    }
  });

  // Validate all shoe data from database (admin only)
  app.get("/api/shoes/pipeline/validate", authenticateAdmin, async (req: any, res) => {
    try {
      // Fetch shoes from database for validation
      const dbShoes = await storage.getShoes({});
      const shoes = getShoesWithMetadataFromStorage(dbShoes as any);
      
      const valid: typeof shoes = [];
      const invalid: { shoe: typeof shoes[0]; errors: string[] }[] = [];
      
      const { validateShoeData } = await import("./shoe-pipeline");
      
      shoes.forEach(shoe => {
        const validation = validateShoeData(shoe);
        if (validation.valid) {
          valid.push(shoe);
        } else {
          invalid.push({ shoe, errors: validation.errors });
        }
      });
      
      res.json({
        totalShoes: valid.length + invalid.length,
        validShoes: valid.length,
        invalidShoes: invalid.length,
        stats: getPipelineStats(shoes),
        errors: invalid.map(i => ({
          brand: i.shoe.brand,
          model: i.shoe.model,
          errors: i.errors
        }))
      });
    } catch (error: any) {
      console.error('Pipeline validation error:', error);
      res.status(500).json({ message: error.message || "Failed to validate shoes" });
    }
  });

  // ============== WAITLIST LAUNCH EMAIL BLAST ==============
  // Get count of pending launch emails
  app.get("/api/admin/launch-emails/pending", authenticateAdmin, async (req: any, res) => {
    try {
      const pendingResult = await db.select({ count: sql<number>`CAST(count(*) AS INTEGER)` })
        .from(emailWaitlist)
        .where(isNull(emailWaitlist.launchEmailSentAt));
      
      res.json({
        count: Number(pendingResult[0]?.count || 0),
      });
    } catch (error: any) {
      console.error('Pending launch emails error:', error);
      res.status(500).json({ message: error.message || "Failed to get pending emails" });
    }
  });

  // Send launch announcement emails to all waitlist subscribers who haven't received it
  app.post("/api/admin/send-launch-emails", authenticateAdmin, async (req: any, res) => {
    try {
      if (req.body?.confirmation !== "SEND LAUNCH") {
        return res.status(400).json({ message: "Type SEND LAUNCH to confirm this bulk delivery" });
      }
      const pendingEmails = await db.select()
        .from(emailWaitlist)
        .where(isNull(emailWaitlist.launchEmailSentAt));

      const results = {
        sent: 0,
        failed: 0,
        errors: [] as string[]
      };

      for (const subscriber of pendingEmails) {
        try {
          const success = await emailService.sendLaunchAnnouncementEmail(subscriber.email);
          if (success) {
            // Mark as sent
            await db.update(emailWaitlist)
              .set({ launchEmailSentAt: new Date() })
              .where(eq(emailWaitlist.id, subscriber.id));
            results.sent++;
            console.log(`📧 Launch email sent to ${subscriber.email}`);
          } else {
            results.failed++;
            results.errors.push(`${subscriber.email}: Send failed`);
          }
        } catch (err: any) {
          results.failed++;
          results.errors.push(`${subscriber.email}: ${err.message}`);
        }
      }

      console.log(`[Launch Emails] Sent: ${results.sent}, Failed: ${results.failed}`);
      res.json({
        success: true,
        totalPending: pendingEmails.length,
        ...results
      });
    } catch (error: any) {
      console.error('Launch email error:', error);
      res.status(500).json({ message: error.message || "Failed to send launch emails" });
    }
  });

  // Year End Recap - Get stats for a specific year
  app.get("/api/year-recap/:userId/stats", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const year = parseInt(req.query.year as string) || new Date().getFullYear();

      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Unauthorized" });
      }

      // Fetch ALL user activities (no limit) for accurate year recap
      const activities = await storage.getActivitiesByUserId(userId, 10000);
      const stats = calculateYearlyStats(activities, year);

      // Enhance location with reverse geocoding if available
      if (stats.mostRunLocation) {
        const locationName = await reverseGeocode(
          stats.mostRunLocation.latitude,
          stats.mostRunLocation.longitude
        );
        stats.mostRunLocation.name = locationName;
        stats.mostRunLocation.description = `You ran here ${stats.mostRunLocation.runCount} times in ${year}`;
      }

      // Calculate favorite day of the week
      const yearActivities = activities.filter(a => {
        const activityYear = new Date(a.startDate).getFullYear();
        return activityYear === year && RUNNING_ACTIVITY_TYPES.includes(a.type);
      });
      
      const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const dayCounts: Record<string, number> = {};
      yearActivities.forEach(a => {
        const day = dayNames[new Date(a.startDate).getDay()];
        dayCounts[day] = (dayCounts[day] || 0) + 1;
      });
      const favoriteDayEntry = Object.entries(dayCounts).reduce((a, b) => b[1] > a[1] ? b : a, ["", 0]);
      const favoriteDay = favoriteDayEntry[0] ? { day: favoriteDayEntry[0], count: favoriteDayEntry[1] } : undefined;

      // Get AI insights for the infographic - use content (the actual insight), not title (category name)
      const aiInsightsList = await storage.getAIInsightsByUserId(userId, undefined, 5);
      const aiInsights = aiInsightsList
        .filter(i => i.content && i.content.length > 10)
        .map(i => i.content)
        .slice(0, 2);

      // Calculate percentile (simple estimation based on distance)
      const percentile = Math.min(99, Math.max(1, Math.round(
        50 + (stats.totalDistanceMiles / 500) * 30
      )));

      res.json({
        ...stats,
        favoriteDay,
        aiInsights,
        percentile,
      });
    } catch (error: any) {
      console.error("Year recap stats error:", error);
      res.status(500).json({ message: error.message || "Failed to get year recap stats" });
    }
  });

  // ============================================================
  // Training Plan V2 Routes (Normalized Schema)
  // ============================================================
  
  // Import plan generator lazily to avoid circular dependencies
  const { planGeneratorService } = await import("./services/planGenerator");
  const { athleteProfileService } = await import("./services/athleteProfile");
  
  // Get or compute athlete profile
  app.get("/api/training/profile", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const maxAgeHours = parseInt(req.query.maxAgeHours) || 24;
      
      const profile = await athleteProfileService.getOrComputeProfile(userId, maxAgeHours);
      res.json(profile);
    } catch (error: any) {
      console.error("Get athlete profile error:", error);
      res.status(500).json({ message: error.message || "Failed to get athlete profile" });
    }
  });
  
  // Force recompute athlete profile
  app.post("/api/training/profile/refresh", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const profile = await athleteProfileService.computeProfile(userId);
      res.json(profile);
    } catch (error: any) {
      console.error("Refresh athlete profile error:", error);
      res.status(500).json({ message: error.message || "Failed to refresh athlete profile" });
    }
  });
  
  app.post("/api/training/plans/check-conflicts", authenticateJWT, async (req: any, res) => {
    try {
      const { detectConflicts, analyzeMultiGoalPlan } = await import("./services/multiGoalEngine");
      const { athleteProfileService: aps } = await import("./services/athleteProfile");
      const goals = req.body.goals || [];
      if (goals.length < 2) {
        return res.json({ conflicts: [], canDualPeak: true, recommendedMode: "single" });
      }
      const conflicts = detectConflicts(goals);
      const profile = await aps.getOrComputeProfile(req.user.id);
      const analysis = analyzeMultiGoalPlan({ userId: req.user.id, goalType: goals[0].goalType, goals }, profile);
      res.json({
        conflicts: analysis.conflicts,
        canDualPeak: analysis.canDualPeak,
        recommendedMode: analysis.recommendedMode,
        totalWeeks: analysis.totalWeeks,
        phaseTimeline: analysis.phaseTimeline,
      });
    } catch (error: any) {
      console.error("Check conflicts error:", error);
      res.status(500).json({ message: error.message || "Failed to check conflicts" });
    }
  });
  
  // Generate training plan (instant version with background enrichment)
  app.post("/api/training/plans/generate", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      
      // Get user's unit preference (fallback to "km" to match frontend behavior when null)
      const user = await requireCapability(req, res, "training_plans");
      if (!user) return;
      const unitPreference = user?.unitPreference || "km";
      
      const request = {
        ...req.body,
        userId,
        unitPreference,
      };
      
      // Use instant generation - returns immediately, enrichment happens in background
      const result = await planGeneratorService.generatePlanInstant(request);
      
      if (!result.success) {
        return res.status(400).json({ message: result.error });
      }
      
      // Return with enrichment info
      res.json({
        success: true,
        plan: result.plan,
        planId: result.planId,
        totalWeeks: result.totalWeeks,
        enrichmentStatus: result.enrichmentStatus,
        validation: result.validation,
      });
    } catch (error: any) {
      console.error("Generate training plan error:", error);
      res.status(500).json({ message: error.message || "Failed to generate training plan" });
    }
  });
  
  // SSE endpoint for enrichment progress
  // Note: SSE can't send Authorization headers, so we accept token from query param
  app.get("/api/training/plans/:planId/enrichment-stream", async (req: any, res) => {
    try {
      // Check both header and query param for token (SSE needs query param)
      const authHeader = req.headers.authorization;
      const queryToken = req.query.token as string | undefined;
      const token = (authHeader && authHeader.split(' ')[1]) || queryToken;
      
      if (!token) {
        return res.status(401).json({ message: "Access token required" });
      }
      
      const user = await authService.verifyToken(token);
      if (!user) {
        return res.status(401).json({ message: "Invalid token" });
      }
      
      const userId = user.id;
      const planId = parseInt(req.params.planId);
      
      // Verify ownership
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      // Set SSE headers
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();
      
      // Send initial status
      res.write(`data: ${JSON.stringify({
        planId,
        enrichedWeeks: plan.enrichedWeeks || 0,
        totalWeeks: plan.totalWeeks,
        status: plan.enrichmentStatus || 'pending'
      })}\n\n`);
      
      // If already complete, close connection
      if (plan.enrichmentStatus === 'complete' || plan.enrichmentStatus === 'failed' || plan.enrichmentStatus === 'partial') {
        res.write(`data: ${JSON.stringify({ done: true, status: plan.enrichmentStatus })}\n\n`);
        res.end();
        return;
      }
      
      // Subscribe to enrichment updates
      const { subscribeToEnrichment } = await import("./services/planGenerator");
      const unsubscribe = subscribeToEnrichment(planId, (event) => {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
        
        // Close on completion
        if (event.status === 'complete' || event.status === 'failed' || event.status === 'partial') {
          res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
          setTimeout(() => {
            unsubscribe();
            res.end();
          }, 100);
        }
      });
      
      // Handle client disconnect
      req.on('close', () => {
        unsubscribe();
      });
      
    } catch (error: any) {
      console.error("Enrichment stream error:", error);
      res.status(500).json({ message: error.message || "Failed to stream enrichment status" });
    }
  });
  
  // Get enrichment status (polling alternative)
  app.get("/api/training/plans/:planId/enrichment-status", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      res.json({
        planId,
        enrichmentStatus: plan.enrichmentStatus || 'pending',
        enrichedWeeks: plan.enrichedWeeks || 0,
        totalWeeks: plan.totalWeeks,
        enrichmentError: plan.enrichmentError,
      });
    } catch (error: any) {
      console.error("Get enrichment status error:", error);
      res.status(500).json({ message: error.message || "Failed to get enrichment status" });
    }
  });
  
  // Get user's training plans
  app.get("/api/training/plans", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      
      const plans = await storage.getTrainingPlansByUserId(userId);
      res.json(plans);
    } catch (error: any) {
      console.error("Get training plans error:", error);
      res.status(500).json({ message: error.message || "Failed to get training plans" });
    }
  });
  
  // Get a specific training plan with weeks and days
  app.get("/api/training/plans/:planId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      const [weeks, goals] = await Promise.all([
        storage.getPlanWeeks(planId),
        storage.getPlanGoals(planId),
      ]);
      const weeksWithDays = await Promise.all(
        weeks.map(async (week: any) => {
          const days = await storage.getPlanDays(week.id);
          return { ...week, days };
        })
      );
      
      res.json({ ...plan, weeks: weeksWithDays, goals });
    } catch (error: any) {
      console.error("Get training plan error:", error);
      res.status(500).json({ message: error.message || "Failed to get training plan" });
    }
  });
  
  // Update plan status (archive, complete, etc.)
  app.patch("/api/training/plans/:planId/status", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      const { status } = req.body;
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      const updated = await storage.updateTrainingPlan(planId, { status });
      res.json(updated);
    } catch (error: any) {
      console.error("Update training plan status error:", error);
      res.status(500).json({ message: error.message || "Failed to update training plan status" });
    }
  });
  
  // Update training plan settings
  app.patch("/api/training/plans/:planId/settings", authenticateJWT, async (req: any, res) => {
    try {
      if (!await requireCapability(req, res, "training_plans")) return;
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      const allowedFields = ["targetTime", "raceDate", "terrainType", "preferredDays", "daysPerWeek"];
      const updates: Record<string, any> = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          if (field === "raceDate" && req.body[field]) {
            updates[field] = new Date(req.body[field]);
          } else {
            updates[field] = req.body[field];
          }
        }
      }
      
      const updated = await storage.updateTrainingPlan(planId, updates);
      res.json(updated);
    } catch (error: any) {
      console.error("Update training plan settings error:", error);
      res.status(500).json({ message: error.message || "Failed to update training plan settings" });
    }
  });

  // Delete a training plan
  app.delete("/api/training/plans/:planId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      await storage.deleteTrainingPlanById(planId);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Delete training plan error:", error);
      res.status(500).json({ message: error.message || "Failed to delete training plan" });
    }
  });
  
  // Get current week's workouts
  app.get("/api/training/plans/:planId/current-week", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      const weeks = await storage.getPlanWeeks(planId);
      const currentWeek = weeks.find((week) => week.weekNumber === (plan.currentWeek || 1));
      
      if (!currentWeek) {
        return res.json(null);
      }
      
      const days = await storage.getPlanDays(currentWeek.id);
      res.json({ ...currentWeek, days });
    } catch (error: any) {
      console.error("Get current week error:", error);
      res.status(500).json({ message: error.message || "Failed to get current week" });
    }
  });
  
  // Mark workout as completed/skipped
  app.patch("/api/training/days/:dayId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const dayId = parseInt(req.params.dayId);
      
      const day = await storage.getPlanDayById(dayId);
      if (!day) {
        return res.status(404).json({ message: "Workout day not found" });
      }
      
      // Verify ownership
      const plan = await storage.getTrainingPlanById(day.planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Workout not found" });
      }
      
      const updateResult = z.object({
        status: z.enum(["pending", "completed", "partial", "missed", "skipped"]).optional(),
        userNotes: z.string().trim().max(2000).nullable().optional(),
        perceivedEffort: z.number().int().min(1).max(10).nullable().optional(),
      }).strict().safeParse(req.body);
      if (!updateResult.success) {
        return res.status(400).json({ message: "Invalid workout update" });
      }

      const updates = updateResult.data;
      const updated = await storage.updatePlanDay(dayId, updates);
      await reconcileTrainingPlanProgress(day.planId, userId);
      res.json(updated);
    } catch (error: any) {
      console.error("Update workout day error:", error);
      res.status(500).json({ message: error.message || "Failed to update workout" });
    }
  });
  
  // Link an activity to a planned workout
  app.post("/api/training/days/:dayId/link-activity", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const dayId = parseInt(req.params.dayId);
      const { activityId } = req.body;
      
      const day = await storage.getPlanDayById(dayId);
      if (!day) {
        return res.status(404).json({ message: "Workout day not found" });
      }
      
      // Verify ownership
      const plan = await storage.getTrainingPlanById(day.planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Workout not found" });
      }
      
      // Accept the internal activity ID used by the app. Retain Strava-ID
      // fallback for older clients that already call this endpoint.
      const internalActivityId = Number(activityId);
      const activity = Number.isSafeInteger(internalActivityId)
        ? await storage.getActivityByIdForUser(internalActivityId, userId)
          || await storage.getActivityByStravaIdAndUser(String(activityId), userId)
        : await storage.getActivityByStravaIdAndUser(String(activityId), userId);
      if (!activity) {
        return res.status(404).json({ message: "Activity not found" });
      }

      const planDaysForConflictCheck = await storage.getPlanDaysByPlanId(day.planId);
      const existingLink = planDaysForConflictCheck.find((candidate) => (
        candidate.id !== dayId && candidate.linkedActivityId === activity.id
      ));
      if (existingLink) {
        return res.status(409).json({ message: "Activity is already linked to another workout" });
      }
      
      const updated = await storage.linkActivityToPlanDay(dayId, activity.id, actualMetrics(activity));
      await reconcileTrainingPlanProgress(day.planId, userId);
      
      res.json(updated);
    } catch (error: any) {
      console.error("Link activity error:", error);
      res.status(500).json({ message: error.message || "Failed to link activity" });
    }
  });
  
  // Adapt training plan based on adherence
  app.post("/api/training/plans/:planId/adapt", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      const { reason } = req.body;
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      const result = await planGeneratorService.adaptPlan(planId, reason);
      
      if (!result.success) {
        return res.status(400).json({ message: result.error });
      }
      
      res.json(result);
    } catch (error: any) {
      console.error("Adapt training plan error:", error);
      res.status(500).json({ message: error.message || "Failed to adapt training plan" });
    }
  });
  
  // Get adherence statistics for a plan
  app.get("/api/training/plans/:planId/adherence", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      const stats = await planGeneratorService.getAdherenceStats(planId);
      res.json(stats);
    } catch (error: any) {
      console.error("Get adherence stats error:", error);
      res.status(500).json({ message: error.message || "Failed to get adherence stats" });
    }
  });
  
  // Auto-link activities to plan days with adherence summary
  app.post("/api/training/plans/:planId/auto-link", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      const results = await autoLinkActivitiesForPlan(planId, userId);
      
      // Calculate adherence summary for last 7 days
      const weeks = await storage.getPlanWeeks(planId);
      const now = new Date();
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      
      let plannedLast7Days = 0;
      let completedLast7Days = 0;
      let plannedDistanceKm = 0;
      let completedDistanceKm = 0;
      const missedKeyWorkouts: string[] = [];
      
      for (const week of weeks) {
        const days = await storage.getPlanDays(week.id);
        for (const day of days) {
          const dayDate = new Date(day.date);
          if (dayDate >= sevenDaysAgo && dayDate <= now) {
            if (day.workoutType !== "rest") {
              plannedLast7Days++;
              plannedDistanceKm += day.plannedDistanceKm || 0;
              
              if (day.status === "completed" || day.linkedActivityId) {
                completedLast7Days++;
                completedDistanceKm += day.actualDistanceKm || day.plannedDistanceKm || 0;
              } else if (dayDate < now) {
                // Past workout not completed - check if it was a key workout
                const keyTypes = ["tempo", "intervals", "long_run", "hills", "fartlek", "progression"];
                if (day.workoutType && keyTypes.includes(day.workoutType)) {
                  const dayName = dayDate.toLocaleDateString("en-US", { weekday: "short" });
                  missedKeyWorkouts.push(`${day.workoutType.replace("_", " ")} (${dayName})`);
                }
              }
            }
          }
        }
      }
      
      const adherenceRate = plannedLast7Days > 0 
        ? Math.round((completedLast7Days / plannedLast7Days) * 100) 
        : 100;
      
      // Generate summary message
      let summary = `Synced ${results.length} activities. Last 7 days: ${completedLast7Days}/${plannedLast7Days} workouts (${adherenceRate}%).`;
      
      // Add callout for missed key workouts
      let callout: string | null = null;
      if (missedKeyWorkouts.length > 0) {
        callout = `Missed key workout${missedKeyWorkouts.length > 1 ? "s" : ""}: ${missedKeyWorkouts.join(", ")}. Feeling tired? Consider using the recovery button.`;
      } else if (adherenceRate >= 90) {
        callout = "Excellent adherence! You're crushing it.";
      } else if (adherenceRate < 50) {
        callout = "Training consistency has been low. Consider adjusting your plan.";
      }
      
      res.json({
        success: true,
        linkedCount: results.length,
        links: results.map(r => ({
          dayId: r.dayId,
          activityId: r.activityId,
          status: r.status,
          matchScore: r.matchScore,
        })),
        adherenceSummary: {
          last7Days: {
            planned: plannedLast7Days,
            completed: completedLast7Days,
            adherenceRate,
            plannedDistanceKm: Math.round(plannedDistanceKm * 10) / 10,
            completedDistanceKm: Math.round(completedDistanceKm * 10) / 10,
          },
          missedKeyWorkouts,
          summary,
          callout,
        },
      });
    } catch (error: any) {
      console.error("Auto-link activities error:", error);
      res.status(500).json({ message: error.message || "Failed to auto-link activities" });
    }
  });
  
  // Adjust training plan - deterministic coach-like adjustments
  app.post("/api/training/plans/:planId/adjust", authenticateJWT, async (req: any, res) => {
    try {
      if (!await requireCapability(req, res, "training_plans")) return;
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      const { feeling, skipSync } = req.body; // "tired" or "strong", optionally skip pre-sync
      
      if (!feeling || !["tired", "strong"].includes(feeling)) {
        return res.status(400).json({ message: "Invalid feeling. Use 'tired' or 'strong'" });
      }
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      // Mini-sync check: if last sync was > 24 hours ago, run auto-link first
      const user = await storage.getUser(userId);
      let syncPerformed = false;
      const SYNC_THRESHOLD_HOURS = 24;
      
      if (!skipSync && user?.stravaAccessToken) {
        const lastSync = user.lastSyncAt ? new Date(user.lastSyncAt) : null;
        const hoursSinceSync = lastSync ? (Date.now() - lastSync.getTime()) / (1000 * 60 * 60) : Infinity;
        
        if (hoursSinceSync > SYNC_THRESHOLD_HOURS) {
          // Auto-link activities to ground adjustments in recent training
          try {
            await autoLinkActivitiesForPlan(planId, userId);
            syncPerformed = true;
            console.log(`[Adjust] Pre-adjustment sync completed for plan ${planId}`);
          } catch (syncErr) {
            console.warn(`[Adjust] Pre-sync failed, continuing with adjustment:`, syncErr);
          }
        }
      }
      
      const weeks = await storage.getPlanWeeks(planId);
      const now = new Date();
      
      // Find the next week(s) to adjust (next 7-14 days from now)
      const nextWeeks = weeks.filter((w: any) => {
        const weekStart = new Date(w.weekStartDate);
        const weekEnd = new Date(w.weekEndDate);
        // Week starts in the future or is current week
        return weekEnd >= now;
      }).slice(0, 2); // Only adjust next 1-2 weeks
      
      if (nextWeeks.length === 0) {
        return res.json({
          success: true,
          feeling,
          adaptedWeeks: 0,
          changes: ["No future weeks to adjust"],
          coachNote: "Your plan is complete - no adjustments needed!"
        });
      }
      
      const changes: string[] = [];
      const adjustedDayIds: number[] = [];
      
      for (const week of nextWeeks) {
        const days = await storage.getPlanDays(week.id);
        const originalWeekDistance = week.plannedDistanceKm || 0;
        let newWeekDistance = originalWeekDistance;
        
        if (feeling === "tired") {
          // TIRED: Reduce volume 10-20%, soften quality workouts, shorten long run
          const volumeReduction = 0.85; // 15% reduction
          newWeekDistance = originalWeekDistance * volumeReduction;
          
          let qualitySoftened = false;
          
          for (const day of days) {
            if (day.workoutType === "rest") continue;
            
            const originalDistance = day.plannedDistanceKm;
            const originalType = day.workoutType;
            let updates: any = {};
            
            // Soften ONE quality workout per week
            if (!qualitySoftened && ["intervals", "tempo", "hills", "fartlek"].includes(day.workoutType)) {
              updates.originalWorkoutType = day.workoutType;
              updates.originalDistanceKm = day.plannedDistanceKm;
              updates.workoutType = "easy";
              updates.intensity = "low";
              updates.title = "Easy Run (adjusted)";
              updates.description = `Originally ${day.workoutType}. Converted to easy run to allow recovery.`;
              if (day.plannedDistanceKm) {
                updates.plannedDistanceKm = Math.round(day.plannedDistanceKm * 0.9 * 10) / 10;
              }
              updates.wasAdjusted = true;
              qualitySoftened = true;
              changes.push(`Week ${week.weekNumber}: ${originalType} → easy run`);
            }
            // Shorten long run by 10-20%
            else if (day.workoutType === "long_run" && day.plannedDistanceKm) {
              updates.originalDistanceKm = day.plannedDistanceKm;
              updates.plannedDistanceKm = Math.round(day.plannedDistanceKm * 0.85 * 10) / 10;
              updates.wasAdjusted = true;
              changes.push(`Week ${week.weekNumber}: Long run ${originalDistance?.toFixed(1)}km → ${updates.plannedDistanceKm}km`);
            }
            // Reduce easy/recovery runs slightly
            else if (["easy", "recovery"].includes(day.workoutType) && day.plannedDistanceKm) {
              updates.originalDistanceKm = day.plannedDistanceKm;
              updates.plannedDistanceKm = Math.round(day.plannedDistanceKm * 0.9 * 10) / 10;
              updates.wasAdjusted = true;
            }
            
            if (Object.keys(updates).length > 0) {
              await storage.updatePlanDay(day.id, updates);
              adjustedDayIds.push(day.id);
            }
          }
          
          // Update week with adjustment metadata
          await storage.updatePlanWeek(week.id, {
            plannedDistanceKm: Math.round(newWeekDistance * 10) / 10,
            wasAdjusted: true,
            adjustmentReason: "tired",
            adjustedAt: new Date(),
            coachNotes: `Recovery adjustment: You indicated fatigue, so we reduced volume by ~15% and converted a quality session to an easy run. Listen to your body - consistent easy running beats pushing through fatigue.`
          });
          
        } else if (feeling === "strong") {
          // STRONG: Modest increase 5-10% (cap at 15%), progress existing quality session slightly
          const volumeIncrease = 1.08; // 8% increase (conservative)
          newWeekDistance = Math.min(originalWeekDistance * 1.15, originalWeekDistance * volumeIncrease);
          
          let qualityProgressed = false;
          
          for (const day of days) {
            if (day.workoutType === "rest") continue;
            
            let updates: any = {};
            
            // Slightly progress ONE quality workout
            if (!qualityProgressed && ["intervals", "tempo"].includes(day.workoutType)) {
              updates.originalDistanceKm = day.plannedDistanceKm;
              if (day.plannedDistanceKm) {
                updates.plannedDistanceKm = Math.round(day.plannedDistanceKm * 1.1 * 10) / 10;
              }
              updates.wasAdjusted = true;
              qualityProgressed = true;
              changes.push(`Week ${week.weekNumber}: ${day.workoutType} slightly extended`);
            }
            // Modest long run increase (+1-2km max)
            else if (day.workoutType === "long_run" && day.plannedDistanceKm) {
              const increase = Math.min(1.5, day.plannedDistanceKm * 0.08); // 8% or 1.5km max
              updates.originalDistanceKm = day.plannedDistanceKm;
              updates.plannedDistanceKm = Math.round((day.plannedDistanceKm + increase) * 10) / 10;
              updates.wasAdjusted = true;
              changes.push(`Week ${week.weekNumber}: Long run +${increase.toFixed(1)}km`);
            }
            
            if (Object.keys(updates).length > 0) {
              await storage.updatePlanDay(day.id, updates);
              adjustedDayIds.push(day.id);
            }
          }
          
          // Update week with adjustment metadata
          await storage.updatePlanWeek(week.id, {
            plannedDistanceKm: Math.round(newWeekDistance * 10) / 10,
            wasAdjusted: true,
            adjustmentReason: "strong",
            adjustedAt: new Date(),
            coachNotes: `Progressive adjustment: You're feeling strong! We've slightly increased your quality session and long run to build on this momentum. Stay consistent and keep listening to your body.`
          });
        }
      }
      
      const coachNote = feeling === "tired"
        ? `Recovery Mode: Next week eased by ~15%. We converted a hard workout to easy running and shortened your long run. This helps you recover while maintaining fitness.`
        : `Building Momentum: Next week progressed by ~8%. Your tempo/interval session is slightly longer and your long run increased modestly. Great work - keep it rolling!`;
      
      res.json({
        success: true,
        feeling,
        adaptedWeeks: nextWeeks.length,
        adjustedDays: adjustedDayIds.length,
        changes,
        coachNote,
        syncPerformed,
      });
    } catch (error: any) {
      console.error("Adjust training plan error:", error);
      res.status(500).json({ message: error.message || "Failed to adjust training plan" });
    }
  });

  // Delete training plan (cascade delete weeks and days)
  app.delete("/api/training/plans/:planId", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const planId = parseInt(req.params.planId);
      
      const plan = await storage.getTrainingPlanById(planId);
      if (!plan || plan.userId !== userId) {
        return res.status(404).json({ message: "Training plan not found" });
      }
      
      // Delete plan - days and weeks will cascade if properly set up
      await storage.deleteTrainingPlans(userId);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Delete training plan error:", error);
      res.status(500).json({ message: error.message || "Failed to delete training plan" });
    }
  });

  // ===== ROUTE MATCHING & COMPARISON ENDPOINTS (Premium) =====
  
  // Get route comparison data for an activity
  app.get("/api/activities/:activityId/comparison", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const activityId = parseInt(req.params.activityId);
      
      if (!await requireCapability(req, res, "activity_comparison")) return;
      const comparisonActivity = await storage.getActivityById(activityId);
      if (!comparisonActivity || comparisonActivity.userId !== userId) {
        return res.status(404).json({ message: "Activity not found" });
      }
      
      // Import services dynamically to avoid circular deps
      const { getOrComputeComparison, getWhatChanged } = await import('./services/comparableRunsService');
      const { assignRouteToActivity, getActivityRoute } = await import('./services/routeClusteringService');
      
      // Ensure activity has a route assigned
      await assignRouteToActivity(activityId);
      
      // Get comparison data
      const comparison = await getOrComputeComparison(userId, activityId);
      if (!comparison) {
        return res.json({ 
          hasComparison: false,
          message: "Not enough comparable runs found"
        });
      }
      
      // Get what changed analysis
      const whatChanged = await getWhatChanged(activityId, comparison);
      
      // Get route info
      const routeInfo = await getActivityRoute(activityId);
      
      res.json({
        hasComparison: true,
        isPremium: true,
        comparableRuns: comparison.comparableRuns.slice(0, 10),
        baseline: comparison.baseline,
        deltas: comparison.deltas,
        whatChanged,
        routeMatch: comparison.routeMatch ? {
          routeId: comparison.routeMatch.routeId,
          lastRunOnRoute: comparison.routeMatch.lastRunOnRoute,
          routeHistory: comparison.routeMatch.routeHistory.slice(0, 10)
        } : null,
        route: routeInfo ? {
          id: routeInfo.route.id,
          name: routeInfo.route.name,
          runCount: routeInfo.route.runCount,
          avgDistance: routeInfo.route.avgDistance,
          avgElevationGain: routeInfo.route.avgElevationGain
        } : null
      });
    } catch (error: any) {
      console.error("Get activity comparison error:", error);
      res.status(500).json({ message: error.message || "Failed to get comparison data" });
    }
  });
  
  // Get route history for an activity
  app.get("/api/activities/:activityId/route-history", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);

      // Ownership + lock gate: route-history exposes per-activity metadata
      // (distance/duration/HR), so it must enforce the same rules as the
      // detail endpoint: otherwise free users could enumerate locked rows
      // or other users' data via this endpoint.
      const rhActivity = await storage.getActivityById(activityId);
      if (!rhActivity || rhActivity.userId !== req.user.id) {
        return res.status(404).json({ message: "Activity not found" });
      }
      if (!await requireCapability(req, res, "activity_deep_dive")) return;
      const rhOwner = await storage.getUser(rhActivity.userId);
      const { isPaidPlan: rhIsPaid } = await import("./rateLimits");
      if (rhActivity.lockedForFree && !rhIsPaid(rhOwner?.subscriptionPlan ?? null, rhOwner?.subscriptionStatus ?? null)) {
        return res.status(402).json({ locked: true, message: "Upgrade required." });
      }

      const { getActivityRoute } = await import('./services/routeClusteringService');
      const routeInfo = await getActivityRoute(activityId);
      
      if (!routeInfo) {
        return res.json({ hasRoute: false });
      }
      
      res.json({
        hasRoute: true,
        route: {
          id: routeInfo.route.id,
          name: routeInfo.route.name,
          runCount: routeInfo.route.runCount
        },
        history: routeInfo.history.slice(0, 20)
      });
    } catch (error: any) {
      console.error("Get route history error:", error);
      res.status(500).json({ message: error.message || "Failed to get route history" });
    }
  });
  
  // Manually trigger route assignment for an activity
  app.post("/api/activities/:activityId/assign-route", authenticateJWT, async (req: any, res) => {
    try {
      const activityId = parseInt(req.params.activityId);
      
      const { assignRouteToActivity } = await import('./services/routeClusteringService');
      const success = await assignRouteToActivity(activityId);
      
      res.json({ success });
    } catch (error: any) {
      console.error("Assign route error:", error);
      res.status(500).json({ message: error.message || "Failed to assign route" });
    }
  });

  // ============= NOTIFICATION ENDPOINTS =============
  
  // Admin: Process pending notifications (trigger email delivery)
  app.post("/api/admin/notifications/process", authenticateAdmin, async (req: any, res) => {
    try {
      const { processNotifications } = await import('./services/notificationProcessor');
      const limit = parseInt(req.query?.limit as string) || 50;
      const result = await processNotifications(limit);
      res.json(result);
    } catch (error: any) {
      console.error("Notification processing error:", error);
      res.status(500).json({ message: error.message || "Failed to process notifications" });
    }
  });

  // Admin: Proactive coach message analytics (queued/sent/read/helpful by type)
  app.get("/api/admin/coach-message-analytics", authenticateAdmin, async (req: any, res) => {
    try {
      const days = Math.min(Math.max(parseInt(req.query?.days as string) || 30, 1), 365);
      const byType = await storage.getCoachMessageAnalytics(days);
      const withRates = byType.map((row) => ({
        ...row,
        deliveryRate: row.queued > 0 ? row.sent / row.queued : 0,
        readRate: row.sent > 0 ? row.read / row.sent : 0,
        helpfulRate: (row.helpful + row.notHelpful) > 0 ? row.helpful / (row.helpful + row.notHelpful) : 0,
      }));
      res.json({ days, byType: withRates });
    } catch (error: any) {
      console.error("Coach analytics error:", error);
      res.status(500).json({ message: error.message || "Failed to load coach analytics" });
    }
  });

  // Get user's in-app notifications
  app.get("/api/notifications", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const limit = parseInt(req.query?.limit as string) || 20;
      const notifications = await storage.getNotificationsByUserId(userId, limit);
      const unreadCount = await storage.getUnreadNotificationsCount(userId);
      res.json({ notifications, unreadCount });
    } catch (error: any) {
      console.error("Get notifications error:", error);
      res.status(500).json({ message: error.message || "Failed to get notifications" });
    }
  });

  // ============================================
  // Push notifications (web push)
  // ============================================
  app.post('/api/coach/companion/:action', authenticateJWT, async (req:any,res) => {
    res.set('Cache-Control','no-store');
    try {
      if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))return res.status(400).json({message:'Invalid request.'});
      if(req.params.action==='reminder-draft'){
        const {nativeReminderDraft}=await import('./services/nativeReminderDraft');
        const claims=JSON.parse(Buffer.from(req.headers.authorization.split(' ')[1].split('.')[1],'base64url').toString());
        if(!Number.isSafeInteger(claims.exp))return res.status(401).json({message:'Sign in again.'});
        return res.json(await nativeReminderDraft(req.user.id,req.body,claims.exp));
      }
      const {companionAction}=await import('./services/coachCompanion');
      return res.json(await companionAction(req.user.id,req.params.action,req.body));
    } catch {return res.status(400).json({message:'Could not load or save coaching details. Please retry.'});}
  });

  app.post('/api/native/strava/start',authenticateJWT,async(req:any,res)=>{
    try {
      const {isReviewAccount}=await import('./services/reviewerAccess');
      if(isReviewAccount(await storage.getUser(req.user.id)))return res.status(403).json({message:'Create a separate account to test your own Strava connection. The shared review account uses sample data.'});
      const {NativeStrava}=await import('./services/nativeStrava');
      const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
      res.setHeader('Cache-Control','no-store');
      res.json(await new NativeStrava(applicationSqlDatabase,process.env.VITE_STRAVA_CLIENT_ID||'').start(req.user.id));
    } catch {res.status(503).json({message:'Strava connection is temporarily unavailable.'});}
  });
  app.get('/api/native/onboarding',authenticateJWT,async(req:any,res)=>{
    res.setHeader('Cache-Control','no-store');
    try {
      const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
      const {AppleSubscriptionLedger,APPLE_PRODUCTS}=await import('./services/appleSubscriptions');
      const ledger=new AppleSubscriptionLedger(applicationSqlDatabase);
      const user=await storage.getUser(req.user.id);
      if(!user)return res.sendStatus(401);
      const apple=await ledger.access(user.id) || (process.env.APPLE_SUBSCRIPTIONS_ALLOW_SANDBOX==='true' ? await ledger.access(user.id,'Sandbox') : null);
      const {isReviewAccount}=await import('./services/reviewerAccess');
      res.json({sampleData:isReviewAccount(user),stravaConnected:user.stravaConnected===true,syncStatus:user.syncStatus,hasAccess:canAccessCapability(user,'ai_coach'),
        billingProvider:apple?'apple':user.stripeSubscriptionId?'stripe':null,
        appAccountToken:await ledger.accountToken(user.id),productIDs:APPLE_PRODUCTS,
        purchasesAvailable:true});
    }catch{res.status(503).json({message:'Account setup is temporarily unavailable.'});}
  });
  app.post('/api/native/apple/transaction',authenticateJWT,async(req:any,res)=>{
    try {
      const signed=z.string().min(1).max(30000).parse(req.body.signedTransaction);
      const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
      const {AppleSubscriptionLedger,verifyAppleTransaction}=await import('./services/appleSubscriptions');
      await new AppleSubscriptionLedger(applicationSqlDatabase).record(await verifyAppleTransaction(signed),req.user.id);
      res.setHeader('Cache-Control','no-store');res.json({ok:true});
    }catch{res.status(400).json({message:'The Apple purchase could not be verified for this account.'});}
  });
  app.post('/api/native/apple/notifications',async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    try {
      const signed=z.string().min(1).max(60000).parse(req.body?.signedPayload);
      const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
      const {receiveAppleNotification}=await import('./services/appleSubscriptions');
      await receiveAppleNotification(applicationSqlDatabase,signed);
      res.json({ok:true});
    }catch{
      console.error(JSON.stringify({event:'apple_subscription_notification_failed'}));
      res.status(503).json({message:'Notification could not be processed.'});
    }
  });
  app.get('/api/native/strava/callback',async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    const state=typeof req.query.state==='string'?req.query.state:'';
    if(!/^[a-f0-9]{64}$/.test(state))return res.status(400).send('Invalid connection. Return to the app and retry.');
    let status='failed';
    try {
      const {NativeStrava}=await import('./services/nativeStrava');
      const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
      const userId=await new NativeStrava(applicationSqlDatabase,process.env.VITE_STRAVA_CLIENT_ID||'').consume(state);
      if(req.query.error)status='cancelled';
      else {
        if(typeof req.query.code!=='string'||req.query.code.length>1000||typeof req.query.scope!=='string'||!req.query.scope.split(',').includes('activity:read_all'))throw new Error('MISSING_PERMISSION');
        const data=await stravaService.exchangeCodeForTokens(req.query.code);
        const owner=await storage.getUserByStravaId(String(data.athlete.id));
        if(owner&&owner.id!==userId)throw new Error('STRAVA_ALREADY_LINKED');
        const linked=await applicationSqlDatabase.prepare('UPDATE users SET strava_access_token=?,strava_refresh_token=?,strava_athlete_id=?,strava_connected=1 WHERE id=? AND NOT EXISTS(SELECT 1 FROM users WHERE strava_athlete_id=? AND id<>?) RETURNING id')
          .bind(data.access_token,data.refresh_token,String(data.athlete.id),userId,String(data.athlete.id),userId).first();
        if(!linked)throw new Error('STRAVA_ALREADY_LINKED');
        const user=await storage.getUser(userId);
        await jobQueue.addJob(createListActivitiesJob(userId,1,200,getInitialSyncCap(user?.subscriptionPlan??null,user?.subscriptionStatus??null,50)));
        status='connected';
      }
    } catch {console.error(JSON.stringify({event:'native_strava_connection_failed'}));}
    return res.redirect(302,`runanalytics://strava?${new URLSearchParams({state,status})}`);
  });
  const coachOptOut=async(req:any,res:any)=>{
    const {verifyCoachUnsubscribe}=await import('./services/coachUnsubscribe');
    const user=verifyCoachUnsubscribe(req.query.token);
    res.set('Cache-Control','no-store');
    if(!user)return res.status(400).send('Invalid unsubscribe link.');
    if(req.method==='GET')return res.type('html').send(`<h1>Stop proactive coaching alerts?</h1><form method="post" action="/api/coach/notifications/unsubscribe?token=${req.query.token}"><button>Stop alerts</button></form>`);
    const {applicationSqlDatabase}=await import('./d1/runtimeDatabase');
    await applicationSqlDatabase.prepare("UPDATE coach_companion_preferences SET settings=json_set(settings,'$.delivery','none'),updated_at=? WHERE user_id=?").bind(new Date().toISOString(),user).run();
    return res.type('html').send('<h1>Coaching alerts stopped</h1><p>Your conversations and reminders you explicitly scheduled are unchanged.</p>');
  };
  app.get('/api/coach/notifications/unsubscribe',coachOptOut);
  app.post('/api/coach/notifications/unsubscribe',coachOptOut);
  app.post('/api/apple-push/:action', authenticateJWT, async (req: any,res) => {
    const {applePushService,ApplePushError}=await import('./services/applePush');
    try {
      const service=await applePushService(),input=req.body;
      if(!input||typeof input!=='object'||Array.isArray(input))throw new ApplePushError('Invalid notification request.');
      let result:unknown;
      switch(req.params.action){
        case 'register': {
          // Signature and runner were verified by authenticateJWT above.
          const claims=JSON.parse(Buffer.from(req.headers.authorization.split(' ')[1].split('.')[1],'base64url').toString());
          if(!Number.isSafeInteger(claims.exp))throw new ApplePushError('Sign in again.',401);
          result=await service.register(req.user.id,input,claims.exp);break;
        }
        case 'unregister': result=await service.unregister(req.user.id,input.installation);break;
        case 'reminders': result={reminders:await service.reminders(req.user.id)};break;
        case 'reminder': result=await service.reminder(req.user.id,input);break;
        case 'test': result=await service.test(req.user.id,input.installation);break;
        default: throw new ApplePushError('Not found.',404);
      }
      res.set('Cache-Control','no-store').json(result);
    }catch(error){res.status(error instanceof ApplePushError?error.status:503).json({message:error instanceof ApplePushError?error.message:'Notifications are temporarily unavailable.'});}
  });
  app.get("/api/push/vapid-public-key", async (_req, res) => {
    try {
      const { getPublicVapidKey } = await import("./services/pushService");
      const publicKey = await getPublicVapidKey();
      res.json({ publicKey });
    } catch (error: any) {
      console.error("Get VAPID key error:", error);
      res.status(500).json({ message: error.message || "Failed to load VAPID key" });
    }
  });

  app.post("/api/push/subscribe", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const { platform, endpoint, p256dh, auth, nativeToken, userAgent } = req.body || {};

      if (!platform || !["web", "ios", "android"].includes(platform)) {
        return res.status(400).json({ message: "Invalid platform" });
      }
      if (platform === "web" && (!endpoint || !p256dh || !auth)) {
        return res.status(400).json({ message: "Missing web push fields (endpoint, p256dh, auth)" });
      }
      if (platform !== "web" && !nativeToken) {
        return res.status(400).json({ message: "Missing nativeToken for native platform" });
      }

      const sub = await storage.upsertPushSubscription({
        userId,
        platform,
        endpoint: endpoint || null,
        p256dh: p256dh || null,
        auth: auth || null,
        nativeToken: nativeToken || null,
        userAgent: userAgent || req.headers["user-agent"] || null,
        enabled: true,
      });
      res.json({ ok: true, id: sub.id });
    } catch (error: any) {
      console.error("Push subscribe error:", error);
      res.status(500).json({ message: error.message || "Failed to subscribe" });
    }
  });

  app.post("/api/push/unsubscribe", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const { endpoint, nativeToken } = req.body || {};
      if (endpoint) {
        await storage.deletePushSubscriptionByEndpointForUser(userId, endpoint);
      }
      if (nativeToken) {
        await storage.deletePushSubscriptionByNativeTokenForUser(userId, nativeToken);
      }
      res.json({ ok: true });
    } catch (error: any) {
      console.error("Push unsubscribe error:", error);
      res.status(500).json({ message: error.message || "Failed to unsubscribe" });
    }
  });

  app.post("/api/push/test", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const { sendPushToUser } = await import("./services/pushService");
      const result = await sendPushToUser(userId, {
        title: "🏃 Test push",
        body: "If you see this, push notifications are working!",
        url: "/dashboard",
        tag: "test-push",
      });
      res.json(result);
    } catch (error: any) {
      console.error("Push test error:", error);
      res.status(500).json({ message: error.message || "Test push failed" });
    }
  });

  // Get unread notification count (for badge)
  app.get("/api/notifications/unread-count", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      const count = await storage.getUnreadNotificationsCount(userId);
      res.json({ count });
    } catch (error: any) {
      console.error("Get unread count error:", error);
      res.status(500).json({ message: error.message || "Failed to get unread count" });
    }
  });

  // Mark single notification as read
  app.post("/api/notifications/:notificationId/read", authenticateJWT, async (req: any, res) => {
    try {
      const notificationId = parseInt(req.params.notificationId);
      const userId = req.user!.id;
      
      const success = await storage.markNotificationReadForUser(notificationId, userId);
      if (!success) {
        return res.status(404).json({ message: "Notification not found" });
      }
      
      res.json({ success: true });
    } catch (error: any) {
      console.error("Mark notification read error:", error);
      res.status(500).json({ message: error.message || "Failed to mark notification as read" });
    }
  });

  // Mark all notifications as read
  app.post("/api/notifications/read-all", authenticateJWT, async (req: any, res) => {
    try {
      const userId = req.user!.id;
      await storage.markAllNotificationsRead(userId);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Mark all notifications read error:", error);
      res.status(500).json({ message: error.message || "Failed to mark notifications as read" });
    }
  });

  // Helpful / Not helpful feedback on an in-app coach message
  app.post("/api/coach/messages/:notificationId/feedback", authenticateJWT, async (req: any, res) => {
    try {
      const notificationId = parseInt(req.params.notificationId);
      const userId = req.user!.id;
      const { rating, reason } = req.body ?? {};

      if (isNaN(notificationId)) {
        return res.status(400).json({ message: "Invalid notification ID" });
      }
      if (rating !== "helpful" && rating !== "not_helpful") {
        return res.status(400).json({ message: "Invalid rating" });
      }

      // Only allow feedback on a message the runner actually owns.
      const notification = await storage.getNotificationForUser(notificationId, userId);
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }

      await storage.recordCoachMessageFeedback({
        userId,
        notificationId,
        rating,
        reason: typeof reason === "string" ? reason.slice(0, 500) : null,
      });

      res.json({ success: true });
    } catch (error: any) {
      console.error("Coach message feedback error:", error);
      res.status(500).json({ message: error.message || "Failed to record feedback" });
    }
  });

  // ============= DRIP CAMPAIGN ENDPOINTS =============

  // The signed email URL first opens a confirmation page. Automated mailbox
  // link scanners may GET the URL, but only the runner's POST can redeem it.
  // The target path comes from the server-side job, never from the request.
  const resolveCampaignClick = async (rawToken: unknown) => {
    const payload = verifyMarketingToken(rawToken, "click");
    if (!payload?.jobId) return null;
    const job = await storage.getEmailJob(payload.jobId);
    if (!job || job.userId !== payload.userId || job.jobType !== "drip" ||
      job.status !== "sent" || !isRecentCampaignClick(job.sentAt)) return null;
    const user = await storage.getUser(job.userId);
    if (!user?.email) return null;
    const metadata = (job.metadata || {}) as { ctaUrl?: string; ctaKey?: string };
    return {
      job, user,
      targetPath: sanitizeReturnTo(metadata.ctaUrl) || "/pricing",
      ctaKey: metadata.ctaKey || "primary",
    };
  };
  const escapeCampaignHtml = (value: string) => value.replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character] || character));

  // Tracking happens in the opened browser, not in a redirect, and never signs anyone in.
  app.post("/api/marketing/signup-click", async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      if (!req.is("application/json") || req.get("Sec-Fetch-Site") === "cross-site") return res.sendStatus(204);
      const { ref, source } = req.body ?? {};
      const job = await resolveSignupEmailReference(ref, source);
      const step = signupEmailStep(source);
      if (!job || !step) return res.sendStatus(204);
      await storage.claimEmailClick({
        userId: job.userId, jobId: job.id, campaign: job.campaign, step: job.step,
        source: "signup_direct", ctaKey: source, dedupeKey: `signup-direct:${job.id}`,
      });
      res.cookie(signupEmailCookie(step), ref, {
        maxAge: SIGNUP_EMAIL_TTL_SECONDS * 1000, httpOnly: true, sameSite: "lax",
        secure: process.env.NODE_ENV === "production", path: "/api",
      });
      return res.sendStatus(204);
    } catch {
      return res.sendStatus(503);
    }
  });

  app.get("/api/marketing/click", async (req: any, res) => {
    try {
      const publicSignupPath = await legacySignupValuePath(req.query.token, id => storage.getEmailJob(id));
      if (publicSignupPath) {
        return res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }).redirect(303, publicSignupPath);
      }
      if (!await resolveCampaignClick(req.query.token)) return res.status(410).send("This sign-in link is invalid or has expired. Please sign in normally.");
      const csrf = crypto.randomBytes(24).toString("base64url");
      const nonce = crypto.randomBytes(16).toString("base64");
      res.cookie("campaign_click_csrf", csrf, { maxAge: 10 * 60 * 1000, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/marketing/click" });
      res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow",
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'` });
      return res.status(200).type("html").send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Continue to Run Analytics</title><style nonce="${nonce}">body{font-family:system-ui,sans-serif;background:#f8f6f2;color:#243047;min-height:100vh;display:grid;place-items:center;margin:0;padding:20px;box-sizing:border-box}.card{background:white;border:1px solid #eee0d8;border-radius:20px;max-width:420px;padding:32px;box-shadow:0 12px 36px #26324812}h1{margin:0 0 12px;font-size:26px}p{line-height:1.5;color:#596479}button{width:100%;border:0;border-radius:12px;background:#d84315;color:white;padding:15px;font:600 16px system-ui;cursor:pointer}</style></head><body><main class="card"><h1>Continue to Run Analytics</h1><p>Continue to sign in and review your options. For your security, this email link can be used once.</p><form method="post" action="/api/marketing/click"><input type="hidden" name="token" value="${escapeCampaignHtml(String(req.query.token))}"><input type="hidden" name="csrf" value="${csrf}"><button type="submit">Continue to pricing</button></form></main><script nonce="${nonce}">history.replaceState(null,'','/api/marketing/click');</script></body></html>`);
    } catch {
      return res.status(400).send("This campaign link could not be opened.");
    }
  });

  app.post("/api/marketing/click", async (req: any, res) => {
    try {
      // Previously opened signup reminder confirmation pages must not mint a session either.
      const publicSignupPath = await legacySignupValuePath(req.body?.token, id => storage.getEmailJob(id));
      if (publicSignupPath) {
        return res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }).redirect(303, publicSignupPath);
      }
      const rawCookies = String(req.headers.cookie || "");
      const csrfCookie = rawCookies.split(";").map((part) => part.trim()).find((part) => part.startsWith("campaign_click_csrf="))?.slice("campaign_click_csrf=".length);
      const csrfBody = req.body?.csrf;
      if (typeof csrfBody !== "string" || !csrfCookie || csrfBody.length !== csrfCookie.length ||
        !crypto.timingSafeEqual(Buffer.from(csrfBody), Buffer.from(csrfCookie))) {
        return res.status(403).send("Please open the link from your email again.");
      }
      const resolved = await resolveCampaignClick(req.body?.token);
      if (!resolved) return res.status(410).send("This sign-in link is invalid or has expired. Please sign in normally.");
      const { job, user, targetPath, ctaKey } = resolved;
      const sessionToken = authService.generateToken(user);
      const nonce = crypto.randomBytes(16).toString("base64");
      const claimed = await storage.claimEmailClick({ userId: job.userId, jobId: job.id, campaign: job.campaign, step: job.step,
        source: "signed_email", ctaKey, dedupeKey: `click:${job.id}:${ctaKey}` });
      if (!claimed) return res.status(410).send("This sign-in link has already been used. Please sign in normally.");
      res.clearCookie("campaign_click_csrf", { path: "/api/marketing/click" });
      const attributionToken = createMarketingToken({ kind: "attribution", userId: job.userId, jobId: job.id }, 14 * 24 * 60 * 60);
      res.cookie("lifecycle_attribution", attributionToken, { maxAge: 14 * 24 * 60 * 60 * 1000, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
      const safeScriptValue = (value: string) => JSON.stringify(value).replace(/</g, "\\u003c");
      res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow",
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'` });
      return res.status(200).type("html").send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Signing you in</title></head><body><p>Signing you in to Run Analytics…</p><script nonce="${nonce}">try{localStorage.setItem("auth_token",${safeScriptValue(sessionToken)});window.location.replace(${safeScriptValue(targetPath)})}catch{window.location.replace("/auth")}</script></body></html>`);
    } catch {
      return res.status(400).send("This campaign link could not be opened. Please sign in normally.");
    }
  });

  // Retire the legacy caller-controlled click endpoint.
  app.get("/api/track/click", (_req, res) => res.status(410).send("This campaign link is no longer supported."));

  const unsubscribeMarketing = async (req: any, res: Response) => {
    const payload = verifyMarketingToken(req.query.token, "unsubscribe");
    if (!payload) return res.status(400).send("This unsubscribe link is invalid or has expired.");
    if (req.method === "GET") {
      const token = String(req.query.token).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
      return res.status(200).type("html").send(`<!doctype html><html><body style='font-family:system-ui;max-width:560px;margin:64px auto;padding:20px'><h1>Stop marketing emails?</h1><p>You will still receive account, billing and requested service messages.</p><form method='post' action='/api/marketing/unsubscribe?token=${token}'><button style='background:#e64a19;color:white;border:0;border-radius:8px;padding:12px 18px;font-weight:700' type='submit'>Unsubscribe</button></form></body></html>`);
    }
    await storage.updateUser(payload.userId, { marketingOptOut: true, marketingConsentStatus: "unsubscribed", marketingUnsubscribedAt: new Date() });
    await dripCampaignService.exitCampaignForUser(payload.userId, "unsubscribed");
    return res.status(200).type("html").send("<!doctype html><html><body style='font-family:system-ui;max-width:560px;margin:64px auto;padding:20px'><h1>You are unsubscribed</h1><p>AITracker will no longer send you marketing emails. Your account and service emails are unchanged.</p><p><a href='https://aitracker.run/settings'>Manage account settings</a></p></body></html>");
  };
  app.get("/api/marketing/unsubscribe", unsubscribeMarketing);
  app.post("/api/marketing/unsubscribe", unsubscribeMarketing);

  // The signup series uses direct deliveries; report their funnel separately from legacy click totals.
  app.get("/api/admin/campaigns/signup-funnel", authenticateAdmin, async (_req, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const result = await db.execute(sql.raw(signupEmailFunnelQuery));
      const byStep = new Map((result.rows as any[]).map(row => [row.step, row]));
      return res.json({ rows: (["DAY1", "DAY7", "DAY14"] as const).map(step => {
        const row = byStep.get(step);
        return { step, sent: Number(row?.sent ?? 0), trackable: Number(row?.trackable ?? 0),
          clicked: Number(row?.clicked ?? 0), results: Number(row?.results ?? 0), trials: Number(row?.trials ?? 0) };
      }) });
    } catch (error) {
      console.error("Signup email funnel report failed", error);
      return res.status(500).json({ message: "Signup reminder performance is unavailable" });
    }
  });

  // Admin: Get campaign analytics
  app.get("/api/admin/campaigns/analytics", authenticateAdmin, async (req: any, res) => {
    try {
      const [delivery, clicks, trials] = await Promise.all([db.execute(sql`
        SELECT campaign, experiment_variant,
          CAST(COUNT(*) FILTER (WHERE status = 'sent') AS INTEGER) AS sent,
          CAST(COUNT(*) FILTER (WHERE delivered_at IS NOT NULL) AS INTEGER) AS delivered,
          CAST(COUNT(*) FILTER (WHERE bounced_at IS NOT NULL) AS INTEGER) AS bounced,
          CAST(COUNT(*) FILTER (WHERE complained_at IS NOT NULL) AS INTEGER) AS complained
        FROM email_jobs
        WHERE job_type = 'drip' AND campaign_version IN (2,3)
          AND campaign IN ('signup_no_strava', 'preview_ready_unseen', 'preview_engaged_no_trial', 'checkout_abandoned', 'trial_needs_activation', 'trial_engaged', 'trial_ending', 'trial_expired_winback', 'inactive_free','signup_unpaid')
        GROUP BY campaign, experiment_variant
      `), db.execute(sql`
        SELECT campaign, CAST(COUNT(DISTINCT job_id) AS INTEGER) AS clicked
        FROM email_clicks WHERE job_id IS NOT NULL GROUP BY campaign
      `), db.execute(sql`
        SELECT properties->>'lifecycleCampaign' AS campaign, CAST(COUNT(*) AS INTEGER) AS trials
        FROM funnel_events
        WHERE event = 'trial_started' AND properties->>'lifecycleCampaign' IS NOT NULL
        GROUP BY properties->>'lifecycleCampaign'
      `)]);
      const clickMap = new Map((clicks.rows as any[]).map((row) => [row.campaign, Number(row.clicked)]));
      const trialMap = new Map((trials.rows as any[]).map((row) => [row.campaign, Number(row.trials)]));
      const rows = (delivery.rows as any[]).map((row) => ({ campaign: row.campaign, variant: row.experiment_variant, sent: Number(row.sent), delivered: Number(row.delivered), clicked: clickMap.get(row.campaign) || 0, trials: trialMap.get(row.campaign) || 0, bounced: Number(row.bounced), complained: Number(row.complained) }));
      res.json({ rows });
    } catch (error: any) {
      console.error("Campaign analytics error:", error);
      res.status(500).json({ message: error.message || "Failed to get analytics" });
    }
  });

  // Admin: Get drip campaign worker status
  app.get("/api/admin/campaigns/worker-status", authenticateAdmin, async (req: any, res) => {
    try {
      const status = dripCampaignWorker.getStatus();
      const rolloutPercent = Number(await storage.getSystemSetting("drip_campaigns_rollout_percent") || "5");
      const holdoutPercent = Number(await storage.getSystemSetting("drip_campaigns_holdout_percent") || "10");
      const operationalState = !status.readiness.ready ? "blocked" : !status.campaignsEnabled ? "disabled" : status.dryRun ? "dry_run" : rolloutPercent < 100 ? "canary" : "live";
      const nextAction = operationalState === "blocked" ? "Add the missing delivery configuration" : operationalState === "disabled" ? (status.dryRun ? "Reconcile eligible runners, send a test, then enable the worker" : "Review live safety settings before enabling the worker") : operationalState === "dry_run" ? "Review scheduled jobs, send a test, then start a small canary" : operationalState === "canary" ? "Monitor delivery, complaints and trial starts before increasing rollout" : "Monitor delivery health and conversion";
      res.json({
        ...status,
        rolloutPercent,
        holdoutPercent,
        operationalState,
        nextAction,
        signupReminderSchedule: signupRemindersEnabled() ? { campaign: "signup_unpaid", version: 3, daysAfterSignup: [1,7,14], consentRequired: false, includeUnknownConsent: true, respectExplicitOptOut: true, missedStepReplay: false, daytimeWindow: { startHour: 9, endHour: 18, defaultUtcFallback: "America/New_York" }, preservedFinalReminders: true } : null,
      });
    } catch (error: any) {
      console.error("Worker status error:", error);
      res.status(500).json({ message: error.message || "Failed to get worker status" });
    }
  });

  // Admin: Trigger manual drip campaign worker run
  app.post("/api/admin/campaigns/process", authenticateAdmin, async (req: any, res) => {
    try {
      await dripCampaignWorker.runNow();
      res.json({ success: true, message: "Worker run triggered" });
    } catch (error: any) {
      console.error("Worker trigger error:", error);
      res.status(500).json({ message: error.message || "Failed to trigger worker" });
    }
  });

  // Admin: Toggle drip campaigns ON/OFF
  app.post("/api/admin/campaigns/toggle", authenticateAdmin, async (req: any, res) => {
    try {
      const { enabled, confirmation } = req.body;
      
      if (typeof enabled !== 'boolean') {
        return res.status(400).json({ message: "enabled must be a boolean" });
      }

      const currentStatus = dripCampaignWorker.getStatus();
      if (enabled && !currentStatus.dryRun && confirmation !== "ENABLE LIVE") {
        return res.status(400).json({ message: "Type ENABLE LIVE to start live lifecycle delivery" });
      }
      
      await dripCampaignWorker.setCampaignsEnabled(enabled);
      
      res.json({ 
        success: true, 
        campaignsEnabled: dripCampaignWorker.isCampaignsEnabled(),
        message: `Drip campaigns ${enabled ? 'ENABLED' : 'DISABLED'}`
      });
    } catch (error: any) {
      console.error("Campaign toggle error:", error);
      res.status(500).json({ message: error.message || "Failed to toggle campaigns" });
    }
  });

  app.post("/api/admin/campaigns/safety-config", authenticateAdmin, async (req: any, res) => {
    try {
      const input = z.object({ dryRun: z.boolean().optional(), hourlyLimit: z.number().int().min(1).max(500).optional(), rolloutPercent: z.number().int().min(0).max(100).optional(), holdoutPercent: z.number().int().min(0).max(50).optional(), confirmation: z.string().optional() }).parse(req.body);
      const currentStatus = dripCampaignWorker.getStatus();
      if (input.dryRun === false && currentStatus.dryRun && input.confirmation !== "GO LIVE") {
        return res.status(400).json({ message: "Type GO LIVE to disable dry-run delivery" });
      }
      await dripCampaignWorker.setSafetyConfig({ dryRun: input.dryRun, hourlyLimit: input.hourlyLimit });
      if (input.rolloutPercent !== undefined) await storage.setSystemSetting("drip_campaigns_rollout_percent", String(input.rolloutPercent));
      if (input.holdoutPercent !== undefined) await storage.setSystemSetting("drip_campaigns_holdout_percent", String(input.holdoutPercent));
      res.json({ success: true, ...dripCampaignWorker.getStatus(), rolloutPercent: input.rolloutPercent, holdoutPercent: input.holdoutPercent });
    } catch (error: any) { res.status(400).json({ message: error.message || "Invalid campaign safety settings" }); }
  });

  app.post("/api/admin/campaigns/test", authenticateAdmin, async (req: any, res) => {
    try {
      const input = z.object({ segment: z.string(), step: z.string().optional() }).parse(req.body);
      const signupTest = signupRemindersEnabled() && input.segment === 'signup_unpaid' && (!input.step || ['DAY1','DAY7','DAY14'].includes(input.step));
      if (!signupTest && (input.segment !== 'checkout_abandoned' || (input.step && input.step !== 'CA1'))) {
        return res.status(400).json({ message: 'Choose an enabled signup reminder or the unfinished-Checkout notice' });
      }
      if (!(input.segment in LIFECYCLE_CAMPAIGNS)) return res.status(400).json({ message: "Unknown lifecycle segment" });
      const steps = LIFECYCLE_CAMPAIGNS[input.segment as keyof typeof LIFECYCLE_CAMPAIGNS];
      const selected = input.step ? steps.find((candidate) => candidate.step === input.step) : steps[0];
      if (!selected) return res.status(400).json({ message: "Unknown lifecycle campaign step" });
      const admin = await storage.getUser(req.user.id);
      if (!admin?.email) return res.status(400).json({ message: "The admin account needs an email address" });
      const baseUrl = (process.env.PUBLIC_APP_URL || "https://aitracker.run").replace(/\/$/, "");
      const delivery = await emailService.sendDripEmail({
        to: admin.email,
        subject: `[TEST] ${selected.subject}`,
        previewText: selected.previewText,
        bodyText: selected.body,
        ctaText: selected.ctaText,
        ctaUrl: `${baseUrl}${selected.ctaPath}`,
        unsubscribeUrl: `${baseUrl}/settings`,
        userName: admin.firstName || admin.username || "Runner",
        step: `TEST:${selected.step}`,
        campaign: input.segment,
        listUnsubscribe: false,
      });
      if (!delivery.success) return res.status(502).json({ message: delivery.error || "Email provider rejected the test" });
      res.json({ success: true, recipient: admin.email, segment: input.segment, step: selected.step });
    } catch (error: any) {
      res.status(400).json({ message: error.message || "Failed to send lifecycle test" });
    }
  });

  // Admin: Get segment stats for campaigns (reads from user_campaigns table)
  app.get("/api/admin/campaigns/segment-stats", authenticateAdmin, async (req: any, res) => {
    try {
      const [result, userCounts, audienceResult] = await Promise.all([
        dripCampaignService.getSegmentStats(),
        storage.getUserCountsBySubscription(),
        db.execute(sql`SELECT CAST(COUNT(*) AS INTEGER) AS count FROM users WHERE email IS NOT NULL AND marketing_consent_status = 'consented' AND marketing_opt_out = false`),
      ]);
      res.json({
        segments: result.bySegment,
        eligible: result.eligible,
        suppressed: result.suppressed,
        suppressionReasons: result.suppressionReasons,
        paid: userCounts.paid,
        total: userCounts.total,
        marketingAudience: Number((audienceResult.rows[0] as any)?.count || 0),
      });
    } catch (error: any) {
      console.error("Segment stats error:", error);
      res.status(500).json({ message: error.message || "Failed to get segment stats" });
    }
  });

  // Admin: Get pending email jobs
  app.get("/api/admin/campaigns/pending-jobs", authenticateAdmin, async (req: any, res) => {
    try {
      const limit = parseInt(req.query?.limit as string) || 50;
      const jobs = await storage.getPendingEmailJobs(limit);
      res.json({ jobs, count: jobs.length });
    } catch (error: any) {
      console.error("Pending jobs error:", error);
      res.status(500).json({ message: error.message || "Failed to get pending jobs" });
    }
  });

  // Admin: Enroll missing users into drip campaigns
  app.post("/api/admin/campaigns/enroll-missing", authenticateAdmin, async (req: any, res) => {
    try {
      const result = await dripCampaignService.enrollMissingUsers();
      res.json({ 
        success: true, 
        enrolled: result.enrolled, 
        skipped: result.skipped,
        message: `Enrolled ${result.enrolled} users, skipped ${result.skipped} already enrolled`
      });
    } catch (error: any) {
      console.error("Enroll missing users error:", error);
      res.status(500).json({ message: error.message || "Failed to enroll users" });
    }
  });

  // Admin: Get welcome email campaign stats
  app.get("/api/admin/welcome-campaign/stats", authenticateAdmin, async (req: any, res) => {
    try {
      const stats = await storage.getWelcomeCampaignStats();
      res.json(stats);
    } catch (error: any) {
      console.error("Welcome campaign stats error:", error);
      res.status(500).json({ message: error.message || "Failed to get stats" });
    }
  });

  // Admin: Send test welcome email to current admin
  app.post("/api/admin/welcome-campaign/test", authenticateAdmin, async (req: any, res) => {
    try {
      const adminUser = await storage.getUser(req.user.id);
      if (!adminUser?.email) {
        return res.status(400).json({ message: "The admin account needs an email address" });
      }
      const unsubscribeUrl = `${process.env.PUBLIC_APP_URL || "https://aitracker.run"}/settings`;
      const success = await emailService.sendFoundersWelcomeEmail(adminUser.email, unsubscribeUrl, false);
      res.json({ 
        success, 
        message: success ? `Test email sent to ${adminUser.email}` : "Failed to send email" 
      });
    } catch (error: any) {
      console.error("Test welcome email error:", error);
      res.status(500).json({ message: error.message || "Failed to send test email" });
    }
  });

  // Admin: Send welcome emails to all users (rate-limited batch)
  app.post("/api/admin/welcome-campaign/send-all", authenticateAdmin, async (req: any, res) => {
    try {
      if (req.body?.confirmation !== "SEND WELCOME") {
        return res.status(400).json({ message: "Type SEND WELCOME to confirm this bulk delivery" });
      }
      // Get all users who haven't received the welcome email yet
      const users = await storage.getUsersWithoutWelcomeEmail();
      
      if (users.length === 0) {
        return res.json({ 
          success: true, 
          sent: 0, 
          failed: 0, 
          total: 0,
          message: "No users need the welcome email" 
        });
      }
      
      let sent = 0;
      let failed = 0;
      const batchSize = 5;
      const delayMs = 1500; // 1.5 seconds between batches
      
      for (let i = 0; i < users.length; i += batchSize) {
        const batch = users.slice(i, i + batchSize);
        
        // Process batch in parallel
        const results = await Promise.all(
          batch.map(async (user: { id: number; email: string | null }) => {
            if (!user.email) return false; // Skip Strava-only users with no email
            try {
              const unsubscribeToken = createMarketingToken({ kind: "unsubscribe", userId: user.id }, 2 * 365 * 24 * 60 * 60);
              const unsubscribeUrl = `${process.env.PUBLIC_APP_URL || "https://aitracker.run"}/api/marketing/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
              const success = await emailService.sendFoundersWelcomeEmail(user.email, unsubscribeUrl);
              if (success) {
                await storage.updateUser(user.id, { welcomeEmailSentAt: new Date() });
                return true;
              }
              return false;
            } catch (err) {
              console.error(`Failed to send welcome email to ${user.email}:`, err);
              return false;
            }
          })
        );
        
        sent += results.filter((r: boolean) => r).length;
        failed += results.filter((r: boolean) => !r).length;
        
        // Delay between batches (except for last batch)
        if (i + batchSize < users.length) {
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      }
      
      res.json({ 
        success: true, 
        sent, 
        failed, 
        total: users.length,
        message: `Sent ${sent} welcome emails, ${failed} failed` 
      });
    } catch (error: any) {
      console.error("Bulk welcome email error:", error);
      res.status(500).json({ message: error.message || "Failed to send emails" });
    }
  });

  // Admin: Send product update email (test or all)
  app.post("/api/admin/send-product-update", authenticateAdmin, async (req: any, res) => {
    try {
      const isTest = req.query.test === "true";
      const adminUser = req.user;

      const { subject, html: htmlBody, text: textBody } = emailService.productUpdateNewsletter();

      if (isTest) {
        if (!adminUser?.email) return res.status(400).json({ message: "The admin account needs an email address" });
        const success = await emailService.sendEmail({
          to: adminUser.email,
          subject: `[TEST] ${subject}`,
          html: htmlBody,
          text: textBody,
        });
        return res.json({
          success,
          sent: success ? 1 : 0,
          failed: success ? 0 : 1,
          total: 1,
          message: success ? `Test email sent to ${adminUser.email}` : "Failed to send test email",
        });
      }

      if (req.body?.confirmation !== "SEND UPDATE") {
        return res.status(400).json({ message: "Type SEND UPDATE to confirm this bulk delivery" });
      }

      const allUsers = await storage.getAllUsers(10000);
      const recipients = allUsers.filter((u: any) => u.marketingConsentStatus === "consented" && !u.marketingOptOut && u.email);

      let sent = 0;
      let failed = 0;
      // Resend's default limit is 2 requests/second. Send 2 per batch with a
      // ~1.1s gap (~1.8 req/s) to stay safely under it; sendEmail also retries
      // with backoff on any 429 so transient spikes don't drop messages.
      const batchSize = 2;
      const delayMs = 1100;

      for (let i = 0; i < recipients.length; i += batchSize) {
        const batch = recipients.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map(async (user: any) => {
            try {
              const unsubscribeToken = createMarketingToken({ kind: "unsubscribe", userId: user.id }, 2 * 365 * 24 * 60 * 60);
              const unsubscribeUrl = `${process.env.PUBLIC_APP_URL || "https://aitracker.run"}/api/marketing/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
              const success = await emailService.sendEmail({
                to: user.email,
                subject,
                html: `${htmlBody}<p style="font-family:Arial,sans-serif;font-size:12px;color:#777;text-align:center"><a href="${unsubscribeUrl}" style="color:#666">Unsubscribe from product emails</a></p>`,
                text: `${textBody}\n\nUnsubscribe: ${unsubscribeUrl}`,
                headers: {
                  "List-Unsubscribe": `<${unsubscribeUrl}>`,
                  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                },
              });
              return success;
            } catch (err) {
              console.error(`Failed to send product update to ${user.email}:`, err);
              return false;
            }
          })
        );
        sent += results.filter(Boolean).length;
        failed += results.filter((r: boolean) => !r).length;
        if (i + batchSize < recipients.length) {
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      }

      console.log(`[ProductUpdate] Sent: ${sent}, Failed: ${failed}, Total: ${recipients.length}`);
      res.json({
        success: true,
        sent,
        failed,
        total: recipients.length,
        message: `Sent ${sent} product update emails, ${failed} failed`,
      });
    } catch (error: any) {
      console.error("Product update email error:", error);
      res.status(500).json({ message: error.message || "Failed to send product update emails" });
    }
  });

  // User: Opt out of marketing emails
  app.post("/api/users/:userId/marketing-optout", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.updateUser(userId, { marketingOptOut: true, marketingConsentStatus: "unsubscribed", marketingUnsubscribedAt: new Date() });
      await dripCampaignService.exitCampaignForUser(userId, "user_optout");
      
      res.json({ success: true, message: "Successfully unsubscribed from marketing emails" });
    } catch (error: any) {
      console.error("Marketing optout error:", error);
      res.status(500).json({ message: error.message || "Failed to opt out" });
    }
  });

  app.put("/api/marketing/preferences", authenticateJWT, async (req: any, res) => {
    try {
      const { subscribed } = z.object({ subscribed: z.boolean() }).parse(req.body);
      const userId = req.user.id;
      const current = await storage.getUser(userId);
      if (!current) return res.status(404).json({ message: "User not found" });
      if (subscribed && current.marketingConsentStatus === "suppressed") return res.status(409).json({ message: "Marketing email cannot be enabled until the delivery problem is resolved." });
      const updated = await storage.updateUser(userId, subscribed ? {
        marketingOptOut: false,
        marketingConsentStatus: "consented",
        marketingConsentedAt: new Date(),
        marketingUnsubscribedAt: null,
        marketingConsentSource: "settings",
      } : {
        marketingOptOut: true,
        marketingConsentStatus: "unsubscribed",
        marketingUnsubscribedAt: new Date(),
      });
      if (subscribed) await dripCampaignService.scheduleNextEmailForUser(userId);
      else await dripCampaignService.exitCampaignForUser(userId, "unsubscribed_in_settings");
      res.json({ success: true, user: updated ? toClientUser(updated) : undefined });
    } catch (error: any) { res.status(400).json({ message: error.message || "Failed to update marketing preferences" }); }
  });

  // Update user's last seen timestamp on dashboard load
  app.post("/api/users/:userId/heartbeat", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const result = await reactivateDormantAccount(userId);
      res.json({ success: true, reactivated: result.reactivated });
    } catch (error: any) {
      // Silent failure for heartbeat
      res.json({ success: false });
    }
  });

  // Record user activation event
  app.post("/api/users/:userId/activation", authenticateJWT, async (req: any, res) => {
    try {
      const userId = parseInt(req.params.userId);
      const { activationType } = req.body;
      
      if (req.user.id !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await dripCampaignService.recordActivation(userId, activationType || "dashboard_view");
      res.json({ success: true });
    } catch (error: any) {
      console.error("Activation recording error:", error);
      res.status(500).json({ message: error.message || "Failed to record activation" });
    }
  });

  // Start the drip campaign worker (async, loads settings from DB)
  if (ownsScheduledJobs()) {
  const startWorkers = async () => {
  if (isCloudflareRuntime()) jobQueue.start();
  dripCampaignWorker.start().catch(err => 
    console.error("[DripWorker] Failed to start:", err)
  );

  // Start the weekly summary worker (fires every Monday UTC)
  weeklySummaryWorker.start();

  // Pause free Strava processing after 30 days without an app visit.
  accountDormancyWorker.start();

  // Background delivery is opt-in so publishing cannot drain a dormant queue.
  if (process.env.ENABLE_PROACTIVE_COACH_WORKER === "true") {
    proactiveCoachWorker.start();
  } else {
    console.warn("[ProactiveCoach] Worker disabled; set ENABLE_PROACTIVE_COACH_WORKER=true to enable");
  }
  notificationDeliveryWorker.start();
  const {startApplePush}=await import('./services/applePush');
  startApplePush();
  };
  if (runtime?.schedulerDatabase) runAsD1SchedulerLeader(runtime.schedulerDatabase, startWorkers);
  else if (isCloudflareRuntime()) startRuntimeScheduler(startWorkers);
  else await startWorkers();
  }

  const httpServer = createServer(app);
  return httpServer;
}
