import {appleAPI} from '../scripts/prepare-testflight-signing.mjs';
import assert from 'node:assert/strict';
const api=appleAPI(process.env), appId='6813680941', app='/v1/apps/'+appId;
const ref=(type,id)=>({data:{type,id}});
const owner={app:ref('apps',appId)};
const get=async path=>(await api('GET',path)).data;
async function list(path){
  const rows=await api('GET',path);
  assert(!rows.links?.next,'Unprocessed pagination: '+path);
  return rows.data;
}
const post=async(type,attributes,relationships)=>(await api('POST','/v1/'+type,{data:{type,attributes,relationships}})).data;
const patch=async({type,id},attributes)=>api('PATCH','/v1/'+type+'/'+id,{data:{type,id,attributes}});
const path=r=>'/v1/'+r.type+'/'+r.id;
const log=(...args)=>console.log('STORE',...args.map(arg=>typeof arg==='string'?arg:JSON.stringify(arg)));
const live=(await list(app+'/appStoreVersions?filter[platform]=IOS')).find(v=>v.attributes.versionString==='1.2' && v.attributes.appVersionState==='READY_FOR_DISTRIBUTION');
assert(live);
const template=async name=>post('appCustomProductPages',{name},{...owner,appStoreVersionTemplate:ref(live.type,live.id)});
const name='AI Running Coach';
const first=(await list(app+'/appCustomProductPages')).find(p=>p.attributes.name===name) || await template(name);
log(first.id,first.attributes);
for (const v of await list(path(first)+'/appCustomProductPageVersions')){
  log(v.id,v.attributes);
  for (const l of await list(path(v)+'/appCustomProductPageLocalizations')){
    log(l.id,l.attributes);
    for (const s of await list(path(l)+'/appScreenshotSets')) log(s.attributes,(await list(path(s)+'/appScreenshots')).map(a=>a.attributes.fileName));
  }
}
const loc=(await list(path(live)+'/appStoreVersionLocalizations'))[0];
log(loc.attributes);
log((await list(path(loc)+'/searchKeywords')).map(k=>[k.id,k.attributes]));
