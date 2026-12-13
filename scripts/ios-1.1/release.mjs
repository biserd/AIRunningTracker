// Dedicated, tag-gated 1.1 draft. Do not target the live version or touch pricing.
import { readFileSync } from 'node:fs';
import { appleAPI } from '../../apps/ios/scripts/prepare-testflight-signing.mjs';
import { findAppID } from '../../apps/ios/scripts/testflight-version.mjs';

const action = /^ra11-57-listing-(draft|inspect|assets|submit)-\d+$/.exec(process.env.GITHUB_REF_NAME || '')?.[1];
if (!action) throw new Error('Expected an explicit listing operation');
const verify = (test, message) => { if (!test) throw new Error(message); };
const api = appleAPI(process.env);
const get = async path => (await api('GET', '/v1/' + path)).data;
const list = async path => {
  const result = await api('GET','/v1/' + path);
  verify(Array.isArray(result.data) && !result.links?.next, 'Incomplete list: '+path.split('?')[0]);
  return result.data;
};
const ref = (type, id) => ({data:{type,id}});
const create = async (type, attributes, relationships) => (await api('POST','/v1/'+type,{data:{type,attributes,relationships}})).data;
const patch = async ({type,id}, attributes) => {
  await api('PATCH','/v1/'+type+'/'+id,{data:{type,id,attributes}});
};
const text = JSON.parse(readFileSync(new URL('./en-US.json', import.meta.url)));
for (const [field,max] of Object.entries({keywords:100,subtitle:30,description:4000,promotionalText:170,whatsNew:4000})) {
  verify(text[field]?.length > 0 && Buffer.byteLength(text[field]) <= max, 'Invalid '+field);
}
verify(text.description.includes('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'), 'Missing EULA');
const id = await findAppID(api);
verify(id === '6813680941','App mismatch');
const versions = await list('apps/'+id+'/appStoreVersions?filter%5Bplatform%5D=IOS&limit=200');
const state = x => x.attributes.appVersionState ?? x.attributes.appStoreState;
console.log('iOS versions', versions.map(x=>[x.attributes.versionString,state(x)]));
let v = versions.find(x=>x.attributes.versionString === '1.1');
if (!v && action === 'draft') {
  verify(versions.length === 1 && versions[0].attributes.versionString === '1.0' &&
    ['READY_FOR_DISTRIBUTION','READY_FOR_SALE'].includes(state(versions[0])), 'Unexpected release history');
  v = await create('appStoreVersions',{platform:'IOS',versionString:'1.1'}, {app: ref('apps',id)});
}
if (!v) process.exit(0);
verify(state(v) === 'PREPARE_FOR_SUBMISSION' && v.attributes.platform === 'IOS', 'Not an editable iOS draft');
const base = 'appStoreVersions/'+v.id;
const locales = await list(base+'/appStoreVersionLocalizations?limit=50');
const us = locales.find(x=>x.attributes.locale==='en-US');
verify(us,'No US English locale');
console.log('Version draft',v.id,'release',v.attributes.releaseType, 'locales',locales.map(x=>x.attributes.locale));
const {keywords,promotionalText,description,whatsNew} = text;
const desired = {keywords,promotionalText,description,whatsNew};
const matches = attrs=>Object.entries(desired).every(([k,val])=>attrs[k]===val);
if(action==='draft' && !matches(us.attributes)) {
  verify(!us.attributes.whatsNew || us.attributes.whatsNew === whatsNew,'An existing release note needs review');
  await patch(us,desired);
}
const locBase = 'appStoreVersionLocalizations/'+us.id;
const saved = await get(locBase);
console.log('Copy verified:',matches(saved.attributes), 'support URL set:',!!saved.attributes.supportUrl);
const infos = await list('apps/'+id+'/appInfos');
console.log('App info states', infos.map(state));
const info = infos.find(x=>state(x)==='PREPARE_FOR_SUBMISSION');
if (info) {
  const local = (await list('appInfos/'+info.id+'/appInfoLocalizations?limit=50')).find(x=>x.attributes.locale==='en-US');
  verify(local && local.attributes.name===text.name, 'Listing name or locale mismatch');
  if(action==='draft' && local.attributes.subtitle!==text.subtitle) await patch(local,{subtitle:text.subtitle});
  console.log('New subtitle verified:', (await get('appInfoLocalizations/'+local.id)).attributes.subtitle===text.subtitle);
}
const sets = await list(locBase+'/appScreenshotSets?limit=50');
for(const set of sets) console.log('Screens',set.attributes.screenshotDisplayType,(await list('appScreenshotSets/'+set.id+'/appScreenshots')).length);
const review = await get(base+'/appStoreReviewDetail');
const details=review?.attributes ?? {};
console.log('App review fields present',Object.fromEntries(['contactFirstName','contactLastName','contactEmail','contactPhone','demoAccountRequired','demoAccountName','demoAccountPassword','notes'].map(k=>[k,!!details[k]])));
