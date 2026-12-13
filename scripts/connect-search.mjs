// Run in a local interactive terminal. Never supply a password or token as a CLI argument.
import {createServer} from "node:http";
import {createHash,randomBytes} from "node:crypto";
import {readFile} from "node:fs/promises";
import {createInterface} from "node:readline/promises";
import {fileURLToPath} from "node:url";
import {Writable} from "node:stream";
import {spawnSync} from "node:child_process";

const scope="https://www.googleapis.com/auth/webmasters.readonly";
const nonce=()=>randomBytes(32).toString("base64url");
const root=fileURLToPath(new URL("../", import.meta.url));
const help="node scripts/connect-search.mjs [--google <Desktop-client.json>] [--dataforseo] [--apply]";
class SetupError extends Error {}
function check(value,message){if(!value)throw new SetupError(message)}
async function api(url,options,service) {
  const response=await fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(20000)});
  check(response.ok,service+" failed (HTTP "+response.status+"). Check your API settings and account permissions.");
  return response.json();
}

async function google(file){
  let client;
  try{client=JSON.parse(await readFile(file,"utf8")).installed;}catch{}
  check(client?.client_id?.endsWith(".apps.googleusercontent.com") && client.client_secret,
    "Download a Desktop app client JSON from Google Cloud. Do not use a web client or service-account key.");
  const {client_id,client_secret}=client;
  const state=nonce(),verifier=nonce(),start="/start/"+nonce();
  const server=createServer();
  let callback,timer;
  try{
    const code=await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(new SetupError("Google sign-in timed out.")),240000);
      server.on("error",reject);
      server.listen(0,"127.0.0.1",()=>{
        const origin="http://127.0.0.1:"+server.address().port;
        callback=origin+"/";
        const params=new URLSearchParams({client_id,scope,redirect_uri:callback,response_type:"code",
          access_type:"offline",prompt:"consent",state,code_challenge_method:"S256",
          code_challenge:createHash("sha256").update(verifier).digest("base64url")});
        server.on("request",(req,res)=>{
          res.setHeader("Cache-Control","no-store");
          res.setHeader("Referrer-Policy","no-referrer");
          res.setHeader("Content-Type","text/plain; charset=utf-8");
          if(req.method!=="GET"||"http://"+req.headers.host!==origin)return res.writeHead(400).end();
          if(req.url===start)return res.writeHead(302,{Location:"https://accounts.google.com/o/oauth2/v2/auth?"+params}).end();
          const url=new URL(req.url,origin);
          if(url.pathname!=="/"||url.searchParams.get("state")!==state)return res.writeHead(400).end();
          const code=url.searchParams.get("code");
          res.end("Return to the setup terminal to see verification results. You can close this window.");
          if(code)resolve(code);else reject(new SetupError("Google authorization was declined."));
        });
        console.log("Open this one-time address on this computer and approve Search Console read-only access:",origin+start);
      });
    });
    const token=async fields=>api("https://oauth2.googleapis.com/token",{
      method:"POST",body:new URLSearchParams({client_id,client_secret,...fields})
    },"Google OAuth");
    const grant=await token({code,code_verifier:verifier,redirect_uri:callback,grant_type:"authorization_code"});
    check(grant.refresh_token,"No offline credential issued. Reauthorize the Desktop client with consent.");
    const refreshed=await token({grant_type:"refresh_token",refresh_token:grant.refresh_token});
    check(refreshed.access_token && refreshed.scope===scope,"Expected only the Search Console read-only scope. Use a dedicated Desktop client.");
    const date=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
    const data=await api("https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aaitracker.run/searchAnalytics/query",{
      method:"POST",headers:{Authorization:"Bearer "+refreshed.access_token,"Content-Type":"application/json"},
      body:JSON.stringify({startDate:date(30),endDate:date(3),dimensions:["page"],rowLimit:1})
    },"Search Console (sc-domain:aitracker.run)");
    console.log("Read-only Search Console access verified."+(data.rows?.length?"":" No rows in the check window."));
    return {SEO_GOOGLE_CLIENT_ID:client_id,SEO_GOOGLE_CLIENT_SECRET:client_secret,SEO_GOOGLE_REFRESH_TOKEN:grant.refresh_token};
  }finally{clearTimeout(timer);server.close();server.closeAllConnections()}
}

async function dataForSeo(){
  check(process.stdin.isTTY&&process.stdout.isTTY,"Use a local interactive terminal for hidden input.");
  const input=createInterface({input:process.stdin,terminal:true,historySize:0,output:new Writable({write(_chunk,_encoding,next){next()}})});
  input.once("SIGINT",()=>input.close());
  try{
    process.stdout.write("DataForSEO API login (hidden): ");
    const login=(await input.question("")).trim();
    process.stdout.write("\nDataForSEO API password (hidden): ");
    const password=await input.question("");
    console.log();
    check(login&&!login.includes(":")&&password,"Both API credentials are required.");
    const auth=Buffer.from(login+":"+password,"utf8").toString("base64");
    const info=await api("https://api.dataforseo.com/v3/appendix/user_data",{headers:{Authorization:"Basic "+auth}},"DataForSEO");
    check(info.status_code===20000&&info.tasks?.[0]?.status_code===20000,"DataForSEO API account verification failed.");
    console.log("DataForSEO account verified. No ranked-keywords request made.");
    return {SEO_DATAFORSEO_AUTH:auth};
  }finally{input.close()}
}

async function run(){
  const args=process.argv.slice(2);
  if(!args.length||args.includes("--help")){console.log(help);return}
  const useGoogle=args.indexOf("--google");
  const useData=args.includes("--dataforseo"),apply=args.includes("--apply");
  check((useData||useGoogle>=0)&&args.every((s,i)=>["--dataforseo","--apply","--google"].includes(s)||(useGoogle>=0&&i===useGoogle+1)),help);
  const secrets={};
  if(useGoogle>=0)Object.assign(secrets,await google(args[useGoogle+1]));
  if(useData)Object.assign(secrets,await dataForSeo());
  if(!apply)return console.log("Check only. Nothing written to Cloudflare. To connect, repeat with --apply.");
  const config="apps/api-cloudflare/container/wrangler.production.jsonc";
  const wrangler="apps/api-cloudflare/node_modules/wrangler/bin/wrangler.js";
  const cli=(args,input)=>spawnSync(process.execPath,[wrangler,"secret",...args,"--config",config,"--name","aitracker-main"],
    {cwd:root,input,timeout:90000,encoding:"utf8",windowsHide:true,env:{...process.env,WRANGLER_LOG:"error",WRANGLER_SEND_METRICS:"false"}});
  const list=()=>{
    const r=cli(["list","--format","json"]);
    check(r.status===0,"Cannot verify aitracker-main. Check Wrangler login and permission to manage Worker secrets.");
    return JSON.parse(r.stdout).map(binding=>binding.name);
  };
  const before=list();
  check(before.includes("D1_TRANSPORT_SECRET"),"Unexpected Worker bindings. Nothing written.");
  console.log("Updating only these encrypted secrets on aitracker-main:",Object.keys(secrets).join(", "));
  check(cli(["bulk"],JSON.stringify(secrets)).status===0,"Could not confirm secret update. Check Worker settings before retrying.");
  const after=list();
  check(Object.keys(secrets).every(name=>after.includes(name)),"Not all secret names were confirmed in Cloudflare.");
  console.log("Worker secret names confirmed. Check /api/admin/seo/status for the next scheduled provider results.");
}
run().catch(e=>{console.error(e instanceof SetupError?e.message:"Setup did not complete. Check network, permissions and local dependencies.");process.exitCode=1});
