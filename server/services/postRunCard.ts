import { analyzeRunStreams } from "./stravaStreamAnalysis";

export type Run = { distance:number; moving_time:number; start_date:string; total_elevation_gain?:number|null; average_heartrate?:number|null };
const clock = (secs:number) => {
  const s=Math.round(secs), pad=(x:number)=>String(x).padStart(2,"0");
  return (s>=3600 ? Math.floor(s/3600)+":"+pad(Math.floor(s/60)%60) : String(Math.floor(s/60)))+":"+pad(s%60);
};
const day=86400000;
export function runCard(run:Run, history:Run[], streams:unknown, metric:boolean, goal?:string|null) {
  const unit=metric?"km":"mi", divisor=metric?1000:1609.344;
  const now=Date.parse(run.start_date);
  if(!Number.isFinite(now)||!(run.moving_time>0&&run.distance>0)) throw Error("Incomplete run");
  const previous=history.filter(r=>r.distance>0 && r.moving_time>0 && Date.parse(r.start_date)<now);
  const recent=previous.filter(r=>Date.parse(r.start_date)>now-30*day);
  const week=[run,...recent.filter(r=>Date.parse(r.start_date)>now-7*day)];
  const distance=(meters:number,digits=2)=>(meters/divisor).toFixed(digits)+" "+unit;
  const pace=(r:Run)=>r.moving_time*divisor/r.distance;
  const peers=recent.filter(r=>Math.abs(r.distance/run.distance-1)<=0.15);
  const delta=peers.length>=3 ? Math.round(pace(run)-peers.reduce((n,r)=>n+pace(r),0)/peers.length) : null;
  const split=analyzeRunStreams(streams,metric);
  const diff=split?.splitDeltaSec;
  const halves=typeof diff==="number" && Number.isFinite(diff) && Math.abs(diff)<=600 &&
    split?.summaryLines.some(line=>/split|halves|pacing/i.test(line)) &&
    (streams as any)?.distance?.data?.at(-1)>=run.distance*0.95 && (streams as any)?.distance?.data?.at(-1)<=run.distance*1.05;
  const weekTotal=week.reduce((n,r)=>n+r.distance,0);
  const weekly=week.length+" run"+(week.length===1?"":"s")+" · "+distance(weekTotal,1)+" in the last 7 days";
  const matching=[5000,10000,21097.5,42195].find(m=>Math.abs(run.distance/m-1)<=0.01);
  const similar=matching?previous.filter(r=>Math.abs(r.distance/matching-1)<=0.01):[];
  const label=matching===5000?"5K":matching===10000?"10K":matching===21097.5?"half marathon":"marathon";
  const highlight=similar.length && similar.every(r=>r.moving_time>run.moving_time)
    ? "Your fastest logged "+label+" in the past year by moving time (whole runs within 1%)."
    : recent.length>=3 && recent.every(r=>r.distance<run.distance)
    ? "Your longest recorded run in 30 days."
    : delta!==null
    ? "You averaged "+(delta===0?"the same pace":Math.abs(delta)+" sec/"+unit+(delta<0?" faster":" slower"))+" compared with "+peers.length+" similar runs in the past 30 days."
    : !recent.length && previous.length ? "Your first recorded run in 30 days. Use it as a fresh starting point."
    : "Your benchmark for a similar run: "+clock(pace(run))+"/"+unit+".";
  const observation=halves ? (Math.abs(diff)<8
    ? "Your two halves were within 8 sec/"+unit+" of each other."
    : "Your second half was "+Math.abs(diff)+" sec/"+unit+(diff>0?" slower":" faster")+" than your first."+
      (split?.terrainAffected?" The return included more climbing.":"")) : highlight;
  const minutes=Math.max(3,Math.min(30,Math.floor(run.moving_time/60*0.8)));
  const workout=run.distance>=18000 ? "When you feel ready, try 15–20 easy minutes. Skip the pace target."
    : "Try "+minutes+" easy minutes. "+(halves && diff>8
      ? "Start gently and check halfway: can you still speak in full sentences?"
      : "Keep it conversational and finish feeling you could do a little more.");
  const challenge=halves && diff>8 && !split?.terrainAffected
    ? "On a similar easy route, see if you can narrow that "+diff+" sec/"+unit+" gap by starting slower, not by sprinting at the end."
    : goal==="endurance" || week.length>=3
    ? "On your next easy run, compare how the first and last few minutes feel. Aim for the same effort."
    : "Next time you run about "+distance(run.distance,1)+", check how you feel halfway through. Can you keep that effort to the finish?";
  const metrics=[["Distance",distance(run.distance)],["Moving time",clock(run.moving_time)],["Pace",clock(pace(run))+"/"+unit]];
  if(run.average_heartrate && run.average_heartrate>0) metrics.push(["Avg HR",Math.round(run.average_heartrate)+" bpm"]);
  if(run.total_elevation_gain!=null && run.total_elevation_gain>=0) metrics.push(["Climb",Math.round(run.total_elevation_gain*(metric?1:3.28084))+(metric?" m":" ft")]);
  return {metrics,weekly,observation,highlight,workout,challenge,tip:observation+" Next run: "+workout};
}
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
export function recapEmail(card:ReturnType<typeof runCard>, name:string, activity:number, id:string, unsubscribeToken:string, test=false) {
  const url="https://aitracker.run/activity/"+activity+"?recap="+id;
  const unsubscribe="https://aitracker.run/api/notifications/unsubscribe?token="+encodeURIComponent(unsubscribeToken)+"&recap="+id;
  const subject=(test?"[Test] ":"")+"Your "+card.metrics[0][1]+" run: a pacing check and your next session";
  const sections=[["Your run",card.observation],["Next run",card.workout],["This week’s challenge",card.challenge]];
  const intro=(name?"Hi "+name+", here":"Here")+"’s what stood out from your Strava run.";
  const progress=card.weekly+(card.highlight!==card.observation?" · "+card.highlight:"");
  const cta="See my run & coaching tip";
  const text=[intro,card.metrics.map(([key,value])=>key+": "+value).join(" · "),progress,...sections.map(([k,v])=>k+": "+v),cta+": "+url,"Open in Run Analytics or sign in on the web. No trial required.","Stop post-run emails: "+unsubscribe].join("\n\n");
  const html=`<!doctype html><html lang="en"><body style="margin:0;background:#fff8ef;color:#252627;font:16px/1.5 Arial,sans-serif">
  <div style="max-width:540px;margin:auto;padding:24px 18px">
  <b style="color:#ae3e09">RUN ANALYTICS / POST-RUN</b>
  <p>${escape(intro)}</p>
  <h1 style="font-size:28px;margin:0 0 8px">${escape(card.metrics[0][1])} in ${escape(card.metrics[1][1])}</h1>
  <p>${card.metrics.slice(2).map(([key,value])=>escape(key)+" <b>"+escape(value)+"</b>").join(" · ")}</p>
  <p style="color:#57514b">${escape(progress)}</p>
  ${sections.map(([key,value],i)=>`<div style="padding:14px 18px;margin:10px 0;border-left:4px solid ${i===1?"#057568":"#c74100"};background:#fff"><h2 style="font-size:17px;margin:0 0 4px">${escape(key)}</h2>${escape(value)}</div>`).join("")}
  <a style="display:block;text-align:center;padding:14px;background:#bd3b00;color:white;text-decoration:none;border-radius:9px;font-weight:bold;margin-top:20px" href="${escape(url)}">${escape(cta)}</a>
  <p style="font-size:14px">Open in Run Analytics or sign in on the web. No trial required.</p>
  <a style="font-size:14px;color:#5b5147" href="${escape(unsubscribe)}">Stop post-run emails</a>
  </div></body></html>`;
  return {subject,text,html};
}
