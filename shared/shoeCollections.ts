import type { RunningShoe } from "./schema";
import { canonicalizeShoeCatalog } from "./shoeCanonicalization";

const uses = [
  ["daily_trainer","daily-trainers","Daily trainers","For a pair that handles varied mileage, compare the drop with your usual shoe first. Then check the weight you’ll carry on longer outings."],
  ["racing","race-day","Race day shoes","Shortlist by race distance and familiar geometry. A lighter listed shoe isn’t necessarily faster for you. Rehearse at goal pace before race day."],
  ["long_run","long-runs","Long run shoes","Look at forefoot height as well as the heel. For a long outing, try your usual socks and leave room for toe movement late in the run."],
  ["speed_training","speed-sessions","Speed training shoes","Compare weight and forefoot height for intervals and tempo runs. Try a few bends at speed to check control and lockdown."],
  ["trail","trail","Trail running shoes","Start with terrain and outsole grip. On technical trails, compare sole heights before choosing how close to the ground you want to feel."],
  ["recovery","recovery","Recovery run shoes","Compare stack and familiar drop for relaxed running. A taller heel alone does not tell you how soft a shoe feels."]
] as const;
export function measured(s:RunningShoe){
  const {heelStackHeight:h,forefootStackHeight:f,heelToToeDrop:d}=s;
  const date=s.lastVerified && new Date(s.lastVerified).getTime();
  return !!(s.slug && /^[a-z0-9-]+$/.test(s.slug) && s.availability!=="upcoming" &&
    /^https:\/\/www\.runningwarehouse\.com\/[^?]+\/descpage-[\w.-]+\.html$/i.test(s.sourceUrl||"") &&
    date && date>0 && date<=Date.now() && s.weight && s.weight>0 && s.weight<40 &&
    h && f && h>=f && f>0 && h<85 && Number.isFinite(d) && d>=0 && Math.abs(h-f-d)<=1);
}
export function collections(shoes:RunningShoe[]){
  const pool=canonicalizeShoeCatalog(shoes).canonicalShoes.filter(measured);
  return uses.flatMap(([category,slug,label,advice])=>{
    const models=pool.filter(x=>x.category===category).map(s=>({
      id:s.id, name:s.brand+" "+s.model, brand:s.brand, slug:s.slug!, weight:s.weight!,
      heel:s.heelStackHeight!, forefoot:s.forefootStackHeight!, drop:s.heelToToeDrop,
      checked:new Date(s.lastVerified!).toISOString().slice(0,10), source:s.sourceUrl!
    })).sort((a,b)=>a.name.localeCompare(b.name,"en"));
    if(models.length<3 || new Set(models.map(m=>m.brand.toLowerCase())).size<2)return [];
    return [{category,label,advice,path:"/tools/shoes/by-use/"+slug,models}];
  });
}
export type Collection=ReturnType<typeof collections>[number];
export const collectionLinks=(shoes:RunningShoe[])=>collections(shoes).map(({label,path})=>({label,path}));
