import {comparisonPaths,guidePaths} from "./runnerGuides";
import { FREE_ACTIVITY_LIMIT } from "./entitlements";
export const access = {
  account: "A free account includes iPhone recording and basic history, plus Year in Review when you have saved runs.",
  strava: "Connect Strava for one free import (up to "+FREE_ACTIVITY_LIMIT+" activities) and one eligible run analysis. Ongoing sync and personalized coaching need Premium or an eligible trial.",
  garmin: "Direct Garmin summaries are free. Recovery needs separate health consent. Direct Garmin data is not used for AI coaching or Runner Score.",
  score: "Runner Score summarizes consistency, performance, volume and improvement across your Strava running history. It is not a race forecast.",
};
export const tasks = {
  "/dashboard": "See your own run analysis",
  "/settings": "Manage your connected accounts",
  "/settings#garmin": "Connect your Garmin account",
  "/recovery": "Open your private Garmin recovery dashboard",
  "/settings#strava": "Connect Strava to import your runs",
  "/dashboard#score": "See your Runner Score",
  "/coach-insights": "Review your coaching insights",
  "/pricing": "Check your trial eligibility and web price",
  "/running-pace-calculator": "Continue your pace calculation",
  "/tools/heatmap": "See your saved Strava routes",
  "/tools/cadence-analyzer": "Review cadence on an imported Strava run",
  "/tools/marathon-fueling": "Continue your fueling schedule",
  "/tools/aerobic-decoupling-calculator": "Review aerobic drift",
  "/tools/training-split-analyzer": "Review your training distribution",
  "/tools/race-predictor": "Use a recent Strava effort",
  "/tools/race-split-calculator": "Continue your split plan",
  "/tools/training-pace-calculator": "Continue your training paces",
  "/sample-run-analysis": "Return to the example",
  "/year-in-review": "Open your private Year in Review",
  "/training-recap": "Build your private running recap",
};
export const authFor = (path:keyof typeof tasks) => "/auth?redirect="+encodeURIComponent(path);
export const paceGuides = [
  {path:"/marathon-pace-chart", title:"Marathon Pace Chart", km:42.195, description:"Print marathon pacing by mile and kilometer with 5K, 10K, halfway and 30K checks.",times:[150,165,180,195,210,225,240,255,270,285,300,315,330,360],defaultTime:14400,example:"For 4:00:00, reach halfway in 2:00:00 and 30 km in 2:50:38. If the opening miles climb, run by effort and check again on level ground instead of chasing every second."},
  {path:"/half-marathon-pace-calculator", title:"Half Marathon Pace Calculator", km:21.0975, description:"Turn a goal or a recent 5K or 10K into half marathon pace, halfway and 5K targets.",times:[75,90,100,105,110,115,119,120,125,135,150,165,180],defaultTime:7140,example:"For a one-minute cushion under two hours, aim for 1:59:00. Pass 5 km in 28:12, 10 km in 56:24 and halfway in 59:30. Halfway is just over 10.54 km, not the 10K sign."},
  {path:"/5k-pace-chart",title:"5K Pace Chart",km:5,description:"Plan 400 m track laps and every kilometer of a 5K from your target finish.",times:[15,17,18,19,20,21,22,23,24,25,27,30,35,40],defaultTime:1500,example:"A 25:00 5K is 5:00 each kilometer or 2:00 per 400 m. On a standard track, 12 laps take 24 minutes. The final 200 m takes one more minute."},
  {path:"/10k-pace-chart",title:"10K Pace Chart",km:10,description:"Compare 10K finishes with first-kilometer, mile and halfway clock times.",times:[30,35,40,42,45,48,50,52,55,60,65,70,75,80],defaultTime:3000,example:"For 50:00, look for 5:00 at 1 km, 8:03 at the mile and 25:00 at 5 km. If you get to halfway in 25:20, you need 24:40 for the second half, or 4:56/km."},
  {path:"/tools/running-pace-converter",title:"Running Pace Converter",km:0,description:"Convert treadmill speeds in mph or km/h to minutes per mile or kilometer, and back.",times:[],defaultTime:360,example:""},
];
export const publicAcquisitionPaths = ["/training-recap","/sample-run-analysis","/running-pace-calculator",...paceGuides.map(g=>g.path),...comparisonPaths,...guidePaths] as const;
export function positiveTotal(n:unknown):n is number { return typeof n==="number" && Number.isSafeInteger(n) && n>0; }
export function validQuote(q:{unitAmount?:number;currency?:string;trialEligible?:boolean;trialDays?:number;estimatedFirstChargeAt?:string|null}|undefined){
  return !!q && positiveTotal(q.unitAmount) && /^[a-z]{3}$/i.test(q.currency||"") &&
    (q.trialEligible===false || (q.trialEligible===true && positiveTotal(q.trialDays) && Number.isFinite(Date.parse(q.estimatedFirstChargeAt||""))));
}
