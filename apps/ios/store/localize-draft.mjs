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
const expected=new Map();
const changes=[];
function plan(type,locale,attributes){
  const isInfo=type==='appInfoLocalizations';
  const old=(isInfo?names:copies).get(locale);
  const field=isInfo?'appInfo':'appStoreVersion';
  const parent=isInfo?info:version;
  if(!isInfo){
    assert(attributes.description.includes(terms)&&attributes.description.includes(privacy));
    assert(attributes.promotionalText.length<=170 && attributes.whatsNew.length<=4000 && attributes.description.length<=4000);
    if(attributes.keywords) assert(attributes.keywords.length<=100);
  }else assert(attributes.name.length<=30&&attributes.subtitle.length<=30);
  expected.set(type+'/'+locale,attributes);
  if(!old) {
    changes.push(['POST','/v1/'+type,{data:{type,attributes:{locale,...attributes},relationships:{[field]:{data:{type:parent.type,id:parent.id}}}}}]);
    return;
  }
  const diff=Object.fromEntries(Object.entries(attributes).filter(([k,v])=>old.attributes[k]!==v));
  if(Object.keys(diff).length) changes.push(['PATCH','/v1/'+type+'/'+old.id,{data:{type,id:old.id,attributes:diff}}]);
}
for(const [locale,[name,subtitle,keywords,promotionalText,body,note,news,legal]] of Object.entries(additional)){
  plan('appInfoLocalizations',locale,{name,subtitle,privacyPolicyUrl});
  plan('appStoreVersionLocalizations',locale,{keywords,promotionalText,description:[body,note,legal,privacy+'\n'+terms].join('\n\n'),whatsNew:note+'\n'+news,supportUrl,marketingUrl});
}
for(const [locale,[intro,tail,note,tab]] of Object.entries(existing)){
  const old=copies.get(locale).attributes;
  const description=old.description.replace(intro,'').trim();
  plan('appStoreVersionLocalizations',locale,{
    description:description.includes(note)?description:note+'\n\n'+description,
    promotionalText:old.promotionalText.replace(tail,'').trim(),
    whatsNew:old.whatsNew.includes(note)?old.whatsNew:note+'\n'+old.whatsNew.replace('Run',tab)
  });
}
for(const locale of ['en-US','en-GB','en-AU']){
  const old=copies.get(locale).attributes;
  const note='The interface now supports 12 languages. Some coaching content may still appear in English.';
  plan('appStoreVersionLocalizations',locale,{description:old.description,promotionalText:old.promotionalText,whatsNew:old.whatsNew.includes(note)?old.whatsNew:note+'\n'+old.whatsNew});
}
console.log('Draft localization changes',changes.length);
if(process.argv.includes('--apply-draft')){
  for (const change of changes) await api(...change);
  const result={appInfoLocalizations:await index(infoPath),appStoreVersionLocalizations:await index(copyPath)};
  for(const [key,fields] of expected){
    const [type,locale]=key.split('/');
    const saved=result[type].get(locale).attributes;
    for(const [k,v] of Object.entries(fields)) assert.equal(saved[k],v,key+'/'+k);
  }
  for(const [type,set] of Object.entries(result)) console.log('Verified',type,[...set.keys()].sort().join(','));
}
