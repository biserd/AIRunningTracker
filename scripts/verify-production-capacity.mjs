// Read-only smoke test: no authentication tokens, purchases, OAuth starts,
// webhooks, emails, or load generated against production.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';

const origin='https://aitracker.run';
const routes=[
  ['/health',200,'health'],
  ['/',200,'html'],
  ['/auth?redirect=%2Fdashboard',200,'html'],
  ['/dashboard',200,'html'],
  ['/sample-run-analysis',200,'html'],
  ['/tools/race-predictor',200,'html'],
  ['/tools/marathon-fueling',200,'html'],
  ['/tools/shoes/compare',200,'html'],
  ['/tools/shoes/adidas-boston-13',200,'html'],
  ['/api/shoes/brands',200,'brands'],
  ['/api/shoes/by-slug/adidas-boston-13',200,'shoe'],
  ['/ios-app',200,'html'],
  ['/sitemap.xml',200,'xml'],
  ['/.well-known/apple-app-site-association',200,'apple-association'],
  ['/api/auth/user',401,'protected'],
  ['/api/mobile/sessions',401,'protected'],
  ['/api/training/plans',401,'protected'],
  ['/api/stripe/subscription',401,'protected'],
];
for(const [path,expected,kind] of routes){
  const start=performance.now();
  const response=await fetch(origin+path,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(45000),headers:{'Cache-Control':'no-cache','User-Agent':'RunAnalytics authorized capacity release smoke test'}});
  const body=await response.text();
  assert.equal(response.status,expected,path);
  if(kind==='health') assert.equal(JSON.parse(body).status,'ok');
  if(kind==='html') assert.ok(response.headers.get('content-type')?.includes('text/html') && body.length>1000,path);
  if(kind==='brands') assert.ok(Array.isArray(JSON.parse(body)) && JSON.parse(body).length>0,path);
  if(kind==='shoe') {const data=JSON.parse(body); assert.equal(data.slug??data.shoe?.slug,'adidas-boston-13',path);}
  if(kind==='xml') assert.ok(body.includes('sitemapindex')||body.includes('urlset'),path);
  if(kind==='apple-association') assert.ok(JSON.parse(body).applinks.details.some(item=>item.appIDs?.includes('DB5JRGGB6A.run.aitracker.coach')),path);
  console.log(`${response.status} ${path} ${Math.round(performance.now()-start)}ms`);
}
console.log(`All ${routes.length} read-only production checks passed.`);
