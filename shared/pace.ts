import { calculateRaceSplits, formatDuration, formatPace, METERS_PER_MILE, type DistanceUnit } from "./runningCalculators";
export const mile = METERS_PER_MILE/1000;
export const races = {"5K":5,"10K":10,"Half marathon":21.0975, Marathon:42.195};
export type Solve = "pace"|"time"|"distance";
export type Rate = "min/km"|"min/mi"|"km/h"|"mph";
export type Performance = {km:number;seconds:number};
export function duration(value:string){
  const text=value.trim();
  if(!/^(?:\d{1,3}:[0-5]\d:[0-5]\d|\d{1,5}:[0-5]\d)$/.test(text)) throw Error("Use m:ss or h:mm:ss, for example 25:00 or 1:25:00.");
  const seconds=text.split(":").reduce((v,n)=>v*60+Number(n),0);
  if(!seconds) throw Error("Time must be greater than zero.");
  return seconds;
}
export function decimal(value:string){
  if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()) || !(Number(value)>0) || !Number.isFinite(Number(value)))throw Error("Enter a positive number, using a decimal point if needed.");
  return Number(value);
}
export function paceInput(value:string, rate:Rate){
  const n=rate.startsWith("min")?duration(value):3600/decimal(value);
  return rate==="min/mi"||rate==="mph"?n/mile:n;
}
export function rateText(pace:number,rate:Rate){
  const n=rate==="min/mi"||rate==="mph"?pace*mile:pace;
  return rate.startsWith("min")?formatDuration(n):String(Number((3600/n).toFixed(4)));
}
export function solvePace(mode:Solve,distance:number,elapsed:number,pace:number):Performance{
  const km=mode==="distance"?elapsed/pace:distance;
  const seconds=mode==="time"?km*pace:elapsed;
  if(!(km>=0.001 && km<=2000 && seconds>=1 && seconds<=3600000 && seconds/km>=1 && seconds/km<3600))
    throw Error("Check distance, time and units. Use 0.001–2,000 km and a pace under 60 minutes per km.");
  return {km,seconds};
}
export function paceSummary({km,seconds}:Performance){
  const pace=seconds/km;
  return [formatPace(pace,"km"),formatPace(pace,"miles"),Number((3600/pace).toFixed(2))+" km/h",Number((3600/pace/mile).toFixed(2))+" mph"];
}
export function splits(goal:Performance,unit:DistanceUnit){
  return calculateRaceSplits({distanceMeters:goal.km*1000,goalTimeSeconds:goal.seconds,unit,strategy:"even"});
}
