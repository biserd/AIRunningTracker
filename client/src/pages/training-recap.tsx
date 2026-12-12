import {useState,useEffect} from "react";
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
function Preview({data,period,sample}:{data:TrainingRecap;period:"week"|"month";sample:boolean}){
 const [fields,set]=useState<RecapField[]>([...recapFields]);
 const [image,show]=useState<{blob:Blob;src:string}|null>(null);
 const [message,note]=useState("");
 const lines=recapLines(data,period,fields);
 const text=lines.map(l=>l.label+": "+l.value).join(" · ");
 useEffect(()=>{
   let active=true,src="";
   show(null);note("");
   if(fields.length)void renderPeriodPoster(period,recapLines(data,period,fields),sample).then(blob=>{
     if(!active)return;
     src=URL.createObjectURL(blob);show({src,blob});
   }).catch(()=>{if(active)note("Couldn’t render the image. You can still copy the summary.")});
   return ()=>{active=false;if(src)URL.revokeObjectURL(src);};
 },[data,period,fields,sample]);
 const filename="runanalytics-"+period+".png";
 const file=image&&typeof File!=="undefined"?new File([image.blob],filename,{type:"image/png"}):null;
 return <section className="grid gap-6 sm:grid-cols-2 mt-5">
   <div>
     <h2 className="text-xl font-bold">{sample?"Sample data":"Private preview"} · This {period}</h2>
     <fieldset className="my-4"><legend>Include in the image</legend>
       {recapFields.map(label=><label key={label} className="flex items-center min-h-11 gap-2">
         <input type="checkbox" checked={fields.includes(label)} onChange={e=>{
           show(null);set(e.target.checked?[...fields,label]:fields.filter(f=>f!==label));
         }}/>{label}</label>)}
     </fieldset>
     <p aria-live="polite" className="font-semibold">{text||"Choose at least one metric."}</p>
     <p className="mt-3 text-sm">Only checked totals and a link to the public example appear. No names, exact dates, maps or health details. Nothing is posted automatically.</p>
     {image&&<div className="mt-4 flex gap-5 flex-wrap">
       <a className="rounded-lg bg-orange-700 text-white p-3 font-semibold" href={image.src} download={filename} onClick={()=>signal(path,"download")}>Download PNG</a>
       {file&&navigator.canShare?.({files:[file]})&&<button className={link} onClick={async()=>{
         try{await navigator.share({files:[file],title:"RunAnalytics",text:"Make your own: "+url});signal(path,"share");}
         catch(e){if((e as Error).name!=="AbortError")note("Sharing isn’t available. Download the PNG instead.");}
       }}>Share image</button>}
     </div>}
     <p role="status">{message}</p>
   </div>
   {image?<img width="1080" height="1350" src={image.src} className="w-full max-w-sm rounded-xl border" alt={"This "+period+". "+text}/>:<div className="aspect-[4/5] max-w-sm rounded-xl bg-orange-50"/>}
 </section>;
}

export default function TrainingRecap(){
 const {user,isAuthenticated}=useAuth();
 const [period,setPeriod]=useState<"week"|"month">("week");
 const [preview,setPreview]=useState(false);
 const own=preview&&isAuthenticated&&!!user?.id;
 const query=useQuery<TrainingRecap>({queryKey:[trainingRecapPath,user?.id],enabled:own,retry:false,gcTime:0,
   queryFn:({signal})=>apiRequest(trainingRecapPath,"GET",undefined,signal)});
 const data=own?query.data:example;
 return <><SEO title="Weekly & Monthly Running Recap | RunAnalytics" description="Preview a running recap with fictional data or create a private card from iPhone recordings. Choose distance, runs and active days." url={url}/>
 <PublicHeader/><main className="max-w-4xl mx-auto px-5 py-9">
 <h1 className="text-3xl font-bold tracking-tight">Your running recap</h1>
 <p className="mt-3">Try the fictional example, or make a free card from runs recorded in the Run Analytics iPhone app. Imported Strava and Garmin runs are excluded. Weeks start Monday and months start on the first, in UTC.</p>
 {isAuthenticated?<button className={link} onClick={()=>setPreview(!preview)}>{own?"Back to sample":"Preview my own runs"}</button>:
 <a className={link} href={authFor(path)}>Sign in to preview my runs</a>}
 <div className="flex gap-2">{(["week","month"] as const).map(p=><button type="button" key={p} aria-pressed={period===p} className={"rounded-full px-5 min-h-11 "+(period===p?"bg-slate-900 text-white":"bg-slate-100")} onClick={()=>setPeriod(p)}>This {p}</button>)}</div>
 {own&&query.isError?<p role="alert">Unable to load your totals. <button className={link} onClick={()=>void query.refetch()}>Retry</button></p>:!data?<p role="status">Loading your totals…</p>:!data[period].runs?<p role="status">No eligible iPhone recordings this {period}. <a className={link} href="/ios-app">Learn about recording runs</a></p>:
 <Preview key={[period,own?user?.id:"sample",JSON.stringify(data[period])].join("-")} data={data} sample={!own} period={period}/>}
 <nav className="mt-6 flex flex-wrap gap-x-5" aria-label="Next steps"><a className={link} href="/running-pace-calculator">Plan my next goal</a><a className={link} href="/running-year-in-review">See Year in Review</a></nav>
 </main><Footer/></>;
}
