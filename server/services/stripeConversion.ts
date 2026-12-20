// These inputs come only from signature-verified webhooks. Never copy a
// billing address to the login identity or put it in analytics.
function id(value:unknown):string | undefined {
  const raw=typeof value==="object" && value ? (value as {id?:unknown}).id : value;
  return typeof raw==="string" && raw ? raw : undefined;
}

export function confirmedInvoice(invoice:any, app:string) {
  const details=invoice.parent?.subscription_details ?? invoice.subscription_details;
  const subscriptionId=id(details?.subscription ?? invoice.subscription);
  const customer=id(invoice.customer);
  const metadata=details?.metadata ?? {};
  if (!customer || !subscriptionId || (metadata.app && metadata.app!==app) ||
      invoice.status!=="paid" || !Number.isSafeInteger(invoice.amount_paid) ||
      invoice.amount_paid<=0 || invoice.paid_out_of_band ||
      !["subscription_create","subscription_cycle"].includes(invoice.billing_reason)) return null;
  return {customer, subscriptionId, owner:metadata.userId, source:metadata.source || "stripe_webhook"};
}

export function checkoutContact(session:any, app:string) {
  if (session.metadata?.app!==app || session.mode!=="subscription" ||
      session.status!=="complete" || !["paid","no_payment_required"].includes(session.payment_status)) return null;
  const customer=id(session.customer), subscriptionId=id(session.subscription);
  const email=session.customer_details?.email ?? session.customer_email;
  const owner=Number(session.metadata.userId);
  if (!customer || !subscriptionId || !Number.isSafeInteger(owner) || owner<=0 ||
      typeof email!=="string" || !email.trim()) return null;
  return {customer,subscriptionId,owner};
}
