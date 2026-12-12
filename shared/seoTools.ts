export const recipes = [
  // Canonical tool pages.
  {
    kind:"stops", path:"/tools/aid-station-pace-calculator", title:"Aid Station Pace Calculator",
    description:"Find your moving pace per mile and kilometer after allowing for aid station stops. See how an extra ten seconds at each stop changes your race plan.",
    intro:"How much faster do you need to run to leave time for water stops?",
    defaults:["42.195","4:00:00","8","30"],
    fields:["Distance (km)","Finish time (h:mm:ss)","Planned stops","Seconds per stop"],
    example:"For a four-hour marathon, eight 30-second stops leave 3:56:00 on the move. That’s about 5:36/km instead of 5:41/km. Count only time lost compared with running through.",
    method:"Subtract stopped time from your finish target, then divide by distance. This assumes steady moving pace. Hills, crowds and walking while drinking can change your actual splits."
  },
  {
    kind:"laps", path:"/tools/track-split-calculator", title:"Track Lap Split Calculator",
    description:"Turn a race goal into track splits for any lap length. Get the opening partial lap, full lap pace and cumulative clock times for each crossing.",
    intro:"What should the clock say each time you cross the finish line?",
    defaults:["5000","0:25:00","400"],
    fields:["Race distance (m)","Finish time (h:mm:ss)","Lap length (m)"],
    example:"For 5,000 m on a 400 m track, start 200 m before the finish. A 25-minute goal means passing the line at 1:00, then running twelve 2:00 laps. At 3,000 m look for 15:00.",
    method:"Distance left over after whole laps is run first. Each crossing time uses its exact share of total distance, rounded only for display. Use the marked lap length for your lane."
  }
] as const;

export type Recipe = typeof recipes[number];
function clock(seconds:number){
  const n=Math.round(seconds);
  const pad=(v:number)=>String(v).padStart(2,"0");
  return (n>=3600?Math.floor(n/3600)+":"+pad(Math.floor(n/60)%60):Math.floor(n/60))+":"+pad(n%60);
}
export function calculate(recipe:Recipe, values:readonly string[]){
  const [distance,time,amount,delay]=values.map(v=>v.trim());
  if(!/^\d{1,2}:[0-5]\d:[0-5]\d$/.test(time))throw Error("Use hours:minutes:seconds, for example 0:25:00.");
  const [h,m,s]=time.split(":").map(Number);
  const duration=h*3600+m*60+s;
  if(!duration)throw Error("Use a finish time longer than zero.");
  const size=Number(distance),count=Number(amount);
  if(!/^\d+$/.test(amount))throw Error("Enter a whole number for "+recipe.fields[2].toLowerCase()+".");
  const rows:string[][]=[];
  if(recipe.kind==="stops"){
    if(!/^\d+(\.\d{1,4})?$/.test(distance)||size<0.1||size>500)throw Error("Enter between 0.1 and 500 km.");
    if(count>100||!/^\d+$/.test(delay)||Number(delay)>3600)throw Error("Use up to 100 stops and 0 to 3,600 seconds per stop.");
    const budget=duration-count*Number(delay);
    if(budget<=0||budget/size<60)throw Error("Leave at least one minute per kilometer for running. Check your time and stops.");
    const pace=(n:number)=>clock(n/size)+" /km · "+clock(n*1.609344/size)+" /mi";
    rows.push(["Nonstop pace",pace(duration)],["Time at stops",clock(duration-budget)],["Moving time",clock(budget)],["Required pace",pace(budget)]);
    if(count)rows.push(["10 sec longer per stop",budget-count*10>=size*60?pace(budget-count*10):"Revise finish goal"]);
    return {headline:pace(budget),caption:"Moving pace",labels:["Scenario","Time or pace"],rows};
  }
  if(!/^\d+$/.test(distance)||size<1||count<100||count>2000||size/count>200)throw Error("Use whole meters, 100 to 2,000 m per lap and up to 200 laps.");
  if(duration*count/size<1)throw Error("Check your goal time.");
  for(let at=size%count||count;at<=size;at+=count){
    rows.push([at<count?"Opening":String(Math.floor(at/count)),at+" m",clock(duration*at/size)]);
  }
  return {headline:clock(duration*count/size)+" per "+count+" m",caption:"Even lap pace",labels:["Lap","Distance","Clock"],rows};
}

// A published guide can generate a contextual calculator, never executable model output.
export function calculatorFor(subject:string,tool:string){
  const distance=/\b(5|10|50|100)\s*k(?:m)?\b/i.exec(subject)?.[1];
  const km=distance?Number(distance):/half marathon/i.test(subject)?21.0975:/marathon/i.test(subject)?42.195:null;
  if(/treadmill|belt speed/i.test(subject))return {mode:"belt",title:"Compare two treadmill settings",km:km||5};
  if(tool===recipes[1].path||/track laps?|lap splits?/i.test(subject))return {mode:"laps",title:"Calculate a lap target",km:km||5};
  if(tool===recipes[0].path||/aid station|\bstops?\b|cutoff|cut-off|water break/i.test(subject))return {mode:"stops",title:"Build a stop budget",km:km||42.195};
  if(km&&/pace|split|pacing|finish time/i.test(subject))return {mode:"pace",title:"Calculate a finish time",km};
  return null;
}
export function quickAnswer(mode:string,km:number,first:number,second:number){
  if(![km,first,second].every(Number.isFinite)||km<0.1||km>500||first<=0||second<0) return null;
  if(mode==="belt"){
    if(first<1||first>40||second<1||second>40)return null;
    const a=3600*km/first,b=3600*km/second;
    return clock(a)+" vs "+clock(b)+" · gap "+clock(Math.abs(a-b));
  }
  if(!Number.isInteger(second)||second>=(mode==="pace"?60:3601)||first>6000)return null;
  if(mode==="pace")return clock((first*60+second)*km)+" finish";
  if(mode==="laps")return second>=100&&second<=2000?clock(first*60*second/(km*1000))+" per lap":null;
  const pace=(first*60-second)/km;
  return pace>=60?clock(pace)+" /km moving":null;
}
