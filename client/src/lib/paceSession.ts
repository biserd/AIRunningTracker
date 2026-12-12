import { solvePace, type Performance } from "@shared/pace";
const key="ra_pace_v1";
export function savePace(value:Performance|null) {
  try {
    if(!value) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key,JSON.stringify({...value,expires:Date.now()+30*60000}));
    return true;
  } catch { return false; }
}
export function readPace(){
  try{
    const data=JSON.parse(sessionStorage.getItem(key)||"null");
    if(!data || !Number.isFinite(data.expires) || data.expires<=Date.now() || data.expires>Date.now()+1800000 ||
       !Number.isFinite(data.km)||!Number.isFinite(data.seconds)) return null;
    return solvePace("pace",data.km,data.seconds,0);
  }catch{return null;}
}
