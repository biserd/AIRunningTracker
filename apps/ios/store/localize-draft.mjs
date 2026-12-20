import {appleAPI} from '../scripts/prepare-testflight-signing.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const {additional,existing}=JSON.parse(readFileSync(new URL('./languages-1.3.json',import.meta.url)));
const api=appleAPI(process.env);
const base='/v1/apps/6813680941';
async function rows(path) {
  const {data,links}=await api('GET',path);
  assert(!links?.next);
  return data;
}
const version=(await rows(base+'/appStoreVersions?filter[platform]=IOS')).find(v=>v.attributes.versionString==='1.3');
const info=(await rows(base+'/appInfos')).find(i=>i.attributes.appStoreState==='PREPARE_FOR_SUBMISSION');
assert.equal(version.attributes.appStoreState,'PREPARE_FOR_SUBMISSION');
assert.equal(version.id,'3de092d5-0c41-441a-8117-a775152b57c8');
assert.equal(info.id,'a01f0513-53cf-4515-9339-e39e862ac46a');
const infoPath='/v1/appInfos/'+info.id+'/appInfoLocalizations?limit=50';
const copyPath='/v1/appStoreVersions/'+version.id+'/appStoreVersionLocalizations?limit=50';
const index=async path=>new Map((await rows(path)).map(row=>[row.attributes.locale,row]));
const names=await index(infoPath), copies=await index(copyPath);
const {privacyPolicyUrl}=names.get('en-US').attributes;
const {supportUrl,marketingUrl}=copies.get('en-US').attributes;
const privacy='https://aitracker.run/ios-app/privacy';
const terms='https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
assert(privacyPolicyUrl?.startsWith('https://aitracker.run/'));
const issues=[];
for(const [locale,copy] of copies){
  const name=names.get(locale)?.attributes;
  const data=copy.attributes;
  for(const [k,v] of Object.entries({name:name?.name,subtitle:name?.subtitle,keywords:data.keywords,promo:data.promotionalText,news:data.whatsNew})) if(!v?.trim())issues.push([locale,k]);
  if(!data.description?.includes(terms)||!data.description?.includes(privacy))issues.push([locale,'policy links']);
  if(!name?.privacyPolicyUrl)console.warn('Check privacy inheritance',locale);
  if(additional[locale]){
    const [title,subtitle,keywords,promotionalText,body,note,news,legal]=additional[locale];
    const desired={keywords,promotionalText,description:[body,note,legal,privacy+'\n'+terms].join('\n\n'),whatsNew:note+'\n'+news,supportUrl,marketingUrl};
    for(const [k,v] of Object.entries(desired)) if(data[k]!==v)issues.push([locale,k]);
    if(name?.name!==title||name?.subtitle!==subtitle)issues.push([locale,'name/subtitle']);
  }else if(existing[locale]){
    const [intro,tail,note,tab]=existing[locale];
    if(data.description.includes(intro)||data.promotionalText.includes(tail)||!data.whatsNew.includes(tab)||!data.description.includes(note))issues.push([locale,'stale language notice']);
  }else if(locale.startsWith('en-')&&!data.whatsNew.includes('12 languages'))issues.push([locale,'release notes']);
}
for(const locale of ['en-US','en-GB','en-AU',...Object.keys(existing),...Object.keys(additional)])if(!copies.has(locale)||!names.has(locale)) issues.push([locale,'missing locale']);
console.log('Verified app listing locales',copies.size,names.size,[...copies.keys()].sort().join(','));
console.log('Draft localization issues',JSON.stringify(issues));
assert.equal(issues.length,0);
