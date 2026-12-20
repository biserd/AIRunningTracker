// Stripe Webhook Handlers
// Processes Stripe webhook events via stripe-replit-sync

import { getUncachableStripeClient } from './stripeClient';
import { verifyStripeWebhook } from './stripeWebhookVerification';
import { checkoutContact, confirmedInvoice } from './services/stripeConversion';
import { storage } from './storage';
import { emailService } from './services/email';
import { recordFunnelEvent } from './services/funnelAnalytics';
import { buildFunnelDedupeKey, billingPeriodFromInterval, conversionEventForSubscriptionChange } from '@shared/funnelEvents';
import { deliverBillingWebhook } from './services/billingWebhookDelivery';
import { createBillingWebhookStore } from './runtimeServices';
import { emailGuestCheckoutClaim } from './services/guestCheckout';
import { recordSignupEmailTrial } from './services/signupEmailMetrics';

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'hello@bigappledigital.nyc';
const APP_SLUG = process.env.APP_SLUG || 'aitracker';
const ALLOWED_PRICE_IDS = (process.env.ALLOWED_PRICE_IDS || '').split(',').filter(Boolean);

// Optional env-var price ID overrides for the resolver. These let ops pin the
// live price IDs without having to retag products in Stripe. The resolver
// works without them as long as the Stripe product has metadata.plan='premium'.
const ENV_PRICE_TO_PLAN: Record<string, string> = {};
for (const [envName, plan] of [
  ['STRIPE_PRICE_PREMIUM_MONTHLY', 'premium'],
  ['STRIPE_PRICE_PREMIUM_ANNUAL', 'premium'],
] as const) {
  const v = process.env[envName];
  if (v) ENV_PRICE_TO_PLAN[v] = plan;
}

const ACTIVE_STATUSES = new Set(['active', 'trialing', 'past_due']);
const TERMINAL_STATUSES = new Set(['canceled', 'incomplete_expired', 'unpaid']);

// In-memory cache of Stripe product metadata so we don't hit the API on
// every webhook event. Products change so rarely this is safe.
const productMetaCache = new Map<string, Record<string, string> | null>();
async function getProductMetadata(productId: string): Promise<Record<string, string> | null> {
  if (!productId) return null;
  if (productMetaCache.has(productId)) return productMetaCache.get(productId) ?? null;
  try {
    const stripe = await getUncachableStripeClient();
    const product = await stripe.products.retrieve(productId);
    const meta = (product as any)?.metadata || null;
    productMetaCache.set(productId, meta);
    return meta;
  } catch (err) {
    console.warn(`[Webhook] Failed to fetch product ${productId}:`, (err as any)?.message);
    productMetaCache.set(productId, null);
    return null;
  }
}

export interface ResolvedPlan {
  plan: string;
  source: 'price-metadata' | 'product-metadata' | 'env-override' | 'status-fallback' | 'terminal-status' | 'unknown-status';
  priceId?: string;
  productId?: string;
}

/**
 * Resolve the subscription plan ('premium' or 'free') for a Stripe subscription
 * object. Critical: never returns 'free' for an active/trialing/past_due
 * subscription; the only way to land on 'free' is via a terminal status
 * (canceled / incomplete_expired / unpaid).
 *
 * Resolution order:
 *   1. subscription.items[0].price.metadata.plan
 *   2. Cached fetch of subscription.items[0].price.product → product.metadata.plan
 *   3. Env-var override (STRIPE_PRICE_PREMIUM_MONTHLY/ANNUAL)
 *   4. Status fallback: active/trialing/past_due ⇒ 'premium' (only paid tier left)
 *   5. Terminal status ⇒ 'free'
 */
export async function resolvePlan(subscription: any): Promise<ResolvedPlan> {
  const item = subscription?.items?.data?.[0];
  const price = item?.price;
  const priceId: string | undefined = price?.id;
  const productId: string | undefined = typeof price?.product === 'string'
    ? price.product
    : price?.product?.id;
  const status: string = subscription?.status || '';

  // 1. price.metadata.plan
  const priceMetaPlan = price?.metadata?.plan;
  if (priceMetaPlan === 'premium' || priceMetaPlan === 'free') {
    return { plan: priceMetaPlan, source: 'price-metadata', priceId, productId };
  }

  // 2. product.metadata.plan -- prefer inline expanded product when present,
  //    otherwise fall back to a cached Stripe API fetch.
  const inlineProductMeta =
    typeof price?.product === 'object' && price.product
      ? (price.product as any).metadata
      : null;
  if (inlineProductMeta?.plan === 'premium' || inlineProductMeta?.plan === 'free') {
    return { plan: inlineProductMeta.plan, source: 'product-metadata', priceId, productId };
  }
  if (productId) {
    const productMeta = await getProductMetadata(productId);
    const productPlan = productMeta?.plan;
    if (productPlan === 'premium' || productPlan === 'free') {
      return { plan: productPlan, source: 'product-metadata', priceId, productId };
    }
  }

  // 3. env-var override
  if (priceId && ENV_PRICE_TO_PLAN[priceId]) {
    return { plan: ENV_PRICE_TO_PLAN[priceId], source: 'env-override', priceId, productId };
  }

  // 4/5. status-based fallback
  if (TERMINAL_STATUSES.has(status)) {
    return { plan: 'free', source: 'terminal-status', priceId, productId };
  }
  if (ACTIVE_STATUSES.has(status)) {
    // Premium is the only paid tier; if a real customer is in a paying state,
    // they are Premium even if we couldn't tag the price.
    return { plan: 'premium', source: 'status-fallback', priceId, productId };
  }

  // Unknown status (incomplete, paused, etc.). Don't downgrade -- treat as free
  // only if there's no signal at all. The downgrade-safety rule in the
  // webhook handlers will still refuse to flip an existing 'premium' user
  // when this branch returns 'free'.
  return { plan: 'free', source: 'unknown-status', priceId, productId };
}

const webhookDelivery = createBillingWebhookStore();

export class WebhookHandlers {
  private static determineOwnerApp(event: any): string | null {
    const obj = event.data?.object;
    if (!obj) return null;

    if (obj.metadata?.app) return obj.metadata.app;

    if (event.type?.startsWith('invoice.')) {
      const lines = obj.lines?.data || [];
      for (const line of lines) {
        if (line.metadata?.app) return line.metadata.app;
      }
    }

    if (event.type?.startsWith('customer.subscription.')) {
      const items = obj.items?.data || [];
      for (const item of items) {
        if (item.metadata?.app) return item.metadata.app;
      }
    }

    return null;
  }

  private static extractPriceIds(event: any): string[] {
    const obj = event.data?.object;
    if (!obj) return [];
    const priceIds: string[] = [];

    if (event.type?.startsWith('invoice.')) {
      const lines = obj.lines?.data || [];
      for (const line of lines) {
        if (line.price?.id) priceIds.push(line.price.id);
        if (line.pricing?.price_details?.price) priceIds.push(line.pricing.price_details.price);
      }
    }

    if (event.type?.startsWith('customer.subscription.')) {
      const items = obj.items?.data || [];
      for (const item of items) {
        if (item.price?.id) priceIds.push(item.price.id);
      }
    }

    if (event.type?.startsWith('checkout.session.')) {
      const lineItems = obj.line_items?.data || [];
      for (const item of lineItems) {
        if (item.price?.id) priceIds.push(item.price.id);
      }
    }

    return priceIds;
  }

  private static extractCustomerId(event: any): string | null {
    const obj = event.data?.object;
    if (!obj) return null;
    const c = obj.customer;
    if (typeof c === 'string') return c;
    if (c && typeof c === 'object' && typeof c.id === 'string') return c.id;
    return null;
  }

  private static async shouldProcessEvent(event: any): Promise<boolean> {
    const ownerApp = this.determineOwnerApp(event);

    // Explicitly tagged for our app.
    if (ownerApp === APP_SLUG) {
      return true;
    }

    // Explicitly tagged for a different app sharing this Stripe account.
    if (ownerApp && ownerApp !== APP_SLUG) {
      console.log(`[Webhook] Ignored event ${event.id} (${event.type}) - belongs to app: ${ownerApp}`);
      return false;
    }

    // No explicit owner -- accept if we own the customer in our DB. This
    // catches Customer Portal updates, manual Stripe-Dashboard subs, and
    // any subscription that pre-dates the metadata.app tagging.
    const customerId = this.extractCustomerId(event);
    if (customerId) {
      try {
        const owned = await storage.getUserByStripeCustomerId(customerId);
        if (owned) {
          return true;
        }
      } catch (err) {
        console.warn(`[Webhook] customer ownership lookup failed for ${customerId}:`, (err as any)?.message);
      }
    }

    if (ALLOWED_PRICE_IDS.length > 0) {
      const priceIds = this.extractPriceIds(event);
      if (priceIds.length > 0) {
        const hasMatch = priceIds.some(id => ALLOWED_PRICE_IDS.includes(id));
        if (!hasMatch) {
          console.log(`[Webhook] Ignored event ${event.id} (${event.type}) - price IDs [${priceIds.join(', ')}] not in allowlist`);
          return false;
        }
        return true;
      }
    }

    const customerEvents = ['customer.created', 'customer.updated', 'customer.deleted'];
    if (customerEvents.includes(event.type)) {
      return true;
    }

    console.log(`[Webhook] Ignored event ${event.id} (${event.type}) - no metadata, no owned customer, no matching price IDs`);
    return false;
  }

  static async processWebhook(payload: Buffer, signature: string, uuid: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        'STRIPE WEBHOOK ERROR: Payload must be a Buffer. ' +
        'Received type: ' + typeof payload + '. ' +
        'This usually means express.json() parsed the body before reaching this handler. ' +
        'FIX: Ensure webhook route is registered BEFORE app.use(express.json()).'
      );
    }

    const event = await verifyStripeWebhook(payload, signature, uuid);

    await deliverBillingWebhook(webhookDelivery,event,()=>this.processVerifiedEvent(event));
  }

  private static async processVerifiedEvent(event: any): Promise<void> {
    if (!(await this.shouldProcessEvent(event))) {
      return;
    }
    
    console.log(`[Webhook] Processing event ${event.id}: ${event.type} (app: ${APP_SLUG})`);

    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type) &&
        event.data.object?.metadata?.guestCheckout === 'true') {
      await emailGuestCheckoutClaim(event.data.object.id, true);
      return;
    }
    
    // Stripe stores the billing address on the Customer already linked to
    // this account. A Checkout email is not proof of mailbox ownership.
    if (["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(event.type)) {
      const contact=checkoutContact(event.data.object, APP_SLUG);
      if (!contact) return;
      const user=await storage.getUserByStripeCustomerId(contact.customer);
      if (user?.id!==contact.owner) return;
      const result=await recordFunnelEvent({
        event:"billing_email_captured", userId:user.id,
        dedupeKey:buildFunnelDedupeKey("billing_email_captured",[contact.subscriptionId]),
        props:{subscriptionId:contact.subscriptionId,source:"stripe_webhook"},
      });
      if (!result.recorded && !result.deduped) throw new Error("CHECKOUT_CONTACT_EVENT_FAILED");
      return;
    }

    if (event.type==="invoice.paid" || event.type==="invoice.payment_succeeded") {
      const payment=confirmedInvoice(event.data.object, APP_SLUG);
      if (!payment) return;
      const user=await storage.getUserByStripeCustomerId(payment.customer);
      if (!user || (payment.owner && String(user.id)!==payment.owner)) return;
      // Both invoice events, replays, recovery and renewals count once per subscription.
      const result=await recordFunnelEvent({
        event:"subscription_payment_confirmed",userId:user.id,
        dedupeKey:buildFunnelDedupeKey("subscription_payment_confirmed",[payment.subscriptionId]),
        props:{subscriptionId:payment.subscriptionId,source:payment.source},
      });
      if (!result.recorded && !result.deduped) throw new Error("PAYMENT_EVENT_FAILED");
      return;
    }

    // Handle subscription events to update user records
    if (event.type === 'customer.subscription.created' || 
        event.type === 'customer.subscription.updated') {
      const subscription = event.data.object;
      const customerId = subscription.customer;
      const status = subscription.status;
      const priceId = subscription.items?.data?.[0]?.price?.id;
      
      console.log('Subscription event details:', { customerId, status, priceId });
      
      // Find user by stripe customer id and update their subscription
      const user = await storage.getUserByStripeCustomerId(customerId);
      if (user) {
        const resolved = await resolvePlan(subscription);
        const previousPlan = user.subscriptionPlan || 'free';

        // Safety rule: never silently downgrade an existing 'premium' user to
        // 'free' on .created/.updated. Only the .deleted handler (or an
        // explicit terminal status) may downgrade. This protects against
        // mid-cycle Stripe changes that briefly drop metadata or hit a non-
        // terminal status we don't recognize.
        let planToWrite = resolved.plan;
        if (
          previousPlan === 'premium' &&
          planToWrite === 'free' &&
          !TERMINAL_STATUSES.has(status)
        ) {
          console.warn(
            `[Webhook] Refusing to downgrade user ${user.id} premium→free on ${event.type} (status=${status}, source=${resolved.source}, priceId=${resolved.priceId})`
          );
          planToWrite = 'premium';
        }

        console.log('Updating user subscription:', {
          userId: user.id,
          status,
          plan: planToWrite,
          source: resolved.source,
          priceId: resolved.priceId,
        });

        // Persist the entitlement and subscription identity together in one statement.
        await storage.updateSubscriptionStatus(user.id, status, planToWrite, subscription.id);

        // Free → paid (trial or active) transition: flag the user for a one-time
        // historical Strava backfill. The dashboard endpoint will pick this up
        // on their next visit and auto-enqueue a full sync (the existing
        // strava-id dedupe in the LIST_ACTIVITIES job makes this safe).
        const becamePaid =
          (planToWrite === 'premium' || planToWrite === 'pro') &&
          (status === 'trialing' || status === 'active');
        if (becamePaid && previousPlan === 'free' && user.stravaConnected) {
          try {
            await storage.updateUser(user.id, { needsHistoricalBackfill: true });
            console.log(`[Webhook] Flagged user ${user.id} for historical Strava backfill (free→${planToWrite}/${status})`);
          } catch (flagErr) {
            console.error(`[Webhook] Failed to flag user ${user.id} for backfill:`, flagErr);
          }
        }

        // Ebook bundle fulfillment. The checkout copies the bounded resource
        // id into subscription metadata, so only the dedicated landing-page
        // offer triggers this personal delivery email. The attempted event is
        // persistent and idempotent across Stripe webhook replays.
        if (
          event.type === 'customer.subscription.created' &&
          (status === 'trialing' || status === 'active') &&
          subscription.metadata?.pendingResourceId === 'ai-coaching-ebook'
        ) {
          try {
            const delivery = await recordFunnelEvent({
              event: 'ebook_delivery_attempted',
              dedupeKey: buildFunnelDedupeKey('ebook_delivery_attempted', [subscription.id]),
              userId: user.id,
              props: {
                subscriptionId: subscription.id,
                source: subscription.metadata?.source || 'ebook_landing',
                capability: 'ebook_bundle',
              },
            });
            if (delivery.recorded) {
              const deliveryUser = await storage.getUser(user.id);
              if (deliveryUser?.email) {
                const sent = await emailService.sendEbookTrialWelcomeEmail(
                  deliveryUser.email,
                  deliveryUser.firstName,
                );
                console.log(`[Webhook] Ebook welcome email ${sent ? 'sent' : 'failed'} for user ${user.id}`);
              } else {
                console.warn(`[Webhook] Ebook delivery skipped: no email for user ${user.id}`);
              }
            }
          } catch (ebookError) {
            console.error(`[Webhook] Ebook fulfillment failed for user ${user.id}:`, ebookError);
          }
        }

        // Admin notification when the resolver had to fall back to a status
        // guess. This catches future Stripe price additions that aren't tagged.
        if (resolved.source === 'status-fallback') {
          await WebhookHandlers.sendAdminNotification(
            'Plan Resolution Fallback Used',
            user,
            planToWrite,
            null,
            {
              note: 'Resolver could not find plan metadata on price or product; defaulted from subscription status. Tag the Stripe product with metadata.plan=premium to silence this.',
              customerId,
              priceId: resolved.priceId,
              productId: resolved.productId,
              subscriptionId: subscription.id,
              status,
            }
          );
        }
        
        // --- Server-authoritative funnel events (idempotent on subscription id) ---
        // These are the source of truth for trial/paid conversion measurement;
        // client events are directional only.
        const interval = subscription.items?.data?.[0]?.price?.recurring?.interval;
        const funnelBase = {
          userId: user.id,
          props: {
            subscriptionId: subscription.id,
            priceId: resolved.priceId,
            billingPeriod: billingPeriodFromInterval(interval),
            plan: planToWrite,
            previousPlan,
            source: subscription.metadata?.source || 'stripe_webhook',
            checkoutRef: subscription.metadata?.checkoutRef || undefined,
            experimentVariant: subscription.metadata?.experimentVariant || undefined,
            lifecycleCampaign: subscription.metadata?.lifecycleCampaign || undefined,
            lifecycleStep: subscription.metadata?.lifecycleStep || undefined,
            lifecycleCampaignVersion: subscription.metadata?.lifecycleCampaignVersion || undefined,
            stripeEventId: event.id,
            occurredAt: new Date((event.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
          },
        };
        const prev = event.data?.previous_attributes || {};

        // trial_started / subscription_activated: classified
        // by the shared transition table (covers created→trialing/active and
        // updated→active from ANY non-active status, e.g. incomplete or
        // past_due recoveries). Idempotent on the subscription id.
        const conversionEvent = conversionEventForSubscriptionChange(
          event.type,
          status,
          prev.status ?? null,
        );
        if (conversionEvent) {
          if (conversionEvent === "trial_started" && resolved.plan === "premium") {
            await recordSignupEmailTrial(subscription.id, subscription.metadata, user.id);
          }
          await recordFunnelEvent({
            event: conversionEvent,
            dedupeKey: buildFunnelDedupeKey(conversionEvent, [subscription.id]),
            ...funnelBase,
          });
          try {
            const { dripCampaignService } = await import("./services/dripCampaign");
            if (conversionEvent === "trial_started") {
              await dripCampaignService.exitCampaignForUser(user.id, "trial_started");
              await dripCampaignService.scheduleNextEmailForUser(user.id);
            } else {
              await dripCampaignService.onUserSubscribed(user.id);
            }
          } catch (campaignError) {
            console.error("[Webhook] Lifecycle campaign transition failed:", campaignError);
          }
        }
        if (
          event.type === 'customer.subscription.updated' &&
          subscription.cancel_at_period_end === true &&
          prev.cancel_at_period_end === false
        ) {
          await recordFunnelEvent({
            event: 'cancellation_scheduled',
            dedupeKey: buildFunnelDedupeKey('cancellation_scheduled', [
              subscription.id,
              subscription.cancel_at ?? subscription.current_period_end ?? '',
            ]),
            ...funnelBase,
          });
        }

        // Send admin notification for new trial starts
        if (event.type === 'customer.subscription.created' && status === 'trialing') {
          await WebhookHandlers.sendAdminNotification(
            'New Trial Started',
            user,
            planToWrite,
            subscription.trial_end ? new Date(subscription.trial_end * 1000) : null
          );
        }
      } else {
        console.log('User not found for Stripe customer:', customerId);
      }
    }
    
    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object;
      const customerId = subscription.customer;
      
      const user = await storage.getUserByStripeCustomerId(customerId);
      if (user) {
        const previousPlan = user.subscriptionPlan || 'unknown';
        await storage.updateSubscriptionStatus(user.id, 'canceled', 'free');

        // Authoritative cancellation event, idempotent on subscription id.
        await recordFunnelEvent({
          event: 'subscription_canceled',
          dedupeKey: buildFunnelDedupeKey('subscription_canceled', [subscription.id]),
          userId: user.id,
          props: {
            subscriptionId: subscription.id,
            billingPeriod: billingPeriodFromInterval(
              subscription.items?.data?.[0]?.price?.recurring?.interval,
            ),
            previousPlan,
            source: 'stripe_webhook',
            stripeEventId: event.id,
            occurredAt: new Date((event.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
          },
        });
        
        // Send admin notification for cancellation
        await WebhookHandlers.sendAdminNotification(
          'Subscription Canceled',
          user,
          previousPlan,
          null
        );
      }
    }
  }

  private static async sendAdminNotification(
    eventType: string,
    user: { id: number; email?: string | null; firstName?: string | null },
    plan: string,
    trialEndsAt: Date | null,
    extraDetails?: Record<string, any>
  ): Promise<void> {
    try {
      const userEmail = user.email || `(no email, user ${user.id})`;
      const subject = `[RunAnalytics] ${eventType}: ${userEmail}`;
      const trialInfo = trialEndsAt 
        ? `<p><strong>Trial ends:</strong> ${trialEndsAt.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>`
        : '';
      const extraInfo = extraDetails
        ? Object.entries(extraDetails)
            .map(([k, v]) => `<p><strong>${k}:</strong> ${String(v)}</p>`)
            .join('')
        : '';
      
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: ${eventType.includes('Canceled') ? '#e74c3c' : eventType.includes('Fallback') ? '#f39c12' : '#27ae60'};">${eventType}</h2>
          <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>User:</strong> ${user.firstName || 'N/A'}</p>
            <p><strong>Email:</strong> ${user.email}</p>
            <p><strong>User ID:</strong> ${user.id}</p>
            <p><strong>Plan:</strong> ${plan.charAt(0).toUpperCase() + plan.slice(1)}</p>
            ${trialInfo}
            ${extraInfo}
            <p><strong>Time:</strong> ${new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })} ET</p>
          </div>
        </div>
      `;

      await emailService.sendEmail({
        to: ADMIN_EMAIL,
        subject,
        html,
        text: `${eventType}\n\nUser: ${user.email}\nPlan: ${plan}\n${trialEndsAt ? `Trial ends: ${trialEndsAt.toISOString()}` : ''}`
      });
      
      console.log(`[Webhook] Admin notification sent: ${eventType} for ${user.email}`);
    } catch (error) {
      console.error('[Webhook] Failed to send admin notification:', error);
    }
  }
}
