import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from '../../api-cloudflare/node_modules/miniflare/dist/src/index.js';

test('real voice Durable Object RPC starts with a synthetic provider and runner context',async()=>{
  const bundle=await build({bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers'],stdin:{
    resolveDir:fileURLToPath(new URL('..',import.meta.url)),loader:'ts',contents:`
      export {VoiceLease} from './worker/voice';
      import {AIError} from './worker/openai';
      let transientAttempts=0, fallbackAttempts=0;
      globalThis.fetch=async (url,options)=>{
        if(String(url).endsWith('/attach'))throw new Error('startup must not attach a control socket');
        const body=JSON.parse(options.body);
        const offer=body.transport.sdp;
        const missing=offer.includes('missing');
        const expected=missing && fallbackAttempts++>0?'gpt-live-1.1':'gpt-live-1.2';
        if(body.session?.model!==expected||body.session?.delegation?.type!=='client'||body.transport?.type!=='webrtc'
          ||body.session.audio?.output?.voice!=='marin'||body.session.store!==false||body.session.video!=null)
          throw new Error('unexpected voice provider request');
        if(missing && expected==='gpt-live-1.2')return Response.json({error:{code:'model_not_found'}},{status:404});
        if(offer.includes('other404'))return Response.json({error:{code:'invalid_request_error'}},{status:404});
        if(offer.includes('reject'))return new Response('synthetic private provider error',{status:403});
        if(offer.includes('retry') && transientAttempts++===0)return Response.json({error:{code:'rate_limit_exceeded'}},{status:429,headers:{'Retry-After':'0.01'}});
        return Response.json({session:{id:'synthetic'},transport:{sdp:'v=0 synthetic answer'}});
      };
      export default {async fetch(request,env){try {
        const path=new URL(request.url).pathname;
        const result=await env.VOICE_LEASE.getByName('runner'+path).start('v=0 '+path,{
          source:'production_account',today:'2026-09-18',goal:'Run consistently',days:[],activities:[],trainingContext:{canWritePlans:false,profile:{},plans:[],goals:[],metrics:{},unavailable:[],loadedAt:'2026-09-18T20:00:00Z',coverage:'synthetic'}
        });
        return Response.json(result);
      } catch(e){return Response.json({name:e.name,error:e.message,isAIError:e instanceof AIError,status:e.status ?? null},{status:500});}}};`
  }});
  const mf=new Miniflare(convertV4MiniflareOptions({workers:[{
    name:'voice-test',compatibilityDate:'2026-09-12',compatibilityFlags:['nodejs_compat'],modules:true,
    script:bundle.outputFiles[0].text,bindings:{OPENAI_API_KEY:'synthetic'},
    durableObjects:{VOICE_LEASE:{className:'VoiceLease',useSQLite:true}}
  }]}));
  try {
    const response=await mf.dispatchFetch('https://test.local/start');
    const result=await response.json();
    assert.equal(response.status,200,JSON.stringify(result));
    assert.equal(result.sdp,'v=0 synthetic answer');
    assert.equal(result.model,'gpt-live-1.2');
    const fallback=await (await mf.dispatchFetch('https://test.local/missing')).json();
    assert.equal(fallback.ok,true,JSON.stringify(fallback));
    assert.equal(fallback.model,'gpt-live-1.1');
    const other=await (await mf.dispatchFetch('https://test.local/other404')).json();
    assert.equal(other.ok,false);
    assert.equal(other.upstreamStatus,404);
    const rejected=await mf.dispatchFetch('https://test.local/reject');
    const failure=await rejected.json();
    assert.equal(rejected.status,200);
    assert.equal(failure.ok,false);
    assert.equal(failure.status,503);
    assert.equal(failure.upstreamStatus,403);
    assert.equal(failure.stage,'provider_session');
    assert.match(failure.message,/Voice could not connect/);
    assert.doesNotMatch(JSON.stringify(failure),/synthetic private provider error/);
    const retried=await (await mf.dispatchFetch('https://test.local/retry')).json();
    assert.equal(retried.ok,true,JSON.stringify(retried));
    assert.equal(retried.model,'gpt-live-1.2');
  } finally {await mf.dispose();}
});
