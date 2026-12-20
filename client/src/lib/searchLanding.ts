import { campaigns } from "@shared/searchTerms";
const key="ra:search:first";
const blocked=()=>navigator.doNotTrack==="1" || (navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl;
export function rememberSearch(){
  try{
    if(blocked()){sessionStorage.removeItem(key);return;}
    if(localStorage.getItem("auth_token"))return;
    if(sessionStorage.getItem(key))return;
    const path=parsePath(window.location.pathname).plain.replace(/\/$/,"")||"/";
    if(!/^\/[a-z0-9/-]*$/.test(path)||path.length>190)return;
    const params=new URLSearchParams(location.search);
    const medium=params.get("utm_medium")?.toLowerCase();
    if((medium&&!["organic","paid_search","cpc","ppc"].includes(medium))||params.has("gclid")&&!medium)return;
    const term=(params.get("utm_term")||"").toLowerCase().trim();
    const tagged=!!medium&&campaigns[term]===path;
    const ref=document.referrer?new URL(document.referrer).hostname:"";
    const organic=/^(?:www\.)?(?:google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})|bing\.com|duckduckgo\.com|search\.yahoo\.com|search\.brave\.com)$/.test(ref);
    if(!tagged&&(!organic||medium&&medium!=="organic"))return;
    sessionStorage.setItem(key,JSON.stringify({path,term:tagged?term:"",channel:tagged?"tagged":"organic",at:Date.now()}));
  }catch{/* Storage may be unavailable. */}
}
let pending=false;
export async function claimSearch(token:string){
  if(pending)return;
  try{
    const raw=sessionStorage.getItem(key);
    if(!raw)return;
    if(blocked()||Date.now()-JSON.parse(raw).at>86400000){sessionStorage.removeItem(key);return;}
    pending=true;
    const res=await fetch("/api/seo/first-touch",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:raw});
    if(res.ok||res.status===400)sessionStorage.removeItem(key);
  }catch{/* Attribution is optional and never blocks the account. */}finally{pending=false;}
}
import {parsePath} from "@shared/webLocale";
