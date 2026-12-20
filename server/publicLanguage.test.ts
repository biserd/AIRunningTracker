import {test} from "node:test";
import assert from "node:assert/strict";
import {detect, languages, publicPaths, localizedURL, parsePath,responseLanguage,translate} from "../shared/webLocale";
import {localizedDocument,languageLinks} from "./publicLanguage";

test("iOS locale parity and ordered browser fallback",()=>{
  assert.equal(languages.length,12);
  assert.equal(detect(["ar","pt-PT","en"]),"pt-BR");
  assert.equal(detect(["zh-CN"]),"zh-Hans");
  assert.equal(detect(["en-GB","fr"]),"en");
  assert.equal(detect(["xx"]),"en");
  assert.equal(responseLanguage("injected text"),"");
  assert.match(responseLanguage("ja"),/日本語/);
});
test("comparison copy preserves measured values and product names",()=>{
  const dict={"Which is better: {0} or {1}?":"¿Cuál es mejor, {0} o {1}?"};
  assert.equal(translate("Which is better: Nike Pegasus 40 or Nike Pegasus 41?",dict),"¿Cuál es mejor, Nike Pegasus 40 o Nike Pegasus 41?");
  assert.equal(translate("42.5 mm",dict),"42.5 mm");
  const markup='<html lang="en"><body><select data-language="" aria-label="Language"><option value="en" selected="">English</option><option value="de">Deutsch</option></select></body></html>';
  assert.match(localizedDocument(markup,"/","de"),/value="de" selected=""/);
});
test("reciprocal search URLs, no rewriting auth, external, or checkout",()=>{
  for(const p of publicPaths){
    const links=languageLinks(p);
    assert.equal(links.match(/hreflang=/g)?.length,13);
    for(const lang of languages){
      const path=localizedURL(p,lang);
      assert.equal(parsePath(path).plain,p);
      assert.ok(links.includes('href="https://aitracker.run'+path+'"'));
      assert.equal(localizedURL(p+"?utm_campaign=test#start",lang),path+"?utm_campaign=test#start");
    }
  }
  for(const path of ["/api/login","/auth?redirect=/pricing","/dashboard","/api/stripe/checkout","https://example.org/tools","//example.org/"])assert.equal(localizedURL(path,"fr"),path);
});
test("localized document never translates code or state, even with markup inside a string",()=>{
  const script='<script type="application/json">{"data":"<p>Sign in</p>"}</script>';
  const markup='<html lang="en"><head><link rel="canonical" href="https://aitracker.run/"></head><body>'+script+'<a href="/pricing">Sign in</a></body></html>';
  for(const language of languages){
    const doc=localizedDocument(markup,"/",language);
    assert.ok(doc.includes(script));
    assert.equal(doc.match(/rel="canonical"/g)?.length,1);
    assert.ok(doc.includes('lang="'+language+'"'));
    if(language!=="en")assert.ok(!doc.includes(">Sign in</a>"),language);
  }
});
