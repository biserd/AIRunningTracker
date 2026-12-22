import type { RequestHandler } from "express";
import type { SqlDatabase } from "../d1/activities";
import { campaigns, isAssistantTag, type SearchGroup } from "../../shared/searchTerms";
import { recipes } from "../../shared/seoTools";
import { database, enabled } from "./catalog";

const DAY=86400000;
const topic=(path:string)=>path==="/"?"running analytics":path.replace(/^\/tools\/shoes\/(?:compare\/|by-use\/)?/,"").replace(/^\/(blog|tools)\//,"").replace(/[-/]/g," ").trim();
export async function recordLanding(db:SqlDatabase,id:number,body:any){
  const {path,term,at,channel}=body??{};
  if(typeof path!=="string"||path.length>190||!/^\/[a-z0-9/-]*$/.test(path)||
    !Number.isSafeInteger(at)||Math.abs(Date.now()-at)>DAY||
    (channel!=="organic"&&channel!=="tagged")||
    (channel==="tagged"&&(typeof term!=="string"||(!isAssistantTag(term)&&campaigns[term]!==path))))return false;
  // The nightly crawl is the allow-list. Newly published URLs are also valid on launch day.
  const registered=recipes.some(r=>r.path===path);
  const keyword=channel==="tagged"?term:topic(path);
  await db.prepare(`INSERT OR IGNORE INTO seo_acquisitions(user_id,path,keyword,channel,joined_at)
    SELECT id,?,?,?,created_at FROM users WHERE id=? AND coalesce(is_admin,0)=0
    AND datetime(created_at) BETWEEN datetime('now','-24 hours') AND datetime('now')
    AND datetime(created_at)>=datetime(?,'unixepoch','-2 minutes')
    AND (?=1 OR EXISTS (SELECT 1 FROM json_each((SELECT urls FROM seo_crawls ORDER BY day DESC LIMIT 1)) WHERE value=?)
      OR EXISTS(SELECT 1 FROM shoe_comparisons WHERE '/tools/shoes/compare/'||slug=?))`)
    .bind(path,keyword,channel,id,Math.floor(at/1000),Number(registered),path,path).run();
  return true;
}
export const saveLanding:RequestHandler=async(req:any,res)=>{
  if(!enabled()||req.get("Sec-GPC")==="1"||req.get("DNT")==="1")return res.sendStatus(204);
  try{
    const ok=await recordLanding(await database(),req.user.id,req.body);
    res.sendStatus(ok?204:400);
  }catch{res.sendStatus(503)}
};
export async function searchGroups(db:SqlDatabase){
  return (await db.prepare(`SELECT path,keyword,channel,count(*) AS signups,count(paid_at) AS paid,
    sum(datetime(joined_at)<=datetime('now','-30 days')) AS mature,
    sum(paid_at IS NOT NULL AND datetime(joined_at)<=datetime('now','-30 days')) AS maturePaid
    FROM seo_acquisitions WHERE datetime(joined_at)>=datetime('now','-90 days')
    GROUP BY path,keyword,channel ORDER BY paid DESC,signups DESC,path,keyword`).all<SearchGroup>()).results;
}
type Pending={id:number;customer:string;subscription:string;joined:string};
type Invoice={customer:unknown;subscription?:unknown;parent?:{subscription_details?:{subscription?:unknown}|null}|null;
  status:string|null;amount_paid:number;livemode:boolean;paid_out_of_band?:boolean;status_transitions?:{paid_at?:number|null}};
export function qualifyingDate(account:Pending,invoices:Invoice[]){
  const start=Math.floor(Date.parse(account.joined.replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)$/, "$1T$2Z"))/1000);
  const eligible=invoices.filter(i=>{
    const when=i.status_transitions?.paid_at;
    return i.livemode && i.customer===account.customer && (i.parent?.subscription_details?.subscription??i.subscription)===account.subscription &&
      i.status==="paid"&&!i.paid_out_of_band&&i.amount_paid>0&&when&&when>=start&&when<start+30*86400;
  }).map(i=>i.status_transitions!.paid_at!).sort((x,y)=>x-y);
  return eligible.length?new Date(eligible[0]*1000).toISOString():null;
}

async function readInvoices(row:Pending){
  const stripe=await (await import("../stripeClient")).getUncachableStripeClient();
  const page=await stripe.invoices.list({customer:row.customer,subscription:row.subscription,status:"paid",limit:20},
    {timeout:5000,maxNetworkRetries:0});
  return page.data;
}
export async function reconcile(db:SqlDatabase,read:(account:Pending)=>Promise<Invoice[]>=readInvoices){
  await db.prepare("DELETE FROM seo_acquisitions WHERE datetime(joined_at)<datetime('now','-90 days')").run();
  const rows=await db.prepare(`SELECT u.id,u.stripe_customer_id AS customer,u.stripe_subscription_id AS subscription,a.joined_at AS joined
    FROM seo_acquisitions a JOIN users u ON u.id=a.user_id WHERE a.paid_at IS NULL
    AND datetime(a.joined_at)>=datetime('now','-37 days')
    AND u.stripe_customer_id GLOB 'cus_?*' AND u.stripe_subscription_id GLOB 'sub_?*'
    AND (a.checked_at IS NULL OR datetime(a.checked_at)<datetime('now','-12 hours'))
    ORDER BY a.checked_at,a.joined_at LIMIT 12`).all<Pending>();
  let paid=0,errors=0;
  for(const row of rows.results){
    try{
      const when=qualifyingDate(row,await read(row));
      const changed=await db.prepare(`UPDATE seo_acquisitions SET paid_at=?,checked_at=? WHERE user_id=? AND paid_at IS NULL
        AND EXISTS(SELECT 1 FROM users WHERE id=? AND stripe_customer_id=? AND stripe_subscription_id=?)`)
        .bind(when,new Date().toISOString(),row.id,row.id,row.customer,row.subscription).run();
      if(when&&changed.meta.changes===1)paid++;
    }catch{errors++}
  }
  return {checked:rows.results.length,paid,errors,...(errors?{held:"invoice-check-incomplete"}:{})};
}

// Rank only settled 30-day cohorts. Sparse samples never override SEO quality gates.
export function priority(rows:SearchGroup[]){
  const scores=new Map<string,number>();
  for(const g of rows){
    if(isAssistantTag(g.keyword)||g.mature<10||g.maturePaid<3)continue;
    const key=g.path;
    scores.set(key,Math.max(scores.get(key)||0,g.maturePaid/(g.mature+10)));
  }
  return scores;
}
