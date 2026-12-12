import React from "react";
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPublicDocument } from "./reactToolRenderer";
import { publicAcquisitionPaths,positiveTotal,validQuote } from "../../shared/acquisition";
import { sanitizeReturnTo } from "../../shared/upgradeIntent";
import { recapSeason } from "../../shared/yearInReviewAnnouncement";
import {getAllBlogPosts} from "./blogContent";
import {renderYearReviewLanding} from "./yearReviewLanding";
import {readFileSync} from "node:fs";

Object.assign(globalThis,{React});
test("safe task return and no tracking payloads",()=>{
  for(const path of ["/dashboard","/tools/heatmap","/tools/cadence-analyzer","/running-pace-calculator","/tools/race-split-calculator","/sample-run-analysis","/training-recap"])assert.equal(sanitizeReturnTo(path),path);
  for(const path of ["https://outside.test","//outside.test","/%2fexternal","/dashboard/../admin","/gone","/running-pace-calculator?seconds=123"])assert.ok(!sanitizeReturnTo(path));
});
test("valid prices, proof and Eastern campaign boundary",()=>{
  for(const n of [0,null,-2,NaN,Infinity,1.4,"100"])assert.equal(positiveTotal(n),false);
  assert.ok(positiveTotal(132));
  const q={unitAmount:799,currency:"usd",trialEligible:true,trialDays:7};
  assert.ok(!validQuote(q));assert.ok(validQuote({...q,trialEligible:false}));
  assert.ok(validQuote({...q,estimatedFirstChargeAt:"2027-01-01"}));
  assert.ok(!recapSeason(Date.parse("2026-11-15T04:59:59Z")));
  assert.ok(recapSeason(Date.parse("2026-11-15T05:00Z")));
  assert.ok(!recapSeason(Date.parse("2027-02-01T05:00Z")));
});
test("public routes in sitemap builder",()=>{
 const code=readFileSync("server/routes.ts","utf8");
 assert.match(code,/publicAcquisitionPaths\.map/);
 const blogs=getAllBlogPosts().map(p=>"/blog/"+p.slug);
 for (const path of publicAcquisitionPaths) assert.ok(!blogs.includes(path),path);
 assert.equal(new Set(publicAcquisitionPaths).size,publicAcquisitionPaths.length);
 for(const path of publicAcquisitionPaths) assert.doesNotMatch(path,/\?|#|draft|dashboard|admin/);
});
test("year transition offers free planning before upgrading",()=>{
 const doc=renderYearReviewLanding();
 for(const path of ["/running-pace-calculator","/training-recap"])assert.ok(doc.includes(path));
});
const inbound=new Set<string>();
const titles=new Set<string>(),descriptions=new Set<string>();
for(const path of ["/","/blog","/blog/best-strava-analytics-tools-2026","/blog/how-to-improve-running-pace","/tools","/pricing","/faq","/features","/integrations","/strava","/garmin","/chrome-extension","/proactive-running-coach","/ai-agent-coach","/tools/race-predictor","/tools/training-pace-calculator","/tools/race-split-calculator",...publicAcquisitionPaths]){
 test("crawler and direct document: "+path,async()=>{
   const doc=await renderPublicDocument(path,process.env.ACQUISITION_TEMPLATE?readFileSync(process.env.ACQUISITION_TEMPLATE,'utf8'):'<html><head><title>shell</title></head><body><div id="root"></div></body></html>');
   assert.ok(doc);
   for(const pattern of [/<h1\b/g,/<title\b/g,/rel="canonical"/g,/name="description"/g,/property="og:image"/g,/property="og:url"/g])assert.equal(doc.match(pattern)?.length,1,String(pattern));
   const canonical=doc.match(/<link[^>]*rel="canonical"[^>]*>/)?.[0]||"";
   assert.ok(canonical.includes('href="https://aitracker.run'+path+'"'),canonical);
   const title=doc.match(/<title[^>]*>([^<]+)/)?.[1];
   const description=doc.match(/<meta[^>]*name="description"[^>]*content="([^"]+)/)?.[1];
   assert.ok(title&&!titles.has(title),title);titles.add(title);
   assert.ok(description&&!descriptions.has(description),description);descriptions.add(description);
   for(const [,href] of doc.matchAll(/<a\b[^>]*href="(\/[^"#?]*)/g)){
     if(href!==path)inbound.add(href);
   }
   if(path==="/tools"){
     assert.ok(doc.includes("Account + synced Strava runs"));
     assert.ok(doc.includes("https://aitracker.run/running-pace-calculator"));
   }
   if(path==="/pricing")for(const label of ["No account","Free account","Premium or eligible trial","Who should stay free?","When is Premium useful?"])assert.ok(doc.includes(label),label);
   if(path==="/training-recap")assert.ok(doc.includes("Sample data")&&!doc.includes("Private preview"));
   if(path==="/") assert.ok(!doc.includes("activities recorded on RunAnalytics"));
   if(path==="/running-pace-calculator")assert.ok(doc.includes("4:00:00")&&doc.includes("9:09"));
 });
}

test("all acquisition pages have inbound links in initial HTML",()=>{
 assert.deepEqual(publicAcquisitionPaths.filter(path=>!inbound.has(path)),[]);
});
