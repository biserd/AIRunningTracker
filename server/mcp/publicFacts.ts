let inflight:Promise<{month:number;year:number}|null>|undefined;
let expires=0;
export function regularPrices(){
 if(!inflight||Date.now()>=expires){
   expires=Date.now()+60000;
   inflight=(async()=>{
     const {publicWebIntroQuote}=await import("../routes");
     const [m,y]=await Promise.all([publicWebIntroQuote("monthly"),publicWebIntroQuote("annual")]);
     if(!m.regularUnitAmount||!y.regularUnitAmount||m.currency!=="usd"||y.currency!=="usd")return null;
     return {month:m.regularUnitAmount,year:y.regularUnitAmount};
   })().catch(()=>null);
 }
 return Promise.race([inflight,new Promise<null>(resolve=>setTimeout(()=>resolve(null),1800))]);
}
export async function pricing(){
 const p=await regularPrices();
 return {standardWebUSD:p?{monthly:p.month/100,annual:p.year/100}:null,
   terms:"Eligible new subscribers: 7 days free, card required. Cancel before renewal. Check current web discounts and eligibility at checkout. Apple pricing is separate.",url:"https://aitracker.run/pricing"};
}
export const plans={free:"Manual calculators, iPhone recording, one Strava import up to 20 activities and one eligible run analysis.",premium:"Ongoing Strava sync, expanded coaching and training plans.",url:"https://aitracker.run/pricing"};
export const integrations={strava:"Run analysis and coaching with eligible access",garmin:"Summaries and optional recovery; direct Garmin data is not used for AI coaching or Runner Score.",other:["WhatsApp coach","iPhone","iPad"],url:"https://aitracker.run/integrations"};
export const sample={example:true,run:"5 km in 29 minutes at 5:48/km",comparison:"12 seconds/km faster than three similar runs averaging 6:00/km",next:"Keep tomorrow easy. Run 25 minutes at conversational effort.",url:"https://aitracker.run/sample-run-analysis"};
