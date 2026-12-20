import words from "./webShoeModels.json";
import shoePaths from "./webShoePaths.json";
export const names = {
  en:"English", es:"Español", "pt-BR":"Português (Brasil)", de:"Deutsch",
  it:"Italiano", ja:"日本語", fr:"Français", nl:"Nederlands", ko:"한국어",
  pl:"Polski", sv:"Svenska", "zh-Hans":"简体中文",
};
export type Language = keyof typeof names;
export const languages = Object.keys(names) as Language[];
export const labels:Record<Language,string> = {
  en:"Language", es:"Idioma", "pt-BR":"Idioma", de:"Sprache", it:"Lingua", ja:"言語",
  fr:"Langue", nl:"Taal", ko:"언어", pl:"Język", sv:"Språk", "zh-Hans":"语言",
};
export const publicPaths = new Set([
  ...shoePaths,
  "/",
  "/pricing",
  "/about",
  "/faq",
  "/integrations",
  "/proactive-running-coach",
  "/ai-agent-coach",
  "/compare",
  "/compare/strava-vs-runanalytics",
  "/compare/runna-vs-runanalytics",
  "/compare/garmin-connect-vs-runanalytics",
  "/blog",
  "/blog/how-to-improve-running-pace",
  "/blog/ai-running-coach-vs-training-plan",
  "/blog/80-20-running-training-split",
  "/blog/running-cadence-by-pace",
  "/blog/estimate-marathon-finish-from-recent-runs",
  "/blog/is-my-running-improving",
  "/blog/best-strava-analytics-tools-2026",
  "/tools/shoes",
  "/tools",
  "/running-year-in-review",
  "/sample-run-analysis",
  "/training-recap",
  "/tools/race-predictor",
  "/tools/marathon-fueling",
  "/running-pace-calculator",
  "/tools/shoe-compare",
  "/tools/shoe-finder",
  "/tools/aerobic-decoupling-calculator",
  "/tools/training-split-analyzer",
  "/tools/training-pace-calculator",
  "/tools/rotation-planner",
  "/tools/race-split-calculator",
  "/tools/track-split-calculator",
  "/tools/aid-station-pace-calculator",
  "/tools/running-pace-converter",
  "/tools/cadence-analyzer",
  "/tools/heatmap",
  "/half-marathon-pace-calculator",
  "/marathon-pace-chart",
  "/5k-pace-chart",
  "/10k-pace-chart",
  "/ios-app",
  "/strava",
  "/garmin",
  "/garmin/recovery",
  "/garmin/setup",
  "/ai-running-coach",
  "/features",
  "/blog/how-to-compare-running-shoes",
  "/blog/ultra-marathon-training-plan-100-miler-guide",
  "/blog/how-to-analyze-a-strava-run",
  "/blog/heart-rate-drift-aerobic-decoupling",
  "/blog/marathon-fueling-calculator-guide",
  "/tools/shoes/compare/adidas-boston-13-vs-saucony-endorphin-speed-5",
  "/tools/shoes/compare"
]);
export const isLanguage = (value:unknown):value is Language =>
  typeof value === "string" && Object.hasOwn(names,value);
export const prefix = (lang:Language) => lang==="en" ? "" : "/"+lang.toLowerCase();

export function detect(preferred:readonly string[]):Language {
  for(const value of preferred) {
    const base = value.toLowerCase().split(/[-_]/)[0];
    const match = languages.find(lang=>lang.toLowerCase().split("-")[0]===base);
    if(match) return match;
  }
  return "en";
}
export function parsePath(path:string) {
  const language=languages.find(l=>l!=="en" && (path===prefix(l)||path.startsWith(prefix(l)+"/")));
  const plain=language ? path.slice(prefix(language).length)||"/" : path;
  return {language,plain};
}

export function localizedURL(href:string,language:Language) {
  const origin = href.startsWith("https://aitracker.run/") ? "https://aitracker.run" : "";
  const relative=href.slice(origin.length);
  const path=relative.split(/[?#]/)[0];
  return publicPaths.has(path) ? origin+prefix(language)+relative : href;
}
export type Dictionary = Record<string,string>;
// Never put free-form browser input in model instructions.
export function responseLanguage(value:unknown) {
  return isLanguage(value)
    ? " Write user-facing explanations in "+names[value]+" ("+value+"). Preserve all enum values, workout type identifiers, JSON keys, protocol markers, dates, distances and units."
    : "";
}
// Only a recognized full sentence template can change. Captured values never
// leave the browser or the SSR process and are reinserted as plain text.
const shoeValues=new RegExp('\\b(?:'+words.map(s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).join('|')+')(?=\\W|$)|\\d+(?:\\.\\d+)?','g')
export function translate(text:string,dict:Dictionary):string {
  const key=text.trim().replace(/\s+/g," ");
  if(!key||key.length>1000)return text;
  let value=Object.hasOwn(dict,key)?dict[key]:undefined;
  if(!value&&key.length>8&&!/[{}]/.test(key)){
    const values:string[]=[];
    const template=key.replace(shoeValues,match=>"{"+(values.push(match)-1)+"}");
    if(values.length&&Object.hasOwn(dict,template)){
      value=dict[template].replace(/\{(\d+)\}/g,(_,n)=>values[Number(n)]);
    }
  }
  if(!value)return text;
  return text.slice(0,text.length-text.trimStart().length)+value+text.slice(text.trimEnd().length);
}
