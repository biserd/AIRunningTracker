import {useState,useEffect,useRef} from "react";
import {useQuery} from "@tanstack/react-query";
import {recapFields,recapLines,trainingRecapPath,type TrainingRecap,type RecapField} from "@shared/yearInReview";
import {authFor} from "@shared/acquisition";
import {SEO} from "@/components/SEO";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import {useAuth} from "@/hooks/useAuth";
import {apiRequest} from "@/lib/queryClient";
import {signal} from "@/lib/acquisitionEvents";
import {renderPeriodPoster} from "@/lib/yearReviewFigmaPoster";

const path="/training-recap", url="https://aitracker.run"+path;
const example={week:{runs:4,meters:24600,days:3},month:{runs:15,meters:106200,days:14},miles:false};
const link="inline-block py-3 text-teal-800 font-semibold underline";
type Period="week"|"month";
type GarminTotals=TrainingRecap & Record<Period,{attribution:string}>;
const loadGarmin=(signal?:AbortSignal):Promise<GarminTotals> =>
  apiRequest(trainingRecapPath,"POST",{source:"garmin",shareConsent:true},signal);

function Preview({data,period,sample,attribution,garmin=false}:{data:TrainingRecap;period:Period;sample:boolean;attribution?:string;garmin?:boolean}){
 const current=useRef(0);
 const [checking,setChecking]=useState(false);
 async function confirmExport() {
   if(!garmin)return true;
   const generation=current.current;
   setChecking(true);
   try {
     const fresh=await loadGarmin();
     if(generation!==current.current)return false;
     if(fresh[period].attribution===attribution && JSON.stringify(recapLines(fresh,period,fields))===JSON.stringify(lines))return true;
   }catch{ /* Fail closed on disconnect, expired session, or network error. */ }
   finally{setChecking(false);}
   show(null);note("Your totals or sharing permissions changed. Reopen the preview to check again.");
   return false;
 }
 const [fields,set]=useState<RecapField[]>([...recapFields]);
 const [image,show]=useState<{blob:Blob;src:string}|null>(null);
 const [message,note]=useState("");
 const lines=recapLines(data,period,fields);
 const text=lines.map(l=>l.label+": "+l.value).join(" · ");
 useEffect(()=>{
   let active=true,src="";
   show(null);note("");
   if(fields.length)void renderPeriodPoster(period,recapLines(data,period,fields),sample,attribution).then(blob=>{
     if(!active)return;
     src=URL.createObjectURL(blob);show({src,blob});
   }).catch(()=>{if(active)note("Couldn’t render the image. You can still copy the summary.")});
   return ()=>{current.current++;active=false;if(src)URL.revokeObjectURL(src);};
 },[data,period,fields,sample,attribution]);
 const filename="runanalytics-"+period+".png";
 const file=image&&typeof File!=="undefined"?new File([image.blob],filename,{type:"image/png"}):null;
 return <section className="grid gap-6 sm:grid-cols-2 mt-5">
   <div>
     <h2 className="text-xl font-bold">{sample?"Sample data":"Private preview"} · This {period}</h2>
     {attribution&&<p className="font-semibold">{attribution}</p>}
     <fieldset disabled={checking} className="my-4"><legend>Include in the image</legend>
       {recapFields.map(label=><label key={label} className="flex items-center min-h-11 gap-2">
         <input type="checkbox" checked={fields.includes(label)} onChange={e=>{
           show(null);set(e.target.checked?[...fields,label]:fields.filter(f=>f!==label));
         }}/>{label}</label>)}
     </fieldset>
     <p aria-live="polite" className="font-semibold">{text||"Choose at least one metric."}</p>
     <p className="mt-3 text-sm">Only checked totals{attribution?", the source":""} and a link to the public example appear. No names, exact dates, maps or health details. Nothing is posted automatically.</p>
     {image&&<div className="mt-4 flex gap-5 flex-wrap">
       {garmin?<button disabled={checking} className="rounded-lg bg-orange-700 text-white p-3 font-semibold" onClick={async()=>{
          if(!await confirmExport())return;
          const a=document.createElement("a");a.href=image.src;a.download=filename;a.click();signal(path,"download");
       }}>Download PNG</button>:<a className="rounded-lg bg-orange-700 text-white p-3 font-semibold" href={image.src} download={filename} onClick={()=>signal(path,"download")}>Download PNG</a>}
       {file&&navigator.canShare?.({files:[file]})&&<button disabled={checking} className={link} onClick={async()=>{
         if(!await confirmExport())return;
         try{await navigator.share({files:[file],title:"RunAnalytics",text:"Make your own: "+url});signal(path,"share");}
         catch(e){if((e as Error).name!=="AbortError")note("Sharing isn’t available. Download the PNG instead.");}
       }}>Share image</button>}
     </div>}
     <p role="status">{message}</p>
   </div>
   {image?<img width="1080" height="1350" src={image.src} className="w-full max-w-sm rounded-xl border" alt={"This "+period+". "+text+" "+(attribution||"")}/>:<div className="aspect-[4/5] max-w-sm rounded-xl bg-orange-50"/>}
 </section>;
}

function Manual({period}:{period:Period}){
 const [data,setData]=useState<TrainingRecap>();
 const [error,setError]=useState("");
 return <><form className="my-4 grid gap-3 sm:grid-cols-2" onChange={()=>{setData(undefined);setError("")}} onSubmit={e=>{
   e.preventDefault();
   const values=new FormData(e.currentTarget);
   const runs=Number(values.get("runs")), days=Number(values.get("days")), miles=values.get("unit")==="mi";
   const meters=Number(values.get("distance"))*(miles?1609.344:1000);
   const today=new Date();
   const maxDays=period==="week"?(today.getUTCDay()||7):today.getUTCDate();
   if(days>runs || days>maxDays){setError("Active days cannot exceed your runs or the days elapsed this "+period+".");return;}
   const total={runs,days,meters};
   setData({week:total,month:total,miles});
 }}>
   <p className="sm:col-span-2">Enter your own totals for this {period}. They stay on this device.</p>
   <label>Total distance<input className="block border p-3 rounded w-full" required name="distance" type="number" min="0.01" max="10000" step="any"/></label>
   <label>Unit<select className="block border p-3 rounded w-full" name="unit"><option value="km">Kilometers</option><option value="mi">Miles</option></select></label>
   <label>Runs<input className="block border p-3 rounded w-full" required name="runs" type="number" min="1" max="999"/></label>
   <label>Active days<input className="block border p-3 rounded w-full" required name="days" type="number" min="1" max={period==="week"?7:31}/></label>
   <button className="rounded-lg bg-orange-700 text-white p-3 font-semibold">Preview my totals</button>
   {error&&<p role="alert">{error}</p>}
 </form>{data&&<Preview data={data} sample={false} period={period} attribution="Self-reported totals"/>}</>;
}

export default function TrainingRecap(){
 const {user,isAuthenticated}=useAuth();
 const [period,setPeriod]=useState<"week"|"month">("week");
 const [mode,choose]=useState<"sample"|"phone"|"manual"|"garmin">("sample");
 const [owner,setOwner]=useState<unknown>(null);
 const own=(mode==="phone"||mode==="garmin")&&isAuthenticated&&!!user?.id&&user.id===owner;
 const query=useQuery<TrainingRecap & {garminAvailable?:boolean}>({queryKey:[trainingRecapPath,user?.id],enabled:own,retry:false,gcTime:0,
   queryFn:({signal})=>apiRequest(trainingRecapPath,"GET",undefined,signal)});
 const garmin=own&&mode==="garmin"&&!!query.data?.garminAvailable;
 const imported=useQuery<GarminTotals>({queryKey:[trainingRecapPath,user?.id,"garmin"],enabled:garmin,gcTime:0,retry:false,
   queryFn:({signal})=>loadGarmin(signal)});
 const data=mode==="garmin" ? (garmin?imported.data:undefined) : own?query.data:example;
 useEffect(()=>{if(!isAuthenticated&&owner){setOwner(null);choose("sample");}},[owner,isAuthenticated]);
 return <><SEO title="Weekly & Monthly Running Recap | RunAnalytics" description="Preview a running recap with sample data, enter totals or use eligible recordings. Choose distance, runs and active days." url={url}/>
 <PublicHeader/><main className="max-w-4xl mx-auto px-5 py-9">
 <h1 className="text-3xl font-bold tracking-tight">Your running recap</h1>
 <p className="mt-3">Enter your own totals or preview eligible recordings. One source per card. Strava imports stay private. Weeks start Monday and months start on the first, in UTC.</p>
 {isAuthenticated?<button className={link} onClick={()=>{setOwner(user?.id);choose(own?"sample":"phone")}}>{own?"Back to sample":"Preview my own runs"}</button>:
 <a className={link} href={authFor(path)}>Sign in to preview my runs</a>}
 <button className={link+" ml-4"} onClick={()=>choose(mode==="manual"?"sample":"manual")}>{mode==="manual"?"Back to sample":"Enter my totals"}</button>
 {own&&query.data?.garminAvailable&&<div className="my-3 border-l-4 border-teal-700 pl-4">
   <p>{garmin?"Garmin only.":"Showing iPhone recordings."} Garmin cards include your device model when available. Select Garmin only if you want these totals on your share card.</p>
   <button className={link} onClick={()=>choose(garmin?"phone":"garmin")}>{garmin?"Use iPhone recordings":"Use Garmin totals on my card"}</button>
 </div>}
 <div className="flex gap-2">{(["week","month"] as const).map(p=><button type="button" key={p} aria-pressed={period===p} className={"rounded-full px-5 min-h-11 "+(period===p?"bg-slate-900 text-white":"bg-slate-100")} onClick={()=>setPeriod(p)}>This {p}</button>)}</div>
 {mode==="manual"?<Manual key={period} period={period}/>:own&&mode==="garmin"&&(!garmin||imported.isError||!!imported.data&&!imported.data[period].attribution)?<p role="alert">Garmin sharing is unavailable. Check your connection and activity permissions. <a className={link} href="/settings#garmin">Check Garmin</a></p>:own&&query.isError?<p role="alert">Unable to load your totals. <button className={link} onClick={()=>void query.refetch()}>Retry</button></p>:!data?<p role="status">Loading your totals…</p>:!data[period].runs?<p role="status">No eligible {garmin?"Garmin":"iPhone"} recordings this {period}. {!garmin&&<a className={link} href="/ios-app">Learn about recording runs</a>}</p>:
 <Preview garmin={garmin} attribution={garmin?imported.data?.[period].attribution:undefined} key={[period,mode,own?user?.id:"sample",JSON.stringify(data[period])].join("-")} data={data} sample={!own} period={period}/>}
 <nav className="mt-6 flex flex-wrap gap-x-5" aria-label="Next steps"><a className={link} href="/running-pace-calculator">Plan my next goal</a><a className={link} href="/running-year-in-review">See Year in Review</a></nav>
 </main><Footer/></>;
}
