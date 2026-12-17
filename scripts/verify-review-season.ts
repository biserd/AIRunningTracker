// Exercise the interactive year with the local-only sample server. No production API calls.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import puppeteer from "puppeteer";

const origin="http://127.0.0.1:"+Number(process.argv[2]??4192);
const out=process.argv[3]??"dist/review-screen-checks";
await mkdir(out,{recursive:true});
const browser=await puppeteer.launch({headless:true,executablePath:process.env.YEAR_REVIEW_CHROME});
try {
 for(const width of [390,1366,320,768]) {
  const page=await browser.newPage();
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(String(e)));
  await page.setViewport({width,height:868,hasTouch:width<800});
  await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
  await page.setRequestInterception(true);
  let empty=false;
  page.on("request",req=>{
    const u=new URL(req.url());
    if(u.protocol==="blob:"||u.protocol==="data:")return void req.continue();
    if(u.origin!==origin||req.method()!=="GET")return void req.abort();
    if(empty&&u.pathname==="/api/runs/year-in-review")return void req.respond({contentType:"application/json",body:'{"runCount":0}'});
    return void req.continue();
  });
  const text=async(selector:string)=>page.$eval(selector,e=>e.textContent?.trim());
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Overflow at "+width);
  const shot=async(name:string)=>page.screenshot({path:join(out,name+"-"+width+".png"),fullPage:true});
  await page.goto(origin+"/year-in-review",{waitUntil:"domcontentloaded"});
  await page.waitForSelector(".yrf-share-main:not(:disabled)",{timeout:30000});
  await page.evaluate(()=>document.fonts.ready);
  await fit();
  assert.ok(await page.$eval(".yr-score",e=>e.getBoundingClientRect().bottom<innerHeight));
  assert.ok(await page.$eval(".yrf-heatmap",e=>e.getBoundingClientRect().width<=e.parentElement!.getBoundingClientRect().width));
  await shot("overview");
  const first=await text(".yr-score");
  const length=Number((await text(".yr-playback span"))?.split("/")[1]);
  assert.ok(length>=5);
  const next=".yr-playback button:last-child";
  if(width===390){
    await page.click(".yr-play");
    await page.waitForFunction(s=>document.querySelector(".yr-score")?.textContent?.trim()!==s,{timeout:11000},first);
    await page.click(".yr-play");
    await page.click('[aria-label="Previous highlight"]');
    assert.equal(await text(".yr-score"),first);
  }
  for(let i=0;i<length;i++){
    const label=await text(".yr-chapter h2");
    if(label==="Your climb"||label==="Your longest streak")await page.$(".yr-scene").then(s=>s!.screenshot({path:join(out,"chapter-"+i+"-"+width+".png")}));
    await fit();
    await page.click(next);
  }
  assert.equal(await text(".yr-score"),first);
  await page.click(".yr-tabs button:nth-child(2)");
  await page.click(".yr-bars button:first-child");
  assert.match((await text(".yr-selection"))!,/January.*run/);
  await page.click(".yr-tabs button:last-child");
  assert.match((await text(".yr-selection"))!,/Through/);
  await page.focus(".yrf-day[tabindex='0']");
  await page.keyboard.press("ArrowRight");
  await page.hover(".yrf-day[data-date$='-04-09']");
  assert.match((await text(".yrf-day-detail"))!,/January 8/);
  await page.keyboard.press("End");
  assert.equal(await page.$eval(".yr-day-selection input",e=>(e as HTMLInputElement).value),await page.$eval(".yr-day-selection input",e=>(e as HTMLInputElement).max));
  await page.click(".yr-edit");
  await page.click(".yrf-share-secondary");
  await page.waitForSelector(".yrf-storyboard");
  await page.keyboard.press("Escape");
  await page.waitForSelector(".yrf-storyboard",{hidden:true});
  await page.waitForFunction(()=>getComputedStyle(document.body).pointerEvents!=="none");
  await page.click(".yrf-entries summary");
  await page.waitForSelector("#yrf-entry-five",{visible:true,timeout:4000});
  await page.click("#yrf-entry-five");
  await page.keyboard.type("21:59");
  await page.waitForSelector(".yrf-share-art img[alt*='21:59']",{timeout:5000}).catch(async e=>{
    console.log(width,await page.evaluate(()=>[document.activeElement?.id,document.querySelector<HTMLInputElement>("#yrf-entry-five")?.value,document.querySelector<HTMLImageElement>(".yrf-share-art img")?.alt]));
    throw e;
  });
  const years=await page.$$eval(".yrf-year option",items=>items.map(el=>(el as HTMLOptionElement).value));
  await page.select(".yrf-year select",years[1]);
  await page.waitForFunction(y=>document.querySelector(".yr-kicker")?.textContent?.includes(y),{},years[1]);
  assert.equal(await page.$eval("#yrf-entry-five",el=>(el as HTMLInputElement).value),"");
  assert.equal(await page.$(".yr-legend span:nth-child(2)"),null);
  empty=true;
  await page.reload({waitUntil:"domcontentloaded"});
  await page.waitForSelector(".yrf-empty h3");
  assert.equal(await page.$(".yrf-share-main"),null);
  await page.goto(origin+"/running-year-in-review",{waitUntil:"domcontentloaded"});
  await page.waitForSelector(".yr-example img");
  await page.waitForFunction(()=>document.querySelector<HTMLImageElement>(".yr-example img")!.naturalWidth===2160);
  await fit();
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width, "OK: chapters, chart, calendar, poster, year switch, empty state, landing");
 }
} finally {await browser.close()}

