// Anonymous public pages only. No cookies, URL parameters, account paths or arbitrary hosts.
import assert from 'node:assert/strict';
const site="https://aitracker.run";
const single=process.argv.slice(2);
const wait=ms=>new Promise(done=>setTimeout(done,ms));
async function get(path){
 const url=new URL(path,site);
 assert.ok(url.origin===site && !url.search && !url.hash && !/^\/(?:api|dashboard|admin|settings|auth|account)(?:\/|$)/.test(url.pathname));
 return fetch(url,{redirect:"manual",headers:{Accept:"text/html,application/xml;q=0.9","User-Agent":"RunAnalytics-SEO-Health/1.0"},signal:AbortSignal.timeout(20000)});
}
const map=await get("/sitemap.xml");
assert.equal(map.status,200);
// Accept both the bare origin and a trailing slash for the site root.
const urls=Array.from((await map.text()).matchAll(/<loc>https:\/\/aitracker\.run(\/[^<]*)?<\/loc>/g),m=>m[1]||'/');
assert.ok(urls.length>0);
const robots=await get("/robots.txt");
assert.equal(robots.status,200);
const policy=await robots.text();
const rules=policy.split(/(?=^user-agent:)/gim).filter(g=>/^user-agent:\s*\*\s*$/im.test(g))
 .flatMap(g=>Array.from(g.matchAll(/^disallow:[ \t]*(\/[^\s#]*)/gim),m=>m[1]));
const issues=[],nodes=new Map(),titles=new Map(),descriptions=new Map();
const queue=single.length?[...single]:[...new Set(urls)];
if(new Set(urls).size!==urls.length)issues.push(["sitemap","duplicate URL"]);
if(single.some(p=>!urls.includes(p)))issues.push(["sitemap","requested path not listed"]);
function register(index,value,path,field){
 if(!value?.trim())issues.push([path,"missing "+field]);
 else if(index.has(value))issues.push([path,"duplicate "+field,index.get(value)]);
 else index.set(value,path);
}
let limited=false,checked=0;
async function worker(){
 while(queue.length&&!limited){
  const path=queue.shift();
  const start=Date.now();
  try{
   const res=await get(path);
   if(res.status===429)limited=true;
   if(res.status!==200){issues.push([path,"HTTP "+res.status]);continue;}
   const doc=await res.text();
   const canonical=Array.from(doc.matchAll(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi),m=>m[0].match(/\bhref=["']([^"']+)/i)?.[1]);
   if(canonical.length!==1||canonical[0]!==site+path)issues.push([path,"canonical mismatch"]);
   if((doc.match(/<h1\b/gi)||[]).length!==1)issues.push([path,"missing or multiple H1"]);
   if(rules.some(v=>path.startsWith(v)))issues.push([path,"review robots rule"]);
   if(/<meta[^>]*name=["']robots["'][^>]*noindex/i.test(doc)||/noindex/i.test(res.headers.get("x-robots-tag")||""))issues.push([path,"noindex"]);
   register(titles,doc.match(/<title[^>]*>([^<]+)/i)?.[1],path,"title");
   register(descriptions,doc.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)/i)?.[1],path,"description");
   const links=new Set();
   for(const [,href] of doc.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)){
    try{const u=new URL(href,site+path);if(u.origin===site&&u.pathname!==path)links.add(u.pathname)}catch{issues.push([path,"malformed link"])}
   }
   nodes.set(path,links);
   if(Date.now()-start>4500)issues.push([path,"slow response, recheck"]);
  }catch(e){issues.push([path,e.name])}
  finally{checked++;await wait(320)}
 }
}
await Promise.all([worker(),worker()]);
let orphanCandidates=[];
if(!single.length && !limited){
 const inbound=new Set([...nodes.values()].flatMap(v=>[...v]));
 orphanCandidates=urls.filter(url=>url!=="/"&&!inbound.has(url));
}
console.log(JSON.stringify({checked,total:urls.length,limited,issues,orphanCandidates}));
if(limited||issues.length)process.exitCode=1;
