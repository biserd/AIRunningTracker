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
  if (version.versionString === '1.3') {
    const draft = await api('GET','/v1/appStoreVersions/'+version.id+'/appStoreVersionLocalizations?limit=50');
    for (const {attributes:a} of draft.data) console.log('DRAFT',a.locale,JSON.stringify([a.description,a.whatsNew,a.promotionalText,a.supportUrl,a.marketingUrl]));
  }
  const localizations=await list('/v1/appStoreVersions/'+version.id+'/appStoreVersionLocalizations',['locale','promotionalText','keywords']);
  for(const loc of localizations.filter(l=>l.locale==='en-US')){
    const sets=await list('/v1/appStoreVersionLocalizations/'+loc.id+'/appScreenshotSets',['screenshotDisplayType']);
    for(const set of sets) await list('/v1/appScreenshotSets/'+set.id+'/appScreenshots',['fileName','fileSize']);
  }
}
const infos=await list(app+'/appInfos',['appStoreState','appVersionState']);
for(const info of infos) await list('/v1/appInfos/'+info.id+'/appInfoLocalizations',['locale','name','subtitle']);
await list(app+'/appTags',['name','visibleInAppStore']);
const pages=await list(app+'/appCustomProductPages?limit=70',['name','url','visible']);
for(const p of pages){
  const read=async path=>(await api('GET','/v1/'+path)).data;
  const [v]=await read('appCustomProductPages/'+p.id+'/appCustomProductPageVersions');
  const [l]=await read('appCustomProductPageVersions/'+v.id+'/appCustomProductPageLocalizations');
  const sets=await read('appCustomProductPageLocalizations/'+l.id+'/appScreenshotSets');
  const order=await Promise.all(sets.map(async set=>{
    const shots=await read('appScreenshotSets/'+set.id+'/appScreenshots');
    return shots[0]?.attributes.fileName+' '+shots.length;
  }));
  console.log('STORE',p.name,p.url,v.attributes.state,order.join(','),l.attributes.promotionalText?.length);
}
await list(app+'/appEvents',['referenceName','eventState','badge']);
await list(app+'/appStoreVersionExperimentsV2',['name','state']);
