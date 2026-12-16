import type { YearInReview } from "@shared/yearInReview";
import { reviewClock, reviewDistance, reviewElevation, reviewMonth, reviewNumber, reviewShortDay, reviewStreakRange, reviewUnits } from "@shared/yearReviewFigma";
import { everestHeightMeters } from "@shared/yearReviewNarrative";

export const count = (n:number, label:string) => reviewNumber(n)+" "+label+(n===1?"":"s");
export const weekdays = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
export type Measure = "distance" | "runs" | "cumulative";

export function compareMonths(r: YearInReview, measure: Measure) {
  const cutoff = Number(r.asOfDate.slice(5,7));
  const previous = r.story?.previous;
  let total = 0, prior = 0;
  return r.months.filter(m=>m.month<=cutoff).map(m=>{
    const last = previous?.months.find(p=>p.month===m.month);
    total += m.distanceMeters;
    prior += last?.distanceMeters ?? 0;
    return {
      ...m, total,
      value: measure==="runs" ? m.runCount : measure==="distance" ? m.distanceMeters : total,
      before: !last ? null : measure==="runs" ? last.runCount : measure==="distance" ? last.distanceMeters : prior,
      days:r.story?.activity?.days.filter(d=>Number(d.date.slice(5,7))===m.month).length,
    };
  });
}

export function distanceScale(meters:number) {
  if (meters>=42195) return { quantity:meters/42195, unit:"a marathon" };
  if (meters>=5000) return { quantity:meters/5000, unit:"a 5K" };
  if (meters>=400) return { quantity:meters/400, unit:"a 400 m lap" };
  return null;
}
const ratio=(n:number)=>n.toLocaleString("en-US",{maximumFractionDigits:1});
export function yearChapters(r:YearInReview) {
  const s=r.story, st=s?.activity?.standouts, prev=s?.previous;
  const miles=reviewUnits(r)==="mi";
  const yearsEnd=r.inProgress?"through "+reviewShortDay(r.asOfDate):"for the whole year";
  const scale=distanceScale(r.distanceMeters);
  const delta=r.distanceMeters-(prev?.distanceMeters??0);
  const story:{label:string; value:string; detail:string; art:"track"|"peak"|"days"|"month";}[]=[];
  const first=s?.activity?.days[0]?.date;
  const intro=prev && prev.distanceMeters>0 && delta>=1000
    ? "You ran "+reviewDistance(delta,r)+" more than "+(r.inProgress?"at the same point in ":"in ")+prev.year+"."
    : scale ? "That’s "+ratio(scale.quantity)+"× the distance of "+scale.unit+", one run at a time."
    : first ? "You logged your first run of "+r.year+" on "+reviewShortDay(first)+"." : "You logged "+count(r.runCount,"run")+" "+yearsEnd+".";
  story.push({label:"Your running year",value:r.distanceMeters?reviewDistance(r.distanceMeters,r):count(r.runCount,"run"),detail:intro,art:"track"});
  const peak=r.months.find(m=>m.month===r.biggestMonth);
  if(peak && r.months.filter(m=>m.runCount).length>1) {
    const tied=r.months.some(m=>m.month!==peak.month&&m.distanceMeters===peak.distanceMeters);
    story.push({label:"Your biggest month",value:reviewMonth(peak.month),
      detail:count(peak.runCount,"run")+" added up to "+reviewDistance(peak.distanceMeters,r)+", "+(tied?"tied for your biggest month.":ratio(100*peak.distanceMeters/r.distanceMeters)+"% of your year’s distance."),art:"month"});
  }
  const streak=s?.activity?.longestWeekly;
  if(streak && streak.length>1) story.push({label:"Your longest streak",value:count(streak.length,"week"),
    detail:"You ran every week from "+reviewStreakRange(streak).replace(" – "," to ")+". "+(s && s.activeWeeks>streak.length?"You ran in "+s.activeWeeks+" weeks in all.":""),art:"days"});
  if(st?.longestRun && r.runCount>1) {
    const {value,date}=st.longestRun;
    const multiple=s?.averageRunMeters && value/s.averageRunMeters;
    story.push({label:"Your longest run",value:reviewDistance(value,r),
      detail:"On "+reviewShortDay(date)+" you ran "+(multiple&&multiple>=1.1?ratio(multiple)+"× your average distance.":"your longest distance of the year."),art:"track"});
  }
  if(s?.elevationGainMeters && s.elevationGainMeters>0) {
    const fraction=s.elevationGainMeters/everestHeightMeters;
    story.push({label:"Your climb",value:reviewElevation(s.elevationGainMeters,r),
      detail:"Across "+count(s.elevationRunCount,"run")+", you climbed "+(fraction>=1.1?"about "+ratio(fraction)+" times the height of Everest.":fraction>=.01?"the equivalent of "+ratio(fraction*100)+"% of Everest’s height.":"a total of "+reviewElevation(s.elevationGainMeters,r)+"."),art:"peak"});
  }
  if(st?.fastest5k)story.push({label:"Fastest recorded 5K",value:reviewClock(st.fastest5k.value),
    detail:"On "+reviewShortDay(st.fastest5k.date)+" you covered 5K at "+reviewClock(st.fastest5k.value/5*(miles?1.609344:1))+" per "+(miles?"mile.":"kilometer."),art:"track"});
  if(r.runCount>1 && s?.activeWeeks)story.push({label:"Days you ran",value:count(r.activeDays,"day"),
    detail:count(r.runCount,"run")+" across "+count(s.activeWeeks,"week")+". "+(first?"It started on "+reviewShortDay(first)+".":""),art:"days"});
  return story;
}

