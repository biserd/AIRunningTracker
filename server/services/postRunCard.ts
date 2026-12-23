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
  // Webmail and provider previews can render only the contents of <body>.
  // Keep every text style and background inside the message, using table
  // attributes and inline longhand CSS that don't depend on inherited styles.
  const font="font-family:Arial,Helvetica,sans-serif;";
  const regular=font+"font-size:16px;line-height:24px;color:#252627;";
  const muted=font+"font-size:14px;line-height:21px;color:#57514b;";
  const table='role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"';
  const metricText=card.metrics.slice(2).map(([key,value])=>
    `<span style="${muted}display:inline-block;white-space:nowrap;padding:0 12px 0 0;">${escape(key)} <strong style="${regular}font-weight:700;">${escape(value)}</strong></span>`).join(" ");
  const panels=sections.map(([key,value],i)=>{
    const color=i===1?"#05675b":"#a43c09";
    const surface=i===1?"#edf8f5":i===2?"#fff4e9":"#ffffff";
    return `<tr><td style="padding:0 0 12px 0;">
      <table ${table} style="width:100%;border-collapse:separate;">
        <tr><td bgcolor="${surface}" style="background-color:${surface};border-left:4px solid ${color};border-radius:8px;padding:16px 18px;${regular}">
          <h2 style="${font}font-size:18px;line-height:24px;font-weight:700;color:${color};margin:0 0 6px 0;">${escape(key)}</h2>
          <p style="${regular}margin:0;">${escape(value)}</p>
        </td></tr>
      </table>
    </td></tr>`;
  }).join("");
  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#fbf5ed;${regular}">
<table ${table} bgcolor="#fbf5ed" style="width:100%;background-color:#fbf5ed;${regular}">
  <tr><td align="center" bgcolor="#fbf5ed" style="background-color:#fbf5ed;padding:24px 12px;${regular}">
    <!--[if mso]><table role="presentation" width="560" align="center" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
    <table ${table} align="center" style="width:100%;max-width:560px;border-collapse:separate;${regular}">
      <tr><td bgcolor="#ffffff" style="background-color:#ffffff;border-top:4px solid #c74100;border-radius:10px;padding:24px 20px;${regular}">
        <p style="${font}font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;color:#a43c09;margin:0 0 14px 0;">RUN ANALYTICS / POST-RUN</p>
        <p style="${regular}margin:0 0 14px 0;">${escape(intro)}</p>
        <h1 style="${font}font-size:30px;line-height:37px;font-weight:700;color:#252627;margin:0 0 8px 0;">${escape(card.metrics[0][1])} in ${escape(card.metrics[1][1])}</h1>
        <p style="${regular}margin:0;">${metricText}</p>
        <p style="${muted}border-top:1px solid #eaded3;padding-top:14px;margin:16px 0 0 0;">${escape(progress)}</p>
      </td></tr>
      <tr><td style="height:16px;font-size:1px;line-height:16px;">&nbsp;</td></tr>
      ${panels}
      <tr><td align="center" style="padding:4px 0 0 0;${regular}">
        <table ${table} bgcolor="#bd3b00" style="width:100%;background-color:#bd3b00;border-radius:8px;">
          <tr><td align="center" bgcolor="#bd3b00" style="background-color:#bd3b00;border-radius:8px;mso-padding-alt:14px 20px;">
            <a href="${escape(url)}" style="${font}display:block;color:#ffffff;font-size:16px;line-height:24px;font-weight:700;text-decoration:none;padding:14px 20px;border-radius:8px;">${escape(cta)}</a>
          </td></tr>
        </table>
        <p style="${muted}text-align:center;margin:12px 0 20px 0;">Open in Run Analytics or sign in on the web. No trial required.</p>
        <p style="${muted}text-align:center;margin:0;"><a href="${escape(unsubscribe)}" style="${muted}text-decoration:underline;">Stop post-run emails</a></p>
      </td></tr>
    </table>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr>
</table></body></html>`;
  return {subject,text,html};
}
