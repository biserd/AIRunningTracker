// Usage: node --import tsx scripts/verify-public-navigation.ts <build directory | stage | prod>
import assert from "node:assert/strict";
import express from "express";
import puppeteer from "puppeteer";
import React from "react";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {renderPublicDocument} from "../server/ssr/reactToolRenderer";
import {renderIosAppPage} from "../server/ssr/iosApp";
import {renderYearReviewLanding} from "../server/ssr/yearReviewLanding";
import {publicSiteNavigation} from "../shared/publicSiteNavigation";

Object.assign(globalThis,{React});
const target=process.argv[2];
assert.ok(target,"Specify web build folder or stage/prod");
const remote=target==="stage"||target==="prod";
const app=express();
if(!remote){
 const template=readFileSync(join(target,"index.html"),"utf8");
 app.use(express.static(target,{index:false,redirect:false}));
 app.use(async(req,res)=>{
   const doc=req.path.startsWith("/ios-app") ? renderIosAppPage(req.path.endsWith("/privacy"))
    :req.path==="/running-year-in-review"?renderYearReviewLanding():await renderPublicDocument(req.path,template);
   res.status(doc?200:404).type("html").send(doc??"Missing page");
 });
}
const server=remote?null:app.listen(0,"127.0.0.1");
try {
 const browser=await puppeteer.launch({headless:true,timeout:90000});
 try {
  const address=server?.address();
  const origin=target==="prod"?"https://aitracker.run":target==="stage"?"https://aitracker-api-staging.biser-d.workers.dev":
    "http://127.0.0.1:"+(address&&typeof address!=="string"?address.port:0);
  const page=await browser.newPage();
  page.setDefaultTimeout(30000);
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on("request",r=>{
    const u=new URL(r.url());
    if(r.method()!=="GET"||u.origin!==origin||u.pathname.startsWith("/api/")||["image","font","media"].includes(r.resourceType()))return void r.abort();
    return void r.continue();
  });
  const expected=publicSiteNavigation.flatMap(i=>i.children??[i]).map(i=>i.href);
  await page.setJavaScriptEnabled(false);
  for(const path of ["/","/ios-app","/ios-app/privacy","/running-year-in-review","/tools","/pricing","/sample-run-analysis","/compare","/blog"]){
    await page.setViewport({width:1440,height:900});
    const res=await page.goto(origin+path,{waitUntil:"load",timeout:55000});
    assert.equal(res?.status(),200,path);
    await page.waitForSelector(".ra-header");
    for(const width of [1440,390,320]){
      if(width!==1440)await page.setViewport({width,height:800});
      const small=width<1000;
      const nav=small?".ra-mobile nav":".ra-desktop";
      if(width===390)await page.click(".ra-mobile>summary");
      assert.deepEqual(await page.$$eval(nav+" a",els=>els.map(e=>e.getAttribute("href"))),expected,path);
      assert.ok(await page.evaluate(selector=>{
        const h=document.querySelector<HTMLElement>(".ra-header")!;
        return h.scrollWidth<=innerWidth+1 && h.offsetHeight<=84 && !!document.querySelector<HTMLElement>(selector)?.offsetHeight;
      },nav),path+" width "+width);
      if(width===320)await page.click(".ra-mobile>summary");
      if(width!==320){
        await page.click(nav+" details:first-of-type summary");
        const tool=await page.waitForSelector(nav+" a[href='/running-pace-calculator']",{visible:true});
        const box=await tool?.boundingBox();
        assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=width+1,path+" target");
        await page.click(nav+" details:first-of-type summary");
      }
    }
    console.log("OK",path,"1440, 390, 320: consistent navigation without JavaScript");
  }
 }finally{await browser.close()}
}finally{server?.close()}
