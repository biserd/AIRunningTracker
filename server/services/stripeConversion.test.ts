import test from "node:test";
import assert from "node:assert/strict";
import {confirmedInvoice,checkoutContact} from "./stripeConversion";
import {buildFunnelDedupeKey,isClientFunnelEvent} from "../../shared/funnelEvents";

test("only collected recurring payments count, once across invoices and webhook versions",()=>{
  const invoice={status:"paid",customer:"cus_test",subscription:"sub_test",amount_paid:399,billing_reason:"subscription_cycle"};
  const modern={...invoice,subscription:undefined,parent:{subscription_details:{subscription:"sub_test",metadata:{app:"aitracker",userId:"7"}}}};
  const paid=confirmedInvoice(modern,"aitracker");
  assert.equal(paid?.owner,"7");
  const keys=new Set([invoice,modern,invoice].map(i=>buildFunnelDedupeKey("subscription_payment_confirmed",[confirmedInvoice(i,"aitracker")?.subscriptionId])));
  assert.deepEqual([...keys],["subscription_payment_confirmed:sub_test"]);
  for(const change of [{amount_paid:0},{status:"open"},{amount_paid:-1},{paid_out_of_band:true},{subscription:null},{customer:null},{billing_reason:"manual"}]){
    assert.equal(confirmedInvoice({...invoice,...change},"aitracker"),null);
  }
  assert.equal(confirmedInvoice(modern,"another-app"),null);
  assert.equal(isClientFunnelEvent("subscription_payment_confirmed"),false);
});
test("completed subscription captures billing presence without copying a login or marketing email",()=>{
  const session={customer:"cus_test",subscription:"sub_test",metadata:{userId:"7",app:"aitracker"},mode:"subscription",status:"complete",payment_status:"no_payment_required",customer_details:{email:"runner@example.test"}};
  assert.deepEqual(checkoutContact(session,"aitracker"),{customer:"cus_test",subscriptionId:"sub_test",owner:7});
  for (const change of [{status:"open"},{payment_status:"unpaid"},{customer_details:null},{subscription:null},{metadata:{}},{mode:"payment"}]) {
    assert.equal(checkoutContact({...session,...change},"aitracker"),null);
  }
  assert.equal(checkoutContact(session,"other"),null);
  assert.equal(isClientFunnelEvent("billing_email_captured"),false);
});
