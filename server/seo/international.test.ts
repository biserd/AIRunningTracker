import {test} from "node:test";
import assert from "node:assert/strict";
import {languages,publicPaths,localizedURL,parsePath} from "../../shared/webLocale";
import {origin} from "./catalog";
import {languageMap,indexPath,sitemapIndex,sitemapXML} from "./sitemaps";
import {checkMaps,internationalSearch,monday} from "./international";
import {mapUrls,packFindings,unpackFindings} from "./audit";

const pages=[...publicPaths,"/developers"].map(url=>({url,priority:"0.9",changefreq:"weekly"}));
const xml=sitemapXML(origin,pages);
const all=mapUrls(xml);
const head=(path:string)=>{
  const {plain,language="en"}=parsePath(path);
  const links=languages.map(lang=>'<link rel="alternate" hreflang="'+lang+'" href="'+origin+localizedURL(plain,lang)+'">').join("");
  return '<html lang="'+language+'"><title>Example</title><meta name="description" content="Example"><link rel="canonical" href="'+origin+path+'">'+links+'<link rel="alternate" hreflang="x-default" href="'+origin+plain+'"><h1>Example</h1>';
};
async function read(path:string){
  const lang=languages.find(l=>languageMap(l)===path);
  return path===indexPath?sitemapIndex(origin):lang?sitemapXML(origin,pages,lang):path==="/sitemap.xml"?xml:head(path);
}
test("every language map partitions the flat sitemap; untranslated content is English only",async()=>{
  const index=mapUrls(sitemapIndex(origin));
  assert.equal(index.length,12);
  const union=(await Promise.all(index.map(read))).flatMap(mapUrls);
  assert.equal(union.length,publicPaths.size*12+1);
  assert.deepEqual(union.sort(),all.sort());
  assert.equal(new Set(union).size,union.length);
  const result=await checkMaps("2026-12-20",read);
  assert.deepEqual(result.problems,[]);
  assert.ok(result.reports.every(r=>!r.errors.length));
});
test("detects missing sitemap, wrong language and absent alternate",async()=>{
  const result=await checkMaps("2026-12-20",async path=>{
    if(path==="/sitemap-es.xml")throw Error();
    if(path==="/ja/")return head(path).replace('lang="ja"','lang="en"').replace('hreflang="de"','lang="de"');
    return read(path);
  });
  assert.ok(result.problems.includes("incomplete-union"));
  assert.ok(result.reports.find(r=>r.lang==="ja")!.errors.length>=2);
  assert.equal(result.reports.find(r=>r.lang==="es")!.missing,publicPaths.size);
});
test("compact crawl storage supports legacy records and the larger sitemap",()=>{
  const rows=all.map(path=>({path,title:path,description:"Sample",links:all.slice(0,50),problems:[]}));
  assert.ok(packFindings(rows).length<1000000);
  assert.deepEqual(unpackFindings(packFindings(rows)),rows);
  assert.deepEqual(unpackFindings("[]"),[]);
});
test("weekly reports separate inspection from traffic and respect missing access",async()=>{
  assert.equal(monday("2026-12-20"),"2026-12-14");
  assert.equal(monday("2026-12-21"),"2026-12-21");
  assert.deepEqual(await internationalSearch("2026-12-21",null),{status:"not-configured"});
  const result=await internationalSearch("2026-12-21","test",async (url,init)=>{
    const body=JSON.parse(String(init?.body));
    if(body.inspectionUrl)return Response.json({inspectionResult:{indexStatusResult:{verdict:"PASS"}}});
    assert.ok(!body.dimensionFilterGroups);
    return Response.json({rows:[{keys:[origin+"/es/","correr"],clicks:4,impressions:20,position:8}]});
  });
  assert.equal(result.sample?.length,12);
  assert.equal(result.week?.startDate,"2026-12-12");
  assert.equal(result.priorWeek?.endDate,"2026-12-11");
  assert.deepEqual(result.week?.byLanguage.es,{clicks:4,impressions:20,ctr:.2,position:8});
  assert.deepEqual(result.topQueriesByImpressions?.byLanguage.es,[["correr",20]]);
  assert.equal(result.week?.byLanguage.de,null);
});
