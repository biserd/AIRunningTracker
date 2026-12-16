import { yearReviewTrackArtwork, type figmaReviewShareData } from "@shared/yearReviewFigma";
import { posterFormats, type PosterFormat } from "@shared/yearReviewNarrative";

const tracks = new Map<string,Promise<HTMLImageElement>>();
function trackImage(path:string) {
  const cached = tracks.get(path);
  if(cached)return cached;
  const loading = new Promise<HTMLImageElement>((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>{tracks.delete(path);reject(new Error("Poster artwork unavailable"));};
    img.src=path;
  });
  tracks.set(path,loading);
  return loading;
}

import type { recapLines } from "@shared/yearInReview";
export function renderPeriodPoster(period:"week"|"month",lines:ReturnType<typeof recapLines>,sample:boolean,attribution?:string){
  return renderPoster({period,lines,sample,attribution});
}
/** Renders only the approved share model, client-side; the private recap is never serialized into the PNG. */
type Annual = ReturnType<typeof figmaReviewShareData>;
export async function renderFigmaYearPoster(data: Annual, format: PosterFormat = "feed"): Promise<Blob> {
  return renderPoster(data, format);
}
async function renderPoster(data:Annual|{period:"week"|"month";lines:ReturnType<typeof recapLines>;sample:boolean;attribution?:string}, format: PosterFormat = "feed"):Promise<Blob>{
  const [art]=await Promise.all([trackImage("headline" in data?"/year-review-lanes.svg":yearReviewTrackArtwork),document.fonts.load('700 36px "Space Grotesk"'),document.fonts.load('700 10px "Review Inter"')]);
  const canvas=document.createElement("canvas");
  const width=360,height=posterFormats[format].height/3,margin=24;
  canvas.width=width*3;canvas.height=height*3;
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("Canvas unavailable");
  ctx.scale(3,3);
  const paper="#fff7ed", ink="#333333", rust="#9a3412", orange="#c2410c", muted="#57534e", line="#efcfb6";
  const contentWidth=width-margin*2;
  function label(value:string,x:number,y:number,size:number,color:string,display=false,
    max=312,align:"left"|"right"="left",tracking=0) {
    if(!ctx)return 0;
    const family=display?'"Space Grotesk"':'"Review Inter"';
    const spacing=(ctx as CanvasRenderingContext2D&{letterSpacing:string});
    spacing.letterSpacing=tracking+"px";
    do{ctx.font=`700 ${size}px ${family}, system-ui, sans-serif`;}while(ctx.measureText(value).width>max&&--size>9);
    ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(value,x,y,max);
    return ctx.measureText(value).width;
  }
  function roundedRect(x:number,y:number,w:number,h:number,r:number) {
    if (!ctx) return;
    ctx.beginPath();
    if(typeof ctx.roundRect==="function")ctx.roundRect(x,y,w,h,r);
    else ctx.rect(x,y,w,h);
  }
  ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
  if("headline" in data){
    drawAnnual(ctx, data, art, format);
  }else{
  const artY=50, artHeight=190;
  ctx.save();
  roundedRect(margin,artY,contentWidth,artHeight,12);
  ctx.clip();
  ctx.fillStyle="#fcf1e5";ctx.fillRect(margin,artY,contentWidth,artHeight);
  const artScale=Math.min(contentWidth/art.naturalWidth,artHeight/art.naturalHeight);
  const artW=art.naturalWidth*artScale, artH=art.naturalHeight*artScale;
  ctx.drawImage(art,(width-artW)/2,artY+(artHeight-artH)/2,artW,artH);
  ctx.restore();

    label("RunAnalytics",margin,34,16,ink,true);
    label(data.sample?"SAMPLE DATA":"RUNNING RECAP",width-margin,34,10,rust,false,138,"right");
    label(data.period==="week"?"This week on the run":"This month on the run",margin,275,24,ink,true);
    if(data.attribution)label(data.attribution,margin,292,11,ink,true,contentWidth,"left");
    data.lines.forEach(({label:title,value},i)=>{
      label(title,margin,314+37*i,15,muted);
      label(value,width-margin,314+37*i,23,rust,true,180,"right");
    });
    label("aitracker.run/training-recap",margin,428,13,ink,true);
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG export failed")),"image/png"));
}

// Posters share the dashboard's lanes and use the same validated model as the preview.
function drawAnnual(ctx: CanvasRenderingContext2D, data: Annual, art: HTMLImageElement, format: PosterFormat) {
  const story = format === "stories";
  const ink = "#242923", rust = "#be3a08", cream = "#fff3df", muted = "#68594c", green = "#163f37";
  const left=18, right=342, height=story?640:450;
  const text = (value:string, x:number,y:number,size:number,max:number,color=ink,align:CanvasTextAlign="left",sans=false)=>{
    ctx.fillStyle=color;
    ctx.textAlign=align;
    ctx.font="700 "+size+"px "+(sans?'"Review Inter"':'"Space Grotesk"')+", system-ui, sans-serif";
    ctx.fillText(value,x,y,max);
  };
  const small=(v:string,x:number,y:number,w:number,color=muted,align:CanvasTextAlign="left")=>
    text(v.toUpperCase(),x,y,9,w,color,align,true);
  const box=(x:number,y:number,w:number,h:number,c:string,r=0)=>{
    ctx.beginPath();
    if(r && ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
    ctx.fillStyle=c;
    ctx.fill();
  };
  const rule=(y:number)=>box(left,y,324,.7,"#e4cdb9");
  box(0,0,360,height,"#fffcf6");
  // The bleed is decorative. All labels stay inside the safe area.
  const top=story?62:0, header=story?164:132;
  box(0,0,360,top+header,cream);
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,360,top+header);ctx.clip();
  ctx.drawImage(art,166,top+(header-179)/2,327,179);
  ctx.restore();
  ctx.save();ctx.translate(0,top);
  ctx.save();ctx.translate(left+3,15);ctx.transform(1,0,-.34,1,0,0);
  for(let i=0;i<3;i++)box(i*5,0,3.3,10,rust);
  ctx.restore();
  text("RUN ANALYTICS",left+21,24,10,122,ink,"left",true);
  small(data.year+"  /  Year in review",left,story?55:47,165,rust);
  const hasDistance=data.headline!=="—";
  text(hasDistance?data.headline:data.runs,left-2,header-32,story?66:60,169,ink);
  small(hasDistance?(data.unit==="mi"?"Miles run":"Kilometers run"):data.runs==="1"?"Run logged":"Runs logged",left,header-13,160,rust);
  ctx.translate(0,header);
  const band=story?72:59;
  const stats=[
    ...(hasDistance?[["Runs",data.runs]]:[]),["Active days",data.activeDays],
    ...(data.moving!=="—"?[["Time on feet",data.moving]]:[])
  ];
  box(0,0,360,band,green);
  const cell=324/stats.length;
  stats.forEach(([label,value],i)=>{
    const x=left+cell*i;
    if(i)box(x-9,12,.7,band-24,"#54837a");
    small(label,x,band/2-10,cell-11,"#ffca9b");
    text(value,x,band/2+17,24,cell-11,"#ffffff");
  });
  ctx.translate(0,band);
  const end=height-top-header-band-(story?77:35);
  const list=data.highlights;
  const recorded=list.some(h=>h.source==="recorded"), entered=list.some(h=>h.source==="entered");
  const legend=[recorded?"App recordings":"",entered?"* Self-reported":""].filter(Boolean).join("  /  ");
  const rowCount=Math.ceil(list.length/3);
  const heading=story?29:22, rowSize=story?52:41;
  if(list.length){
    text(recorded||entered?"My highlights":"My running rhythm",left,heading,15,148);
    small(legend,right,heading,169,muted,"right");
  }
  const perRow=Math.ceil(list.length/Math.max(rowCount,1));
  for(let i=0;i<rowCount;i++){
    const row=list.slice(i*perRow,(i+1)*perRow);
    const y=heading+rowSize*i+(story?21:17);
    if(i)rule(y-10);
    row.forEach(({label,value,source},j)=>{
      const slot=324/row.length;
      small(label+(source==="entered"?" *":""),left+slot*j,y,slot-7);
      text(value,left+slot*j,y+(story?25:21),row.length===3?19:22,slot-6,rust);
    });
  }
  const y=list.length?heading+rowCount*rowSize+10:16;
  const h=end-y;
  box(left,y,324,h,"#f8efdf",10);
  if(data.peak&&data.monthly.length){
    text("Monthly distance",left+11,y+18,13,130);
    text(data.peak.month+" · "+data.peak.distance,right-11,y+18,12,161,rust,"right");
    small("Run Analytics recordings / "+data.chartRuns+" runs",left+11,y+31,300);
    const maximum=Math.max(...data.monthly),slot=300/data.monthly.length;
    data.monthly.forEach((v,i)=>{
      const x=left+12+slot*(i+.5),size=(h-55)*v/maximum;
      if(size>0)box(x-slot*.33,end-17-size,slot*.66,size,v===maximum?rust:"#fa894a",2);
      text("JFMAMJJASOND"[i],x,end-6,8,slot,muted,"center",true);
    });
  }else{
    // A share-safe proportion, never a day-by-day export of a runner's calendar.
    const days=Number(data.activeDays.replaceAll(",",""));
    const fraction=Math.min(1,days/data.elapsedDays);
    const cy=y+h/2;
    if(data.equivalent){
      small("Distance equivalent",left+13,cy-25,174,rust);
      text(data.equivalent.value.toLocaleString("en-US",{maximumFractionDigits:1})+"×",left+11,cy+11,36,158);
      text("the "+data.equivalent.name+" distance",left+13,cy+30,12,169);
    }else{
      small("Time in motion",left+13,cy-24,161,rust);
      text(data.moving==="—"?data.runs+" runs":data.moving,left+12,cy+10,28,167);
      text(data.period,left+13,cy+29,12,155);
    }
    const radius=Math.min(44,h*.32);
    const x=right-71;
    for(const [amount,color] of [[1,"#ebd6c0"],[fraction,"#ef5310"]] as const) {
      ctx.beginPath();ctx.lineWidth=7;ctx.strokeStyle=color;
      ctx.arc(x,cy,radius,-Math.PI/2,-Math.PI/2+amount*Math.PI*2);
      ctx.stroke();
    }
    text((100*fraction).toLocaleString("en-US",{maximumFractionDigits:1})+"%",x,cy+1,17,radius*1.65,green,"center");
    small("Days run",x,cy+13,radius*1.6,green,"center");
  }
  rule(end+10);
  text("aitracker.run",left,end+25,12,110,rust);
  small(data.period,right,end+25,192,muted,"right");
  ctx.restore();
}
