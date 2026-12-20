import {appleAPI} from '../scripts/prepare-testflight-signing.mjs';
const api=appleAPI(process.env), app='/v1/apps/6813680941';
async function list(endpoint, fields) {
  try {
    const {data,links}=await api('GET',endpoint);
    if(links?.next) console.warn('Additional pages:',endpoint);
    const rows=data.map(({id,attributes:a})=>({id,...Object.fromEntries(fields.filter(k=>a?.[k]!=null).map(k=>[k,a[k]]))}));
    console.log(endpoint,JSON.stringify(rows));
    return rows;
  } catch(e) { console.error(e.message);return []; }
}
const versions=await list(app+'/appStoreVersions?filter[platform]=IOS',['versionString','appStoreState','appVersionState']);
for(const version of versions.filter(v=>['1.2','1.3'].includes(v.versionString))){
  const localizations=await list('/v1/appStoreVersions/'+version.id+'/appStoreVersionLocalizations',['locale','promotionalText','keywords']);
  for(const loc of localizations.filter(l=>l.locale==='en-US')){
    const sets=await list('/v1/appStoreVersionLocalizations/'+loc.id+'/appScreenshotSets',['screenshotDisplayType']);
    for(const set of sets) await list('/v1/appScreenshotSets/'+set.id+'/appScreenshots',['fileName','fileSize']);
  }
}
const infos=await list(app+'/appInfos',['appStoreState','appVersionState']);
for(const info of infos) await list('/v1/appInfos/'+info.id+'/appInfoLocalizations',['locale','name','subtitle']);
await list(app+'/appTags',['name','visible','isVisible','state']);
await list(app+'/appCustomProductPages',['name','url','visible']);
await list(app+'/appEvents',['referenceName','eventState','badge']);
await list(app+'/appStoreVersionExperimentsV2',['name','state']);
