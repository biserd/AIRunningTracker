import { detect, isLanguage, localizedURL, parsePath, publicPaths, translate, type Dictionary, type Language } from "./webLocale";
import { summaryMessages } from "./summaryCopy";

export let language:Language="en";
let strings:Dictionary={};
// Load just the chosen catalog before mounting either app. No translation requests at runtime.
const catalogs:Record<Exclude<Language,"en">,()=>Promise<{default:Dictionary}>>={
  "es":()=>import("./webLocales/es.json"),
  "pt-BR":()=>import("./webLocales/pt-BR.json"),
  "de":()=>import("./webLocales/de.json"),
  "it":()=>import("./webLocales/it.json"),
  "ja":()=>import("./webLocales/ja.json"),
  "fr":()=>import("./webLocales/fr.json"),
  "nl":()=>import("./webLocales/nl.json"),
  "ko":()=>import("./webLocales/ko.json"),
  "pl":()=>import("./webLocales/pl.json"),
  "sv":()=>import("./webLocales/sv.json"),
  "zh-Hans":()=>import("./webLocales/zh-Hans.json"),
};
export function display<T>(value:T):T {
  return typeof value==="string" && language!=="en" ? translate(value,strings) as T : value;
}
export const summary = summaryMessages(display);
export function webHref<T>(value:T):T {
  return typeof value==="string" && language!=="en" && !coach ? localizedURL(value,language) as T : value;
}
let coach=false;
function remember(lang:Language) {
  const domain=/^(?:new\.)?aitracker\.run$/.test(location.hostname) ? "; Domain=aitracker.run; Secure" : "";
  document.cookie="ra_lang="+lang+"; Path=/; Max-Age=31536000; SameSite=Lax"+domain;
}
export function choose(value:string) {
  if(!isLanguage(value))return;
  remember(value);
  const url=new URL(location.href);
  if(!coach) url.pathname=localizedURL(parsePath(url.pathname).plain,value);
  location.assign(url.href);
}
export async function startLanguage(isCoach=false) {
  coach=isCoach;
  const saved=document.cookie.match(/(?:^|;\s*)ra_lang=([^;]+)/)?.[1];
  const {language:explicit,plain}=parsePath(location.pathname);
  const published=!coach && publicPaths.has(plain);
  const selected=(published && explicit) || (isLanguage(saved) ? saved : detect(navigator.languages || [navigator.language]));
  if(published && !explicit && selected!=="en") {
    location.replace(localizedURL(plain,selected)+location.search+location.hash);
    return false;
  }
  if(explicit && published)remember(explicit);
  if(selected!=="en"){
    try { strings=(await catalogs[selected]()).default; language=selected; }
    catch { console.warn("Language unavailable. Using English."); }
  }
  document.documentElement.lang=language;
  return true;
}
